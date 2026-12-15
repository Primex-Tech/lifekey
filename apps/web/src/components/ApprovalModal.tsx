import { useEffect, useState, type ReactNode } from 'react';
import { CheckCircle2, Fingerprint, KeyRound, Loader2, ShieldCheck, TriangleAlert } from 'lucide-react';
import { assertPasskey } from '../lib/passkey';
import { useWallet } from '../state/WalletContext';
import { Button, Modal } from './ui';

export default function ApprovalModal({
  open,
  onClose,
  title = 'Approve with biometrics',
  description,
  details,
  actionLabel = 'Approve',
  onApproved,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  details?: ReactNode;
  actionLabel?: string;
  onApproved: () => Promise<void> | void;
}) {
  const { wallet } = useWallet();
  const [phase, setPhase] = useState<'idle' | 'biometric' | 'sending' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [allowDemo, setAllowDemo] = useState(false);
  const [method, setMethod] = useState<'passkey' | 'demo' | null>(null);

  useEffect(() => {
    if (open) {
      setPhase('idle');
      setError(null);
      setAllowDemo(false);
      setMethod(null);
    }
  }, [open]);

  async function approveWithBiometrics() {
    setError(null);
    setPhase('biometric');
    try {
      const result = await assertPasskey({
        walletId: wallet?.walletId,
        credentialId: wallet?.passkeyCredentialId,
        remoteRegistered: wallet?.passkeyRegistered,
      });
      if (!result.verified) throw new Error('Biometric verification was not completed.');
      setMethod('passkey');
      await finalize();
    } catch (err: any) {
      setPhase('idle');
      setAllowDemo(true);
      const message = err?.name === 'NotAllowedError' ? 'Biometric prompt was cancelled or timed out.' : err?.message ?? 'Passkey verification failed on this device.';
      setError(message);
    }
  }

  async function approveDemo() {
    setError(null);
    setMethod('demo');
    await finalize();
  }

  async function finalize() {
    setPhase('sending');
    try {
      await onApproved();
      setPhase('done');
      setTimeout(() => onClose(), 650);
    } catch (err: any) {
      setPhase('idle');
      setError(err?.message ?? 'Could not complete the transaction.');
    }
  }

  const busy = phase === 'biometric' || phase === 'sending';

  return (
    <Modal open={open} onClose={busy ? () => undefined : onClose} title={title} subtitle={description}>
      <div className="space-y-4">
        {details}

        <div className="rounded-2xl border border-white/[0.07] bg-black/20 p-4">
          <div className="flex items-center gap-3">
            <div className="relative grid h-12 w-12 place-items-center rounded-2xl bg-brand-300/10 text-brand-200">
              {phase === 'biometric' ? (
                <Fingerprint size={26} className="animate-pulse" />
              ) : phase === 'done' ? (
                <CheckCircle2 size={26} className="text-emerald-300" />
              ) : phase === 'sending' ? (
                <Loader2 size={24} className="animate-spin" />
              ) : (
                <Fingerprint size={26} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                {phase === 'biometric'
                  ? 'Waiting for biometric approval…'
                  : phase === 'sending'
                    ? 'Signing and submitting…'
                    : phase === 'done'
                      ? 'Approved'
                      : 'Ready for biometric approval'}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                {phase === 'done'
                  ? 'Your device credential authorized the action.'
                  : 'Your fingerprint or face unlocks the device credential. It is never sent to LIFEKEY.'}
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div className="flex gap-2.5 rounded-2xl border border-amber-400/20 bg-amber-400/[0.08] px-4 py-3 text-xs leading-relaxed text-amber-100">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" />
            <div>
              <div className="font-semibold">{error}</div>
              <div className="mt-0.5 text-amber-100/70">
                You can try biometrics again, or use the simulator fallback for this hackathon demo.
              </div>
            </div>
          </div>
        )}

        {phase !== 'done' && (
          <div className="space-y-2.5">
            <Button full size="lg" loading={busy} onClick={approveWithBiometrics}>
              <Fingerprint size={18} /> {phase === 'biometric' ? 'Waiting for biometrics…' : actionLabel}
            </Button>
            {allowDemo && (
              <Button full variant="secondary" disabled={busy} onClick={approveDemo}>
                <KeyRound size={16} /> Simulate biometric approval (demo)
              </Button>
            )}
            {!allowDemo && (
              <p className="flex items-start gap-2 px-1 text-[11px] leading-relaxed text-slate-500">
                <ShieldCheck size={13} className="mt-0.5 shrink-0 text-brand-300/70" />
                If this device has no passkey, LIFEKEY will offer a clearly-labelled demo fallback after the prompt.
              </p>
            )}
          </div>
        )}
        {method === 'demo' && phase === 'done' && (
          <p className="text-center text-[11px] text-amber-200/70">Simulated approval used for this demo.</p>
        )}
      </div>
    </Modal>
  );
}
