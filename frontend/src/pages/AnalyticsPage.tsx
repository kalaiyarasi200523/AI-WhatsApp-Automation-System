import React, { useEffect, useState } from 'react';
import { BarChart3, Clock, CheckCircle2, XCircle, Award } from 'lucide-react';
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { api } from '../services/api';
import { AnalyticsOverview } from '../types';
import { StatCard } from '../components/common/StatCard';

const LANG_COLORS = ['#6366f1', '#14b8a6', '#f472b6', '#fb923c'];

export const AnalyticsPage: React.FC<{ refreshTick: number }> = ({ refreshTick }) => {
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getAnalyticsOverview()
      .then(setData)
      .finally(() => setLoading(false));
  }, [refreshTick]);

  if (loading || !data) {
    return <div className="glass-panel rounded-3xl h-72 animate-pulse" />;
  }

  const { kpis, charts } = data;

  return (
    <div className="space-y-6 animate-page-enter">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatCard title="Total Calls" value={kpis.total_calls} icon={BarChart3} gradient="from-indigo-500 to-blue-600" />
        <StatCard title="Successful Calls" value={kpis.successful_calls} icon={CheckCircle2} gradient="from-teal-500 to-emerald-500" surface="glass-panel-aqua" />
        <StatCard title="Failed Calls" value={kpis.failed_calls} icon={XCircle} gradient="from-rose-500 to-orange-400" surface="glass-panel-warm" />
        <StatCard title="Avg Call Duration" value={`${kpis.avg_duration_seconds}s`} subtitle={`${kpis.qualified_leads} qualified leads`} icon={Clock} gradient="from-violet-500 to-pink-500" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Conversation Trends */}
        <div className="glass-panel rounded-3xl p-6">
          <h3 className="text-base font-extrabold text-indigo-950 mb-1">Conversation & Qualification Trends</h3>
          <p className="text-xs text-indigo-900/70 mb-4">Total vs successful vs failed call trajectories</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(129, 140, 248, 0.25)" />
                <XAxis dataKey="date" tick={{ fill: '#312e81', fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fill: '#312e81', fontSize: 12 }} />
                <Tooltip />
                <Line type="monotone" dataKey="total" name="Total Calls" stroke="#4f46e5" strokeWidth={3} />
                <Line type="monotone" dataKey="successful" name="Successful" stroke="#0d9488" strokeWidth={2.5} />
                <Line type="monotone" dataKey="failed" name="Failed" stroke="#f43f5e" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Failure Reasons */}
        <div className="glass-panel-warm rounded-3xl p-6">
          <h3 className="text-base font-extrabold text-indigo-950 mb-1">Failure Reasons Breakdown</h3>
          <p className="text-xs text-indigo-900/70 mb-4">Speech failures, silence timeouts, AI failures & budget disqualifications</p>
          {charts.failure_reasons.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs font-bold text-indigo-900/60">
              No failures recorded yet.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.failure_reasons}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(244, 63, 94, 0.2)" />
                  <XAxis dataKey="reason" tick={{ fill: '#312e81', fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fill: '#312e81', fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Incidents" fill="#fb7185" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Language Usage */}
        <div className="glass-panel-aqua rounded-3xl p-6">
          <h3 className="text-base font-extrabold text-indigo-950 mb-1">Language Usage Distribution</h3>
          <p className="text-xs text-indigo-900/70 mb-4">English, Hindi & Tamil adoption across calls and WhatsApp</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={charts.language_usage} dataKey="count" nameKey="language" innerRadius={46} outerRadius={80} paddingAngle={4}>
                    {charts.language_usage.map((_, i) => (
                      <Cell key={i} fill={LANG_COLORS[i % LANG_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2.5">
              {charts.language_usage.map((item, i) => (
                <div key={item.code} className="rounded-2xl bg-white/70 px-3.5 py-2.5 flex items-center justify-between text-xs font-bold">
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: LANG_COLORS[i % LANG_COLORS.length] }} />
                    <span>{item.language}</span>
                  </div>
                  <span>{item.count} sessions</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Qualification Overview */}
        <div className="glass-panel rounded-3xl p-6">
          <h3 className="text-base font-extrabold text-indigo-950 mb-1">Lead Qualification Outcomes</h3>
          <p className="text-xs text-indigo-900/70 mb-4">Conversion rate: {kpis.qualification_rate}%</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.qualification_breakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(99, 102, 241, 0.2)" />
                <XAxis dataKey="status" tick={{ fill: '#312e81', fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fill: '#312e81', fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" name="Leads" fill="#8b5cf6" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
