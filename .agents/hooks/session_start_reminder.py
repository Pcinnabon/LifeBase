"""SessionStart hook of Claude Code and Codex: point project work to the start skill.

`AGENTS.md` says the `session-and-roadmap` skill comes first when a session changes the project,
and that questions and research skip it. A rule in text is easy to skip, so this hook adds the
reminder (and the rule about questionnaires) to the session's context as soon as the session
starts (also after `/clear`, resume and compaction). It prints the JSON that both agents read
from standard output and always exits with code 0.
"""

import json
import sys

REMINDER = (
    "LifeBase: look at the request first. A question, research or a small check: answer it "
    "directly and read only what it needs, without the start routine. "
    "Work that changes the project: before anything else invoke the project skill "
    "`session-and-roadmap` (.agents/skills/session-and-roadmap/SKILL.md), "
    "also when the first message already contains the task. "
    "Fetch origin/main and never switch a busy checkout. "
    "Questions to the author are a questionnaire answered by clicking, never a list to answer by "
    "typing codes: a browser page with screenshots or live motion if any question is visual, "
    'otherwise the chat\'s own form (same skill, "Questionnaires").'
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
