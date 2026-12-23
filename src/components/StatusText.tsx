import { CheckCircle2, Clock, ShieldAlert, XCircle } from 'lucide-react';
import type { PaymentStatus } from '../lib/types.ts';

const LABELS: Record<
  PaymentStatus,
  { text: string; className: string; kind: 'ok' | 'warn' | 'err' }
> = {
  NOT_REQUIRED: {
    text: 'Acceso gratuito',
    className: 'text-[#15803D] dark:text-emerald-400',
    kind: 'ok',
  },
  PAID: {
    text: 'Pagado',
    className: 'text-[#15803D] dark:text-emerald-400',
    kind: 'ok',
  },
  PENDING: {
    text: 'Pago pendiente',
    className: 'text-[#B45309] dark:text-amber-400',
    kind: 'warn',
  },
  REVIEW: {
    text: 'En revisión',
    className: 'text-[#B45309] dark:text-amber-400',
    kind: 'warn',
  },
  REJECTED: {
    text: 'Rechazado',
    className: 'text-[#B91C1C] dark:text-rose-400',
    kind: 'err',
  },
};

export function PaymentStatusText({ status }: { status: PaymentStatus }) {
  const cfg = LABELS[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${cfg.className}`}>
      {cfg.kind === 'ok' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
      {cfg.kind === 'warn' && <Clock className="h-3.5 w-3.5 shrink-0" />}
      {cfg.kind === 'err' && <XCircle className="h-3.5 w-3.5 shrink-0" />}
      <span>{cfg.text}</span>
    </span>
  );
}

export function ChecksumStatusText({ verified }: { verified: boolean }) {
  if (verified) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D] dark:text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>SHA-256 verificado</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B45309] dark:text-amber-400 whitespace-nowrap">
      <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
      <span>Sin verificar</span>
    </span>
  );
}
