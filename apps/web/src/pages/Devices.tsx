import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronRight,
  Globe,
  MonitorSmartphone,
  Plus,
  QrCode,
  ShieldCheck,
  Smartphone,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, shorten } from '../lib/format';
import { useWallet } from '../state/WalletContext';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  PageHeader,
} from '../components/ui';

export default function Devices() {
  const { wallet, devices, revokeDevice, addDevice, backendOnline } = useWallet();
  const [revokeTarget, setRevokeTarget] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    if (!wallet?.walletId || !backendOnline) return;
    let cancelled = false;
    api
      .devices(wallet.walletId)
      .then((rows) => {
        if (cancelled) return;
        rows.forEach((row: any) => {
          const id = row.device_id ?? row.id;
          if (!id) return;
          addDevice({
            id,
            name: row.device_name ?? row.name ?? 'Authorized device',
            kind: 'phone',
            addedAt: row.created_at ?? new Date().toISOString(),
            lastSeen: row.last_seen_at ?? row.created_at ?? new Date().toISOString(),
            status: row.status === 'revoked' ? 'revoked' : 'active',
            current: false,
          });
        });
      })
      .catch(() => !cancelled && setSyncError('Could not sync device list from the backend. Showing local devices.'));
    return () => {
      cancelled = true;
    };
  }, [wallet?.walletId, backendOnline, addDevice]);

  if (!wallet) return null;

  const active = devices.filter((d) => d.status === 'active');
  const revoked = devices.filter((d) => d.status === 'revoked');
  const target = devices.find((d) => d.id === revokeTarget);

  async function confirmRevoke() {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await revokeDevice(revokeTarget);
      setRevokeTarget(null);
    } finally {
      setRevoking(false);
    }
  }

  return (
    <div className="animate-rise">
      <PageHeader
        title="Devices & sessions"
        subtitle="Review devices authorized to approve LIFEKEY actions, add a new device with a QR challenge, or revoke an old one."
        back="/settings"
        right={<Badge tone="brand"><ShieldCheck size={11} /> {active.length} active</Badge>}
      />

      <div className="grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-5">
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">Authorized devices</h2>
                <p className="mt-0.5 text-xs text-slate-400">Each device holds its own credential and approval capability</p>
              </div>
              <Badge tone={backendOnline ? 'success' : 'warning'}>
                {backendOnline ? 'Backend connected' : 'Local demo mode'}
              </Badge>
            </div>

            {syncError && (
              <div className="mb-4 rounded-2xl border border-amber-400/20 bg-amber-400/[0.07] px-4 py-3 text-xs text-amber-100">
                {syncError}
              </div>
            )}

            {active.length === 0 ? (
              <EmptyState
                icon={<Smartphone size={20} />}
                title="No authorized devices"
                text="Add your phone as an authenticator to approve access from other browsers."
              />
            ) : (
              <div className="space-y-3">
                {active.map((device) => (
                  <div
                    key={device.id}
                    className={`flex flex-wrap items-center gap-3.5 rounded-2xl border p-4 ${
                      device.current
                        ? 'border-brand-300/20 bg-brand-300/[0.05]'
                        : 'border-white/[0.06] bg-white/[0.02]'
                    }`}
                  >
                    <span
                      className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${
                        device.current ? 'bg-brand-300 text-ink-950' : 'bg-white/[0.06] text-slate-300'
                      }`}
                    >
                      {device.current ? <MonitorSmartphone size={20} /> : <Smartphone size={20} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-white">{device.name}</span>
                        {device.current && <Badge tone="brand">This device</Badge>}
                        <Badge tone="success">Authorized</Badge>
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        Added {formatDate(device.addedAt)} · Last seen {formatDate(device.lastSeen)}
                      </div>
                      <div className="mono mt-0.5 truncate text-[10px] text-slate-600">{device.id}</div>
                    </div>
                    {device.current ? (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand-200">
                        <CheckCircle2 size={14} /> Current device
                      </span>
                    ) : (
                      <Button variant="danger" size="sm" onClick={() => setRevokeTarget(device.id)}>
                        <Trash2 size={13} /> Revoke
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              <Link to="/device-access" className="sm:flex-1">
                <Button full>
                  <Plus size={16} /> Add another device
                </Button>
              </Link>
              <Link to="/device-access?mode=approve" className="sm:flex-1">
                <Button full variant="secondary">
                  <QrCode size={16} /> Approve a device request
                </Button>
              </Link>
            </div>
          </Card>

          {revoked.length > 0 && (
            <Card>
              <h2 className="font-display text-lg font-semibold text-white">Revoked devices</h2>
              <p className="mt-0.5 text-xs text-slate-400">These devices can no longer approve actions for this wallet.</p>
              <div className="mt-4 space-y-2">
                {revoked.map((device) => (
                  <div key={device.id} className="flex items-center gap-3 rounded-2xl border border-white/[0.04] bg-black/15 px-4 py-3 opacity-70">
                    <Smartphone size={16} className="text-slate-500" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-slate-300">{device.name}</div>
                      <div className="mono text-[10px] text-slate-600">{shorten(device.id, 14, 6)}</div>
                    </div>
                    <Badge tone="neutral">Revoked</Badge>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-5">
          <Card>
            <h2 className="font-display text-lg font-semibold text-white">Browser sessions</h2>
            <div className="mt-4 space-y-2.5">
              <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/15 bg-emerald-400/[0.05] p-3.5">
                <Globe size={17} className="text-emerald-300" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-white">This browser session</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">Active · local wallet unlocked on this device</div>
                </div>
                <Badge tone="success">Active</Badge>
              </div>
              <div className="rounded-2xl border border-white/[0.05] bg-white/[0.02] p-3.5 text-[11px] leading-relaxed text-slate-500">
                QR-authorized browser sessions are short-lived and restricted to prompting approvals on your authorized
                phone. They never receive your secret key.
              </div>
            </div>
          </Card>

          <Card>
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldCheck size={16} className="text-brand-300" /> Device security rules
            </div>
            <div className="mt-4 space-y-3">
              {[
                'Every device registers its own credential. You can revoke one without affecting the others.',
                'Adding a device requires scanning a one-time QR challenge and approving it with an already-authorized device.',
                'Revoking a device removes its authorization from the wallet smart-account rules.',
                'A QR code never contains a private key or signing secret.',
              ].map((t) => (
                <div key={t} className="flex gap-2.5 text-[11px] leading-relaxed text-slate-400">
                  <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-brand-300" /> {t}
                </div>
              ))}
            </div>
          </Card>

          <Link
            to="/settings"
            className="flex items-center justify-between rounded-3xl border border-white/[0.06] bg-white/[0.03] px-5 py-4 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.06]"
          >
            Back to security & recovery <ChevronRight size={15} />
          </Link>
        </div>
      </div>

      <Modal
        open={Boolean(revokeTarget)}
        onClose={() => (revoking ? undefined : setRevokeTarget(null))}
        title="Revoke this device?"
        subtitle="The device will no longer be authorized to approve transactions or access requests."
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-amber-400/20 bg-amber-400/[0.07] p-4 text-xs leading-relaxed text-amber-100">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" />
            <div>
              <div className="font-semibold text-amber-50">{target?.name ?? 'Device'}</div>
              <div className="mt-0.5">You can add it again later by approving a new QR challenge.</div>
            </div>
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button variant="secondary" className="flex-1" onClick={() => setRevokeTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" className="flex-1" loading={revoking} onClick={confirmRevoke}>
              <Trash2 size={15} /> Revoke device
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
