import re
from functools import wraps
from datetime import datetime, timedelta
from flask import jsonify
from flask_jwt_extended import verify_jwt_in_request, get_jwt_identity, get_jwt
from .models import User, Booking, Availability
from .extensions import db
from .transactions import begin_booking_write, is_busy, BookingBusy
from sqlalchemy.exc import OperationalError

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def err(msg, code=400):
    return jsonify(error=msg), code


def current_user():
    uid = get_jwt_identity()
    try:
        value = int(uid) if uid else 0
        return db.session.get(User, value) if 0 < value <= 2**63-1 else None
    except (TypeError, ValueError):
        return None


def roles_required(*roles, booking_write=False):
    def deco(fn):
        @wraps(fn)
        def wrapper(*a, **kw):
            verify_jwt_in_request()
            try:
                if booking_write:
                    # Acquire before loading the user or any scheduling state.
                    begin_booking_write()
                u = current_user()
                if not u or not u.is_active:
                    return err("Account disabled or not found", 401)
                if not u.session_key or get_jwt().get("session_key") != u.session_key:
                    return err("Session expired, please log in again", 401)
                if u.role not in roles:
                    return err("Forbidden", 403)
                if booking_write:
                    from .scheduling import expire_requests
                    # A deadline may have elapsed while waiting for the lock.
                    expire_requests(commit=False)
                return fn(u, *a, **kw)
            except OperationalError as exc:
                if booking_write and is_busy(exc):
                    raise BookingBusy() from exc
                raise
            finally:
                if booking_write:
                    # Release the lock on early validation errors as well.
                    # Successful routes explicitly commit before returning.
                    db.session.rollback()
        return wrapper
    return deco


def clean(s, maxlen):
    return s.strip()[:maxlen] if isinstance(s, str) else ""


def parse_hhmm(s):
    return datetime.strptime(s, "%H:%M").time()



def generate_slots(service, day, now=None, hours=None):
    from .scheduling import lead, available_seats, reopened, deadline
    now = now or datetime.now()
    if service.booking_type not in ("fixed","hourly"):
        return []
    if service.booking_type == "hourly":
        if type(hours) is not int or not service.min_hours <= hours <= service.max_hours:
            return []
        dur, step = timedelta(hours=hours), timedelta(minutes=30)
    else:
        dur = step = timedelta(minutes=service.duration_min)
    out = {}
    for r in Availability.query.filter_by(business_id=service.business_id,weekday=day.weekday()).order_by(Availability.start_time).all():
        cur, end = datetime.combine(day,r.start_time), datetime.combine(day,r.end_time)
        while cur+dur <= end:
            special=reopened(service,cur,cur+dur,now)
            due=deadline(service,cur,now,special)
            if cur>now and (cur>=now+timedelta(minutes=lead(service)) or special) and (not due or due>now):
                n=available_seats(service,cur,cur+dur)
                key=cur.strftime("%Y-%m-%d %H:%M")
                out[key]=dict(start=key,time=cur.strftime("%H:%M"),capacity=service.capacity,booked_seats=service.capacity-n,available_seats=n,seats_to_book=1,available=n>0,last_minute=special)
            cur+=step
    return list(out.values())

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