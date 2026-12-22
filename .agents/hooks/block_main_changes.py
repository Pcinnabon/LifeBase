"""PreToolUse hook of Claude Code and Codex: keep the agent off `main` and away from force pushes.

`main` changes only through pull requests (see the `pr-flow` skill). GitHub branch protection
already rejects a push to `main`; this hook stops the attempt earlier, before the command runs,
and tells the agent why. It reads the hook JSON from standard input and exits with code 2 (which
blocks the command and shows the message to the agent) when the command is one of:

- `git commit`, `merge`, `cherry-pick` or `revert` while `main` is the current branch;
- `git push` of `main`, or of the current branch while it is `main`;
- any force push (`--force`, `-f`, `--force-with-lease`, a `+refspec`).

The branch is read in the repository the command works in: the session's folder, changed by
`cd <folder>` earlier in the same command line or by `git -C <folder>`. A GitHub Wiki (its
`origin` ends in `.wiki.git`) has no pull requests, so commits and pushes to its branch are
allowed there; force pushes stay blocked everywhere.

Commands of Claude Code's PowerShell tool are checked as well: backslash paths, `Set-Location`,
script blocks (`if ($?) { git push }`) and the call operator (`& git push`).

Merging a pull request on GitHub (`gh pr merge`) and `git pull` are not touched.
Limit: only the branch switches and folder changes visible in the same command line are tracked.
"""

import json
import os
import re
import shlex
import subprocess
import sys

PROTECTED = frozenset({"main", "master"})
SHELL_TOOLS = frozenset({"Bash", "PowerShell"})
GIT_NAMES = frozenset({"git", "git.exe"})
CHANGE_FOLDER = frozenset({"cd", "chdir", "sl", "set-location"})
CHANGING = frozenset({"commit", "merge", "cherry-pick", "revert"})
FORCE_FLAGS = ("--force", "--force-with-lease", "--force-if-includes")
# Options of `git` itself that take a separate value.
GIT_OPTIONS_WITH_VALUE = frozenset({"-C", "-c", "--git-dir", "--work-tree", "--namespace"})


