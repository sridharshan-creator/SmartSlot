from datetime import datetime, timedelta
from flask import Blueprint, request, jsonify
from ..extensions import db
from ..models import Service, Availability, Booking
from ..categories import canonical_category
from ..scheduling import notify, available_seats, within_working_hours
from ..utils import err, clean, roles_required, parse_hhmm

bp = Blueprint("provider", __name__, url_prefix="/api/provider")


def _biz(u):
    return u.business


@bp.get("/business")
@roles_required("provider")
def get_business(u):
    return jsonify(_biz(u).to_dict())


@bp.put("/business")
@roles_required("provider", booking_write=True)
def update_business(u):
    b, d = _biz(u), request.get_json(silent=True) or {}
    for f, n in (("name", 120), ("category", 50), ("city", 80), ("phone", 30), ("description", 1000)):
        if f in d:
            v = clean(d[f], n)
            if f == "category" and v != b.category:
                v = canonical_category(v)
                if not v:
                    return err("Choose a valid listed category")
            if f in ("name", "category") and not v:
                return err(f"{f} cannot be empty")
            setattr(b, f, v)
        for field, minimum, maximum in (
        ("latitude", -90, 90),
        ("longitude", -180, 180)
    ):
         if field in d:
            try:
                value = float(d[field])
            except (TypeError, ValueError):
                return err(f"{field} must be a valid number")

            if not minimum <= value <= maximum:
                return err(f"Invalid {field}")

            setattr(b, field, value)
         for field, minimum, maximum in (
                 ("latitude", -90, 90),
                 ("longitude", -180, 180)
    ):
          if field in d:
            try:
                value = float(d[field])
            except (TypeError, ValueError):
                return err(f"{field} must be a valid number")

            if not minimum <= value <= maximum:
                return err(f"Invalid {field}")

            setattr(b, field, value)
    if "capacity" in d:
        try:
            cap = int(str(d["capacity"]))
        except (TypeError, ValueError):
            return err("capacity must be a number")
        if not 1 <= cap <= 50:
            return err("capacity must be between 1 and 50")
        b.capacity = cap
    db.session.commit()
    return jsonify(b.to_dict())


def _service_fields(d, s):
    name = clean(d.get("name"), 120)
    if not name:
        return "Service name is required"
    try:
        if isinstance(d.get("duration_min"), bool) or isinstance(d.get("price"), bool):
            raise ValueError()
        dur, price = int(str(d.get("duration_min"))), float(d.get("price"))
    except (TypeError, ValueError):
        return "duration_min and price must be numbers"
    if not 5 <= dur <= 480 or price < 0:
        return "Duration must be 5-480 minutes and price cannot be negative"
    raw_capacity = d.get("capacity", s.capacity if s.capacity is not None else 1)
    try:
        cap = int(str(raw_capacity))
    except (TypeError, ValueError):
        return "Capacity must be a whole number"
    if not 1 <= cap <= 50:
        return "Capacity must be between 1 and 50"
    for field in ("lead_minutes", "approval_minutes"):
        try:
            value = int(str(d.get(field, getattr(s, field) or 0)))
        except (TypeError, ValueError):
            return field + " must be a whole number"
        if not 0 <= value <= 10080:
            return field + " must be between 0 and 10080"
        setattr(s, field, value)
    kind = d.get("booking_type", s.booking_type or "fixed")
    if kind not in ("fixed","hourly","event","request"):
        return "Invalid booking type"
    if s.id and s.booking_type != kind and Booking.query.filter_by(service_id=s.id).first():
        return "Create a new service to change the booking type of a service with bookings"
    try:
        lo, hi, days = [int(str(d.get(k,getattr(s,k) or default))) for k,default in (("min_hours",1),("max_hours",8),("turnaround_days",3))]
    except (TypeError,ValueError):
        return "Invalid hours or turnaround"
    if not 1<=lo<=hi<=72 or not 1<=days<=60:
        return "Hours must be 1-72 and turnaround 1-60 days"
    import math
    if not math.isfinite(price):
        return "Invalid price"
    s.booking_type,s.min_hours,s.max_hours,s.turnaround_days=kind,lo,hi,days
    try:
        cancellation = int(str(d.get("cancellation_minutes", s.cancellation_minutes if s.cancellation_minutes is not None else 120)))
    except (TypeError, ValueError):
        return "Cancellation notice must be a whole number of minutes"
    if not 120 <= cancellation <= 43200:
        return "Cancellation notice must be between 2 hours and 30 days"
    s.cancellation_minutes = cancellation
    for key, default in (("last_minute_enabled",False),("last_minute_approval",True),("last_minute_label",True)):
        value=d.get(key,getattr(s,key) if getattr(s,key) is not None else default)
        if type(value) is not bool:
            return "Last-minute settings must be true or false"
        setattr(s,key,value)
    try:
        notice=int(str(d.get("last_minute_notice",s.last_minute_notice if s.last_minute_notice is not None else 1440)))
    except (TypeError,ValueError):
        return "Invalid last-minute advance notice"
    if not 0<=notice<=10080:
        return "Last-minute advance notice must be within 7 days"
    s.last_minute_notice=notice
    if kind=="request":
        s.last_minute_enabled=False
    s.capacity = cap
    s.name, s.duration_min, s.price = name, dur, price
    s.description = clean(d.get("description"), 500)
    return None


