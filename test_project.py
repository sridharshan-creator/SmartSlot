"""One-command verification, using the existing development environment; no live database writes."""
import os
import subprocess
import sys
from pathlib import Path

ROOT=Path(__file__).resolve().parent
python=ROOT/"backend"/".venv"/("Scripts/python.exe" if os.name=="nt" else "bin/python")
npm="npm.cmd" if os.name=="nt" else "npm"
if not python.exists():
    sys.exit("Run the normal setup (npm run dev) first, then stop it.")
checks=[
    ("Backend tests",[str(python),"-m","pytest","-q","tests"],ROOT/"backend"),
    ("Frontend production build",[npm,"run","build"],ROOT/"frontend"),
]
failed=[]
for label,command,cwd in checks:
    print("\n=== "+label+" ===",flush=True)
    try:
        result=subprocess.run(command,cwd=cwd)
        if result.returncode: failed.append(label)
    except OSError as exc:
        print(exc)
        failed.append(label)
print("\nVerification: "+("FAILED — "+", ".join(failed) if failed else "Backend tests and frontend build passed."),flush=True)
sys.exit(bool(failed))
