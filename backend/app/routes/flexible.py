from datetime import datetime, timedelta
import math
from flask import Blueprint, request, jsonify, current_app
from ..extensions import db
from ..models import Booking, Closure, Business
from ..utils import roles_required, err
from ..scheduling import notify, validate_period, available_seats, reopened
bp=Blueprint("flexible",__name__,url_prefix="/api")

@bp.post("/provider/bookings/<int:bid>/quote")
@roles_required("provider", booking_write=True)
def quote(u,bid):
    b=db.session.get(Booking,bid)
    if not b or b.business_id!=u.business.id:
        return err("Booking not found",404)
    if b.status!="pending" or b.booking_type not in ("event","request") or not b.response_deadline or b.response_deadline<=datetime.now():
        return err("Not awaiting a quote",409)
    d=request.get_json(silent=True) or {}
    now=datetime.now()
    try:
        if isinstance(d.get("price"), bool):
            raise ValueError()
        price=float(d["price"])
        if not math.isfinite(price) or price<0:
            raise ValueError()
        end=datetime.fromisoformat(d["delivery"]) if b.booking_type=="request" else b.end_dt
        if end.tzinfo or end<=now or end>now+timedelta(days=60):
            raise ValueError()
    except (ValueError,TypeError,KeyError):
        return err("Invalid quote or delivery date")
    limit=now+timedelta(hours=24)
    if b.booking_type=="event":
        limit=min(limit,b.start_dt-timedelta(minutes=b.cancellation_minutes))
    if limit<=now:
        return err("Too late to quote",409)
    if available_seats(b.service,b.start_dt,end,exclude=b.id)<=0:
        return err("Service unavailable for this quotation",409)
    b.total_price,b.end_dt,b.response_deadline,b.status=round(price,2),end,limit,"quoted"
    notify(b.customer_id,f"Quote ready for appointment #{bid}")
    db.session.commit()
    return jsonify(b.to_dict())

@bp.post("/bookings/<int:bid>/quote")
@roles_required("customer", booking_write=True)
def accept_quote(u,bid):
    b=db.session.get(Booking,bid)
    if not b or b.customer_id!=u.id:
        return err("Booking not found",404)
    if b.status!="quoted" or not b.response_deadline or b.response_deadline<=datetime.now():
        return err("Quote is unavailable",409)
    accept=(request.get_json(silent=True) or {}).get("accept")
    if type(accept) is not bool:
        return err("Accept must be true or false")
    if accept and available_seats(b.service,b.start_dt,b.end_dt,exclude=b.id)<=0:
        return err("Service unavailable",409)
    b.status="confirmed" if accept else "rejected"
    notify(b.business.owner_id,f"Quote #{bid} {b.status}")
    db.session.commit()
    return jsonify(b.to_dict())

@bp.post("/provider/check-in")
@roles_required("provider", booking_write=True)
def qr_checkin(u):
    code=(request.get_json(silent=True) or {}).get("code","")
    if not isinstance(code,str) or len(code)>100:
        return err("Enter a valid SmartSlot booking code")
    b=Booking.query.filter_by(code=code.strip().removeprefix("SMARTSLOT:"),business_id=u.business.id).first()
    now=datetime.now()
    if not b:
        return err("Booking not found for your business",404)
    if b.status!="confirmed" or b.booking_type=="request":
        return err("Only confirmed timed bookings can be checked in",409)
    if b.checked_in_at:
        return err("This customer has already checked in",409)
    if now<b.start_dt:
        return jsonify(error=f"Check-in opens at {b.start_dt:%d %b %Y, %I:%M %p}. Please wait until the appointment begins.", toast_only=True),409
    if now>=b.end_dt:
        return jsonify(error="The scheduled appointment has ended.", toast_only=True),409
    b.checked_in_at=now
    notify(b.customer_id,f"Checked in successfully for appointment #{b.id}")
    db.session.commit()
    return jsonify(b.to_dict())

@bp.post("/bookings/<int:bid>/reschedule")
@roles_required("customer","provider", booking_write=True)
def reschedule(u,bid):
    b=db.session.get(Booking,bid)
    if not b or (u.role=="customer" and b.customer_id!=u.id) or (u.role=="provider" and b.business.owner_id!=u.id):
        return err("Booking not found",404)
    now=datetime.now()
    if b.status!="confirmed" or b.booking_type=="request" or b.checked_in_at or b.start_dt-now<timedelta(minutes=b.cancellation_minutes):
        return err(f"Rescheduling requires {b.cancellation_minutes/60:g} hours notice",409)
    d=request.get_json(silent=True) or {}
    action=d.get("action","propose")
    if action not in ("propose","accept","decline"):
        return err("Invalid reschedule action")
    if action in ("accept","decline"):
        if u.role!="customer" or not b.proposed_start or not b.proposed_until or b.proposed_until<=now:
            return err("No active proposal",409)
        if action=="decline":
            b.proposed_start=b.proposed_until=None
            db.session.commit()
            return jsonify(b.to_dict())
        start=b.proposed_start
    else:
        try:
            start=datetime.fromisoformat(d["start"])
            if start.tzinfo: raise ValueError()
        except (KeyError,ValueError,TypeError):
            return err("Invalid date")
    if start-now<timedelta(minutes=b.cancellation_minutes):
        return err("The new time must also allow the required cancellation notice",409)
    if start > now + timedelta(days=current_app.config["BOOKING_WINDOW_DAYS"]):
        return err("New time unavailable",409)
    end=start+(b.end_dt-b.start_dt)
    if reopened(b.service,start,end,now):
        return err("Please make a new booking to use a reopened last-minute time",409)
    if end>now+timedelta(days=current_app.config["BOOKING_WINDOW_DAYS"]) or not validate_period(b.service,start,end,exclude=b.id):
        return err("New time unavailable",409)
    if Booking.query.filter(Booking.id!=b.id,Booking.customer_id==b.customer_id,Booking.service_id==b.service_id,(Booking.status.in_(["confirmed","pending","quoted"]) | ((Booking.status=="completed") & (Booking.booking_type!="request") & (Booking.end_dt>now))),Booking.start_dt<end,Booking.end_dt>start).first():
        return err("Customer already booked that service",409)
    if u.role=="provider":
        b.proposed_start=start
        b.proposed_until=min(now+timedelta(hours=24),b.start_dt-timedelta(minutes=b.cancellation_minutes),start-timedelta(minutes=b.cancellation_minutes))
        if b.proposed_until<=now:
            return err("Too late for proposal",409)
        notify(b.customer_id,f"New time proposed for appointment #{bid}")
    else:
        b.start_dt,b.end_dt=start,end
        b.proposed_start=b.proposed_until=None
        notify(b.business.owner_id,f"Appointment #{bid} rescheduled")
    db.session.commit()
    return jsonify(b.to_dict())

@bp.get("/admin/scheduling")
@roles_required("admin")
def analytics(u):
    out=[]
    for b in Business.query.all():
        rows=Booking.query.filter_by(business_id=b.id).all()
        out.append(dict(id=b.id,name=b.name,total=len(rows),completed=sum(x.status=="completed" for x in rows),provider_cancelled=sum(x.status=="cancelled" and x.cancelled_by=="provider" for x in rows),customer_cancelled=sum(x.status=="cancelled" and x.cancelled_by=="customer" for x in rows),no_show=sum(x.status=="no_show" for x in rows),emergency=Closure.query.filter_by(business_id=b.id,emergency=True).count()))
    return jsonify(out)
