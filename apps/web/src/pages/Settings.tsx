import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronRight,
  CloudUpload,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  TriangleAlert,
  Wallet,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  downloadBackupFile,
  encryptWallet,
  generateRecoveryCode,
} from '../lib/backup';
import { formatDate, shorten } from '../lib/format';
import { assertPasskey, registerPasskey } from '../lib/passkey';
import { explorerAccountUrl } from '../lib/stellar';
import type { BackupState } from '../lib/types';
import { detectDeviceName, useWallet } from '../state/WalletContext';
import {
  Badge,
  Button,
  Card,
  CopyButton,
  ErrorNote,
  InfoNote,
  Modal,
  PageHeader,
} from '../components/ui';

export default function Settings() {
  const navigate = useNavigate();
  const {
    wallet,
    backup,
    devices,
    backendOnline,
    setBackup,
    updateWallet,
    verifyBackup,
    clearWallet,
  } = useWallet();

  const [backupBusy, setBackupBusy] = useState(false);
  const [backupModal, setBackupModal] = useState(false);
  const [shownCode, setShownCode] = useState('');
  const [savedConfirmed, setSavedConfirmed] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifySuccess, setVerifySuccess] = useState<string | null>(null);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyMessage, setPasskeyMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);

  if (!wallet) return null;

  const activeDevices = devices.filter((d) => d.status === 'active');
  const passkeyReady = Boolean(wallet.passkeyRegistered);

  async function createBackup() {
    if (!wallet) return;
    setBackupBusy(true);
    setBackupError(null);
    try {
      const code = generateRecoveryCode();
      const encrypted = await encryptWallet(
        { address: wallet.address, secret: wallet.secret, createdAt: wallet.createdAt },
        code,
      );
      const next: BackupState = { encrypted, updatedAt: new Date().toISOString() };
      setBackup(next);
      setShownCode(code);
      setSavedConfirmed(false);
      setBackupModal(true);
      setVerifySuccess(null);

      if (wallet.walletId && backendOnline) {
        api
          .saveBackup(wallet.walletId, encrypted as unknown as Record<string, unknown>, encrypted.version)
          .then(() => setBackup({ ...next, remote: true }))
          .catch(() => undefined);
      }
    } catch (err: any) {
      setBackupError(err?.message ?? 'Could not create encrypted backup.');
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleVerify() {
    setVerifyError(null);
    setVerifySuccess(null);
    if (!verifyCode.trim()) {
      setVerifyError('Enter your recovery code to verify the backup.');
      return;
    }
    setVerifyBusy(true);
    try {
      await verifyBackup(verifyCode);
      setVerifyCode('');
      setVerifySuccess('Backup verified. Your recovery code decrypts this wallet correctly.');
    } catch (err: any) {
      setVerifyError(err?.message ?? 'Backup verification failed.');
    } finally {
      setVerifyBusy(false);
    }
  }

  async function handleRegisterPasskey() {
    if (!wallet) return;
    setPasskeyBusy(true);
    setPasskeyMessage(null);
    try {
      const result = await registerPasskey({
        walletId: wallet.walletId,
        address: wallet.address,
        deviceName: detectDeviceName(),
      });
      updateWallet({
        passkeyCredentialId: result.credentialId,
        passkeyRegistered: true,
        deviceId: result.deviceId ?? wallet.deviceId,
      });
      setPasskeyMessage({ ok: true, text: 'Passkey registered. Future approvals will use your device biometrics.' });
    } catch (err: any) {
      setPasskeyMessage({
        ok: false,
        text: err?.name === 'NotAllowedError' ? 'Passkey prompt was cancelled.' : err?.message ?? 'Passkey registration failed.',
      });
    } finally {
      setPasskeyBusy(false);
    }
  }

  async function handleTestPasskey() {
    setPasskeyBusy(true);
    setPasskeyMessage(null);
    try {
      await assertPasskey({
        walletId: wallet?.walletId,
        credentialId: wallet?.passkeyCredentialId,
        remoteRegistered: wallet?.passkeyRegistered,
      });
      setPasskeyMessage({ ok: true, text: 'Biometric approval verified on this device.' });
    } catch (err: any) {
      setPasskeyMessage({
        ok: false,
        text: err?.name === 'NotAllowedError' ? 'Biometric prompt was cancelled.' : err?.message ?? 'Passkey verification failed.',
      });
    } finally {
      setPasskeyBusy(false);
    }
  }

  return (
    <div className="animate-rise">
      <PageHeader
        title="Settings"
        subtitle="Security, recovery, devices and wallet preferences."
        right={
          <Badge tone={wallet.passkeyRegistered ? 'success' : 'warning'}>
            <ShieldCheck size={11} /> {wallet.passkeyRegistered ? 'Passkey protected' : 'Demo mode'}
          </Badge>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1.3fr_0.7fr]">
        <div className="space-y-5">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">Security</h2>
                <p className="mt-0.5 text-xs text-slate-400">Biometric authentication and passkey status</p>
              </div>
              <Fingerprint size={20} className="text-brand-300" />
            </div>

            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-white/[0.05] bg-white/[0.02] p-4">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-300/10 text-brand-200">
                  <Fingerprint size={21} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    Passkey / biometric approval
                    <Badge tone={passkeyReady ? 'success' : 'warning'}>{passkeyReady ? 'Registered' : 'Not registered'}</Badge>
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {passkeyReady
                      ? 'Your device credential is required to approve transactions.'
                      : 'Transactions will use the clearly-labelled demo approval fallback.'}
                  </div>
                </div>
              </div>

              {passkeyMessage && (
                <div
                  className={`rounded-2xl border px-4 py-3 text-xs leading-relaxed ${
                    passkeyMessage.ok
                      ? 'border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-200'
                      : 'border-amber-400/20 bg-amber-400/[0.07] text-amber-100'
                  }`}
                >
                  {passkeyMessage.text}
                </div>
              )}

              <div className="flex flex-col gap-2.5 sm:flex-row">
                {passkeyReady ? (
                  <Button variant="secondary" loading={passkeyBusy} onClick={handleTestPasskey}>
                    <Fingerprint size={16} /> Test biometric approval
                  </Button>
                ) : (
                  <Button loading={passkeyBusy} onClick={handleRegisterPasskey}>
                    <Fingerprint size={16} /> Register passkey
                  </Button>
                )}
                <div className="flex items-center gap-2 rounded-2xl border border-white/[0.05] bg-white/[0.02] px-4 py-2.5 text-[11px] leading-relaxed text-slate-500">
                  <Lock size={14} className="shrink-0 text-brand-300/80" />
                  Biometrics unlock a device credential; your face/fingerprint is never stored or sent.
                </div>
              </div>
            </div>
          </Card>

          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">Encrypted backup & recovery</h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Automatic AES-GCM encrypted backup with a recovery code only you hold
                </p>
              </div>
              <CloudUpload size={20} className="text-mint-300" />
            </div>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/[0.05] bg-white/[0.02] p-3.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Backup status</div>
                <div className="mt-1.5 flex items-center gap-2 text-sm font-semibold text-white">
                  <span className={`h-2 w-2 rounded-full ${backup ? 'bg-emerald-300' : 'bg-slate-600'}`} />
                  {backup ? 'Encrypted backup created' : 'No backup yet'}
                </div>
                {backup && (
                  <div className="mt-1 text-[11px] text-slate-500">
                    Updated {formatDate(backup.updatedAt)}
                    {backup.remote ? ' · synced to backend' : ' · stored on this device'}
                  </div>
                )}
              </div>
              <div className="rounded-2xl border border-white/[0.05] bg-white/[0.02] p-3.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Last verification</div>
                <div className="mt-1.5 flex items-center gap-2 text-sm font-semibold text-white">
                  <span className={`h-2 w-2 rounded-full ${backup?.verifiedAt ? 'bg-emerald-300' : 'bg-slate-600'}`} />
                  {backup?.verifiedAt ? 'Verified' : 'Not verified yet'}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {backup?.verifiedAt ? formatDate(backup.verifiedAt) : 'Verify that your recovery code decrypts the backup'}
                </div>
              </div>
            </div>

            {backupError && <div className="mt-4"><ErrorNote>{backupError}</ErrorNote></div>}

            <div className="mt-4 flex flex-wrap gap-2.5">
              <Button loading={backupBusy} onClick={createBackup}>
                <CloudUpload size={16} /> {backup ? 'Create a new backup' : 'Create encrypted backup'}
              </Button>
              {backup && (
                <Button variant="secondary" onClick={() => downloadBackupFile(backup.encrypted, wallet.address)}>
                  <Download size={16} /> Download backup file
                </Button>
              )}
            </div>

            {backup && (
              <div className="mt-5 rounded-2xl border border-white/[0.06] bg-black/20 p-4">
                <div className="text-xs font-semibold text-white">Verify your recovery code</div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  Enter the recovery code you saved to confirm it decrypts this backup. The code stays in your browser
                  and is never transmitted.
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    value={verifyCode}
                    onChange={(e) => {
                      setVerifyCode(e.target.value);
                      setVerifyError(null);
                      setVerifySuccess(null);
                    }}
                    placeholder="LIFE-XXXX-XXXX-XXXX-XXXX-XXXX"
                    spellCheck={false}
                    autoComplete="off"
                    className="field mono flex-1 uppercase"
                  />
                  <Button variant="secondary" loading={verifyBusy} onClick={handleVerify}>
                    <RefreshCw size={15} /> Verify
                  </Button>
                </div>
                {verifyError && <div className="mt-3"><ErrorNote>{verifyError}</ErrorNote></div>}
                {verifySuccess && (
                  <div className="mt-3 flex items-center gap-2 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.07] px-4 py-3 text-xs text-emerald-200">
                    <CheckCircle2 size={15} /> {verifySuccess}
                  </div>
                )}
              </div>
            )}
          </Card>

          <Card>
            <h2 className="font-display text-lg font-semibold text-white">Recovery procedure & device replacement</h2>
            <div className="mt-4 space-y-3">
              {[
                ['1', 'Create and save your backup', 'Settings → Create encrypted backup. Save the backup file and the LIFE-… recovery code somewhere separate and safe.'],
                ['2', 'Verify before you need it', 'Use “Verify your recovery code” above to prove the backup decrypts correctly while your device is still available.'],
                ['3', 'Restore on a new device', 'Open LIFEKEY on the new device → Access existing wallet → Backup file. Upload the JSON and enter the recovery code.'],
                ['4', 'Re-register the new device', 'After restoring, register a fresh passkey on the new device and revoke the old device from Devices.'],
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
            <div className="mt-4">
              <InfoNote>
                Recovery limitation: if every authorized device and the recovery code are lost, recovery cannot be
                guaranteed. LIFEKEY's backend only ever stores encrypted backup material and cannot spend funds.
              </InfoNote>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">Wallet</h2>
              <Wallet size={18} className="text-brand-300" />
            </div>
            <div className="mt-4 space-y-2.5 text-xs">
              <div className="rounded-2xl border border-white/[0.05] bg-white/[0.02] p-3.5">
                <div className="label mb-1">Public address</div>
                <div className="mono break-all text-[11px] leading-relaxed text-slate-200">{wallet.address}</div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <CopyButton value={wallet.address} />
                  <a href={explorerAccountUrl(wallet.address)} target="_blank" rel="noreferrer">
                    <Button size="sm" variant="secondary" className="h-7 px-2.5 text-[11px]">
                      Explorer <ExternalLink size={11} />
                    </Button>
                  </a>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3.5 py-2.5">
                <span className="text-slate-500">Network</span>
                <span className="font-semibold text-slate-200">Stellar Testnet</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3.5 py-2.5">
                <span className="text-slate-500">Created</span>
                <span className="font-semibold text-slate-200">{formatDate(wallet.createdAt)}</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3.5 py-2.5">
                <span className="text-slate-500">Backend</span>
                <span className={`font-semibold ${backendOnline ? 'text-emerald-300' : 'text-amber-200'}`}>
                  {backendOnline ? 'Connected' : backendOnline === false ? 'Offline · local mode' : 'Checking…'}
                </span>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-white/[0.06] bg-black/20 p-3.5">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-white">Device secret key</div>
                <button
                  onClick={() => setShowSecret((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 hover:text-white"
                >
                  {showSecret ? <EyeOff size={13} /> : <Eye size={13} />} {showSecret ? 'Hide' : 'Reveal'}
                </button>
              </div>
              <div className="mono mt-2 break-all rounded-xl bg-black/30 px-3 py-2.5 text-[10px] leading-relaxed text-slate-400">
                {showSecret ? wallet.secret : '••••••••••••••••••••••••••••••••••••••••••••••••••••••••••••'}
              </div>
              {showSecret && (
                <div className="mt-2.5 space-y-2">
                  <CopyButton value={wallet.secret} label="Copy secret key" />
                  <div className="flex items-start gap-2 text-[10px] leading-relaxed text-amber-200/80">
                    <TriangleAlert size={12} className="mt-0.5 shrink-0" />
                    Testnet-only key. Anyone with this key controls the testnet account. Never use a real wallet key here.
                  </div>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">Devices & sessions</h2>
              <Smartphone size={18} className="text-mint-300" />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              {activeDevices.length} authorized device{activeDevices.length === 1 ? '' : 's'} · review active browser
              sessions and revoke old devices.
            </p>
            <div className="mt-3 space-y-2">
              {devices.slice(0, 3).map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.03] px-3.5 py-2.5 text-xs">
                  <span className="truncate font-semibold text-slate-200">{d.name}</span>
                  <Badge tone={d.status === 'active' ? 'success' : 'neutral'}>{d.current ? 'This device' : d.status}</Badge>
                </div>
              ))}
            </div>
            <div className="mt-4 grid gap-2">
              <Link to="/devices">
                <Button full variant="secondary">
                  Manage devices <ChevronRight size={15} />
                </Button>
              </Link>
              <Link to="/device-access">
                <Button full variant="ghost" className="border border-white/[0.06]">
                  QR cross-device access
                </Button>
              </Link>
            </div>
          </Card>

          <Card className="border-red-400/10">
            <h2 className="font-display text-lg font-semibold text-white">Remove wallet from this device</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              This clears LIFEKEY from this browser. Make sure you have your encrypted backup and recovery code first.
            </p>
            <Button variant="danger" full className="mt-4" onClick={() => setRemoveOpen(true)}>
              <Trash2 size={15} /> Remove from this device
            </Button>
          </Card>
        </div>
      </div>

      <Modal
        open={backupModal}
        onClose={() => setBackupModal(false)}
        title="Save your recovery kit"
        subtitle="This recovery code is shown once. LIFEKEY does not store it and cannot recover it for you."
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-brand-300/25 bg-brand-300/[0.07] p-4">
            <div className="label mb-2">Recovery code</div>
            <div className="mono break-all text-center text-base font-bold leading-relaxed tracking-wide text-brand-100">
              {shownCode}
            </div>
            <div className="mt-3 flex justify-center">
              <CopyButton value={shownCode} label="Copy recovery code" size="md" />
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-black/20 p-4 text-xs leading-relaxed text-slate-400">
            Your encrypted backup file is ready. The file is useless without this recovery code, and the code is useless
            without the file. Store them separately.
          </div>

          {backup && (
            <Button variant="secondary" full onClick={() => downloadBackupFile(backup.encrypted, wallet.address)}>
              <Download size={16} /> Download encrypted backup JSON
            </Button>
          )}

          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-white/[0.06] bg-black/20 p-4 text-xs leading-relaxed text-slate-300">
            <input
              type="checkbox"
              checked={savedConfirmed}
              onChange={(e) => setSavedConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#c6ff4a]"
            />
            I have saved my recovery code and downloaded my encrypted backup file somewhere safe.
          </label>

          <Button full size="lg" disabled={!savedConfirmed} onClick={() => setBackupModal(false)}>
            Done
          </Button>
        </div>
      </Modal>

      <Modal
        open={removeOpen}
        onClose={() => setRemoveOpen(false)}
        title="Remove wallet from this device?"
        subtitle="You will need your encrypted backup and recovery code to restore access later."
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.07] p-4 text-xs leading-relaxed text-amber-100">
            {backup
              ? 'An encrypted backup exists. Make sure you have both the backup file and the recovery code before continuing.'
              : 'No encrypted backup exists yet. If you remove this wallet now, you will lose access to this testnet account unless you export the secret key first.'}
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button variant="secondary" className="flex-1" onClick={() => setRemoveOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              onClick={() => {
                clearWallet();
                navigate('/');
              }}
            >
              <Trash2 size={15} /> Remove wallet
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
