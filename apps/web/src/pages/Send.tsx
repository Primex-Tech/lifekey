import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  ExternalLink,
  Fingerprint,
  Info,
  Send as SendIcon,
  TriangleAlert,
} from 'lucide-react';
import ApprovalModal from '../components/ApprovalModal';
import {
  AddressPill,
  AssetGlyph,
  Badge,
  Button,
  Card,
  CopyButton,
  ErrorNote,
  InfoNote,
  PageHeader,
} from '../components/ui';
import { api } from '../lib/api';
import { formatAmount, shorten } from '../lib/format';
import {
  ASSETS,
  assetMeta,
  balanceOf,
  explorerTxUrl,
  isValidAddress,
  networkFeeXlm,
  sendPayment,
} from '../lib/stellar';
import type { ActivityItem } from '../lib/types';
import { useWallet } from '../state/WalletContext';

type Stage = 'form' | 'review' | 'result';

export default function Send() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { wallet, account, refreshAccount, refreshTransactions, recordLocalTransaction } = useWallet();

  const [stage, setStage] = useState<Stage>('form');
  const [destination, setDestination] = useState(params.get('to') ?? '');
  const [asset, setAsset] = useState(params.get('asset') ?? 'XLM');
  const [amount, setAmount] = useState(params.get('amount') ?? '');
  const [memo, setMemo] = useState(params.get('memo') ?? '');
  const [errors, setErrors] = useState<{ destination?: string; amount?: string }>({});
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [result, setResult] = useState<{ hash: string; ledger?: number } | null>(null);

  const available = useMemo(() => Number(balanceOf(account, asset)), [account, asset]);
  const meta = assetMeta(asset);

  if (!wallet) return null;

  function validate(): boolean {
    const next: typeof errors = {};
    const dest = destination.trim();
    if (!dest) next.destination = 'Enter a recipient Stellar address.';
    else if (!isValidAddress(dest)) next.destination = 'That is not a valid Stellar public key (it starts with G).';

    const n = Number(amount);
    if (!amount.trim()) next.amount = 'Enter an amount.';
    else if (!Number.isFinite(n) || n <= 0) next.amount = 'Amount must be greater than zero.';
    else if (n > available) next.amount = `Insufficient ${asset} balance (available: ${formatAmount(available, 4)} ${asset}).`;
    else if (asset === 'XLM' && n + 0.00002 > available && available > 0)
      next.amount = 'Leave a tiny amount for the network fee and account reserve.';

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function review() {
    if (validate()) setStage('review');
  }

  function setMax() {
    const max = asset === 'XLM' ? Math.max(0, available - 0.01) : available;
    setAmount(max > 0 ? String(Number(max.toFixed(asset === 'XLM' ? 5 : 2))) : '0');
  }

  async function executePayment() {
    if (!wallet) return;
    const dest = destination.trim();
    const n = Number(amount);
    const res = await sendPayment({
      secret: wallet.secret,
      destination: dest,
      asset,
      amount: String(n),
      memo: memo.trim() || undefined,
    });

    const localTx: ActivityItem = {
      id: `local-${res.hash}`,
      hash: res.hash,
      kind: 'send',
      direction: 'out',
      amount: String(n),
      asset,
      counterparty: dest,
      createdAt: new Date().toISOString(),
      status: 'confirmed',
      memo: memo.trim() || undefined,
      fee: networkFeeXlm(),
      ledger: res.ledger,
      source: 'local',
    };
    recordLocalTransaction(localTx);

    if (wallet.walletId) {
      api
        .saveTransaction({
          wallet_id: wallet.walletId,
          transaction_hash: res.hash,
          amount: n,
          asset,
          direction: 'out',
          counterparty: dest,
          status: 'confirmed',
          memo: memo.trim() || undefined,
        })
        .catch(() => undefined);
    }

    setResult({ hash: res.hash, ledger: res.ledger });
    setStage('result');
    refreshAccount();
    refreshTransactions();
  }

  function resetForm() {
    setStage('form');
    setDestination('');
    setAmount('');
    setMemo('');
    setErrors({});
    setResult(null);
  }

  if (stage === 'result' && result) {
    return (
      <div className="animate-rise mx-auto max-w-xl">
        <div className="card mt-4 p-6 text-center sm:p-9">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-gradient-to-br from-brand-200 to-mint-400 text-ink-950 shadow-[0_16px_40px_-14px_rgba(198,255,74,0.7)]">
            <CheckCircle2 size={32} />
          </div>
          <h1 className="font-display mt-5 text-2xl font-semibold text-white">Payment confirmed</h1>
          <p className="mt-2 text-sm text-slate-400">
            You sent <span className="font-semibold text-white">{formatAmount(amount, 4)} {asset}</span> on Stellar
            Testnet.
          </p>

          <div className="mt-6 space-y-2.5 rounded-2xl border border-white/[0.06] bg-black/20 p-4 text-left text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Recipient</span>
              <span className="mono text-slate-200">{shorten(destination.trim(), 10, 8)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Network</span>
              <span className="font-semibold text-slate-200">Stellar Testnet</span>
            </div>
            {result.ledger && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500">Ledger</span>
                <span className="mono text-slate-200">#{result.ledger}</span>
              </div>
            )}
            <div className="border-t border-white/[0.05] pt-2.5">
              <div className="text-slate-500">Transaction hash</div>
              <div className="mt-1 flex items-start justify-between gap-2">
                <span className="mono break-all text-[11px] leading-relaxed text-slate-300">{result.hash}</span>
                <CopyButton value={result.hash} label="" className="shrink-0 px-2 py-1" />
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <a href={explorerTxUrl(result.hash)} target="_blank" rel="noreferrer" className="flex-1">
              <Button full variant="secondary">
                <ExternalLink size={16} /> View on explorer
              </Button>
            </a>
            <Link to="/home" className="flex-1">
              <Button full>Done</Button>
            </Link>
          </div>
          <button
            onClick={resetForm}
            className="mt-4 text-xs font-semibold text-brand-200 transition hover:text-brand-100"
          >
            Send another payment
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-rise">
      <PageHeader
        title="Send payment"
        subtitle="Transfer XLM or testnet USDC on Stellar. You will review and approve every detail before it is signed."
        right={<Badge tone="brand"><Fingerprint size={11} /> Biometric approval required</Badge>}
      />

      <div className="grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
        <Card>
          {stage === 'form' && (
            <div className="space-y-5">
              <div>
                <div className="flex items-center justify-between">
                  <label className="label" htmlFor="destination">
                    Recipient address
                  </label>
                  {params.get('to') && <Badge tone="info">Prefilled from request</Badge>}
                </div>
                <textarea
                  id="destination"
                  value={destination}
                  onChange={(e) => {
                    setDestination(e.target.value);
                    if (errors.destination) setErrors((prev) => ({ ...prev, destination: undefined }));
                  }}
                  placeholder="G… Stellar public key"
                  rows={2}
                  spellCheck={false}
                  autoComplete="off"
                  className={`field mono resize-none break-all text-[13px] ${errors.destination ? 'border-red-400/50' : ''}`}
                />
                {errors.destination ? (
                  <p className="mt-1.5 text-xs text-red-300">{errors.destination}</p>
                ) : (
                  <p className="mt-1.5 text-xs text-slate-500">
                    Scan a LIFEKEY QR code or paste a Stellar address starting with G.
                  </p>
                )}
              </div>

              <div>
                <span className="label">Asset</span>
                <div className="grid grid-cols-2 gap-2.5">
                  {ASSETS.map((a) => {
                    const active = asset === a.code;
                    const bal = balanceOf(account, a.code);
                    return (
                      <button
                        key={a.code}
                        type="button"
                        onClick={() => {
                          setAsset(a.code);
                          setErrors((prev) => ({ ...prev, amount: undefined }));
                        }}
                        className={`flex items-center gap-3 rounded-2xl border px-4 py-3.5 text-left transition ${
                          active
                            ? 'border-brand-300/50 bg-brand-300/[0.08]'
                            : 'border-white/[0.07] bg-black/20 hover:border-white/[0.15]'
                        }`}
                      >
                        <AssetGlyph code={a.code} color={a.color} glyph={a.glyph} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-white">{a.code}</div>
                          <div className="mono truncate text-[11px] text-slate-500">
                            {formatAmount(bal, 4)} available
                          </div>
                        </div>
                        {active && <CheckCircle2 size={16} className="text-brand-300" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="label" htmlFor="amount">
                    Amount
                  </label>
                  <button
                    type="button"
                    onClick={setMax}
                    className="mb-2 text-[11px] font-bold uppercase tracking-wider text-brand-200 hover:text-brand-100"
                  >
                    Use max
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="amount"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      if (errors.amount) setErrors((prev) => ({ ...prev, amount: undefined }));
                    }}
                    placeholder="0.00"
                    className={`field mono pr-20 text-lg font-semibold ${errors.amount ? 'border-red-400/50' : ''}`}
                  />
                  <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
                    {asset}
                  </span>
                </div>
                {errors.amount ? (
                  <p className="mt-1.5 text-xs text-red-300">{errors.amount}</p>
                ) : (
                  <p className="mt-1.5 text-xs text-slate-500">
                    Estimated network fee: {networkFeeXlm()} XLM · Available: {formatAmount(available, 4)} {asset}
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="label" htmlFor="memo">
                    Memo <span className="normal-case tracking-normal text-slate-600">(optional)</span>
                  </label>
                  <span className="mb-2 text-[11px] text-slate-600">{memo.length}/28</span>
                </div>
                <input
                  id="memo"
                  value={memo}
                  onChange={(e) => setMemo(e.target.value.slice(0, 28))}
                  placeholder="e.g. Rent, invoice #1024"
                  className="field"
                />
              </div>

              <Button full size="lg" onClick={review}>
                Review transaction <ArrowRight size={18} />
              </Button>
            </div>
          )}

          {stage === 'review' && (
            <div>
              <button
                onClick={() => setStage('form')}
                className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white"
              >
                <ArrowLeft size={14} /> Edit details
              </button>
              <h2 className="font-display text-xl font-semibold text-white">Review payment</h2>
              <p className="mt-1 text-sm text-slate-400">
                Confirm the exact recipient, asset and amount. This is what your biometric approval will authorize.
              </p>

              <div className="mt-5 rounded-3xl border border-brand-300/15 bg-gradient-to-br from-brand-300/[0.07] to-transparent p-5 text-center">
                <div className="mx-auto flex w-fit items-center gap-2">
                  <AssetGlyph code={meta.code} color={meta.color} glyph={meta.glyph} size="sm" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">You are sending</span>
                </div>
                <div className="font-display mt-3 text-4xl font-bold tracking-tight text-white">
                  {formatAmount(amount, 7)} <span className="text-brand-200">{asset}</span>
                </div>
              </div>

              <div className="mt-5 space-y-3 rounded-2xl border border-white/[0.06] bg-black/20 p-4 text-sm">
                <div className="flex items-start justify-between gap-4">
                  <span className="shrink-0 text-xs text-slate-500">From</span>
                  <AddressPill address={wallet.address} />
                </div>
                <div className="flex items-start justify-between gap-4 border-t border-white/[0.05] pt-3">
                  <span className="shrink-0 text-xs text-slate-500">To</span>
                  <div className="min-w-0 text-right">
                    <div className="mono break-all text-xs leading-relaxed text-slate-200">{destination.trim()}</div>
                    {destination.trim() === wallet.address && (
                      <div className="mt-1 text-[11px] text-amber-200">This is your own wallet address.</div>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4 border-t border-white/[0.05] pt-3">
                  <span className="text-xs text-slate-500">Network</span>
                  <span className="text-xs font-semibold text-slate-200">Stellar Testnet</span>
                </div>
                <div className="flex items-center justify-between gap-4 border-t border-white/[0.05] pt-3">
                  <span className="text-xs text-slate-500">Network fee</span>
                  <span className="mono text-xs font-semibold text-slate-200">{networkFeeXlm()} XLM</span>
                </div>
                {memo.trim() && (
                  <div className="flex items-start justify-between gap-4 border-t border-white/[0.05] pt-3">
                    <span className="shrink-0 text-xs text-slate-500">Memo</span>
                    <span className="break-words text-right text-xs text-slate-200">{memo.trim()}</span>
                  </div>
                )}
              </div>

              {!account?.funded && (
                <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-400/20 bg-amber-400/[0.07] p-4 text-xs leading-relaxed text-amber-100">
                  <TriangleAlert size={16} className="mt-0.5 shrink-0" />
                  <div>
                    This account is not funded yet. Fund it from the Home dashboard with Friendbot before sending.
                  </div>
                </div>
              )}

              <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
                <Button variant="secondary" className="sm:flex-1" onClick={() => setStage('form')}>
                  <ArrowLeft size={16} /> Edit
                </Button>
                <Button className="sm:flex-[1.4]" onClick={() => setApprovalOpen(true)}>
                  <Fingerprint size={17} /> Approve with biometrics
                </Button>
              </div>
            </div>
          )}
        </Card>

        <div className="space-y-5">
          <Card>
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Info size={16} className="text-brand-300" /> How signing works
            </div>
            <ol className="mt-4 space-y-3.5">
              {[
                ['1', 'Preview', 'LIFEKEY shows the exact recipient, asset, amount and fee.'],
                ['2', 'Biometric unlock', 'Your face or fingerprint unlocks the device-bound passkey credential.'],
                ['3', 'Sign & submit', 'The credential signs the transaction and LIFEKEY submits it to Stellar Testnet.'],
                ['4', 'Verify', 'LIFEKEY checks the network result and shows a confirmed receipt.'],
              ].map(([n, t, d]) => (
                <li key={n} className="flex gap-3">
                  <span className="font-display grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-300/10 text-[11px] font-bold text-brand-200">
                    {n}
                  </span>
                  <div>
                    <div className="text-xs font-semibold text-slate-200">{t}</div>
                    <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{d}</div>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          <Card>
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <BadgeCheck size={16} className="text-mint-300" /> Safety check
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              Stellar payments are irreversible. Always confirm the recipient address and amount on the review screen
              before approving. Start with a small test amount.
            </p>
            <InfoNote>
              This demo runs on Stellar Testnet. Transactions use test XLM and have no real-world value.
            </InfoNote>
          </Card>
        </div>
      </div>

      <ApprovalModal
        open={approvalOpen}
        onClose={() => setApprovalOpen(false)}
        title="Approve payment"
        description="Confirm with your device biometrics to sign and submit this Stellar Testnet payment."
        actionLabel="Approve & send payment"
        onApproved={executePayment}
        details={
          <div className="rounded-2xl border border-white/[0.07] bg-black/20 p-4 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Amount</span>
              <span className="mono font-bold text-white">
                {formatAmount(amount, 7)} {asset}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="text-slate-500">Recipient</span>
              <span className="mono text-slate-200">{shorten(destination.trim(), 10, 6)}</span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="text-slate-500">Network</span>
              <span className="font-semibold text-slate-200">Stellar Testnet</span>
            </div>
          </div>
        }
      />
    </div>
  );
}
