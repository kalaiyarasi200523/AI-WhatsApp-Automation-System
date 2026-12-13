import React, { useEffect, useState } from 'react';
import { Settings as SettingsIcon, Save, RotateCcw, Database, Cpu, MessageSquare } from 'lucide-react';
import { api } from '../services/api';
import { LanguageCode } from '../types';

export const SettingsPage: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [form, setForm] = useState({
    gemini_model: 'gemini-2.5-flash',
    simulate_ai_failure: false,
    default_language: 'en' as LanguageCode,
    silence_timeout_seconds: 10,
    max_silence_retries: 2,
    tts_rate: 1.0,
  });
  const [notice, setNotice] = useState<string | null>(null);

  const load = () => {
    api.getSettings().then((res) => {
      setData(res);
      if (res.settings) {
        setForm({
          gemini_model: res.settings.gemini_model || 'gemini-2.5-flash',
          simulate_ai_failure: Boolean(res.settings.simulate_ai_failure),
          default_language: res.settings.default_language || 'en',
          silence_timeout_seconds: res.settings.silence_timeout_seconds || 10,
          max_silence_retries: res.settings.max_silence_retries || 2,
          tts_rate: res.settings.tts_rate || 1.0,
        });
      }
    });
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    await api.updateSettings(form);
    setNotice('System settings saved to MongoDB.');
    load();
  };

  const handleReseed = async () => {
    const res = await api.reseedDemoData();
    setNotice(`Demo data reseeded cleanly (${JSON.stringify(res.counts)}).`);
    load();
  };

  return (
    <div className="space-y-6 animate-page-enter">
      {notice && (
        <div className="glass-panel-aqua rounded-2xl p-3.5 text-xs font-bold text-teal-950">{notice}</div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="glass-panel rounded-3xl p-5">
          <div className="flex items-center gap-2 text-sm font-extrabold text-indigo-950 mb-2">
            <Cpu className="h-4 w-4 text-indigo-600" />
            AI & Gemini Integration
          </div>
          <p className="text-xs text-indigo-900/75">
            {data?.environment?.gemini_configured
              ? 'GEMINI_API_KEY is configured via environment variables. Live Gemini replies active.'
              : 'GEMINI_API_KEY is not set in .env. Contextual Dialogue Engine fallback is active; set GEMINI_API_KEY in .env to enable live Gemini calls.'}
          </p>
        </div>

        <div className="glass-panel-aqua rounded-3xl p-5">
          <div className="flex items-center gap-2 text-sm font-extrabold text-indigo-950 mb-2">
            <MessageSquare className="h-4 w-4 text-teal-600" />
            WhatsApp Cloud API
          </div>
          <p className="text-xs text-indigo-900/75">
            {data?.environment?.whatsapp_live_configured
              ? 'Meta WhatsApp Cloud API credentials configured.'
              : 'Simulation / Demo Mode active. Configure WHATSAPP_API_ENABLED & tokens in .env for live delivery.'}
          </p>
        </div>

        <div className="glass-panel-warm rounded-3xl p-5">
          <div className="flex items-center gap-2 text-sm font-extrabold text-indigo-950 mb-2">
            <Database className="h-4 w-4 text-rose-600" />
            MongoDB Storage ({data?.environment?.mongodb_db})
          </div>
          <p className="text-xs text-indigo-900/75">
            Customers: {data?.collection_counts?.customers ?? 0} · Calls: {data?.collection_counts?.calls ?? 0} · Scenarios: {data?.collection_counts?.test_scenarios ?? 0}
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="glass-panel rounded-3xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SettingsIcon className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-extrabold text-indigo-950">Voice, AI & Silence Engine Configuration</h2>
          </div>
          <button
            type="button"
            onClick={handleReseed}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 px-3.5 py-2 text-xs font-bold text-rose-900 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset & Reseed Demo Data
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-bold text-indigo-900/70 mb-1">Gemini Model</label>
            <input
              value={form.gemini_model}
              onChange={(e) => setForm({ ...form, gemini_model: e.target.value })}
              className="w-full rounded-xl bg-white/80 border border-indigo-200 px-3 py-2 font-semibold text-indigo-950"
            />
          </div>
          <div>
            <label className="block font-bold text-indigo-900/70 mb-1">Default Language</label>
            <select
              value={form.default_language}
              onChange={(e) => setForm({ ...form, default_language: e.target.value as LanguageCode })}
              className="w-full rounded-xl bg-white/80 border border-indigo-200 px-3 py-2 font-semibold text-indigo-950"
            >
              <option value="en">English (en)</option>
              <option value="hi">Hindi (hi)</option>
              <option value="ta">Tamil (ta)</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-indigo-900/70 mb-1">Silence Timeout (Seconds)</label>
            <input
              type="number"
              min={3}
              max={60}
              value={form.silence_timeout_seconds}
              onChange={(e) => setForm({ ...form, silence_timeout_seconds: Number(e.target.value) })}
              className="w-full rounded-xl bg-white/80 border border-indigo-200 px-3 py-2 font-semibold text-indigo-950"
            />
          </div>
          <div>
            <label className="block font-bold text-indigo-900/70 mb-1">Max Silence Retries</label>
            <input
              type="number"
              min={1}
              max={5}
              value={form.max_silence_retries}
              onChange={(e) => setForm({ ...form, max_silence_retries: Number(e.target.value) })}
              className="w-full rounded-xl bg-white/80 border border-indigo-200 px-3 py-2 font-semibold text-indigo-950"
            />
          </div>
          <div>
            <label className="block font-bold text-indigo-900/70 mb-1">TTS Speech Rate ({form.tts_rate}x)</label>
            <input
              type="range"
              min={0.7}
              max={1.5}
              step={0.1}
              value={form.tts_rate}
              onChange={(e) => setForm({ ...form, tts_rate: Number(e.target.value) })}
              className="w-full accent-indigo-600 mt-2"
            />
          </div>
          <div className="flex items-center pt-5">
            <label className="flex items-center gap-2 font-bold text-rose-900 cursor-pointer">
              <input
                type="checkbox"
                checked={form.simulate_ai_failure}
                onChange={(e) => setForm({ ...form, simulate_ai_failure: e.target.checked })}
                className="accent-rose-600"
              />
              Global AI Failure Simulation Mode
            </label>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-teal-500 px-5 py-2.5 text-xs font-bold text-white shadow-md cursor-pointer"
          >
            <Save className="h-4 w-4" />
            Save Settings
          </button>
        </div>
      </form>
    </div>
  );
};
