from app.extensions import db
from app.models import User
from .test_concurrency import app, register, auth


def test_password_invalidates_all_old_tokens(app):
    with app.test_client() as c:
        first = register(c,"security@race.test")
        second = c.post("/api/auth/login",json={"email":"security@race.test","password":"longenough"}).get_json()["token"]
        assert c.post("/api/auth/me/password",headers=auth(first),json={"current_password":"longenough","new_password":"different-password"}).status_code == 200
        for token in (first,second):
            assert c.get("/api/auth/me",headers=auth(token)).status_code == 401
        fresh = c.post("/api/auth/login",json={"email":"security@race.test","password":"different-password"})
        assert fresh.status_code == 200
        assert c.get("/api/auth/me",headers=auth(fresh.get_json()["token"])).status_code == 200


def test_deactivation_reactivation_revokes_old_token(app):
    with app.app_context():
        admin=User(name="Admin",email="admin@race.test",role="admin")
        admin.set_password("longenough")
        db.session.add(admin)
        db.session.commit()
    with app.test_client() as c:
        token=register(c,"customer@race.test")
        uid=c.get("/api/auth/me",headers=auth(token)).get_json()["user"]["id"]
        at=c.post("/api/auth/login",json={"email":"admin@race.test","password":"longenough"}).get_json()["token"]
        url=f"/api/admin/users/{uid}/active"
        assert c.post(url,headers=auth(at),json={"active":"false"}).status_code == 400
        assert c.post(url,headers=auth(at),json={"active":False}).status_code == 200
        assert c.get("/api/auth/me",headers=auth(token)).status_code == 401
        assert c.post(url,headers=auth(at),json={"active":True}).status_code == 200
        assert c.get("/api/auth/me",headers=auth(token)).status_code == 401
        assert c.post("/api/auth/login",json={"email":"customer@race.test","password":"longenough"}).status_code == 200


def test_token_cannot_authenticate_reused_user_id(app):
    with app.test_client() as c:
        token=register(c,"original@race.test")
        uid=c.get("/api/auth/me",headers=auth(token)).get_json()["user"]["id"]
    with app.app_context():
        db.session.delete(db.session.get(User,uid))
        db.session.flush()
        replacement=User(id=uid,name="Replacement",email="replacement@race.test",role="customer")
        replacement.set_password("longenough")
        db.session.add(replacement)
        db.session.commit()
    with app.test_client() as c:
        assert c.get("/api/auth/me",headers=auth(token)).status_code == 401


def test_malformed_payloads_return_client_errors(app):
    with app.test_client() as c:
        for payload in ([1], "bad", 123):
            assert c.post("/api/auth/register",json=payload).status_code == 400
        assert c.post("/api/auth/register",json={"name":"A","email":"bad@race.test","password":12345678}).status_code == 400
        token=register(c,"valid@race.test")
        assert c.post("/api/bookings",headers=auth(token),json=[1]).status_code == 400
        assert c.post("/api/bookings",headers=auth(token),json={"service_id":True}).status_code == 404
