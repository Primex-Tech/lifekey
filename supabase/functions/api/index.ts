import { Hono, type Context } from "npm:hono@4.6.14";
import { settings, isAllowedOrigin } from "./config.ts";
import { db, TABLES } from "./db.ts";
import { ApiError, iso, uuidHex } from "./lib.ts";
import {
  approveQrSession,
  createQrSession,
  getSessionByToken,
  isSessionValid,
  qrPayload,
  refreshQrStatus,
  requireWallet,
  type SessionRow,
} from "./sessions.ts";
import {
  beginAuthentication,
  beginRegistration,
  finishAuthentication,
  finishRegistration,
} from "./passkeys.ts";

const app = new Hono();

app.use("*", async (c, next) => {
  const origin = c.req.header("origin");
  if (origin && isAllowedOrigin(origin)) {
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Vary", "Origin");
    c.header("Access-Control-Allow-Credentials", "true");
    c.header("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
    c.header("Access-Control-Allow-Headers", "Content-Type, Authorization, apikey, x-client-info");
  }
  if (c.req.method === "OPTIONS") return c.body(null, 204);
  await next();
});

app.onError((err, c) => {
  if (err instanceof ApiError) return c.json({ detail: err.message }, err.status as any);
  console.error(err);
  return c.json({ detail: "Internal server error." }, 500);
});

const ADDRESS_RE = /^G[A-Z2-7]{55}$/;
const TX_HASH_RE = /^[a-fA-F0-9]{64}$/;

async function body<T = Record<string, any>>(c: Context): Promise<T> {
  try {
    return (await c.req.json()) as T;
  } catch {
    throw new ApiError(400, "Invalid JSON body.");
  }
}

function walletOut(wallet: any) {
  return {
    wallet_id: wallet.wallet_id,
    stellar_address: wallet.stellar_address,
    created_at: iso(wallet.created_at),
  };
}

function deviceOut(device: any) {
  return {
    device_id: device.device_id,
    wallet_id: device.wallet_id,
    device_name: device.device_name,
    status: device.status,
    created_at: iso(device.created_at),
    last_seen_at: iso(device.last_seen_at),
  };
}

function backupOut(row: any) {
  return {
    backup_id: row.backup_id,
    wallet_id: row.wallet_id,
    encrypted_blob: row.encrypted_blob,
    version: row.version,
    created_at: iso(row.created_at),
    updated_at: iso(row.updated_at),
  };
}

function qrOut(session: SessionRow) {
  return {
    session_id: session.session_id,
    wallet_id: session.wallet_id,
    code: session.code ?? "",
    status: session.status,
    expires_at: iso(session.expires_at),
    device_name: session.device_name,
    qr_payload: qrPayload(session),
    scope: session.scope,
    session_token: session.status === "approved" ? session.token_plain : null,
  };
}

function paymentRequestOut(row: any) {
  return {
    request_id: row.request_id,
    wallet_id: row.wallet_id,
    merchant_name: row.merchant_name,
    merchant_address: row.merchant_address,
    amount: row.amount,
    asset: row.asset,
    memo: row.memo,
    status: row.status,
    created_at: iso(row.created_at),
  };
}

function transactionOut(row: any) {
  return {
    id: row.id,
    wallet_id: row.wallet_id,
    transaction_hash: row.transaction_hash,
    amount: row.amount,
    asset: row.asset,
    direction: row.direction,
    counterparty: row.counterparty,
    status: row.status,
    memo: row.memo,
    created_at: iso(row.created_at),
  };
}

app.get("/health", (c) =>
  c.json({ status: "ok", service: settings.appName, environment: settings.environment }),
);

// ---------------------------------------------------------------------------
// Wallets
// ---------------------------------------------------------------------------
app.post("/api/wallets", async (c) => {
  const payload = await body<{ stellar_address?: string }>(c);
  if (!payload.stellar_address || !ADDRESS_RE.test(payload.stellar_address)) {
    throw new ApiError(422, "Invalid Stellar address.");
  }

  const { data: existing, error: existingError } = await db
    .from(TABLES.wallets)
    .select("*")
    .eq("stellar_address", payload.stellar_address)
    .maybeSingle();
  if (existingError) throw new ApiError(500, existingError.message);
  if (existing) return c.json(walletOut(existing));

  const row = {
    wallet_id: `wal_${uuidHex().slice(0, 24)}`,
    stellar_address: payload.stellar_address,
  };
  const { data, error } = await db.from(TABLES.wallets).insert(row).select().single();
  if (error) throw new ApiError(500, error.message);
  return c.json(walletOut(data));
});

app.get("/api/wallets/:wallet_id", async (c) => {
  const wallet = await requireWallet(c.req.param("wallet_id"));
  return c.json(walletOut(wallet));
});

// ---------------------------------------------------------------------------
// Passkeys / WebAuthn
// ---------------------------------------------------------------------------
app.post("/api/passkeys/register/options", async (c) => {
  const payload = await body<{ wallet_id?: string; device_name?: string }>(c);
  if (!payload.wallet_id) throw new ApiError(422, "wallet_id is required.");
  const wallet = await requireWallet(payload.wallet_id);
  const options = await beginRegistration(wallet, payload.device_name || "This device");
  return c.json({ options });
});

app.post("/api/passkeys/register/verify", async (c) => {
  const payload = await body<{ wallet_id?: string; device_name?: string; credential?: Record<string, any> }>(c);
  if (!payload.wallet_id) throw new ApiError(422, "wallet_id is required.");
  if (!payload.credential) throw new ApiError(422, "credential is required.");
  const wallet = await requireWallet(payload.wallet_id);
  const result = await finishRegistration(wallet, payload.credential, payload.device_name || "This device");
  return c.json({
    credential_id: result.credentialId,
    device_id: result.deviceId,
    session_token: result.sessionToken,
  });
});

app.post("/api/passkeys/login/options", async (c) => {
  const payload = await body<{ wallet_id?: string }>(c);
  if (!payload.wallet_id) throw new ApiError(422, "wallet_id is required.");
  const wallet = await requireWallet(payload.wallet_id);
  const options = await beginAuthentication(wallet);
  return c.json({ options });
});

app.post("/api/passkeys/login/verify", async (c) => {
  const payload = await body<{ wallet_id?: string; credential?: Record<string, any> }>(c);
  if (!payload.wallet_id) throw new ApiError(422, "wallet_id is required.");
  if (!payload.credential) throw new ApiError(422, "credential is required.");
  const wallet = await requireWallet(payload.wallet_id);
  const result = await finishAuthentication(wallet, payload.credential);
  return c.json({ device_id: result.deviceId, session_token: result.sessionToken });
});

// ---------------------------------------------------------------------------
// Devices
// ---------------------------------------------------------------------------
app.get("/api/wallets/:wallet_id/devices", async (c) => {
  const walletId = c.req.param("wallet_id");
  await requireWallet(walletId);
  const { data, error } = await db
    .from(TABLES.devices)
    .select("*")
    .eq("wallet_id", walletId)
    .order("created_at", { ascending: false });
  if (error) throw new ApiError(500, error.message);
  return c.json((data ?? []).map(deviceOut));
});

app.delete("/api/devices/:device_id", async (c) => {
  const deviceId = c.req.param("device_id");
  const { data: device, error: deviceError } = await db
    .from(TABLES.devices)
    .select("*")
    .eq("device_id", deviceId)
    .maybeSingle();
  if (deviceError) throw new ApiError(500, deviceError.message);
  if (!device) throw new ApiError(404, "Device not found.");

  const { error } = await db.from(TABLES.devices).update({ status: "revoked" }).eq("device_id", deviceId);
  if (error) throw new ApiError(500, error.message);

  const { error: sessionError } = await db
    .from(TABLES.sessions)
    .update({ status: "revoked" })
    .eq("device_id", deviceId)
    .in("status", ["active", "approved", "pending"]);
  if (sessionError) throw new ApiError(500, sessionError.message);

  return c.json({ ok: true, device_id: deviceId, status: "revoked" });
});

// ---------------------------------------------------------------------------
// Sessions / QR cross-device access
// ---------------------------------------------------------------------------
app.get("/api/sessions/me", async (c) => {
  const authorization = c.req.header("authorization");
  if (!authorization || !authorization.toLowerCase().startsWith("bearer ")) {
    throw new ApiError(401, "Missing bearer session token.");
  }
  const token = authorization.slice(7).trim();
  const session = await getSessionByToken(token);
  if (!session || !isSessionValid(session)) {
    throw new ApiError(401, "Session is invalid or expired.");
  }
  return c.json({
    session_id: session.session_id,
    wallet_id: session.wallet_id,
    device_id: session.device_id,
    scope: session.scope,
    expires_at: iso(session.expires_at),
  });
});

app.post("/api/sessions/qr", async (c) => {
  const payload = await body<{ wallet_id?: string; device_name?: string }>(c);
  if (!payload.wallet_id) throw new ApiError(422, "wallet_id is required.");
  await requireWallet(payload.wallet_id);
  const session = await createQrSession(payload.wallet_id, payload.device_name || "New browser");
  return c.json(qrOut(session));
});

app.get("/api/sessions/qr/:session_id", async (c) => {
  const sessionId = c.req.param("session_id");
  const { data, error } = await db.from(TABLES.sessions).select("*").eq("session_id", sessionId).maybeSingle();
  if (error) throw new ApiError(500, error.message);
  if (!data || !data.code) throw new ApiError(404, "QR session not found.");
  const refreshed = await refreshQrStatus(data as SessionRow);
  return c.json(qrOut(refreshed));
});

app.post("/api/sessions/qr/:session_id/approve", async (c) => {
  const sessionId = c.req.param("session_id");
  const payload = await body<{ approver_device?: string | null; device_name?: string | null; code?: string | null }>(c);
  const { data, error } = await db.from(TABLES.sessions).select("*").eq("session_id", sessionId).maybeSingle();
  if (error) throw new ApiError(500, error.message);
  if (!data || !data.code) throw new ApiError(404, "QR session not found.");
  const approved = await approveQrSession(data as SessionRow, payload);
  return c.json(qrOut(approved));
});

// ---------------------------------------------------------------------------
// Encrypted backups
// ---------------------------------------------------------------------------
app.put("/api/wallets/:wallet_id/backup", async (c) => {
  const walletId = c.req.param("wallet_id");
  await requireWallet(walletId);
  const payload = await body<{ encrypted_blob?: Record<string, any>; version?: number }>(c);
  if (!payload.encrypted_blob || typeof payload.encrypted_blob !== "object") {
    throw new ApiError(422, "encrypted_blob is required.");
  }
  const now = new Date().toISOString();
  const row = {
    backup_id: `bkp_${uuidHex().slice(0, 24)}`,
    wallet_id: walletId,
    encrypted_blob: payload.encrypted_blob,
    version: payload.version ?? 1,
    created_at: now,
    updated_at: now,
  };
  const { data, error } = await db.from(TABLES.backups).insert(row).select().single();
  if (error) throw new ApiError(500, error.message);
  return c.json(backupOut(data));
});

app.get("/api/wallets/:wallet_id/backup", async (c) => {
  const walletId = c.req.param("wallet_id");
  await requireWallet(walletId);
  const { data, error } = await db
    .from(TABLES.backups)
    .select("*")
    .eq("wallet_id", walletId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new ApiError(500, error.message);
  if (!data) throw new ApiError(404, "No backup found for this wallet.");
  return c.json(backupOut(data));
});

// ---------------------------------------------------------------------------
// Payment requests
// ---------------------------------------------------------------------------
app.post("/api/payment-requests", async (c) => {
  const payload = await body<{
    wallet_id?: string | null;
    merchant_name?: string;
    merchant_address?: string;
    amount?: number;
    asset?: string;
    memo?: string | null;
  }>(c);

  if (!payload.merchant_name || payload.merchant_name.length > 160) {
    throw new ApiError(422, "merchant_name is required.");
  }
  if (!payload.merchant_address || !ADDRESS_RE.test(payload.merchant_address)) {
    throw new ApiError(422, "Invalid merchant address.");
  }
  if (typeof payload.amount !== "number" || !(payload.amount > 0)) {
    throw new ApiError(422, "amount must be greater than 0.");
  }
  const asset = payload.asset ?? "XLM";
  if (!/^[A-Z0-9]{1,12}$/.test(asset)) throw new ApiError(422, "Invalid asset.");
  if (payload.wallet_id) await requireWallet(payload.wallet_id);

  const row = {
    request_id: `req_${uuidHex().slice(0, 20)}`,
    wallet_id: payload.wallet_id ?? null,
    merchant_name: payload.merchant_name,
    merchant_address: payload.merchant_address,
    amount: payload.amount,
    asset,
    memo: payload.memo ?? null,
    status: "open",
  };
  const { data, error } = await db.from(TABLES.paymentRequests).insert(row).select().single();
  if (error) throw new ApiError(500, error.message);
  return c.json(paymentRequestOut(data));
});

app.get("/api/payment-requests/:request_id", async (c) => {
  const requestId = c.req.param("request_id");
  const { data, error } = await db
    .from(TABLES.paymentRequests)
    .select("*")
    .eq("request_id", requestId)
    .maybeSingle();
  if (error) throw new ApiError(500, error.message);
  if (!data) throw new ApiError(404, "Payment request not found.");
  return c.json(paymentRequestOut(data));
});

// ---------------------------------------------------------------------------
// Transactions
// ---------------------------------------------------------------------------
app.post("/api/transactions", async (c) => {
  const payload = await body<{
    wallet_id?: string;
    transaction_hash?: string;
    amount?: number;
    asset?: string;
    direction?: string;
    counterparty?: string | null;
    status?: string;
    memo?: string | null;
  }>(c);

  if (!payload.wallet_id) throw new ApiError(422, "wallet_id is required.");
  await requireWallet(payload.wallet_id);
  if (!payload.transaction_hash || payload.transaction_hash.length < 8) {
    throw new ApiError(422, "transaction_hash is required.");
  }
  if (typeof payload.amount !== "number" || payload.amount < 0) {
    throw new ApiError(422, "amount must be >= 0.");
  }
  const asset = payload.asset ?? "XLM";
  if (!/^[A-Z0-9]{1,12}$/.test(asset)) throw new ApiError(422, "Invalid asset.");
  const direction = payload.direction ?? "out";
  if (!/^(in|out)$/.test(direction)) throw new ApiError(422, "Invalid direction.");
  const status = payload.status ?? "confirmed";
  if (!/^(pending|confirmed|failed)$/.test(status)) throw new ApiError(422, "Invalid status.");

  const { data: existing, error: existingError } = await db
    .from(TABLES.transactions)
    .select("*")
    .eq("wallet_id", payload.wallet_id)
    .eq("transaction_hash", payload.transaction_hash)
    .maybeSingle();
  if (existingError) throw new ApiError(500, existingError.message);
  if (existing) return c.json(transactionOut(existing));

  const row = {
    id: `tx_${uuidHex().slice(0, 24)}`,
    wallet_id: payload.wallet_id,
    transaction_hash: payload.transaction_hash,
    amount: payload.amount,
    asset,
    direction,
    counterparty: payload.counterparty ?? null,
    status,
    memo: payload.memo ?? null,
  };
  const { data, error } = await db.from(TABLES.transactions).insert(row).select().single();
  if (error) throw new ApiError(500, error.message);
  return c.json(transactionOut(data));
});

app.get("/api/wallets/:wallet_id/transactions", async (c) => {
  const walletId = c.req.param("wallet_id");
  await requireWallet(walletId);
  const { data, error } = await db
    .from(TABLES.transactions)
    .select("*")
    .eq("wallet_id", walletId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new ApiError(500, error.message);
  return c.json((data ?? []).map(transactionOut));
});

// ---------------------------------------------------------------------------
// Stellar read-only proxy
// ---------------------------------------------------------------------------
async function horizonGet(path: string): Promise<any> {
  const response = await fetch(`${settings.stellarHorizonUrl}${path}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    const error: any = new Error("Horizon error");
    error.status = response.status;
    throw error;
  }
  return await response.json();
}

app.get("/api/stellar/account/:address", async (c) => {
  const address = c.req.param("address");
  if (!ADDRESS_RE.test(address)) throw new ApiError(400, "Invalid Stellar address.");
  try {
    return c.json(await horizonGet(`/accounts/${address}`));
  } catch (error: any) {
    if (error?.status === 404) throw new ApiError(404, "Account not found on Stellar Testnet.");
    if (typeof error?.status === "number") throw new ApiError(502, "Stellar Horizon returned an error.");
    throw new ApiError(503, "Stellar Horizon is unreachable.");
  }
});

app.get("/api/stellar/transaction/:tx_hash", async (c) => {
  const txHash = c.req.param("tx_hash");
  if (!TX_HASH_RE.test(txHash)) throw new ApiError(400, "Invalid transaction hash.");
  try {
    return c.json(await horizonGet(`/transactions/${txHash}`));
  } catch (error: any) {
    if (error?.status === 404) throw new ApiError(404, "Transaction not found.");
    if (typeof error?.status === "number") throw new ApiError(502, "Stellar Horizon returned an error.");
    throw new ApiError(503, "Stellar Horizon is unreachable.");
  }
});

app.notFound((c) => c.json({ detail: "Not found." }, 404));

// Supabase forwards `/functions/v1/<name>/<rest>` to the function with a path of
// `/<name>/<rest>` (e.g. `/api/api/wallets`). Strip that leading function-name
// segment so Hono sees the same routes the FastAPI backend exposed.
const FUNCTION_NAME = "api";
const FUNCTION_PREFIX = `/functions/v1/${FUNCTION_NAME}`;

function normalizePath(pathname: string): string {
  let path = pathname;
  if (path.startsWith(FUNCTION_PREFIX)) {
    path = path.slice(FUNCTION_PREFIX.length) || "/";
  }
  if (path === `/${FUNCTION_NAME}`) return "/";
  if (path.startsWith(`/${FUNCTION_NAME}/`)) return path.slice(FUNCTION_NAME.length + 1);
  return path;
}

Deno.serve((req) => {
  const url = new URL(req.url);
  const normalized = normalizePath(url.pathname);
  if (normalized !== url.pathname) {
    const rewrittenUrl = new URL(url.toString());
    rewrittenUrl.pathname = normalized;
    const init: RequestInit = { method: req.method, headers: req.headers };
    if (req.method !== "GET" && req.method !== "HEAD") init.body = req.body;
    return app.fetch(new Request(rewrittenUrl.toString(), init));
  }
  return app.fetch(req);
});
