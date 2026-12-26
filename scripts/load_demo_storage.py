"""Load the made-up home of the section Storage into a local account.

Run from the repository root with the project's .venv (Windows PowerShell), after
applying migrations:
    .\\.venv\\Scripts\\python.exe scripts\\load_demo_storage.py you@example.test
The account must exist: sign in once before. Never runs with
APP_ENV=production.

The code lives in backend/app/cli/load_demo_storage.py; this file only makes it runnable.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.cli.load_demo_storage import main  # noqa: E402  (needs the path above)

if __name__ == "__main__":
    sys.exit(main())
