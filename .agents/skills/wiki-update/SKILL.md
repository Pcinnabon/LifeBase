---
name: wiki-update
description: How to update the LifeBase GitHub Wiki (plain-language guides for the author, in Russian) after a merged PR changes the stack, commands or operations, and how to add a new wiki page. Use right after merging such a PR, when the author asks to change the wiki, or when a new technology or instruction needs a page.
---

# Updating the Wiki

The Wiki explains the project to the author in Russian. `docs/` stays the source of truth (English); the Wiki says the same in plain words and gives step-by-step instructions. It is a separate git repository, cloned as `LifeBase.wiki` next to this one (`C:\dev\pcinnabon\LifeBase.wiki`), and its branch is `master`. It is not reviewed through pull requests: the agent commits and pushes there directly, right after the merge that made the change necessary. The hook that guards `main` recognises the Wiki by its `origin` (`.wiki.git`) and lets those commits through; force pushes stay blocked.

## 1. Decide whether the Wiki changes

After a PR is merged, check what it changed:

| The PR changed | Update |
|---|---|
| a technology, library or tool of the stack | `Technology-guide.md` (what it is and why it was chosen) |
| local setup, dev commands, test accounts | `Local-development.md` |
| releases, deployment, rollback | `Release-and-rollback.md` |
| backups, restore, monitoring | `Backups-and-restore.md` |
| registration, access, disabling or deleting users | `Users-and-access.md` |
| issues, the board, branches, PR workflow | `Tasks-and-pull-requests.md` |

If the PR changed none of these (a bug fix, a feature that adds no technology or command), the Wiki stays as it is. Say so in one line instead of touching it.

## 2. Edit

1. In `C:\dev\pcinnabon\LifeBase.wiki`: `git pull`.
2. Change the page. The text is Russian, simple and step by step, with PowerShell commands marked as such and the place to run them named. Link to the English source (`docs/OPERATIONS.md`, `docs/architecture/`) instead of copying it.
3. A new page gets an English file name (`Release-and-rollback.md`) and a Russian `#` heading. Link to it as `[[<Russian title>|English-name]]` in `_Sidebar.md` and `Home.md`, in the right group (reference or instructions).
4. Inside a table use an ordinary link with the full address of the page (`[<title>](https://github.com/<owner>/<repo>/wiki/<English-name>)`): the pipe of a `[[...|...]]` link ends the cell and cuts its text.

## 3. Check before pushing

The Wiki is public. It never contains the server address, the domain, secrets or personal data (real names, real workout or rating data); use placeholders such as `<server>` (the Russian text of the page reads the same way: a placeholder in angle brackets). Before committing:

```
git diff
```

and read the diff for exactly those things. If the source change itself needed an address, write the placeholder.

## 4. Commit and push

English commit message, as in the Wiki's history (for example `Release and rollback: deployment checks`), with the usual attribution line. Then push to `master`:

```
git add -A
git commit
git push
```

Tell the author, in Russian, which page changed and what the change was. If a step could not be done (for example the author's decision is needed on wording), name it.
