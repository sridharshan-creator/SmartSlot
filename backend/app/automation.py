"""Local-server scheduling worker. All reminder claims and messages commit together."""
from datetime import datetime, timedelta
from threading import Event, Thread
from sqlalchemy import or_
from .extensions import db
from .models import Booking
from .scheduling import expire_requests, notify
from .transactions import begin_booking_write


def run_automation(now=None):
    begin_booking_write()
    now = now or datetime.now()
    expire_requests(now, commit=False)
    upcoming = Booking.query.filter(
        Booking.status == "confirmed", Booking.booking_type != "request",
        Booking.start_dt > now, Booking.start_dt <= now + timedelta(hours=24),
        Booking.checked_in_at.is_(None)).all()
    for b in upcoming:
        start = b.start_dt
        remaining = start - now
        hourly = remaining <= timedelta(hours=1)
        field = Booking.reminder_hour_start if hourly else Booking.reminder_day_start
        updates = {field.key: start}
        # Skip the obsolete day reminder when the first scan is already within one hour.
        if hourly:
            updates["reminder_day_start"] = start
        claimed = Booking.query.filter(
            Booking.id == b.id, Booking.status == "confirmed", Booking.start_dt == start,
            Booking.checked_in_at.is_(None), or_(field.is_(None), field != start)
        ).update(updates, synchronize_session=False)
        if claimed:
            when = start.strftime("%d %b %Y, %I:%M %p")
            window = "within an hour" if hourly else "within 24 hours"
            notify(b.customer_id, f"Reminder: {b.service.name} at {b.business.name} is scheduled {window}, on {when}. Booking #{b.id}.")
            notify(b.business.owner_id, f"Reminder: {b.service.name} for {b.customer.name} is scheduled {window}, on {when}. Booking #{b.id}.")
    pending = Booking.query.filter(
        Booking.status.in_(["pending", "quoted"]), Booking.response_deadline > now,
        Booking.response_deadline <= now + timedelta(hours=1)).all()
    for b in pending:
        status, due = b.status, b.response_deadline
        key = status + ":" + due.isoformat()
        claimed = Booking.query.filter(
            Booking.id == b.id, Booking.status == status, Booking.response_deadline == due,
            or_(Booking.reminder_response_key.is_(None), Booking.reminder_response_key != key)
        ).update({"reminder_response_key": key}, synchronize_session=False)
        if claimed:
            when = due.strftime("%d %b %Y, %I:%M %p")
            if status == "pending":
                notify(b.business.owner_id, f"Action needed: respond to booking #{b.id} ({b.service.name}) by {when} before it expires.")
            else:
                notify(b.customer_id, f"Action needed: accept or decline the quote for booking #{b.id} ({b.service.name}) by {when}.")
    db.session.commit()


def start_worker(app, interval=30):
    stop = Event()
    def loop():
        while not stop.is_set():
            with app.app_context():
                try:
                    run_automation()
                except Exception:
                    db.session.rollback()
                    app.logger.exception("SmartSlot automation scan failed")
            stop.wait(interval)
    thread = Thread(target=loop, name="smartslot-automation", daemon=True)
    thread.start()
    return stop
