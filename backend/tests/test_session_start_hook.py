""".claude/hooks/session_start_reminder.py: the SessionStart hook that points to the start skill."""

import json
import subprocess
import sys

from app.core.config import REPO_ROOT

HOOK = REPO_ROOT / ".claude" / "hooks" / "session_start_reminder.py"
SETTINGS = REPO_ROOT / ".claude" / "settings.json"
SKILL = REPO_ROOT / ".claude" / "skills" / "session-and-roadmap" / "SKILL.md"


def test_hook_outputs_the_reminder_as_session_context() -> None:
    result = subprocess.run([sys.executable, str(HOOK)], capture_output=True, text=True, check=True)
    output = json.loads(result.stdout)["hookSpecificOutput"]
    assert output["hookEventName"] == "SessionStart"
    assert "session-and-roadmap" in output["additionalContext"]


def test_hook_is_registered_in_settings() -> None:
    settings = json.loads(SETTINGS.read_text(encoding="utf-8"))
    commands = [
        hook["command"] for entry in settings["hooks"]["SessionStart"] for hook in entry["hooks"]
    ]
    assert any("session_start_reminder.py" in command for command in commands)


def test_reminder_names_an_existing_skill() -> None:
    assert SKILL.is_file()
