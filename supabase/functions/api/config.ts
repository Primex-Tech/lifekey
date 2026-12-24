function env(name: string, fallback: string): string {
  return Deno.env.get(name) ?? fallback;
}

const expectedOrigins = env("EXPECTED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

export const settings = {
  appName: "LIFEKEY API",
  environment: env("ENVIRONMENT", "production"),
  rpId: env("RP_ID", "localhost"),
  rpName: env("RP_NAME", "LIFEKEY"),
  expectedOrigins,
  sessionTtlSeconds: Number(env("SESSION_TTL_SECONDS", "3600")),
  qrSessionTtlSeconds: Number(env("QR_SESSION_TTL_SECONDS", "120")),
  stellarHorizonUrl: env("STELLAR_HORIZON_URL", "https://horizon-testnet.stellar.org").replace(/\/+$/, ""),
};

export function isAllowedOrigin(origin: string): boolean {
  if (expectedOrigins.includes(origin)) return true;
  return /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.vercel\.app$/i.test(origin);
}
