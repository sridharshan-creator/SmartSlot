from datetime import datetime, timedelta
from flask import Blueprint, request, jsonify, current_app
from sqlalchemy import or_
from ..extensions import db
from ..models import Closure, Booking, Service, Notification, Availability
from ..utils import roles_required, err, clean
from ..scheduling import notify, lead, deadline, validate_period, available_seats

bp = Blueprint("scheduling", __name__, url_prefix="/api")

@bp.get("/provider/closures")
@roles_required("provider")
def closures(u):
    return jsonify([c.to_dict() for c in Closure.query.filter_by(business_id=u.business.id).order_by(Closure.start_dt.desc()).all()])

@bp.post("/provider/closures")
@roles_required("provider", booking_write=True)
def create_closure(u):
    d = request.get_json(silent=True) or {}
    now = datetime.now()
    if any(key in d and type(d[key]) is not bool for key in ("emergency","preview","confirm_cancel")):
        return err("Closure options must be true or false")
    emergency = d.get("emergency") is True
    reason = clean(d.get("reason"), 300)
    if not reason:
        return err("Closure reason required")
    try:
        start = now if emergency else datetime.fromisoformat(d["start"])
        end = datetime.fromisoformat(d["end"]) if d.get("end") else None
        if start.tzinfo or (end and end.tzinfo):
            raise ValueError()
        if (end and end <= start) or (not emergency and (not end or start < now + timedelta(hours=24))):
            return err("Planned leave requires 24 hours notice and an end time")
    except (ValueError, TypeError, KeyError):
        return err("Invalid closure dates")
    sid = d.get("service_id")
    if sid is not None and (type(sid) is not int or not 0 < sid <= 2**63-1):
        return err("Invalid service ID")
    if sid is not None and not Service.query.filter_by(id=sid,business_id=u.business.id).first():
        return err("Service not found", 404)
    q = Booking.query.filter(Booking.business_id == u.business.id, Booking.status.in_(["confirmed","pending","quoted"]), Booking.start_dt >= now, Booking.end_dt > start)
    if end:
        q = q.filter(Booking.start_dt < end)
    if sid is not None:
        q = q.filter(Booking.service_id == sid)
    rows = q.all()
    if d.get("preview") is True:
        return jsonify(affected=[b.to_dict() for b in rows])
    if rows and d.get("confirm_cancel") is not True:
        return err("Confirm closure and replacement options first", 409)
    c = Closure(business_id=u.business.id,service_id=sid,start_dt=start,end_dt=end,reason=reason,emergency=emergency)
    db.session.add(c)
    for b in rows:
        b.status, b.cancelled_by, b.status_reason = "cancelled", "provider", reason
        b.proposed_start = b.proposed_until = None
        b.replacement_eligible = b.booking_type != "request" and b.checked_in_at is None
        notify(b.customer_id, f"Appointment #{b.id} affected by closure: {reason}. " + ("Choose a replacement time in My Bookings or keep the cancellation." if b.replacement_eligible else "Your booking has been cancelled. Contact the provider if needed."))
    db.session.commit()
    return jsonify(closure=c.to_dict(), cancelled=len(rows), replacement_options=sum(b.replacement_eligible for b in rows)), 201

@bp.delete("/provider/closures/<int:cid>")
@roles_required("provider", booking_write=True)
def reopen(u,cid):
    c = Closure.query.filter_by(id=cid,business_id=u.business.id).first()
    if not c:
        return err("Closure not found",404)
    now = datetime.now()
    if c.start_dt >= now:
        db.session.delete(c)
    elif not c.end_dt or c.end_dt > now:
        c.end_dt = now
    db.session.commit()
    return jsonify(ok=True)

@bp.get("/notifications")
@roles_required("customer","provider","admin")
def notifications(u):
    return jsonify([n.to_dict() for n in Notification.query.filter_by(user_id=u.id).order_by(Notification.id.desc()).limit(100).all()])

@bp.post("/notifications/read")
@roles_required("customer","provider","admin", booking_write=True)
def read_notifications(u):
    Notification.query.filter_by(user_id=u.id,read=False).update({"read":True})
    db.session.commit()
    return jsonify(ok=True)


def replacement_owner(u,bid):
    return Booking.query.filter_by(id=bid,customer_id=u.id,status="cancelled",replacement_eligible=True,replacement_booking_id=None).first()

