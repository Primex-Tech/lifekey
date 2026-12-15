# Architecture

## System overview

LIFEKEY is a responsive web/PWA wallet with a non-custodial coordination backend. The backend helps devices find each other, verifies WebAuthn ceremonies, stores encrypted backup blobs and tracks payment metadata — it never receives a raw private signing key.

```mermaid
flowchart TB
  subgraph Client["LIFEKEY interface (apps/web)"]
    UI["React + TypeScript + Tailwind PWA"]
    PK["Passkey / WebAuthn browser API"]
    SIGN["Local wallet engine\n(stellar-sdk)"]
    BACKUP["WebCrypto backup\n(PBKDF2 + AES-GCM)"]
  end

  subgraph Backend["LIFEKEY coordination backend (FastAPI)"]
    AUTH["Passkey verification"]
    SESS["Sessions & QR challenges"]
    DEV["Device registry"]
    BKP["Encrypted backup store"]
    PAY["Payment requests & tx records"]
  end

  subgraph Data["Data"]
    DB[("PostgreSQL / SQLite")]
    REDIS[("Redis (optional)")]
  end

  subgraph Stellar["Stellar Testnet"]
    HOR["Horizon API"]
    NET["Stellar ledger / Soroban"]
    CONTRACT["Smart-account policy contract\n(contracts/smart-account)"]
  end

  UI --> PK
  UI --> SIGN
  UI --> BACKUP
  UI -->|REST| Backend
  PK -->|options / verify| AUTH
  UI -->|QR challenge| SESS
  SESS --> DEV
  AUTH --> DB
  DEV --> DB
  SESS --> DB
  BKP --> DB
  PAY --> DB
  AUTH -. optional cache .-> REDIS
  SIGN -->|Horizon| HOR
  HOR --> NET
  NET -. authorizes .-> CONTRACT
```

## Frontend architecture

- **Routing**: React Router (`/`, `/create`, `/access`, `/home`, `/activity`, `/send`, `/receive`, `/explore`, `/settings`, `/devices`, `/device-access`, `/merchant`, `/tx/:hash`).
- **Global state**: `src/state/WalletContext.tsx` persists wallet metadata, devices, local transactions and backup state to `localStorage` (`lifekey.state.v1`). It loads balances and activity from Horizon and checks backend/network connectivity.
- **Wallet engine** (`src/lib/stellar.ts`): key generation, Friendbot funding, account/balance loading, payment building/signing/submission, Horizon activity mapping, transaction detail lookup, explorer links.
- **Passkeys** (`src/lib/passkey.ts`): WebAuthn registration and assertion via `@simplewebauthn/browser`. Tries backend-coordinated ceremonies when a backend wallet ID exists, otherwise uses a device-local ceremony.
- **Backup** (`src/lib/backup.ts`): recovery code generation and browser-side encryption/decryption.
- **API client** (`src/lib/api.ts`): thin typed fetch wrapper with timeouts.
- **Approval modal** (`src/components/ApprovalModal.tsx`): shared biometric approval gate with an explicit, clearly-labelled demo simulation fallback.
- **Shell** (`src/components/Shell.tsx`): desktop sidebar + mobile bottom navigation, network/testnet status, security summary.

### Screen map

| Route | Purpose |
| --- | --- |
| `/` | Welcome / landing (redirects to `/home` when a wallet exists) |
| `/create` | 3-step wallet onboarding |
| `/access` | Import secret key, passkey unlock, restore from encrypted backup |
| `/home` | Dashboard: portfolio, assets, recent activity, security/network status |
| `/activity` | All incoming/outgoing transactions with filter + search |
| `/send` | Payment form → review → biometric approval → result |
| `/receive` | Address QR, payment request builder, request QR |
| `/explore` | Supported assets and merchant checkout entry |
| `/settings` | Security, backup/verify, recovery procedure, wallet details, remove device |
| `/devices` | Authorized/revoked devices and browser sessions |
| `/device-access` | QR challenge generator (new device) and approval page (authorized phone) |
| `/merchant` | Merchant checkout request → payment → verified receipt |
| `/tx/:hash` | Transaction details with explorer link |

