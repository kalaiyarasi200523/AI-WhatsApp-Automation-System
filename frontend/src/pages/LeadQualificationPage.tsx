import React, { useEffect, useState } from 'react';
import { Target, Save, RefreshCw, CheckCircle2 } from 'lucide-react';
import { api } from '../services/api';
import { Customer, QualificationRules } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';

export const LeadQualificationPage: React.FC<{ refreshTick: number }> = ({ refreshTick }) => {
  const [rules, setRules] = useState<QualificationRules | null>(null);
  const [leads, setLeads] = useState<Customer[]>([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [r, l] = await Promise.all([api.getQualificationRules(), api.listQualificationLeads()]);
      setRules(r);
      setLeads(l.items);
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadData();
  }, [refreshTick]);

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rules) return;
    if (rules.min_budget_qualified < 0 || rules.high_budget_threshold < rules.min_budget_qualified) {
      setError('High budget threshold must be greater than or equal to minimum qualified budget.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await api.updateQualificationRules(rules);
      const evalRes = await api.reEvaluateAllLeads();
      await loadData();
      setNotice(`Rules saved to MongoDB and re-evaluated across ${evalRes.re_evaluated} lead(s).`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleInterest = (level: string) => {
    if (!rules) return;
    const exists = rules.required_interest_levels.includes(level);
    const updated = exists
      ? rules.required_interest_levels.filter((l) => l !== level)
      : [...rules.required_interest_levels, level];
    setRules({ ...rules, required_interest_levels: updated });
  };

  return (
    <div className="space-y-6 animate-page-enter">
      {notice && (
        <div className="glass-panel-aqua rounded-2xl p-3.5 text-xs font-bold text-teal-950 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-teal-600" />
          {notice}
        </div>
      )}
      {error && (
        <div className="glass-panel-warm rounded-2xl p-3.5 text-xs font-bold text-rose-900">
          {error}
        </div>
      )}

      {/* Configurable Qualification Rules */}
      {rules && (
        <form onSubmit={handleSaveRules} className="glass-panel rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white">
                <Target className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-indigo-950">Configurable Lead Qualification Rules</h2>
                <p className="text-xs text-indigo-900/70">Adjust budget thresholds, required interest levels, and automatic scoring logic.</p>
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-5 py-2.5 text-xs font-bold text-white shadow-md cursor-pointer"
            >
              {saving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save & Re-Evaluate Leads
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div>
              <label className="block font-bold text-indigo-900/70 mb-1">Min Qualified Budget (INR)</label>
              <input
                type="number"
                value={rules.min_budget_qualified}
                onChange={(e) => setRules({ ...rules, min_budget_qualified: Number(e.target.value) })}
                className="w-full rounded-xl bg-white/80 border border-indigo-200 px-3 py-2 font-bold text-indigo-950"
              />
            </div>
            <div>
              <label className="block font-bold text-indigo-900/70 mb-1">Enterprise High Budget (INR)</label>
              <input
                type="number"
                value={rules.high_budget_threshold}
                onChange={(e) => setRules({ ...rules, high_budget_threshold: Number(e.target.value) })}
                className="w-full rounded-xl bg-white/80 border border-indigo-200 px-3 py-2 font-bold text-indigo-950"
              />
            </div>
            <div>
              <label className="block font-bold text-indigo-900/70 mb-1">Qualifying Interest Levels</label>
              <div className="flex gap-2 pt-1">
                {['high', 'medium', 'low'].map((lvl) => (
                  <button
                    type="button"
                    key={lvl}
                    onClick={() => toggleInterest(lvl)}
                    className={`rounded-xl px-3 py-1.5 font-bold capitalize border cursor-pointer ${
                      rules.required_interest_levels.includes(lvl)
                        ? 'bg-teal-500 text-white border-transparent'
                        : 'bg-white/75 text-indigo-900 border-indigo-200'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 font-bold text-indigo-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rules.require_name}
                  onChange={(e) => setRules({ ...rules, require_name: e.target.checked })}
                  className="accent-teal-600"
                />
                Require Customer Name
              </label>
              <label className="flex items-center gap-2 font-bold text-indigo-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rules.require_requirement}
                  onChange={(e) => setRules({ ...rules, require_requirement: e.target.checked })}
                  className="accent-teal-600"
                />
                Require Clear Requirement
              </label>
            </div>
          </div>
        </form>
      )}

      {/* Lead Scoring & Follow-up Recommendations */}
      <div className="glass-panel rounded-3xl overflow-hidden">
        <div className="px-6 py-4 border-b border-indigo-200/50">
          <h3 className="text-sm font-extrabold text-indigo-950">Automated Lead Qualification Pipeline ({leads.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-indigo-100/70 text-indigo-950 font-extrabold uppercase">
              <tr>
                <th className="px-5 py-3">Lead</th>
                <th className="px-4 py-3">Budget & Interest</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Reason & Follow-Up Recommendation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-indigo-200/40">
              {leads.map((lead) => (
                <tr key={lead.customer_id} className="hover:bg-indigo-50/55">
                  <td className="px-5 py-3.5">
                    <p className="font-extrabold text-indigo-950 text-sm">{lead.name}</p>
                    <p className="text-indigo-900/70">{lead.requirement || 'No requirement captured'}</p>
                  </td>
                  <td className="px-4 py-3.5">
                    <p className="font-bold text-indigo-950">{lead.budget_text || 'Not disclosed'}</p>
                    <StatusBadge value={lead.interest_level} />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="w-24">
                      <div className="flex justify-between font-extrabold text-indigo-950 mb-1">
                        <span>{lead.qualification_score}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-indigo-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-teal-500"
                          style={{ width: `${lead.qualification_score}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <StatusBadge value={lead.qualification_status} />
                  </td>
                  <td className="px-4 py-3.5 max-w-md">
                    <p className="font-semibold text-indigo-950">{lead.qualification_reason}</p>
                    <p className="text-teal-800 mt-0.5 font-medium">Next: {lead.follow_up_recommendation}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
