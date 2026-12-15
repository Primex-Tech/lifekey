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

## Backend

Any Python 3.12 host works (Render, Railway, Fly.io, Docker). The repository includes `backend/Procfile` and `backend/runtime.txt`.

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

The default database is SQLite for local dev. For PostgreSQL:

1. Add `psycopg[binary]` to your deployment requirements (or install it in the host build).
2. Set `DATABASE_URL=postgresql+psycopg://...`.
3. Tables are created automatically at startup from SQLAlchemy models (`init_db`). For production, switch to Alembic migrations.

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
RUN pip install --no-cache-dir -r requirements.txt psycopg[binary]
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
