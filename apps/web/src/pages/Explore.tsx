import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Globe,
  Receipt,
  ShieldCheck,
  Sparkles,
  Store,
  Wallet,
  Zap,
} from 'lucide-react';
import { useWallet } from '../state/WalletContext';
import { ASSETS, balanceOf } from '../lib/stellar';
import { formatAmount, shorten } from '../lib/format';
import { AssetGlyph, Badge, Button, Card, PageHeader } from '../components/ui';

export default function Explore() {
  const { account } = useWallet();

  return (
    <div className="animate-rise">
      <PageHeader
        title="Explore"
        subtitle="Supported assets, merchant payments and the Stellar rails powering LIFEKEY."
        right={<Badge tone="brand"><Sparkles size={11} /> Stellar Testnet</Badge>}
      />

      <div className="grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-5">
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">Supported assets</h2>
              <Badge tone="neutral">2 assets · deliberately small</Badge>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {ASSETS.map((asset) => {
                const bal = balanceOf(account, asset.code);
                return (
                  <Card key={asset.code} className="relative overflow-hidden">
                    <div
                      className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full blur-[50px]"
                      style={{ background: `${asset.color}22` }}
                    />
                    <div className="relative flex items-start justify-between">
                      <AssetGlyph code={asset.code} color={asset.color} glyph={asset.glyph} size="lg" />
                      <Badge tone="success"><CheckCircle2 size={11} /> Supported</Badge>
                    </div>
                    <h3 className="font-display relative mt-4 text-xl font-semibold text-white">
                      {asset.name} <span className="text-slate-500">· {asset.code}</span>
                    </h3>
                    <p className="relative mt-1.5 text-xs leading-relaxed text-slate-400">{asset.description}</p>

                    <div className="relative mt-4 rounded-2xl border border-white/[0.06] bg-black/20 px-4 py-3">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Your balance</div>
                      <div className="mono mt-1 text-lg font-bold text-white">
                        {formatAmount(bal, 4)} <span className="text-xs font-semibold text-slate-400">{asset.code}</span>
                      </div>
                    </div>

                    {asset.issuer && (
                      <div className="relative mt-3 text-[10px] leading-relaxed text-slate-500">
                        <span className="font-semibold text-slate-400">Issuer:</span>{' '}
                        <span className="mono break-all">{asset.issuer}</span>
                      </div>
                    )}

                    <div className="relative mt-4 grid grid-cols-2 gap-2">
                      <Link to={`/send?asset=${asset.code}`}>
                        <Button full size="sm">
                          <ArrowUpRight size={14} /> Send
                        </Button>
                      </Link>
                      <Link to="/receive">
                        <Button full size="sm" variant="secondary">
                          <ArrowDownLeft size={14} /> Receive
                        </Button>
                      </Link>
                    </div>
                  </Card>
                );
              })}
            </div>
          </section>

          <Card className="relative overflow-hidden">
            <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-mint-400/10 blur-[70px]" />
            <div className="relative flex flex-wrap items-start justify-between gap-5">
              <div className="max-w-lg">
                <Badge tone="info" className="mb-3"><Store size={11} /> Merchant payments</Badge>
                <h2 className="font-display text-2xl font-semibold text-white">Checkout with LIFEKEY</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  Open a merchant payment request, pay from your wallet with biometric approval, and receive a verified
                  receipt with the on-chain transaction hash.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link to="/merchant">
                    <Button>
                      <Receipt size={16} /> Try merchant checkout <ArrowRight size={16} />
                    </Button>
                  </Link>
                  <Link to="/receive">
                    <Button variant="secondary">Create a payment request</Button>
                  </Link>
                </div>
              </div>
              <div className="w-full max-w-[220px] rounded-3xl border border-white/[0.08] bg-black/25 p-4">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
                  <span>ORBIT CAFÉ</span>
                  <Store size={14} className="text-mint-300" />
                </div>
                <div className="font-display mt-3 text-2xl font-bold text-white">12.50 XLM</div>
                <div className="mt-1 text-[11px] text-slate-500">Order #1042 · Testnet</div>
                <div className="mt-4 h-px bg-white/[0.06]" />
                <div className="mt-3 space-y-1.5 text-[11px] text-slate-400">
                  <div className="flex justify-between"><span>Network fee</span><span className="mono">0.00001 XLM</span></div>
                  <div className="flex justify-between"><span>Merchant</span><span className="mono">{shorten('GDEMO7ORBITCAFE4LIFEKEYPAYMENTS7X2Q9M4R8T6', 5, 4)}</span></div>
                </div>
                <div className="mt-4 rounded-xl bg-brand-300 py-2 text-center text-[11px] font-bold text-ink-950">
                  Pay with biometrics
                </div>
              </div>
            </div>
          </Card>

          <Card>
            <h2 className="font-display text-lg font-semibold text-white">What LIFEKEY supports today</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                [Wallet, 'Self-custody wallet', 'Keys generated and stored on your device — LIFEKEY never holds your funds.'],
                [ShieldCheck, 'Biometric approvals', 'Passkey / WebAuthn approval with a clearly-labelled demo fallback.'],
                [Zap, 'Fast testnet settlement', 'Stellar Testnet transactions settle in seconds for a tiny fee.'],
                [Globe, 'Payment requests', 'Share a QR or link with an exact amount, asset and memo.'],
              ].map(([Icon, title, text]: any) => (
                <div key={title} className="flex gap-3 rounded-2xl border border-white/[0.05] bg-white/[0.02] p-4">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-300/10 text-brand-200">
                    <Icon size={17} />
                  </span>
                  <div>
                    <div className="text-xs font-semibold text-white">{title}</div>
                    <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{text}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <h2 className="font-display text-lg font-semibold text-white">Coming after the hackathon</h2>
            <p className="mt-1 text-xs text-slate-400">Designed to extend without rebuilding the foundation.</p>
            <div className="mt-4 space-y-2.5">
              {[
                ['Flutter mobile app', 'Phone becomes the hardware-backed authenticator for every browser session.'],
                ['Full key recovery hardening', 'Independent recovery credential testing and device replacement flows.'],
                ['Merchant integrations', 'Verified merchant directories, receipts and checkout APIs.'],
                ['LifeCore integration', 'Savings vaults, automated payments and financial tools inside LifeCore.'],
              ].map(([title, text]) => (
                <div key={title} className="rounded-2xl border border-white/[0.05] bg-white/[0.02] p-3.5">
                  <div className="text-xs font-semibold text-slate-200">{title}</div>
                  <div className="mt-1 text-[11px] leading-relaxed text-slate-500">{text}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="font-display text-lg font-semibold text-white">Network</h2>
            <div className="mt-4 space-y-2 text-[11px]">
              <div className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3 py-2.5">
                <span className="text-slate-500">Blockchain</span>
                <span className="font-semibold text-slate-200">Stellar Testnet</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3 py-2.5">
                <span className="text-slate-500">Smart contracts</span>
                <span className="font-semibold text-slate-200">Soroban</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3 py-2.5">
                <span className="text-slate-500">Wallet model</span>
                <span className="font-semibold text-slate-200">Programmable self-custody</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3 py-2.5">
                <span className="text-slate-500">Auth</span>
                <span className="font-semibold text-slate-200">Passkeys / WebAuthn</span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
