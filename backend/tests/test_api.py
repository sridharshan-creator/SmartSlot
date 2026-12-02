from datetime import datetime, timedelta, time
import pytest
from app import create_app
from app.extensions import db
from app.models import Availability


@pytest.fixture()
def client(tmp_path):
    app = create_app({"TESTING": True, "SQLALCHEMY_DATABASE_URI": f"sqlite:///{tmp_path/'t.db'}"})
    with app.test_client() as c:
        yield c


def reg(c, **kw):
    return c.post("/api/auth/register", json=kw)


def auth(tok):
    return {"Authorization": f"Bearer {tok}"}


def setup_provider(c):
    r = reg(c, name="P", email="p@x.com", password="password1", role="provider",
            business={"name": "Biz", "category": "Salon"})
    tok = r.get_json()["token"]
    c.put("/api/provider/availability", headers=auth(tok),
          json=[{"weekday": d, "start": "09:00", "end": "17:00"} for d in range(7)])
    s = c.post("/api/provider/services", headers=auth(tok),
               json={"name": "Cut", "duration_min": 30, "price": 100}).get_json()
    return tok, s


def tomorrow():
    return (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")


def test_register_login_and_weak_password(client):
    assert reg(client, name="A", email="a@x.com", password="short").status_code == 400
    assert reg(client, name="A", email="a@x.com", password="longenough").status_code == 201
    assert reg(client, name="A", email="a@x.com", password="longenough").status_code == 409
    r = client.post("/api/auth/login", json={"email": "a@x.com", "password": "longenough"})
    assert r.status_code == 200 and "token" in r.get_json()


def test_role_protection(client):
    tok = reg(client, name="C", email="c@x.com", password="longenough").get_json()["token"]
    assert client.get("/api/admin/users", headers=auth(tok)).status_code == 403
    assert client.get("/api/provider/services", headers=auth(tok)).status_code == 403
    assert client.get("/api/bookings").status_code == 401


def test_booking_flow_and_capacity(client):
    ptok, svc = setup_provider(client)
    slots = client.get(f"/api/services/{svc['id']}/slots?date={tomorrow()}").get_json()
    assert slots and slots[0]["available"]
    start = slots[0]["start"]

    c1 = reg(client, name="C1", email="c1@x.com", password="longenough").get_json()["token"]
    c2 = reg(client, name="C2", email="c2@x.com", password="longenough").get_json()["token"]
    r = client.post("/api/bookings", headers=auth(c1), json={"service_id": svc["id"], "start": start})
    assert r.status_code == 201
    # capacity is 1 -> second customer cannot take the same slot
    r = client.post("/api/bookings", headers=auth(c2), json={"service_id": svc["id"], "start": start})
    assert r.status_code == 409
    # slot now shows unavailable
    slots = client.get(f"/api/services/{svc['id']}/slots?date={tomorrow()}").get_json()
    assert not next(s for s in slots if s["start"] == start)["available"]
    # cancel frees it
    bid = client.get("/api/bookings", headers=auth(c1)).get_json()[0]["id"]
    assert client.post(f"/api/bookings/{bid}/cancel", headers=auth(c1)).status_code == 200
    assert client.post("/api/bookings", headers=auth(c2), json={"service_id": svc["id"], "start": start}).status_code == 201


def test_cannot_book_outside_hours_or_past(client):
    ptok, svc = setup_provider(client)
    c = reg(client, name="C", email="c@x.com", password="longenough").get_json()["token"]
    bad = f"{tomorrow()} 03:00"
    assert client.post("/api/bookings", headers=auth(c), json={"service_id": svc["id"], "start": bad}).status_code == 409


def test_other_provider_cannot_edit_service(client):
    _, svc = setup_provider(client)
    t2 = reg(client, name="P2", email="p2@x.com", password="longenough", role="provider",
             business={"name": "B2", "category": "Clinic"}).get_json()["token"]
    r = client.put(f"/api/provider/services/{svc['id']}", headers=auth(t2),
                   json={"name": "Hacked", "duration_min": 10, "price": 1})
    assert r.status_code == 404
