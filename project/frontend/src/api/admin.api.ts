// ── The admin API (the real data of the platform) ───────────────────────────────
// The admin pages read the server, not a list written in the file. Every call here goes to
// the gateway (/api/admin), which answers with the records that really exist.
//
// The token is the one of the person who is signed in (the same one the rest of the app uses).

const BASE = '/api/admin';

const token = (): string => {
  try {
    return localStorage.getItem('fbrts_token') || localStorage.getItem('token') || '';
  } catch {
    return '';
  }
};

export interface AdminAnswer<T = any> {
  success: boolean;
  status: number;
  data: T;
  error?: string;
  message?: string;
}

/** One call to the admin API. The answer is always the same shape. */
export const adminGet = async <T = any>(path: string, params?: Record<string, any>): Promise<AdminAnswer<T>> => {
  try {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v === undefined || v === null || v === '') continue;
      q.set(k, String(v));
    }
    const url = `${BASE}${path}${q.toString() ? `?${q.toString()}` : ''}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token()}` } });
    const body: any = await res.json().catch(() => null);
    if (!res.ok) {
      return { success: false, status: res.status, data: (body?.data ?? body) as T, error: body?.error || `HTTP ${res.status}`, message: body?.message };
    }
    return { success: true, status: res.status, data: (body?.data ?? body) as T, message: body?.message };
  } catch (e: any) {
    return { success: false, status: 0, data: null as unknown as T, error: 'NETWORK', message: e?.message || 'The server could not be reached.' };
  }
};

/** The same, for a call that changes something. */
export const adminPost = async <T = any>(path: string, body?: any, params?: Record<string, any>): Promise<AdminAnswer<T>> => {
  try {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v === undefined || v === null || v === '') continue;
      q.set(k, String(v));
    }
    const url = `${BASE}${path}${q.toString() ? `?${q.toString()}` : ''}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    });
    const answer: any = await res.json().catch(() => null);
    if (!res.ok) {
      return { success: false, status: res.status, data: (answer?.data ?? answer) as T, error: answer?.error || `HTTP ${res.status}`, message: answer?.message };
    }
    return { success: true, status: res.status, data: (answer?.data ?? answer) as T, message: answer?.message };
  } catch (e: any) {
    return { success: false, status: 0, data: null as unknown as T, error: 'NETWORK', message: e?.message || 'The server could not be reached.' };
  }
};

/** A call that changes something with PUT. */
export const adminPut = async <T = any>(path: string, body?: any, params?: Record<string, any>): Promise<AdminAnswer<T>> => {
  try {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v === undefined || v === null || v === '') continue;
      q.set(k, String(v));
    }
    const url = `${BASE}${path}${q.toString() ? `?${q.toString()}` : ''}`;
    const res = await fetch(url, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    });
    const answer: any = await res.json().catch(() => null);
    if (!res.ok) {
      return { success: false, status: res.status, data: (answer?.data ?? answer) as T, error: answer?.error || `HTTP ${res.status}`, message: answer?.message };
    }
    return { success: true, status: res.status, data: (answer?.data ?? answer) as T, message: answer?.message };
  } catch (e: any) {
    return { success: false, status: 0, data: null as unknown as T, error: 'NETWORK', message: e?.message || 'The server could not be reached.' };
  }
};

/** A call that removes something. */
export const adminDelete = async <T = any>(path: string): Promise<AdminAnswer<T>> => {
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token()}` },
    });
    const answer: any = await res.json().catch(() => null);
    if (!res.ok) {
      return { success: false, status: res.status, data: (answer?.data ?? answer) as T, error: answer?.error || `HTTP ${res.status}`, message: answer?.message };
    }
    return { success: true, status: res.status, data: (answer?.data ?? answer) as T, message: answer?.message };
  } catch (e: any) {
    return { success: false, status: 0, data: null as unknown as T, error: 'NETWORK', message: e?.message || 'The server could not be reached.' };
  }
};

export const adminApi = {
  // the people of the platform
  users: () => adminGet<any[]>('/users'),
  userDetail: (userId: string) => adminGet(`/users/${encodeURIComponent(userId)}/detail`),
  forceLogout: (userId: string) => adminPost(`/users/${encodeURIComponent(userId)}/force-logout`),
  // the schools
  schools: () => adminGet<any[]>('/schools'),
  // the AI providers and their keys
  aiSettings: () => adminGet<any[]>('/ai/settings'),
  aiKeys: () => adminGet<any[]>('/ai/keys'),
  aiUsage: () => adminGet<any>('/ai/usage'),
  aiProviderHealth: () => adminGet<any>('/ai/health'),
  // the billing
  plans: () => adminGet<any[]>('/billing/plans'),
  transactions: () => adminGet<any[]>('/billing/transactions'),
  gateways: () => adminGet<any[]>('/billing/gateways'),
  // the website
  seo: () => adminGet<any>('/website/seo'),
  websiteAnalytics: () => adminGet<any>('/website/analytics'),
  contactInquiries: () => adminGet<any[]>('/website/contact-inquiries'),
  // the analytics
  visitors: () => adminGet<any>('/analytics/visitors'),
  platformAnalytics: (days: number) => adminGet<any>('/analytics/dashboard', { days }),
  overview: () => adminGet<any>('/overview'),
  // the curriculum of the schools
  curriculumStatus: () => adminGet<any>('/learning/curriculum-status'),
  curriculumReviewQueue: () => adminGet<any[]>('/learning/curriculum-review-queue'),
  // the segments, the campaigns and the workflows of the platform
  segments: () => adminGet<any[]>('/segments'),
  createSegment: (body: any) => adminPost('/segments', body),
  updateSegment: (id: string, body: any) => adminPut(`/segments/${encodeURIComponent(id)}`, body),
  deleteSegment: (id: string) => adminDelete(`/segments/${encodeURIComponent(id)}`),
  campaigns: () => adminGet<any[]>('/campaigns'),
  createCampaign: (body: any) => adminPost('/campaigns', body),
  updateCampaign: (id: string, body: any) => adminPut(`/campaigns/${encodeURIComponent(id)}`, body),
  deleteCampaign: (id: string) => adminDelete(`/campaigns/${encodeURIComponent(id)}`),
  workflows: () => adminGet<any[]>('/workflows'),
  createWorkflow: (body: any) => adminPost('/workflows', body),
  updateWorkflow: (id: string, body: any) => adminPut(`/workflows/${encodeURIComponent(id)}`, body),
  deleteWorkflow: (id: string) => adminDelete(`/workflows/${encodeURIComponent(id)}`),
  // the conversations that really happened
  chatSessions: () => adminGet<any>('/chat/sessions'),
  chatSessionMessages: (sessionId: string) => adminGet<any>(`/chat/sessions/${encodeURIComponent(sessionId)}/messages`),
  chatToolCalls: () => adminGet<any>('/chat/tool-calls'),
  featureModelMappings: () => adminGet<any[]>('/ai/feature-mappings'),
  updateFeatureModelMapping: (body: any) => adminPut('/ai/feature-mappings', body),
};

export default adminApi;
