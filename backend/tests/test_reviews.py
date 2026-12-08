from datetime import datetime, timedelta
from app.extensions import db
from app.models import Booking, User
from .test_api import client, reg, auth, setup_provider, tomorrow


def test_verified_review_lifecycle(client):
    provider, service = setup_provider(client)
    customer = reg(client, name="Reviewer", email="reviewer@example.test", password="longenough").get_json()["token"]
    other = reg(client, name="Other", email="other@example.test", password="longenough").get_json()["token"]
    result = client.post("/api/bookings", headers=auth(customer), json={"service_id": service["id"], "start": tomorrow()+" 09:00"})
    assert result.status_code == 201
    bid = result.get_json()["id"]
    business = result.get_json()["business"]["id"]
    url = f"/api/bookings/{bid}/review"
    payload = {"rating": 5, "comment": "Good service"}
    assert client.post(url, headers=auth(customer), json=payload).status_code == 409
    assert client.post(url, headers=auth(other), json=payload).status_code == 404
    with client.application.app_context():
        db.session.get(Booking, bid).status = "completed"
        admin = User(name="Admin", email="admin@example.test", role="admin")
        admin.set_password("longenough")
        db.session.add(admin)
        db.session.commit()
    assert client.post(url, headers=auth(customer), json={"rating": 6}).status_code == 400
    assert client.post(url, headers=auth(customer), json=payload).status_code == 201
    assert client.post(url, headers=auth(customer), json=payload).status_code == 409
    summary = client.get(f"/api/businesses/{business}/reviews").get_json()
    assert summary["average_rating"] == 5 and summary["positive_percentage"] == 100
    assert client.get("/api/provider/reviews", headers=auth(provider)).get_json()["review_count"] == 1
    assert client.put(url, headers=auth(customer), json={"rating": 2}).status_code == 200
    assert client.get(f"/api/businesses/{business}").get_json()["positive_percentage"] == 0
    assert client.get("/api/admin/reviews", headers=auth(other)).status_code == 403
    assert client.delete(url, headers=auth(other)).status_code == 404
    assert client.delete(url, headers=auth(customer)).status_code == 200
    assert client.get(f"/api/businesses/{business}").get_json()["review_count"] == 0
    review = client.post(url, headers=auth(customer), json=payload).get_json()
    token = client.post("/api/auth/login", json={"email":"admin@example.test","password":"longenough"}).get_json()["token"]
    assert client.delete(f"/api/admin/reviews/{review['id']}", headers=auth(token)).status_code == 200
    assert client.get(f"/api/businesses/{business}").get_json()["average_rating"] is None
