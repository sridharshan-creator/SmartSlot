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


def test_independent_service_capacity_and_duplicate_booking(client):
    ptok, first = setup_provider(client)
    assert client.put(f"/api/provider/services/{first['id']}", headers=auth(ptok),
                      json={**first, "capacity": 5}).status_code == 200
    second = client.post("/api/provider/services", headers=auth(ptok),
                         json={"name": "Follow-up", "duration_min": 15, "price": 50, "capacity": 3}).get_json()
    token = reg(client, name="C", email="c@x.com", password="longenough").get_json()["token"]
    start = f"{tomorrow()} 09:00"
    def book(service):
        return client.post("/api/bookings", headers=auth(token), json={"service_id": service['id'], "start": start})
    def seats(service):
        return client.get(f"/api/services/{service['id']}/slots?date={tomorrow()}").get_json()[0]["available_seats"]
    assert book(first).status_code == 201
    assert seats(first) == 4
    assert seats(second) == 3
    assert book(second).status_code == 201
    assert seats(second) == 2
    assert book(first).status_code == 409
    assert seats(first) == 4


@pytest.mark.parametrize('actor', ['customer', 'provider'])
@pytest.mark.parametrize('offset,customer_can_cancel,provider_can_complete', [
    (121, True, False), (120, True, False), (119, False, False),
    (1, False, False), (0, False, False), (-1, False, False),
    (-14, False, False), (-15, False, True), (-16, False, True),
])
def test_booking_time_rules(client, monkeypatch, offset, customer_can_cancel, provider_can_complete, actor):
    from app.routes import bookings, provider
    from app import models
    ptok, svc = setup_provider(client)
    ctok = reg(client, name='C', email='c@x.com', password='longenough').get_json()['token']
    start = f'{tomorrow()} 09:00'
    response = client.post('/api/bookings', headers=auth(ctok), json={'service_id': svc['id'], 'start': start})
    assert response.status_code == 201
    bid = response.get_json()['id']
    fixed_now = datetime.strptime(start, '%Y-%m-%d %H:%M') - timedelta(minutes=offset)
    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return fixed_now
    for module in (bookings, provider, models):
        monkeypatch.setattr(module, 'datetime', Clock)
    if offset <= 0:
        assert client.post(f'/api/provider/bookings/{bid}/status', headers=auth(ptok), json={'status':'check_in'}).status_code == 200
    row = client.get('/api/bookings', headers=auth(ctok)).get_json()[0]
    assert row['can_customer_cancel'] == customer_can_cancel
    assert row['can_provider_cancel'] == customer_can_cancel
    assert row['can_provider_complete'] == provider_can_complete
    url = f'/api/provider/bookings/{bid}/status'
    if not provider_can_complete:
        assert client.post(url, headers=auth(ptok), json={'status':'completed'}).status_code == 409
    if actor == 'customer':
        r = client.post(f'/api/bookings/{bid}/cancel', headers=auth(ctok))
    else:
        r = client.post(url, headers=auth(ptok), json={'status':'cancelled'})
    assert r.status_code == (200 if customer_can_cancel else 409)
    if not customer_can_cancel:
        assert client.post(url, headers=auth(ptok), json={'status':'cancelled'}).status_code == 409
        if provider_can_complete:
            assert client.post(url, headers=auth(ptok), json={'status':'completed'}).status_code == 200
    assert client.post(url, headers=auth(ptok), json={'status':'cancelled'}).status_code == 409


@pytest.mark.parametrize("method", ["manual", "qr"])
def test_early_checkin_returns_toast_with_start_time(client, monkeypatch, method):
    from app.routes import provider, flexible
    from app.models import Booking
    ptok,svc=setup_provider(client)
    ctok=reg(client,name="Customer",email="checkin@x.com",password="longenough").get_json()["token"]
    start=tomorrow()+" 09:00"
    response=client.post("/api/bookings",headers=auth(ctok),json={"service_id":svc["id"],"start":start})
    assert response.status_code==201
    b=response.get_json()
    when=datetime.strptime(start,"%Y-%m-%d %H:%M")
    class Clock(datetime):
        @classmethod
        def now(cls,tz=None):
            return when-timedelta(minutes=1)
    monkeypatch.setattr(provider,"datetime",Clock)
    monkeypatch.setattr(flexible,"datetime",Clock)
    url,payload=(f"/api/provider/bookings/{b['id']}/status",{"status":"check_in"}) if method=="manual" else ("/api/provider/check-in",{"code":b["code"]})
    r=client.post(url,headers=auth(ptok),json=payload)
    assert r.status_code==409
    assert r.get_json()["toast_only"] is True
    assert when.strftime("%d %b %Y, %I:%M %p") in r.get_json()["error"]
    with client.application.app_context():
        assert db.session.get(Booking,b["id"]).checked_in_at is None
