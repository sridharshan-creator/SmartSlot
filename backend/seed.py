"""Create demo data:  python seed.py"""
from datetime import time
from app import create_app
from app.extensions import db
from app.models import User, Business, Service, Availability

app = create_app()


def mk_user(name, email, role, pw):
    u = User(name=name, email=email, role=role)
    u.set_password(pw)
    db.session.add(u)
    db.session.flush()
    return u


def mk_biz(owner, name, cat, city, desc, services, capacity=1):
    b = Business(owner_id=owner.id, name=name, category=cat, city=city, description=desc, capacity=capacity)
    db.session.add(b)
    db.session.flush()
    for n, dur, price in services:
        db.session.add(Service(business_id=b.id, name=n, duration_min=dur, price=price, capacity=capacity, description=""))
    for wd in range(0, 6):  # Mon-Sat
        db.session.add(Availability(business_id=b.id, weekday=wd, start_time=time(9), end_time=time(13)))
        db.session.add(Availability(business_id=b.id, weekday=wd, start_time=time(14), end_time=time(18)))


with app.app_context():
    if User.query.filter_by(email="admin@smartslot.test").first():
        print("Already seeded.")
    else:
        mk_user("Admin", "admin@smartslot.test", "admin", "Admin@12345")
        mk_user("Demo Customer", "customer@smartslot.test", "customer", "Customer@123")
        p1 = mk_user("Dr. Meera", "clinic@smartslot.test", "provider", "Provider@123")
        mk_biz(p1, "CarePlus Clinic", "Clinic", "Nagapattinam", "General physician consultations.",
               [("General Consultation", 20, 300), ("Follow-up Visit", 15, 150)])
        p2 = mk_user("Anita", "salon@smartslot.test", "provider", "Provider@123")
        mk_biz(p2, "Glow Salon", "Salon", "Nagapattinam", "Hair and beauty services.",
               [("Haircut", 30, 250), ("Facial", 45, 600)], capacity=2)
        p3 = mk_user("Ravi", "repair@smartslot.test", "provider", "Provider@123")
        mk_biz(p3, "FixIt Mobile Repair", "Repair", "Nagapattinam", "Phone and laptop repair.",
               [("Screen Replacement", 60, 1500), ("Diagnosis", 15, 100)])
        p4 = mk_user("Priya", "tutor@smartslot.test", "provider", "Provider@123")
        mk_biz(p4, "BrightMinds Tutoring", "Tutor", "Nagapattinam", "Maths and science tuition.",
               [("1-hour Maths Class", 60, 400)])
        db.session.commit()
        print("Seeded. Admin: admin@smartslot.test / Admin@12345")
