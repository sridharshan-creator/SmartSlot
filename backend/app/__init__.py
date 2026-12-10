import os
from datetime import timedelta
from flask import Flask, jsonify
from sqlalchemy import inspect, text
from .extensions import db, migrate, jwt, cors


def create_app(config=None):
    app = Flask(__name__)
    base = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    app.config.update(
        SECRET_KEY=os.environ.get("SECRET_KEY", "dev-secret-change-me"),
        JWT_SECRET_KEY=os.environ.get("JWT_SECRET_KEY", "dev-jwt-secret-change-me-please-32b"),
        JWT_ACCESS_TOKEN_EXPIRES=timedelta(hours=12),
        SQLALCHEMY_DATABASE_URI="sqlite:///" + os.path.join(base, "smartslot.db"),
        SQLALCHEMY_TRACK_MODIFICATIONS=False,
        MAX_CONTENT_LENGTH=1024 * 1024,
        BOOKING_WINDOW_DAYS=60,
    )
    if config:
        app.config.update(config)

    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    cors.init_app(app, resources={r"/api/*": {"origins": ["http://localhost:5173", "http://127.0.0.1:5173"]}})

    from .routes.auth import bp as auth_bp
    from .routes.catalog import bp as catalog_bp
    from .routes.provider import bp as provider_bp
    from .routes.bookings import bp as bookings_bp
    from .routes.admin import bp as admin_bp
    from .routes.reviews import bp as reviews_bp
    from .routes.scheduling import bp as scheduling_bp
    from .routes.flexible import bp as flexible_bp
    for b in (auth_bp, catalog_bp, provider_bp, bookings_bp, admin_bp, reviews_bp, scheduling_bp, flexible_bp):
        app.register_blueprint(b)

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    @app.errorhandler(404)
    def nf(e):
        return jsonify(error="Not found"), 404

    @app.errorhandler(405)
    def na(e):
        return jsonify(error="Method not allowed"), 405

    @app.errorhandler(413)
    def big(e):
        return jsonify(error="Request too large"), 413

    from .transactions import BookingBusy

    @app.errorhandler(BookingBusy)
    def booking_busy(e):
        return jsonify(error="SmartSlot is busy updating bookings. Please try again."), 503, {"Retry-After": "1"}

    @app.before_request
    def expire_pending():
        from .scheduling import expire_due_requests
        expire_due_requests()

    @app.after_request
    def security_headers(resp):
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["X-Frame-Options"] = "DENY"
        resp.headers["Referrer-Policy"] = "no-referrer"
        return resp

    @jwt.unauthorized_loader
    def unauth(msg):
        return jsonify(error="Login required"), 401

    @jwt.expired_token_loader
    def expired(h, p):
        return jsonify(error="Session expired, please log in again"), 401

    @jwt.invalid_token_loader
    def invalid(msg):
        return jsonify(error="Invalid token"), 401

    with app.app_context():
        db.create_all()
        # Upgrade existing SQLite databases without deleting bookings.
        if db.engine.dialect.name == "sqlite":
            with db.engine.begin() as conn:
                if "capacity" not in {c["name"] for c in inspect(conn).get_columns("service")}:
                    conn.execute(text("ALTER TABLE service ADD COLUMN capacity INTEGER NOT NULL DEFAULT 1"))
                    conn.execute(text("UPDATE service SET capacity = COALESCE((SELECT capacity FROM business WHERE business.id = service.business_id), 1)"))
                upgrade_cancellation = "cancellation_minutes" not in {c["name"] for c in inspect(conn).get_columns("service")}
                additions = {"user": {"phone": "VARCHAR(30) NOT NULL DEFAULT ''", "city": "VARCHAR(80) NOT NULL DEFAULT ''", "address": "VARCHAR(300) NOT NULL DEFAULT ''", "preferred_latitude": "FLOAT", "preferred_longitude": "FLOAT"}, "service": {"last_minute_enabled": "BOOLEAN NOT NULL DEFAULT 0", "last_minute_notice": "INTEGER NOT NULL DEFAULT 1440", "last_minute_approval": "BOOLEAN NOT NULL DEFAULT 1", "last_minute_label": "BOOLEAN NOT NULL DEFAULT 1", "cancellation_minutes": "INTEGER NOT NULL DEFAULT 120", "booking_type": "VARCHAR(20) NOT NULL DEFAULT 'fixed'", "min_hours": "INTEGER NOT NULL DEFAULT 1", "max_hours": "INTEGER NOT NULL DEFAULT 8", "turnaround_days": "INTEGER NOT NULL DEFAULT 3", "lead_minutes": "INTEGER NOT NULL DEFAULT 0", "approval_minutes": "INTEGER NOT NULL DEFAULT 0"},
                    "booking": {"reminder_day_start": "DATETIME", "reminder_hour_start": "DATETIME", "reminder_response_key": "VARCHAR(80)", "replacement_eligible": "BOOLEAN NOT NULL DEFAULT 0", "replacement_booking_id": "INTEGER", "last_minute": "BOOLEAN NOT NULL DEFAULT 0", "cancellation_minutes": "INTEGER NOT NULL DEFAULT 120", "booking_type": "VARCHAR(20) NOT NULL DEFAULT 'fixed'", "total_price": "FLOAT", "proposed_start": "DATETIME", "proposed_until": "DATETIME", "response_deadline": "DATETIME", "checked_in_at": "DATETIME", "status_reason": "VARCHAR(300) DEFAULT ''", "cancelled_by": "VARCHAR(20) DEFAULT ''"}}
                for table, columns in additions.items():
                    present = {c["name"] for c in inspect(conn).get_columns(table)}
                    for name, ddl in columns.items():
                        if name not in present:
                            conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))
                if upgrade_cancellation:
                    conn.execute(text("UPDATE service SET cancellation_minutes = 2880 WHERE booking_type = 'event' AND (lower(name) LIKE '%wedding%' OR lower(name) LIKE '%corporate%')"))
                # Existing bookings keep the notice promised when originally booked.
        # Consolidate recognized legacy spellings; leave unknown labels for admin review.
        from .categories import canonical_category
        from .models import Business
        changed = False
        for business in Business.query.all():
            category = canonical_category(business.category)
            if category and category != business.category:
                business.category = category
                changed = True
        if changed:
            db.session.commit()
    return app
