"""SQLite scheduling write coordination.

All scheduling mutations must acquire the same database-wide write reservation
before reading capacity, status, working hours or closures. SQLite's ordinary
deferred transactions do not make read/check/write atomic.
"""
import sqlite3
from sqlalchemy import text
from sqlalchemy.exc import OperationalError
from .extensions import db


class BookingBusy(Exception):
    """Database is temporarily busy; the client may safely retry."""


def is_busy(exc):
    original = exc.orig
    code = getattr(original, "sqlite_errorcode", None)
    return isinstance(original, sqlite3.OperationalError) and (
        (code is not None and (code & 255) in (sqlite3.SQLITE_BUSY, sqlite3.SQLITE_LOCKED))
        or "database is locked" in str(original).lower()
        or "database table is locked" in str(original).lower()
    )


def begin_booking_write():
    """Start from a clean session; call only at the entry of a scheduling operation."""
    db.session.rollback()
    if db.engine.dialect.name != "sqlite":
        raise RuntimeError("Scheduling writes require a database-specific locking strategy")
    try:
        db.session.execute(text("BEGIN IMMEDIATE"))
    except OperationalError as exc:
        db.session.rollback()
        if is_busy(exc):
            raise BookingBusy() from exc
        raise
