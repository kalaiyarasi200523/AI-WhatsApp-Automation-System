import React, { useEffect, useState } from 'react';
import { MessagesSquare, Search, Brain } from 'lucide-react';
import { api } from '../services/api';
import { ConversationRecord } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState } from '../components/common/EmptyState';

export const ConversationHistoryPage: React.FC<{ refreshTick: number }> = ({ refreshTick }) => {
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [channel, setChannel] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    api
      .listConversations({ channel, search: search || undefined })
      .then((res) => {
        setConversations(res.items);
        if (!selectedId && res.items.length > 0) {
          setSelectedId(res.items[0].conversation_id);
        }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [refreshTick, channel]);

  const selected = conversations.find((c) => c.conversation_id === selectedId) || null;

  return (
    <div className="space-y-6 animate-page-enter">
      <div className="glass-panel rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-indigo-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
              placeholder="Search customer or conversation summary..."
              className="w-full rounded-2xl bg-white/80 border border-indigo-200 pl-9 pr-4 py-2 text-xs font-semibold text-indigo-950"
            />
          </div>
          <button onClick={load} className="rounded-2xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer">
            Search
          </button>
        </div>

        <select
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
          className="rounded-2xl bg-white/80 border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-950"
        >
          <option value="all">All Channels</option>
          <option value="voice">Voice Calls</option>
          <option value="whatsapp">WhatsApp</option>
        </select>
      </div>

      {loading ? (
        <div className="glass-panel rounded-3xl h-64 animate-pulse" />
      ) : conversations.length === 0 ? (
        <EmptyState
          icon={MessagesSquare}
          title="No conversations found"
          description="Conversations across AI Voice Agent and WhatsApp Automation appear here with complete context memory."
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="glass-panel rounded-3xl p-4 space-y-2.5 max-h-[600px] overflow-y-auto">
            {conversations.map((conv) => (
              <button
                key={conv.conversation_id}
                onClick={() => setSelectedId(conv.conversation_id)}
                className={`w-full text-left rounded-2xl p-3.5 border transition cursor-pointer ${
                  selectedId === conv.conversation_id
                    ? 'bg-gradient-to-r from-violet-100/90 to-sky-100/85 border-indigo-400/60 shadow-sm'
                    : 'bg-white/60 border-indigo-200/50 hover:bg-indigo-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-indigo-950">{conv.customer_name}</span>
                  <StatusBadge value={conv.status} />
                </div>
                <p className="text-[11px] font-bold text-indigo-700 mt-0.5 uppercase">
                  {conv.channel} · {conv.languages_used.join(', ')}
                </p>
                <p className="text-xs text-indigo-900/75 mt-1.5 line-clamp-2">{conv.summary}</p>
              </button>
            ))}
          </div>

          <div className="xl:col-span-2 space-y-4">
            {selected && (
              <>
                <div className="glass-panel-aqua rounded-3xl p-5">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-indigo-950 mb-2">
                    <Brain className="h-4 w-4 text-teal-700" />
                    Preserved Customer Context & Summary
                  </div>
                  <p className="text-xs text-indigo-900/85 mb-3">{selected.summary}</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="rounded-xl bg-white/70 p-2.5">
                      <span className="text-[10px] font-bold text-indigo-900/60 block">Requirement</span>
                      <span className="font-bold text-indigo-950">{selected.context_memory?.known_requirement || '—'}</span>
                    </div>
                    <div className="rounded-xl bg-white/70 p-2.5">
                      <span className="text-[10px] font-bold text-indigo-900/60 block">Budget</span>
                      <span className="font-bold text-indigo-950">{selected.context_memory?.known_budget_text || '—'}</span>
                    </div>
                    <div className="rounded-xl bg-white/70 p-2.5">
                      <span className="text-[10px] font-bold text-indigo-900/60 block">Interest</span>
                      <span className="font-bold text-indigo-950 capitalize">{selected.context_memory?.known_interest_level || '—'}</span>
                    </div>
                    <div className="rounded-xl bg-white/70 p-2.5">
                      <span className="text-[10px] font-bold text-indigo-900/60 block">Callback</span>
                      <span className="font-bold text-indigo-950">{selected.context_memory?.known_callback_time || '—'}</span>
                    </div>
                  </div>
                </div>

                <div className="glass-panel rounded-3xl p-5 space-y-3 max-h-[430px] overflow-y-auto">
                  <h3 className="text-sm font-extrabold text-indigo-950">Complete Transcript ({selected.messages.length} turns)</h3>
                  {selected.messages.map((m) => (
                    <div key={m.turn_id} className="rounded-2xl bg-white/75 border border-indigo-200/70 p-3.5 text-xs">
                      <div className="flex items-center justify-between font-bold text-indigo-900/70 mb-1">
                        <span className="uppercase">{m.speaker} · {m.language}</span>
                        <div className="flex items-center gap-1.5">
                          {m.requirement_changed && <StatusBadge value="follow_up_needed" label="Req Changed" />}
                          {m.contradiction_detected && <StatusBadge value="failed" label="Contradiction" />}
                          {m.is_unrelated_question && <StatusBadge value="pending" label="Off-topic" />}
                          <span>{m.intent?.replace(/_/g, ' ')}</span>
                        </div>
                      </div>
                      <p className="text-sm text-indigo-950">{m.text}</p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
