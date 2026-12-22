""".agents/hooks/session_start_reminder.py: the SessionStart hook that points to the start skill."""

import json
import subprocess
import sys

from app.core.config import REPO_ROOT

HOOK = REPO_ROOT / ".agents" / "hooks" / "session_start_reminder.py"
SKILL = REPO_ROOT / ".agents" / "skills" / "session-and-roadmap" / "SKILL.md"


def test_hook_outputs_the_reminder_as_session_context() -> None:
    result = subprocess.run([sys.executable, str(HOOK)], capture_output=True, text=True, check=True)
    output = json.loads(result.stdout)["hookSpecificOutput"]
    assert output["hookEventName"] == "SessionStart"
    assert "A question, research or a small check" in output["additionalContext"]
    assert "session-and-roadmap" in output["additionalContext"]
    assert "Fetch origin/main" in output["additionalContext"]
    assert "never switch a busy checkout" in output["additionalContext"]


def test_reminder_names_an_existing_skill() -> None:
    assert SKILL.is_file()
