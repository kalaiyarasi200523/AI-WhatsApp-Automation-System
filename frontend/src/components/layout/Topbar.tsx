import React from 'react';
import { Menu, Mic, RefreshCw, Database, Cpu } from 'lucide-react';
import { NavPageId } from '../../types';
import { NAV_ITEMS } from './Sidebar';

interface TopbarProps {
  activePage: NavPageId;
  onOpenMobile: () => void;
  onQuickStartCall: () => void;
  onRefresh?: () => void;
  health: {
    mongodb_connected: boolean;
    gemini_configured: boolean;
    whatsapp_mode: 'simulation' | 'live_cloud_api';
  } | null;
}

export const Topbar: React.FC<TopbarProps> = ({
  activePage,
  onOpenMobile,
  onQuickStartCall,
  onRefresh,
  health,
}) => {
  const currentNav = NAV_ITEMS.find((n) => n.id === activePage);

  return (
    <header className="sticky top-0 z-20 px-4 sm:px-6 lg:px-8 pt-4 pb-2">
      <div className="glass-panel rounded-3xl px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenMobile}
            className="rounded-xl p-2 text-indigo-800 hover:bg-indigo-100/70 lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-indigo-950">
              {currentNav?.label || 'Dashboard'}
            </h1>
            <p className="text-xs text-indigo-800/70 hidden sm:block">
              AI-Powered WhatsApp Automation & Conversational Voice Engine
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Health Indicators */}
          <div className="hidden md:flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
                health?.mongodb_connected
                  ? 'bg-teal-100/80 text-teal-900 border-teal-300/60'
                  : 'bg-rose-100/80 text-rose-900 border-rose-300/60'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              {health?.mongodb_connected ? 'MongoDB Connected' : 'DB Offline'}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
                health?.gemini_configured
                  ? 'bg-indigo-100/80 text-indigo-900 border-indigo-300/60'
                  : 'bg-violet-100/80 text-violet-900 border-violet-300/60'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              {health?.gemini_configured ? 'Gemini Live' : 'Contextual Engine'}
            </span>
          </div>

          {onRefresh && (
            <button
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-indigo-100/80 hover:bg-indigo-200/80 px-3 py-2 text-xs font-bold text-indigo-900 transition cursor-pointer"
              title="Refresh current view"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          )}

          {activePage !== 'voice-agent' && (
            <button
              onClick={onQuickStartCall}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-500 to-teal-500 px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-md shadow-indigo-500/25 hover:shadow-lg hover:scale-[1.02] transition cursor-pointer"
            >
              <Mic className="h-4 w-4" />
              Launch Voice Agent
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
