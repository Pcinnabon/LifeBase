"""SessionStart hook of Claude Code and Codex: open every session with the project skill.

`AGENTS.md` says the `session-and-roadmap` skill is invoked first in every session. A rule in
text is easy to skip, so this hook adds the reminder to the session's context as soon as the
session starts (also after `/clear`, resume and compaction). It prints the JSON that both
agents read from standard output and always exits with code 0.
"""

import json
import sys

REMINDER = (
    "LifeBase: before anything else in this session, invoke the project skill "
    "`session-and-roadmap` (.agents/skills/session-and-roadmap/SKILL.md; "
    "AGENTS.md, 'Sessions and context'). "
    "Do this even when the first message already contains a task. "
    "Fetch origin/main and never switch a busy checkout."
)


def build_output() -> dict[str, object]:
    return {
        "hookSpecificOutput": {
            "hookEventName": "SessionStart",
            "additionalContext": REMINDER,
        }
    }


def main() -> int:
    sys.stdout.write(json.dumps(build_output()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
