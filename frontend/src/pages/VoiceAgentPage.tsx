import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Send,
  Volume2,
  VolumeX,
  AlertTriangle,
  Globe,
  Hand,
  Sparkles,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { api } from '../services/api';
import {
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
  speakText,
  stopSpeaking,
  SttController,
} from '../services/speech';
import { ContextMemory, Customer, LanguageCode } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';

interface ChatBubble {
  id: string;
  speaker: 'agent' | 'customer' | 'system';
  text: string;
  language: LanguageCode;
  intent?: string;
  flags?: Record<string, boolean>;
}

export const VoiceAgentPage: React.FC = () => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [callerName, setCallerName] = useState('');
  const [callerPhone, setCallerPhone] = useState('');
  const [direction, setDirection] = useState<'inbound' | 'outbound'>('inbound');
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [outboundTopic, setOutboundTopic] = useState('WhatsApp CRM and AI voice lead qualification');

  const [callId, setCallId] = useState<string | null>(null);
  const [callStatus, setCallStatus] = useState<string>('idle');
  const [messages, setMessages] = useState<ChatBubble[]>([]);
  const [memory, setMemory] = useState<ContextMemory | null>(null);
  const [qualInfo, setQualInfo] = useState<{ status: string; score: number; reason: string; follow_up_recommendation?: string } | null>(null);

  const [inputText, setInputText] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [micError, setMicError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [silenceCountdown, setSilenceCountdown] = useState<number>(0);
  const [callSeconds, setCallSeconds] = useState(0);
  const [simulateAiFail, setSimulateAiFail] = useState(false);

  const sttRef = useRef<SttController | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const callIdRef = useRef<string | null>(null);

  useEffect(() => {
    callIdRef.current = callId;
  }, [callId]);

  useEffect(() => {
    api.listCustomers().then((r) => setCustomers(r.items)).catch(() => {});
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, interimTranscript]);

  // Call duration timer & silence watcher
  useEffect(() => {
    if (callStatus !== 'in_progress') return;
    const timer = setInterval(() => {
      setCallSeconds((s) => s + 1);
      if (!isSpeaking && !sending) {
        setSilenceCountdown((prev) => prev + 1);
      } else {
        setSilenceCountdown(0);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [callStatus, isSpeaking, sending]);

  // Auto silence trigger at 12 seconds when call is active
  useEffect(() => {
    if (callStatus === 'in_progress' && silenceCountdown >= 12 && callId) {
      setSilenceCountdown(0);
      triggerSilenceEvent();
    }
  }, [silenceCountdown, callStatus, callId]);

  const speakIfEnabled = (text: string, lang: LanguageCode) => {
    if (!ttsEnabled || !text) return;
    speakText(
      text,
      lang,
      1.0,
      () => setIsSpeaking(true),
      () => setIsSpeaking(false)
    );
  };

  const stopAudioRecordingAndUpload = async (activeCallId: string) => {
    try {
      sttRef.current?.stop();
      setIsListening(false);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        await new Promise<void>((resolve) => {
          const rec = mediaRecorderRef.current!;
          rec.onstop = () => resolve();
          rec.stop();
        });
      }
      if (audioChunksRef.current.length > 0) {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        if (blob.size > 0) {
          await api.uploadCallAudio(activeCallId, blob);
        }
      }
    } catch {
      // Ignore non-critical audio upload errors on close
    } finally {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      audioChunksRef.current = [];
    }
  };

  const handleStartCall = async () => {
    setApiError(null);
    setMicError(null);
    try {
      const res = await api.startVoiceCall({
        customer_id: selectedCustomerId || undefined,
        customer_name: callerName.trim() || undefined,
        customer_phone: callerPhone.trim() || undefined,
        direction,
        language,
        initial_context: direction === 'outbound' ? outboundTopic : undefined,
      });
      const cid = res.call.call_id;
      setCallId(cid);
      setCallStatus('in_progress');
      setCallSeconds(0);
      setSilenceCountdown(0);
      setMemory(res.context_memory);
      setQualInfo({ status: res.call.qualification_result || 'pending', score: 0, reason: 'Call started' });
      setMessages([
        {
          id: 'greet',
          speaker: 'agent',
          text: res.agent_reply,
          language,
          intent: res.returning_customer ? 'returning_greeting' : 'greeting',
        },
      ]);
      speakIfEnabled(res.agent_reply, language);
    } catch (err: any) {
      setApiError(err.message || 'Failed to start voice call');
    }
  };

  const handleToggleMic = async () => {
    setMicError(null);
    if (isListening) {
      sttRef.current?.stop();
      setIsListening(false);
      return;
    }

    if (!isSpeechRecognitionSupported()) {
      setMicError('Web Speech API (SpeechRecognition) is unavailable in this browser. Use the text input below or Chrome/Edge for live voice.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      if (typeof MediaRecorder !== 'undefined') {
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunksRef.current.push(e.data);
        };
        recorder.start(1000);
      }
    } catch (err: any) {
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Microphone permission denied. Please grant mic access in browser settings or use the message input below.'
          : `Microphone initialization failed: ${err?.message || 'hardware unavailable'}`;
      setMicError(msg);
      return;
    }

    const rec = createSpeechRecognizer({
      language,
      onStateChange: (listening) => setIsListening(listening),
      onResult: (text, isFinal) => {
        setSilenceCountdown(0);
        if (isFinal) {
          setInterimTranscript('');
          const wasSpeaking = isSpeaking;
          if (wasSpeaking) {
            stopSpeaking();
            setIsSpeaking(false);
          }
          sendUtterance(text, wasSpeaking);
        } else {
          setInterimTranscript(text);
          if (isSpeaking) {
            stopSpeaking();
            setIsSpeaking(false);
          }
        }
      },
      onError: (code, humanMessage) => {
        setMicError(humanMessage);
        if (callIdRef.current && (code === 'audio-capture' || code === 'no-speech')) {
          api.sendVoiceTurn({ call_id: callIdRef.current, utterance: '', speech_recognition_error: `${code}: ${humanMessage}` }).then((res) => {
            if (res.agent_reply) {
              setMessages((prev) => [...prev, { id: `${Date.now()}`, speaker: 'agent', text: res.agent_reply, language: res.active_language }]);
            }
            if (res.call_status === 'failed') {
              setCallStatus('failed');
            }
          }).catch(() => {});
        }
      },
    });
    sttRef.current = rec;
    rec?.start();
  };

  const sendUtterance = async (text: string, interrupted = false) => {
    const activeCallId = callIdRef.current;
    if (!activeCallId || !text.trim() || sending) return;
    setSending(true);
    setSilenceCountdown(0);
    setApiError(null);

    setMessages((prev) => [
      ...prev,
      { id: `c-${Date.now()}`, speaker: 'customer', text: text.trim(), language, flags: { interrupted_ai: interrupted } },
    ]);

    try {
      const res = await api.sendVoiceTurn({
        call_id: activeCallId,
        utterance: text.trim(),
        language,
        interrupted_ai: interrupted,
        simulate_ai_failure: simulateAiFail,
      });

      if (res.active_language && res.active_language !== language) {
        setLanguage(res.active_language);
      }
      if (res.context_memory) setMemory(res.context_memory);
      if (res.qualification) setQualInfo(res.qualification);

      if (res.call_status === 'failed') {
        setCallStatus('failed');
        setApiError(res.error_detail || `Call failed: ${res.failure_reason}`);
        setMessages((prev) => [
          ...prev,
          { id: `sys-${Date.now()}`, speaker: 'system', text: `Call failed (${res.failure_reason}): ${res.error_detail || ''}`, language },
        ]);
        await stopAudioRecordingAndUpload(activeCallId);
      } else if (res.agent_reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            speaker: 'agent',
            text: res.agent_reply,
            language: res.active_language || language,
            intent: res.intent,
            flags: res.flags,
          },
        ]);
        speakIfEnabled(res.agent_reply, res.active_language || language);
      }
    } catch (err: any) {
      setApiError(err.message || 'Failed to reach AI conversation engine');
    } finally {
      setSending(false);
    }
  };

  const triggerSilenceEvent = async () => {
    if (!callIdRef.current) return;
    try {
      const res = await api.sendSilenceEvent({ call_id: callIdRef.current, silence_seconds: 12 });
      setMessages((prev) => [
        ...prev,
        { id: `s-sys-${Date.now()}`, speaker: 'system', text: `Silence detected (Retry ${res.retry_count})`, language },
        { id: `s-ag-${Date.now()}`, speaker: 'agent', text: res.agent_reply, language: res.active_language },
      ]);
      speakIfEnabled(res.agent_reply, res.active_language);
      if (res.call_status === 'failed') {
        setCallStatus('failed');
        await stopAudioRecordingAndUpload(callIdRef.current);
      }
    } catch (err: any) {
      setApiError(err.message);
    }
  };

  const handleInterruptAi = () => {
    stopSpeaking();
    setIsSpeaking(false);
    setMessages((prev) => [
      ...prev,
      { id: `int-${Date.now()}`, speaker: 'system', text: 'Customer interrupted AI response (barge-in active)', language },
    ]);
  };

  const handleEndCall = async () => {
    if (!callId) return;
    stopSpeaking();
    setIsSpeaking(false);
    await stopAudioRecordingAndUpload(callId);
    try {
      const res = await api.endVoiceCall({ call_id: callId, duration_seconds: Math.max(5, callSeconds) });
      setCallStatus(res.call.status);
      setQualInfo(res.qualification);
      setMessages((prev) => [
        ...prev,
        { id: `end-${Date.now()}`, speaker: 'system', text: `Call ended (${res.call.status}) — Qualification: ${res.qualification.status}`, language },
      ]);
    } catch (err: any) {
      setApiError(err.message);
    }
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    const wasSpeaking = isSpeaking;
    if (wasSpeaking) {
      stopSpeaking();
      setIsSpeaking(false);
    }
    const text = inputText;
    setInputText('');
    sendUtterance(text, wasSpeaking);
  };

  return (
    <div className="space-y-6 animate-page-enter">
      {/* Top Call Setup / Status Bar */}
      <div className="glass-panel rounded-3xl p-5 flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 flex-1">
          <div>
            <label className="block text-[11px] font-bold uppercase text-indigo-900/70 mb-1">Returning Customer</label>
            <select
              disabled={callStatus === 'in_progress'}
              value={selectedCustomerId}
              onChange={(e) => {
                setSelectedCustomerId(e.target.value);
                const found = customers.find((c) => c.customer_id === e.target.value);
                if (found) {
                  setCallerName(found.name);
                  setCallerPhone(found.phone);
                  setLanguage(found.preferred_language);
                }
              }}
              className="w-full rounded-xl bg-white/75 border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-950"
            >
              <option value="">New Caller</option>
              {customers.map((c) => (
                <option key={c.customer_id} value={c.customer_id}>
                  {c.name} ({c.phone})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase text-indigo-900/70 mb-1">Caller Name</label>
            <input
              disabled={callStatus === 'in_progress'}
              value={callerName}
              onChange={(e) => setCallerName(e.target.value)}
              placeholder="e.g. Aarav Mehta"
              className="w-full rounded-xl bg-white/75 border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase text-indigo-900/70 mb-1">Phone</label>
            <input
              disabled={callStatus === 'in_progress'}
              value={callerPhone}
              onChange={(e) => setCallerPhone(e.target.value)}
              placeholder="+91 98..."
              className="w-full rounded-xl bg-white/75 border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase text-indigo-900/70 mb-1">Call Mode</label>
            <select
              disabled={callStatus === 'in_progress'}
              value={direction}
              onChange={(e) => setDirection(e.target.value as 'inbound' | 'outbound')}
              className="w-full rounded-xl bg-white/75 border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-950"
            >
              <option value="inbound">Inbound Call</option>
              <option value="outbound">Outbound Call</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase text-indigo-900/70 mb-1">Active Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="w-full rounded-xl bg-white/75 border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-950"
            >
              <option value="en">English (en-IN)</option>
              <option value="hi">Hindi / Hinglish (hi-IN)</option>
              <option value="ta">Tamil (ta-IN)</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {callStatus !== 'in_progress' ? (
            <button
              onClick={handleStartCall}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-teal-500/25 hover:scale-[1.02] transition cursor-pointer"
            >
              <PhoneCall className="h-4 w-4" />
              Start Voice Call
            </button>
          ) : (
            <button
              onClick={handleEndCall}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-orange-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-rose-500/25 hover:scale-[1.02] transition cursor-pointer"
            >
              <PhoneOff className="h-4 w-4" />
              End Call ({Math.floor(callSeconds / 60)}:{String(callSeconds % 60).padStart(2, '0')})
            </button>
          )}
        </div>
      </div>

      {direction === 'outbound' && callStatus !== 'in_progress' && (
        <div className="glass-panel-aqua rounded-2xl px-4 py-3 flex items-center gap-3">
          <Sparkles className="h-4 w-4 text-teal-700 shrink-0" />
          <input
            value={outboundTopic}
            onChange={(e) => setOutboundTopic(e.target.value)}
            className="w-full bg-transparent text-xs font-semibold text-indigo-950 outline-none"
            placeholder="Outbound campaign topic..."
          />
        </div>
      )}

      {/* Alerts for Mic / AI Failures */}
      {micError && (
        <div className="glass-panel-warm rounded-2xl p-4 flex items-start gap-3 border border-rose-300 text-rose-950">
          <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm">
            <p className="font-bold">Microphone / Speech Recognition Notice</p>
            <p className="opacity-85">{micError}</p>
          </div>
        </div>
      )}
      {apiError && (
        <div className="glass-panel-warm rounded-2xl p-4 flex items-start gap-3 border border-rose-400 text-rose-950">
          <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm">
            <p className="font-bold">Conversation Engine Alert</p>
            <p className="opacity-85">{apiError}</p>
          </div>
        </div>
      )}

      {/* Main Voice Console & Live Context Memory */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Live Voice Interaction Pane */}
        <div className="xl:col-span-2 glass-panel rounded-3xl p-5 flex flex-col h-[560px]">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-indigo-200/60">
            <div className="flex items-center gap-3">
              <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white">
                {isSpeaking && <span className="animate-pulse-ring absolute inset-0 rounded-2xl bg-violet-400" />}
                <Mic className="h-5 w-5 relative z-10" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold text-indigo-950">
                    {callId ? `Active Session ${callId}` : 'Voice Agent Standby'}
                  </span>
                  <StatusBadge value={callStatus} />
                </div>
                <p className="text-xs text-indigo-900/70">
                  {isSpeaking
                    ? 'AI Agent is speaking (click Interrupt AI or speak to barge in)...'
                    : isListening
                    ? `Listening via microphone (${language.toUpperCase()}) · Silence timer ${silenceCountdown}s/12s`
                    : callStatus === 'in_progress'
                    ? `Ready for voice or text · Silence timer ${silenceCountdown}s/12s`
                    : 'Click Start Voice Call to begin a natural AI conversation'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => {
                  if (ttsEnabled) stopSpeaking();
                  setTtsEnabled((v) => !v);
                }}
                className="rounded-xl bg-indigo-100/80 px-3 py-1.5 text-xs font-bold text-indigo-900 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {ttsEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                {ttsEnabled ? 'TTS On' : 'TTS Muted'}
              </button>

              {callStatus === 'in_progress' && (
                <>
                  <button
                    onClick={handleToggleMic}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                      isListening
                        ? 'bg-rose-500 text-white shadow-md'
                        : 'bg-teal-500 text-white shadow-md'
                    }`}
                  >
                    {isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    {isListening ? 'Stop Mic' : 'Speak (Mic)'}
                  </button>
                  <button
                    onClick={handleInterruptAi}
                    disabled={!isSpeaking}
                    className="rounded-xl bg-amber-400/90 disabled:opacity-40 px-3 py-1.5 text-xs font-bold text-amber-950 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Hand className="h-3.5 w-3.5" />
                    Interrupt AI
                  </button>
                  <button
                    onClick={triggerSilenceEvent}
                    className="rounded-xl bg-purple-100 px-3 py-1.5 text-xs font-bold text-purple-900 inline-flex items-center gap-1.5 cursor-pointer"
                    title="Simulate customer silence timeout"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    Test Silence
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Transcript Stream */}
          <div className="flex-1 overflow-y-auto py-4 space-y-3 pr-1">
            {messages.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center text-indigo-900/60 px-6">
                <Globe className="h-10 w-10 text-indigo-400 mb-3" />
                <p className="text-sm font-bold text-indigo-950">Real-Time Multilingual Voice & Text Console</p>
                <p className="text-xs mt-1 max-w-md">
                  Try switching from English to Hindi/Tamil mid-call, changing your business requirement midway, asking an unrelated question, or interrupting the AI!
                </p>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${
                  m.speaker === 'customer' ? 'justify-end' : m.speaker === 'system' ? 'justify-center' : 'justify-start'
                }`}
              >
                {m.speaker === 'system' ? (
                  <span className="rounded-full bg-indigo-100/80 border border-indigo-200 px-3 py-1 text-[11px] font-bold text-indigo-800">
                    {m.text}
                  </span>
                ) : (
                  <div
                    className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm shadow-xs ${
                      m.speaker === 'customer'
                        ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white'
                        : 'bg-gradient-to-br from-sky-50/95 to-teal-50/95 border border-teal-200/70 text-indigo-950'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1 text-[10px] font-bold uppercase opacity-75">
                      <span>{m.speaker === 'customer' ? 'Customer' : 'AI Voice Agent'}</span>
                      <span>· {m.language.toUpperCase()}</span>
                      {m.intent && <span>· {m.intent.replace(/_/g, ' ')}</span>}
                    </div>
                    <p className="leading-relaxed">{m.text}</p>
                    {m.flags && (m.flags.requirement_changed || m.flags.contradiction_detected || m.flags.is_unrelated_question) && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {m.flags.requirement_changed && (
                          <span className="rounded-full bg-amber-200/90 text-amber-950 px-2 py-0.5 text-[10px] font-bold">
                            Requirement Changed
                          </span>
                        )}
                        {m.flags.contradiction_detected && (
                          <span className="rounded-full bg-rose-200/90 text-rose-950 px-2 py-0.5 text-[10px] font-bold">
                            Contradiction Clarified
                          </span>
                        )}
                        {m.flags.is_unrelated_question && (
                          <span className="rounded-full bg-sky-200/90 text-sky-950 px-2 py-0.5 text-[10px] font-bold">
                            Off-topic Redirected
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {interimTranscript && (
              <div className="flex justify-end">
                <div className="rounded-2xl bg-indigo-200/70 px-4 py-2 text-xs italic text-indigo-900">
                  Listening: "{interimTranscript}"...
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Input & Quick Challenge Prompts */}
          <div className="pt-3 border-t border-indigo-200/60 space-y-2.5">
            {callStatus === 'in_progress' && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold uppercase text-indigo-900/60 mr-1">Quick Try:</span>
                {[
                  'Hi, I am Riya. We need WhatsApp CRM automation, budget 50000 rupees.',
                  'Actually forget CRM, we need ecommerce order alerts instead.',
                  'Kya aap Hindi mein baat kar sakte hain? Budget 65000 rupaye hai.',
                  'Wait, who won the cricket match yesterday?',
                  'Callback tomorrow at 4 PM.',
                ].map((sample, i) => (
                  <button
                    key={i}
                    onClick={() => sendUtterance(sample, isSpeaking)}
                    className="rounded-full bg-indigo-100/80 hover:bg-indigo-200/80 px-2.5 py-1 text-[11px] font-semibold text-indigo-900 transition cursor-pointer"
                  >
                    {sample.slice(0, 32)}...
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={handleSendText} className="flex items-center gap-2">
              <input
                disabled={callStatus !== 'in_progress' || sending}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  callStatus === 'in_progress'
                    ? 'Speak via microphone or type customer utterance here...'
                    : 'Start a voice call first...'
                }
                className="flex-1 rounded-2xl bg-white/80 border border-indigo-200 px-4 py-2.5 text-sm text-indigo-950 outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={callStatus !== 'in_progress' || sending || !inputText.trim()}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-45 cursor-pointer"
              >
                <Send className="h-4 w-4" />
                Send
              </button>
            </form>
          </div>
        </div>

        {/* Live Context Memory & Lead Extraction Panel */}
        <div className="space-y-4">
          <div className="glass-panel-aqua rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-indigo-950">Live Lead Extraction & Memory</h3>
              <StatusBadge value={qualInfo?.status || 'pending'} />
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="rounded-2xl bg-white/60 p-3">
                <span className="font-bold text-indigo-900/60 block">Customer Name</span>
                <span className="font-bold text-indigo-950 text-sm">{memory?.known_name || 'Not captured yet'}</span>
              </div>
              <div className="rounded-2xl bg-white/60 p-3">
                <span className="font-bold text-indigo-900/60 block">Active Requirement</span>
                <span className="font-bold text-indigo-950 text-sm">{memory?.known_requirement || 'Not captured yet'}</span>
                {memory?.previous_requirements && memory.previous_requirements.length > 0 && (
                  <div className="mt-1.5 text-[11px] text-amber-800 font-semibold">
                    Changed from: {memory.previous_requirements.join(' → ')}
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-white/60 p-3">
                  <span className="font-bold text-indigo-900/60 block">Budget</span>
                  <span className="font-bold text-indigo-950 text-sm">{memory?.known_budget_text || '—'}</span>
                </div>
                <div className="rounded-2xl bg-white/60 p-3">
                  <span className="font-bold text-indigo-900/60 block">Interest</span>
                  <StatusBadge value={memory?.known_interest_level || 'unknown'} />
                </div>
              </div>
              <div className="rounded-2xl bg-white/60 p-3">
                <span className="font-bold text-indigo-900/60 block">Preferred Callback</span>
                <span className="font-bold text-indigo-950 text-sm">{memory?.known_callback_time || 'Not scheduled'}</span>
              </div>
              {memory?.pending_clarification && (
                <div className="rounded-2xl bg-rose-100/90 border border-rose-300 p-3 text-rose-950">
                  <span className="font-bold block">Contradiction Pending Clarification</span>
                  <span>{memory.pending_clarification}</span>
                </div>
              )}
              {qualInfo && (
                <div className="rounded-2xl bg-indigo-100/70 p-3">
                  <div className="flex items-center justify-between font-bold text-indigo-950">
                    <span>Lead Score</span>
                    <span>{qualInfo.score}/100</span>
                  </div>
                  <p className="mt-1 text-[11px] text-indigo-900/80">{qualInfo.reason}</p>
                </div>
              )}
            </div>
          </div>

          <div className="glass-panel-warm rounded-3xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-indigo-950">Error Handling & Resilience Controls</h3>
            <label className="flex items-center justify-between text-xs font-semibold text-indigo-950 cursor-pointer">
              <span>Simulate AI Response Failure</span>
              <input
                type="checkbox"
                checked={simulateAiFail}
                onChange={(e) => setSimulateAiFail(e.target.checked)}
                className="h-4 w-4 accent-rose-500"
              />
            </label>
            <button
              disabled={callStatus !== 'in_progress'}
              onClick={() => {
                if (!callId) return;
                api
                  .sendVoiceTurn({
                    call_id: callId,
                    utterance: '',
                    speech_recognition_error: 'audio-capture: simulated microphone noise',
                  })
                  .then((res) => {
                    setMessages((prev) => [
                      ...prev,
                      { id: `stt-${Date.now()}`, speaker: 'system', text: 'Simulated STT recognition error', language },
                      { id: `stta-${Date.now()}`, speaker: 'agent', text: res.agent_reply, language: res.active_language },
                    ]);
                    if (res.call_status === 'failed') setCallStatus('failed');
                  });
              }}
              className="w-full rounded-xl bg-rose-100 hover:bg-rose-200 disabled:opacity-45 px-3 py-2 text-xs font-bold text-rose-900 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Trigger Speech Recognition Failure
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
