export type AssetCode = 'XLM' | 'USDC';

export interface Wallet {
  address: string;
  secret: string;
  createdAt: string;
  walletId?: string;
  deviceId?: string;
  deviceName?: string;
  passkeyCredentialId?: string;
  passkeyRegistered?: boolean;
  backupAt?: string;
}

export interface DeviceRecord {
  id: string;
  name: string;
  kind: 'this-device' | 'phone' | 'browser';
  addedAt: string;
  lastSeen: string;
  status: 'active' | 'revoked';
  current?: boolean;
}

export interface Balance {
  asset: string;
  code: AssetCode | string;
  issuer?: string;
  amount: string;
}

export interface AccountInfo {
  funded: boolean;
  balances: Balance[];
  sequence?: string;
  subentryCount?: number;
  thresholds?: { low: number; med: number; high: number };
  lastModified?: string;
}

export type ActivityKind = 'send' | 'receive' | 'create' | 'other';

export interface ActivityItem {
  id: string;
  hash: string;
  kind: ActivityKind;
  direction: 'in' | 'out';
  amount: string;
  asset: string;
  counterparty: string;
  createdAt: string;
  status: 'confirmed' | 'pending' | 'failed';
  memo?: string;
  fee?: string;
  ledger?: number;
  source: 'horizon' | 'local';
}

export interface EncryptedBackup {
  version: number;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
  createdAt: string;
  address: string;
}

export interface BackupState {
  encrypted: EncryptedBackup;
  updatedAt: string;
  verifiedAt?: string;
  remote?: boolean;
}

export interface PasskeyOptionsResponse {
  options: Record<string, unknown>;
  challengeId?: string;
}

export interface QrSession {
  session_id: string;
  code: string;
  status: 'pending' | 'approved' | 'expired' | 'cancelled';
  expires_at: string;
  device_name?: string;
  wallet_id?: string;
  qr_payload?: string;
  session_token?: string;
}
