const API_BASE = 'http://127.0.0.1:8002';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      detail = data.detail || data.message || detail;
    } catch {
      detail = await res.text();
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  baseUrl: API_BASE,
  health: () => request<{
    status: string;
    app_name: string;
    mongodb_connected: boolean;
    mongodb_db: string;
    gemini_configured: boolean;
    gemini_model: string;
    whatsapp_mode: 'simulation' | 'live_cloud_api';
  }>('/api/health'),

  // Analytics & Dashboard
  getAnalyticsOverview: () => request<import('../types').AnalyticsOverview>('/api/analytics/overview'),

  // Voice Agent
  startVoiceCall: (payload: {
    customer_id?: string;
    customer_name?: string;
    customer_phone?: string;
    direction: 'inbound' | 'outbound';
    language: string;
    initial_context?: string;
  }) => request<any>('/api/voice/start', { method: 'POST', body: JSON.stringify(payload) }),

  sendVoiceTurn: (payload: {
    call_id: string;
    utterance: string;
    language?: string;
    interrupted_ai?: boolean;
    speech_recognition_error?: string;
    simulate_ai_failure?: boolean;
  }) => request<any>('/api/voice/turn', { method: 'POST', body: JSON.stringify(payload) }),

  sendSilenceEvent: (payload: { call_id: string; silence_seconds: number }) =>
    request<any>('/api/voice/silence', { method: 'POST', body: JSON.stringify(payload) }),

  endVoiceCall: (payload: { call_id: string; status?: string; failure_reason?: string; duration_seconds?: number }) =>
    request<any>('/api/voice/end', { method: 'POST', body: JSON.stringify(payload) }),

  uploadCallAudio: (callId: string, blob: Blob) => {
    const form = new FormData();
    form.append('audio', blob, `${callId}.webm`);
    return request<{ call_id: string; audio_sample_url: string; bytes: number }>(`/api/voice/${callId}/audio`, {
      method: 'POST',
      body: form,
    });
  },

  // WhatsApp Automation
  listWhatsAppEnquiries: () =>
    request<{ mode: 'simulation' | 'live_cloud_api'; items: import('../types').WhatsAppEnquiry[] }>('/api/whatsapp/enquiries'),
  createWhatsAppEnquiry: (payload: { customer_name: string; customer_phone: string; message: string; language?: string }) =>
    request<import('../types').WhatsAppEnquiry>('/api/whatsapp/enquiries', { method: 'POST', body: JSON.stringify(payload) }),
  replyWhatsAppEnquiry: (enquiryId: string, payload: { message: string; sender: 'customer' | 'agent'; language?: string }) =>
    request<import('../types').WhatsAppEnquiry>(`/api/whatsapp/enquiries/${enquiryId}/reply`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateWhatsAppFollowUp: (enquiryId: string, payload: { follow_up_at?: string; follow_up_notes?: string; workflow_stage?: string }) =>
    request<import('../types').WhatsAppEnquiry>(`/api/whatsapp/enquiries/${enquiryId}/followup`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Customers
  listCustomers: (params?: { search?: string; qualification_status?: string; interest_level?: string; language?: string }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.qualification_status) qs.set('qualification_status', params.qualification_status);
    if (params?.interest_level) qs.set('interest_level', params.interest_level);
    if (params?.language) qs.set('language', params.language);
    return request<{ items: import('../types').Customer[]; total: number }>(`/api/customers?${qs.toString()}`);
  },
  getCustomerProfile: (customerId: string) =>
    request<{ customer: import('../types').Customer; calls: import('../types').CallRecord[]; conversations: import('../types').ConversationRecord[] }>(
      `/api/customers/${customerId}`
    ),
  createCustomer: (payload: Record<string, unknown>) =>
    request<import('../types').Customer>('/api/customers', { method: 'POST', body: JSON.stringify(payload) }),
  updateCustomer: (customerId: string, payload: Record<string, unknown>) =>
    request<import('../types').Customer>(`/api/customers/${customerId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteCustomer: (customerId: string) =>
    request<{ deleted: boolean }>(`/api/customers/${customerId}`, { method: 'DELETE' }),

  // Calls & Conversations
  listCalls: (params?: { status?: string; direction?: string; qualification_result?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.direction) qs.set('direction', params.direction);
    if (params?.qualification_result) qs.set('qualification_result', params.qualification_result);
    return request<{ items: import('../types').CallRecord[]; total: number }>(`/api/calls?${qs.toString()}`);
  },
  getCallDetail: (callId: string) =>
    request<{ call: import('../types').CallRecord; conversation: import('../types').ConversationRecord | null; customer: import('../types').Customer | null }>(
      `/api/calls/${callId}`
    ),
  listConversations: (params?: { channel?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.channel) qs.set('channel', params.channel);
    if (params?.search) qs.set('search', params.search);
    return request<{ items: import('../types').ConversationRecord[]; total: number }>(`/api/conversations?${qs.toString()}`);
  },

  // Qualification
  getQualificationRules: () => request<import('../types').QualificationRules>('/api/qualification/rules'),
  updateQualificationRules: (rules: import('../types').QualificationRules) =>
    request<import('../types').QualificationRules>('/api/qualification/rules', { method: 'PUT', body: JSON.stringify(rules) }),
  reEvaluateAllLeads: () => request<{ re_evaluated: number }>('/api/qualification/evaluate-all', { method: 'POST' }),
  listQualificationLeads: () => request<{ items: import('../types').Customer[] }>('/api/qualification/leads'),

  // Test Scenarios
  listScenarios: () => request<{ items: import('../types').TestScenario[]; total: number }>('/api/scenarios'),
  runScenario: (scenarioId: string) => request<import('../types').TestScenario>(`/api/scenarios/${scenarioId}/run`, { method: 'POST' }),
  runAllScenarios: () => request<{ total: number; passed: number; failed: number; items: import('../types').TestScenario[] }>('/api/scenarios/run-all', { method: 'POST' }),

  // Settings
  getSettings: () => request<any>('/api/settings'),
  updateSettings: (payload: Record<string, unknown>) => request<any>('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  reseedDemoData: () => request<{ reseeded: boolean; counts: Record<string, number> }>('/api/settings/reseed', { method: 'POST' }),
};
