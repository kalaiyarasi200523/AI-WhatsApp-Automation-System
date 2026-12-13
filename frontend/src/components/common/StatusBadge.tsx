import React from 'react';

const BADGE_STYLES: Record<string, string> = {
  qualified: 'bg-teal-100/90 text-teal-900 border-teal-300/70',
  completed: 'bg-teal-100/90 text-teal-900 border-teal-300/70',
  passed: 'bg-emerald-100/90 text-emerald-900 border-emerald-300/70',
  high: 'bg-emerald-100/90 text-emerald-900 border-emerald-300/70',
  delivered: 'bg-sky-100/90 text-sky-900 border-sky-300/70',
  read: 'bg-indigo-100/90 text-indigo-900 border-indigo-300/70',
  simulated_sent: 'bg-violet-100/90 text-violet-900 border-violet-300/70',
  in_progress: 'bg-sky-100/90 text-sky-900 border-sky-300/70',
  active: 'bg-sky-100/90 text-sky-900 border-sky-300/70',
  follow_up_needed: 'bg-amber-100/90 text-amber-900 border-amber-300/70',
  medium: 'bg-amber-100/90 text-amber-900 border-amber-300/70',
  pending: 'bg-purple-100/90 text-purple-900 border-purple-300/70',
  unqualified: 'bg-rose-100/90 text-rose-900 border-rose-300/70',
  failed: 'bg-rose-100/90 text-rose-900 border-rose-300/70',
  no_response: 'bg-orange-100/90 text-orange-900 border-orange-300/70',
  low: 'bg-orange-100/90 text-orange-900 border-orange-300/70',
  none: 'bg-rose-100/90 text-rose-900 border-rose-300/70',
};

export const StatusBadge: React.FC<{ value?: string | null; label?: string }> = ({ value, label }) => {
  const key = (value || 'pending').toLowerCase();
  const style = BADGE_STYLES[key] || 'bg-indigo-100/80 text-indigo-900 border-indigo-300/60';
  const text = label || key.replace(/_/g, ' ');
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold capitalize ${style}`}
    >
      {text}
    </span>
  );
};
