# LIFEKEY — Your money. Your control. Everywhere.

LIFEKEY is a self-custody digital wallet built for **Stellar Hacks: Full Orbit**. It removes seed phrases and wallet passwords from the user experience: create a wallet in seconds, approve payments with device biometrics, receive money with a QR code, pay merchants, and approve access from another device with a short-lived QR challenge.

> **Hackathon build on Stellar Testnet.** Testnet XLM/USDC have no real-world value. Do not send real funds to demo addresses.

## What is in this repository

| Area | Path | Status |
| --- | --- | --- |
| Responsive web app / PWA | `apps/web` | Working |
| FastAPI coordination backend | `backend` | Working |
| Soroban smart-account policy contract | `contracts/smart-account` | Contract + 5 passing tests (not yet wired into web signing) |
| Design and security documentation | `docs` | Complete for this release |

### Implemented product modules

- **Wallet onboarding** — generate a Stellar key pair in the browser, fund it from Testnet Friendbot, register a passkey, show the public address. No email, phone, or identity form.
- **Dashboard** — portfolio estimate, XLM/USDC balances, wallet address, quick actions, recent activity, network/backend status, security status.
- **Send** — recipient validation, asset selection, amount validation, fee preview, review screen, biometric approval modal, signing, submission, confirmed receipt with explorer link.
- **Receive** — QR code for address, copy/share, payment requests with amount/asset/memo, downloadable QR, payment URI, payment page link.
- **Activity & transaction details** — on-chain history from Horizon, direction/asset/amount/status, memo, fee, ledger, transaction hash, Stellar Explorer link.
- **Security & recovery** — passkey registration/test, AES-GCM encrypted backup with a one-time recovery code, backup verification, encrypted backup download, restore flow, recovery procedure.
- **Devices & cross-device access** — authorized devices, revoke device, active session view, one-time QR challenge with expiry, phone-side approval flow, simulated phone approval for single-device demos.
- **Merchant checkout** — merchant request builder, QR/payment URI, exact-detail preview, biometric approval, verified on-chain receipt.
- **Explore** — small supported-asset list (XLM + testnet USDC), merchant checkout entry point, roadmap.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, PWA (vite-plugin-pwa) |
| Auth / biometrics | WebAuthn / passkeys via `@simplewebauthn/browser` + `webauthn` (Python) |
| Blockchain | Stellar Testnet via `@stellar/stellar-sdk` (Horizon) |
| Smart contracts | Rust + Soroban SDK 30 |
| Backend | Supabase Edge Functions (Deno + Hono) in production; Python 3.12, FastAPI, SQLAlchemy, Pydantic kept for local dev |
| Database | Supabase PostgreSQL (production); SQLite locally |
| Tests | Vitest, Pytest, Cargo test |

## Repository layout

```text
lifekey/
├─ apps/
│  └─ web/                    # React + TypeScript + Tailwind PWA
├─ supabase/                  # Edge Function API + Postgres migration (production backend)
│  ├─ functions/api/          # Hono router porting all FastAPI routes
│  └─ migrations/             # SQL schema
├─ backend/                   # FastAPI coordination backend (local dev)
│  ├─ main.py                 # API routes
│  ├─ models.py               # SQLAlchemy tables
│  ├─ schemas.py              # Pydantic contracts
│  ├─ database.py             # engine / session / init_db
│  ├─ config.py               # env-driven settings
│  ├─ services/               # passkeys, sessions, payments, stellar
│  └─ tests/                  # API tests
├─ contracts/
│  └─ smart-account/          # Soroban authorization policy contract
├─ docs/
│  ├─ architecture.md
│  ├─ security.md
│  ├─ api.md
│  ├─ recovery.md
│  └─ deployment.md
├─ .env.example
├─ CONTRIBUTING.md
├─ LICENSE
└─ README.md
```

## Quick start

### Prerequisites

- Node.js 20+ and npm
- Python 3.12+
- Rust (only needed for the Soroban contract tests)

### 1. Backend

