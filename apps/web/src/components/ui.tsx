import {
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { ArrowLeft, Check, Copy, Loader2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { classNames, shorten } from '../lib/format';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  full?: boolean;
}

const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-300 text-ink-950 hover:bg-brand-200 shadow-[0_12px_30px_-12px_rgba(198,255,74,0.7)] font-bold',
  secondary: 'bg-white/[0.07] text-white hover:bg-white/[0.12] border border-white/[0.08]',
  ghost: 'text-slate-300 hover:text-white hover:bg-white/[0.06]',
  danger: 'bg-red-500/15 text-red-300 hover:bg-red-500/25 border border-red-400/20',
  outline: 'border border-brand-300/40 text-brand-200 hover:bg-brand-300/10',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-[13px] rounded-xl gap-1.5',
  md: 'h-12 px-5 text-sm rounded-2xl gap-2',
  lg: 'h-14 px-6 text-[15px] rounded-2xl gap-2.5',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  full,
  className,
  children,
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={classNames(
        'inline-flex items-center justify-center font-semibold transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-brand-300/60 disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.98]',
        variants[variant],
        sizes[size],
        full && 'w-full',
        className,
      )}
    >
      {loading && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  );
}

export function Card({
  children,
  className,
  padded = true,
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return <div className={classNames('card', padded && 'p-5 sm:p-6', className)}>{children}</div>;
}

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'brand' | 'info';
  className?: string;
}) {
  const tones = {
    neutral: 'bg-white/[0.06] text-slate-300 border-white/[0.08]',
    success: 'bg-emerald-400/10 text-emerald-300 border-emerald-400/20',
    warning: 'bg-amber-400/10 text-amber-200 border-amber-400/20',
    danger: 'bg-red-400/10 text-red-300 border-red-400/20',
    brand: 'bg-brand-300/10 text-brand-200 border-brand-300/25',
    info: 'bg-sky-400/10 text-sky-300 border-sky-400/20',
  };
  return (
    <span
      className={classNames(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-wide',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  children,
  title,
  subtitle,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: string;
  subtitle?: string;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className={classNames(
          'glass-strong animate-rise relative max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl p-5 sm:rounded-3xl sm:p-6',
          wide ? 'sm:max-w-2xl' : 'sm:max-w-md',
        )}
      >
        {(title || subtitle) && (
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              {title && <h2 className="font-display text-xl font-semibold text-white">{title}</h2>}
              {subtitle && <p className="mt-1 text-sm leading-relaxed text-slate-400">{subtitle}</p>}
            </div>
            <button
              onClick={onClose}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/[0.06] text-slate-300 transition hover:bg-white/[0.12] hover:text-white"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400">
      <Loader2 className="animate-spin text-brand-300" size={18} />
      {label ?? 'Loading…'}
    </div>
  );
}

export function CopyButton({
  value,
  label = 'Copy',
  size = 'sm',
  className,
}: {
  value: string;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const input = document.createElement('textarea');
      input.value = value;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      input.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }
  return (
    <button
      type="button"
      onClick={copy}
      className={classNames(
        'inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.05] font-semibold text-slate-200 transition hover:bg-white/[0.1]',
        size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2.5 text-sm',
        className,
      )}
    >
      {copied ? <Check size={14} className="text-brand-300" /> : <Copy size={14} />}
      {copied ? 'Copied' : label}
    </button>
  );
}

export function PageHeader({
  title,
  subtitle,
  back,
  right,
}: {
  title: string;
  subtitle?: string;
  back?: string;
  right?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
      <div>
        {back && (
          <Link
            to={back}
            className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-slate-400 transition hover:text-brand-200"
          >
            <ArrowLeft size={14} /> Back
          </Link>
        )}
        <h1 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-400">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function AssetGlyph({
  code,
  color,
  glyph,
  size = 'md',
}: {
  code: string;
  color?: string;
  glyph?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dims = size === 'lg' ? 'h-12 w-12 text-lg' : size === 'sm' ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-sm';
  return (
    <span
      className={classNames('grid shrink-0 place-items-center rounded-full font-display font-bold', dims)}
      style={{
        color: color ?? '#d7ff5f',
        background: `${color ?? '#d7ff5f'}1a`,
        border: `1px solid ${color ?? '#d7ff5f'}33`,
      }}
    >
      {glyph ?? code.slice(0, 1)}
    </span>
  );
}

export function AddressPill({ address, className }: { address: string; className?: string }) {
  return (
    <span className={classNames('inline-flex items-center gap-2', className)}>
      <span className="mono text-xs text-slate-400">{shorten(address, 6, 6)}</span>
      <CopyButton value={address} label="" className="px-2 py-1" />
    </span>
  );
}

export function TextInput({
  label,
  hint,
  error,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string; error?: string }) {
  return (
    <label className="block">
      {label && <span className="label">{label}</span>}
      <input {...rest} className={classNames('field', error && 'border-red-400/50', className)} />
      {error ? (
        <span className="mt-1.5 block text-xs text-red-300">{error}</span>
      ) : hint ? (
        <span className="mt-1.5 block text-xs text-slate-500">{hint}</span>
      ) : null}
    </label>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon?: ReactNode;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      {icon && (
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white/[0.04] text-slate-400">{icon}</div>
      )}
      <div className="mt-3 text-sm font-semibold text-slate-200">{title}</div>
      {text && <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm leading-relaxed text-red-200">
      {children}
    </div>
  );
}

export function InfoNote({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-sky-400/15 bg-sky-400/[0.07] px-4 py-3 text-xs leading-relaxed text-sky-100/80">
      {children}
    </div>
  );
}
