import { createClient } from "npm:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.");
}

export const db = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export const TABLES = {
  wallets: "wallets",
  credentials: "credentials",
  devices: "devices",
  sessions: "sessions",
  backups: "backups",
  paymentRequests: "payment_requests",
  transactions: "transactions",
  challenges: "webauthn_challenges",
} as const;
