import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  CheckCircle2,
  Clock,
  Fingerprint,
  QrCode,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  Smartphone,
  TriangleAlert,
} from 'lucide-react';
import ApprovalModal from '../components/ApprovalModal';
import {
  Badge,
  Button,
  Card,
  CopyButton,
  ErrorNote,
  InfoNote,
  PageHeader,
} from '../components/ui';
import { api } from '../lib/api';
import { relativeExpiry } from '../lib/format';
import type { QrSession } from '../lib/types';
import { detectDeviceName, useWallet } from '../state/WalletContext';

const LOCAL_KEY = 'lifekey.qr.session.v1';
const SESSION_TTL_MS = 120_000;

function randomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

function randomId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function buildPayload(sessionId: string, code: string): string {
  const p = new URLSearchParams({ mode: 'approve', session: sessionId, code });
  return `${window.location.origin}/device-access?${p.toString()}`;
}

function readLocalSession(): QrSession | null {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as QrSession;
    if (session.status === 'pending' && new Date(session.expires_at).getTime() < Date.now()) {
      const expired = { ...session, status: 'expired' as const };
      localStorage.setItem(LOCAL_KEY, JSON.stringify(expired));
      return expired;
    }
    return session;
  } catch {
    return null;
  }
}

function writeLocalSession(session: QrSession): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(session));
  } catch {
    // ignore storage failures
  }
}

function normalizeSession(raw: Record<string, any>): QrSession {
  const session_id = raw.session_id;
  const code = raw.code;
  return {
    session_id,
    code,
    status: raw.status,
    expires_at: raw.expires_at,
    device_name: raw.device_name ?? 'New browser',
    wallet_id: raw.wallet_id,
    qr_payload: raw.qr_payload ?? buildPayload(session_id, code),
    session_token: raw.session_token,
  };
}

export default function DeviceAccess() {
  const [params] = useSearchParams();
  const mode = params.get('mode') === 'approve' ? 'approve' : 'new';
  const { wallet, backendOnline, addDevice } = useWallet();

  if (!wallet) return null;

  return (
    <div className="animate-rise">
      <PageHeader
        title={mode === 'approve' ? 'Approve device request' : 'Cross-device access'}
        subtitle={
          mode === 'approve'
            ? 'Confirm that you initiated this access request, then approve it with your biometrics.'
            : 'Open LIFEKEY on another browser, then scan a short-lived QR challenge with your authorized phone.'
        }
        back="/devices"
        right={<Badge tone="brand"><ShieldCheck size={11} /> No private keys in QR</Badge>}
      />

      <div className="mx-auto max-w-3xl">
        {mode === 'approve' ? (
          <ApprovePanel initialSession={params.get('session') ?? ''} initialCode={params.get('code') ?? ''} />
        ) : (
          <NewDevicePanel />
        )}
      </div>
    </div>
  );
}

