"""The coding agents (Claude Code and Codex) share one set of rules, skills and hooks.

`AGENTS.md`, `.agents/skills/` and `.agents/hooks/` are the shared sources; `CLAUDE.md`,
`.claude/` and `.codex/` only point to them. These tests keep the pointers in step.
"""

import json
import re
from pathlib import Path

import pytest

from app.core.config import REPO_ROOT

SHARED_SKILLS = REPO_ROOT / ".agents" / "skills"
CLAUDE_SKILLS = REPO_ROOT / ".claude" / "skills"
# Shared skills that Claude Code runs another way (a subagent), so they have no skill stub.
NOT_CLAUDE_SKILLS = {"isolation-review"}
# Codex cuts project rules after 32 KiB without a warning, and every session of both agents pays
# for this file: details go to docs/ or a skill instead of raising the limit.
MAX_RULES_BYTES = 12 * 1024
LINK = re.compile(r"\]\((?!https?://|mailto:)([^)\s]+)\)")
CODE_BLOCK = re.compile(r"^```.*?^```", re.DOTALL | re.MULTILINE)
LINKED_DOCUMENTS = sorted(
    [
        REPO_ROOT / "AGENTS.md",
        REPO_ROOT / "ROADMAP.md",
        *(REPO_ROOT / "docs").rglob("*.md"),
        *SHARED_SKILLS.glob("*/SKILL.md"),
    ]
)
HOOK_SCRIPTS = ("session_start_reminder.py", "block_main_changes.py")
FRONT_MATTER = re.compile(r"\A---\n(.*?)\n---\n", re.DOTALL)


def front_matter(path: Path) -> dict[str, str]:
    match = FRONT_MATTER.match(path.read_text(encoding="utf-8"))
    assert match, f"{path} has no front matter"
    fields = dict(line.split(": ", 1) for line in match.group(1).splitlines())
    return fields


def anchors(path: Path) -> set[str]:
    """The anchors GitHub gives to the headings of a Markdown file."""
    text = CODE_BLOCK.sub("", path.read_text(encoding="utf-8"))
    headings = re.findall(r"^#+ (.+)$", text, re.MULTILINE)
    return {re.sub(r"[^\w\- ]", "", heading.lower()).replace(" ", "-") for heading in headings}


def shared_skills() -> list[str]:
    return sorted(path.parent.name for path in SHARED_SKILLS.glob("*/SKILL.md"))


def hook_commands(config_path: Path, event: str) -> list[str]:
    config = json.loads(config_path.read_text(encoding="utf-8"))
    return [
        command
        for group in config["hooks"][event]
        for hook in group["hooks"]
        for command in (hook.get("command", ""), hook.get("commandWindows", ""))
        if command
    ]


def test_claude_checks_both_of_its_shells() -> None:
    config = json.loads((REPO_ROOT / ".claude" / "settings.json").read_text(encoding="utf-8"))
    groups = config["hooks"]["PreToolUse"]
    tools = {tool for group in groups for tool in group["matcher"].split("|")}
    assert {"Bash", "PowerShell"} <= tools


def test_claude_md_imports_agents_md() -> None:
    assert (REPO_ROOT / "AGENTS.md").is_file()
    lines = (REPO_ROOT / "CLAUDE.md").read_text(encoding="utf-8").splitlines()
    assert "@AGENTS.md" in lines


def test_rules_loaded_into_every_session_stay_short() -> None:
    size = (REPO_ROOT / "AGENTS.md").stat().st_size
    assert size <= MAX_RULES_BYTES, "move details from AGENTS.md to docs/ or a skill"


def test_agents_md_names_every_shared_skill() -> None:
    rules = (REPO_ROOT / "AGENTS.md").read_text(encoding="utf-8")
    assert [name for name in shared_skills() if f"`{name}`" not in rules] == []


@pytest.mark.parametrize(
    "document", LINKED_DOCUMENTS, ids=lambda path: path.relative_to(REPO_ROOT).as_posix()
)
def test_links_between_documents_resolve(document: Path) -> None:
    text = CODE_BLOCK.sub("", document.read_text(encoding="utf-8"))
    for link in LINK.findall(text):
        name, _, anchor = link.partition("#")
        target = (document.parent / name).resolve() if name else document
        assert target.exists(), f"broken link {link}"
        if anchor and target.suffix == ".md":
            assert anchor in anchors(target), f"no such heading: {link}"


def test_every_shared_skill_is_named_after_its_folder() -> None:
    assert shared_skills()
    for name in shared_skills():
        fields = front_matter(SHARED_SKILLS / name / "SKILL.md")
        assert fields["name"] == name
        assert fields["description"]
        # An unquoted ": " is a YAML error, and a strict parser would skip the skill.
        assert ": " not in fields["description"]


@pytest.mark.parametrize("name", shared_skills())
def test_claude_skill_stub_matches_the_shared_skill(name: str) -> None:
    if name in NOT_CLAUDE_SKILLS:
        return
    stub = CLAUDE_SKILLS / name / "SKILL.md"
    assert stub.is_file(), f"add the Claude Code stub {stub.relative_to(REPO_ROOT)}"
    assert front_matter(stub) == front_matter(SHARED_SKILLS / name / "SKILL.md")
    assert f".agents/skills/{name}/SKILL.md" in stub.read_text(encoding="utf-8")


def test_every_claude_skill_stub_has_a_shared_skill() -> None:
    stubs = {path.parent.name for path in CLAUDE_SKILLS.glob("*/SKILL.md")}
    assert stubs == set(shared_skills()) - NOT_CLAUDE_SKILLS


def test_isolation_reviewer_subagent_points_to_the_shared_skill() -> None:
    agent = (REPO_ROOT / ".claude" / "agents" / "isolation-reviewer.md").read_text(encoding="utf-8")
    assert ".agents/skills/isolation-review/SKILL.md" in agent
    assert (SHARED_SKILLS / "isolation-review" / "SKILL.md").is_file()


@pytest.mark.parametrize(
    ("config", "event", "script"),
    [
        (config, event, script)
        for config in (".claude/settings.json", ".codex/hooks.json")
        for event, script in zip(("SessionStart", "PreToolUse"), HOOK_SCRIPTS, strict=True)
    ],
)
def test_hooks_are_registered_for_both_agents(config: str, event: str, script: str) -> None:
    assert (REPO_ROOT / ".agents" / "hooks" / script).is_file()
    commands = hook_commands(REPO_ROOT / config, event)
    assert commands
    assert all(f".agents/hooks/{script}" in command for command in commands)
