# Deployment

## Option A: Railway (frontend + backend + Postgres in one project)

Railway can host everything needed for testing: a static/Node web service for `apps/web`, a Python web service for `backend`, and a PostgreSQL database. Both services deploy from the same GitHub repo using different **Root Directories**.

Railway config-as-code files are included:

- `backend/railway.toml` — builds `pip install -r requirements.txt`, starts `uvicorn main:app --host 0.0.0.0 --port $PORT`, health check `/health`
- `apps/web/railway.toml` — builds `npm run build`, starts `npm start` (`node server.mjs`, a zero-dependency static server with SPA fallback and PWA asset caching), health check `/`

### 1. Create the project and Postgres

1. In Railway: **New Project → Deploy from GitHub repo** → select `Primex-Tech/lifekey`.
2. Add a **PostgreSQL** service to the project (e.g. name it `Postgres`).
3. Keep the repo-connected service for the backend first (see below); you will add a second service from the same repo for the frontend.

### 2. Backend service (`lifekey-api`)

1. Select the service → **Settings → Root Directory** = `backend`.
2. Set **Config-as-code file path** to `/backend/railway.toml` if Railway does not auto-detect it.
3. **Variables**:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (use the exact Postgres service name; `config.py` converts `postgres://` / `postgresql://` to `postgresql+psycopg://` automatically)
   - `ENVIRONMENT` = `production`
   - `RP_ID` = your frontend Railway hostname, e.g. `lifekey-web-production.up.railway.app` (no `https://`)
   - `EXPECTED_ORIGINS` = `https://lifekey-web-production.up.railway.app` (exact origin, no trailing slash)
   - `RP_NAME` = `LIFEKEY`
   - `SESSION_TTL_SECONDS` = `3600`
   - `QR_SESSION_TTL_SECONDS` = `120`
   - `STELLAR_HORIZON_URL` = `https://horizon-testnet.stellar.org`
4. **Settings → Networking → Generate Domain** to get the backend HTTPS URL, e.g. `https://lifekey-api-production.up.railway.app`.
5. Verify `https://<backend-domain>/health` returns `{"status":"ok",...}`. Tables are created automatically on startup.

### 3. Frontend service (`lifekey-web`)

1. In the same project: **New → GitHub Repo** → select the same `Primex-Tech/lifekey` repo.
2. **Settings → Root Directory** = `apps/web`.
3. Set **Config-as-code file path** to `/apps/web/railway.toml` if needed.
4. **Variables**:
   - `VITE_API_URL` = `https://<backend-domain>` from step 2 (no trailing slash). This is embedded at **build time**, so set it before/trigger a redeploy after changing it.
5. **Networking → Generate Domain** to get the frontend HTTPS URL, e.g. `https://lifekey-web-production.up.railway.app`.
6. Update the backend variables `RP_ID` (hostname only) and `EXPECTED_ORIGINS` (`https://` + hostname) with the actual frontend domain, then redeploy the backend.
7. Open the frontend URL and test: Create wallet → passkey → Friendbot → Send/Receive → Backup → Devices QR → Merchant checkout.

### Railway notes

- `VITE_API_URL` is read at build time; changing the backend URL requires redeploying the frontend.
- WebAuthn is bound to `RP_ID` and `EXPECTED_ORIGINS`. If Railway gives you a different domain later, update both and re-register passkeys.
- Free/trial plans may sleep or have usage limits. WebAuthn ceremony challenges are in memory for 5 minutes, so avoid restarting/redeploying the backend during a passkey ceremony; move challenges to Redis for production scale.
- If you prefer a single public domain, put the frontend and backend behind a reverse proxy or serve the API under the same domain; the two-service setup above is the simplest way to test on Railway.

## Option B: Vercel frontend + Render backend

### Frontend (Vercel)

1. Import the GitHub repository into Vercel.
2. Set **Root Directory** to `apps/web`.
3. Framework preset: Vite. Build command: `npm run build`. Output directory: `dist`.
4. Environment variables:
   - `VITE_API_URL` = `https://<your-backend-host>` (no trailing slash). If omitted, the app calls same-origin `/api` and `/health`.
