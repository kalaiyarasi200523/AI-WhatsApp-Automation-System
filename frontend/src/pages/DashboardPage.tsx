import React, { useEffect, useState } from 'react';
import {
  PhoneCall,
  CheckCircle2,
  XCircle,
  Award,
  Clock,
  MessagesSquare,
  Sparkles,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { api } from '../services/api';
import { AnalyticsOverview, NavPageId } from '../types';
import { StatCard } from '../components/common/StatCard';
import { StatusBadge } from '../components/common/StatusBadge';

const PIE_COLORS = ['#14b8a6', '#f59e0b', '#8b5cf6', '#fb7185'];

export const DashboardPage: React.FC<{ onNavigate: (page: NavPageId) => void; refreshTick: number }> = ({
  onNavigate,
  refreshTick,
}) => {
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getAnalyticsOverview()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load dashboard metrics');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTick]);

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="glass-panel rounded-3xl h-36 animate-pulse" />
        ))}
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="glass-panel-warm rounded-3xl p-6 flex items-center gap-3 text-rose-900">
        <AlertCircle className="h-6 w-6 shrink-0 text-rose-600" />
        <div>
          <p className="font-bold">Unable to load Dashboard data</p>
          <p className="text-sm opacity-80">{error}</p>
        </div>
      </div>
    );
  }

  const { kpis, charts, recent_activity } = data;

  return (
    <div className="space-y-6 animate-page-enter">
      {/* Hero Banner */}
      <div className="glass-panel rounded-3xl p-6 bg-gradient-to-r from-indigo-100/80 via-sky-100/75 to-teal-100/80 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-indigo-600/10 border border-indigo-400/30 px-3 py-1 text-xs font-bold text-indigo-800 mb-2">
            <Sparkles className="h-3.5 w-3.5 text-violet-600" />
            Live MongoDB Telemetry ({kpis.live_calls_count} live · {kpis.demo_calls_count} seeded demo calls)
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-indigo-950">
            Conversational Voice & WhatsApp Command Center
          </h2>
          <p className="text-sm text-indigo-900/75 mt-1">
            Monitor inbound/outbound voice calls, multilingual switches, lead qualification, and automated WhatsApp follow-ups in real time.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => onNavigate('voice-agent')}
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-bold text-white shadow-md hover:scale-[1.02] transition cursor-pointer"
          >
            Start AI Call <ArrowRight className="h-4 w-4" />
          </button>
          <button
            onClick={() => onNavigate('test-scenarios')}
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-teal-500 to-cyan-500 px-4 py-2.5 text-sm font-bold text-white shadow-md hover:scale-[1.02] transition cursor-pointer"
          >
            Run 15+ Test Scenarios
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
        <StatCard
          title="Total Conversations & Calls"
          value={`${kpis.total_conversations} / ${kpis.total_calls}`}
          subtitle={`${kpis.total_whatsapp_enquiries} WhatsApp workflows active`}
          icon={MessagesSquare}
          gradient="from-indigo-500 to-blue-600"
        />
        <StatCard
          title="Successful Calls"
          value={kpis.successful_calls}
          subtitle={`Avg duration ${kpis.avg_duration_seconds}s`}
          icon={CheckCircle2}
          gradient="from-teal-500 to-emerald-500"
          surface="glass-panel-aqua"
        />
        <StatCard
          title="Failed Calls"
          value={kpis.failed_calls}
          subtitle="Silence timeouts, STT & AI errors tracked"
          icon={XCircle}
          gradient="from-rose-500 to-orange-400"
          surface="glass-panel-warm"
        />
        <StatCard
          title="Qualified Leads"
          value={kpis.qualified_leads}
          subtitle={`${kpis.qualification_rate}% overall qualification rate`}
          icon={Award}
          gradient="from-violet-500 to-fuchsia-500"
        />
        <StatCard
          title="Pending Follow-Ups"
          value={kpis.pending_followups}
          subtitle={`${kpis.unqualified_leads} unqualified leads archived`}
          icon={Clock}
          gradient="from-amber-400 to-orange-500"
          surface="glass-panel-warm"
        />
        <StatCard
          title="Active Voice & Customers"
          value={kpis.total_customers}
          subtitle={`${kpis.in_progress_calls} live calls in progress`}
          icon={PhoneCall}
          gradient="from-sky-500 to-cyan-500"
          surface="glass-panel-aqua"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 glass-panel rounded-3xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-extrabold text-indigo-950">Call Performance & Qualification Trend</h3>
              <p className="text-xs text-indigo-900/65">Successful vs failed calls and qualified outcomes</p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.trends}>
                <defs>
                  <linearGradient id="dashSuccess" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#14b8a6" stopOpacity={0.05} />
                  </linearGradient>
                  <linearGradient id="dashFail" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#fb7185" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#fb7185" stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(129, 140, 248, 0.25)" />
                <XAxis dataKey="date" tick={{ fill: '#312e81', fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fill: '#312e81', fontSize: 12 }} />
                <Tooltip />
                <Area type="monotone" dataKey="successful" name="Successful" stroke="#0d9488" fill="url(#dashSuccess)" strokeWidth={2.5} />
                <Area type="monotone" dataKey="failed" name="Failed" stroke="#f43f5e" fill="url(#dashFail)" strokeWidth={2.5} />
                <Area type="monotone" dataKey="qualified" name="Qualified" stroke="#6366f1" fill="none" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel-aqua rounded-3xl p-6">
          <h3 className="text-base font-extrabold text-indigo-950 mb-1">Lead Qualification Mix</h3>
          <p className="text-xs text-indigo-900/65 mb-4">Distribution across stored customers</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.qualification_breakdown}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={78}
                  paddingAngle={4}
                >
                  {charts.qualification_breakdown.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-2">
            {charts.qualification_breakdown.map((item, idx) => (
              <div key={item.status} className="flex items-center gap-2 text-xs font-semibold text-indigo-950">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                <span className="truncate">{item.status}: {item.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: Conversation Stats & Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="glass-panel rounded-3xl p-6">
          <h3 className="text-base font-extrabold text-indigo-950 mb-1">Detected Conversation Intents</h3>
          <p className="text-xs text-indigo-900/65 mb-4">Top intents recognized by the conversation engine</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.intent_distribution} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(129, 140, 248, 0.2)" />
                <XAxis type="number" allowDecimals={false} tick={{ fill: '#312e81', fontSize: 11 }} />
                <YAxis type="category" dataKey="intent" width={130} tick={{ fill: '#312e81', fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#6366f1" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-3xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-extrabold text-indigo-950">Recent Activity</h3>
              <p className="text-xs text-indigo-900/65">Latest calls & WhatsApp workflow updates</p>
            </div>
            <button
              onClick={() => onNavigate('call-history')}
              className="text-xs font-bold text-indigo-700 hover:text-indigo-950 cursor-pointer"
            >
              View all calls →
            </button>
          </div>
          <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
            {recent_activity.map((act) => (
              <div
                key={act.id}
                className="rounded-2xl bg-indigo-50/70 border border-indigo-200/50 p-3.5 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-bold text-indigo-950 truncate">{act.title}</p>
                    {act.is_demo_seed && (
                      <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700">
                        Demo Seed
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-indigo-900/75 mt-1 line-clamp-2">{act.summary}</p>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <StatusBadge value={act.status} />
                  <StatusBadge value={act.qualification} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
