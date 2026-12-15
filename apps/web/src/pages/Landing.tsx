import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Fingerprint,
  Globe,
  KeyRound,
  Lock,
  QrCode,
  ScanFace,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Zap,
} from 'lucide-react';
import { Logo } from '../components/Shell';
import { Badge, Button } from '../components/ui';

const FEATURES = [
  {
    icon: KeyRound,
    title: 'No seed phrases to memorise',
    text: 'Your wallet is protected by device-bound passkeys instead of 24 words on a piece of paper.',
  },
  {
    icon: Fingerprint,
    title: 'Biometric transaction approval',
    text: 'Every payment shows the exact recipient, asset and amount before your fingerprint or face unlocks signing.',
  },
  {
    icon: QrCode,
    title: 'Use it from any device',
    text: 'Scan a short-lived QR challenge with your authorized phone to open a restricted browser session.',
  },
  {
    icon: Globe,
    title: 'Global payments on Stellar',
    text: 'Send XLM and testnet stablecoins in seconds for a fraction of a cent, settled on Stellar Testnet.',
  },
];

export default function Landing() {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none absolute -left-40 top-[-180px] h-[480px] w-[480px] rounded-full bg-brand-300/10 blur-[110px]" />
      <div className="pointer-events-none absolute right-[-160px] top-40 h-[420px] w-[420px] rounded-full bg-mint-400/10 blur-[120px]" />

      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-6 sm:px-8">
        <Logo />
        <div className="flex items-center gap-3">
          <Badge tone="brand" className="hidden sm:inline-flex">
            <Sparkles size={11} /> Stellar Hackathon Build
          </Badge>
          <Link to="/access" className="text-sm font-semibold text-slate-300 transition hover:text-white">
            Access wallet
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-5 pb-20 sm:px-8">
        <section className="grid items-center gap-12 py-10 lg:grid-cols-[1.05fr_0.95fr] lg:py-16">
          <div className="animate-rise">
            <Badge tone="brand" className="mb-6">
              <ShieldCheck size={12} /> Self-custody · Passkeys · Stellar Testnet
            </Badge>
            <h1 className="font-display text-[42px] font-bold leading-[1.02] tracking-[-0.03em] text-white sm:text-6xl lg:text-[68px]">
              Your money.
              <br />
              Your control.
              <br />
              <span className="bg-gradient-to-r from-brand-200 via-brand-300 to-mint-400 bg-clip-text text-transparent">
                Everywhere.
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-400 sm:text-lg">
              LIFEKEY is a self-custody wallet that removes the seed phrase and the wallet password from your way.
              Create a wallet, receive money, pay merchants and approve every payment with your biometrics.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to="/create">
                <Button size="lg" full className="sm:w-auto">
                  Create a new wallet <ArrowRight size={18} />
                </Button>
              </Link>
              <Link to="/access">
                <Button size="lg" variant="secondary" full className="sm:w-auto">
                  Access existing wallet
                </Button>
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-brand-300" /> No email or phone required
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-brand-300" /> No mandatory identity form
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-brand-300" /> Testnet assets only
              </span>
            </div>
          </div>

          <div className="animate-rise relative mx-auto w-full max-w-[400px] [animation-delay:120ms]">
            <div className="animate-pulse-slow absolute -inset-8 rounded-[48px] bg-gradient-to-br from-brand-300/15 via-transparent to-mint-400/15 blur-2xl" />
            <div className="glass-strong relative overflow-hidden rounded-[36px] p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                  <span className="grid h-8 w-8 place-items-center rounded-xl bg-brand-300 text-ink-950">
                    <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none">
                      <circle cx="12.5" cy="15.5" r="5" stroke="currentColor" strokeWidth="2.4" />
                      <path d="M17.5 15.5H27v3h-3v2.6h-3.2V18.5h-3.3z" fill="currentColor" />
                    </svg>
                  </span>
                  LIFEKEY
                </div>
                <Badge tone="brand">TESTNET</Badge>
              </div>

              <div className="mt-7">
                <div className="text-xs font-medium uppercase tracking-[0.16em] text-slate-500">Total balance</div>
                <div className="mt-2 flex items-end gap-2">
                  <span className="font-display text-[40px] font-bold leading-none tracking-tight text-white">1,248.60</span>
                  <span className="pb-1 text-sm font-semibold text-brand-200">XLM</span>
                </div>
                <div className="mt-1.5 text-xs text-slate-500">≈ $148.20 · Stellar Testnet</div>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-white/[0.06] bg-black/20 p-3.5">
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-300/15 text-brand-200">✦</span>
                    XLM
                  </div>
                  <div className="mono mt-2 text-lg font-bold text-white">1,000.00</div>
                </div>
                <div className="rounded-2xl border border-white/[0.06] bg-black/20 p-3.5">
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-mint-400/15 text-mint-300">$</span>
                    USDC
                  </div>
                  <div className="mono mt-2 text-lg font-bold text-white">248.60</div>
                </div>
              </div>

              <div className="mt-5 space-y-2.5">
                <div className="flex items-center gap-3 rounded-2xl border border-white/[0.05] bg-white/[0.025] px-3.5 py-3">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-400/10 text-emerald-300">
                    <Zap size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-white">Payment confirmed</div>
                    <div className="truncate text-[11px] text-slate-500">Orbit Café · -12.50 XLM</div>
                  </div>
                  <CheckCircle2 size={16} className="text-emerald-300" />
                </div>
                <div className="flex items-center gap-3 rounded-2xl border border-white/[0.05] bg-white/[0.025] px-3.5 py-3">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-300/10 text-brand-200">
                    <Fingerprint size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-white">Passkey approval</div>
                    <div className="text-[11px] text-slate-500">Face ID unlocked this transaction</div>
                  </div>
                  <ShieldCheck size={16} className="text-brand-300" />
                </div>
              </div>

              <div className="mt-5 flex items-center justify-center gap-2 rounded-2xl bg-brand-300 px-4 py-3.5 text-sm font-bold text-ink-950">
                <ScanFace size={18} /> Approve with biometrics
              </div>
            </div>

            <div className="glass absolute -right-3 top-24 hidden items-center gap-2 rounded-2xl px-3 py-2 text-[11px] font-semibold text-brand-100 sm:flex">
              <Lock size={13} className="text-brand-300" /> Self-custody
            </div>
            <div className="glass absolute -left-4 bottom-24 hidden items-center gap-2 rounded-2xl px-3 py-2 text-[11px] font-semibold text-mint-300 sm:flex">
              <Smartphone size={13} /> QR device access
            </div>
          </div>
        </section>

        <section className="grid gap-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="card p-5">
              <div className="grid h-10 w-10 place-items-center rounded-2xl bg-brand-300/10 text-brand-200">
                <Icon size={19} />
              </div>
              <h3 className="font-display mt-4 text-[15px] font-semibold text-white">{title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">{text}</p>
            </div>
          ))}
        </section>

        <section className="card mt-6 grid gap-8 p-6 sm:p-9 lg:grid-cols-[1fr_1.1fr] lg:items-center">
          <div>
            <Badge tone="brand" className="mb-4">
              <Lock size={12} /> Security, explained simply
            </Badge>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Biometrics are not your private key.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">
              When you create a LIFEKEY wallet, your device generates a cryptographic credential inside its secure
              hardware. Your face or fingerprint only unlocks that credential for a single approval. LIFEKEY and its
              backend never receive your raw signing key.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to="/create">
                <Button>
                  Create your wallet <ArrowRight size={16} />
                </Button>
              </Link>
              <Link to="/access">
                <Button variant="ghost">Access existing wallet</Button>
              </Link>
            </div>
          </div>
          <div className="space-y-3">
            {[
              ['1', 'Device creates a credential', 'A passkey-compatible key pair is generated and bound to your device hardware.'],
              ['2', 'You approve with biometrics', 'Your fingerprint or face unlocks the credential for one specific action.'],
              ['3', 'Stellar settles the payment', 'The signed transaction is submitted to Stellar Testnet and verified on-chain.'],
            ].map(([step, title, text]) => (
              <div key={step} className="flex gap-3.5 rounded-2xl border border-white/[0.06] bg-black/20 p-4">
                <span className="font-display grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-300/12 text-sm font-bold text-brand-200">
                  {step}
                </span>
                <div>
                  <div className="text-sm font-semibold text-white">{title}</div>
                  <div className="mt-0.5 text-xs leading-relaxed text-slate-400">{text}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/[0.05] px-5 py-6 text-center text-xs text-slate-600 sm:px-8">
        LIFEKEY is a hackathon prototype on Stellar Testnet. Testnet assets have no real-world value.
      </footer>
    </div>
  );
}
