from datetime import datetime, timedelta
from flask import Blueprint, request, jsonify
from sqlalchemy import or_
from ..extensions import db
from ..models import Closure, Booking, Service, Notification
from ..utils import roles_required, err, clean
from ..scheduling import notify

bp = Blueprint("scheduling", __name__, url_prefix="/api")

@bp.get("/provider/closures")
@roles_required("provider")
def closures(u):
    return jsonify([c.to_dict() for c in Closure.query.filter_by(business_id=u.business.id).order_by(Closure.start_dt.desc()).all()])

@bp.post("/provider/closures")
@roles_required("provider")
def create_closure(u):
    d = request.get_json(silent=True) or {}
    now = datetime.now()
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
        return err("Confirm affected appointment cancellations first", 409)
    c = Closure(business_id=u.business.id,service_id=sid,start_dt=start,end_dt=end,reason=reason,emergency=emergency)
    db.session.add(c)
    for b in rows:
        b.status, b.cancelled_by, b.status_reason = "cancelled", "provider", reason
        notify(b.customer_id, f"Appointment #{b.id} cancelled due to closure: {reason}")
    db.session.commit()
    return jsonify(closure=c.to_dict(), cancelled=len(rows)), 201

@bp.delete("/provider/closures/<int:cid>")
@roles_required("provider")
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
@roles_required("customer","provider","admin")
def read_notifications(u):
    Notification.query.filter_by(user_id=u.id,read=False).update({"read":True})
    db.session.commit()
    return jsonify(ok=True)
