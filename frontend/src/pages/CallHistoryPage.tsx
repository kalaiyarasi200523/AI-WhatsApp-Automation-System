import React, { useEffect, useState } from 'react';
import { PhoneCall, FileText, Volume2 } from 'lucide-react';
import { api } from '../services/api';
import { CallRecord, ConversationRecord } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { EmptyState } from '../components/common/EmptyState';

export const CallHistoryPage: React.FC<{ refreshTick: number }> = ({ refreshTick }) => {
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [directionFilter, setDirectionFilter] = useState('all');
  const [detail, setDetail] = useState<{ call: CallRecord; conversation: ConversationRecord | null } | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .listCalls({ status: statusFilter, direction: directionFilter })
      .then((res) => setCalls(res.items))
      .finally(() => setLoading(false));
  }, [refreshTick, statusFilter, directionFilter]);

  const openTranscript = async (callId: string) => {
    const res = await api.getCallDetail(callId);
    setDetail({ call: res.call, conversation: res.conversation });
  };

  return (
    <div className="space-y-6 animate-page-enter">
      <div className="glass-panel rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-indigo-950">Inbound & Outbound Call Records</h2>
          <p className="text-xs text-indigo-900/70">Review call duration, qualification outcome, failure reason, audio samples, and transcripts.</p>
        </div>
        <div className="flex items-center gap-2.5">
          <select
            value={directionFilter}
            onChange={(e) => setDirectionFilter(e.target.value)}
            className="rounded-2xl bg-white/80 border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-950"
          >
            <option value="all">All Directions</option>
            <option value="inbound">Inbound</option>
            <option value="outbound">Outbound</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-2xl bg-white/80 border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-950"
          >
            <option value="all">All Call Statuses</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
            <option value="in_progress">In Progress</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="glass-panel rounded-3xl h-56 animate-pulse" />
      ) : calls.length === 0 ? (
        <EmptyState
          icon={PhoneCall}
          title="No call records found"
          description="Start a live conversation in AI Voice Agent or run the test scenarios."
        />
      ) : (
        <div className="glass-panel rounded-3xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-indigo-100/70 text-indigo-950 font-extrabold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Customer</th>
                  <th className="px-4 py-3.5">Date & Time</th>
                  <th className="px-4 py-3.5">Duration</th>
                  <th className="px-4 py-3.5">Call Status</th>
                  <th className="px-4 py-3.5">Qualification</th>
                  <th className="px-4 py-3.5">Failure Reason</th>
                  <th className="px-4 py-3.5 text-right">Transcript</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-indigo-200/40">
                {calls.map((c) => (
                  <tr key={c.call_id} className="hover:bg-indigo-50/60 transition">
                    <td className="px-5 py-3.5">
                      <p className="font-extrabold text-indigo-950 text-sm">{c.customer_name}</p>
                      <p className="text-indigo-800/70">{c.customer_phone} · {c.direction}</p>
                    </td>
                    <td className="px-4 py-3.5 text-indigo-950 font-medium">
                      {new Date(c.started_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 font-bold text-indigo-950">{c.duration_seconds}s</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge value={c.status} />
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge value={c.qualification_result} />
                    </td>
                    <td className="px-4 py-3.5 text-rose-700 font-semibold">
                      {c.failure_reason ? c.failure_reason.replace(/_/g, ' ') : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        onClick={() => openTranscript(c.call_id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-100 hover:bg-indigo-200 px-3 py-1.5 font-bold text-indigo-900 cursor-pointer"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        View Transcript
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={`Call Transcript — ${detail?.call.customer_name || ''}`}
        subtitle={`${detail?.call.call_id || ''} · ${detail?.call.duration_seconds || 0}s · Languages: ${detail?.call.languages_used.join(', ') || 'en'}`}
        maxWidth="max-w-3xl"
      >
        {detail && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-indigo-50/80 p-3.5 text-xs space-y-1">
              <p className="font-extrabold text-indigo-950">Conversation Summary</p>
              <p className="text-indigo-900/80">{detail.call.summary}</p>
              {detail.call.failure_reason && (
                <p className="text-rose-700 font-bold">Failure Reason: {detail.call.failure_reason}</p>
              )}
            </div>

            {detail.call.audio_sample_url && (
              <div className="rounded-2xl bg-teal-50/85 border border-teal-200 p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-bold text-teal-950">
                  <Volume2 className="h-4 w-4 text-teal-700" />
                  Recorded Call Audio Sample
                </div>
                <audio controls src={`${api.baseUrl}${detail.call.audio_sample_url}`} className="h-8" />
              </div>
            )}

            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {detail.conversation?.messages.map((m) => (
                <div key={m.turn_id} className="rounded-2xl bg-white/75 border border-indigo-200/70 p-3 text-xs">
                  <div className="flex items-center justify-between font-bold text-indigo-900/70 mb-1">
                    <span className="uppercase">{m.speaker} ({m.language})</span>
                    <span>{m.intent?.replace(/_/g, ' ')}</span>
                  </div>
                  <p className="text-sm text-indigo-950">{m.text}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
