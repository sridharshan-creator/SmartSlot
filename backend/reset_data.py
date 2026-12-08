"""Back up local SQLite and replace customer/provider records on explicit invocation."""
from pathlib import Path
from datetime import datetime
import sqlite3
from app import create_app
from seed_demo import seed
path=Path(__file__).with_name("smartslot.db")
if path.exists():
    backup=path.with_name(path.name+".backup-"+datetime.now().strftime("%Y%m%d-%H%M%S-%f"))
    with sqlite3.connect(path) as source, sqlite3.connect(backup) as target:
        source.backup(target)
    print("Backup:",backup)
with create_app().app_context():
    seed(reset=True)
print("Customer/provider data replaced; existing administrator retained.")
