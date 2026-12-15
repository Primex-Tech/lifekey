# Recovery design

## Goals

- Automatically create encrypted recovery material after wallet creation.
- Store only encrypted material with the backup provider.
- Keep decryption authorization under the user's control.
- Verify backups periodically.
- Support device replacement.
- Never allow the backend to spend funds.

## Recovery code and backup format

`src/lib/backup.ts`:

1. Generate a recovery code: `LIFE-XXXX-XXXX-XXXX-XXXX-XXXX` (20 random characters from a 32-symbol unambiguous alphabet, 100 bits from `crypto.getRandomValues`).
2. Create random 16-byte salt and 12-byte IV.
3. Derive a 256-bit AES-GCM key with PBKDF2-HMAC-SHA256, 210,000 iterations, from the normalized recovery code (`LIFE` + uppercase alphanumerics).
4. Encrypt `{ address, secret, createdAt }` with AES-256-GCM.
5. Return the encrypted blob:

```json
{
  "version": 1,
  "kdf": "PBKDF2-SHA256",
  "iterations": 210000,
  "salt": "base64",
  "iv": "base64",
  "ciphertext": "base64",
  "createdAt": "2026-01-01T12:00:00.000Z",
  "address": "G…"
}
```

The recovery code is shown once in the backup modal and is never persisted. The encrypted blob is stored in browser state and optionally synced to `PUT /api/wallets/{wallet_id}/backup`.

## User flow: create backup

1. Settings → **Create encrypted backup**.
2. A fresh recovery code is generated and displayed in a modal.
3. User copies the recovery code and downloads `lifekey-backup-<address-prefix>.json`.
4. User confirms “I have saved my recovery code and encrypted backup file”.
5. The encrypted blob is synced to the backend when a backend wallet ID exists and the backend is reachable.

## User flow: verify backup

1. Settings → **Verify your recovery code**.
2. Enter the saved `LIFE-…` code.
3. The browser decrypts the stored ciphertext and compares address + secret locally.
4. On success the verification timestamp is recorded in settings. The code never leaves the browser.

## User flow: restore on a replacement device

1. Open LIFEKEY on the new device → **Access existing wallet** → **Backup file**.
2. Upload `lifekey-backup-….json`.
3. Enter the recovery code.
4. The browser decrypts the payload, checks the derived Stellar address matches, stores the wallet on the device, and opens the dashboard.
5. Register a fresh passkey for the new device (Settings → Security).
6. Revoke the old device from **Devices**.

## User flow: restoring from secret key

The Access page also supports importing a testnet Stellar secret key directly (hidden behind a reveal toggle). This is an advanced / emergency path for the hackathon demo and should be removed or constrained in production.

## Security properties

- The backend stores ciphertext only; it cannot derive the key without the recovery code.
- Wrong recovery codes fail AES-GCM authentication and produce a generic error.
- The recovery code is never sent in an API request.
- The recovery code is not stored anywhere by LIFEKEY, so a compromised device does not reveal it.

## Limitations and future work

- If every authorized device and the recovery code/backup are lost, the wallet cannot be recovered. A separately designed independent recovery credential (for example a printed recovery key, hardware key, or trusted guardian) must be designed and tested before claiming “lost phone always recoverable”.
- Backup verification is user-triggered in the UI. Periodic automatic verification reminders can be scheduled later.
- Backup syncing currently stores a new row each save; a retention policy and backup version pruning should be added.
- The current wallet secret is stored in browser storage on the active device. Production should protect it with a non-exportable device credential or smart-account signer so that restoring a backup is the only way to move devices.
