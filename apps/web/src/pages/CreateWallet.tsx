import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  Fingerprint,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import { api } from '../lib/api';
import { passkeySupport, registerPasskey } from '../lib/passkey';
import { explorerAccountUrl, fundWithFriendbot, generateWallet } from '../lib/stellar';
import type { Wallet } from '../lib/types';
import { detectDeviceName, useWallet } from '../state/WalletContext';
import { Logo } from '../components/Shell';
import { Badge, Button, CopyButton, ErrorNote, InfoNote } from '../components/ui';

type Step = 0 | 1 | 2;

export default function CreateWallet() {
  const navigate = useNavigate();
  const { wallet: existingWallet, setWallet, refreshAccount, backendOnline } = useWallet();
  const [step, setStep] = useState<Step>(0);
  const [wallet, setLocalWallet] = useState<Wallet | null>(null);
  const [deviceName] = useState(detectDeviceName());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [funded, setFunded] = useState<boolean | null>(null);
  const [fundError, setFundError] = useState<string | null>(null);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyError, setPasskeyError] = useState<string | null>(null);
  const [passkeyDone, setPasskeyDone] = useState(false);
  const [skippedPasskey, setSkippedPasskey] = useState(false);
  const [support, setSupport] = useState<{ supported: boolean; platform: boolean } | null>(null);
  const [backendNote, setBackendNote] = useState<string | null>(null);

  useEffect(() => {
    passkeySupport().then(setSupport);
  }, []);

  async function createCredentialAndAccount() {
    setBusy(true);
    setError(null);
    setFundError(null);
    setFunded(null);
    setBackendNote(null);
    try {
      const pair = generateWallet();
      const deviceId = `local-device-${Date.now()}`;
      let next: Wallet = {
        address: pair.address,
        secret: pair.secret,
        createdAt: new Date().toISOString(),
        deviceId,
        deviceName,
      };

      try {
        await fundWithFriendbot(pair.address);
        setFunded(true);
      } catch (err: any) {
        setFunded(false);
        setFundError(err?.message ?? 'Friendbot funding failed. You can retry from the dashboard.');
      }

      if (backendOnline) {
        try {
          const record = await api.createWallet(pair.address);
          next = { ...next, walletId: record.wallet_id };
        } catch (err: any) {
          setBackendNote('The coordination backend is reachable but wallet registration failed. Continuing with local state.');
        }
      } else if (backendOnline === false) {
        setBackendNote('Coordination backend is offline — wallet and passkey will be stored on this device.');
      }

      setLocalWallet(next);
      setWallet(next);
      setStep(1);
    } catch (err: any) {
      setError(err?.message ?? 'Could not create wallet credentials.');
    } finally {
      setBusy(false);
    }
  }

  async function retryFunding() {
    if (!wallet) return;
    setBusy(true);
    setFundError(null);
    try {
      await fundWithFriendbot(wallet.address);
      setFunded(true);
      refreshAccount();
    } catch (err: any) {
      setFunded(false);
      setFundError(err?.message ?? 'Friendbot funding failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRegisterPasskey() {
    if (!wallet) return;
    setPasskeyBusy(true);
    setPasskeyError(null);
    try {
      const result = await registerPasskey({
        walletId: wallet.walletId,
        address: wallet.address,
        deviceName,
      });
      const updated: Wallet = {
        ...wallet,
        passkeyCredentialId: result.credentialId,
        passkeyRegistered: true,
        deviceId: result.deviceId ?? wallet.deviceId,
        walletId: wallet.walletId,
      };
      setLocalWallet(updated);
      setWallet(updated);
      setPasskeyDone(true);
      setStep(2);
    } catch (err: any) {
      const message =
        err?.name === 'NotAllowedError'
          ? 'Passkey prompt was cancelled or timed out. You can try again, or continue in demo mode.'
          : err?.message ?? 'Passkey registration is not available on this device.';
      setPasskeyError(message);
    } finally {
      setPasskeyBusy(false);
    }
  }

  function skipPasskey() {
    setSkippedPasskey(true);
    setStep(2);
  }

  const steps = [
    { title: 'Generate credentials', text: 'Cryptographic keys and a Stellar Testnet account' },
    { title: 'Register a passkey', text: 'Bind approval to your device biometrics' },
    { title: 'Wallet ready', text: 'Your public address is your payment identifier' },
  ];

  return (
    <div className="relative min-h-dvh px-5 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center justify-between">
          <Link to="/">
            <Logo />
          </Link>
          <Badge tone="brand">TESTNET</Badge>
        </div>

        <div className="mt-10 text-center">
          <Badge tone="brand" className="mb-4">
            <Sparkles size={12} /> Wallet onboarding
          </Badge>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Create your LIFEKEY
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-400">
            No email. No phone number. No seed phrase to write down.
          </p>
        </div>

        <div className="mt-8 flex items-center justify-center gap-2">
          {steps.map((s, i) => (
            <div key={s.title} className="flex items-center gap-2">
              <div
                className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition ${
                  i < step
                    ? 'border-brand-300/30 bg-brand-300/10 text-brand-200'
                    : i === step
                      ? 'border-brand-300/60 bg-brand-300 text-ink-950'
                      : 'border-white/[0.07] bg-white/[0.03] text-slate-500'
                }`}
              >
                {i < step ? <Check size={12} /> : i === step ? <Circle size={12} /> : <span>{i + 1}</span>}
                <span className="hidden sm:inline">{s.title}</span>
                <span className="sm:hidden">{i + 1}</span>
              </div>
              {i < steps.length - 1 && <div className="h-px w-4 bg-white/10 sm:w-8" />}
            </div>
          ))}
        </div>

        <div className="card animate-rise mt-6 p-6 sm:p-8">
          {step === 0 && (
            <div>
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-300/10 text-brand-200">
                <KeyRound size={24} />
              </div>
              <h2 className="font-display mt-4 text-xl font-semibold text-white">Step 1 · Generate credentials</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                LIFEKEY generates a new Stellar key pair locally on this device and funds the account from Stellar
                Testnet Friendbot so you can try payments immediately.
              </p>

              {existingWallet && (
                <div className="mt-5">
                  <InfoNote>
                    You already have a wallet on this device ({existingWallet.address.slice(0, 6)}…
                    {existingWallet.address.slice(-4)}). Creating a new one will replace it in this browser. Your
                    previous testnet account still exists on-chain.
                  </InfoNote>
                </div>
              )}

              {error && (
                <div className="mt-4">
                  <ErrorNote>{error}</ErrorNote>
                </div>
              )}

              <div className="mt-6 space-y-2.5">
                {[
                  'Cryptographic key pair generated inside your browser',
                  'Stellar Testnet account funded by Friendbot',
                  'Smart-account authorization policy prepared for passkeys',
                  'No personal information collected',
                ].map((t) => (
                  <div key={t} className="flex items-center gap-2.5 text-sm text-slate-300">
                    <CheckCircle2 size={16} className="shrink-0 text-brand-300" /> {t}
                  </div>
                ))}
              </div>

              <Button full size="lg" className="mt-7" loading={busy} onClick={createCredentialAndAccount}>
                {busy ? 'Generating wallet…' : 'Generate my wallet'} {!busy && <ArrowRight size={18} />}
              </Button>
            </div>
          )}

          {step === 1 && wallet && (
            <div>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-300/10 text-brand-200">
                    <Fingerprint size={24} />
                  </div>
                  <h2 className="font-display mt-4 text-xl font-semibold text-white">Step 2 · Register a passkey</h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">
                    Use your device biometrics to protect transaction approvals. Your fingerprint or face never leaves
                    your device and is never stored by LIFEKEY.
                  </p>
                </div>
                <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                  Account generated
                </span>
              </div>

              <div className="mt-5 rounded-2xl border border-white/[0.06] bg-black/20 p-4">
                <div className="label">Your new wallet address</div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="mono break-all text-sm text-slate-200">{wallet.address}</span>
                  <CopyButton value={wallet.address} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {funded === true && (
                    <Badge tone="success">
                      <CheckCircle2 size={11} /> Funded on Testnet
                    </Badge>
                  )}
                  {funded === false && (
                    <Badge tone="warning">
                      <TriangleAlert size={11} /> Friendbot pending
                    </Badge>
                  )}
                  {backendNote && <span className="text-[11px] text-slate-500">{backendNote}</span>}
                </div>
                {fundError && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-amber-200">
                    {fundError}
                    <Button size="sm" variant="secondary" loading={busy} onClick={retryFunding}>
                      <RefreshCw size={13} /> Retry funding
                    </Button>
                  </div>
                )}
              </div>

              {support && (
                <div className="mt-4">
                  <InfoNote>
                    {support.platform
                      ? 'A platform authenticator (Face ID, Touch ID, Windows Hello or Android biometrics) is available on this device.'
                      : 'No platform biometric authenticator was detected. You can still try a security key, or continue in clearly-labelled demo mode.'}
                  </InfoNote>
                </div>
              )}

              {passkeyError && (
                <div className="mt-4 space-y-3">
                  <ErrorNote>{passkeyError}</ErrorNote>
                  <Button variant="secondary" full onClick={skipPasskey}>
                    Continue without a passkey (demo mode)
                  </Button>
                </div>
              )}

              <Button full size="lg" className="mt-6" loading={passkeyBusy} onClick={handleRegisterPasskey}>
                {passkeyBusy ? 'Waiting for your device…' : 'Register passkey with biometrics'}
                {!passkeyBusy && <Fingerprint size={18} />}
              </Button>
              {!passkeyError && (
                <button
                  onClick={skipPasskey}
                  className="mt-3 w-full text-center text-xs font-semibold text-slate-500 transition hover:text-slate-300"
                >
                  Skip for now — I'll use demo approval
                </button>
              )}
            </div>
          )}

          {step === 2 && wallet && (
            <div>
              <div className="flex flex-col items-center text-center">
                <div className="grid h-16 w-16 place-items-center rounded-3xl bg-gradient-to-br from-brand-200 to-mint-400 text-ink-950 shadow-[0_16px_40px_-14px_rgba(198,255,74,0.7)]">
                  <ShieldCheck size={30} />
                </div>
                <h2 className="font-display mt-4 text-2xl font-semibold text-white">Your wallet is live</h2>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-400">
                  This address is your payment identifier. Share it to receive XLM or testnet USDC.
                </p>
              </div>

              <div className="mt-6 rounded-3xl border border-brand-300/15 bg-gradient-to-br from-brand-300/[0.08] to-mint-400/[0.04] p-5">
                <div className="label">Wallet address</div>
                <div className="mono break-all text-sm leading-relaxed text-white">{wallet.address}</div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <CopyButton value={wallet.address} size="md" />
                  <a href={explorerAccountUrl(wallet.address)} target="_blank" rel="noreferrer">
                    <Button variant="secondary" size="sm" className="h-[38px]">
                      View on explorer
                    </Button>
                  </a>
                </div>
              </div>

              <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                <div className="flex items-center gap-2.5 rounded-2xl border border-white/[0.06] bg-black/20 px-4 py-3 text-xs text-slate-300">
                  {passkeyDone ? (
                    <CheckCircle2 size={16} className="text-emerald-300" />
                  ) : (
                    <TriangleAlert size={16} className="text-amber-300" />
                  )}
                  {passkeyDone ? 'Passkey registered' : skippedPasskey ? 'Passkey skipped (demo mode)' : 'Passkey not registered'}
                </div>
                <div className="flex items-center gap-2.5 rounded-2xl border border-white/[0.06] bg-black/20 px-4 py-3 text-xs text-slate-300">
                  {funded ? (
                    <CheckCircle2 size={16} className="text-emerald-300" />
                  ) : (
                    <TriangleAlert size={16} className="text-amber-300" />
                  )}
                  {funded ? 'Funded on Stellar Testnet' : 'Funding pending — retry from Home'}
                </div>
              </div>

              <InfoNote>
                <strong className="font-semibold text-sky-100">Testnet demo notice:</strong> this build runs on Stellar
                Testnet. XLM and USDC here have no real-world value. Do not send real funds to this address.
              </InfoNote>

              <Button full size="lg" className="mt-6" onClick={() => navigate('/home')}>
                Open my wallet <ArrowRight size={18} />
              </Button>
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-500">
          {busy || passkeyBusy ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
          Self-custody: your secret stays in this browser and is never sent to LIFEKEY servers.
        </div>
      </div>
    </div>
  );
}
