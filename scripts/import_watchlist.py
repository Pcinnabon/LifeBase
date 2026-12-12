"""Import one watchlist with its entries and ratings from a JSON file.

On the server (the file never needs to be stored there):
    docker compose ... exec -T backend python scripts/import_watchlist.py - --dry-run < file.json
See docs/OPERATIONS.md. The code lives in backend/app/cli/import_watchlist.py; this file
only makes it runnable.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.cli.import_watchlist import main  # noqa: E402  (needs the path above)

if __name__ == "__main__":
    sys.exit(main())
