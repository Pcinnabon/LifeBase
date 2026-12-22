""".agents/hooks/block_main_changes.py: the agent hook that keeps `main` untouched."""

import importlib.util
import io
import json
import os
import subprocess
from collections.abc import Mapping
from pathlib import Path
from types import ModuleType

import pytest

from app.core.config import REPO_ROOT


def load_hook() -> ModuleType:
    path = REPO_ROOT / ".agents" / "hooks" / "block_main_changes.py"
    spec = importlib.util.spec_from_file_location("block_main_changes", path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


hook = load_hook()


@pytest.fixture(autouse=True)
def plain_git_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    """Run git as an agent's shell does, not as a git hook does.

    A pre-push hook in a worktree runs these tests with `GIT_DIR` and similar variables set,
    which would point every git call (and the temporary repositories below) at the real one.
    """
    for name in list(os.environ):
        if name.startswith("GIT_"):
            monkeypatch.delenv(name)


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
    monkeypatch.setattr(hook, "is_wiki", lambda cwd: False)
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


@pytest.mark.parametrize(
    "command",
    [
        "git commit -m x",
        "git push origin main",
        "git add .; if ($?) { git commit -m x }",
        "& git push origin main",
        "git.exe push origin main",
        "git push `\n  origin main",
        "git push --force origin chore/x",
    ],
)
def test_powershell_commands_are_checked_too(monkeypatch: pytest.MonkeyPatch, command: str) -> None:
    event = {"tool_name": "PowerShell", "tool_input": {"command": command}, "cwd": "."}
    assert run_hook(monkeypatch, event, "main")[0] == 2


def test_powershell_work_on_a_feature_branch_is_allowed(monkeypatch: pytest.MonkeyPatch) -> None:
    for command in ("git commit -m x", "git show HEAD@{1}", "git push -u origin chore/x"):
        event = {"tool_name": "PowerShell", "tool_input": {"command": command}, "cwd": "."}
        assert run_hook(monkeypatch, event, "chore/x")[0] == 0


def test_main_ignores_input_that_is_not_json(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("sys.stdin", io.StringIO("not json"))
    assert hook.main() == 0


def make_repo(path: Path, branch: str, origin: str) -> Path:
    path.mkdir()
    for args in (
        ["init", "-q", "-b", branch],
        ["remote", "add", "origin", origin],
    ):
        subprocess.run(["git", *args], cwd=path, check=True)
    return path


@pytest.fixture
def repos(tmp_path: Path) -> tuple[Path, Path, Path]:
    """A project on main, a project on a feature branch and its wiki on master."""
    project = make_repo(tmp_path / "project", "main", "https://github.com/o/p.git")
    feature = make_repo(tmp_path / "feature", "fix/x", "https://github.com/o/p.git")
    wiki = make_repo(tmp_path / "p.wiki", "master", "https://github.com/o/p.wiki.git")
    return project, feature, wiki


def check(command: str, cwd: Path) -> str | None:
    problem: str | None = hook.find_problem(
        command, hook.current_branch(str(cwd)), str(cwd), hook.is_wiki(str(cwd))
    )
    return problem


def test_the_wiki_takes_commits_and_pushes_directly(repos: tuple[Path, Path, Path]) -> None:
    project, _, wiki = repos
    assert check(f'cd "{wiki}" && git commit -m x && git push', project) is None
    assert check(f'git -C "{wiki}" commit -m x', project) is None
    assert check("git commit -m x; git push origin master", wiki) is None


def test_force_pushes_stay_blocked_in_the_wiki(repos: tuple[Path, Path, Path]) -> None:
    project, _, wiki = repos
    assert check(f'cd "{wiki}" && git push --force', project) is not None
    assert check("git push origin +master", wiki) is not None


def test_the_branch_is_read_where_the_command_works(repos: tuple[Path, Path, Path]) -> None:
    project, feature, wiki = repos
    assert check("git commit -m x", project) is not None
    assert check(f'cd "{project}" && git commit -m x', feature) is not None
    assert check(f'git -C "{project}" push', wiki) is not None
    assert check(f'cd "{feature}" && git commit -m x', project) is None
    # A folder that does not exist leaves the shell where it was.
    assert check("cd missing; git commit -m x", project) is not None


def test_powershell_folder_changes_are_followed(repos: tuple[Path, Path, Path]) -> None:
    project, feature, _ = repos
    to_project = hook.from_powershell(f'Set-Location -LiteralPath "{project}"; git commit -m x')
    assert check(to_project, feature) is not None
    to_feature = hook.from_powershell(f'cd "{feature}"; git commit -m x')
    assert check(to_feature, project) is None


def test_git_bash_paths_are_understood_on_windows() -> None:
    resolved = hook.resolve("C:/anywhere", "/c/dev/repo")
    expected = "C:\\dev\\repo" if os.name == "nt" else "/c/dev/repo"
    assert resolved == expected
    assert hook.resolve("/base", "..") == os.path.normpath("/")
