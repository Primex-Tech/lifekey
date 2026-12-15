import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, RefreshCw, Search, Clock } from 'lucide-react';
import { useWallet } from '../state/WalletContext';
import { formatAmount, formatDate, shorten } from '../lib/format';
import { Badge, Button, Card, EmptyState, PageHeader, Spinner } from '../components/ui';

type Filter = 'all' | 'in' | 'out';

export default function Activity() {
  const { transactions, txLoading, refreshTransactions, wallet } = useWallet();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  const items = useMemo(() => {
    return transactions.filter((tx) => {
      if (filter !== 'all' && tx.direction !== filter) return false;
      if (!query.trim()) return true;
      const q = query.trim().toLowerCase();
      return (
        tx.counterparty.toLowerCase().includes(q) ||
        tx.hash.toLowerCase().includes(q) ||
        tx.asset.toLowerCase().includes(q) ||
        (tx.memo ?? '').toLowerCase().includes(q)
      );
    });
  }, [transactions, filter, query]);

  const filters: Array<{ id: Filter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'in', label: 'Received' },
    { id: 'out', label: 'Sent' },
  ];

  return (
    <div className="animate-rise">
      <PageHeader
        title="Activity"
        subtitle="Every incoming and outgoing transaction on your Stellar Testnet account."
        right={
          <Button size="sm" variant="secondary" loading={txLoading} onClick={() => refreshTransactions()}>
            <RefreshCw size={13} /> Refresh
          </Button>
        }
      />

      <Card className="mb-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-1.5 rounded-2xl border border-white/[0.06] bg-black/20 p-1.5">
            {filters.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  filter === f.id ? 'bg-brand-300 text-ink-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative sm:w-72">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search address, hash, memo…"
              className="field py-2.5 pl-10 text-xs"
            />
          </div>
        </div>
      </Card>

      {txLoading && transactions.length === 0 ? (
        <Card>
          <Spinner label="Loading transactions from Stellar Testnet…" />
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Clock size={20} />}
            title={transactions.length === 0 ? 'No activity yet' : 'No matching transactions'}
            text={
              transactions.length === 0
                ? 'Once you send or receive XLM, your payments will show up here with their on-chain status.'
                : 'Try a different filter or clear your search.'
            }
            action={
              transactions.length === 0 ? (
                <Link to="/receive">
                  <Button size="sm">Receive funds</Button>
                </Link>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <Card padded={false} className="overflow-hidden">
          <div className="divide-y divide-white/[0.05]">
            {items.map((tx) => (
              <Link
                key={tx.id}
                to={`/tx/${tx.hash}`}
                state={{ tx }}
                className="flex items-center gap-3.5 px-4 py-4 transition hover:bg-white/[0.035] sm:px-6"
              >
                <span
                  className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${
                    tx.direction === 'in' ? 'bg-emerald-400/10 text-emerald-300' : 'bg-brand-300/10 text-brand-200'
                  }`}
                >
                  {tx.direction === 'in' ? <ArrowDownLeft size={19} /> : <ArrowUpRight size={19} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-white">
                      {tx.kind === 'create' ? 'Account funded' : tx.direction === 'in' ? 'Received' : 'Sent'}
                    </span>
                    <Badge tone={tx.status === 'confirmed' ? 'success' : tx.status === 'failed' ? 'danger' : 'warning'}>
                      {tx.status}
                    </Badge>
                    {tx.source === 'local' && <Badge tone="neutral">local</Badge>}
                  </div>
                  <div className="mt-1 truncate text-[11px] text-slate-500">
                    {tx.direction === 'in' ? 'From' : 'To'} <span className="mono">{shorten(tx.counterparty, 8, 6)}</span>
                    <span className="mx-1.5 text-slate-700">·</span>
                    {formatDate(tx.createdAt)}
                    {tx.memo && (
                      <>
                        <span className="mx-1.5 text-slate-700">·</span>
                        <span className="text-slate-400">“{tx.memo}”</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <div className={`mono text-sm font-bold ${tx.direction === 'in' ? 'text-emerald-300' : 'text-white'}`}>
                    {tx.direction === 'in' ? '+' : '-'}
                    {formatAmount(tx.amount, 4)} {tx.asset}
                  </div>
                  <div className="mono mt-0.5 hidden text-[11px] text-slate-600 sm:block">
                    {shorten(tx.hash, 6, 4)}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </Card>
      )}

      {wallet && (
        <p className="mt-4 text-center text-[11px] text-slate-600">
          Activity is read directly from Stellar Testnet Horizon. Newly submitted payments may take a few seconds to appear.
        </p>
      )}
    </div>
  );
}
