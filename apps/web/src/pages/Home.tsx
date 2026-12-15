import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CloudUpload,
  Eye,
  EyeOff,
  Fingerprint,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Store,
  TriangleAlert,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useWallet } from '../state/WalletContext';
import {
  ASSETS,
  balanceOf,
  explorerAccountUrl,
  fundWithFriendbot,
} from '../lib/stellar';
import { formatAmount, formatDate, formatFiat, shorten, timeAgo } from '../lib/format';
import { AssetGlyph, Badge, Button, Card, CopyButton, ErrorNote, PageHeader, Spinner } from '../components/ui';

const XLM_USD = 0.12;

export default function Home() {
  const {
    wallet,
    account,
    accountLoading,
    accountError,
    refreshAccount,
    transactions,
    txLoading,
    refreshTransactions,
    backup,
    networkOnline,
    backendOnline,
  } = useWallet();
  const [hidden, setHidden] = useState(false);
  const [funding, setFunding] = useState(false);
  const [fundError, setFundError] = useState<string | null>(null);

  if (!wallet) return null;

  const xlm = Number(balanceOf(account, 'XLM'));
  const usdc = Number(balanceOf(account, 'USDC'));
  const fiat = xlm * XLM_USD + usdc;
  const recent = transactions.slice(0, 4);

  async function fund() {
    if (!wallet) return;
    setFunding(true);
    setFundError(null);
    try {
      await fundWithFriendbot(wallet.address);
      await refreshAccount();
    } catch (err: any) {
      setFundError(err?.message ?? 'Friendbot funding failed.');
    } finally {
      setFunding(false);
    }
  }

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="animate-rise">
      <PageHeader
        title={greeting}
        subtitle="Your money. Your control. Everywhere."
        right={
          <div className="flex items-center gap-2">
            <Badge tone="brand">Stellar Testnet</Badge>
            <Badge tone={networkOnline === false ? 'danger' : 'success'}>
              {networkOnline === false ? <WifiOff size={11} /> : <Wifi size={11} />}
              {networkOnline === false ? 'Horizon offline' : 'Network live'}
            </Badge>
          </div>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1.55fr_1fr]">
        <div className="space-y-5">
          <section className="relative overflow-hidden rounded-[30px] border border-brand-300/15 bg-gradient-to-br from-[#12201a] via-[#0c1613] to-[#0a100e] p-6 shadow-[0_30px_80px_-40px_rgba(198,255,74,0.35)] sm:p-7">
            <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-brand-300/15 blur-[80px]" />
            <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-mint-400/10 blur-[70px]" />

            <div className="relative flex items-start justify-between gap-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-200/70">
                  Total portfolio balance
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <span className="font-display text-[38px] font-bold leading-none tracking-tight text-white sm:text-[46px]">
                    {hidden ? '••••••' : formatFiat(fiat)}
                  </span>
                  <button
                    onClick={() => setHidden((v) => !v)}
                    className="grid h-9 w-9 place-items-center rounded-xl bg-white/[0.06] text-slate-300 transition hover:bg-white/[0.12] hover:text-white"
                    aria-label={hidden ? 'Show balance' : 'Hide balance'}
                  >
                    {hidden ? <Eye size={16} /> : <EyeOff size={16} />}
                  </button>
                </div>
                <div className="mt-2 text-xs text-slate-400">
                  {hidden
                    ? 'Balance hidden'
                    : `${formatAmount(xlm, 4)} XLM · ${formatAmount(usdc, 2)} USDC`}
                  <span className="mx-1.5 text-slate-600">·</span>
                  <span className="text-slate-500">Testnet estimate</span>
                </div>
              </div>
              <span className="grid h-11 w-11 place-items-center rounded-2xl border border-brand-300/20 bg-brand-300/10 text-brand-200">
                <ShieldCheck size={21} />
              </span>
            </div>

            <div className="relative mt-6 flex flex-wrap items-center gap-2 rounded-2xl border border-white/[0.06] bg-black/25 px-3.5 py-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Wallet</span>
              <span className="mono min-w-0 flex-1 truncate text-xs text-slate-300" title={wallet.address}>
                {wallet.address}
              </span>
              <CopyButton value={wallet.address} label="Copy" className="px-2 py-1" />
            </div>

            <div className="relative mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Link to="/send">
                <Button full>
                  <ArrowUpRight size={17} /> Send
                </Button>
              </Link>
              <Link to="/receive">
                <Button full variant="secondary">
                  <ArrowDownLeft size={17} /> Receive
                </Button>
              </Link>
              <Link to="/merchant" className="col-span-2 sm:col-span-1">
                <Button full variant="secondary">
                  <Store size={16} /> Pay merchant
                </Button>
              </Link>
              <a href={explorerAccountUrl(wallet.address)} target="_blank" rel="noreferrer" className="col-span-2 sm:col-span-1">
                <Button full variant="ghost" className="border border-white/[0.06]">
                  Explorer
                </Button>
              </a>
            </div>
          </section>

          {!account?.funded && !accountLoading && (
            <Card className="border-amber-400/15 bg-amber-400/[0.04]">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-amber-400/10 text-amber-200">
                    <TriangleAlert size={18} />
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-white">This account is not funded yet</div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      Use Stellar Testnet Friendbot to add free test XLM before sending payments.
                    </div>
                  </div>
                </div>
                <Button size="sm" loading={funding} onClick={fund}>
                  <RefreshCw size={14} /> Fund with Friendbot
                </Button>
              </div>
              {fundError && <div className="mt-3"><ErrorNote>{fundError}</ErrorNote></div>}
            </Card>
          )}

          <Card>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">Assets</h2>
                <p className="mt-0.5 text-xs text-slate-400">Supported on LIFEKEY for this release</p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                loading={accountLoading}
                onClick={() => {
                  refreshAccount();
                  refreshTransactions();
                }}
              >
                <RefreshCw size={13} /> Refresh
              </Button>
            </div>

            {accountError && (
              <div className="mb-4">
                <ErrorNote>{accountError}</ErrorNote>
              </div>
            )}

            <div className="space-y-2">
              {ASSETS.map((asset) => {
                const raw = balanceOf(account, asset.code);
                const value = Number(raw) || 0;
                const fiatValue = asset.code === 'XLM' ? value * XLM_USD : value;
                return (
                  <div
                    key={asset.code}
                    className="flex items-center gap-3.5 rounded-2xl border border-white/[0.05] bg-white/[0.02] px-4 py-3.5 transition hover:bg-white/[0.045]"
                  >
                    <AssetGlyph code={asset.code} color={asset.color} glyph={asset.glyph} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">{asset.code}</span>
                        <span className="truncate text-xs text-slate-500">{asset.name}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {asset.code === 'USDC' && !account?.balances.some((b) => b.code === 'USDC')
                          ? 'No trustline yet — receives when sent to you'
                          : `≈ ${formatFiat(hidden ? 0 : fiatValue)}`}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="mono text-sm font-bold text-white">
                        {hidden ? '••••' : formatAmount(raw, asset.code === 'XLM' ? 4 : 2)}
                      </div>
                      <div className="text-[11px] text-slate-500">{asset.code}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">Recent activity</h2>
                <p className="mt-0.5 text-xs text-slate-400">Incoming and outgoing payments</p>
              </div>
              <Link to="/activity" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-200 hover:text-brand-100">
                View all <ArrowRight size={13} />
              </Link>
            </div>

            {txLoading && transactions.length === 0 ? (
              <Spinner label="Loading activity…" />
            ) : recent.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/[0.08] px-4 py-8 text-center">
                <div className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-white/[0.04] text-slate-500">
                  <ArrowDownLeft size={19} />
                </div>
                <div className="mt-3 text-sm font-semibold text-slate-300">No transactions yet</div>
                <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                  Receive testnet XLM or make your first payment and it will appear here.
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  <Link to="/receive">
                    <Button size="sm" variant="secondary">
                      Receive
                    </Button>
                  </Link>
                  <Link to="/send">
                    <Button size="sm">Send</Button>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                {recent.map((tx) => (
                  <Link
                    key={tx.id}
                    to={`/tx/${tx.hash}`}
                    state={{ tx }}
                    className="flex items-center gap-3 rounded-2xl px-2 py-2.5 transition hover:bg-white/[0.045]"
                  >
                    <span
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${
                        tx.direction === 'in'
                          ? 'bg-emerald-400/10 text-emerald-300'
                          : 'bg-brand-300/10 text-brand-200'
                      }`}
                    >
                      {tx.direction === 'in' ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-white">
                        {tx.kind === 'create' ? 'Account funded' : tx.direction === 'in' ? 'Received' : 'Sent'}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-slate-500">
                        {tx.direction === 'in' ? 'From' : 'To'} {shorten(tx.counterparty, 6, 5)} · {timeAgo(tx.createdAt)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div
                        className={`mono text-sm font-bold ${
                          tx.direction === 'in' ? 'text-emerald-300' : 'text-white'
                        }`}
                      >
                        {tx.direction === 'in' ? '+' : '-'}
                        {formatAmount(tx.amount, 4)} {tx.asset}
                      </div>
                      <div className="mt-0.5 text-[11px] capitalize text-slate-500">{tx.status}</div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">Security</h2>
              <ShieldCheck size={18} className="text-brand-300" />
            </div>
            <div className="mt-4 space-y-2.5">
              <div className="flex items-center gap-3 rounded-2xl border border-white/[0.05] bg-white/[0.02] px-3.5 py-3">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-300/10 text-brand-200">
                  <Fingerprint size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-white">Passkey approval</div>
                  <div className="text-[11px] text-slate-500">
                    {wallet.passkeyRegistered ? 'Biometric credential registered' : 'Not registered · demo fallback'}
                  </div>
                </div>
                <Badge tone={wallet.passkeyRegistered ? 'success' : 'warning'}>
                  {wallet.passkeyRegistered ? 'Active' : 'Demo'}
                </Badge>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-white/[0.05] bg-white/[0.02] px-3.5 py-3">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint-400/10 text-mint-300">
                  <CloudUpload size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-white">Encrypted backup</div>
                  <div className="text-[11px] text-slate-500">
                    {backup ? `Updated ${formatDate(backup.updatedAt)}` : 'Create a backup in Settings'}
                  </div>
                </div>
                <Badge tone={backup ? 'success' : 'neutral'}>{backup ? 'Saved' : 'None'}</Badge>
              </div>
            </div>
            <Link
              to="/settings"
              className="mt-4 flex items-center justify-between rounded-2xl bg-white/[0.04] px-4 py-3 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08]"
            >
              Security & recovery settings <ArrowRight size={14} />
            </Link>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">Cross-device access</h2>
              <Smartphone size={18} className="text-mint-300" />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              Open LIFEKEY on another browser and approve a short-lived session by scanning a QR code with your
              authorized phone.
            </p>
            <Link to="/device-access">
              <Button full variant="secondary" className="mt-4">
                Manage device access
              </Button>
            </Link>
          </Card>

          <Card>
            <h2 className="font-display text-lg font-semibold text-white">Network</h2>
            <div className="mt-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3.5 py-3">
                <span className="text-slate-400">Stellar Testnet</span>
                <span className={`inline-flex items-center gap-1.5 font-semibold ${networkOnline === false ? 'text-red-300' : 'text-emerald-300'}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${networkOnline === false ? 'bg-red-400' : 'bg-emerald-300'}`} />
                  {networkOnline === null ? 'Checking…' : networkOnline === false ? 'Unreachable' : 'Connected'}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3.5 py-3">
                <span className="text-slate-400">LIFEKEY backend</span>
                <span className={`font-semibold ${backendOnline === false ? 'text-amber-200' : backendOnline ? 'text-emerald-300' : 'text-slate-400'}`}>
                  {backendOnline === null ? 'Checking…' : backendOnline ? 'Connected' : 'Offline · local demo mode'}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3.5 py-3">
                <span className="text-slate-400">Network fee</span>
                <span className="mono font-semibold text-slate-200">0.00001 XLM</span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