def replacement_valid(b,start,now):
    s=b.service
    if start > now + timedelta(days=current_app.config["BOOKING_WINDOW_DAYS"]):
        return False
    end=start+(b.end_dt-b.start_dt)
    if not s.active or not s.business.is_active or s.booking_type!=b.booking_type:
        return False
    if start<=now or end.date()>now.date()+timedelta(days=current_app.config["BOOKING_WINDOW_DAYS"]):
        return False
    if start<now+timedelta(minutes=max(lead(s),b.cancellation_minutes,s.cancellation_minutes)):
        return False
    if s.booking_type=="fixed" and end-start!=timedelta(minutes=s.duration_min):
        return False
    if s.booking_type in ("event","hourly") and not timedelta(hours=s.min_hours)<=end-start<=timedelta(hours=s.max_hours):
        return False
    if not validate_period(s,start,end):
        return False
    return not Booking.query.filter(Booking.customer_id==b.customer_id,Booking.service_id==b.service_id,
        or_(Booking.status.in_(["confirmed","pending","quoted"]), (Booking.status=="completed") & (Booking.end_dt>now)),
        Booking.start_dt<end,Booking.end_dt>start).first()

@bp.get("/bookings/<int:bid>/replacement")
@roles_required("customer")
def replacement_options(u,bid):
    b=replacement_owner(u,bid)
    if not b:
        return err("Replacement option no longer available",404)
    now=datetime.now()
    s=b.service
    duration=b.end_dt-b.start_dt
    first=max(now+timedelta(minutes=max(lead(s),b.cancellation_minutes,s.cancellation_minutes)+1),now)
    first=first.replace(second=0,microsecond=0)
    options=[]
    for offset in range(current_app.config["BOOKING_WINDOW_DAYS"]+1):
        day=first.date()+timedelta(days=offset)
        if day>now.date()+timedelta(days=current_app.config["BOOKING_WINDOW_DAYS"]):
            break
        if s.booking_type=="event":
            candidates=[datetime.combine(day,b.start_dt.time())]
        else:
            step=timedelta(minutes=30 if s.booking_type=="hourly" else s.duration_min)
            candidates=[]
            for rule in Availability.query.filter_by(business_id=b.business_id,weekday=day.weekday()).order_by(Availability.start_time).all():
                cur=datetime.combine(day,rule.start_time)
                end=datetime.combine(day,rule.end_time)
                while cur+duration<=end:
                    candidates.append(cur)
                    cur+=step
        for start in sorted(set(candidates)):
            if start>=first and replacement_valid(b,start,now):
                options.append({"start":start.strftime("%Y-%m-%d %H:%M"),"end":(start+duration).strftime("%Y-%m-%d %H:%M")})
                if len(options)>=12:
                    return jsonify(options)
    return jsonify(options)

@bp.post("/bookings/<int:bid>/replacement")
@roles_required("customer", booking_write=True)
def choose_replacement(u,bid):
    # The shared role guard already holds the scheduling write reservation.
    uid=u.id
    b=Booking.query.filter_by(id=bid,customer_id=uid,status="cancelled",replacement_eligible=True,replacement_booking_id=None).first()
    if not b:
        return err("Replacement option no longer available",409)
    d=request.get_json(silent=True) or {}
    if d.get("action")=="decline":
        b.replacement_eligible=False
        db.session.commit()
        return jsonify(ok=True)
    try:
        start=datetime.strptime(d["start"],"%Y-%m-%d %H:%M")
    except (KeyError,TypeError,ValueError):
        return err("Choose a valid replacement time")
    now=datetime.now()
    if not replacement_valid(b,start,now):
        return err("That replacement time is no longer available. Please choose another.",409)
    s=b.service
    end=start+(b.end_dt-b.start_dt)
    new=Booking(customer_id=uid,business_id=b.business_id,service_id=b.service_id,
        booking_type=b.booking_type,start_dt=start,end_dt=end,notes=b.notes,
        cancellation_minutes=s.cancellation_minutes,last_minute=False,
        total_price=b.total_price if b.total_price is not None else s.price,
        status="confirmed")
    # Request a new quotation for events; other timed replacements follow current approval rules.
    due=deadline(s,start,now)
    if due:
        new.status="pending"
        new.response_deadline=due
    db.session.add(new)
    db.session.flush()
    b.replacement_booking_id=new.id
    b.replacement_eligible=False
    notify(uid,f"Replacement booking #{new.id} created for appointment #{b.id}: {new.status}.")
    notify(s.business.owner_id,f"Customer selected replacement booking #{new.id} for cancelled appointment #{b.id}.")
    db.session.commit()
    return jsonify(new.to_dict()),201
