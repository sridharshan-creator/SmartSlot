"""File-backed SQLite tests: independent requests contend for the same reservation."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from threading import Barrier

import pytest
from app import create_app
from app.models import Booking


@pytest.fixture
def app(tmp_path):
    return create_app({"TESTING": True, "SQLALCHEMY_DATABASE_URI": f"sqlite:///{tmp_path / 'race.db'}"})


def register(c, email, role="customer", category="Clinic"):
    data = {"name": email.split("@")[0], "email": email, "password": "longenough", "role": role}
    if role == "provider":
        data["business"] = {"name": "Race clinic", "category": category}
    result = c.post("/api/auth/register", json=data)
    assert result.status_code == 201, result.get_json()
    return result.get_json()["token"]


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def setup(app, category="Clinic", capacity=1, approval=0):
    with app.test_client() as c:
        p = register(c, "provider@race.test", "provider", category)
        assert c.put("/api/provider/availability", headers=auth(p), json=[
            {"weekday": i, "start": "09:00", "end": "18:00"} for i in range(7)
        ]).status_code == 200
        ids = []
        for name in ("First", "Second"):
            result = c.post("/api/provider/services", headers=auth(p), json={
                "name": name, "duration_min": 30, "price": 100, "capacity": capacity,
                "approval_minutes": approval
            })
            assert result.status_code == 201, result.get_json()
            ids.append(result.get_json()["id"])
        a = register(c, "a@race.test")
        b = register(c, "b@race.test")
    start = (datetime.now()+timedelta(days=3)).replace(hour=10, minute=0, second=0, microsecond=0)
    return p, a, b, ids, start


def race(app, requests):
    barrier = Barrier(len(requests))
    def submit(args):
        url, token, payload = args
        with app.test_client() as c:
            barrier.wait(timeout=10)
            result = c.post(url, headers=auth(token), json=payload)
            return result.status_code, result.get_json()
    with ThreadPoolExecutor(max_workers=len(requests)) as pool:
        return list(pool.map(submit, requests))


def booking(token, sid, start):
    return ("/api/bookings", token, {"service_id": sid, "start": start.strftime("%Y-%m-%d %H:%M")})


@pytest.mark.parametrize("approval", [0, 60])
def test_last_seat_parallel(app, approval):
    _, a, b, ids, start = setup(app, approval=approval)
    results = race(app, [booking(a, ids[0], start), booking(b, ids[0], start)])
    assert sorted(x[0] for x in results) == [201, 409], results
    with app.app_context():
        assert Booking.query.count() == 1
        assert Booking.query.first().status == ("pending" if approval else "confirmed")


def test_shared_photography_team_parallel(app):
    _, a, b, ids, start = setup(app, "Photography")
    results = race(app, [booking(a, ids[0], start), booking(b, ids[1], start)])
    assert sorted(x[0] for x in results) == [201, 409], results


def test_parallel_duplicate_same_customer(app):
    _, a, _, ids, start = setup(app, capacity=2)
    results = race(app, [booking(a, ids[0], start), booking(a, ids[0], start)])
    assert sorted(x[0] for x in results) == [201, 409], results


def test_reschedule_and_new_booking_compete(app):
    _, a, b, ids, start = setup(app)
    with app.test_client() as c:
        result = c.post("/api/bookings", headers=auth(a), json=booking(a, ids[0], start)[2])
        assert result.status_code == 201
        bid = result.get_json()["id"]
    target = start + timedelta(hours=1)
    results = race(app, [
        (f"/api/bookings/{bid}/reschedule", a, {"start": target.isoformat()}),
        booking(b, ids[0], target)
    ])
    codes = [x[0] for x in results]
    assert codes in ([200,409],[409,201]), results
    with app.app_context():
        assert Booking.query.filter_by(start_dt=target, status="confirmed").count() == 1


def test_closure_and_booking_compete(app):
    p, a, _, ids, start = setup(app)
    results = race(app, [
        ("/api/provider/closures", p, {"start": (start-timedelta(hours=1)).isoformat(),
          "end": (start+timedelta(hours=2)).isoformat(), "reason": "Planned maintenance", "confirm_cancel": True}),
        booking(a, ids[0], start)
    ])
    assert results[0][0] == 201, results
    assert results[1][0] in (201,409), results
    with app.app_context():
        assert Booking.query.filter_by(status="confirmed").count() == 0


def test_invalid_request_releases_reservation(app):
    _, a, b, ids, start = setup(app)
    with app.test_client() as c:
        assert c.post("/api/bookings", headers=auth(a), json={"service_id":ids[0],"start":"bad"}).status_code == 400
        assert c.post("/api/bookings", headers=auth(b), json=booking(b,ids[0],start)[2]).status_code == 201
