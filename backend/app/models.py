import uuid
from datetime import datetime, timedelta
from werkzeug.security import generate_password_hash, check_password_hash
from .extensions import db

ROLES = ("customer", "provider", "admin")


class User(db.Model):
    session_key = db.Column(db.String(32), nullable=False, default=lambda: uuid.uuid4().hex)
    phone = db.Column(db.String(30), nullable=False, default="")
    city = db.Column(db.String(80), nullable=False, default="")
    address = db.Column(db.String(300), nullable=False, default="")
    preferred_latitude = db.Column(db.Float)
    preferred_longitude = db.Column(db.Float)
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(80), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="customer")
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    business = db.relationship("Business", backref="owner", uselist=False)

    def set_password(self, pw):
        self.password_hash = generate_password_hash(pw)
        self.invalidate_sessions()

    def invalidate_sessions(self):
        self.session_key = uuid.uuid4().hex

    def check_password(self, pw):
        return check_password_hash(self.password_hash, pw)

    def to_dict(self):
        return {"id": self.id, "name": self.name, "email": self.email, "role": self.role,
                "is_active": self.is_active, "created_at": self.created_at.isoformat()}


class Business(db.Model):
    latitude = db.Column(db.Float, nullable=True)
    longitude = db.Column(db.Float, nullable=True)
    id = db.Column(db.Integer, primary_key=True)
    owner_id = db.Column(db.Integer, db.ForeignKey("user.id"), unique=True, nullable=False)
    name = db.Column(db.String(120), nullable=False)
    category = db.Column(db.String(50), nullable=False, index=True)
    city = db.Column(db.String(80), default="")
    phone = db.Column(db.String(30), default="")
    description = db.Column(db.Text, default="")
    capacity = db.Column(db.Integer, default=1, nullable=False)  # parallel bookings per slot
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    services = db.relationship("Service", backref="business", cascade="all, delete-orphan")
    availability = db.relationship("Availability", backref="business", cascade="all, delete-orphan")

    def to_dict(self, with_services=False):
        
        d = {"id": self.id, "name": self.name, "category": self.category, "city": self.city,
             "phone": self.phone, "description": self.description, "capacity": self.capacity,
             "is_active": self.is_active, "latitude": self.latitude,
             "longitude": self.longitude,}
        d.update(review_summary(self.id))
        if with_services:
            d["services"] = [s.to_dict() for s in self.services if s.active]
        return d


class Service(db.Model):
    last_minute_enabled = db.Column(db.Boolean, nullable=False, default=False)
    last_minute_notice = db.Column(db.Integer, nullable=False, default=1440)
    last_minute_approval = db.Column(db.Boolean, nullable=False, default=True)
    last_minute_label = db.Column(db.Boolean, nullable=False, default=True)
    cancellation_minutes = db.Column(db.Integer, nullable=False, default=120)
    booking_type = db.Column(db.String(20), nullable=False, default="fixed")
    min_hours = db.Column(db.Integer, nullable=False, default=1)
    max_hours = db.Column(db.Integer, nullable=False, default=8)
    turnaround_days = db.Column(db.Integer, nullable=False, default=3)
    lead_minutes = db.Column(db.Integer, nullable=False, default=0)
    approval_minutes = db.Column(db.Integer, nullable=False, default=0)
    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("business.id"), nullable=False)
    name = db.Column(db.String(120), nullable=False)
    description = db.Column(db.Text, default="")
    duration_min = db.Column(db.Integer, nullable=False, default=30)
    price = db.Column(db.Float, nullable=False, default=0)
    capacity = db.Column(db.Integer, default=1, nullable=False)
    active = db.Column(db.Boolean, default=True, nullable=False)

    def to_dict(self):
        from flask import current_app
        from .scheduling import lead
        return {"effective_lead_minutes": lead(self), "effective_approval_minutes": self.approval_minutes or (1440 if self.booking_type in ("event","request") else 0),
                "last_minute_enabled": self.last_minute_enabled, "last_minute_notice": self.last_minute_notice, "last_minute_approval": self.last_minute_approval, "last_minute_label": self.last_minute_label,
                "booking_window_days": current_app.config["BOOKING_WINDOW_DAYS"], "cancellation_minutes": self.cancellation_minutes,
                "id": self.id, "business_id": self.business_id, "name": self.name,
                "description": self.description, "duration_min": self.duration_min,
                "price": self.price, "capacity": self.capacity, "active": self.active, "lead_minutes": self.lead_minutes, "approval_minutes": self.approval_minutes, "booking_type": self.booking_type, "min_hours": self.min_hours, "max_hours": self.max_hours, "turnaround_days": self.turnaround_days}


