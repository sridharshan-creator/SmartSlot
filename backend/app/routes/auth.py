import time
from collections import defaultdict
from flask import Blueprint, request, jsonify
from flask_jwt_extended import create_access_token
from ..extensions import db
from ..models import User, Business, Booking, Review
from sqlalchemy.exc import IntegrityError
from math import isfinite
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
    d.update(phone=u.phone, city=u.city, address=u.address, preferred_latitude=u.preferred_latitude, preferred_longitude=u.preferred_longitude)
    return d


@bp.post("/register")
def register():
    d = request.get_json(silent=True) or {}
    name, email = clean(d.get("name"), 80), clean(d.get("email"), 120).lower()
    pw, role = d.get("password") or "", d.get("role", "customer")
    if not name or not EMAIL_RE.match(email):
        return err("Valid name and email are required")
    if not isinstance(pw, str) or not 8 <= len(pw) <= 128:
        return err("Password must be 8 to 128 characters")
    if role not in ("customer", "provider"):
        return err("Role must be customer or provider")
    if role == "provider" and not isinstance(d.get("business"), dict):
        return err("Business details are required for providers")
    if User.query.filter_by(email=email).first():
        return err("Email already registered", 409)
    u = User(name=name, email=email, role=role)
    u.set_password(pw)
    db.session.add(u)
    try:
        db.session.flush()
    except IntegrityError:
        db.session.rollback()
        return err("Email already registered", 409)
    if role == "provider":
        b = d.get("business") or {}
        bname, cat = clean(b.get("name"), 120), canonical_category(b.get("category"))
        if not bname or not cat:
            db.session.rollback()
            return err("Business name and a valid listed category are required for providers")
        db.session.add(Business(owner_id=u.id, name=bname, category=cat, city=clean(b.get("city"), 80),
                                phone=clean(b.get("phone"), 30), description=clean(b.get("description"), 1000)))
    token = create_access_token(identity=str(u.id), additional_claims={"session_key": u.session_key})
    db.session.commit()
    return jsonify(token=token, user=user_payload(u)), 201


@bp.post("/login")
def login():
    d = request.get_json(silent=True) or {}
    email = clean(d.get("email"), 120).lower()
    key = f"{email}|{request.remote_addr}"
    if _throttled(key):
        return err("Too many failed attempts. Try again in a few minutes.", 429)
    u = User.query.filter_by(email=email).first()
    password = d.get("password")
    if not u or not isinstance(password, str) or not 8 <= len(password) <= 128 or not u.check_password(password):
        _fails[key].append(time.time())
        return err("Invalid email or password", 401)
    if not u.is_active:
        return err("Account disabled", 403)
    _fails.pop(key, None)
    return jsonify(token=create_access_token(identity=str(u.id), additional_claims={"session_key": u.session_key}), user=user_payload(u))


@bp.get("/me")
@roles_required("customer", "provider", "admin")
def me(u):
    return jsonify(user=user_payload(u))


@bp.put("/me")
@roles_required("customer", "provider", "admin", booking_write=True)
def update_me(u):
    d = request.get_json(silent=True)
    if not isinstance(d, dict):
        return err("Invalid profile data")
    fields = {"name":80, "phone":30, "city":80, "address":300}
    changes = {}
    for key, limit in fields.items():
        if key in d:
            value = d[key]
            if not isinstance(value,str) or len(value.strip()) > limit:
                return err(f"Invalid {key}")
            changes[key] = value.strip()
    if "name" in changes and not changes["name"]:
        return err("Name is required")
    if "email" in d:
        email = d["email"]
        if not isinstance(email,str) or len(email.strip())>120 or not EMAIL_RE.fullmatch(email.strip()):
            return err("Invalid email")
        email = email.strip().lower()
        if email != u.email:
            if not isinstance(d.get("current_password"),str) or not 8<=len(d["current_password"])<=128 or not u.check_password(d["current_password"]):
                return err("Current password is required to change email",403)
            if User.query.filter(User.email==email,User.id!=u.id).first():
                return err("Email already registered",409)
        changes["email"] = email
    if "preferred_latitude" in d or "preferred_longitude" in d:
        if u.role!="customer":
            return err("Preferred discovery location is for customers only")
        lat,lon=d.get("preferred_latitude"),d.get("preferred_longitude")
        if lat is None and lon is None:
            changes.update(preferred_latitude=None,preferred_longitude=None)
        else:
            try:
                if isinstance(lat,bool) or isinstance(lon,bool): raise ValueError()
                lat,lon=float(lat),float(lon)
                if not isfinite(lat) or not isfinite(lon) or not -90<=lat<=90 or not -180<=lon<=180: raise ValueError()
            except (TypeError,ValueError):
                return err("Invalid location coordinates")
            changes.update(preferred_latitude=lat,preferred_longitude=lon)
    for k,v in changes.items():
        setattr(u,k,v)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return err("Email already registered",409)
    return jsonify(user=user_payload(u))


@bp.post("/me/password")
@roles_required("customer", "provider", "admin", booking_write=True)
def change_password(u):
    d=request.get_json(silent=True)
    if not isinstance(d,dict):
        return err("Invalid password data")
    current,new=d.get("current_password"),d.get("new_password")
    key=f"password-change:{u.id}"
    if _throttled(key):
        return err("Too many attempts. Try again in a few minutes.",429)
    if not isinstance(current,str) or not 8<=len(current)<=128 or not u.check_password(current):
        _fails[key].append(time.time())
        return err("Current password is incorrect",403)
    if not isinstance(new,str) or not 8<=len(new)<=128 or new==current:
        return err("Use a different password of 8 to 128 characters")
    u.set_password(new)
    db.session.commit()
    _fails.pop(key,None)
    return jsonify(ok=True)


@bp.get("/me/activity")
@roles_required("customer")
def activity(u):
    rows=Booking.query.filter_by(customer_id=u.id).order_by(Booking.start_dt.desc()).all()
    counts={s:sum(b.status==s for b in rows) for s in ("confirmed","completed","pending","quoted","cancelled","rejected","expired","no_show")}
    reviews=Review.query.join(Booking,Booking.id==Review.booking_id).filter(Booking.customer_id==u.id).order_by(Review.created_at.desc()).all()
    return jsonify(total=len(rows),counts=counts,reviews=[r.to_dict() for r in reviews])
