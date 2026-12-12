"""Sign in to the local website as a made-up test user, without Google (local only).

Run from the repository root with the project's .venv (Windows PowerShell):
    .\\.venv\\Scripts\\python.exe scripts\\dev_sign_in.py
It prints a line to paste into the browser console on the local website. Never runs
with APP_ENV=production.

The code lives in backend/app/cli/dev_sign_in.py; this file only makes it runnable.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.cli.dev_sign_in import main  # noqa: E402  (needs the path above)

if __name__ == "__main__":
    sys.exit(main())