@bp.get("/services")
@roles_required("provider")
def list_services(u):
    return jsonify([s.to_dict() for s in _biz(u).services])


@bp.post("/services")
@roles_required("provider", booking_write=True)
def add_service(u):
    s = Service(business_id=_biz(u).id)
    e = _service_fields(request.get_json(silent=True) or {}, s)
    if e:
        return err(e)
    db.session.add(s)
    db.session.commit()
    return jsonify(s.to_dict()), 201


def _own_service(u, sid):
    s = Service.query.get(sid)
    return s if s and s.business_id == _biz(u).id else None


@bp.put("/services/<int:sid>")
@roles_required("provider", booking_write=True)
def edit_service(u, sid):
    s = _own_service(u, sid)
    if not s:
        return err("Service not found", 404)
    e = _service_fields(request.get_json(silent=True) or {}, s)
    if e:
        return err(e)
    db.session.commit()
    return jsonify(s.to_dict())


@bp.delete("/services/<int:sid>")
@roles_required("provider", booking_write=True)
def delete_service(u, sid):
    s = _own_service(u, sid)
    if not s:
        return err("Service not found", 404)
    s.active = False  # soft delete keeps past bookings intact
    db.session.commit()
    return jsonify(ok=True)


@bp.get("/availability")
@roles_required("provider")
def get_availability(u):
    rows = sorted(_biz(u).availability, key=lambda r: (r.weekday, r.start_time))
    return jsonify([r.to_dict() for r in rows])


@bp.put("/availability")
@roles_required("provider", booking_write=True)
def set_availability(u):
    rules = request.get_json(silent=True)
    if not isinstance(rules, list) or len(rules) > 50:
        return err("Send a list of {weekday,start,end} rules")
    parsed = []
    for r in rules:
        try:
            wd, st, en = int(str(r["weekday"])), parse_hhmm(r["start"]), parse_hhmm(r["end"])
        except (KeyError, ValueError, TypeError):
            return err("Each rule needs weekday (0-6) and start/end as HH:MM")
        if not 0 <= wd <= 6 or st >= en:
            return err("Weekday must be 0-6 and start must be before end")
        parsed.append((wd, st, en))
    Availability.query.filter_by(business_id=_biz(u).id).delete()
    for wd, st, en in parsed:
        db.session.add(Availability(business_id=_biz(u).id, weekday=wd, start_time=st, end_time=en))
    db.session.commit()
    return jsonify(ok=True)


@bp.get("/bookings")
@roles_required("provider")
def provider_bookings(u):
    rows = Booking.query.filter_by(business_id=_biz(u).id).order_by(Booking.start_dt.desc()).limit(200).all()
    return jsonify([b.to_dict() for b in rows])


@bp.post("/bookings/<int:bid>/status")
@roles_required("provider", booking_write=True)
def set_status(u, bid):
    b = Booking.query.get(bid)
    if not b or b.business_id != _biz(u).id:
        return err("Booking not found", 404)
    status = (request.get_json(silent=True) or {}).get("status")
    now = datetime.now()
    if b.status == "pending" and status in ("confirmed", "rejected"):
        if b.booking_type in ("event","request") and status == "confirmed":
            return err("Send a quotation first",409)
        if not b.response_deadline or now >= b.response_deadline:
            return err("Request expired", 409)
        if status == "confirmed" and (not within_working_hours(b.service,b.start_dt,b.end_dt) or available_seats(b.service,b.start_dt,b.end_dt,exclude=b.id)<=0):
            return err("Service capacity or availability has changed",409)
    elif b.status == "confirmed":
        if status == "check_in":
            if b.booking_type == "request" or b.checked_in_at:
                return err("Check-in is not available for this booking", 409)
            if now < b.start_dt:
                return jsonify(error=f"Check-in opens at {b.start_dt:%d %b %Y, %I:%M %p}. Please wait until the appointment begins.", toast_only=True), 409
            if now >= b.end_dt:
                return jsonify(error="The scheduled appointment has ended.", toast_only=True), 409
            b.checked_in_at = now
            db.session.commit()
            return jsonify(b.to_dict())
        if status == "no_show":
            if b.booking_type == "request" or b.checked_in_at or now < b.start_dt + (b.end_dt-b.start_dt)/2:
                return err("No-show requires no check-in and half the duration elapsed", 409)
            b.cancelled_by = "customer"
            b.status_reason = "Customer did not arrive (provider reported)"
        elif status == "completed":
            if not b.can_complete(now):
                if not b.checked_in_at:
                    return jsonify(error="Check in the customer first.", toast_only=True), 409
                return jsonify(error=f"Completion opens at {b.completion_available_at:%d %b %Y, %I:%M:%S %p}, after half the scheduled duration has passed.", toast_only=True), 409
        elif status == "cancelled":
            if b.start_dt - now < timedelta(minutes=b.cancellation_minutes):
                return err(f"Normal cancellation requires {b.cancellation_minutes/60:g} hours notice", 409)
            b.cancelled_by = "provider"
        else:
            return err("Invalid action", 409)
    else:
        return err("Invalid action for this appointment", 409)
    b.status = status
    notify(b.customer_id, f"Appointment #{b.id}: {status.replace('_', ' ')}")
    db.session.commit()
    return jsonify(b.to_dict())
