import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CopyButton,
  PageHeader,
  Spinner,
} from '../components/ui';
import { formatAmount, formatDate, shorten } from '../lib/format';
import {
  explorerAccountUrl,
  explorerTxUrl,
  fetchTransactionDetails,
  type TransactionDetails as TxDetails,
} from '../lib/stellar';
import type { ActivityItem } from '../lib/types';
import { useWallet } from '../state/WalletContext';

export default function TransactionDetails() {
  const { hash = '' } = useParams();
  const location = useLocation();
  const stateTx = (location.state as { tx?: ActivityItem } | null)?.tx;
  const { wallet, transactions } = useWallet();
  const [details, setDetails] = useState<TxDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const localTx = stateTx ?? transactions.find((t) => t.hash === hash);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    fetchTransactionDetails(hash, wallet?.address)
      .then((res) => {
        if (cancelled) return;
        if (res) setDetails(res);
        else if (!localTx) setNotFound(true);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hash, wallet?.address]);

  const op = localTx ?? details?.operations[0];
  const isIncoming = op ? op.direction === 'in' : details?.sourceAccount === wallet?.address ? false : true;
  const status = op?.status ?? (details ? (details.successful ? 'confirmed' : 'failed') : 'confirmed');
  const amount = op?.amount ?? '0';
  const asset = op?.asset ?? 'XLM';
  const counterparty = op?.counterparty ?? details?.sourceAccount ?? '';
  const createdAt = op?.createdAt ?? details?.createdAt ?? new Date().toISOString();
  const fee = op?.fee ?? details?.fee ?? '0.00001';
  const ledger = details?.ledger ?? op?.ledger;
  const memo = op?.memo ?? details?.memo;

  return (
    <div className="animate-rise mx-auto max-w-3xl">
      <PageHeader
        title="Transaction details"
        subtitle="On-chain record from Stellar Testnet Horizon."
        back="/activity"
      />

      {loading && !op ? (
        <Card>
          <Spinner label="Fetching transaction from Stellar Testnet…" />
        </Card>
      ) : notFound && !op ? (
        <Card className="text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-3xl bg-amber-400/10 text-amber-200">
            <TriangleAlert size={26} />
          </div>
          <h2 className="font-display mt-4 text-xl font-semibold text-white">Transaction not found</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-slate-400">
            Horizon did not return a record for this hash. It may still be propagating — try again in a few seconds.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Link to="/activity">
              <Button variant="secondary">
                <ArrowLeft size={15} /> Back to activity
              </Button>
            </Link>
            <a href={explorerTxUrl(hash)} target="_blank" rel="noreferrer">
              <Button>
                Check explorer <ExternalLink size={15} />
              </Button>
            </a>
          </div>
        </Card>
      ) : (
        <div className="space-y-5">
          <Card className="relative overflow-hidden text-center">
            <div
              className={`pointer-events-none absolute -top-24 left-1/2 h-56 w-72 -translate-x-1/2 rounded-full blur-[80px] ${
                isIncoming ? 'bg-emerald-400/12' : 'bg-brand-300/12'
              }`}
            />
            <div className="relative">
              <div
                className={`mx-auto grid h-14 w-14 place-items-center rounded-3xl ${
                  isIncoming ? 'bg-emerald-400/10 text-emerald-300' : 'bg-brand-300/10 text-brand-200'
                }`}
              >
                {isIncoming ? <ArrowDownLeft size={26} /> : <ArrowUpRight size={26} />}
              </div>
              <div className="mt-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                {isIncoming ? 'Received' : 'Sent'} · {asset}
              </div>
              <div className={`font-display mt-2 text-4xl font-bold tracking-tight ${isIncoming ? 'text-emerald-300' : 'text-white'}`}>
                {isIncoming ? '+' : '-'}
                {formatAmount(amount, 7)} <span className="text-2xl text-slate-400">{asset}</span>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                {status === 'confirmed' ? (
                  <Badge tone="success"><CheckCircle2 size={11} /> Confirmed on Stellar Testnet</Badge>
                ) : status === 'failed' ? (
                  <Badge tone="danger"><TriangleAlert size={11} /> Failed</Badge>
                ) : (
                  <Badge tone="warning"><Clock size={11} /> Pending</Badge>
                )}
                {op?.source === 'local' && <Badge tone="neutral">locally recorded</Badge>}
              </div>
            </div>
          </Card>

          <div className="grid gap-5 md:grid-cols-2">
            <Card>
              <h2 className="font-display text-base font-semibold text-white">Parties</h2>
              <div className="mt-4 space-y-3">
                <div className="rounded-2xl border border-white/[0.06] bg-black/20 p-4">
                  <div className="label mb-1.5">From</div>
                  {isIncoming ? (
                    <>
                      <div className="mono break-all text-xs leading-relaxed text-slate-200">{counterparty || '—'}</div>
                      <div className="mt-2 flex gap-2">
                        <CopyButton value={counterparty} />
                        <a href={explorerAccountUrl(counterparty)} target="_blank" rel="noreferrer">
                          <Button size="sm" variant="secondary" className="h-7 px-2.5 text-[11px]">Explorer</Button>
                        </a>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="mono break-all text-xs leading-relaxed text-slate-200">{wallet?.address ?? '—'}</div>
                      <div className="mt-2"><CopyButton value={wallet?.address ?? ''} /></div>
                    </>
                  )}
                </div>
                <div className="rounded-2xl border border-white/[0.06] bg-black/20 p-4">
                  <div className="label mb-1.5">To</div>
                  {isIncoming ? (
                    <>
                      <div className="mono break-all text-xs leading-relaxed text-slate-200">{wallet?.address ?? '—'}</div>
                      <div className="mt-2"><CopyButton value={wallet?.address ?? ''} /></div>
                    </>
                  ) : (
                    <>
                      <div className="mono break-all text-xs leading-relaxed text-slate-200">{counterparty || '—'}</div>
                      <div className="mt-2 flex gap-2">
                        <CopyButton value={counterparty} />
                        <a href={explorerAccountUrl(counterparty)} target="_blank" rel="noreferrer">
                          <Button size="sm" variant="secondary" className="h-7 px-2.5 text-[11px]">Explorer</Button>
                        </a>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </Card>

            <Card>
              <h2 className="font-display text-base font-semibold text-white">Transaction record</h2>
              <div className="mt-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-3.5 py-3">
                  <span className="text-slate-500">Network</span>
                  <span className="font-semibold text-slate-200">Stellar Testnet</span>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-3.5 py-3">
                  <span className="text-slate-500">Date</span>
                  <span className="font-semibold text-slate-200">{formatDate(createdAt)}</span>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-3.5 py-3">
                  <span className="text-slate-500">Network fee</span>
                  <span className="mono font-semibold text-slate-200">{fee} XLM</span>
                </div>
                {ledger && (
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-3.5 py-3">
                    <span className="text-slate-500">Ledger</span>
                    <span className="mono font-semibold text-slate-200">#{ledger}</span>
                  </div>
                )}
                {memo && (
                  <div className="flex items-start justify-between gap-3 rounded-xl bg-white/[0.03] px-3.5 py-3">
                    <span className="shrink-0 text-slate-500">Memo</span>
                    <span className="break-words text-right font-semibold text-slate-200">{memo}</span>
                  </div>
                )}
                {details?.operations && details.operations.length > 1 && (
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-3.5 py-3">
                    <span className="text-slate-500">Operations</span>
                    <span className="font-semibold text-slate-200">{details.operations.length}</span>
                  </div>
                )}
              </div>
            </Card>
          </div>

          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="label mb-1">Transaction hash</div>
                <div className="mono break-all text-xs leading-relaxed text-slate-300">{hash}</div>
              </div>
              <CopyButton value={hash} />
            </div>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <a href={explorerTxUrl(hash)} target="_blank" rel="noreferrer">
                <Button>
                  <ExternalLink size={16} /> Open in Stellar Explorer
                </Button>
              </a>
              <Link to="/activity">
                <Button variant="secondary">
                  <ArrowLeft size={15} /> Back to activity
                </Button>
              </Link>
            </div>
          </Card>

          <div className="flex items-center justify-center gap-2 text-[11px] text-slate-600">
            <ShieldCheck size={13} /> Details read from Stellar Testnet Horizon · {shorten(hash, 10, 8)}
          </div>
        </div>
      )}
    </div>
  );
}
