""".claude/hooks/block_main_changes.py: the Claude Code hook that keeps `main` untouched."""

import importlib.util
import io
import json
from collections.abc import Mapping
from types import ModuleType

import pytest

from app.core.config import REPO_ROOT


def load_hook() -> ModuleType:
    path = REPO_ROOT / ".claude" / "hooks" / "block_main_changes.py"
    spec = importlib.util.spec_from_file_location("block_main_changes", path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


hook = load_hook()


@pytest.mark.parametrize(
    "command",
    [
        "git commit -m 'x'",
        "git add . && git commit -F msg.txt",
        "git -C web commit -m x",
        "git merge feature",
        "git cherry-pick abc123",
        "git revert HEAD",
        "git push",
        "git push origin",
        "git push origin main",
        "git push -u origin main",
        "git push origin HEAD",
        "git push origin HEAD:main",
        "git push origin refs/heads/main",
        "git push --mirror",
        "git push --all",
    ],
)
def test_changes_on_main_are_blocked(command: str) -> None:
    assert hook.find_problem(command, "main") is not None


@pytest.mark.parametrize(
    "command",
    [
        "git push --force origin chore/x",
        "git push -f origin chore/x",
        "git push -uf origin chore/x",
        "git push origin +chore/x",
        "git push --force-with-lease origin chore/x",
        "git push origin chore/x --force",
    ],
)
def test_force_push_is_blocked_on_any_branch(command: str) -> None:
    assert hook.find_problem(command, "chore/x") is not None


@pytest.mark.parametrize(
    "command",
    [
        "git push origin main",
        "git push origin HEAD:main",
        "git push origin chore/x:main",
        "git push origin :main",
    ],
)
def test_pushing_to_main_is_blocked_from_a_feature_branch(command: str) -> None:
    assert hook.find_problem(command, "chore/x") is not None


@pytest.mark.parametrize(
    "command",
    [
        "git commit -m 'x'",
        "git merge main",
        "git push",
        "git push -u origin chore/x",
        "git push origin HEAD",
        "git push origin chore/x:chore/y",
        "git push origin --delete chore/old",
        "git status",
        "git pull",
        "git log --oneline -3",
        "gh pr merge 5 --squash --delete-branch",
        "echo git push origin main",
        "ls | grep commit",
    ],
)
def test_normal_work_on_a_feature_branch_is_allowed(command: str) -> None:
    assert hook.find_problem(command, "chore/x") is None


@pytest.mark.parametrize(
    "command",
    [
        "git status",
        "git pull",
        "git switch -c chore/x && git commit -m x",
        "git checkout -b fix/x; git push -u origin fix/x",
        "git switch chore/x && git commit -m x",
    ],
)
def test_reading_and_branching_off_main_is_allowed(command: str) -> None:
    assert hook.find_problem(command, "main") is None


def test_a_switch_to_main_in_the_same_command_is_noticed() -> None:
    assert hook.find_problem("git switch main && git commit -m x", "chore/x") is not None
    assert hook.find_problem("git checkout main; git push", "chore/x") is not None


def run_hook(
    monkeypatch: pytest.MonkeyPatch, event: Mapping[str, object], branch: str
) -> tuple[int, str]:
    monkeypatch.setattr("sys.stdin", io.StringIO(json.dumps(event)))
    monkeypatch.setattr(hook, "current_branch", lambda cwd: branch)
    stderr = io.StringIO()
    monkeypatch.setattr("sys.stderr", stderr)
    return hook.main(), stderr.getvalue()


def test_main_blocks_with_exit_code_2_and_explains(monkeypatch: pytest.MonkeyPatch) -> None:
    event = {"tool_name": "Bash", "tool_input": {"command": "git commit -m x"}, "cwd": "."}
    code, message = run_hook(monkeypatch, event, "main")
    assert code == 2
    assert "pull requests" in message and "pr-flow" in message


def test_main_lets_other_tools_and_commands_through(monkeypatch: pytest.MonkeyPatch) -> None:
    other_tool = {"tool_name": "Edit", "tool_input": {"command": "git commit"}}
    assert run_hook(monkeypatch, other_tool, "main")[0] == 0
    no_git = {"tool_name": "Bash", "tool_input": {"command": "ls -la"}}
    assert run_hook(monkeypatch, no_git, "main")[0] == 0
    ok = {"tool_name": "Bash", "tool_input": {"command": "git commit -m x"}}
    assert run_hook(monkeypatch, ok, "chore/x")[0] == 0


def test_main_ignores_input_that_is_not_json(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("sys.stdin", io.StringIO("not json"))
    assert hook.main() == 0