class Availability(db.Model):
    """Weekly recurring working hours. weekday: 0=Monday ... 6=Sunday."""
    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("business.id"), nullable=False)
    weekday = db.Column(db.Integer, nullable=False)
    start_time = db.Column(db.Time, nullable=False)
    end_time = db.Column(db.Time, nullable=False)

    def to_dict(self):
        return {"weekday": self.weekday, "start": self.start_time.strftime("%H:%M"),
                "end": self.end_time.strftime("%H:%M")}


class Booking(db.Model):
    reminder_day_start = db.Column(db.DateTime)
    reminder_hour_start = db.Column(db.DateTime)
    reminder_response_key = db.Column(db.String(80))
    replacement_eligible = db.Column(db.Boolean, nullable=False, default=False)
    replacement_booking_id = db.Column(db.Integer)
    last_minute = db.Column(db.Boolean, nullable=False, default=False)
    cancellation_minutes = db.Column(db.Integer, nullable=False, default=120)
    booking_type = db.Column(db.String(20), nullable=False, default="fixed")
    total_price = db.Column(db.Float)
    proposed_start = db.Column(db.DateTime)
    proposed_until = db.Column(db.DateTime)
    response_deadline = db.Column(db.DateTime)
    checked_in_at = db.Column(db.DateTime)
    status_reason = db.Column(db.String(300), default="")
    cancelled_by = db.Column(db.String(20), default="")
    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(36), unique=True, default=lambda: str(uuid.uuid4()))
    customer_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    business_id = db.Column(db.Integer, db.ForeignKey("business.id"), nullable=False, index=True)
    service_id = db.Column(db.Integer, db.ForeignKey("service.id"), nullable=False)
    start_dt = db.Column(db.DateTime, nullable=False, index=True)
    end_dt = db.Column(db.DateTime, nullable=False)
    status = db.Column(db.String(20), nullable=False, default="confirmed")  # confirmed|cancelled|completed
    notes = db.Column(db.String(300), default="")
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    customer = db.relationship("User")
    business = db.relationship("Business")
    service = db.relationship("Service")

    @property
    def completion_available_at(self):
        return self.start_dt + (self.end_dt - self.start_dt) / 2 if self.booking_type != "request" else None

    def can_complete(self, now):
        return self.status == "confirmed" and (self.booking_type == "request" or (self.checked_in_at is not None and now >= self.completion_available_at))

    def to_dict(self):
        now = datetime.now()
        return {"id": self.id, "code": self.code, "status": self.status, "notes": self.notes,
                "booking_type": self.booking_type, "total_price": self.total_price if self.total_price is not None else self.service.price,
                "proposed_start": self.proposed_start.isoformat() if self.proposed_start else None,
                "proposed_until": self.proposed_until.isoformat() if self.proposed_until else None,
                "response_deadline": self.response_deadline.isoformat() if self.response_deadline else None,
                "checked_in_at": self.checked_in_at.isoformat() if self.checked_in_at else None,
                "last_minute": self.last_minute,
                "replacement_eligible": self.replacement_eligible and self.status == "cancelled" and self.replacement_booking_id is None,
                "replacement_booking_id": self.replacement_booking_id,
                "cancellation_minutes": self.cancellation_minutes,
                "cancellation_deadline": (self.start_dt-timedelta(minutes=self.cancellation_minutes)).isoformat() if self.booking_type!="request" else None,
                "status_reason": self.status_reason, "cancelled_by": self.cancelled_by,
                "can_check_in": self.status == "confirmed" and self.booking_type != "request" and not self.checked_in_at and self.start_dt <= now < self.end_dt,
                "can_no_show": self.status == "confirmed" and self.booking_type != "request" and not self.checked_in_at and now >= self.start_dt + (self.end_dt-self.start_dt)/2,
                "review": self.review.to_dict() if self.review else None,
                "can_customer_cancel": self.status in ("pending", "quoted") or (self.status == "confirmed" and self.start_dt - now >= timedelta(minutes=self.cancellation_minutes)),
                "can_provider_cancel": self.status == "confirmed" and self.start_dt - now >= timedelta(minutes=self.cancellation_minutes),
                "can_provider_complete": self.can_complete(now),
                "completion_available_at": self.completion_available_at.isoformat() if self.completion_available_at else None,
                "start": self.start_dt.strftime("%Y-%m-%d %H:%M"), "end": self.end_dt.strftime("%Y-%m-%d %H:%M"),
                "customer": {"id": self.customer.id, "name": self.customer.name, "email": self.customer.email},
                "business": {"id": self.business.id, "name": self.business.name, "city": self.business.city},
                "service": {"id": self.service.id, "name": self.service.name, "price": self.service.price,
                            "duration_min": self.service.duration_min}}


