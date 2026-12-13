import React from 'react';

interface EmptyStateProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ icon: Icon, title, description, action }) => {
  return (
    <div className="glass-panel rounded-3xl p-10 text-center flex flex-col items-center justify-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-400 to-cyan-400 text-white shadow-md mb-4">
        <Icon className="h-7 w-7" />
      </div>
      <h3 className="text-base font-extrabold text-indigo-950">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-indigo-900/70">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};