5. Deploy. `apps/web/vercel.json` rewrites SPA routes to `index.html`.
6. Update the backend `EXPECTED_ORIGINS` with the Vercel production URL, for example:
   `EXPECTED_ORIGINS=https://lifekey.vercel.app,http://localhost:5173`

The build generates a PWA manifest and service worker (`vite-plugin-pwa`), so the app is installable from supported browsers.

### Backend (Render)

The repository includes a Render Blueprint at the repo root (`render.yaml`) that provisions:

- a Render Web Service `lifekey-api` (root directory `backend`, Python runtime, health check `/health`)
- a Render PostgreSQL database `lifekey-db` wired into `DATABASE_URL`

### Deploy with the Render Blueprint

1. Push the repository to GitHub.
2. In Render: **New → Blueprint**, select the repo, and apply the blueprint.
3. Fill the two `sync: false` environment variables when prompted:
   - `RP_ID` = your Vercel domain, for example `lifekey.vercel.app` (no scheme/path)
   - `EXPECTED_ORIGINS` = `https://lifekey.vercel.app` (add preview URLs or `http://localhost:5173` comma-separated if needed)
4. After deploy, verify `https://<render-service>.onrender.com/health` returns `{"status":"ok",...}`.
5. Set the Vercel frontend's `VITE_API_URL` to `https://<render-service>.onrender.com` and redeploy.

The backend normalizes Render's `postgres://` connection string to `postgresql+psycopg://` automatically (`config.py`), and `psycopg[binary]` is included in `requirements.txt`.

> Render's free plan spins the service down after inactivity (first request is slower). WebAuthn challenges are in-memory for 5 minutes, so avoid restarting mid-passkey ceremony; move challenges to Redis for multi-instance production use.
>
> If Render no longer offers a free Postgres plan in your account, change the `plan:` value for `lifekey-db` in `render.yaml` (or attach an existing Postgres and set `DATABASE_URL` manually).

### Manual Render setup (without blueprint)

- Root Directory: `backend`
- Build Command: `pip install -r requirements.txt`
- Start Command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
- Health Check Path: `/health`
- Add a PostgreSQL instance and reference its internal connection string as `DATABASE_URL`.

Any Python 3.12 host works too (Railway, Fly.io, Docker). The repository includes `backend/Procfile` and `backend/runtime.txt`.

Recommended environment variables:

```env
ENVIRONMENT=production
DATABASE_URL=postgresql+psycopg://user:password@host:5432/lifekey
RP_ID=your-frontend-domain.vercel.app
RP_NAME=LIFEKEY
EXPECTED_ORIGINS=https://your-frontend-domain.vercel.app
SESSION_TTL_SECONDS=3600
QR_SESSION_TTL_SECONDS=120
STELLAR_HORIZON_URL=https://horizon-testnet.stellar.org
```

### PostgreSQL

The default database is SQLite for local dev. `psycopg[binary]` is already in `requirements.txt` and `config.py` accepts `postgres://`, `postgresql://`, or `postgresql+psycopg://` URLs. Tables are created automatically at startup from SQLAlchemy models (`init_db`). For production, switch to Alembic migrations.

### WebAuthn / passkey requirements

- `RP_ID` must be the registrable domain of the frontend (for example `lifekey.vercel.app`, no scheme/path; `localhost` for local dev).
- `EXPECTED_ORIGINS` must include the exact browser origin(s) (scheme + host + port), comma-separated.
- If you use Vercel preview deployments, their origins differ from production. Either use the production alias for passkey demos or add the preview origins to `EXPECTED_ORIGINS`.
- HTTPS is required for WebAuthn outside localhost.

### CORS

`config.py` sets CORS from `EXPECTED_ORIGINS` and also allows `https://*.vercel.app` origins via regex for demo convenience. Tighten this in production.

### In-memory challenge caveat

WebAuthn ceremony challenges are stored in process memory for 5 minutes. On a multi-instance deployment, either enable sticky sessions or move challenges to Redis. Everything else (wallets, credentials, devices, sessions, backups, payment requests, transactions) is persisted in the database.

## Option C: Vercel frontend + Supabase (Edge Function + Postgres)

The FastAPI backend has been ported to a single Supabase Edge Function (`supabase/functions/api`) that uses Supabase Postgres via the service-role key. The frontend works unchanged: it still calls `/api/...` and `/health`.

