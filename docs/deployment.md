# Deployment

## Frontend (Vercel)

1. Import the GitHub repository into Vercel.
2. Set **Root Directory** to `apps/web`.
3. Framework preset: Vite. Build command: `npm run build`. Output directory: `dist`.
4. Environment variables:
   - `VITE_API_URL` = `https://<your-backend-host>` (no trailing slash). If omitted, the app calls same-origin `/api` and `/health`.
5. Deploy. `apps/web/vercel.json` rewrites SPA routes to `index.html`.
6. Update the backend `EXPECTED_ORIGINS` with the Vercel production URL, for example:
   `EXPECTED_ORIGINS=https://lifekey.vercel.app,http://localhost:5173`

The build generates a PWA manifest and service worker (`vite-plugin-pwa`), so the app is installable from supported browsers.

## Backend (Render)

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
