# SmartSlot

Multi-service appointment booking: businesses list services and weekly hours, customers book slots on one site.

Stack: React + Vite + Tailwind v4 (frontend), Flask + SQLAlchemy + JWT (backend), SQLite.

## Run (Windows 11, PowerShell)

From the repository root, stop any running servers and run:

```powershell
git pull origin main
npm run dev
```

Requires Python and Node.js installed and on PATH. The local launcher creates the backend virtual environment if missing, checks dependencies, initializes or upgrades the SQLite schema and adds missing fictional demo accounts before starting both servers. Existing accounts and bookings are preserved. Open http://localhost:5173; Ctrl+C stops both servers.

Demo provider: `medicare@demo.smartslot.test` / `DemoProvider@123`.
Demo customer: `arun@demo.smartslot.test` / `DemoCustomer@123`.
These shared demo credentials and the local launcher are for development only; do not use them in production. The original seed script below is optional and not run automatically.

## Alternative manual setup (two terminals)

### 1. Backend
```powershell
cd smartslot\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python seed.py        # demo data (optional)
python run.py         # http://127.0.0.1:5000
```
If PowerShell blocks activation: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`

### 2. Frontend (needs Node 20.19+ or 22+)
```powershell
cd smartslot\frontend
npm install
npm run dev           # http://localhost:5173
```

### Demo logins (after seeding)
| Role | Email | Password |
|---|---|---|
| Admin | admin@smartslot.test | Admin@12345 |
| Customer | customer@smartslot.test | Customer@123 |
| Provider | clinic@smartslot.test / salon@ / repair@ / tutor@ | Provider@123 |

### Tests
```powershell
cd smartslot\backend
pytest -q
```

## Notes
- Times are naive server-local time (single-timezone use). Add timezone support before going multi-region.
- Set `SECRET_KEY` and `JWT_SECRET_KEY` environment variables before any real deployment.
- Scheduling mutations acquire a SQLite BEGIN IMMEDIATE reservation before reading capacity and booking state. The background worker uses the same reservation. Busy writes return a retryable response. This is designed for local SQLite use; moving to PostgreSQL requires a new transaction/locking strategy. See concurrency tests.
