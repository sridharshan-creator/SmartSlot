from flask import Blueprint, jsonify, request
from sqlalchemy.exc import IntegrityError
from ..extensions import db
from ..models import Booking, Business, Review, review_summary
from ..utils import err, roles_required

bp = Blueprint("reviews", __name__, url_prefix="/api")


def rows_for(business_id=None):
    q = Review.query.join(Booking).filter(Booking.status == "completed")
    if business_id is not None:
        q = q.filter(Booking.business_id == business_id)
    return [r.to_dict() for r in q.order_by(Review.created_at.desc(), Review.id.desc()).all()]


@bp.get("/businesses/<int:bid>/reviews")
def public_reviews(bid):
    b = db.session.get(Business, bid)
    if not b or not b.is_active or not b.owner.is_active:
        return err("Business not found", 404)
    return jsonify(reviews=rows_for(bid), **review_summary(bid))


@bp.post("/bookings/<int:bid>/review")
@bp.put("/bookings/<int:bid>/review")
@roles_required("customer", booking_write=True)
def save_review(u, bid):
    b = db.session.get(Booking, bid)
    if not b or b.customer_id != u.id:
        return err("Booking not found", 404)
    if b.status != "completed":
        return err("Only completed appointments can be reviewed", 409)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return err("Review must be an object")
    rating, comment = data.get("rating"), data.get("comment", "")
    if type(rating) is not int or not 1 <= rating <= 5:
        return err("Rating must be a whole number from 1 to 5")
    if not isinstance(comment, str) or len(comment) > 1000:
        return err("Review text must be at most 1000 characters")
    r = b.review
    if request.method == "POST" and r:
        return err("This appointment already has a review", 409)
    if request.method == "PUT" and not r:
        return err("Review not found", 404)
    created = r is None
    if created:
        r = Review(booking_id=b.id)
        db.session.add(r)
    r.rating, r.comment = rating, comment.strip()
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return err("This appointment already has a review", 409)
    return jsonify(r.to_dict()), 201 if created else 200


@bp.delete("/bookings/<int:bid>/review")
@roles_required("customer", booking_write=True)
def delete_review(u, bid):
    b = db.session.get(Booking, bid)
    if not b or b.customer_id != u.id or not b.review:
        return err("Review not found", 404)
    db.session.delete(b.review)
    db.session.commit()
    return jsonify(ok=True)


@bp.get("/provider/reviews")
@roles_required("provider")
def provider_reviews(u):
    return jsonify(reviews=rows_for(u.business.id), **review_summary(u.business.id))


@bp.get("/admin/reviews")
@roles_required("admin")
def admin_reviews(u):
    return jsonify(rows_for())


@bp.delete("/admin/reviews/<int:rid>")
@roles_required("admin", booking_write=True)
def moderate_review(u, rid):
    r = db.session.get(Review, rid)
    if not r:
        return err("Review not found", 404)
    db.session.delete(r)
    db.session.commit()
    return jsonify(ok=True)
