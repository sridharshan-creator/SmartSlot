"""Local Windows development setup. Invoked by npm run dev."""
import hashlib
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
BACKEND = ROOT / "backend"
VENV = BACKEND / ".venv"
PYTHON = VENV / "Scripts" / "python.exe"
CACHE = VENV / ".smartslot-setup"
NPM = "npm.cmd" if os.name == "nt" else "npm"

def run(args, cwd=ROOT):
    subprocess.run([str(a) for a in args], cwd=cwd, check=True)

def signature(paths):
    h = hashlib.sha256()
    for path in paths:
        if path.exists():
            h.update(path.name.encode())
            h.update(path.read_bytes())
    return h.hexdigest()

def sync(name, paths, command, cwd, required):
    stamp = CACHE / name
    before = signature(paths)
    if not all(p.exists() for p in required) or not stamp.exists() or stamp.read_text() != before:
        print(f"[SETUP] Installing {name} dependencies...", flush=True)
        run(command, cwd)
        stamp.write_text(signature(paths))
    else:
        print(f"[SETUP] {name} dependencies up to date.", flush=True)

def main():
    if os.name != "nt":
        raise SystemExit("This development launcher is configured for Windows.")
    if not PYTHON.exists():
        run([sys.executable, "-m", "venv", VENV])
    CACHE.mkdir(parents=True, exist_ok=True)
    requirements = BACKEND / "requirements.txt"
    sync("python", [requirements], [PYTHON, "-m", "pip", "install", "-r", requirements], BACKEND,
         [VENV / "Lib" / "site-packages" / "flask"])
    for name, folder, binary in [("root-node", ROOT, "concurrently"), ("frontend-node", ROOT / "frontend", "vite")]:
        sync(name, [folder / "package.json", folder / "package-lock.json"],
             [NPM, "install", "--include=dev"], folder, [folder / "node_modules" / ".bin" / (binary + ".cmd")])
    # create_app performs non-destructive schema initialization/migrations.
    # Demo accounts are only seeded by this local development launcher.
    run([PYTHON, BACKEND / "seed_demo.py"], BACKEND)

if __name__ == "__main__":
    main()
