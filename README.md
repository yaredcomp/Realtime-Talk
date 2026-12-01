# Realtime Lab

Realtime Lab is a self-hosted chat and one-to-one calling app. Create an email
account, invite people you know, then message or start an audio or video call
with an accepted contact. Video calls keep both camera feeds visible in
side-by-side frames on desktop and a reachable call dock.

Figtree is served locally under the SIL Open Font License 1.1; see
`public/fonts/OFL.txt`.

## Run locally with Docker

Requirements: Docker Desktop with Docker Compose.

```powershell
$env:ADMIN_EMAILS = "admin@example.test"
docker compose up --build -d
docker compose ps
```

Open [http://localhost:3000](http://localhost:3000). Create an account with a
display name and email; use at least 12 characters for the password. Register
with the configured `ADMIN_EMAILS` address to open the administration
dashboard. Docker runs the app in production mode against a PostgreSQL 16
container, applies schema migrations at startup, and keeps database files in
the `postgres_data` named volume. The local database is also available on
`localhost:5433` for database tools.

Stop the app and database with `docker compose down`; persisted users,
conversations, and audits remain in the named volume. To intentionally reset
all local database data, remove that volume with `docker compose down -v`.

For quick non-Docker development, `npm install` and `npm.cmd run dev` continue
to use SQLite unless `DATABASE_URL` is set. Use Docker Compose when you need
local PostgreSQL behavior to match the deployed service.

## Contacts and messages

There is no public user directory. Invite someone using the email address they
will use for their account. The app creates a private link that expires after
seven days; copy and share it directly because email delivery is not configured.
The invited person can create an account with that email or sign in and accept
the invitation. Either person can accept an invitation shown in the app.

Messages, accounts, contacts, and audit events are stored in the configured
database. Conversation history loads the most recent 500 messages at a time;
older messages remain stored. Administrators can page through saved messages
and inspect recent audit events in the administration dashboard. Admin message
access is itself audited. Messages are not end-to-end encrypted, and
administrators can read their contents.

## Deploy on Render

For first-time GitHub setup and the CI-gated Render deployment flow, see
[DEPLOYMENT.md](./DEPLOYMENT.md).

The app uses a persistent Express and Socket.IO server. Deploy the complete
service to Render; Vercel Functions do not support this app's persistent
Socket.IO connections. The included `render.yaml` defines both the web service
and a managed Render Postgres database. Keep one running service instance
because live calls and presence are held in server memory.

1. Connect the repository to Render and deploy it as a Blueprint. Render
   provisions the web service and a paid `0.1c-256mb` Postgres instance with
   1 GB of storage; the web service receives its internal database connection
   string through `DATABASE_URL`. The database URL is server-only; do not
   expose it in browser code.
2. The server applies pending SQL migrations from
   [`supabase/migrations/`](./supabase/migrations/) before accepting traffic.
   The same migrations run automatically in Docker Compose. Keep the database
   in the same Render region as the web service.
3. Set `ADMIN_EMAILS` in Render to the comma-separated email address or
   addresses that should bootstrap as administrators. Register an account
   using one of those exact email addresses; its administration navigation
   appears after sign-in. From the dashboard, admins can grant or remove roles,
   suspend or restore accounts, and page through saved messages and audit
   events.
4. If creating the web service manually instead of using the Blueprint, use
   `npm ci --include=dev && npm run build && npm prune --omit=dev` as its
   build command and `npm start` as its start command. The build needs the
   development-only `esbuild` package even though the service runs in
   production mode; pruning leaves only runtime dependencies in the service.
   Render supplies `PORT`; set `TRUST_PROXY=true` behind its HTTPS proxy.
5. The app uses `STUN_URLS` (defaulting to Google's public STUN endpoint) and
   supports optional `TURN_URLS`, `TURN_USERNAME`, and `TURN_CREDENTIAL`
   settings. Replace the STUN value when your provider configuration is ready.
   Configure all three TURN values together if a TURN relay is used.

The server writes structured JSON request and runtime logs to stdout, which
Render collects. `/healthz` is a liveness check, `/readyz` checks server and
database readiness, and `/metrics` exposes Prometheus-format in-process
metrics. Metrics reset on restart; messages and audit events persist in
Postgres. Existing SQLite data is not automatically transferred to Postgres.

For local Docker testing, `docker compose up --build -d` starts both the app
and PostgreSQL. The database uses a named volume and is not copied into the
application image.

## Voice and video calls

Calls use WebRTC. The default configuration includes a public STUN server, but
some networks require a TURN relay. Configure provider-issued credentials in
`.env`:

```text
STUN_URLS=stun:your-stun.example:3478
TURN_URLS=turn:your-turn.example:3478,turns:your-turn.example:5349
TURN_USERNAME=provider-issued-username
TURN_CREDENTIAL=provider-issued-credential
```

Set all three TURN variables together. Signed-in browsers receive the
configured credentials, so public deployments should use provider-issued
short-lived credentials. No TURN service or credentials are bundled.

Browsers allow microphone and camera access only on `localhost` or a secure
context. To make calls from another device, run the app with a trusted HTTPS
certificate. For a local LAN setup with [mkcert](https://github.com/FiloSottile/mkcert):

```powershell
mkcert -install
mkcert -cert-file dev-cert.pem -key-file dev-key.pem 192.168.43.226 localhost 127.0.0.1
$env:HTTPS_CERT_PATH = (Resolve-Path .\dev-cert.pem).Path
$env:HTTPS_KEY_PATH = (Resolve-Path .\dev-key.pem).Path
npm.cmd start
```

Replace the example IP with the server's LAN address. The server logs the HTTPS
LAN URL. Trust the generated certificate on every calling device; an untrusted
certificate will still be blocked by the browser. On Windows clients, securely
copy only the public `rootCA.pem` from `mkcert -CAROOT`, then install it:

```powershell
certutil.exe -decode .\rootCA.pem .\rootCA.cer
Import-Certificate -FilePath .\rootCA.cer -CertStoreLocation Cert:\CurrentUser\Root
```

When publishing the app through a trusted reverse proxy or port-forwarding
service that terminates HTTPS, set `TRUST_PROXY=true` in the server environment.
This lets the app validate same-origin requests against the forwarded HTTPS
scheme. The origin host (including any non-default port) must still match the
request host. Do not enable this when clients can connect directly to the server
and spoof forwarded headers.

Never transfer `rootCA-key.pem` or `dev-key.pem`; keep private keys out of
source control. HTTPS, email delivery, account verification, password recovery,
and TURN are not configured by default. Call connectivity across restrictive
networks is not guaranteed without a working TURN service.

## Checks and service endpoints

```powershell
npm.cmd test
```

With the Docker PostgreSQL service running, the adapter integration test can
also run against that database:

```powershell
$env:TEST_DATABASE_URL = "postgres://realtime_lab:local-dev-only-password@127.0.0.1:5433/realtime_lab"
node --test test/postgres-auth-store.test.js
Remove-Item Env:TEST_DATABASE_URL
```

The PostgreSQL test removes the test records it creates. `npm.cmd test` uses
SQLite for its default server suite; PostgreSQL-backed server tests can be run
against a separate disposable database with `TEST_SERVER_DATABASE_URL`.

- `/health` reports runtime health.
- `/healthz` and `/readyz` provide liveness and readiness checks.
- `/metrics` exposes Prometheus-format service metrics.
