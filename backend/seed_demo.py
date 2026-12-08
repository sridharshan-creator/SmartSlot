"""Add fictional demo accounts without resetting existing data."""
from datetime import time
from app import create_app
from app.extensions import db
from app.models import User, Business, Service, Availability

PROVIDER_PASSWORD = 'DemoProvider@123'
CUSTOMER_PASSWORD = 'DemoCustomer@123'
PROVIDERS = [
    ('medicare', 'MediCare Clinic', 'Clinic', 'Thillai Nagar, Trichy', 10.819, 78.682, 'clinic'),
    ('smilecare', 'SmileCare Dental', 'Clinic', 'Srirangam, Trichy', 10.862, 78.690, 'dental'),
    ('cityhealth', 'City Health Clinic', 'Clinic', 'KK Nagar, Trichy', 10.770, 78.690, 'clinic'),
    ('urbanstyle', 'Urban Style Salon', 'Salon', 'Cantonment, Trichy', 10.798, 78.681, 'salon'),
    ('classiccuts', 'Classic Cuts', 'Salon', 'Thillai Nagar, Trichy', 10.823, 78.685, 'salon'),
    ('techcare', 'TechCare Solutions', 'Repair', 'Woraiyur, Trichy', 10.827, 78.674, 'computer'),
    ('smartfix', 'SmartFix Mobiles', 'Repair', 'Central Bus Stand, Trichy', 10.800, 78.681, 'mobile'),
    ('brightfuture', 'Bright Future Academy', 'Tutor', 'Srirangam, Trichy', 10.859, 78.693, 'tutor'),
    ('excel', 'Excel Learning Centre', 'Tutor', 'KK Nagar, Trichy', 10.774, 78.687, 'tutor'),
    ('fitlife', 'FitLife Studio', 'Fitness', 'Thillai Nagar, Trichy', 10.821, 78.680, 'fitness'),
    ('powerfit', 'PowerFit Centre', 'Fitness', 'Cantonment, Trichy', 10.795, 78.678, 'fitness'),
    ('autocare', 'AutoCare Garage', 'Automobile', 'Thuvakudi, Trichy', 10.756, 78.805, 'auto'),
    ('focusphoto', 'Focus Photography', 'Photography', 'Woraiyur, Trichy', 10.831, 78.675, 'photo'),
    ('coastalhealth', 'Coastal Health Clinic', 'Clinic', 'Nagapattinam', 10.767, 79.842, 'clinic'),
    ('oceanstyle', 'Ocean Style Salon', 'Salon', 'Velankanni', 10.683, 79.843, 'salon'),
    ('deltatech', 'Delta Tech Repairs', 'Repair', 'Thanjavur', 10.787, 79.137, 'computer'),
    ('royaldental', 'Royal Dental Care', 'Clinic', 'Thanjavur', 10.776, 79.132, 'dental'),
    ('metrowellness', 'Metro Wellness Studio', 'Fitness', 'Chennai', 13.041, 80.233, 'fitness'),
    ('chennaitutor', 'Chennai Learning Hub', 'Tutor', 'Chennai', 13.085, 80.210, 'tutor'),
    ('expressauto', 'Express Auto Care', 'Automobile', 'Madurai', 9.925, 78.119, 'auto'),
]
SERVICES = {
    'clinic': [('General Consultation', 20, 350, 5), ('Follow-up Visit', 15, 180, 3), ('Routine Checkup', 30, 600, 2)],
    'dental': [('Dental Consultation', 20, 400, 3), ('Dental Cleaning', 45, 900, 2), ('Follow-up Visit', 15, 200, 2)],
    'salon': [('Haircut', 30, 300, 4), ('Facial', 45, 700, 2), ('Hair Styling', 30, 450, 3)],
    'computer': [('Laptop Diagnosis', 30, 250, 3), ('Software Support', 45, 500, 2), ('Laptop Cleaning', 60, 800, 1)],
    'mobile': [('Phone Diagnosis', 15, 150, 4), ('Screen Replacement', 60, 1500, 2), ('Battery Check', 20, 200, 3)],
    'tutor': [('Maths Class', 60, 400, 8), ('Science Class', 60, 450, 6), ('Computer Basics', 45, 350, 5)],
    'fitness': [('Group Yoga', 45, 250, 12), ('Fitness Orientation', 30, 350, 4), ('Group Mobility Class', 30, 200, 8)],
    'auto': [('Vehicle Inspection', 30, 400, 3), ('Oil Change', 45, 900, 2), ('General Service', 90, 1800, 2)],
    'photo': [('Portrait Session', 30, 800, 2), ('Product Photography', 60, 1500, 1), ('Studio Consultation', 15, 200, 3)],
}
CUSTOMERS = ['Arun', 'Kavya', 'Vijay', 'Meena', 'Karthik', 'Divya', 'Naveen', 'Priya', 'Sanjay', 'Anu']

