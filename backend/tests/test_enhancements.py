from datetime import timedelta
from .test_concurrency import app, setup, auth, booking
from app.models import Business
from app.extensions import db

def test_favourites_are_private_and_idempotent(app):
    p,a,b,ids,start=setup(app)
    with app.app_context():
        bid=Business.query.first().id
    with app.test_client() as c:
        for _ in range(2):
            assert c.put(f"/api/favourites/{bid}",headers=auth(a)).status_code==200
        assert len(c.get("/api/favourites",headers=auth(a)).get_json())==1
        assert c.get("/api/favourites",headers=auth(b)).get_json()==[]
        assert c.get("/api/favourites",headers=auth(p)).status_code==403
        assert c.delete(f"/api/favourites/{bid}",headers=auth(a)).status_code==200
        assert c.get("/api/favourites",headers=auth(a)).get_json()==[]

def test_report_and_calendar_scope(app):
    p,a,b,ids,start=setup(app)
    with app.test_client() as c:
        assert c.post("/api/bookings",headers=auth(a),json=booking(a,ids[0],start)[2]).status_code==201
        date=start.date().isoformat()
        params=f"?from={date}&to={date}"
        assert c.get("/api/reports/summary"+params,headers=auth(a)).get_json()["total"]==1
        assert c.get("/api/reports/summary"+params,headers=auth(b)).get_json()["total"]==0
        assert c.get("/api/reports/summary"+params,headers=auth(p)).get_json()["total"]==1
        result=c.get("/api/reports/bookings.csv"+params,headers=auth(p))
        assert result.status_code==200 and "Booking ID" in result.get_data(as_text=True)
        assert c.get("/api/provider/calendar"+params,headers=auth(a)).status_code==403
        assert len(c.get("/api/provider/calendar"+params,headers=auth(p)).get_json()["bookings"])==1
        assert c.get("/api/reports/summary?from=2020-01-01&to=2025-01-01",headers=auth(a)).status_code==400