class Review(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    booking_id = db.Column(db.Integer, db.ForeignKey("booking.id"), unique=True, nullable=False)
    rating = db.Column(db.Integer, nullable=False)
    comment = db.Column(db.String(1000), nullable=False, default="")
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
    booking = db.relationship("Booking", backref=db.backref("review", uselist=False))
    __table_args__ = (db.CheckConstraint("rating BETWEEN 1 AND 5", name="valid_review_rating"),)

    def to_dict(self):
        b = self.booking
        return {"id": self.id, "booking_id": b.id, "rating": self.rating,
                "comment": self.comment, "customer_name": b.customer.name,
                "business_name": b.business.name, "service_name": b.service.name,
                "created_at": self.created_at.isoformat(), "updated_at": self.updated_at.isoformat()}


def review_summary(business_id):
    from sqlalchemy import func, case
    count, average, positive = (db.session.query(
        func.count(Review.id), func.avg(Review.rating),
        func.sum(case((Review.rating >= 4, 1), else_=0)))
        .join(Booking, Booking.id == Review.booking_id)
        .filter(Booking.business_id == business_id, Booking.status == "completed").one())
    return {"review_count": count, "average_rating": round(float(average), 2) if count else None,
            "positive_percentage": round(100 * positive / count, 1) if count else None}


class Closure(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("business.id"), nullable=False, index=True)
    service_id = db.Column(db.Integer, db.ForeignKey("service.id"))
    start_dt = db.Column(db.DateTime, nullable=False)
    end_dt = db.Column(db.DateTime)
    reason = db.Column(db.String(300), nullable=False)
    emergency = db.Column(db.Boolean, nullable=False, default=False)
    def to_dict(self):
        return dict(id=self.id, service_id=self.service_id, start=self.start_dt.isoformat(), end=self.end_dt.isoformat() if self.end_dt else None, reason=self.reason, emergency=self.emergency)


class Notification(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    message = db.Column(db.String(500), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.now, nullable=False)
    read = db.Column(db.Boolean, default=False, nullable=False)
    def to_dict(self):
        return dict(id=self.id, message=self.message, created_at=self.created_at.isoformat(), read=self.read)


class Favourite(db.Model):
    customer_id = db.Column(db.Integer, db.ForeignKey("user.id"), primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("business.id"), primary_key=True)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)
    business = db.relationship("Business")
