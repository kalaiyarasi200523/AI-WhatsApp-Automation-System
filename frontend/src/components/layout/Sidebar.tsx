import React from 'react';
import {
  LayoutDashboard,
  Mic,
  MessageSquareText,
  Users,
  PhoneCall,
  MessagesSquare,
  Target,
  BarChart3,
  FlaskConical,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import { NavPageId } from '../../types';

export interface NavItem {
  id: NavPageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, accent: 'from-indigo-500 to-sky-500' },
  { id: 'voice-agent', label: 'AI Voice Agent', icon: Mic, accent: 'from-violet-500 to-fuchsia-500' },
  { id: 'whatsapp', label: 'WhatsApp Automation', icon: MessageSquareText, accent: 'from-teal-500 to-cyan-500' },
  { id: 'customers', label: 'Customers', icon: Users, accent: 'from-sky-500 to-blue-600' },
  { id: 'call-history', label: 'Call History', icon: PhoneCall, accent: 'from-rose-400 to-orange-400' },
  { id: 'conversation-history', label: 'Conversation History', icon: MessagesSquare, accent: 'from-purple-500 to-indigo-500' },
  { id: 'lead-qualification', label: 'Lead Qualification', icon: Target, accent: 'from-emerald-500 to-teal-500' },
  { id: 'analytics', label: 'Analytics', icon: BarChart3, accent: 'from-blue-600 to-cyan-500' },
  { id: 'test-scenarios', label: 'Test Scenarios', icon: FlaskConical, accent: 'from-pink-500 to-rose-500' },
  { id: 'settings', label: 'Settings', icon: Settings, accent: 'from-slate-600 to-indigo-600' },
];

interface SidebarProps {
  activePage: NavPageId;
  onNavigate: (page: NavPageId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  whatsappMode?: 'simulation' | 'live_cloud_api';
}

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  whatsappMode = 'simulation',
}) => {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-indigo-950/20 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
        />
      )}
      <aside
        className={`fixed top-0 left-0 z-40 flex h-screen w-72 flex-col glass-panel border-r border-indigo-200/60 transition-transform duration-300 lg:sticky lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between px-5 py-5 border-b border-indigo-200/50">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-500 to-cyan-500 text-white shadow-lg shadow-indigo-500/30">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold tracking-tight text-indigo-950 leading-tight">
                AI WhatsApp
              </p>
              <p className="text-[11px] font-semibold bg-gradient-to-r from-indigo-600 to-teal-600 bg-clip-text text-transparent">
                Automation System
              </p>
            </div>
          </div>
          <button
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-indigo-700 hover:bg-indigo-100/70 lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3.5 py-4 space-y-1.5" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onNavigate(item.id);
                  onCloseMobile();
                }}
                className={`group flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition-all duration-200 cursor-pointer ${
                  active
                    ? `bg-gradient-to-r ${item.accent} text-white shadow-md shadow-indigo-500/20 scale-[1.01]`
                    : 'text-indigo-900/80 hover:bg-indigo-100/60 hover:text-indigo-950'
                }`}
              >
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${
                    active
                      ? 'bg-white/25 text-white'
                      : 'bg-indigo-100/70 text-indigo-600 group-hover:bg-indigo-200/70'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Status Card */}
        <div className="p-4 border-t border-indigo-200/50">
          <div className="rounded-2xl bg-gradient-to-br from-violet-100/85 via-sky-100/75 to-teal-100/85 p-3.5 border border-indigo-200/60">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-indigo-950">WhatsApp Mode</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  whatsappMode === 'live_cloud_api'
                    ? 'bg-teal-500/20 text-teal-800 border border-teal-400/40'
                    : 'bg-amber-400/25 text-amber-900 border border-amber-400/50'
                }`}
              >
                {whatsappMode === 'live_cloud_api' ? 'Live API' : 'Simulation'}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-indigo-900/75">
              Voice + Multilingual Engine active (EN · HI · TA)
            </p>
          </div>
        </div>
      </aside>
    </>
  );
};