def current_branch(cwd: str | None) -> str:
    """The checked-out branch, or an empty string if it cannot be read."""
    try:
        result = subprocess.run(
            ["git", "branch", "--show-current"],
            cwd=cwd or None,
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return ""
    return result.stdout.strip()


def is_wiki(cwd: str | None) -> bool:
    """Whether the repository is a GitHub Wiki, which takes commits directly (no pull requests)."""
    try:
        result = subprocess.run(
            ["git", "config", "--get", "remote.origin.url"],
            cwd=cwd or None,
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return False
    return result.stdout.strip().removesuffix("/").endswith((".wiki.git", ".wiki"))


def resolve(cwd: str, path: str) -> str:
    """`path` as seen from `cwd`; Git Bash paths such as /c/dev become C:/dev on Windows."""
    path = os.path.expanduser(path)
    drive = re.fullmatch(r"/([a-zA-Z])(/.*)?", path)
    if os.name == "nt" and drive:
        path = f"{drive.group(1).upper()}:{drive.group(2) or '/'}"
    return os.path.normpath(os.path.join(cwd, path))


def git_folder(words: list[str]) -> str | None:
    """The folder given to `git -C`, if any."""
    for i, word in enumerate(words[1:-1], start=1):
        if not word.startswith("-"):
            return None
        if word == "-C":
            return words[i + 1]
    return None


def from_powershell(command: str) -> str:
    """A PowerShell command line in the form the checks below read (they follow POSIX rules)."""
    command = re.sub(r"`\r?\n", " ", command)  # a backtick continues the line
    command = command.replace("\\", "/")
    # Script blocks hold commands of their own; `@{` is a hashtable or a Git revision (`x@{1}`).
    command = re.sub(r"(?<!@)\{|\}", ";", command)
    return re.sub(r"(^|[;|\n])\s*&\s+", r"\1 ", command)


def split_segments(command: str) -> list[list[str]]:
    """The command line as separate commands, each as a list of words."""
    segments: list[list[str]] = []
    for part in re.split(r"&&|\|\||;|\||\n", command):
        try:
            words = shlex.split(part, comments=False)
        except ValueError:
            words = part.split()
        if words:
            segments.append(words)
    return segments


def git_call(words: list[str]) -> tuple[str, list[str]] | None:
    """(subcommand, its arguments) for a `git ...` command, otherwise None."""
    if not words or words[0].lower() not in GIT_NAMES:
        return None
    i = 1
    while i < len(words) and words[i].startswith("-"):
        i += 2 if words[i] in GIT_OPTIONS_WITH_VALUE else 1
    if i >= len(words):
        return None
    return words[i], words[i + 1 :]


def branch_after_switch(args: list[str], branch: str) -> str:
    """The branch after `git switch` or `git checkout` (only plain branch names are tracked)."""
    if "--" in args:
        return branch
    for flag in ("-c", "-C", "-b", "-B"):
        if flag in args and args.index(flag) + 1 < len(args):
            return args[args.index(flag) + 1]
    names = [a for a in args if not a.startswith("-")]
    return names[-1] if names else branch


def push_problem(args: list[str], branch: str, wiki: bool = False) -> str | None:
    """Why a `git push` with these arguments is not allowed, or None."""
    for arg in args:
        if arg in ("-f", *FORCE_FLAGS) or arg.startswith(("--force=", "--force-with-lease=")):
            return "force pushes are never allowed"
        if re.fullmatch(r"-[a-zA-Z]*f[a-zA-Z]*", arg):
            return "force pushes are never allowed"
    if wiki:
        # A wiki takes pushes to its branch; only a `+refspec` would rewrite history.
        forced = any(a.startswith("+") for a in args)
        return "force pushes are never allowed" if forced else None
    for arg in args:
        if arg in ("--mirror", "--all") and branch in PROTECTED:
            return f"this would push {branch}"
    positionals = [a for a in args if not a.startswith("-")]
    refspecs = positionals[1:]  # the first one is the remote
    if not refspecs:
        return f"pushing {branch} directly" if branch in PROTECTED else None
    for refspec in refspecs:
        if refspec.startswith("+"):
            return "force pushes are never allowed"
        destination = refspec.split(":")[-1].removeprefix("refs/heads/")
        if destination in PROTECTED or (destination == "HEAD" and branch in PROTECTED):
            return f"pushing to {destination if destination != 'HEAD' else branch} directly"
    return None


def find_problem(
    command: str, branch: str, cwd: str | None = None, wiki: bool = False
) -> str | None:
    """Why the command line must be blocked, or None if it may run.

    `branch` and `wiki` describe the repository in `cwd`; with a known `cwd`, `cd` and
    `git -C` move the check to the repository they name."""
    for words in split_segments(command):
        if words[0].lower() in CHANGE_FOLDER and cwd is not None:
            folders = [word for word in words[1:] if not word.startswith("-")]
            target = resolve(cwd, folders[0] if folders else "~")
            # A failed `cd` leaves the shell where it was (and `;` runs the rest there).
            if os.path.isdir(target):
                cwd = target
                branch, wiki = current_branch(cwd), is_wiki(cwd)
            continue
        call = git_call(words)
        if call is None:
            continue
        subcommand, args = call
        here_branch, here_wiki = branch, wiki
        folder = git_folder(words)
        if folder is not None and cwd is not None:
            there = resolve(cwd, folder)
            here_branch, here_wiki = current_branch(there), is_wiki(there)
        if subcommand in ("switch", "checkout"):
            if folder is None:
                branch = branch_after_switch(args, branch)
        elif subcommand in CHANGING and here_branch in PROTECTED and not here_wiki:
            return f"`git {subcommand}` on {here_branch}"
        elif subcommand == "push":
            problem = push_problem(args, here_branch, here_wiki)
            if problem:
                return problem
    return None


def main() -> int:
    try:
        event = json.load(sys.stdin)
    except json.JSONDecodeError:
        return 0
    tool = event.get("tool_name")
    if tool not in SHELL_TOOLS:
        return 0
    command = str((event.get("tool_input") or {}).get("command", ""))
    if tool == "PowerShell":
        command = from_powershell(command)
    if "git" not in command:
        return 0
    cwd = event.get("cwd")
    cwd = str(cwd) if cwd else None
    problem = find_problem(command, current_branch(cwd), cwd, is_wiki(cwd))
    if problem is None:
        return 0
    print(
        f"Blocked: {problem}. `main` changes only through pull requests: create a branch "
        "(feat/, fix/, chore/ or docs/), commit there, open a PR and merge it with "
        "`gh pr merge` after the author's explicit yes. Force pushes are never allowed. "
        "See the `pr-flow` skill.",
        file=sys.stderr,
    )
    return 2


if __name__ == "__main__":
    sys.exit(main())
