import React from 'react';

const STATUS_MAP: Record<string, { label: string; classes: string }> = {
  PENDING: { label: 'Pending Hold', classes: 'bg-amber-100 text-amber-800 border-amber-200' },
  CONFIRMED: { label: 'Confirmed', classes: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  CANCELLED: { label: 'Cancelled', classes: 'bg-rose-100 text-rose-800 border-rose-200' },
  COMPLETED: { label: 'Completed', classes: 'bg-blue-100 text-blue-800 border-blue-200' },
  NO_SHOW: { label: 'No Show', classes: 'bg-slate-200 text-slate-700 border-slate-300' },
  APPROVED: { label: 'Approved', classes: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  REJECTED: { label: 'Rejected', classes: 'bg-rose-100 text-rose-800 border-rose-200' },
};

export function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_MAP[status] || {
    label: status,
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}
