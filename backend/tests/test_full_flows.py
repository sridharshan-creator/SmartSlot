"""End-to-end API coverage for flexible bookings and availability changes."""
from datetime import datetime, timedelta
import pytest
from app.extensions import db
from app.models import Booking, Business, User
from .test_concurrency import app, setup, auth, booking


def configure(c,p,sid,kind):
    result=c.put(f"/api/provider/services/{sid}",headers=auth(p),json={
        "name":"Flexible service","duration_min":30,"price":100,"capacity":1,
        "booking_type":kind,"min_hours":1,"max_hours":8,"turnaround_days":3})
    assert result.status_code==200,result.get_json()


@pytest.mark.parametrize("kind",["hourly","event","request"])
def test_flexible_flow(app,kind):
    p,a,b,ids,start=setup(app)
    sid=ids[0]
    with app.test_client() as c:
        configure(c,p,sid,kind)
        payload=booking(a,sid,start)[2]
        payload.update(hours=2,end=(start+timedelta(hours=2)).strftime("%Y-%m-%d %H:%M"),notes="Project requirements")
        result=c.post("/api/bookings",headers=auth(a),json=payload)
        assert result.status_code==201,result.get_json()
        row=result.get_json()
        bid=row["id"]
        assert c.post("/api/bookings",headers=auth(b),json=payload).status_code==409
        if kind=="hourly":
            assert row["total_price"]==200 and row["status"]=="confirmed"
        else:
            assert row["status"]=="pending"
            result=c.post(f"/api/provider/bookings/{bid}/quote",headers=auth(p),json={
                "price":350,"delivery":(datetime.now()+timedelta(days=4)).isoformat()})
            assert result.status_code==200,result.get_json()
            url=f"/api/bookings/{bid}/quote"
            assert c.post(url,headers=auth(b),json={"accept":True}).status_code==404
            result=c.post(url,headers=auth(a),json={"accept":True})
            assert result.status_code==200,result.get_json()
            assert result.get_json()["status"]=="confirmed"
            assert result.get_json()["total_price"]==350


def test_disabled_provider_hidden_and_unbookable(app):
    p,a,b,ids,start=setup(app)
    with app.app_context():
        business=Business.query.first()
        bid=business.id
        business.owner.is_active=False
        db.session.commit()
    with app.test_client() as c:
        assert c.get("/api/businesses").get_json()==[]
        assert c.get(f"/api/businesses/{bid}").status_code==404
        assert c.get(f"/api/services/{ids[0]}/slots?date={start.date()}").status_code==404
        assert c.post("/api/bookings",headers=auth(a),json=booking(a,ids[0],start)[2]).status_code==404


def test_pending_approval_rechecks_working_hours(app):
    p,a,b,ids,start=setup(app,approval=60)
    with app.test_client() as c:
        result=c.post("/api/bookings",headers=auth(a),json=booking(a,ids[0],start)[2])
        assert result.status_code==201
        bid=result.get_json()["id"]
        assert c.put("/api/provider/availability",headers=auth(p),json=[]).status_code==200
        assert c.post(f"/api/provider/bookings/{bid}/status",headers=auth(p),json={"status":"confirmed"}).status_code==409


def test_closure_replacement_is_linked_and_single_use(app):
    p,a,b,ids,start=setup(app)
    with app.test_client() as c:
        result=c.post("/api/bookings",headers=auth(a),json=booking(a,ids[0],start)[2])
        assert result.status_code==201
        bid=result.get_json()["id"]
        closure=c.post("/api/provider/closures",headers=auth(p),json={
            "start":(start-timedelta(hours=1)).isoformat(),"end":(start+timedelta(hours=1)).isoformat(),
            "reason":"Maintenance","confirm_cancel":True})
        assert closure.status_code==201
        url=f"/api/bookings/{bid}/replacement"
        assert c.get(url,headers=auth(b)).status_code==404
        options=c.get(url,headers=auth(a)).get_json()
        assert options
        result=c.post(url,headers=auth(a),json={"start":options[0]["start"]})
        assert result.status_code==201,result.get_json()
        replacement=result.get_json()["id"]
        assert c.post(url,headers=auth(a),json={"start":options[0]["start"]}).status_code==409
        with app.app_context():
            original=db.session.get(Booking,bid)
            assert original.status=="cancelled" and original.replacement_booking_id==replacement
