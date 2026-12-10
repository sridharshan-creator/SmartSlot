from datetime import date, datetime, timedelta
from flask import Blueprint, request, jsonify, current_app
from sqlalchemy import or_
from ..models import Business, Service, User
from ..extensions import db
from ..categories import CATEGORIES
from ..utils import err, generate_slots

bp = Blueprint("catalog", __name__, url_prefix="/api")


@bp.get("/business-categories")
def business_categories():
    return jsonify(list(CATEGORIES))


@bp.get("/categories")
def categories():
    rows = Business.query.join(User, Business.owner_id == User.id).with_entities(Business.category).filter(Business.is_active.is_(True), User.is_active.is_(True)).distinct().all()
    return jsonify(sorted(r[0] for r in rows))


@bp.get("/businesses")
def list_businesses():
    q = Business.query.join(User, Business.owner_id == User.id).filter(Business.is_active.is_(True), User.is_active.is_(True))

    cat = request.args.get("category")
    city = request.args.get("city")
    text = request.args.get("q")

    if cat:
        q = q.filter(Business.category == cat)

    if city:
        q = q.filter(Business.city.ilike(f"%{city}%"))

    if text:
        like = f"%{text}%"
        q = q.filter(
            or_(
                Business.name.ilike(like),
                Business.description.ilike(like)
            )
        )

    businesses = q.order_by(Business.name).all()
    sort = request.args.get("sort", "default")

    def rank(rows):
        if sort in ("recommended", "rating", "positive"):
            def key(row):
                count = row["review_count"]
                avg = row["average_rating"] or 0
                positive = row["positive_percentage"] or 0
                # Five neutral prior reviews reduce the influence of tiny samples.
                score = (positive * count + 60 * 5) / (count + 5)
                primary = {"recommended": score, "rating": avg, "positive": positive}[sort]
                return (count == 0, -primary, -avg, -count, row.get("distance_km", 0), row["name"].lower())
            rows.sort(key=key)
        return rows

    lat = request.args.get("lat")
    lon = request.args.get("lon")
    radius = request.args.get("radius", "25")

    if (lat is None) != (lon is None):
        return err("Both latitude and longitude are required")
    # If customer location is supplied, calculate distances.
    if lat is not None and lon is not None:
        from ..utils import haversine_distance

        try:
            user_lat = float(lat)
            user_lon = float(lon)
            search_radius = float(radius)

            if not (-90 <= user_lat <= 90):
                return err("Invalid latitude")

            if not (-180 <= user_lon <= 180):
                return err("Invalid longitude")

            if not (0 < search_radius <= 100):
                return err("Radius must be between 0 and 100 km")

        except (TypeError, ValueError):
            return err("Invalid location or radius")

        results = []

        for b in businesses:
            if b.latitude is None or b.longitude is None:
                continue

            distance = haversine_distance(
                user_lat,
                user_lon,
                b.latitude,
                b.longitude
            )

            if distance <= search_radius:
                data = b.to_dict(with_services=True)
                data["distance_km"] = round(distance, 2)
                results.append(data)

        results.sort(key=lambda x: x["distance_km"])
        return jsonify(rank(results))

    return jsonify(rank([b.to_dict(with_services=True) for b in businesses]))

@bp.get("/businesses/<int:bid>")
def get_business(bid):
    b = Business.query.get(bid)
    if not b or not b.is_active or not b.owner.is_active:
        return err("Business not found", 404)
    return jsonify(b.to_dict(with_services=True))


@bp.get("/services/<int:sid>/slots")
def slots(sid):
    s = Service.query.get(sid)
    if not s or not s.active or not s.business.is_active or not s.business.owner.is_active:
        return err("Service not found", 404)
    try:
        day = datetime.strptime(request.args.get("date", ""), "%Y-%m-%d").date()
    except ValueError:
        return err("date must be YYYY-MM-DD")
    today = date.today()
    if day < today or day > today + timedelta(days=current_app.config["BOOKING_WINDOW_DAYS"]):
        return jsonify([])
    return jsonify(generate_slots(s, day, hours=request.args.get("hours", type=int)))

@bp.get("/services/<int:sid>/reopened")
def reopened_slots(sid):
    from ..scheduling import reopened_intervals
    s=db.session.get(Service,sid)
    if not s or not s.active or not s.business.is_active or not s.business.owner.is_active:
        return err("Service not found",404)
    return jsonify(reopened_intervals(s))
