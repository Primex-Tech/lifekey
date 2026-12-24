import { settings } from "./config.ts";
import { db, TABLES } from "./db.ts";
import { ApiError, hashToken, randomToken, uuidHex, utcNowPlusSeconds } from "./lib.ts";

export type WalletRow = {
  wallet_id: string;
  stellar_address: string;
  created_at: string;
};

export type DeviceRow = {
  device_id: string;
  wallet_id: string;
  device_name: string;
  status: string;
  created_at: string;
  last_seen_at: string;
};

export type SessionRow = {
  session_id: string;
  wallet_id: string;
  device_id: string | null;
  token_hash: string | null;
  token_plain: string | null;
  scope: string;
  status: string;
  code: string | null;
  device_name: string | null;
  approver_device: string | null;
  expires_at: string;
  created_at: string;
};

export async function requireWallet(walletId: string): Promise<WalletRow> {
  const { data, error } = await db.from(TABLES.wallets).select("*").eq("wallet_id", walletId).maybeSingle();
  if (error) throw new ApiError(500, error.message);
  if (!data) throw new ApiError(404, "Wallet not found.");
  return data as WalletRow;
}

export async function createDevice(walletId: string, deviceName: string): Promise<DeviceRow> {
  const now = new Date().toISOString();
  const row = {
    device_id: `dev_${uuidHex().slice(0, 24)}`,
    wallet_id: walletId,
    device_name: deviceName || "Authorized device",
    status: "active",
    created_at: now,
    last_seen_at: now,
  };
  const { data, error } = await db.from(TABLES.devices).insert(row).select().single();
  if (error) throw new ApiError(500, error.message);
  return data as DeviceRow;
}

export async function createSession(
  walletId: string,
  deviceId: string | null,
  scope = "full",
  ttlSeconds?: number,
): Promise<{ session: SessionRow; token: string }> {
  const token = randomToken();
  const row = {
    session_id: `sess_${uuidHex().slice(0, 24)}`,
    wallet_id: walletId,
    device_id: deviceId,
    token_hash: await hashToken(token),
    token_plain: null,
    scope,
    status: "active",
    expires_at: utcNowPlusSeconds(ttlSeconds ?? settings.sessionTtlSeconds),
  };
  const { data, error } = await db.from(TABLES.sessions).insert(row).select().single();
  if (error) throw new ApiError(500, error.message);
  return { session: data as SessionRow, token };
}

export async function getSessionByToken(token: string): Promise<SessionRow | null> {
  if (!token) return null;
  const { data, error } = await db
    .from(TABLES.sessions)
    .select("*")
    .eq("token_hash", await hashToken(token))
    .maybeSingle();
  if (error) throw new ApiError(500, error.message);
  return (data as SessionRow | null) ?? null;
}

export function isSessionValid(session: SessionRow): boolean {
  return (
    (session.status === "active" || session.status === "approved") &&
    new Date(session.expires_at).getTime() > Date.now()
  );
}

export async function createQrSession(walletId: string, deviceName: string): Promise<SessionRow> {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const random = new Uint8Array(6);
  crypto.getRandomValues(random);
  const code = Array.from(random, (byte) => alphabet[byte % alphabet.length]).join("");

  const row = {
    session_id: `qr_${uuidHex().slice(0, 24)}`,
    wallet_id: walletId,
    device_id: null,
    token_hash: null,
    token_plain: null,
    scope: "restricted",
    status: "pending",
    code,
    device_name: deviceName || "New browser",
    expires_at: utcNowPlusSeconds(settings.qrSessionTtlSeconds),
  };
  const { data, error } = await db.from(TABLES.sessions).insert(row).select().single();
  if (error) throw new ApiError(500, error.message);
  return data as SessionRow;
}

export async function refreshQrStatus(session: SessionRow): Promise<SessionRow> {
  if (session.status === "pending" && new Date(session.expires_at).getTime() <= Date.now()) {
    const { data, error } = await db
      .from(TABLES.sessions)
      .update({ status: "expired" })
      .eq("session_id", session.session_id)
      .select()
      .single();
    if (error) throw new ApiError(500, error.message);
    return data as SessionRow;
  }
  return session;
}

export function qrPayload(session: SessionRow): string {
  const base = settings.expectedOrigins[0] ?? "http://localhost:5173";
  return `${base.replace(/\/+$/, "")}/device-access?mode=approve&session=${session.session_id}&code=${session.code ?? ""}`;
}

export async function approveQrSession(
  session: SessionRow,
  options: { approver_device?: string | null; device_name?: string | null; code?: string | null },
): Promise<SessionRow> {
  const current = await refreshQrStatus(session);
  if (current.status !== "pending") {
    throw new ApiError(400, `Session is not pending (status: ${current.status}).`);
  }
  if (options.code && current.code && options.code.trim().toUpperCase() !== current.code.toUpperCase()) {
    throw new ApiError(400, "One-time code does not match this request.");
  }

  const device = await createDevice(
    current.wallet_id,
    options.device_name || current.device_name || "New browser",
  );
  const token = randomToken();
  const { data, error } = await db
    .from(TABLES.sessions)
    .update({
      device_id: device.device_id,
      token_hash: await hashToken(token),
      token_plain: token,
      status: "approved",
      approver_device: options.approver_device ?? null,
    })
    .eq("session_id", current.session_id)
    .select()
    .single();
  if (error) throw new ApiError(500, error.message);
  return data as SessionRow;
}