# Additional fictional services for the flexible booking demonstrations.
# Each tuple: name, booking type, price, capacity, duration (minutes),
# min hours, max hours, turnaround days, lead minutes, approval minutes.
FLEXIBLE = {
    'focusphoto': [
        ('Passport Photo', 'fixed', 150, 1, 15, 1, 8, 3, 30, 0),
        ('Pre-wedding Shoot', 'hourly', 1500, 2, 60, 1, 4, 3, 1440, 30),
        ('Outdoor Photography', 'hourly', 2000, 2, 60, 1, 4, 3, 1440, 30),
        ('Studio Rental', 'hourly', 800, 1, 60, 1, 4, 3, 120, 0),
        ('Corporate Headshot Shoot', 'hourly', 1200, 1, 60, 1, 4, 3, 120, 0),
        ('Wedding Photography', 'event', 25000, 1, 60, 1, 48, 3, 10080, 1440),
        ('Wedding Videography', 'event', 35000, 1, 60, 1, 72, 3, 10080, 1440),
        ('Birthday Event Coverage', 'event', 8000, 1, 60, 1, 12, 3, 1440, 120),
        ('Engagement Photography', 'event', 12000, 1, 60, 1, 12, 3, 1440, 120),
        ('Photo Editing', 'request', 500, 4, 30, 1, 8, 3, 0, 1440),
        ('Wedding Video Editing', 'request', 5000, 3, 30, 1, 8, 7, 0, 1440),
        ('Wedding Album Design', 'request', 2500, 3, 30, 1, 8, 5, 0, 1440),
        ('Photo Restoration', 'request', 750, 4, 30, 1, 8, 3, 0, 1440),
    ],
    'urbanstyle': [('Premium Hair Spa', 'fixed', 900, 2, 60, 1, 8, 3, 120, 30)],
    'classiccuts': [('Hair Colour Consultation', 'fixed', 350, 2, 30, 1, 8, 3, 120, 30)],
    'oceanstyle': [('Bridal Makeup Consultation', 'fixed', 600, 1, 60, 1, 8, 3, 120, 30)],
    'brightfuture': [('Private Maths Tuition', 'hourly', 450, 2, 60, 1, 3, 3, 60, 0)],
    'excel': [('Private Coding Tuition', 'hourly', 600, 2, 60, 1, 3, 3, 60, 0)],
    'chennaitutor': [('Private Science Tuition', 'hourly', 500, 2, 60, 1, 3, 3, 60, 0)],
    'techcare': [('Laptop Repair Request', 'request', 500, 4, 30, 1, 8, 3, 0, 1440)],
    'smartfix': [('Mobile Repair Request', 'request', 350, 4, 30, 1, 8, 2, 0, 1440)],
    'deltatech': [('Data Recovery Assessment', 'request', 800, 2, 30, 1, 8, 5, 0, 1440)],
    'autocare': [('Vehicle Repair Request', 'request', 1000, 3, 30, 1, 8, 3, 0, 1440)],
}

def seed_flexible():
    added = 0
    for slug, services in FLEXIBLE.items():
        owner = User.query.filter_by(email=f'{slug}@demo.smartslot.test', role='provider').first()
        if not owner or not owner.business:
            continue
        business = owner.business
        for name, kind, price, capacity, duration, lo, hi, days, lead, approval in services:
            # Never overwrite an existing or intentionally deactivated service.
            if Service.query.filter_by(business_id=business.id, name=name).first():
                continue
            db.session.add(Service(business_id=business.id, name=name, booking_type=kind,
                price=price, capacity=capacity, duration_min=duration, min_hours=lo,
                max_hours=hi, turnaround_days=days, lead_minutes=lead,
                approval_minutes=approval, description='Fictional flexible-booking demo service'))
            added += 1
    return added

def new_user(name, email, role, password):
    if User.query.filter_by(email=email).first():
        return None
    user = User(name=name, email=email, role=role)
    user.set_password(password)
    db.session.add(user)
    db.session.flush()
    return user

def seed():
    providers_added = customers_added = 0
    for i, (slug, name, category, city, lat, lon, profile) in enumerate(PROVIDERS):
        owner = new_user(f'{name} Demo Manager', f'{slug}@demo.smartslot.test', 'provider', PROVIDER_PASSWORD)
        if owner is None:
            continue
        business = Business(owner_id=owner.id, name=name, category=category, city=city,
                            latitude=lat, longitude=lon, description=f'Fictional demo {category.lower()} in {city}.', capacity=2 if profile == 'photo' else 1)
        db.session.add(business)
        db.session.flush()
        for service, duration, price, capacity in SERVICES[profile]:
            db.session.add(Service(business_id=business.id, name=service, duration_min=duration,
                                   price=price + (i % 3) * 25, capacity=capacity, description='Demo service'))
        hours = [(9, 13), (14, 18)] if i % 3 == 0 else ([(10, 14), (15, 19)] if i % 3 == 1 else [(8, 12), (13, 17)])
        for weekday in range(6):
            for start, end in hours:
                db.session.add(Availability(business_id=business.id, weekday=weekday,
                                            start_time=time(start), end_time=time(end)))
        providers_added += 1
    for name in CUSTOMERS:
        if new_user(f'{name} Demo', f'{name.lower()}@demo.smartslot.test', 'customer', CUSTOMER_PASSWORD):
            customers_added += 1
    flexible_added = seed_flexible()
    db.session.commit()
    print(f'[SETUP] Added {flexible_added} flexible demo services.')
    print(f'[SETUP] Added {providers_added} providers and {customers_added} customers. Existing accounts unchanged.')

if __name__ == '__main__':
    app = create_app()
    with app.app_context():
        try:
            seed()
        except Exception:
            db.session.rollback()
            raise
