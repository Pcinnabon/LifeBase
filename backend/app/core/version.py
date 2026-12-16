"""The release this server runs: its version and the commit it was built from.

Build information, not configuration: the version comes from `version.txt` in the
repository root (kept by release-please), the build from `BUILD_SHA`, which the
release workflow bakes into the image. Neither is a setting an operator changes.
"""

import os
from functools import cache

from app.core.config import REPO_ROOT

VERSION_FILE = REPO_ROOT / "version.txt"

# Shown when the value is unknown: a local run outside a release image.
UNKNOWN_BUILD = "dev"


@cache
def app_version() -> str:
    """The SemVer version of the release, such as 0.8.0."""
    return VERSION_FILE.read_text(encoding="utf-8").strip()


def build_sha() -> str:
    """The first 12 characters of the commit the image was built from, or "dev"."""
    return os.environ.get("BUILD_SHA") or UNKNOWN_BUILD
