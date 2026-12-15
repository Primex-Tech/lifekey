const API_BASE = ((import.meta as any).env?.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

async function request<T>(path: string, init?: RequestInit, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      let detail = body;
      try {
        const parsed = JSON.parse(body);
        detail = parsed.detail ?? parsed.message ?? body;
      } catch {
        // keep raw body
      }
      throw new Error(typeof detail === 'string' && detail ? detail : `Request failed (${res.status})`);
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  base: API_BASE,
  health: () => request<{ status: string; service: string }>('/health', undefined, 2500),
  createWallet: (stellar_address: string) =>
    request<{ wallet_id: string; stellar_address: string; created_at: string }>('/api/wallets', {
      method: 'POST',
      body: JSON.stringify({ stellar_address }),
    }),
  registerOptions: (wallet_id: string, device_name: string) =>
    request<{ options: Record<string, unknown> }>('/api/passkeys/register/options', {
      method: 'POST',
      body: JSON.stringify({ wallet_id, device_name }),
    }),
  registerVerify: (payload: { wallet_id: string; device_name: string; credential: Record<string, unknown> }) =>
    request<{ device_id: string; credential_id: string; session_token: string }>('/api/passkeys/register/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  loginOptions: (wallet_id: string) =>
    request<{ options: Record<string, unknown> }>('/api/passkeys/login/options', {
      method: 'POST',
      body: JSON.stringify({ wallet_id }),
    }),
  loginVerify: (payload: { wallet_id: string; credential: Record<string, unknown> }) =>
    request<{ session_token: string; device_id: string }>('/api/passkeys/login/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  devices: (wallet_id: string) =>
    request<Array<Record<string, any>>>(`/api/wallets/${wallet_id}/devices`),
  revokeDevice: (device_id: string) =>
    request<{ ok: boolean }>(`/api/devices/${device_id}`, { method: 'DELETE' }),
  createQrSession: (wallet_id: string, device_name: string) =>
    request<Record<string, any>>('/api/sessions/qr', {
      method: 'POST',
      body: JSON.stringify({ wallet_id, device_name }),
    }),
  getQrSession: (session_id: string) =>
    request<Record<string, any>>(`/api/sessions/qr/${session_id}`),
  approveQrSession: (session_id: string, payload: Record<string, unknown> = {}) =>
    request<Record<string, any>>(`/api/sessions/qr/${session_id}/approve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  saveBackup: (wallet_id: string, encrypted_blob: Record<string, unknown>, version: number) =>
    request<{ backup_id: string; version: number; updated_at: string }>(`/api/wallets/${wallet_id}/backup`, {
      method: 'PUT',
      body: JSON.stringify({ encrypted_blob, version }),
    }),
  getBackup: (wallet_id: string) =>
    request<{ backup_id: string; encrypted_blob: Record<string, unknown>; version: number; updated_at: string }>(
      `/api/wallets/${wallet_id}/backup`,
    ),
  createPaymentRequest: (payload: Record<string, unknown>) =>
    request<Record<string, any>>('/api/payment-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getPaymentRequest: (request_id: string) =>
    request<Record<string, any>>(`/api/payment-requests/${request_id}`),
  saveTransaction: (payload: Record<string, unknown>) =>
    request<Record<string, any>>('/api/transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  transactions: (wallet_id: string) =>
    request<Array<Record<string, any>>>(`/api/wallets/${wallet_id}/transactions`),
};
