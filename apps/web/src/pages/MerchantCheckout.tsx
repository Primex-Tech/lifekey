import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Fingerprint,
  Lock,
  Receipt,
  ShieldCheck,
  Store,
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
import { formatAmount, formatDate, shorten } from '../lib/format';
import {
  ASSETS,
  balanceOf,
  explorerTxUrl,
  isValidAddress,
  networkFeeXlm,
  sendPayment,
} from '../lib/stellar';
import type { ActivityItem } from '../lib/types';
import { useWallet } from '../state/WalletContext';

type Stage = 'configure' | 'checkout' | 'receipt';

interface ReceiptData {
  hash: string;
  ledger?: number;
  paidAt: string;
  merchantName: string;
  merchantAddress: string;
  amount: string;
  asset: string;
  memo: string;
  requestId: string;
}

export default function MerchantCheckout() {
  const [params] = useSearchParams();
  const {
    wallet,
    account,
    backendOnline,
    refreshAccount,
    refreshTransactions,
    recordLocalTransaction,
  } = useWallet();

  const [stage, setStage] = useState<Stage>('configure');
  const [merchantName, setMerchantName] = useState(params.get('merchant') ?? 'Orbit Café');
  const [merchantAddress, setMerchantAddress] = useState(params.get('to') ?? '');
  const [amount, setAmount] = useState(params.get('amount') ?? '12.50');
  const [asset, setAsset] = useState(params.get('asset') ?? 'XLM');
  const [memo, setMemo] = useState(params.get('memo') ?? 'Order #1042');
  const [requestId, setRequestId] = useState(params.get('request') ?? '');
  const [error, setError] = useState<string | null>(null);
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  if (!wallet) return null;

  const effectiveAddress = merchantAddress.trim() || wallet.address;
  const available = Number(balanceOf(account, asset));
  const payUri = `lifekey:pay?${new URLSearchParams({
    to: effectiveAddress,
    amount: String(Number(amount) || 0),
    asset,
    ...(memo.trim() ? { memo: memo.trim() } : {}),
    ...(requestId ? { request: requestId } : {}),
  }).toString()}`;

  async function openCheckout() {
    setError(null);
    if (!merchantName.trim()) {
      setError('Enter a merchant name.');
      return;
    }
    if (!isValidAddress(effectiveAddress)) {
      setError('Merchant address is not a valid Stellar public key.');
      return;
    }
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) {
      setError('Enter a payment amount greater than zero.');
      return;
    }
    let id = requestId;
    if (!id) {
      id = `local-req-${Date.now().toString(36)}`;
      if (wallet?.walletId && backendOnline) {
        try {
          const created = await api.createPaymentRequest({
            wallet_id: wallet.walletId,
            merchant_name: merchantName.trim(),
            merchant_address: effectiveAddress,
            amount: n,
            asset,
            memo: memo.trim() || undefined,
          });
          id = created.request_id;
        } catch {
          // local request id is used as fallback
        }
      }
      setRequestId(id);
    }
    setStage('checkout');
  }

  async function payMerchant() {
    if (!wallet) return;
    const n = Number(amount);
    const res = await sendPayment({
      secret: wallet.secret,
      destination: effectiveAddress,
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
      counterparty: effectiveAddress,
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
          counterparty: effectiveAddress,
          status: 'confirmed',
          memo: memo.trim() || undefined,
        })
        .catch(() => undefined);
    }

    setReceipt({
      hash: res.hash,
      ledger: res.ledger,
      paidAt: new Date().toISOString(),
      merchantName: merchantName.trim(),
      merchantAddress: effectiveAddress,
      amount: String(n),
      asset,
      memo: memo.trim(),
      requestId,
    });
    setStage('receipt');
    refreshAccount();
    refreshTransactions();
  }

  function reset() {
    setStage('configure');
    setReceipt(null);
    setRequestId('');
    setError(null);
  }

  if (stage === 'receipt' && receipt) {
    return (
      <div className="animate-rise mx-auto max-w-xl">
        <div className="card mt-4 overflow-hidden">
          <div className="border-b border-dashed border-white/[0.08] bg-gradient-to-br from-brand-300/[0.1] to-mint-400/[0.04] p-6 text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-gradient-to-br from-brand-200 to-mint-400 text-ink-950 shadow-[0_16px_40px_-14px_rgba(198,255,74,0.7)]">
              <CheckCircle2 size={32} />
            </div>
            <Badge tone="success" className="mt-4">
              <ShieldCheck size={11} /> Verified payment receipt
            </Badge>
            <h1 className="font-display mt-3 text-2xl font-semibold text-white">Payment complete</h1>
            <p className="mt-1 text-sm text-slate-400">Paid to {receipt.merchantName}</p>
          </div>

          <div className="p-6">
            <div className="text-center">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Amount paid</div>
              <div className="font-display mt-1 text-4xl font-bold tracking-tight text-white">
                {formatAmount(receipt.amount, 7)} <span className="text-brand-200">{receipt.asset}</span>
              </div>
            </div>

            <div className="mt-6 space-y-3 rounded-2xl border border-white/[0.06] bg-black/20 p-4 text-xs">
              <div className="flex items-start justify-between gap-3">
                <span className="shrink-0 text-slate-500">Merchant</span>
                <span className="text-right font-semibold text-slate-200">{receipt.merchantName}</span>
              </div>
              <div className="flex items-start justify-between gap-3 border-t border-white/[0.05] pt-3">
                <span className="shrink-0 text-slate-500">Merchant wallet</span>
                <span className="mono break-all text-right text-[11px] text-slate-300">{receipt.merchantAddress}</span>
              </div>
              {receipt.memo && (
                <div className="flex items-start justify-between gap-3 border-t border-white/[0.05] pt-3">
                  <span className="shrink-0 text-slate-500">Memo</span>
                  <span className="text-right text-slate-200">{receipt.memo}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-3 border-t border-white/[0.05] pt-3">
                <span className="text-slate-500">Paid at</span>
                <span className="text-slate-200">{formatDate(receipt.paidAt)}</span>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-white/[0.05] pt-3">
                <span className="text-slate-500">Request ID</span>
                <span className="mono text-[11px] text-slate-300">{receipt.requestId || '—'}</span>
              </div>
              {receipt.ledger && (
                <div className="flex items-center justify-between gap-3 border-t border-white/[0.05] pt-3">
                  <span className="text-slate-500">Ledger</span>
                  <span className="mono text-slate-200">#{receipt.ledger}</span>
                </div>
              )}
              <div className="border-t border-white/[0.05] pt-3">
                <div className="text-slate-500">Transaction hash</div>
                <div className="mt-1 flex items-start justify-between gap-2">
                  <span className="mono break-all text-[11px] leading-relaxed text-slate-300">{receipt.hash}</span>
                  <CopyButton value={receipt.hash} label="" className="shrink-0 px-2 py-1" />
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-white/[0.05] pt-3">
                <span className="text-slate-500">Status</span>
                <Badge tone="success"><CheckCircle2 size={11} /> Confirmed on Stellar Testnet</Badge>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              <a href={explorerTxUrl(receipt.hash)} target="_blank" rel="noreferrer" className="flex-1">
                <Button full variant="secondary">
                  <ExternalLink size={16} /> View on explorer
                </Button>
              </a>
              <Link to="/home" className="flex-1">
                <Button full>Done</Button>
              </Link>
            </div>
            <button onClick={reset} className="mt-4 w-full text-center text-xs font-semibold text-brand-200 hover:text-brand-100">
              Start another checkout
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-rise">
      <PageHeader
        title="Merchant checkout"
        subtitle="Demonstrate a merchant payment request, biometric confirmation and a verified on-chain receipt."
        back="/explore"
        right={<Badge tone="brand"><Receipt size={11} /> Merchant demo</Badge>}
      />

      <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <Card>
          {stage === 'configure' ? (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-mint-400/10 text-mint-300">
                  <Store size={21} />
                </span>
                <div>
                  <h2 className="font-display text-lg font-semibold text-white">Create a merchant request</h2>
                  <p className="mt-0.5 text-xs text-slate-400">The customer will see these exact details before paying.</p>
                </div>
              </div>

              <div>
                <label className="label" htmlFor="merchant-name">Merchant name</label>
                <input
                  id="merchant-name"
                  value={merchantName}
                  onChange={(e) => setMerchantName(e.target.value)}
                  placeholder="e.g. Orbit Café"
                  className="field"
                />
              </div>

              <div>
                <label className="label" htmlFor="merchant-address">Merchant Stellar address</label>
                <input
                  id="merchant-address"
                  value={merchantAddress}
                  onChange={(e) => setMerchantAddress(e.target.value)}
                  placeholder={wallet.address}
                  spellCheck={false}
                  className="field mono text-xs"
                />
                <p className="mt-1.5 text-xs text-slate-500">
                  Leave blank to use your own testnet address as the demo merchant (a self-payment) so the full flow can
                  be completed without another wallet.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-[1fr_1.1fr]">
                <div>
                  <label className="label" htmlFor="merchant-amount">Amount</label>
                  <input
                    id="merchant-amount"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="field mono font-semibold"
                  />
                </div>
                <div>
                  <span className="label">Asset</span>
                  <div className="grid grid-cols-2 gap-2">
                    {ASSETS.map((a) => (
                      <button
                        key={a.code}
                        type="button"
                        onClick={() => setAsset(a.code)}
                        className={`rounded-2xl border px-3 py-3.5 text-sm font-bold transition ${
                          asset === a.code
                            ? 'border-brand-300/50 bg-brand-300/[0.08] text-brand-100'
                            : 'border-white/[0.07] bg-black/20 text-slate-300 hover:border-white/[0.15]'
                        }`}
                      >
                        {a.code}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="label" htmlFor="merchant-memo">Order / memo <span className="normal-case tracking-normal text-slate-600">(optional)</span></label>
                <input
                  id="merchant-memo"
                  value={memo}
                  onChange={(e) => setMemo(e.target.value.slice(0, 28))}
                  placeholder="Order #1042"
                  className="field"
                />
              </div>

              {error && <ErrorNote>{error}</ErrorNote>}

              <Button full size="lg" onClick={openCheckout}>
                Open checkout <ArrowRight size={18} />
              </Button>
            </div>
          ) : (
            <div>
              <button
                onClick={() => setStage('configure')}
                className="mb-4 text-xs font-semibold text-slate-400 hover:text-white"
              >
                ← Edit merchant request
              </button>

              <div className="rounded-3xl border border-white/[0.07] bg-gradient-to-br from-mint-400/[0.07] to-transparent p-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-11 w-11 place-items-center rounded-2xl bg-mint-400/10 text-mint-300">
                      <Store size={21} />
                    </span>
                    <div>
                      <div className="font-display text-lg font-semibold text-white">{merchantName}</div>
                      <div className="text-[11px] text-slate-400">Merchant payment request</div>
                    </div>
                  </div>
                  <Badge tone="warning">Awaiting payment</Badge>
                </div>

                <div className="mt-6 text-center">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Amount due</div>
                  <div className="font-display mt-1 text-[42px] font-bold leading-none tracking-tight text-white">
                    {formatAmount(amount, 7)} <span className="text-brand-200">{asset}</span>
                  </div>
                  <div className="mt-2 text-xs text-slate-400">
                    ≈ {asset === 'XLM' ? `$${formatAmount(Number(amount) * 0.12, 2)}` : `$${formatAmount(amount, 2)}`} testnet estimate
                  </div>
                </div>

                <div className="mt-5 space-y-2.5 rounded-2xl border border-white/[0.06] bg-black/20 p-4 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <span className="shrink-0 text-slate-500">Paying from</span>
                    <span className="mono break-all text-right text-[11px] text-slate-200">{wallet.address}</span>
                  </div>
                  <div className="flex items-start justify-between gap-3 border-t border-white/[0.05] pt-2.5">
                    <span className="shrink-0 text-slate-500">Merchant wallet</span>
                    <span className="mono break-all text-right text-[11px] text-slate-200">{effectiveAddress}</span>
                  </div>
                  {memo.trim() && (
                    <div className="flex items-start justify-between gap-3 border-t border-white/[0.05] pt-2.5">
                      <span className="shrink-0 text-slate-500">Memo</span>
                      <span className="text-right text-slate-200">{memo.trim()}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-3 border-t border-white/[0.05] pt-2.5">
                    <span className="text-slate-500">Network fee</span>
                    <span className="mono text-slate-200">{networkFeeXlm()} XLM</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-white/[0.05] pt-2.5">
                    <span className="text-slate-500">Request ID</span>
                    <span className="mono text-[11px] text-slate-300">{requestId || '—'}</span>
                  </div>
                </div>

                {effectiveAddress === wallet.address && (
                  <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-sky-400/15 bg-sky-400/[0.07] p-3.5 text-[11px] leading-relaxed text-sky-100/80">
                    <TriangleAlert size={15} className="mt-0.5 shrink-0" />
                    Demo self-payment: the merchant address is your own testnet address, so the payment goes back to the
                    same account. Enter a different merchant address if you have one.
                  </div>
                )}

                {Number(amount) > available && account?.funded && (
                  <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-400/20 bg-amber-400/[0.07] p-3.5 text-[11px] leading-relaxed text-amber-100">
                    <TriangleAlert size={15} className="mt-0.5 shrink-0" />
                    Your {asset} balance ({formatAmount(available, 4)}) is lower than the amount due.
                  </div>
                )}

                <Button full size="lg" className="mt-5" onClick={() => setApprovalOpen(true)}>
                  <Fingerprint size={18} /> Pay {formatAmount(amount, 4)} {asset} with biometrics
                </Button>
              </div>

              <div className="mt-5 flex items-center gap-2 text-[11px] leading-relaxed text-slate-500">
                <Lock size={13} className="shrink-0 text-brand-300/80" />
                You will approve the exact merchant, amount and asset with your device credential before signing.
              </div>
            </div>
          )}
        </Card>

        <div className="space-y-5">
          <Card className="flex flex-col items-center">
            <div className="flex w-full items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Receipt size={16} className="text-brand-300" /> Payment request QR
              </div>
              <Badge tone="brand">{asset}</Badge>
            </div>
            <div className="mt-5 rounded-[26px] bg-white p-3.5">
              <QRCodeCanvas value={payUri} size={210} level="M" marginSize={1} fgColor="#07100b" className="h-auto w-full max-w-[210px] rounded-xl" />
            </div>
            <div className="mt-4 w-full rounded-2xl border border-white/[0.06] bg-black/20 p-3.5 text-center">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Amount</div>
              <div className="font-display mt-1 text-xl font-bold text-white">
                {formatAmount(amount, 7)} {asset}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">{merchantName}</div>
            </div>
            <CopyButton value={payUri} label="Copy payment URI" size="md" className="mt-4 justify-center" />
          </Card>

          <Card>
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldCheck size={16} className="text-brand-300" /> What gets verified
            </div>
            <div className="mt-4 space-y-3">
              {[
                ['Merchant identity', 'Name and Stellar address are shown exactly as entered before payment.'],
                ['Exact amount & asset', 'The signed transaction matches the request amount and asset.'],
                ['On-chain confirmation', 'The receipt includes the transaction hash and ledger from Stellar Testnet.'],
              ].map(([t, d]) => (
                <div key={t} className="flex gap-2.5">
                  <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-brand-300" />
                  <div>
                    <div className="text-xs font-semibold text-slate-200">{t}</div>
                    <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{d}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4">
              <InfoNote>
                Demo checkout on Stellar Testnet. No real funds move. Use a small test amount.
              </InfoNote>
            </div>
          </Card>
        </div>
      </div>

      <ApprovalModal
        open={approvalOpen}
        onClose={() => setApprovalOpen(false)}
        title="Approve merchant payment"
        description="Confirm with your device biometrics to sign and submit this payment."
        actionLabel={`Pay ${formatAmount(amount, 4)} ${asset}`}
        onApproved={payMerchant}
        details={
          <div className="rounded-2xl border border-white/[0.07] bg-black/20 p-4 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Merchant</span>
              <span className="font-semibold text-white">{merchantName}</span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="text-slate-500">Amount</span>
              <span className="mono font-bold text-white">
                {formatAmount(amount, 7)} {asset}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="text-slate-500">Merchant wallet</span>
              <span className="mono text-slate-200">{shorten(effectiveAddress, 10, 6)}</span>
            </div>
            {memo.trim() && (
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="text-slate-500">Memo</span>
                <span className="text-slate-200">{memo.trim()}</span>
              </div>
            )}
          </div>
        }
      />
    </div>
  );
}
