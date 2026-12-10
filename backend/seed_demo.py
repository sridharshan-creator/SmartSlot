"""Local fictional seed. Run with --reset to replace customer/provider data once."""
import argparse
import json
from pathlib import Path
from datetime import time
from app import create_app
from app.extensions import db
from app.models import User, Business, Service, Availability, Booking, Review, Closure, Notification, Favourite

DATA = json.loads(Path(__file__).with_name("seed_data.json").read_text(encoding="utf-8"))

def user(name,email,role,password):
    u=User.query.filter_by(email=email).first()
    if u:
        if u.role != role:
            raise RuntimeError("Seed email already belongs to another role: "+email)
        return u, False
    u=User(name=name,email=email,role=role)
    u.set_password(password)
    db.session.add(u)
    db.session.flush()
    return u, True

def seed(reset=False):
    if reset:
        # All dependent records removed before their parent rows, in one transaction.
        for model in (Favourite, Review, Booking, Closure, Availability, Service, Business, Notification):
            db.session.query(model).delete(synchronize_session=False)
        User.query.filter(User.role.in_(["customer","provider"])).delete(synchronize_session=False)
        db.session.flush()
    a=DATA["admin"]
    user(a["name"],a["email"],"admin",a["password"])
    for p in DATA["providers"]:
        u,created=user(p["owner"],p["email"],"provider",p["password"])
        if not created:
            continue
        b=Business(owner_id=u.id,name=p["business"],category=p["category"],city=p["city"],
            latitude=p["latitude"],longitude=p["longitude"],capacity=p["teams"])
        db.session.add(b)
        db.session.flush()
        for s in p["services"]:
            db.session.add(Service(business_id=b.id,name=s["name"],booking_type=s["type"],
                price=s["price"],capacity=s["capacity"],duration_min=s["duration"],min_hours=s["min"],
                max_hours=s["max"],turnaround_days=s["days"],lead_minutes=s["lead"],approval_minutes=s["approval"],
                cancellation_minutes=2880 if s["type"]=="event" and any(word in s["name"].lower() for word in ("wedding","corporate")) else 120))
        for day in range(6):
            db.session.add(Availability(business_id=b.id,weekday=day,start_time=time(9),end_time=time(18)))
    for c in DATA["customers"]:
        user(c["name"],c["email"],"customer",c["password"])
    db.session.commit()
    print("[SETUP] Seed accounts ready.")

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--reset",action="store_true",help="Replace all local customer/provider data, bookings and reviews")
    args=parser.parse_args()
    app=create_app()
    with app.app_context():
        try:
            seed(args.reset)
        except Exception:
            db.session.rollback()
            raise
