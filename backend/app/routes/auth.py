import time
from collections import defaultdict
from flask import Blueprint, request, jsonify
from flask_jwt_extended import create_access_token
from ..extensions import db
from ..models import User, Business
from ..categories import canonical_category
from ..utils import err, clean, EMAIL_RE, roles_required

bp = Blueprint("auth", __name__, url_prefix="/api/auth")

# very small in-memory login throttle: 5 failures / 5 minutes per email+ip
_fails = defaultdict(list)
WINDOW, MAX_FAILS = 300, 5


def _throttled(key):
    now = time.time()
    _fails[key] = [t for t in _fails[key] if now - t < WINDOW]
    return len(_fails[key]) >= MAX_FAILS


def user_payload(u):
    d = u.to_dict()
    d["business_id"] = u.business.id if u.business else None
    return d


@bp.post("/register")
def register():
    d = request.get_json(silent=True) or {}
    name, email = clean(d.get("name"), 80), clean(d.get("email"), 120).lower()
    pw, role = d.get("password") or "", d.get("role", "customer")
    if not name or not EMAIL_RE.match(email):
        return err("Valid name and email are required")
    if len(pw) < 8:
        return err("Password must be at least 8 characters")
    if role not in ("customer", "provider"):
        return err("Role must be customer or provider")
    if User.query.filter_by(email=email).first():
        return err("Email already registered", 409)
    u = User(name=name, email=email, role=role)
    u.set_password(pw)
    db.session.add(u)
    db.session.flush()
    if role == "provider":
        b = d.get("business") or {}
        bname, cat = clean(b.get("name"), 120), canonical_category(b.get("category"))
        if not bname or not cat:
            db.session.rollback()
            return err("Business name and a valid listed category are required for providers")
        db.session.add(Business(owner_id=u.id, name=bname, category=cat, city=clean(b.get("city"), 80),
                                phone=clean(b.get("phone"), 30), description=clean(b.get("description"), 1000)))
    db.session.commit()
    token = create_access_token(identity=str(u.id))
    return jsonify(token=token, user=user_payload(u)), 201


@bp.post("/login")
def login():
    d = request.get_json(silent=True) or {}
    email = clean(d.get("email"), 120).lower()
    key = f"{email}|{request.remote_addr}"
    if _throttled(key):
        return err("Too many failed attempts. Try again in a few minutes.", 429)
    u = User.query.filter_by(email=email).first()
    if not u or not u.check_password(d.get("password") or ""):
        _fails[key].append(time.time())
        return err("Invalid email or password", 401)
    if not u.is_active:
        return err("Account disabled", 403)
    _fails.pop(key, None)
    return jsonify(token=create_access_token(identity=str(u.id)), user=user_payload(u))


@bp.get("/me")
@roles_required("customer", "provider", "admin")
def me(u):
    return jsonify(user=user_payload(u))
