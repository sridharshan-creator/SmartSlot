import re
from functools import wraps
from datetime import datetime, timedelta
from flask import jsonify
from flask_jwt_extended import verify_jwt_in_request, get_jwt_identity
from .models import User, Booking, Availability

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def err(msg, code=400):
    return jsonify(error=msg), code


def current_user():
    uid = get_jwt_identity()
    return User.query.get(int(uid)) if uid else None


def roles_required(*roles):
    def deco(fn):
        @wraps(fn)
        def wrapper(*a, **kw):
            verify_jwt_in_request()
            u = current_user()
            if not u or not u.is_active:
                return err("Account disabled or not found", 401)
            if u.role not in roles:
                return err("Forbidden", 403)
            return fn(u, *a, **kw)
        return wrapper
    return deco


def clean(s, maxlen):
    return s.strip()[:maxlen] if isinstance(s, str) else ""


def parse_hhmm(s):
    return datetime.strptime(s, "%H:%M").time()



def generate_slots(service, day, now=None):
    """Return slot availability and seat counts for a service on a date."""
    now = now or datetime.now()
    from .scheduling import lead, blocked
    biz = service.business

    rules = Availability.query.filter_by(
        business_id=biz.id,
        weekday=day.weekday()
    ).all()

    day_start = datetime.combine(day, datetime.min.time())
    day_end = day_start + timedelta(days=1)

    existing = Booking.query.filter(
        Booking.service_id == service.id,
        Booking.status.in_(["confirmed", "pending"]),
        Booking.start_dt < day_end,
        Booking.end_dt > day_start
    ).all()

    capacity = max(int(service.capacity or 0), 0)
    dur = timedelta(minutes=service.duration_min)
    out = []

    for r in sorted(rules, key=lambda r: r.start_time):
        cur = datetime.combine(day, r.start_time)
        end = datetime.combine(day, r.end_time)

        while cur + dur <= end:
            if cur > now and cur >= now + timedelta(minutes=lead(service)) and (not service.approval_minutes or cur > now + timedelta(hours=2)) and not blocked(service, cur, cur + dur):
                taken = sum(
                    1 for b in existing
                    if b.start_dt < cur + dur and b.end_dt > cur
                )

                available_seats = max(capacity - taken, 0)

                out.append({
                    "start": cur.strftime("%Y-%m-%d %H:%M"),
                    "time": cur.strftime("%H:%M"),
                    "capacity": capacity,
                    "booked_seats": taken,
                    "available_seats": available_seats,
                    "seats_to_book": 1,
                    "available": available_seats >= 1
                })

            cur += dur

    return out

import math


def haversine_distance(lat1, lon1, lat2, lon2):
    """
    Calculate the distance between two geographic
    coordinates using the Haversine formula.

    Returns distance in kilometres.
    """

    earth_radius = 6371.0

    lat1 = math.radians(lat1)
    lon1 = math.radians(lon1)
    lat2 = math.radians(lat2)
    lon2 = math.radians(lon2)

    dlat = lat2 - lat1
    dlon = lon2 - lon1

    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(lat1)
        * math.cos(lat2)
        * math.sin(dlon / 2) ** 2
    )

    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

    return earth_radius * c