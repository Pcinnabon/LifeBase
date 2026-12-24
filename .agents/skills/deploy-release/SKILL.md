---
name: deploy-release
description: The LifeBase procedure for deploying a release to the production server or rolling back to an earlier one with scripts/deploy.py. Use whenever the author asks to deploy, release, ship to the server, roll back, or check which release is running.
---

# Deploy and roll back a release

A deployment changes the production server, so it is never started on the agent's own initiative: only when the author asks for it in this conversation. The permission covers that one deployment. The full description of releases (images, files on the server, the first admin, imports) is `docs/OPERATIONS.md`, section 1; this skill is the order of steps.

## 1. Before deploying

1. The change is merged into `main` (see the `pr-flow` skill). Only `origin/main` and released tags are deployed, never a local branch.
2. The `Release images` workflow for the commit has finished successfully:
   `gh run list --workflow release.yml --branch main --limit 3`
   If it is still running, wait for it; do not poll in a loop (see "Waiting for CI" in the `pr-flow` skill).
3. Read the pull requests since the last release. If one adds a migration, say so to the author: a rollback across a migration needs the migration's downgrade first. A migration that converts data with no way back (its description says so) needs three things before the deploy: a fresh backup, a run on a copy of that backup, and the author's "yes" after seeing the result of that run.
4. The server address is in `private/operations.md`, never in the repository, PR text or chat summaries committed anywhere.

## 2. Check SSH first

Run every `ssh` and `scp` to the server through the PowerShell tool, never Bash: Bash's ssh does not see the Windows ssh-agent.

- Use the server's IPv4 address, not the provider's host name. Only the IP is in `known_hosts`; with the host name ssh stops at a host-key question and a background deployment waits silently forever.
- Check the key and the address before the deployment (from PowerShell):
  ```powershell
  ssh -o BatchMode=yes ubuntu@<server-ip> true
  ```
- If it answers `Permission denied (publickey)`, the key is not in ssh-agent after a reboot. Ask the author to run `ssh-add $HOME\.ssh\lifebase_server` and wait. This is the author's step; never look for the key file or work around the agent.
- The server's firewall blocks an address after 6 SSH connections in 30 seconds, and a deployment uses three. Do not run other SSH commands right before it.

## 3. Deploy

From the repository root, in PowerShell:

```powershell
.\.venv\Scripts\python.exe scripts\deploy.py --host ubuntu@<server-ip>
```

The tip of `origin/main` is the usual choice. To deploy a version made by release-please, pass `--release vX.Y.Z` instead (it resolves the tag to the commit's `sha-...` images).

It copies the Compose files, writes `release.env`, pulls the images and runs `docker compose up -d --no-build --wait`: the `migrate` container applies migrations, the backend must become healthy, then the website container starts. Run it in the background and read its output when it exits; a normal run takes a few minutes.

## 4. Check the result

- The script ends without an error (a failed `--wait` means the new release did not become healthy).
- The site's health check passes (see "Monitoring" in `docs/OPERATIONS.md`, section 4).
- Open the site in the built-in browser and look at the page the release changed.
- `GET /api/v1/health` names the version and build that now run (`version`, `build`); the profile's "About the app" shows the same for the website.
- Report to the author, in Russian, which release (version and `sha-...`) now runs and what it contains.

## 5. Roll back

A given release is deployed with `--tag`; the previous one is in `release.env.previous` on the server, and the release workflow lists all tags:

```powershell
.\.venv\Scripts\python.exe scripts\deploy.py --host ubuntu@<server-ip> --tag sha-<12 characters>
```

If the release being left behind added a migration, stop and ask the author first: the migration must be downgraded before the older backend starts, and a downgrade can lose data.

## 6. After the deployment

If the release changed commands or operations, update the matching Wiki page and `docs/OPERATIONS.md` (see the end of the `pr-flow` skill).