```bash
cd backend
python -m venv .venv
# Windows
.venv\Scripts\activate
# macOS / Linux
# source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env      # macOS/Linux: cp .env.example .env
uvicorn main:app --reload --port 8000
```

API docs are at `http://localhost:8000/docs` and health is at `http://localhost:8000/health`.

### 2. Web app

In a second terminal:

```bash
cd apps/web
npm install
npm run dev
```

Open `http://localhost:5173`. The Vite dev server proxies `/api` and `/health` to `http://localhost:8000`.

> Use `http://localhost:5173` (not `127.0.0.1`) so WebAuthn's default `rp_id = localhost` matches.

The web app also works without the backend: it falls back to device-local state, local passkey ceremonies, and a clearly-labelled demo approval fallback. The backend enables cross-device QR sessions, passkey verification, encrypted backup coordination and payment/tracking records.

### 3. Tests

```bash
# Frontend unit tests
cd apps/web && npm test

# Type check + production build
cd apps/web && npm run typecheck && npm run build

# Backend tests
cd backend && .venv\Scripts\python -m pytest -q

# Smart contract tests
cd contracts/smart-account && cargo test
```

## Demo script (5 minutes)

1. Open `http://localhost:5173` → **Create a new wallet** → generate credentials (Friendbot funds testnet XLM) → register a passkey (or skip to demo mode) → open wallet.
2. **Home**: view XLM balance, copy address, refresh from Horizon.
3. **Receive**: show address QR, create a payment request for `12.50 XLM` with a memo, open the payment page.
4. **Send**: send a small testnet amount to your own address or another funded testnet account. Review the exact recipient/asset/amount, approve, and open the transaction on Stellar Explorer.
5. **Settings**: create an encrypted backup, save the `LIFE-…` recovery code and JSON file, verify the recovery code. Restore from the backup in **Access existing wallet → Backup file** on a clean browser profile.
6. **Devices → Cross-device access**: generate a QR challenge; open the approval page in another tab, enter the session ID/code, approve with biometrics (or demo fallback). The new browser gets a restricted session; revoke the device afterwards.
7. **Explore → Merchant checkout**: create a merchant request, pay with biometrics, view the verified receipt.

## Honest status and limitations

LIFEKEY is a **hackathon prototype**. The blueprint describes a programmable self-custody smart account; this release implements the full user-facing flow on a standard Stellar Testnet account while the Soroban authorization contract is scaffolded separately.

- The wallet secret is currently generated and stored in browser storage for the Testnet demo. This is **not production custody**. Production must move signing behind a non-exportable credential (passkey PRF / secure enclave / smart-account signer) or a Soroban smart account.
- Biometric approval currently gates transaction submission client-side and is verified by the backend for passkey registration/login. The on-chain smart-account policy is not yet enforcing authorization on the payment path.
- Backups are encrypted in the browser with PBKDF2-SHA256 (210,000 iterations) + AES-256-GCM. The recovery code is shown once and never stored by LIFEKEY.
- Backend wallet-scoped demo endpoints do not yet enforce session authorization on every route; production hardening is listed in `docs/security.md`.
- Full recovery across all lost devices cannot be guaranteed without an independent recovery credential or trusted recovery mechanism.

See `docs/security.md` for the full threat model and production hardening checklist.

## Roadmap

- **Phase 1 — Wallet foundation**: repository, web app, Stellar Testnet, wallet address/balance. ✅
- **Phase 2 — Payments**: send/receive XLM & testnet USDC, QR, verification, history. ✅
- **Phase 3 — Security**: passkey auth, biometric approval, QR browser access, device management. ✅ (MVP; smart-account enforcement next)
- **Phase 4 — Recovery & merchants**: encrypted backup prototype, recovery testing, merchant requests, receipts. ✅ (MVP)
- **Phase 5 — Hackathon submission**: security testing, deployment, docs, demo video, public repo & transaction evidence. 🟡 Deployment + video pending
- **After the hackathon**: Flutter authenticator app, Soroban smart-account deployment, LifeCore integration, savings vaults, automation.

## License

MIT — see [LICENSE](LICENSE).
