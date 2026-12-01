# GitHub and Render Deployment

This project runs as a persistent Node.js and Socket.IO service with PostgreSQL.
Use Render for the application and database; Vercel Functions are not suitable
for its persistent WebSocket connections.

## 1. Check the project before publishing

From the repository root, run:

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run build
docker compose config --quiet
```

The GitHub Actions workflow runs the tests against PostgreSQL, builds the
frontend, checks production dependencies, and validates the Compose
configuration. Render waits for GitHub checks to pass before deploying `main`.

The Git ignore rules exclude local environment files, database data, private
certificates, executables, Windows-only `.bat` helpers, generated bundles, and
other local outputs. Essential root documentation is explicitly included.
Test source under `test/` is intentionally kept in Git so CI can execute it;
only generated test reports and coverage are ignored.

Before staging, inspect what Git will publish:

```powershell
git status --short --ignored
git check-ignore .env data\realtime-lab.sqlite dev-key.pem cloudflared.exe
```

Do not force-add ignored secrets, local databases, certificates, or generated
files.

## 2. Create the GitHub repository and push

Create an empty repository in your GitHub account. Do not initialize it with a
README, license, or `.gitignore`; those files already belong to this project.
Use `main` as the default branch.

Review the staged content and create the initial commit:

```powershell
git add -A
git diff --cached --check
git diff --cached --stat
git commit -m "Prepare Realtime Lab for deployment"
```

Add the repository URL from GitHub as `origin` if one is not already configured,
then push:

```powershell
git remote add origin https://github.com/OWNER/REPOSITORY.git
git push -u origin main
```

Replace `OWNER/REPOSITORY` with the actual GitHub owner and repository name. If
`git remote -v` already lists `origin`, verify it points to the intended
repository and skip `git remote add`.

## 3. Create the Render services

1. In Render, choose **New → Blueprint** and connect the GitHub repository.
2. Select the repository's `main` branch and confirm Render detects the root
   [`render.yaml`](./render.yaml).
3. Review the Blueprint resources and costs before applying it. It provisions
   the web service and a paid Render Postgres database with 1 GB of storage.
4. Set `ADMIN_EMAILS` to the comma-separated email addresses that should receive
   administrator privileges. Keep database and TURN credentials in Render
   environment settings, not in Git.
5. Apply the Blueprint and wait for the first build and deployment. The app
   applies pending database migrations before serving traffic. Confirm the
   service's `/readyz` endpoint reports `ready`.

Keep the web service and database in the same Render region. The app keeps
presence and call state in server memory, so use one running web instance.
Messages, accounts, and audit events persist in PostgreSQL. Existing SQLite
data is not automatically transferred.

## 4. Enable CI-gated automatic deployment

The Blueprint sets `autoDeployTrigger: checksPass`. Render will deploy a commit
from the linked `main` branch only after its GitHub checks pass. The workflow at
[`ci-cd.yml`](./.github/workflows/ci-cd.yml) runs for pull requests and pushes
to `main`; pull requests run verification only. No Render deploy-hook URL or
GitHub deploy secret is needed.

The first Blueprint deployment is initiated when you create the Render
services. For later changes, GitHub Actions must complete successfully before
Render deploys the commit. If deploying from a fork, make sure GitHub Actions
is enabled for the repository.

## 5. Configure calling and runtime settings

- `STUN_URLS` defaults to Google's public STUN endpoint. Replace it with your
  provider's value when available.
- For a TURN relay, configure `TURN_URLS`, `TURN_USERNAME`, and
  `TURN_CREDENTIAL` together in Render. These credentials are delivered to
  signed-in browsers, so use provider-issued credentials suitable for clients.
- Keep `TRUST_PROXY=true` when running behind Render's HTTPS proxy.
- Do not put `.env`, `DATABASE_URL`, TURN credentials, private keys, or the
  deploy-hook URL in GitHub source.

For local production-like testing with Docker and PostgreSQL, see the Docker
instructions in [README.md](./README.md).
