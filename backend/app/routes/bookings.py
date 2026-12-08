import io
from datetime import datetime, timedelta, date
from flask import Blueprint, request, jsonify, send_file, current_app
from ..extensions import db
from ..models import Booking, Service
from ..utils import err, roles_required, generate_slots
from ..scheduling import deadline, notify

bp = Blueprint("bookings", __name__, url_prefix="/api/bookings")


@bp.post("")
@roles_required("customer")
def create(u):
    d = request.get_json(silent=True) or {}
    s = Service.query.get(d.get("service_id")) if isinstance(d.get("service_id"), int) else None
    if not s or not s.active or not s.business.is_active:
        return err("Service not found", 404)
    try:
        start = datetime.strptime(d.get("start", ""), "%Y-%m-%d %H:%M")
    except ValueError:
        return err("start must be 'YYYY-MM-DD HH:MM'")
    if start.date() > date.today() + timedelta(days=current_app.config["BOOKING_WINDOW_DAYS"]):
        return err("Too far in the future")
    # Re-check against freshly generated slots (validates working hours, past times and capacity)
    ok = any(sl["start"] == d["start"] and sl["available"] for sl in generate_slots(s, start.date()))
    if not ok:
        return err("That slot is no longer available", 409)
    # Prevent overlapping bookings for the same customer and service
    end = start + timedelta(minutes=s.duration_min)
    clash = Booking.query.filter(Booking.customer_id == u.id, Booking.service_id == s.id, Booking.status.in_(["confirmed", "pending"]),
                                 Booking.start_dt < end, Booking.end_dt > start).first()
    if clash:
        return err("You already have a booking for this service at that time", 409)
    b = Booking(customer_id=u.id, business_id=s.business_id, service_id=s.id, start_dt=start, end_dt=end,
                notes=(d.get("notes") or "")[:300] if isinstance(d.get("notes"), str) else "")
    b.response_deadline = deadline(s, start, datetime.now())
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
@roles_required("customer")
def cancel(u, bid):
    b = _own(u, bid)
    if not b:
        return err("Booking not found", 404)
    if b.status not in ("confirmed", "pending"):
        return err(f"Booking is already {b.status}", 409)
    if b.status == "confirmed" and b.start_dt - datetime.now() < timedelta(hours=2):
        return err("Bookings can only be cancelled at least 2 hours before the start time", 409)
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
    if b.status != "confirmed":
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
             f"Price: {b.service.price:.2f}", f"Status: {b.status}", f"Booking code: {b.code}"]
    y = h - 100
    for ln in lines:
        c.drawString(40, y, ln)
        y -= 22
    c.showPage()
    c.save()
    buf.seek(0)
    return send_file(buf, mimetype="application/pdf", download_name=f"booking-{b.id}.pdf")
