from datetime import datetime, timedelta
from flask import Blueprint, jsonify, request
from sqlalchemy import func
from ..extensions import db
from ..models import User, Business, Booking
from ..categories import canonical_category
from ..utils import err, roles_required

bp = Blueprint("admin", __name__, url_prefix="/api/admin")


@bp.get("/stats")
@roles_required("admin")
def stats(u):
    since = datetime.now() - timedelta(days=14)
    per_day = (db.session.query(func.date(Booking.created_at), func.count(Booking.id))
               .filter(Booking.created_at >= since).group_by(func.date(Booking.created_at)).all())
    per_cat = (db.session.query(Business.category, func.count(Booking.id))
               .join(Booking, Booking.business_id == Business.id).group_by(Business.category).all())
    return jsonify(
        users=User.query.count(), businesses=Business.query.count(), bookings=Booking.query.count(),
        confirmed=Booking.query.filter_by(status="confirmed").count(),
        per_day=[{"date": str(d), "count": c} for d, c in sorted(per_day)],
        per_category=[{"category": c, "count": n} for c, n in per_cat])


@bp.get("/users")
@roles_required("admin")
def users(u):
    return jsonify([x.to_dict() for x in User.query.order_by(User.id).all()])


@bp.post("/users/<int:uid>/active")
@roles_required("admin", booking_write=True)
def toggle_user(u, uid):
    x = User.query.get(uid)
    if not x:
        return err("User not found", 404)
    if x.id == u.id:
        return err("You cannot disable your own account")
    active = (request.get_json(silent=True) or {}).get("active")
    if type(active) is not bool:
        return err("Active must be true or false")
    if x.is_active != active:
        x.is_active = active
        x.invalidate_sessions()
    db.session.commit()
    return jsonify(x.to_dict())


@bp.get("/businesses")
@roles_required("admin")
def businesses(u):
    return jsonify([{**b.to_dict(), "owner": b.owner.to_dict(), "services": [s.to_dict() for s in b.services]} for b in Business.query.order_by(Business.id).all()])


@bp.post("/businesses/<int:bid>/active")
@roles_required("admin", booking_write=True)
def toggle_business(u, bid):
    b = Business.query.get(bid)
    if not b:
        return err("Business not found", 404)
    active = (request.get_json(silent=True) or {}).get("active")
    if type(active) is not bool:
        return err("Active must be true or false")
    b.is_active = active
    db.session.commit()
    return jsonify(b.to_dict())


@bp.put("/businesses/<int:bid>/category")
@roles_required("admin", booking_write=True)
def change_category(u, bid):
    b = db.session.get(Business, bid)
    if not b:
        return err("Business not found", 404)
    data = request.get_json(silent=True)
    category = canonical_category(data.get("category")) if isinstance(data, dict) else None
    if not category:
        return err("Choose a valid listed category")
    b.category = category
    db.session.commit()
    return jsonify(b.to_dict())
