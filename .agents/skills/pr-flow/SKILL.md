---
name: pr-flow
description: The LifeBase workflow for taking a change from a branch to `main` (branch naming, commit, push, opening a pull request, waiting for CI without polling, going through the PR checklist, merging only after the author's explicit yes). Use whenever you are about to create a branch, commit, push, open or update a PR, wait for CI, or merge.
---

# Branch, pull request, CI, merge

This is the procedure. The hard rules stay in `AGENTS.md`: `main` changes only through pull requests, never commit or push to `main` directly, and the agent merges only after the author explicitly answers "yes" to the question about merging that specific PR.

## 1. Branch

Each task or step gets its own branch from an up-to-date `main`:

- `feat/...` new functionality
- `fix/...` bug fix
- `chore/...` infrastructure, settings
- `docs/...` documentation

When work on a GitHub issue starts, move it to "In progress" on the project board and assign it to the author (skill `github-issues`).

## 2. Before committing

- Check the mandatory roadmap handoff (skill `session-and-roadmap`) for the final PR of a step. The tracked `ROADMAP.md` is public project documentation.
- Run the tests that cover the change and make sure they pass.
- Check the changes for secrets and personal data.
- Review `git diff --cached --stat` and confirm that every staged file belongs in the public project (code, tests, configuration, user and architecture documentation). Working notes, questions to the author, drafts, plans, scratch files and PR description files stay out; they go to `private/` or the session scratchpad. If unsure whether a file belongs, ask the author.
- Hooks are never bypassed with `--no-verify`. If a hook fixed files, stage them again and repeat the commit.

## 3. Push and open the PR

The agent creates the branch, commits, pushes the branch and opens the PR with `gh pr create`.

- The PR title follows Conventional Commits (`feat: ...`, `fix(web): ...`, `docs: ...`, `chore: ...`; `!` after the type for a breaking change), in English with a capital letter after the colon. The `PR title` check fails otherwise; the title becomes the commit message in `main` and decides the next version (`feat` minor, `fix` patch below 1.0). A wrong title is fixed with `gh pr edit <number> --title ...`, and the check runs again.
- Write the PR description to a file and pass `--body-file`. Windows PowerShell 5.1 mangles arguments with embedded quotes. Edit an existing description in Bash, never through a PowerShell variable: PowerShell splits command output into lines and joins them with spaces when writing, which destroys the Markdown.
- The description names its issue: `Fixes #N` (merging closes it), or `Part of #N` when a roadmap step is done in several PRs and this is not the last one.
- The description has a test-plan checklist with a "CI green" item.

## 4. Waiting for CI

No polling and no conditional "merge if green" questions.

1. After pushing and opening the PR, keep the reply short and end it with a status line as the very last line, in the author's language, starting with ⏳: CI checks are running for PR #N, they usually take about a minute, the agent will report back on its own when they finish. While CI runs, the last visible text must be this status, never other content. The end-of-turn status says the same.
   Start a background listener for the PR's CI completion event:
   `gh event listen --resource <PR URL> --event com.github.pull_request.check_suite.status.changed.v1 --timeout 30m`
   Right after it attaches, read the current checks once, in case CI already finished.
   An agent that cannot run a background command runs `gh pr checks <number> --watch` once in the foreground instead (with a timeout of about 15 minutes); it is the one allowed wait, never a loop of repeated checks.
2. When the listener exits (event or timeout), read the checks with `gh pr checks <number>`. If some are still pending, start the listener again.
3. **All checks green:** go through the PR's test-plan checklist, tick every completed item in the description (including "CI green") and confirm that no item is left unticked. An item that cannot be done yet is named in the merge question with the reason. Then state briefly what the PR contains and ask the author whether to merge. Check the list once more right before merging.
4. **Any check red:** read the log, fix the problem on the same branch, push, and go back to step 1, without asking about merging.

## Handing over unfinished work

Two agents (Claude Code and Codex) work on this repository, and either may stop in the middle of a step (usage limits, the end of a session). Unfinished work never stays only in a chat or in an uncommitted working tree:

1. Commit what is there on the step's branch (the hooks still run; tests may be red only if the status says so) and push it.
2. Open a **draft** PR (`gh pr create --draft`), or update the existing one, with a status block at the top of the description:

   ```
   ## Status (handover)
   - Done: ...
   - Left: ...
   - Next: the very next action, concrete enough to start without the chat
   - Open questions to the author: ... (or none)
   ```

   The description is public: no personal data, no server addresses, no working notes beyond this status.
3. The agent that takes over starts with the `session-and-roadmap` skill, finds the draft PR (`gh pr list --draft`), checks out its branch, reads the status and continues from "Next". It keeps the status current while it works and removes the block (and marks the PR ready with `gh pr ready`) when the step is complete.

Draft PRs run CI like any other PR but are never merged while they are drafts.

## Release pull requests

release-please keeps one pull request open, titled `chore(main): release X.Y.Z`, with `version.txt` and `CHANGELOG.md`. Its checks are started by the release-please workflow. It is merged like any other PR, only after the author's yes; merging it tags `vX.Y.Z` and creates the GitHub Release. Then deploy it when the author asks (`deploy-release` skill).

## 5. Merge

Only after the author's explicit "yes" for this specific PR. The permission covers one PR and does not carry over to the next.

```
gh pr merge <number> --squash --delete-branch
```

The whole PR becomes one commit in `main` and the branch is deleted on GitHub. Afterwards run `git switch main` and `git pull`. Then update the matching Wiki page if the merged PR changed the stack, commands or operations.

## When CI jobs change

Required checks are matched by job name. When a job in `ci.yml` is renamed, added or removed, update the branch protection and the list of checks in `docs/architecture/deployment.md` in the same PR (`gh api -X PUT repos/<owner>/<repo>/branches/main/protection`), otherwise every PR waits forever for the old check.
