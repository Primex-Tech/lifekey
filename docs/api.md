# API reference

Base URL (local): `http://localhost:8000`  
Interactive docs: `http://localhost:8000/docs`

All request/response bodies are JSON. Timestamps are UTC ISO-8601 strings ending in `Z`.

## Health

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | `{ "status": "ok", "service": "LIFEKEY API", "environment": "development" }` |

## Wallets

### POST `/api/wallets`

Register (or fetch) the coordination record for a Stellar address. Idempotent by `stellar_address`.

```json
{ "stellar_address": "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" }
```

```json
{
  "wallet_id": "wal_4f2f1c0d8a2b4c9e8f7a6b5c",
  "stellar_address": "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  "created_at": "2026-01-01T12:00:00Z"
}
```

### GET `/api/wallets/{wallet_id}`

Returns the wallet record or `404`.

## Passkeys / WebAuthn

### POST `/api/passkeys/register/options`

```json
{ "wallet_id": "wal_…", "device_name": "Chrome on Windows" }
```

Returns `{ "options": { ...PublicKeyCredentialCreationOptions } }`. The challenge is stored server-side for 5 minutes per wallet.

### POST `/api/passkeys/register/verify`

```json
{
  "wallet_id": "wal_…",
  "device_name": "Chrome on Windows",
  "credential": { "...RegistrationResponseJSON from SimpleWebAuthn..." }
}
```

Returns:

```json
{ "credential_id": "…", "device_id": "dev_…", "session_token": "…" }
```

### POST `/api/passkeys/login/options`

```json
{ "wallet_id": "wal_…" }
```

Returns `{ "options": { ...PublicKeyCredentialRequestOptions } }` using the wallet's active credentials. Returns `400` when no passkey is registered.

### POST `/api/passkeys/login/verify`

```json
{ "wallet_id": "wal_…", "credential": { "...AuthenticationResponseJSON..." } }
```

Returns `{ "device_id": "dev_…", "session_token": "…" }` and updates the stored signature counter.

## Sessions

### GET `/api/sessions/me`

Header: `Authorization: Bearer <session_token>`

Returns the session scope, wallet, device and expiry, or `401` if invalid/expired/revoked.

## Devices

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/wallets/{wallet_id}/devices` | List devices (newest first) |
| DELETE | `/api/devices/{device_id}` | Revoke device and invalidate its sessions |

Device object:

```json
{
  "device_id": "dev_…",
  "wallet_id": "wal_…",
  "device_name": "Chrome on Windows",
  "status": "active",
  "created_at": "2026-01-01T12:00:00Z",
  "last_seen_at": "2026-01-01T12:00:00Z"
}
```

## QR cross-device sessions

### POST `/api/sessions/qr`

```json
{ "wallet_id": "wal_…", "device_name": "Firefox on Linux" }
```

Response (`QrSessionOut`):

```json
{
  "session_id": "qr_…",
  "wallet_id": "wal_…",
  "code": "ABC123",
  "status": "pending",
  "expires_at": "2026-01-01T12:02:00Z",
  "device_name": "Firefox on Linux",
  "qr_payload": "http://localhost:5173/device-access?mode=approve&session=qr_…&code=ABC123",
  "scope": "restricted",
  "session_token": null
}
```

### GET `/api/sessions/qr/{session_id}`

Poll the challenge. Expires pending sessions automatically. Once approved, the response includes `session_token` (restricted scope).

### POST `/api/sessions/qr/{session_id}/approve`

```json
{ "code": "ABC123", "approver_device": "Chrome on Windows", "device_name": "Firefox on Linux" }
```

Validates code + expiry, creates a device, marks the session approved and returns the session with `session_token`.

## Encrypted backups

### PUT `/api/wallets/{wallet_id}/backup`

```json
{
  "encrypted_blob": {
    "version": 1,
    "kdf": "PBKDF2-SHA256",
    "iterations": 210000,
    "salt": "…base64…",
    "iv": "…base64…",
    "ciphertext": "…base64…",
    "createdAt": "2026-01-01T12:00:00.000Z",
    "address": "G…"
  },
  "version": 1
}
```

### GET `/api/wallets/{wallet_id}/backup`

Returns the latest backup record or `404`. The server only ever sees ciphertext.

## Payment requests

### POST `/api/payment-requests`

```json
{
  "wallet_id": "wal_…",
  "merchant_name": "Orbit Café",
  "merchant_address": "G…",
  "amount": 12.5,
  "asset": "XLM",
  "memo": "Order #1042"
}
```

Response:

```json
{
  "request_id": "req_…",
  "wallet_id": "wal_…",
  "merchant_name": "Orbit Café",
  "merchant_address": "G…",
  "amount": 12.5,
  "asset": "XLM",
  "memo": "Order #1042",
  "status": "open",
  "created_at": "2026-01-01T12:00:00Z"
}
```

### GET `/api/payment-requests/{request_id}`

Fetch a request or `404`.

## Transactions

### POST `/api/transactions`

Idempotent per `(wallet_id, transaction_hash)`.

```json
{
  "wallet_id": "wal_…",
  "transaction_hash": "64-hex-characters",
  "amount": 12.5,
  "asset": "XLM",
  "direction": "out",
  "counterparty": "G…",
  "status": "confirmed",
  "memo": "Order #1042"
}
```

### GET `/api/wallets/{wallet_id}/transactions`

Returns up to 100 latest transaction records for the wallet.

## Stellar read-only proxy

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/stellar/account/{address}` | Proxies Horizon account details (validates address format, maps 404/502/503) |
| GET | `/api/stellar/transaction/{hash}` | Proxies Horizon transaction details (validates 64-hex hash) |

## Error format

FastAPI returns `{ "detail": "message" }` with standard status codes: `400` validation/ceremony errors, `401` invalid session, `404` missing resource, `422` schema validation, `502`/`503` upstream Horizon errors.
