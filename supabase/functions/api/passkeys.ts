import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "npm:@simplewebauthn/server@13";
import { settings } from "./config.ts";
import { db, TABLES } from "./db.ts";
import { ApiError, b64urlDecode, b64urlEncode } from "./lib.ts";
import { createDevice, createSession, type WalletRow } from "./sessions.ts";

const CHALLENGE_TTL_SECONDS = 300;

async function storeChallenge(walletId: string, kind: string, challenge: string): Promise<void> {
  const { error } = await db.from(TABLES.challenges).upsert(
    {
      wallet_id: walletId,
      kind,
      challenge,
      expires_at: new Date(Date.now() + CHALLENGE_TTL_SECONDS * 1000).toISOString(),
    },
    { onConflict: "wallet_id,kind" },
  );
  if (error) throw new ApiError(500, error.message);
}

async function popChallenge(walletId: string, kind: string): Promise<string | null> {
  const { data, error } = await db
    .from(TABLES.challenges)
    .select("*")
    .eq("wallet_id", walletId)
    .eq("kind", kind)
    .maybeSingle();
  if (error) throw new ApiError(500, error.message);
  if (!data) return null;

  await db.from(TABLES.challenges).delete().eq("wallet_id", walletId).eq("kind", kind);

  if (new Date(data.expires_at).getTime() < Date.now()) return null;
  return data.challenge as string;
}

type CredentialRow = {
  credential_id: string;
  wallet_id: string;
  public_key: string;
  sign_count: number;
  transports: string | null;
  status: string;
  created_at: string;
};

async function activeCredentials(walletId: string): Promise<CredentialRow[]> {
  const { data, error } = await db
    .from(TABLES.credentials)
    .select("*")
    .eq("wallet_id", walletId)
    .eq("status", "active");
  if (error) throw new ApiError(500, error.message);
  return (data as CredentialRow[]) ?? [];
}

function descriptor(row: CredentialRow) {
  return {
    id: row.credential_id,
    transports: row.transports ? row.transports.split(",") : undefined,
  };
}

export async function beginRegistration(wallet: WalletRow, deviceName: string): Promise<Record<string, unknown>> {
  const existing = await activeCredentials(wallet.wallet_id);
  const excludeCredentials = existing.map(descriptor);

  const options = await generateRegistrationOptions({
    rpName: settings.rpName,
    rpID: settings.rpId,
    userID: new TextEncoder().encode(wallet.wallet_id),
    userName: `lifekey-${wallet.stellar_address.slice(0, 10)}`,
    userDisplayName: "LIFEKEY Wallet",
    timeout: 60000,
    attestationType: "none",
    excludeCredentials: excludeCredentials.length ? (excludeCredentials as any) : undefined,
    authenticatorSelection: {
      residentKey: "preferred",
      userVerification: "preferred",
    },
  });

  await storeChallenge(wallet.wallet_id, "registration", options.challenge);
  return options as unknown as Record<string, unknown>;
}

export async function finishRegistration(
  wallet: WalletRow,
  credential: Record<string, any>,
  deviceName: string,
): Promise<{ credentialId: string; deviceId: string; sessionToken: string }> {
  const challenge = await popChallenge(wallet.wallet_id, "registration");
  if (!challenge) {
    throw new ApiError(
      400,
      "Registration ceremony expired or was not started. Request new options and try again.",
    );
  }

  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: credential as any,
      expectedChallenge: challenge,
      expectedOrigin: settings.expectedOrigins,
      expectedRPID: settings.rpId,
      requireUserVerification: false,
    });
  } catch (error) {
    throw new ApiError(400, `Passkey registration could not be verified: ${String(error)}`);
  }

  if (!verification.verified || !verification.registrationInfo) {
    throw new ApiError(400, "Passkey registration could not be verified.");
  }

  const info = verification.registrationInfo;
  const cred = info.credential;
  const credentialId = (credential.id as string) || cred.id;
  const transportsRaw = credential.response?.transports ?? credential.transports ?? cred.transports;
  const transports = Array.isArray(transportsRaw) ? transportsRaw.join(",") : (transportsRaw ?? null);

  const { error: upsertError } = await db.from(TABLES.credentials).upsert(
    {
      credential_id: credentialId,
      wallet_id: wallet.wallet_id,
      public_key: b64urlEncode(cred.publicKey),
      sign_count: cred.counter,
      transports,
      status: "active",
    },
    { onConflict: "credential_id" },
  );
  if (upsertError) throw new ApiError(500, upsertError.message);

  const device = await createDevice(wallet.wallet_id, deviceName || "This device");
  const { token } = await createSession(wallet.wallet_id, device.device_id, "full");
  return { credentialId, deviceId: device.device_id, sessionToken: token };
}

export async function beginAuthentication(wallet: WalletRow): Promise<Record<string, unknown>> {
  const credentials = await activeCredentials(wallet.wallet_id);
  if (!credentials.length) {
    throw new ApiError(400, "No passkey is registered for this wallet yet.");
  }

  const options = await generateAuthenticationOptions({
    rpID: settings.rpId,
    timeout: 60000,
    allowCredentials: credentials.map(descriptor) as any,
    userVerification: "preferred",
  });

  await storeChallenge(wallet.wallet_id, "authentication", options.challenge);
  return options as unknown as Record<string, unknown>;
}

export async function finishAuthentication(
  wallet: WalletRow,
  credential: Record<string, any>,
): Promise<{ deviceId: string; sessionToken: string }> {
  const challenge = await popChallenge(wallet.wallet_id, "authentication");
  if (!challenge) {
    throw new ApiError(
      400,
      "Authentication ceremony expired or was not started. Request new options and try again.",
    );
  }

  const credentialId = (credential.id as string) ?? "";
  const { data: row, error } = await db
    .from(TABLES.credentials)
    .select("*")
    .eq("credential_id", credentialId)
    .maybeSingle();
  if (error) throw new ApiError(500, error.message);
  const record = row as CredentialRow | null;
  if (!record || record.wallet_id !== wallet.wallet_id || record.status !== "active") {
    throw new ApiError(400, "Credential is not registered for this wallet.");
  }

  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response: credential as any,
      expectedChallenge: challenge,
      expectedOrigin: settings.expectedOrigins,
      expectedRPID: settings.rpId,
      credential: {
        id: record.credential_id,
        publicKey: b64urlDecode(record.public_key),
        counter: Number(record.sign_count),
        transports: record.transports ? (record.transports.split(",") as any) : undefined,
      },
      requireUserVerification: false,
    });
  } catch (error) {
    throw new ApiError(400, `Passkey assertion could not be verified: ${String(error)}`);
  }

  if (!verification.verified) {
    throw new ApiError(400, "Passkey assertion could not be verified.");
  }

  await db
    .from(TABLES.credentials)
    .update({ sign_count: verification.authenticationInfo.newCounter })
    .eq("credential_id", record.credential_id);

  const { data: existingDevice } = await db
    .from(TABLES.devices)
    .select("*")
    .eq("wallet_id", wallet.wallet_id)
    .eq("status", "active")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  const device = existingDevice
    ? (existingDevice as { device_id: string })
    : await createDevice(wallet.wallet_id, "Passkey device");

  await db
    .from(TABLES.devices)
    .update({ last_seen_at: new Date().toISOString() })
    .eq("device_id", device.device_id);

  const { token } = await createSession(wallet.wallet_id, device.device_id, "full");
  return { deviceId: device.device_id, sessionToken: token };
}
