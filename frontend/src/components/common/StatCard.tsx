import React from 'react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  gradient: string;
  surface?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon: Icon,
  gradient,
  surface = 'glass-panel',
}) => {
  return (
    <div
      className={`${surface} rounded-3xl p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-900/65">{title}</p>
          <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-indigo-950 tracking-tight">{value}</p>
          {subtitle && <p className="mt-1.5 text-xs font-medium text-indigo-900/70">{subtitle}</p>}
        </div>
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${gradient} text-white shadow-md`}
        >
          <Icon className="h-6 w-6" />
        </div>
      </div>
    </div>
  );
};