## Backend architecture

FastAPI application (`backend/main.py`) with SQLAlchemy models (`backend/models.py`) and service modules:

| Service | File | Responsibility |
| --- | --- | --- |
| Passkeys | `services/passkeys.py` | Generate WebAuthn options, verify registration/assertion, store credentials and sign counts |
| Sessions & QR | `services/sessions.py` | Hashed session tokens, device creation, QR challenge lifecycle, one-time approval |
| Payments | `services/payments.py` | Serialize payment requests and transaction records |
| Stellar | `services/stellar.py` | Read-only Horizon proxy |

### Data model

| Table | Important fields |
| --- | --- |
| `wallets` | `wallet_id`, `stellar_address` (unique), `created_at` |
| `credentials` | `credential_id`, `wallet_id`, `public_key`, `sign_count`, `transports`, `status` |
| `devices` | `device_id`, `wallet_id`, `device_name`, `status`, `created_at`, `last_seen_at` |
| `sessions` | `session_id`, `wallet_id`, `device_id`, `token_hash`, `scope`, `status`, `code`, `expires_at` |
| `backups` | `backup_id`, `wallet_id`, `encrypted_blob` (JSON), `version`, timestamps |
| `payment_requests` | `request_id`, `wallet_id`, `merchant_name`, `merchant_address`, `amount`, `asset`, `memo`, `status` |
| `transactions` | `id`, `wallet_id`, `transaction_hash`, `amount`, `asset`, `direction`, `counterparty`, `status`, `memo` |

No facial images, fingerprint templates, biometric profiles, or raw private signing keys are stored.

SQLite is the default for local development (`sqlite:///./lifekey.db`). Set `DATABASE_URL=postgresql+psycopg://...` for PostgreSQL (add `psycopg[binary]` to requirements/a deployment image).

## Transaction lifecycle

```mermaid
flowchart TD
  A[User enters recipient, asset, amount] --> B[Client validates address and amount]
  B --> C[Review screen: exact recipient, asset, amount, fee]
  C --> D[Biometric approval gate]
  D --> E[Sign transaction locally with stellar-sdk]
  E --> F[Submit to Stellar Testnet Horizon]
  F --> G{Successful?}
  G -->|Yes| H[Confirmed receipt + tx hash + explorer link]
  G -->|No| I[Readable error + edit/retry guidance]
  H --> J[Refresh balances and activity]
```

## Cross-device QR access lifecycle

```mermaid
sequenceDiagram
  participant B as New browser
  participant S as Backend sessions
  participant P as Authorized phone
  participant D as Device registry
  B->>S: POST /api/sessions/qr (wallet_id, device_name)
  S-->>B: session_id, code, expires_at, qr_payload (no secrets)
  B->>B: Render QR + poll GET /api/sessions/qr/{id}
  P->>S: GET request details
  P->>P: Show website origin + request, biometric approval
  P->>S: POST /api/sessions/qr/{id}/approve (code)
  S->>D: Create authorized device
  S-->>P: status approved
  B->>S: Poll -> status approved + restricted session_token
  Note over B,S: Token is short-lived and scoped to restricted approval requests
```

In local demo mode (no backend), the same flow is persisted in `localStorage` under `lifekey.qr.session.v1` so it can be demonstrated in one browser using two tabs.

## Smart-account contract

`contracts/smart-account` contains a Soroban contract, `LifeKeySmartAccount`, that models the authorization policy:

- owner initialization (`initialize`)
- owner rotation (`rotate_owner`)
- device credential add/revoke (`add_device`, `revoke_device`, `is_authorized_device`)
- daily spending limit (`set_daily_limit`, `daily_limit`, `reset_daily_spend`)
- payment authorization check (`authorize_payment`) requiring device auth and enforcing the limit

The contract is tested with `cargo test`. It is intentionally a policy registry at this stage; wiring the web wallet's signing path to a deployed Soroban smart-account address is the next security milestone (see `docs/security.md`).
