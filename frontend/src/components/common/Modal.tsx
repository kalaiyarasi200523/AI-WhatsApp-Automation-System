import React from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-2xl',
}) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-indigo-950/30 p-4 backdrop-blur-sm">
      <div className={`glass-panel w-full ${maxWidth} max-h-[88vh] flex flex-col rounded-3xl overflow-hidden shadow-2xl`}>
        <div className="flex items-start justify-between gap-4 border-b border-indigo-200/60 px-6 py-4 bg-gradient-to-r from-indigo-100/60 via-sky-100/50 to-pink-100/50">
          <div>
            <h3 className="text-lg font-extrabold text-indigo-950">{title}</h3>
            {subtitle && <p className="text-xs text-indigo-800/75 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-indigo-800 hover:bg-indigo-200/60 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
};
