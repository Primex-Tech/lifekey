import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  Link2,
  QrCode,
  RefreshCw,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatAmount, shorten } from '../lib/format';
import { ASSETS, explorerAccountUrl } from '../lib/stellar';
import { useWallet } from '../state/WalletContext';
import {
  Badge,
  Button,
  Card,
  CopyButton,
  ErrorNote,
  InfoNote,
  PageHeader,
} from '../components/ui';

interface PaymentRequest {
  id: string;
  amount: string;
  asset: string;
  memo: string;
  uri: string;
  remote: boolean;
}

export default function Receive() {
  const { wallet, backendOnline } = useWallet();
  const [amount, setAmount] = useState('');
  const [asset, setAsset] = useState('XLM');
  const [memo, setMemo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [request, setRequest] = useState<PaymentRequest | null>(null);
  const qrRef = useRef<HTMLCanvasElement>(null);

  if (!wallet) return null;

  const qrValue = request?.uri ?? wallet.address;
  const paymentPageLink = useMemo(() => {
    if (!request) return '';
    const p = new URLSearchParams({
      merchant: 'LIFEKEY payment request',
      to: wallet.address,
      amount: request.amount,
      asset: request.asset,
      memo: request.memo,
      request: request.id,
    });
    return `/merchant?${p.toString()}`;
  }, [request, wallet.address]);

  async function createRequest() {
    setError(null);
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) {
      setError('Enter an amount greater than zero to create a payment request.');
      return;
    }
    setBusy(true);
    try {
      let id = `local-${Date.now().toString(36)}`;
      let remote = false;
      if (wallet?.walletId && backendOnline) {
        try {
          const created = await api.createPaymentRequest({
            wallet_id: wallet.walletId,
            merchant_name: 'LIFEKEY payment request',
            merchant_address: wallet.address,
            amount: n,
            asset,
            memo: memo.trim() || undefined,
          });
          id = created.request_id;
          remote = true;
        } catch {
          // fall back to a local request
        }
      }
      const params = new URLSearchParams({
        to: wallet!.address,
        amount: String(n),
        asset,
        ...(memo.trim() ? { memo: memo.trim() } : {}),
        request: id,
      });
      const uri = `lifekey:pay?${params.toString()}`;
      setRequest({ id, amount: String(n), asset, memo: memo.trim(), uri, remote });
    } finally {
      setBusy(false);
    }
  }

  function downloadQr() {
    const canvas = qrRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = request ? `lifekey-request-${shorten(request.id, 6, 4)}.png` : `lifekey-address-${wallet!.address.slice(0, 8)}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  async function share() {
    const text = request ? request.uri : wallet!.address;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'LIFEKEY payment details', text });
      } else {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // user cancelled share
    }
  }

  return (
    <div className="animate-rise">
      <PageHeader
        title="Receive payment"
        subtitle="Share your public address or create a payment request with an exact amount and asset."
        right={<Badge tone="brand"><ShieldCheck size={11} /> Public address only</Badge>}
      />

      <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
        <Card className="flex flex-col items-center">
          <div className="flex w-full items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <QrCode size={17} className="text-brand-300" />
              {request ? 'Payment request QR' : 'Your wallet QR'}
            </div>
            {request ? <Badge tone="brand">Request</Badge> : <Badge tone="success">Address</Badge>}
          </div>

          <div className="relative mt-5 rounded-[30px] bg-white p-4 shadow-[0_24px_60px_-24px_rgba(198,255,74,0.45)]">
            <QRCodeCanvas
              ref={qrRef}
              value={qrValue}
              size={272}
              level="M"
              marginSize={1}
              bgColor="#ffffff"
              fgColor="#07100b"
              className="h-auto w-full max-w-[272px] rounded-xl"
            />
          </div>

          {request && (
            <div className="mt-4 w-full rounded-2xl border border-brand-300/20 bg-brand-300/[0.07] p-4 text-center">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-brand-200/70">Requesting</div>
              <div className="font-display mt-1 text-2xl font-bold text-white">
                {formatAmount(request.amount, 7)} {request.asset}
              </div>
              {request.memo && <div className="mt-1 text-xs text-slate-400">“{request.memo}”</div>}
              <div className="mono mt-2 text-[10px] text-slate-500">Request ID: {request.id}</div>
            </div>
          )}

          <div className="mt-5 flex w-full flex-wrap items-center justify-center gap-2">
            <CopyButton value={request ? request.uri : wallet.address} label={request ? 'Copy request' : 'Copy address'} size="md" />
            <Button variant="secondary" size="sm" className="h-[38px]" onClick={downloadQr}>
              <Download size={14} /> Save QR
            </Button>
            <Button variant="secondary" size="sm" className="h-[38px]" onClick={share}>
              <Share2 size={14} /> Share
            </Button>
          </div>

          <div className="mt-4 w-full rounded-2xl border border-white/[0.06] bg-black/20 p-3.5">
            <div className="label mb-1.5">Wallet address</div>
            <div className="mono break-all text-[11px] leading-relaxed text-slate-300">{wallet.address}</div>
          </div>

          <a
            href={explorerAccountUrl(wallet.address)}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-brand-200"
          >
            View account on Stellar explorer <ExternalLink size={12} />
          </a>
        </Card>

        <div className="space-y-5">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">Create a payment request</h2>
                <p className="mt-0.5 text-xs text-slate-400">Ask for a specific amount and asset</p>
              </div>
              {request && (
                <button
                  onClick={() => {
                    setRequest(null);
                    setAmount('');
                    setMemo('');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white"
                >
                  <RefreshCw size={13} /> Reset QR
                </button>
              )}
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="request-amount">
                  Amount
                </label>
                <input
                  id="request-amount"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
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

            <div className="mt-4">
              <label className="label" htmlFor="request-memo">
                What is this for? <span className="normal-case tracking-normal text-slate-600">(optional)</span>
              </label>
              <input
                id="request-memo"
                value={memo}
                onChange={(e) => setMemo(e.target.value.slice(0, 28))}
                placeholder="e.g. Lunch, invoice #24"
                className="field"
              />
            </div>

            {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}

            <Button full size="lg" className="mt-5" loading={busy} onClick={createRequest}>
              {request ? 'Update payment request' : 'Generate payment request'} <ArrowRight size={18} />
            </Button>

            {request && (
              <div className="mt-4 space-y-3">
                <div className="flex items-center gap-2 rounded-2xl border border-emerald-400/15 bg-emerald-400/[0.06] px-4 py-3 text-xs text-emerald-200">
                  <CheckCircle2 size={15} /> Request ready — QR updated on the left
                  {request.remote && <Badge tone="success" className="ml-auto">synced</Badge>}
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <CopyButton value={request.uri} label="Copy payment URI" size="md" className="justify-center sm:flex-1" />
                  <Link to={paymentPageLink} className="sm:flex-1">
                    <Button full variant="secondary">
                      <Link2 size={15} /> Open payment page
                    </Button>
                  </Link>
                </div>
              </div>
            )}
          </Card>

          <Card>
            <h3 className="font-display text-base font-semibold text-white">How someone pays you</h3>
            <div className="mt-4 space-y-3">
              {[
                ['1', 'They scan your QR or open the payment link', 'The QR encodes your public address or the payment request — never a private key.'],
                ['2', 'They review and approve', 'They see your address, amount, asset and fee before biometric approval in their own wallet.'],
                ['3', 'Stellar settles the payment', 'Funds arrive in your wallet and the payment appears in Activity.'],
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
                Testnet only: these QR codes request test XLM or test USDC. No real funds can be received at this
                address.
              </InfoNote>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
