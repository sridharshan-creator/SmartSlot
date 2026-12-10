from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from app.automation import run_automation
from app.extensions import db
from app.models import Booking, Notification
from .test_concurrency import app, setup, auth, booking


def make_booking(app, approval=0):
    _, a, _, ids, start = setup(app, approval=approval)
    with app.test_client() as c:
        response=c.post("/api/bookings",headers=auth(a),json=booking(a,ids[0],start)[2])
        assert response.status_code==201, response.get_json()
        return response.get_json()["id"], start


def scan(app, now):
    with app.app_context():
        run_automation(now)


def count(app, prefix):
    with app.app_context():
        return Notification.query.filter(Notification.message.startswith(prefix)).count()


def test_reminders_idempotent_across_sessions(app):
    _, start=make_booking(app)
    scan(app,start-timedelta(hours=23))
    scan(app,start-timedelta(hours=23))
    assert count(app,"Reminder:")==2
    scan(app,start-timedelta(minutes=45))
    scan(app,start-timedelta(minutes=44))
    assert count(app,"Reminder:")==4
    scan(app,start+timedelta(minutes=1))
    assert count(app,"Reminder:")==4


def test_late_start_and_rescheduled_reminders(app):
    bid,start=make_booking(app)
    scan(app,start-timedelta(minutes=30))
    assert count(app,"Reminder:")==2
    with app.app_context():
        b=db.session.get(Booking,bid)
        b.start_dt+=timedelta(days=1)
        b.end_dt+=timedelta(days=1)
        db.session.commit()
    scan(app,start+timedelta(hours=2))
    assert count(app,"Reminder:")==4
    with app.app_context():
        db.session.get(Booking,bid).status="cancelled"
        db.session.commit()
    scan(app,start+timedelta(hours=23,minutes=30))
    assert count(app,"Reminder:")==4


def test_pending_and_quote_expire_without_api_requests(app):
    bid,_=make_booking(app,approval=60)
    with app.app_context():
        b=db.session.get(Booking,bid)
        due=b.response_deadline
    scan(app,due-timedelta(minutes=30))
    scan(app,due-timedelta(minutes=29))
    assert count(app,"Action needed:")==1
    with app.app_context():
        b=db.session.get(Booking,bid)
        b.status="quoted"
        b.response_deadline=due+timedelta(hours=1)
        db.session.commit()
    scan(app,due+timedelta(minutes=30))
    assert count(app,"Action needed:")==2
    scan(app,due+timedelta(hours=1))
    scan(app,due+timedelta(hours=2))
    with app.app_context():
        assert db.session.get(Booking,bid).status=="expired"
        assert Notification.query.filter(Notification.message.contains("Customer quote response deadline passed")).count()==2


def test_parallel_worker_scans_do_not_duplicate(app):
    _,start=make_booking(app)
    now=start-timedelta(hours=12)
    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(lambda _: scan(app,now),range(2)))
    assert count(app,"Reminder:")==2
