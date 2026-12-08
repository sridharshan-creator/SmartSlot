from datetime import datetime, timedelta
from sqlalchemy import or_
from .extensions import db
from .models import Booking, Closure, Notification

def notify(uid, message):
    db.session.add(Notification(user_id=uid, message=message[:500]))

def expire_requests(now=None):
    now = now or datetime.now()
    rows = Booking.query.filter(Booking.status == "pending", Booking.response_deadline <= now).all()
    for b in rows:
        b.status, b.status_reason = "expired", "Provider response deadline passed"
        notify(b.customer_id, f"Appointment #{b.id} expired: {b.service.name}")
        notify(b.business.owner_id, f"Appointment #{b.id} expired")
    if rows:
        db.session.commit()

def lead(service):
    return max(service.lead_minutes, 120 if service.business.category == "Salon" else 0)

def blocked(service, start, end):
    return Closure.query.filter(Closure.business_id == service.business_id,
        or_(Closure.service_id == None, Closure.service_id == service.id),
        Closure.start_dt < end, or_(Closure.end_dt == None, Closure.end_dt > start)).first() is not None

def deadline(service, start, now):
    if not service.approval_minutes:
        return None
    return min(now + timedelta(minutes=service.approval_minutes), start - timedelta(hours=2))
