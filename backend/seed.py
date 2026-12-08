"""Compatibility entry point for local seed data."""
from app import create_app
from seed_demo import seed
if __name__=="__main__":
    with create_app().app_context():
        seed()
