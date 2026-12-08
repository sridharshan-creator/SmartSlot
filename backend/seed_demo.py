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
                            latitude=lat, longitude=lon, description=f'Fictional demo {category.lower()} in {city}.', capacity=1)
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
    db.session.commit()
    print(f'[SETUP] Added {providers_added} providers and {customers_added} customers. Existing accounts unchanged.')

if __name__ == '__main__':
    app = create_app()
    with app.app_context():
        try:
            seed()
        except Exception:
            db.session.rollback()
            raise
