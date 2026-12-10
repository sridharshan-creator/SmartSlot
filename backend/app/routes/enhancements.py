"""Customer saved businesses and scoped reporting/calendar queries."""
import csv
import io
from datetime import datetime, timedelta
from flask import Blueprint, jsonify, request, send_file
from sqlalchemy import or_
from sqlalchemy.orm import joinedload
from ..extensions import db
from ..models import Favourite, Business, Booking, Closure
from ..utils import roles_required, err

bp = Blueprint("enhancements", __name__, url_prefix="/api")
STATUSES = ("confirmed", "pending", "quoted", "completed", "cancelled", "rejected", "expired", "no_show")


@bp.get("/favourites")
@roles_required("customer")
def favourites(u):
    rows = Favourite.query.filter_by(customer_id=u.id).order_by(Favourite.created_at.desc()).all()
    return jsonify([dict(id=r.business_id, name=r.business.name, city=r.business.city,
        category=r.business.category, active=r.business.is_active and r.business.owner.is_active)
        for r in rows if r.business])


@bp.put("/favourites/<int:bid>")
@roles_required("customer", booking_write=True)
def save_favourite(u, bid):
    b = db.session.get(Business, bid)
    if not b or not b.is_active or not b.owner.is_active:
        return err("Business unavailable", 404)
    if not db.session.get(Favourite, (u.id, bid)):
        db.session.add(Favourite(customer_id=u.id, business_id=bid))
    db.session.commit()
    return jsonify(ok=True)


@bp.delete("/favourites/<int:bid>")
@roles_required("customer", booking_write=True)
def remove_favourite(u, bid):
    r = db.session.get(Favourite, (u.id, bid))
    if r:
        db.session.delete(r)
    db.session.commit()
    return jsonify(ok=True)


def dates(max_days):
    try:
        start = datetime.strptime(request.args.get("from", ""), "%Y-%m-%d")
        last = datetime.strptime(request.args.get("to", ""), "%Y-%m-%d")
        end = last + timedelta(days=1)
        if not 1 <= (end-start).days <= max_days:
            return None
        return start, end
    except (ValueError, OverflowError):
        return None


def booking_rows(u):
    q = Booking.query.options(joinedload(Booking.business), joinedload(Booking.service))
    if u.role == "provider":
        q = q.filter(Booking.business_id == u.business.id)
    elif u.role == "customer":
        q = q.filter(Booking.customer_id == u.id)
    return q


@bp.get("/provider/calendar")
@roles_required("provider")
def calendar(u):
    span = dates(31)
    if not span:
        return err("Choose a date range of 1 to 31 days")
    start, end = span
    rows = booking_rows(u).filter(Booking.start_dt < end, Booking.end_dt > start,
        Booking.status.in_(("confirmed","pending","quoted","completed"))).order_by(Booking.start_dt).all()
    closures = Closure.query.filter(Closure.business_id == u.business.id, Closure.start_dt < end,
        or_(Closure.end_dt.is_(None), Closure.end_dt > start)).order_by(Closure.start_dt).all()
    # Project delivery is a milestone, not a continuous appointment.
    return jsonify(bookings=[dict(id=b.id, service=b.service.name, service_id=b.service_id,
        customer=b.customer.name, type=b.booking_type, status=b.status,
        start=b.start_dt.isoformat(), end=b.end_dt.isoformat()) for b in rows],
        closures=[c.to_dict() for c in closures])


def report_rows(u):
    span = dates(366)
    if not span:
        return None
    start,end = span
    q = booking_rows(u).filter(Booking.start_dt >= start, Booking.start_dt < end)
    status = request.args.get("status", "all")
    if status != "all":
        if status not in STATUSES:
            return None
        q = q.filter(Booking.status == status)
    return q.order_by(Booking.start_dt.desc(), Booking.id.desc()).all()


def amount(b):
    return b.total_price if b.total_price is not None else b.service.price


@bp.get("/reports/summary")
@roles_required("provider","admin","customer")
def summary(u):
    rows = report_rows(u)
    if rows is None:
        return err("Choose valid dates (up to 366 days) and status")
    counts = {s:sum(b.status == s for b in rows) for s in STATUSES}
    groups = {}
    for b in rows:
        key = b.business.category if u.role == "admin" else b.service.name
        g = groups.setdefault(key, {"name":key,"bookings":0,"completed":0,"completed_value":0})
        g["bookings"] += 1
        if b.status == "completed":
            g["completed"] += 1
            g["completed_value"] += amount(b)
    for g in groups.values():
        g["completed_value"] = round(g["completed_value"],2)
    return jsonify(total=len(rows), counts=counts, completed_value=round(sum(amount(b) for b in rows if b.status=="completed"),2),
        groups=sorted(groups.values(),key=lambda x:(-x["bookings"],x["name"])))


def safe_cell(value):
    # Prevent spreadsheet formula execution when opening user-supplied text in Excel.
    if not isinstance(value,str):
        return value
    if value.lstrip().startswith(("=", "+", "-", "@")) or value.startswith(("\t","\r","\n")):
        return "'" + value
    return value


@bp.get("/reports/bookings.csv")
@roles_required("provider","admin","customer")
def export_bookings(u):
    rows = report_rows(u)
    if rows is None:
        return err("Choose valid dates (up to 366 days) and status")
    out = io.StringIO(newline="")
    writer = csv.writer(out)
    writer.writerow(["Booking ID","Business","Category","Service","Type","Start","End / delivery","Status","Booking value INR"])
    for b in rows:
        writer.writerow([safe_cell(x) for x in (b.id,b.business.name,b.business.category,b.service.name,b.booking_type,
            b.start_dt.strftime("%Y-%m-%d %H:%M"),b.end_dt.strftime("%Y-%m-%d %H:%M"),b.status,round(amount(b),2))])
    return send_file(io.BytesIO(out.getvalue().encode("utf-8-sig")), mimetype="text/csv",
        as_attachment=True, download_name="smartslot-bookings.csv")
