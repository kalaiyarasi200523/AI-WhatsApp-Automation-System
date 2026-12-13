import React, { useEffect, useState } from 'react';
import {
  MessageSquareText,
  Send,
  CheckCheck,
  Sparkles,
  CalendarClock,
  AlertCircle,
  PlusCircle,
} from 'lucide-react';
import { api } from '../services/api';
import { WhatsAppEnquiry } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';

const WORKFLOW_STAGES = [
  { key: 'enquiry_received', label: '1. Enquiry Received' },
  { key: 'intent_classified', label: '2. Intent Classified' },
  { key: 'ai_replied', label: '3. AI Replied' },
  { key: 'lead_qualified', label: '4. Lead Qualified' },
  { key: 'follow_up_scheduled', label: '5. Follow-Up Managed' },
];

export const WhatsAppPage: React.FC<{ refreshTick: number }> = ({ refreshTick }) => {
  const [mode, setMode] = useState<'simulation' | 'live_cloud_api'>('simulation');
  const [enquiries, setEnquiries] = useState<WhatsAppEnquiry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // New enquiry form
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [firstMessage, setFirstMessage] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Reply box
  const [replyText, setReplyText] = useState('');
  const [replySender, setReplySender] = useState<'customer' | 'agent'>('customer');
  const [followUpTime, setFollowUpTime] = useState('');
  const [followUpNotes, setFollowUpNotes] = useState('');

  const loadEnquiries = () => {
    setLoading(true);
    api
      .listWhatsAppEnquiries()
      .then((res) => {
        setMode(res.mode);
        setEnquiries(res.items);
        if (!selectedId && res.items.length > 0) {
          setSelectedId(res.items[0].enquiry_id);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadEnquiries();
  }, [refreshTick]);

  const selected = enquiries.find((e) => e.enquiry_id === selectedId) || null;

  useEffect(() => {
    if (selected) {
      setFollowUpTime(selected.follow_up_at || '');
      setFollowUpNotes(selected.follow_up_notes || '');
    }
  }, [selectedId]);

  const handleCreateEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim() || !phone.trim() || !firstMessage.trim()) {
      setFormError('Please enter customer name, phone number, and initial WhatsApp message.');
      return;
    }
    try {
      const created = await api.createWhatsAppEnquiry({
        customer_name: name.trim(),
        customer_phone: phone.trim(),
        message: firstMessage.trim(),
      });
      setEnquiries((prev) => [created, ...prev]);
      setSelectedId(created.enquiry_id);
      setName('');
      setPhone('');
      setFirstMessage('');
    } catch (err: any) {
      setFormError(err.message || 'Failed to create enquiry');
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !replyText.trim()) return;
    try {
      const updated = await api.replyWhatsAppEnquiry(selected.enquiry_id, {
        message: replyText.trim(),
        sender: replySender,
      });
      setEnquiries((prev) => prev.map((item) => (item.enquiry_id === updated.enquiry_id ? updated : item)));
      setReplyText('');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSaveFollowUp = async () => {
    if (!selected) return;
    try {
      const updated = await api.updateWhatsAppFollowUp(selected.enquiry_id, {
        follow_up_at: followUpTime,
        follow_up_notes: followUpNotes,
        workflow_stage: 'follow_up_scheduled',
      });
      setEnquiries((prev) => prev.map((item) => (item.enquiry_id === updated.enquiry_id ? updated : item)));
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6 animate-page-enter">
      {/* Mode Banner */}
      <div
        className={`rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3 border ${
          mode === 'live_cloud_api'
            ? 'glass-panel-aqua border-teal-400/50'
            : 'glass-panel-warm border-amber-300/60'
        }`}
      >
        <div className="flex items-center gap-3">
          <Sparkles className="h-5 w-5 text-amber-600 shrink-0" />
          <div>
            <p className="text-sm font-extrabold text-indigo-950">
              {mode === 'live_cloud_api'
                ? 'WhatsApp Business Cloud API Connected (Live Delivery)'
                : 'WhatsApp Simulation / Demo Mode Active'}
            </p>
            <p className="text-xs text-indigo-900/80">
              {mode === 'live_cloud_api'
                ? 'Messages are dispatched via Meta WhatsApp Cloud API.'
                : 'Real WhatsApp Cloud API credentials are not configured. Messages are persisted in MongoDB and marked "simulated_sent" — no external WhatsApp messages are sent.'}
            </p>
          </div>
        </div>
        <span className="rounded-full bg-amber-200/80 px-3 py-1 text-xs font-extrabold text-amber-950 uppercase">
          {mode === 'live_cloud_api' ? 'Live Mode' : 'Simulation Mode'}
        </span>
      </div>

      {/* Automated Workflow Stages */}
      <div className="glass-panel rounded-3xl p-5">
        <p className="text-xs font-bold uppercase tracking-wider text-indigo-900/65 mb-3">
          Automated WhatsApp Qualification & Follow-Up Pipeline
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {WORKFLOW_STAGES.map((st, idx) => {
            const isCurrent = selected?.workflow_stage === st.key;
            const currentIdx = WORKFLOW_STAGES.findIndex((s) => s.key === selected?.workflow_stage);
            const passed = currentIdx >= idx;
            return (
              <div
                key={st.key}
                className={`rounded-2xl px-3 py-2.5 text-xs font-bold border transition ${
                  isCurrent
                    ? 'bg-gradient-to-r from-teal-500 to-cyan-500 text-white border-transparent shadow-md'
                    : passed
                    ? 'bg-teal-100/80 text-teal-900 border-teal-300/60'
                    : 'bg-indigo-50/70 text-indigo-900/70 border-indigo-200/60'
                }`}
              >
                {st.label}
              </div>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="glass-panel-warm rounded-2xl p-3.5 text-xs font-bold text-rose-900 flex items-center gap-2">
          <AlertCircle className="h-4 w-4" />
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left: New Enquiry + Thread List */}
        <div className="space-y-5">
          <form onSubmit={handleCreateEnquiry} className="glass-panel rounded-3xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-indigo-950 flex items-center gap-2">
              <PlusCircle className="h-4 w-4 text-teal-600" />
              Simulate Incoming WhatsApp Enquiry
            </h3>
            {formError && <p className="text-xs font-bold text-rose-600">{formError}</p>}
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Customer Name *"
              className="w-full rounded-xl bg-white/80 border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-950"
            />
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="WhatsApp Phone (+91 ...) *"
              className="w-full rounded-xl bg-white/80 border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-950"
            />
            <textarea
              rows={2}
              value={firstMessage}
              onChange={(e) => setFirstMessage(e.target.value)}
              placeholder="e.g. Hi, we need WhatsApp automation for our salon, budget 40000 rupees..."
              className="w-full rounded-xl bg-white/80 border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-950"
            />
            <button
              type="submit"
              className="w-full rounded-2xl bg-gradient-to-r from-teal-500 to-cyan-500 py-2.5 text-xs font-bold text-white shadow-md hover:scale-[1.01] transition cursor-pointer"
            >
              Trigger Automated WhatsApp Workflow
            </button>
          </form>

          <div className="glass-panel rounded-3xl p-4 space-y-2.5 max-h-[420px] overflow-y-auto">
            <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-900/65 px-1">
              Enquiry Threads ({enquiries.length})
            </h3>
            {loading && <p className="text-xs text-indigo-800 px-1">Loading threads...</p>}
            {enquiries.map((enq) => (
              <button
                key={enq.enquiry_id}
                onClick={() => setSelectedId(enq.enquiry_id)}
                className={`w-full text-left rounded-2xl p-3.5 border transition cursor-pointer ${
                  selectedId === enq.enquiry_id
                    ? 'bg-gradient-to-r from-indigo-100/90 to-teal-100/85 border-indigo-400/60 shadow-sm'
                    : 'bg-white/55 border-indigo-200/50 hover:bg-indigo-50/75'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-indigo-950 truncate">{enq.customer_name}</span>
                  <StatusBadge value={enq.qualification_status} />
                </div>
                <p className="text-[11px] text-indigo-800/70 mt-0.5">{enq.customer_phone}</p>
                <p className="text-xs text-indigo-950/80 mt-1.5 line-clamp-2">{enq.latest_message}</p>
                <div className="mt-2 flex items-center justify-between text-[10px] font-bold">
                  <span className="text-violet-700">Intent: {enq.latest_intent.replace(/_/g, ' ')}</span>
                  <StatusBadge value={enq.message_status} />
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Active WhatsApp Conversation + Follow-Up Manager */}
        <div className="xl:col-span-2 space-y-5">
          {selected ? (
            <>
              <div className="glass-panel rounded-3xl p-5 flex flex-col h-[430px]">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-indigo-200/60">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-500 text-white">
                      <MessageSquareText className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-extrabold text-indigo-950">
                        {selected.customer_name} · {selected.customer_phone}
                      </p>
                      <p className="text-xs text-indigo-900/70">
                        Stage: {selected.workflow_stage.replace(/_/g, ' ')} · Intent: {selected.latest_intent.replace(/_/g, ' ')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge value={selected.message_status} />
                    <StatusBadge value={selected.qualification_status} />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto py-4 space-y-3 pr-1">
                  {selected.messages.map((m) => (
                    <div key={m.id} className={`flex ${m.direction === 'outbound' ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                          m.direction === 'outbound'
                            ? 'bg-gradient-to-r from-teal-500 to-cyan-500 text-white'
                            : 'bg-white/80 border border-indigo-200/70 text-indigo-950'
                        }`}
                      >
                        <p>{m.text}</p>
                        <div className="mt-1 flex items-center justify-end gap-1.5 text-[10px] opacity-80 font-bold">
                          {m.intent && <span>{m.intent.replace(/_/g, ' ')} ·</span>}
                          <span>{m.status}</span>
                          <CheckCheck className="h-3 w-3" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleSendReply} className="pt-3 border-t border-indigo-200/60 flex flex-wrap gap-2">
                  <select
                    value={replySender}
                    onChange={(e) => setReplySender(e.target.value as 'customer' | 'agent')}
                    className="rounded-xl bg-white/80 border border-indigo-200 px-3 py-2 text-xs font-bold text-indigo-950"
                  >
                    <option value="customer">Simulate Customer Reply (Triggers AI)</option>
                    <option value="agent">Send Manual Agent Follow-Up</option>
                  </select>
                  <input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Type WhatsApp message..."
                    className="flex-1 min-w-[200px] rounded-xl bg-white/80 border border-indigo-200 px-3.5 py-2 text-sm text-indigo-950"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-teal-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send
                  </button>
                </form>
              </div>

              {/* Follow-Up Management */}
              <div className="glass-panel-aqua rounded-3xl p-5">
                <h3 className="text-sm font-extrabold text-indigo-950 flex items-center gap-2 mb-3">
                  <CalendarClock className="h-4 w-4 text-teal-700" />
                  Follow-Up Management
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    value={followUpTime}
                    onChange={(e) => setFollowUpTime(e.target.value)}
                    placeholder="Follow-up time (e.g. Tomorrow 3 PM)"
                    className="rounded-xl bg-white/80 border border-teal-200 px-3 py-2 text-xs font-semibold text-indigo-950"
                  />
                  <input
                    value={followUpNotes}
                    onChange={(e) => setFollowUpNotes(e.target.value)}
                    placeholder="Follow-up action notes..."
                    className="sm:col-span-2 rounded-xl bg-white/80 border border-teal-200 px-3 py-2 text-xs font-semibold text-indigo-950"
                  />
                </div>
                <div className="mt-3 flex justify-end">
                  <button
                    onClick={handleSaveFollowUp}
                    className="rounded-xl bg-teal-600 hover:bg-teal-700 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Save Follow-Up Schedule
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="glass-panel rounded-3xl p-10 text-center text-sm text-indigo-900/70">
              Select or create a WhatsApp enquiry thread to inspect the automated workflow.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