### 1. Create the database schema

1. In the Supabase dashboard open **SQL Editor** and run `supabase/migrations/20261224000000_init.sql` (or `supabase db push` after linking the project).
2. Confirm tables `wallets`, `credentials`, `devices`, `sessions`, `backups`, `payment_requests`, `transactions`, `webauthn_challenges` exist. RLS is enabled with no policies so only the Edge Function (service role) can read/write.

### 2. Configure Edge Function secrets

In **Project Settings → Edge Functions → Secrets** (or via CLI), set:

```env
ENVIRONMENT=production
RP_ID=<your-vercel-domain-without-https>          # e.g. lifekey.vercel.app
RP_NAME=LIFEKEY
EXPECTED_ORIGINS=https://<your-vercel-domain>     # comma-separated, no trailing slash
SESSION_TTL_SECONDS=3600
QR_SESSION_TTL_SECONDS=120
STELLAR_HORIZON_URL=https://horizon-testnet.stellar.org
```

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically by the Edge Runtime. Do **not** expose the service role key to the frontend.

CLI equivalent:

```bash
supabase secrets set --project-ref <project-ref> \
  ENVIRONMENT=production RP_ID=<domain> RP_NAME=LIFEKEY \
  EXPECTED_ORIGINS=https://<domain> \
  SESSION_TTL_SECONDS=3600 QR_SESSION_TTL_SECONDS=120 \
  STELLAR_HORIZON_URL=https://horizon-testnet.stellar.org
```

### 3. Deploy the Edge Function

```bash
supabase login
supabase functions deploy api --project-ref <project-ref> --no-verify-jwt
```

`verify_jwt = false` is also set in `supabase/config.toml`; JWT verification must be disabled because the app uses its own short-lived bearer session tokens (and passkey ceremonies are unauthenticated). The function enforces its own session checks on `/api/sessions/me`.

Verify:

```bash
curl https://<project-ref>.supabase.co/functions/v1/api/health
# {"status":"ok","service":"LIFEKEY API","environment":"production"}
```

### 4. Point the Vercel frontend at Supabase

In Vercel → Project → Settings → Environment Variables add (Production + Preview):

```env
VITE_API_URL=https://<project-ref>.supabase.co/functions/v1/api
```

Redeploy the frontend (`VITE_API_URL` is embedded at build time).

### Notes

- WebAuthn `RP_ID` must be the registrable domain of the Vercel deployment and `EXPECTED_ORIGINS` must include its exact origin. Vercel preview origins (`*.vercel.app`) are allowed for CORS, but passkeys registered on preview URLs are bound to that preview hostname; use the production alias for demos.
- WebAuthn challenges are now persisted in `webauthn_challenges` (5-minute TTL), so they survive cold starts and work across multiple function instances (unlike the old in-memory FastAPI store).
- Supabase Edge Functions require a credit card on file for the free tier; small demo usage fits well within the free quota.
- Keep `backend/` in the repo for local development/tests; it is no longer used in production.

## Docker (optional)

Example `backend/Dockerfile`:

```dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

## Smart contract

Build the Soroban contract WASM (requires the wasm target and Stellar CLI for deployment):

```bash
rustup target add wasm32v1-none
cd contracts/smart-account
# Build a deployable cdylib WASM artifact from the rlib crate
cargo rustc --lib --target wasm32v1-none --release -- --crate-type cdylib
# artifact: target/wasm32v1-none/release/lifekey_smart_account.wasm
# then deploy with `stellar contract deploy` and initialize with the owner address
```

Native tests run with `cargo test` (the crate is an `rlib` so Windows GNU toolchains can link tests reliably).

Deployment and wiring the contract into the web wallet signing path is planned next (see `docs/security.md`).

## Post-deployment checklist

- [ ] Backend `/health` reachable over HTTPS.
- [ ] Frontend `VITE_API_URL` points to backend.
- [ ] `RP_ID` + `EXPECTED_ORIGINS` match the deployed frontend exactly.
- [ ] Create wallet → passkey registration → Friendbot funding works.
- [ ] Send a small testnet payment and confirm the explorer link.
- [ ] Create/verify backup and restore in a clean profile.
- [ ] QR cross-device flow works across two browsers (or via the simulated phone approval).
