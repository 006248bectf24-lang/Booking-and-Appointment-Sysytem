const STATUS_MAP: Record<string, { label: string; classes: string; dot: string; pulse?: boolean }> = {
  PENDING: {
    label: 'Pending Hold',
    classes: 'bg-amber-50 text-amber-900 border-amber-200',
    dot: 'bg-amber-500',
    pulse: true,
  },
  CONFIRMED: {
    label: 'Confirmed',
    classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-500',
  },
  CANCELLED: {
    label: 'Cancelled',
    classes: 'bg-rose-50 text-rose-800 border-rose-200',
    dot: 'bg-rose-500',
  },
  COMPLETED: {
    label: 'Completed',
    classes: 'bg-sky-50 text-sky-800 border-sky-200',
    dot: 'bg-sky-500',
  },
  NO_SHOW: {
    label: 'No Show',
    classes: 'bg-stone-100 text-stone-700 border-stone-300',
    dot: 'bg-stone-500',
  },
  APPROVED: {
    label: 'Verified Provider',
    classes: 'bg-teal-50 text-teal-800 border-teal-200',
    dot: 'bg-teal-500',
  },
  REJECTED: {
    label: 'Rejected',
    classes: 'bg-rose-50 text-rose-800 border-rose-200',
    dot: 'bg-rose-500',
  },
};

export function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_MAP[status] || {
    label: status,
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${cfg.classes}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${cfg.dot} ${cfg.pulse ? 'animate-pulse' : ''}`}
      />
      {cfg.label}
    </span>
  );
}
