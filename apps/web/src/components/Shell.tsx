import { NavLink, Outlet } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Compass,
  Home,
  Settings,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { useWallet } from '../state/WalletContext';
import { classNames, shorten } from '../lib/format';
import { Badge } from './ui';

const NAV = [
  { to: '/home', label: 'Home', icon: Home },
  { to: '/activity', label: 'Activity', icon: Clock },
  { to: '/send', label: 'Send', icon: ArrowUpRight },
  { to: '/receive', label: 'Receive', icon: ArrowDownLeft },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function Logo({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div className="relative grid h-10 w-10 place-items-center overflow-hidden rounded-2xl bg-gradient-to-br from-brand-200 to-mint-400 shadow-[0_10px_30px_-10px_rgba(198,255,74,0.65)]">
        <div className="absolute inset-0 opacity-30 [background:radial-gradient(circle_at_30%_25%,white,transparent_55%)]" />
        <svg viewBox="0 0 32 32" className="relative h-6 w-6 text-ink-950" fill="none">
          <circle cx="12.5" cy="15.5" r="5" stroke="currentColor" strokeWidth="2.4" />
          <circle cx="12.5" cy="15.5" r="1.5" fill="currentColor" />
          <path d="M17.5 15.5H27v3h-3v2.6h-3.2V18.5h-3.3z" fill="currentColor" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className="font-display text-[17px] font-bold tracking-[0.14em] text-white">LIFEKEY</div>
          <div className="text-[10px] font-medium uppercase tracking-[0.16em] text-slate-500">Self-custody wallet</div>
        </div>
      )}
    </div>
  );
}

export { Logo };

export default function Shell() {
  const { wallet, networkOnline, backendOnline } = useWallet();
  if (!wallet) return null;

  return (
    <div className="min-h-dvh lg:flex">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[252px] flex-col border-r border-white/[0.06] bg-ink-950/70 px-5 py-6 backdrop-blur-2xl lg:flex">
        <div className="px-2">
          <Logo />
        </div>

        <nav className="mt-9 flex-1 space-y-1.5">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                classNames(
                  'group flex items-center gap-3 rounded-2xl px-3.5 py-3 text-sm font-semibold transition-all',
                  isActive
                    ? 'bg-brand-300/[0.11] text-brand-100 shadow-[inset_0_0_0_1px_rgba(198,255,74,0.16)]'
                    : 'text-slate-400 hover:bg-white/[0.045] hover:text-white',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={classNames(
                      'grid h-8 w-8 place-items-center rounded-xl transition',
                      isActive ? 'bg-brand-300 text-ink-950' : 'bg-white/[0.05] text-slate-400 group-hover:text-white',
                    )}
                  >
                    <Icon size={16} strokeWidth={2.2} />
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="space-y-3">
          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <ShieldCheck size={15} className="text-brand-300" /> Protected by passkeys
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
              Biometrics unlock your device credential. LIFEKEY never sees your secret key.
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3.5">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={classNames(
                    'h-1.5 w-1.5 rounded-full',
                    networkOnline === false ? 'bg-red-400' : 'bg-brand-300 shadow-[0_0_8px_rgba(198,255,74,0.8)]',
                  )}
                />
                Stellar Testnet
              </span>
              <Badge tone="brand" className="px-2 py-0.5 text-[9px]">
                DEMO
              </Badge>
            </div>
            <div className="mono mt-2 truncate text-[11px] text-slate-400">{shorten(wallet.address, 8, 6)}</div>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1 lg:pl-[252px]">
        <header className="sticky top-0 z-20 border-b border-white/[0.05] bg-ink-950/70 backdrop-blur-xl lg:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <Logo compact />
            <div className="flex items-center gap-2">
              <Badge tone={networkOnline === false ? 'danger' : 'brand'}>
                <span
                  className={classNames(
                    'h-1.5 w-1.5 rounded-full',
                    networkOnline === false ? 'bg-red-400' : 'bg-brand-300',
                  )}
                />
                Testnet
              </Badge>
              <span className="mono max-w-[120px] truncate rounded-full border border-white/[0.07] bg-white/[0.04] px-3 py-1.5 text-[11px] text-slate-300">
                {shorten(wallet.address, 5, 4)}
              </span>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 pb-32 pt-5 sm:px-7 sm:pt-8 lg:pb-12 lg:pt-9">
          <Outlet />
        </main>

        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-3 lg:hidden">
          <nav className="glass-strong pointer-events-auto mx-auto flex max-w-lg items-center justify-between rounded-[26px] px-2 py-2">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  classNames(
                    'flex flex-1 flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[10px] font-semibold transition',
                    isActive ? 'bg-brand-300/[0.13] text-brand-200' : 'text-slate-500 hover:text-slate-200',
                  )
                }
              >
                <Icon size={18} strokeWidth={2.2} />
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </div>
    </div>
  );
}
