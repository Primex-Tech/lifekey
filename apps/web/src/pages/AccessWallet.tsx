import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileJson,
  Fingerprint,
  KeyRound,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { decryptWallet } from '../lib/backup';
import { assertPasskey } from '../lib/passkey';
import { isValidSecret, walletFromSecret } from '../lib/stellar';
import type { EncryptedBackup } from '../lib/types';
import { detectDeviceName, useWallet } from '../state/WalletContext';
import { Logo } from '../components/Shell';
import { Badge, Button, ErrorNote, InfoNote } from '../components/ui';

type Tab = 'secret' | 'passkey' | 'backup';

export default function AccessWallet() {
  const navigate = useNavigate();
  const { wallet, setWallet } = useWallet();
  const [tab, setTab] = useState<Tab>('secret');
  const [secret, setSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [backupText, setBackupText] = useState('');
  const [backupName, setBackupName] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  function importSecret() {
    setError(null);
    const value = secret.trim();
    if (!isValidSecret(value)) {
      setError('That does not look like a valid Stellar secret key. It should start with "S" and be 56 characters long.');
      return;
    }
    try {
      const pair = walletFromSecret(value);
      const sameWallet = wallet?.address === pair.address;
      setWallet({
        address: pair.address,
        secret: pair.secret,
        createdAt: sameWallet && wallet ? wallet.createdAt : new Date().toISOString(),
        walletId: sameWallet ? wallet?.walletId : undefined,
        deviceId: `local-device-${Date.now()}`,
        deviceName: detectDeviceName(),
        passkeyCredentialId: sameWallet ? wallet?.passkeyCredentialId : undefined,
        passkeyRegistered: sameWallet ? wallet?.passkeyRegistered : false,
      });
      navigate('/home');
    } catch {
      setError('Could not import this secret key.');
    }
  }

  async function unlockWithPasskey() {
    setError(null);
    if (!wallet) {
      setError('No wallet is stored on this device. Passkeys are device-bound, so use your encrypted backup and recovery code to restore access here.');
      return;
    }
    setBusy(true);
    try {
      await assertPasskey({
        walletId: wallet.walletId,
        credentialId: wallet.passkeyCredentialId,
        remoteRegistered: wallet.passkeyRegistered,
      });
      navigate('/home');
    } catch (err: any) {
      setError(err?.name === 'NotAllowedError' ? 'Biometric prompt was cancelled.' : err?.message ?? 'Passkey verification failed on this device.');
    } finally {
      setBusy(false);
    }
  }

  function onFile(file: File | null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setBackupText(String(reader.result ?? ''));
      setBackupName(file.name);
      setError(null);
    };
    reader.readAsText(file);
  }

  async function restoreBackup() {
    setError(null);
    let parsed: EncryptedBackup;
    try {
      parsed = JSON.parse(backupText);
      if (!parsed.ciphertext || !parsed.salt || !parsed.iv) throw new Error('missing fields');
    } catch {
      setError('Upload a valid LIFEKEY backup JSON file first.');
      return;
    }
    if (!recoveryCode.trim()) {
      setError('Enter the recovery code that was shown when the backup was created.');
      return;
    }
    setBusy(true);
    try {
      const payload = await decryptWallet(parsed, recoveryCode);
      const pair = walletFromSecret(payload.secret);
      if (pair.address !== payload.address) throw new Error('Backup contents do not match.');
      setWallet({
        address: pair.address,
        secret: pair.secret,
        createdAt: payload.createdAt ?? new Date().toISOString(),
        deviceId: `local-device-${Date.now()}`,
        deviceName: detectDeviceName(),
        backupAt: parsed.createdAt,
      });
      navigate('/home');
    } catch (err: any) {
      setError(err?.message ?? 'Could not restore wallet from backup.');
    } finally {
      setBusy(false);
    }
  }

  const tabs: Array<{ id: Tab; label: string; icon: typeof KeyRound }> = [
    { id: 'secret', label: 'Secret key', icon: KeyRound },
    { id: 'passkey', label: 'Passkey', icon: Fingerprint },
    { id: 'backup', label: 'Backup file', icon: Upload },
  ];

  return (
    <div className="relative min-h-dvh px-5 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-xl">
        <div className="flex items-center justify-between">
          <Link to="/">
            <Logo />
          </Link>
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-400 hover:text-white">
            <ArrowLeft size={15} /> Back
          </Link>
        </div>

        <div className="mt-10">
          <Badge tone="brand" className="mb-4">
            <ShieldCheck size={12} /> Restore access
          </Badge>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-white">Access your wallet</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Unlock the wallet stored on this device, import a testnet secret key, or restore from an encrypted backup.
          </p>
        </div>

        <div className="card mt-7 p-5 sm:p-7">
          <div className="mb-6 grid grid-cols-3 gap-1.5 rounded-2xl border border-white/[0.06] bg-black/20 p-1.5">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => {
                  setTab(id);
                  setError(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-semibold transition ${
                  tab === id ? 'bg-brand-300 text-ink-950' : 'text-slate-400 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>

          {tab === 'secret' && (
            <div className="space-y-4">
              <div>
                <label className="label" htmlFor="secret-key">
                  Stellar secret key
                </label>
                <div className="relative">
                  <textarea
                    id="secret-key"
                    value={secret}
                    onChange={(e) => setSecret(e.target.value)}
                    placeholder="S…"
                    rows={3}
                    spellCheck={false}
                    autoComplete="off"
                    className={`field mono resize-none pr-12 text-[13px] ${showSecret ? '' : '[-webkit-text-security:disc]'}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((v) => !v)}
                    className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-lg bg-white/[0.05] text-slate-400 hover:text-white"
                    aria-label={showSecret ? 'Hide secret key' : 'Show secret key'}
                  >
                    {showSecret ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  Only use a throwaway Stellar Testnet key. Never paste a mainnet secret into a hackathon demo.
                </p>
              </div>
              {error && <ErrorNote>{error}</ErrorNote>}
              <Button full size="lg" onClick={importSecret}>
                Import wallet <ArrowRight size={18} />
              </Button>
            </div>
          )}

          {tab === 'passkey' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/[0.06] bg-black/20 p-4">
                <div className="flex items-center gap-3">
                  <div className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-300/10 text-brand-200">
                    <Fingerprint size={22} />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {wallet ? 'Wallet found on this device' : 'No wallet stored on this device'}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      {wallet
                        ? wallet.passkeyRegistered
                          ? 'Your registered passkey can unlock this wallet.'
                          : 'This wallet was created in demo mode without a passkey.'
                        : 'Passkeys are bound to the device that created them.'}
                    </div>
                  </div>
                </div>
                {wallet && (
                  <div className="mono mt-3 truncate rounded-xl bg-white/[0.04] px-3 py-2 text-[11px] text-slate-400">
                    {wallet.address}
                  </div>
                )}
              </div>
              {error && <ErrorNote>{error}</ErrorNote>}
              <Button full size="lg" loading={busy} disabled={!wallet?.passkeyRegistered} onClick={unlockWithPasskey}>
                <Fingerprint size={18} /> Unlock with passkey
              </Button>
              {!wallet?.passkeyRegistered && (
                <InfoNote>
                  To access this wallet on a new device, upload your encrypted LIFEKEY backup and enter the recovery code
                  on the Backup file tab.
                </InfoNote>
              )}
            </div>
          )}

          {tab === 'backup' && (
            <div className="space-y-4">
              <div>
                <label className="label">Encrypted backup file</label>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => onFile(e.target.files?.[0] ?? null)}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-white/[0.12] bg-black/20 px-4 py-5 text-left transition hover:border-brand-300/40 hover:bg-brand-300/[0.04]"
                >
                  <span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand-300/10 text-brand-200">
                    {backupText ? <FileJson size={19} /> : <Upload size={19} />}
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-white">
                      {backupName || 'Choose lifekey-backup.json'}
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      Only encrypted ciphertext — never your raw key
                    </span>
                  </span>
                </button>
              </div>
              <div>
                <label className="label" htmlFor="recovery-code">
                  Recovery code
                </label>
                <input
                  id="recovery-code"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  placeholder="LIFE-XXXX-XXXX-XXXX-XXXX-XXXX"
                  autoComplete="off"
                  spellCheck={false}
                  className="field mono uppercase"
                />
              </div>
              {error && <ErrorNote>{error}</ErrorNote>}
              <Button full size="lg" loading={busy} onClick={restoreBackup}>
                <CheckCircle2 size={18} /> Decrypt and restore wallet
              </Button>
              <InfoNote>
                Decryption happens locally in your browser. The recovery code is never sent anywhere.
              </InfoNote>
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-slate-500">
          New to LIFEKEY?{' '}
          <Link to="/create" className="font-semibold text-brand-200 hover:text-brand-100">
            Create a wallet
          </Link>
        </p>
      </div>
    </div>
  );
}