function NewDevicePanel() {
  const { wallet, backendOnline, addDevice } = useWallet();
  const [session, setSession] = useState<QrSession | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [approvingDemo, setApprovingDemo] = useState(false);
  const [pollError, setPollError] = useState<string | null>(null);
  const notifiedRef = useRef<string | null>(null);
  const useBackend = Boolean(wallet?.walletId && backendOnline);

  const loadSession = useCallback(
    async (id: string) => {
      if (useBackend) {
        const raw = await api.getQrSession(id);
        return normalizeSession(raw);
      }
      return readLocalSession();
    },
    [useBackend],
  );

  async function generate() {
    if (!wallet) return;
    setError(null);
    setPollError(null);
    setCreating(true);
    setSession(null);
    try {
      let next: QrSession;
      if (useBackend && wallet.walletId) {
        try {
          const raw = await api.createQrSession(wallet.walletId, detectDeviceName());
          next = normalizeSession(raw);
        } catch {
          next = createLocalSession(wallet.walletId);
          setPollError('Backend session service unavailable — using device-local demo session.');
        }
      } else {
        next = createLocalSession(wallet.walletId);
      }
      setSession(next);
      setNow(Date.now());
    } catch (err: any) {
      setError(err?.message ?? 'Could not create a QR challenge.');
    } finally {
      setCreating(false);
    }
  }

  function createLocalSession(walletId?: string): QrSession {
    const id = `local-qr-${randomId()}`;
    const code = randomCode();
    const next: QrSession = {
      session_id: id,
      code,
      status: 'pending',
      expires_at: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
      device_name: detectDeviceName(),
      wallet_id: walletId,
      qr_payload: buildPayload(id, code),
    };
    writeLocalSession(next);
    return next;
  }

  useEffect(() => {
    if (!session || session.status !== 'pending') return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [session]);

  useEffect(() => {
    if (!session || session.status !== 'pending') return;
    let cancelled = false;
    const poll = async () => {
      try {
        const updated = await loadSession(session.session_id);
        if (cancelled || !updated) return;
        if (updated.status === 'approved') {
          setSession(updated);
          if (notifiedRef.current !== updated.session_id) {
            notifiedRef.current = updated.session_id;
            addDevice({
              id: `qr-${updated.session_id}`,
              name: updated.device_name ?? 'New browser',
              kind: 'browser',
              addedAt: new Date().toISOString(),
              lastSeen: new Date().toISOString(),
              status: 'active',
              current: false,
            });
          }
        } else if (updated.status === 'expired' || new Date(updated.expires_at).getTime() < Date.now()) {
          setSession({ ...updated, status: 'expired' });
        }
      } catch {
        // Keep waiting; the next poll may succeed.
      }
    };
    poll();
    const timer = setInterval(poll, 2000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [session?.session_id, session?.status, loadSession, addDevice]);

  async function simulateApproval() {
    if (!session) return;
    setApprovingDemo(true);
    setPollError(null);
    try {
      if (useBackend && wallet?.walletId) {
        await api.approveQrSession(session.session_id, {
          approver_device: detectDeviceName(),
          device_name: session.device_name,
        });
      } else {
        const current = readLocalSession();
        if (!current || current.session_id !== session.session_id) throw new Error('Session not found.');
        const approved: QrSession = {
          ...current,
          status: 'approved',
          session_token: `restricted-${randomId()}`,
        };
        writeLocalSession(approved);
        setSession(approved);
        if (notifiedRef.current !== approved.session_id) {
          notifiedRef.current = approved.session_id;
          addDevice({
            id: `qr-${approved.session_id}`,
            name: approved.device_name ?? 'New browser',
            kind: 'browser',
            addedAt: new Date().toISOString(),
            lastSeen: new Date().toISOString(),
            status: 'active',
            current: false,
          });
        }
      }
    } catch (err: any) {
      setPollError(err?.message ?? 'Could not approve the session.');
    } finally {
      setApprovingDemo(false);
    }
  }

  const secondsLeft = session ? Math.max(0, Math.ceil((new Date(session.expires_at).getTime() - now) / 1000)) : 0;
  const expired = session?.status === 'expired' || (session?.status === 'pending' && secondsLeft <= 0);

  return (
    <div className="grid gap-5 md:grid-cols-[1fr_1fr]">
      <Card className="flex flex-col items-center">
        <div className="flex w-full items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <QrCode size={17} className="text-brand-300" /> QR challenge
          </div>
          {session?.status === 'pending' && !expired && (
            <Badge tone="warning"><Clock size={11} /> {secondsLeft}s</Badge>
          )}
          {session?.status === 'approved' && <Badge tone="success"><CheckCircle2 size={11} /> Approved</Badge>}
          {expired && <Badge tone="danger">Expired</Badge>}
        </div>

        {!session ? (
          <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
            <div className="grid h-20 w-20 place-items-center rounded-3xl border border-dashed border-white/[0.12] bg-white/[0.02] text-slate-500">
              <ScanFace size={32} />
            </div>
            <div className="mt-4 text-sm font-semibold text-white">Generate a one-time challenge</div>
            <p className="mx-auto mt-1.5 max-w-xs text-xs leading-relaxed text-slate-400">
              A new browser displays this QR. Scan it with an authorized phone to approve a restricted, short-lived
              session.
            </p>
          </div>
        ) : (
          <>
            <div
              className={`relative mt-5 rounded-[28px] bg-white p-4 transition ${
                expired || session.status === 'approved' ? 'opacity-30 blur-[2px]' : 'shadow-[0_24px_60px_-24px_rgba(198,255,74,0.45)]'
              }`}
            >
              <QRCodeCanvas value={session.qr_payload ?? buildPayload(session.session_id, session.code)} size={250} level="M" marginSize={1} fgColor="#07100b" className="h-auto w-full max-w-[250px] rounded-xl" />
            </div>

            <div className="mt-5 w-full rounded-2xl border border-white/[0.06] bg-black/20 p-4 text-center">
              <div className="label mb-1">One-time code</div>
              <div className="mono text-2xl font-bold tracking-[0.3em] text-brand-100">{session.code}</div>
              <div className="mono mt-2 break-all text-[10px] text-slate-600">{session.session_id}</div>
            </div>

            {session.status === 'approved' && (
              <div className="mt-4 w-full rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.07] p-4 text-center">
                <div className="flex items-center justify-center gap-2 text-sm font-semibold text-emerald-200">
                  <CheckCircle2 size={16} /> Restricted session granted
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                  The new browser can now request approvals from your authorized phone. It receives a short-lived session
                  token, never a private key.
                </p>
                {session.session_token && (
                  <div className="mt-2 flex items-center justify-center gap-2">
                    <span className="mono max-w-[180px] truncate rounded-lg bg-black/30 px-2.5 py-1.5 text-[10px] text-slate-300">
                      {session.session_token}
                    </span>
                    <CopyButton value={session.session_token} label="" className="px-2 py-1.5" />
                  </div>
                )}
              </div>
            )}

            {expired && (
              <div className="mt-4 flex items-center gap-2 rounded-2xl border border-amber-400/20 bg-amber-400/[0.07] px-4 py-3 text-xs text-amber-100">
                <TriangleAlert size={15} /> This challenge expired. Generate a fresh QR to try again.
              </div>
            )}
          </>
        )}

        {error && <div className="mt-4 w-full"><ErrorNote>{error}</ErrorNote></div>}
        {pollError && <div className="mt-4"><InfoNote>{pollError}</InfoNote></div>}

        <div className="mt-5 flex w-full flex-col gap-2.5">
          <Button full loading={creating} onClick={generate}>
            <RefreshCw size={16} /> {session ? 'Generate new challenge' : 'Generate QR challenge'}
          </Button>
          {session?.status === 'pending' && !expired && (
            <Button full variant="secondary" loading={approvingDemo} onClick={simulateApproval}>
              <Fingerprint size={16} /> Simulate approval on authorized phone
            </Button>
          )}
        </div>
      </Card>

      <div className="space-y-5">
        <Card>
          <h2 className="font-display text-lg font-semibold text-white">How cross-device access works</h2>
          <div className="mt-4 space-y-3.5">
            {[
              ['1', 'New browser generates a challenge', 'A random one-time code and QR are created. The QR contains no wallet key.'],
              ['2', 'Authorized phone scans it', 'The phone shows the website origin and what is being requested.'],
              ['3', 'You approve with biometrics', 'Your fingerprint or face unlocks the passkey credential on the authorized phone.'],
              ['4', 'Restricted session is issued', 'The browser receives a short-lived session that can request approvals — never spend funds on its own.'],
            ].map(([n, t, d]) => (
              <div key={n} className="flex gap-3">
                <span className="font-display grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-300/10 text-[11px] font-bold text-brand-200">
                  {n}
                </span>
                <div>
                  <div className="text-xs font-semibold text-slate-200">{t}</div>
                  <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{d}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Smartphone size={16} className="text-mint-300" /> Try the phone side
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            Open the approval page in another tab or on your phone. Enter the session ID and one-time code shown beside
            the QR, then approve with biometrics.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <Link to="/device-access?mode=approve">
              <Button full variant="secondary">
                <Fingerprint size={15} /> Open approval page
              </Button>
            </Link>
            <Link to="/devices">
              <Button full variant="ghost" className="border border-white/[0.06]">
                Back to devices
              </Button>
            </Link>
          </div>
        </Card>

        <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 text-[11px] leading-relaxed text-slate-500">
          <ShieldCheck size={14} className="mb-1.5 text-brand-300" />
          Session mode: {useBackend ? 'backend-coordinated' : 'local demo'} · challenges expire in 2 minutes and are
          one-time use. Testnet only.
        </div>
      </div>
    </div>
  );
}

function ApprovePanel({ initialSession, initialCode }: { initialSession: string; initialCode: string }) {
  const { wallet, backendOnline, addDevice } = useWallet();
  const [sessionId, setSessionId] = useState(initialSession);
  const [code, setCode] = useState(initialCode);
  const [request, setRequest] = useState<QrSession | null>(null);
  const [looking, setLooking] = useState(false);
  const [lookError, setLookError] = useState<string | null>(null);
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [approved, setApproved] = useState(false);
  const [remaining, setRemaining] = useState('');

  const useBackend = Boolean(wallet?.walletId && backendOnline && !sessionId.startsWith('local-qr-'));

  const lookup = useCallback(async () => {
    setLookError(null);
    setLooking(true);
    setRequest(null);
    setApproved(false);
    try {
      let found: QrSession | null = null;
      if (initialSession && !useBackend) {
        found = readLocalSession();
      } else if (useBackend && sessionId.trim()) {
        try {
          found = normalizeSession(await api.getQrSession(sessionId.trim()));
        } catch {
          found = readLocalSession();
        }
      } else {
        found = readLocalSession();
      }
      if (!found || (sessionId.trim() && found.session_id !== sessionId.trim())) {
        setLookError('No pending request found for that session ID. Check the code and try again.');
        return;
      }
      if (found.status === 'expired' || new Date(found.expires_at).getTime() < Date.now()) {
        setRemaining('expired');
        setRequest({ ...found, status: 'expired' });
        return;
      }
      if (code.trim() && found.code.toUpperCase() !== code.trim().toUpperCase()) {
        setLookError('The one-time code does not match this request.');
        return;
      }
      setRequest(found);
    } finally {
      setLooking(false);
    }
  }, [initialSession, useBackend, sessionId, code]);

  useEffect(() => {
    if (initialSession && initialCode) {
      lookup();
    }
    // Run once with initial URL params.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!request) return;
    const timer = setInterval(() => setRemaining(relativeExpiry(request.expires_at)), 1000);
    setRemaining(relativeExpiry(request.expires_at));
    return () => clearInterval(timer);
  }, [request]);

  const details = useMemo(
    () => (
      <div className="rounded-2xl border border-white/[0.07] bg-black/20 p-4 text-xs">
        <div className="flex items-center justify-between gap-3">
          <span className="text-slate-500">Website origin</span>
          <span className="font-semibold text-emerald-300">{window.location.origin}</span>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-slate-500">Requesting device</span>
          <span className="font-semibold text-slate-200">{request?.device_name ?? 'New browser'}</span>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-slate-500">One-time code</span>
          <span className="mono font-bold tracking-[0.2em] text-brand-100">{request?.code}</span>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-slate-500">Request</span>
          <span className="text-slate-300">Restricted browser session</span>
        </div>
      </div>
    ),
    [request],
  );

  async function approve() {
    if (!request || !wallet) return;
    if (useBackend) {
      try {
        await api.approveQrSession(request.session_id, {
          approver_device: detectDeviceName(),
          code: request.code,
        });
      } catch {
        const local = readLocalSession();
        if (local && local.session_id === request.session_id) {
          writeLocalSession({ ...local, status: 'approved', session_token: `restricted-${randomId()}` });
        } else {
          throw new Error('Could not approve this request on the backend.');
        }
      }
    } else {
      const local = readLocalSession();
      if (!local || local.session_id !== request.session_id) throw new Error('This request is no longer pending.');
      writeLocalSession({ ...local, status: 'approved', session_token: `restricted-${randomId()}` });
    }
    addDevice({
      id: `qr-${request.session_id}`,
      name: request.device_name ?? 'New browser',
      kind: 'browser',
      addedAt: new Date().toISOString(),
      lastSeen: new Date().toISOString(),
      status: 'active',
      current: false,
    });
    setApproved(true);
  }

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex items-start gap-3 rounded-2xl border border-amber-400/20 bg-amber-400/[0.07] p-4 text-xs leading-relaxed text-amber-100">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" />
          <div>
            Only approve this request if you just opened LIFEKEY on another device and recognize the website origin:{' '}
            <span className="font-semibold text-amber-50">{window.location.origin}</span>.
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="session-id">Session ID</label>
            <input
              id="session-id"
              value={sessionId}
              onChange={(e) => setSessionId(e.target.value)}
              placeholder="local-qr-…"
              spellCheck={false}
              className="field mono text-xs"
            />
          </div>
          <div>
            <label className="label" htmlFor="session-code">One-time code</label>
            <input
              id="session-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ABC123"
              spellCheck={false}
              className="field mono uppercase tracking-[0.2em]"
            />
          </div>
        </div>

        {lookError && <div className="mt-4"><ErrorNote>{lookError}</ErrorNote></div>}

        <Button full variant="secondary" className="mt-4" loading={looking} onClick={lookup}>
          <RefreshCw size={15} /> Find access request
        </Button>

        {request && (
          <div className="mt-5 rounded-3xl border border-brand-300/15 bg-brand-300/[0.04] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Smartphone size={16} className="text-brand-300" /> Access request found
              </div>
              {request.status === 'expired' ? (
                <Badge tone="danger">Expired</Badge>
              ) : request.status === 'approved' || approved ? (
                <Badge tone="success">Approved</Badge>
              ) : (
                <Badge tone="warning"><Clock size={11} /> {remaining || '—'} left</Badge>
              )}
            </div>
            <div className="mt-3">{details}</div>

            {approved || request.status === 'approved' ? (
              <div className="mt-4 flex items-center gap-2 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.07] px-4 py-3 text-xs text-emerald-200">
                <CheckCircle2 size={15} /> Approved. The new browser will receive a short-lived restricted session.
              </div>
            ) : request.status === 'expired' ? (
              <div className="mt-4 text-xs text-slate-400">Generate a new QR challenge on the other browser.</div>
            ) : (
              <Button full size="lg" className="mt-4" onClick={() => setApprovalOpen(true)}>
                <Fingerprint size={17} /> Approve with biometrics
              </Button>
            )}
          </div>
        )}
      </Card>

      <InfoNote>
        The QR code never contains a wallet private key. Approving this request only grants a restricted, short-lived
        browser session that can ask your authorized phone for transaction approvals.
      </InfoNote>

      <div className="text-center">
        <Link to="/device-access" className="text-xs font-semibold text-brand-200 hover:text-brand-100">
          ← Back to generate a QR challenge
        </Link>
      </div>

      <ApprovalModal
        open={approvalOpen}
        onClose={() => setApprovalOpen(false)}
        title="Approve access request"
        description="Use your biometrics to authorize this browser session."
        actionLabel="Approve session"
        onApproved={approve}
        details={details}
      />
    </div>
  );
}
