import io
from datetime import datetime, timedelta, date
from flask import Blueprint, request, jsonify, send_file, current_app
from ..extensions import db
from ..models import Booking, Service
from ..utils import err, roles_required, generate_slots
from ..scheduling import deadline, notify, validate_period, available_seats, lead, blocked, reopened, cancellation_notice

bp = Blueprint("bookings", __name__, url_prefix="/api/bookings")


@bp.post("")
@roles_required("customer", booking_write=True)
def create(u):
    d = request.get_json(silent=True) or {}
    s = Service.query.get(d.get("service_id")) if type(d.get("service_id")) is int and 0 < d["service_id"] <= 2**63-1 else None
    if not s or not s.active or not s.business.is_active or not s.business.owner.is_active:
        return err("Service not found", 404)
    now = datetime.now()
    kind = s.booking_type
    try:
        start = now if kind == "request" else datetime.strptime(d.get("start",""), "%Y-%m-%d %H:%M")
        if kind == "hourly":
            hours = d.get("hours")
            if type(hours) is not int or not s.min_hours <= hours <= s.max_hours:
                return err(f"Choose between {s.min_hours} and {s.max_hours} whole hours")
            end, price = start + timedelta(hours=hours), s.price*hours
        elif kind == "event":
            end = datetime.strptime(d.get("end",""), "%Y-%m-%d %H:%M")
            if end <= start:
                return err("Event end time must be after its start time")
            if end-start < timedelta(hours=s.min_hours):
                return err(f"This event requires at least {s.min_hours} hour(s)")
            if end-start > timedelta(hours=s.max_hours):
                return err(f"This event allows at most {s.max_hours} hours")
            price = s.price
        elif kind == "request":
            end, price = now+timedelta(days=s.turnaround_days), s.price
            if not isinstance(d.get("notes"),str) or not d["notes"].strip():
                return err("Describe the project requirements")
        else:
            end, price = start+timedelta(minutes=s.duration_min), s.price
    except (ValueError,TypeError,OverflowError):
        return err("Invalid date or time")
    window = current_app.config["BOOKING_WINDOW_DAYS"]
    if "notes" in d and (not isinstance(d["notes"], str) or len(d["notes"]) > 300):
        return err("Notes must be text of at most 300 characters")
    if end.date() > date.today()+timedelta(days=window):
        return err(f"Booking end date must be within {window} days")
    special = reopened(s,start,end,now)
    if kind != "request":
        if start <= now:
            return err("Choose a future start time")
        if start < now+timedelta(minutes=lead(s)) and not special:
            minutes = lead(s)
            notice = f"{minutes//1440} days" if minutes % 1440 == 0 else f"{minutes//60} hours" if minutes % 60 == 0 else f"{minutes} minutes"
            return err(f"Please book this service at least {notice} before the start time")
        due = deadline(s,start,now,special)
        if due and due <= now:
            return err(f"Please choose a start time more than {cancellation_notice(s,special)/60:g} hours away so the provider can respond before the cancellation deadline")
    if blocked(s,start,end):
        return err("The business or service is closed during the selected period",409)
    if kind == "request":
        ok = available_seats(s,start,end)>0
    else:
        ok = validate_period(s,start,end)
    if not ok:
        return err("Project capacity is full" if kind=="request" else "Selected time is outside working hours or has no remaining capacity",409)
    # Prevent overlapping bookings for the same customer and service
    clash = Booking.query.filter(Booking.customer_id == u.id, Booking.service_id == s.id, (Booking.status.in_(["confirmed", "pending", "quoted"]) | ((Booking.status == "completed") & (Booking.booking_type != "request") & (Booking.end_dt > now))),
                                 Booking.start_dt < end, Booking.end_dt > start).first()
    if clash:
        return err("You already have a booking for this service at that time", 409)
    b = Booking(customer_id=u.id, business_id=s.business_id, service_id=s.id, start_dt=start, end_dt=end,
                notes=(d.get("notes") or "")[:300] if isinstance(d.get("notes"), str) else "")
    b.booking_type, b.total_price = kind, round(price,2)
    b.last_minute = special
    b.cancellation_minutes = cancellation_notice(s,special)
    b.response_deadline = deadline(s, start, now,special)
    if b.response_deadline:
        b.status = "pending"
        notify(s.business.owner_id, f"New appointment request: {s.name} at {start}")
    db.session.add(b)
    db.session.commit()
    return jsonify(b.to_dict()), 201


@bp.get("")
@roles_required("customer")
def mine(u):
    rows = Booking.query.filter_by(customer_id=u.id).order_by(Booking.start_dt.desc()).all()
    return jsonify([b.to_dict() for b in rows])


def _own(u, bid):
    b = Booking.query.get(bid)
    return b if b and b.customer_id == u.id else None


@bp.post("/<int:bid>/cancel")
@roles_required("customer", booking_write=True)
def cancel(u, bid):
    b = _own(u, bid)
    if not b:
        return err("Booking not found", 404)
    if b.status not in ("confirmed", "pending", "quoted"):
        return err(f"Booking is already {b.status}", 409)
    if b.status == "confirmed" and b.start_dt - datetime.now() < timedelta(minutes=b.cancellation_minutes):
        return err(f"Please cancel at least {b.cancellation_minutes/60:g} hours before the start time", 409)
    b.status = "cancelled"
    b.cancelled_by = "customer"
    notify(b.business.owner_id, f"Appointment #{b.id} cancelled by customer")
    db.session.commit()
    return jsonify(b.to_dict())


@bp.get("/<int:bid>/qr")
@roles_required("customer")
def qr(u, bid):
    b = _own(u, bid)
    if not b:
        return err("Booking not found", 404)
    if b.status != "confirmed" or b.booking_type == "request":
        return err("QR pass requires confirmation", 409)
    import qrcode  # lazy import so the rest of the API works even if the package is missing
    img = qrcode.make(f"SMARTSLOT:{b.code}")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return send_file(buf, mimetype="image/png")


@bp.get("/<int:bid>/receipt.pdf")
@roles_required("customer")
def receipt(u, bid):
    b = _own(u, bid)
    if not b:
        return err("Booking not found", 404)
    if b.status not in ("confirmed", "completed"):
        return err("Confirmation requires an accepted appointment", 409)
    from reportlab.lib.pagesizes import A5
    from reportlab.pdfgen import canvas
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A5)
    w, h = A5
    c.setFont("Helvetica-Bold", 18)
    c.drawString(40, h - 60, "SmartSlot Booking Confirmation")
    c.setFont("Helvetica", 12)
    lines = [f"Business: {b.business.name}", f"Service: {b.service.name}",
             f"When: {b.start_dt:%a %d %b %Y, %H:%M} - {b.end_dt:%H:%M}",
             f"Price: {(b.total_price if b.total_price is not None else b.service.price):.2f}", f"Status: {b.status}", f"Booking code: {b.code}"]
    y = h - 100
    for ln in lines:
        c.drawString(40, y, ln)
        y -= 22
    c.showPage()
    c.save()
    buf.seek(0)
    return send_file(buf, mimetype="application/pdf", download_name=f"booking-{b.id}.pdf")
