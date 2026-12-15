import type {
  ChatSession,
  FaqItem,
  InteractionLog,
  SessionStatus,
  SupportAnalytics,
} from '../types/support';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export async function fetchSessions(): Promise<ChatSession[]> {
  const data = await requestJson<{ sessions: ChatSession[] }>('/api/sessions');
  return data.sessions;
}

export async function createNewSession(visitorName: string, channel = 'Web Widget'): Promise<ChatSession> {
  const data = await requestJson<{ session: ChatSession }>('/api/sessions', {
    method: 'POST',
    body: JSON.stringify({ visitorName, channel }),
  });
  return data.session;
}

export async function fetchSessionMessages(
  sessionId: string
): Promise<{ session: ChatSession; messages: InteractionLog[] }> {
  return requestJson<{ session: ChatSession; messages: InteractionLog[] }>(
    `/api/sessions/${encodeURIComponent(sessionId)}/messages`
  );
}

export async function patchSessionStatus(sessionId: string, status: SessionStatus): Promise<ChatSession> {
  const data = await requestJson<{ session: ChatSession }>(
    `/api/sessions/${encodeURIComponent(sessionId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }
  );
  return data.session;
}

export async function sendChatMessage(params: {
  sessionId?: string;
  message: string;
  visitorName?: string;
}): Promise<{ session: ChatSession; log: InteractionLog }> {
  return requestJson<{ session: ChatSession; log: InteractionLog }>('/api/chat', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function submitLogFeedback(
  logId: number,
  feedback: 'helpful' | 'unhelpful'
): Promise<InteractionLog> {
  const data = await requestJson<{ log: InteractionLog }>(`/api/logs/${logId}/feedback`, {
    method: 'POST',
    body: JSON.stringify({ feedback }),
  });
  return data.log;
}

export async function fetchInteractionLogs(filters: {
  search?: string;
  intent?: string;
  sentiment?: string;
  limit?: number;
}): Promise<InteractionLog[]> {
  const qs = new URLSearchParams();
  if (filters.search) qs.set('search', filters.search);
  if (filters.intent && filters.intent !== 'all') qs.set('intent', filters.intent);
  if (filters.sentiment && filters.sentiment !== 'all') qs.set('sentiment', filters.sentiment);
  if (filters.limit) qs.set('limit', String(filters.limit));
  const data = await requestJson<{ logs: InteractionLog[] }>(`/api/logs?${qs.toString()}`);
  return data.logs;
}

export async function fetchFaqs(category?: string, search?: string): Promise<FaqItem[]> {
  const qs = new URLSearchParams();
  if (category && category !== 'All') qs.set('category', category);
  if (search) qs.set('search', search);
  const data = await requestJson<{ faqs: FaqItem[] }>(`/api/faqs?${qs.toString()}`);
  return data.faqs;
}

export async function createFaqItem(input: {
  category: string;
  question: string;
  answer: string;
  keywords: string;
}): Promise<FaqItem> {
  const data = await requestJson<{ faq: FaqItem }>('/api/faqs', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.faq;
}

export async function updateFaqItem(
  id: number,
  input: { category: string; question: string; answer: string; keywords: string }
): Promise<FaqItem> {
  const data = await requestJson<{ faq: FaqItem }>(`/api/faqs/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
  return data.faq;
}

export async function deleteFaqItem(id: number): Promise<void> {
  await requestJson<{ deleted: boolean }>(`/api/faqs/${id}`, {
    method: 'DELETE',
  });
}

export async function fetchAnalytics(): Promise<SupportAnalytics> {
  const data = await requestJson<{ analytics: SupportAnalytics }>('/api/analytics');
  return data.analytics;
}
