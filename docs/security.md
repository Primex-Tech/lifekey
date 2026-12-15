# Security model

## Core principle

> Biometrics unlock the device's protected credential. A face or fingerprint is not itself the private key.

LIFEKEY never stores or receives facial images, fingerprint templates, or biometric profiles. The backend never receives a raw private signing key.

## Wallet creation

1. Browser generates a Stellar key pair locally.
2. Testnet Friendbot funds the new account (test XLM only).
3. The backend optionally records the public address (`wallets` table) for coordination.
4. If the user registers a passkey:
   - backend generates WebAuthn registration options bound to `rp_id` with a random challenge;
   - the device creates a passkey credential protected by platform biometrics;
   - backend verifies the attestation response and stores only the credential public key, credential ID, transports and signature counter;
   - a device row and a full-scope session token are created.
5. If no biometric authenticator is available, onboarding offers a clearly-labelled demo fallback rather than blocking the demo.

## Transaction authorization

1. User enters recipient, asset and amount.
2. The review screen displays the exact recipient, asset, amount and fee.
3. The approval modal calls WebAuthn assertion (`navigator.credentials.get` via SimpleWebAuthn). The passkey prompt is unlocked by device biometrics.
4. On success, the transaction is built and signed locally with `@stellar/stellar-sdk` and submitted to Stellar Testnet Horizon.
5. The client checks the Horizon response and shows a confirmed receipt or a readable failure. Balances and history refresh from Horizon.

## Cross-device QR access

- The new browser requests a QR session; QR payload contains only `session_id`, one-time `code` and the approval page URL. It never contains a private key.
- Challenge TTL is 120 seconds (backend `qr_session_ttl_seconds`); challenges are one-time and status transitions are `pending → approved | expired`.
- Approval requires the authorized phone side to confirm the website origin, requesting device and one-time code, then complete biometric approval.
- On approval, the backend creates a device registration and returns a short-lived `restricted`-scoped session token. The token is only returned for approved sessions.
- In production, session tokens should be stored hashed only. The current prototype also keeps a plaintext copy on QR session rows so the polling browser can retrieve the token once after approval; this should be replaced with a one-time exchange endpoint or encrypted-at-rest token storage before production.

## Encrypted backup

- Recovery code: `LIFE-` + 5 groups of 4 characters from a 32-character alphabet (20 random characters, 100 bits of randomness from `crypto.getRandomValues`).
- Key derivation: PBKDF2-SHA256, 16-byte random salt, 210,000 iterations.
- Encryption: AES-256-GCM, 12-byte random IV, authenticated encryption.
- Plaintext payload: `{ address, secret, createdAt }`, encrypted entirely in the browser.
- The recovery code is displayed once at creation and is never stored by LIFEKEY. Only the encrypted blob is saved locally and optionally synced to the backend (`PUT /api/wallets/{wallet_id}/backup`).
- Verification decrypts locally with the entered recovery code and compares address/secret; the code is never transmitted.
- The backend stores only ciphertext and cannot independently spend funds.

## Backend session and device model

- Session tokens are random 256-bit URL-safe strings; the database stores `SHA-256(token)` for lookup (`sessions.token_hash`).
- `GET /api/sessions/me` validates bearer tokens and rejects invalid, expired or revoked sessions.
- Revoking a device marks it `revoked` and invalidates its active/approved sessions.
- QR session approval is implemented with server-side code matching and expiry checks.
- CORS is restricted to configured origins (plus Vercel preview domains via regex in this demo).

## Known limitations of the hackathon build

These are deliberately called out so the project does not overclaim:

1. **Secret storage**: the Stellar secret key is currently stored in browser `localStorage` for the Testnet demo. This is not production-safe. Production options:
   - derive an encryption key from a passkey (PRF extension / largeBlob) or hardware-backed non-exportable key;
   - or move signing into a Soroban smart account where passkey/device credentials are verified on-chain.
2. **On-chain authorization enforcement**: the Soroban smart-account contract exists and is tested, but the current web payment path signs with a standard Stellar account key rather than executing through a deployed smart account. Wiring `authorize_payment` / smart-account auth into the settlement path is required before claiming smart-account-enforced self-custody.
3. **Demo fallback**: the approval modal offers a clearly-labelled simulated biometric approval when WebAuthn is unavailable. It is for demo continuity only.
4. **Demo-scoped backend routes**: wallet-scoped routes for devices, backups, payment requests and transaction records currently rely on wallet IDs rather than requiring a bearer session on every call. Production must enforce session authorization and wallet ownership checks on every route.
5. **QR session token retrieval**: as noted above, replace stored plaintext retrieval with a one-time exchange or encrypted storage.
6. **Recovery**: if every authorized device and the recovery code are lost, recovery is impossible without another trusted mechanism. A separately designed independent recovery credential still needs testing.

## Production hardening checklist

- [ ] Enforce session auth + scope checks on every wallet-scoped endpoint.
- [ ] Add rate limiting to passkey, QR, payment-request and backup endpoints.
- [ ] Move challenges from in-memory store to Redis with TTL for multi-instance deployments.
- [ ] Replace plaintext QR token storage with hashed token + one-time exchange.
- [ ] Add CSRF/origin protections and strict security headers.
- [ ] Store wallet secret behind non-exportable passkey-bound encryption or smart-account signer.
- [ ] Deploy and wire the Soroban smart-account contract on Testnet.
- [ ] Add audit logging and notification hooks for new device approvals and revocations.
- [ ] Perform an independent security review before mainnet use.
