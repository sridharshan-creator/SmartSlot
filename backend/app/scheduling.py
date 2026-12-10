from datetime import datetime, timedelta
from sqlalchemy import or_
from .extensions import db
from .models import Booking, Closure, Notification
from .transactions import begin_booking_write, is_busy, BookingBusy
from sqlalchemy.exc import OperationalError

def notify(uid, message):
    db.session.add(Notification(user_id=uid, message=message[:500]))

def expire_requests(now=None, *, commit=True):
    """Caller must hold the scheduling write reservation."""
    now = now or datetime.now()
    rows = Booking.query.filter(Booking.status.in_(["pending", "quoted"]), Booking.response_deadline <= now).all()
    for b in rows:
        old_status = b.status
        reason = "Customer quote response deadline passed" if old_status == "quoted" else "Provider response deadline passed"
        changed = Booking.query.filter(Booking.id == b.id, Booking.status == old_status,
            Booking.response_deadline == b.response_deadline, Booking.response_deadline <= now).update(
            {"status": "expired", "status_reason": reason}, synchronize_session="fetch")
        if changed:
            notify(b.customer_id, f"Appointment #{b.id} expired: {b.service.name}. {reason}.")
            notify(b.business.owner_id, f"Appointment #{b.id} expired. {reason}.")
    if commit:
        db.session.commit()

def expire_due_requests():
    """Cheap read-only probe; serialize only if expiration work is due."""
    now = datetime.now()
    due = Booking.query.filter(Booking.status.in_(["pending", "quoted"]),
        Booking.response_deadline <= now).with_entities(Booking.id).first()
    db.session.rollback()
    if due:
        try:
            begin_booking_write()
            expire_requests()
        except OperationalError as exc:
            db.session.rollback()
            if is_busy(exc):
                raise BookingBusy() from exc
            raise

def lead(service):
    return max(service.lead_minutes, 120 if service.business.category == "Salon" else 0)

def blocked(service, start, end):
    return Closure.query.filter(Closure.business_id == service.business_id,
        or_(Closure.service_id == None, Closure.service_id == service.id),
        Closure.start_dt < end, or_(Closure.end_dt == None, Closure.end_dt > start)).first() is not None

def reopened(service, start, end, now=None):
    """Only a customer-cancelled interval for the same service can qualify."""
    now = now or datetime.now()
    if not service.last_minute_enabled or service.booking_type == "request":
        return False
    if start <= now or start >= now + timedelta(minutes=lead(service)):
        return False
    minimum = max(service.last_minute_notice, 120 if service.business.category == "Salon" else 0)
    if start < now + timedelta(minutes=minimum):
        return False
    return Booking.query.filter(Booking.service_id == service.id,
        Booking.status == "cancelled", Booking.cancelled_by == "customer",
        Booking.start_dt <= start, Booking.end_dt >= end).first() is not None

def cancellation_notice(service, last_minute=False):
    # Reopened reservations have a separately disclosed two-hour notice.
    return 120 if last_minute else service.cancellation_minutes

def deadline(service, start, now, last_minute=False):
    minutes = service.approval_minutes or (1440 if service.booking_type in ("event","request") else 0)
    if last_minute and service.last_minute_approval and not minutes:
        minutes = 60
    if not minutes:
        return None
    limit = now + timedelta(minutes=minutes)
    return limit if service.booking_type == "request" else min(limit, start - timedelta(minutes=cancellation_notice(service,last_minute)))

def available_seats(service, start, end, exclude=None):
    if not service.active or not service.business.is_active or not service.business.owner.is_active:
        return 0
    now = datetime.now()
    q = Booking.query.filter(Booking.business_id == service.business_id,
        or_(Booking.status == "confirmed",
            (Booking.status == "completed") & (Booking.booking_type != "request") & (Booking.end_dt > now),
            Booking.status.in_(["pending","quoted"]) & (Booking.response_deadline > now)))
    if exclude is not None:
        q = q.filter(Booking.id != exclude)
    if blocked(service, start, end):
        return 0
    if service.booking_type == "request":
        return max(0, service.capacity - q.filter(Booking.service_id == service.id).count())
    rows = q.filter(Booking.booking_type != "request", Booking.start_dt < end, Booking.end_dt > start).all()
    points = {start} | {b.start_dt for b in rows if start < b.start_dt < end}
    result = service.capacity
    for point in points:
        active = [b for b in rows if b.start_dt <= point < b.end_dt]
        result = min(result, service.capacity - sum(b.service_id == service.id for b in active))
        if service.business.category == "Photography":
            result = min(result, service.business.capacity - len(active))
    return max(0, result)

def within_working_hours(service, start, end):
    from .models import Availability
    if service.booking_type not in ("fixed", "hourly"):
        return True
    rules = Availability.query.filter_by(business_id=service.business_id, weekday=start.weekday()).all()
    return any(datetime.combine(start.date(),r.start_time) <= start and end <= datetime.combine(start.date(),r.end_time)
               and (start-datetime.combine(start.date(),r.start_time)).total_seconds() % (1800 if service.booking_type=="hourly" else service.duration_min*60)==0 for r in rules)


def validate_period(service, start, end, exclude=None):
    now = datetime.now()
    special = reopened(service,start,end,now)
    if start <= now or (start < now + timedelta(minutes=lead(service)) and not special):
        return False
    due = deadline(service,start,now,special)
    if due and due <= now:
        return False
    if not within_working_hours(service,start,end):
        return False
    return available_seats(service,start,end,exclude)>0


def reopened_intervals(service, now=None):
    now = now or datetime.now()
    if not service.last_minute_enabled or service.booking_type == "request":
        return []
    rows = Booking.query.filter(Booking.service_id==service.id, Booking.status=="cancelled",
        Booking.cancelled_by=="customer", Booking.start_dt>now,
        Booking.start_dt<now+timedelta(minutes=lead(service))).order_by(Booking.start_dt).all()
    result = {}
    for b in rows:
        start,end=b.start_dt,b.end_dt
        if service.booking_type=="event" and not timedelta(hours=service.min_hours)<=end-start<=timedelta(hours=service.max_hours):
            continue
        if reopened(service,start,end,now) and validate_period(service,start,end):
            key=start.strftime("%Y-%m-%d %H:%M")
            result[(start,end)]={"start":key,"end":end.strftime("%Y-%m-%d %H:%M"),
                "available_seats":available_seats(service,start,end)}
    return list(result.values())
