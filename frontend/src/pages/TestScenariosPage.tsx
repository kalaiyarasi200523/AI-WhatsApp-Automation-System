import React, { useEffect, useState } from 'react';
import { FlaskConical, Play, PlayCircle, Eye, CheckCircle2, XCircle, Clock } from 'lucide-react';
import { api } from '../services/api';
import { TestScenario } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';

export const TestScenariosPage: React.FC<{ refreshTick: number }> = ({ refreshTick }) => {
  const [scenarios, setScenarios] = useState<TestScenario[]>([]);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [runningAll, setRunningAll] = useState(false);
  const [selected, setSelected] = useState<TestScenario | null>(null);
  const [summaryBanner, setSummaryBanner] = useState<string | null>(null);

  const load = () => {
    api.listScenarios().then((res) => setScenarios(res.items));
  };

  useEffect(() => {
    load();
  }, [refreshTick]);

  const handleRunOne = async (scenarioId: string) => {
    setRunningId(scenarioId);
    try {
      const updated = await api.runScenario(scenarioId);
      setScenarios((prev) => prev.map((s) => (s.scenario_id === scenarioId ? updated : s)));
    } finally {
      setRunningId(null);
    }
  };

  const handleRunAll = async () => {
    setRunningAll(true);
    setSummaryBanner(null);
    try {
      const res = await api.runAllScenarios();
      setScenarios(res.items);
      setSummaryBanner(`Executed all ${res.total} live engine scenarios: ${res.passed} passed, ${res.failed} failed.`);
    } finally {
      setRunningAll(false);
    }
  };

  const passedCount = scenarios.filter((s) => s.last_status === 'passed').length;
  const failedCount = scenarios.filter((s) => s.last_status === 'failed').length;

  return (
    <div className="space-y-6 animate-page-enter">
      {/* Header Banner */}
      <div className="glass-panel rounded-3xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-500 to-rose-500 text-white shadow-md">
            <FlaskConical className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-indigo-950">
              Executable Conversation Test Suite ({scenarios.length} Scenarios)
            </h2>
            <p className="text-xs text-indigo-900/75 mt-0.5">
              Every scenario runs live against the FastAPI Conversation Engine & MongoDB — testing qualification, mid-call requirement pivots, contradictions, interruptions, silence, STT & AI failures.
            </p>
            <div className="mt-2 flex flex-wrap gap-2 text-xs font-bold">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-900">
                <CheckCircle2 className="h-3.5 w-3.5" /> {passedCount} Passed
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-rose-900">
                <XCircle className="h-3.5 w-3.5" /> {failedCount} Failed
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-0.5 text-purple-900">
                <Clock className="h-3.5 w-3.5" /> {scenarios.length - passedCount - failedCount} Pending
              </span>
            </div>
          </div>
        </div>

        <button
          onClick={handleRunAll}
          disabled={runningAll}
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-500 to-pink-500 px-5 py-3 text-sm font-bold text-white shadow-lg hover:scale-[1.02] transition cursor-pointer disabled:opacity-60"
        >
          <PlayCircle className="h-5 w-5" />
          {runningAll ? 'Running All Scenarios...' : 'Run All Scenarios Live'}
        </button>
      </div>

      {summaryBanner && (
        <div className="glass-panel-aqua rounded-2xl p-4 text-xs sm:text-sm font-bold text-teal-950">
          {summaryBanner}
        </div>
      )}

      {/* Scenarios List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {scenarios.map((scn) => (
          <div key={scn.scenario_id} className="glass-panel rounded-3xl p-5 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-extrabold text-indigo-600 uppercase">
                    #{scn.number} · {scn.category}
                  </span>
                  <h3 className="text-base font-extrabold text-indigo-950">{scn.title}</h3>
                </div>
                <StatusBadge value={scn.last_status} />
              </div>
              <p className="text-xs text-indigo-900/75 mt-1.5">{scn.description}</p>

              <div className="mt-3 space-y-1.5 text-xs">
                <div className="rounded-xl bg-white/65 p-2.5">
                  <span className="font-bold text-indigo-900/65">Expected: </span>
                  <span className="text-indigo-950">{scn.expected_result}</span>
                </div>
                <div className="rounded-xl bg-indigo-50/75 p-2.5">
                  <span className="font-bold text-indigo-900/65">Actual: </span>
                  <span className="font-semibold text-indigo-950">{scn.actual_result || 'Pending execution'}</span>
                </div>
                {scn.failure_reason && (
                  <div className="rounded-xl bg-rose-50/90 border border-rose-200 p-2.5 text-rose-900">
                    <span className="font-bold">Failure Reason / Recorded Error: </span>
                    <span>{scn.failure_reason}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-indigo-200/50 text-xs">
              <span className="text-indigo-900/60 font-semibold">
                {scn.duration_ms ? `${scn.duration_ms} ms` : 'Not run yet'}
              </span>
              <div className="flex items-center gap-2">
                {scn.transcript && scn.transcript.length > 0 && (
                  <button
                    onClick={() => setSelected(scn)}
                    className="inline-flex items-center gap-1 rounded-xl bg-indigo-100 hover:bg-indigo-200 px-3 py-1.5 font-bold text-indigo-900 cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Transcript
                  </button>
                )}
                <button
                  onClick={() => handleRunOne(scn.scenario_id)}
                  disabled={runningId === scn.scenario_id || runningAll}
                  className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-teal-500 to-cyan-500 px-3.5 py-1.5 font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  {runningId === scn.scenario_id ? 'Running...' : 'Run'}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Scenario #${selected.number}: ${selected.title}` : ''}
        subtitle={selected?.actual_result || ''}
        maxWidth="max-w-3xl"
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl bg-indigo-50/80 p-3.5">
              <p className="font-extrabold text-indigo-950 mb-1">Extracted Context Memory</p>
              <pre className="whitespace-pre-wrap text-[11px] text-indigo-900">
                {JSON.stringify(selected.extracted_data, null, 2)}
              </pre>
            </div>
            <div className="space-y-2">
              {selected.transcript.map((t) => (
                <div key={t.turn_id} className="rounded-2xl bg-white/80 border border-indigo-200 p-3">
                  <div className="flex justify-between font-bold text-indigo-900/65 mb-1">
                    <span className="uppercase">{t.speaker} ({t.language})</span>
                    <span>{t.intent}</span>
                  </div>
                  <p className="text-sm text-indigo-950">{t.text}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
