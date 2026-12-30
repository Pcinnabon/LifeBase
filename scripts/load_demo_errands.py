"""Fill the section Personal of a local account with made-up errands (local only).

Run from the repository root with the project's .venv (Windows PowerShell):
    .\\.venv\\Scripts\\python.exe scripts\\load_demo_errands.py you@example.test
Sign in on the local website first, so the account exists. A second email makes the two
accounts friends. Never runs with APP_ENV=production.

The code lives in backend/app/cli/load_demo_errands.py; this file only makes it runnable.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.cli.load_demo_errands import main  # noqa: E402  (needs the path above)

if __name__ == "__main__":
    sys.exit(main())
