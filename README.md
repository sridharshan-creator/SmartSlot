# SmartSlot

Multi-service appointment booking: businesses list services and weekly hours, customers book slots on one site.

Stack: React + Vite + Tailwind v4 (frontend), Flask + SQLAlchemy + JWT (backend), SQLite.

## Run (Windows 11, PowerShell, two terminals)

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
- Double-booking is prevented by re-checking capacity at booking time; SQLite serialises writes, which is fine for small scale. Move to PostgreSQL + row locking for heavy traffic.
