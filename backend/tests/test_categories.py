from app.extensions import db
from app.models import User
from .test_api import client, reg, auth, setup_provider

def test_category_validation_and_admin_reassignment(client):
    assert "Clinic" in client.get("/api/business-categories").get_json()
    bad = dict(name="Provider", email="category@example.test", password="longenough", role="provider",
               business={"name":"Demo", "category":"made up category"})
    assert reg(client, **bad).status_code == 400
    bad["business"]["category"] = "medical"
    r = reg(client, **bad)
    assert r.status_code == 201
    token = r.get_json()["token"]
    business = client.get("/api/provider/business", headers=auth(token)).get_json()
    assert business["category"] == "Clinic"
    bid = business["id"]
    assert client.put("/api/provider/business", headers=auth(token), json={"category":"invalid"}).status_code == 400
    url = f"/api/admin/businesses/{bid}/category"
    assert client.put(url, headers=auth(token), json={"category":"Salon"}).status_code == 403
    with client.application.app_context():
        admin = User(name="Admin", email="category-admin@example.test", role="admin")
        admin.set_password("longenough")
        db.session.add(admin)
        db.session.commit()
    admin_token = client.post("/api/auth/login", json={"email":"category-admin@example.test","password":"longenough"}).get_json()["token"]
    assert client.put(url, headers=auth(admin_token), json={"category":"Salon"}).status_code == 200
    assert client.get("/api/provider/business", headers=auth(token)).get_json()["category"] == "Salon"
