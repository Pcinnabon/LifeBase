"""Review the members' feedback: read it and close what is settled.

Run from the repository root with the project's .venv (Windows PowerShell):
    .\\.venv\\Scripts\\python.exe scripts\\manage_feedback.py --help
Examples (arguments after the script name):
    list
    photo 1a2b3c4d 1 > photo.webp
    close 1a2b3c4d

The code lives in backend/app/cli/manage_feedback.py; this file only makes it runnable.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.cli.manage_feedback import main  # noqa: E402  (needs the path above)

if __name__ == "__main__":
    sys.exit(main())
