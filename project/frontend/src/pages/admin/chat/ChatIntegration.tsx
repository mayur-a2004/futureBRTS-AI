import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AdminLayout, AdminSection, AdminGrid, AdminStatCard } from '@/components/admin/layout';
import { AdminButton } from '@/components/admin/ui/AdminButton';
import { AdminCard } from '@/components/admin/ui/AdminCard';
import { AdminBadge } from '@/components/admin/ui/AdminBadge';
import { AdminTable } from '@/components/admin/ui/AdminTable';
import { AdminTabs, AdminTabList, AdminTab, AdminTabPanel } from '@/components/admin/ui/AdminTabs';
import { AdminToast, useToast } from '@/components/admin/ui/AdminToast';
import { AdminSelect } from '@/components/admin/ui/AdminSelect';
import { AdminInput } from '@/components/admin/ui/AdminInput';
import { AdminModal } from '@/components/admin/ui/AdminModal';
import { AdminTooltip } from '@/components/admin/ui/AdminTooltip';
import { useAdminToast } from '@/components/admin/ui/AdminToast';
import { adminApi } from '@/api/admin.api';
import { useI18n } from '@/i18n';

// The shape of a chat session as the server answers it. The chat systems do not record a model,
// a token count or a satisfaction score, so those fields are not here: the screen shows what
// really exists instead of a number that was invented.
interface ChatSession {
  id: string;
  system: 'BUILDER' | 'MINERVA';
  user: string;
  email: string;
  title: string;
  lastMessage: string;
  messageCount: number;
  status: string;
  startedAt: string | null;
  timestamp: string | null;
}

interface ToolCall {
  id: string;
  sessionId: string;
  tool: string;
  input: Record<string, any>;
  output: Record<string, any>;
  status: string;
  timestamp: string | null;
}

interface ChatAnalytics {
  totalSessions: number;
  activeSessions: number;
  totalMessages: number;
  avgMessagesPerSession: number;
  bySystem: { BUILDER: number; MINERVA: number };
}

const AVAILABLE_TOOLS = [
  { name: 'search_web', description: 'Search the web for real-time information', category: 'Research', enabled: true },
  { name: 'execute_sql', description: 'Execute SQL queries on database', category: 'Data', enabled: true },
  { name: 'vector_search', description: 'Semantic search in knowledge base', category: 'Data', enabled: true },
  { name: 'generate_image', description: 'Generate images with AI', category: 'Creative', enabled: true },
  { name: 'create_ticket', description: 'Create support ticket', category: 'Support', enabled: true },
  { name: 'send_email', description: 'Send email notifications', category: 'Communication', enabled: true },
  { name: 'get_user_profile', description: 'Fetch user profile and preferences', category: 'User', enabled: true },
  { name: 'check_subscription', description: 'Check user subscription status', category: 'Billing', enabled: true },
  { name: 'create_calendar_event', description: 'Create calendar events', category: 'Productivity', enabled: false },
  { name: 'analyze_sentiment', description: 'Analyze text sentiment', category: 'NLP', enabled: true },
];

export const ChatIntegration: React.FC = () => {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<'sessions' | 'tools' | 'analytics' | 'config' | 'monitoring'>('sessions');
  const [selectedSession, setSelectedSession] = useState<ChatSession | null>(null);
  const { toast } = useAdminToast();

  // The conversations and the tool calls come from the server: nothing is shown that was made up.
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [toolCalls, setToolCalls] = useState<ToolCall[]>([]);
  const [analytics, setAnalytics] = useState<ChatAnalytics>({
    totalSessions: 0, activeSessions: 0, totalMessages: 0, avgMessagesPerSession: 0,
    bySystem: { BUILDER: 0, MINERVA: 0 },
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadChats = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    const [s, t] = await Promise.all([adminApi.chatSessions(), adminApi.chatToolCalls()]);
    if (!s.success) {
      setLoadError(s.message || s.error || 'The conversations could not be read.');
      setSessions([]);
      setLoading(false);
      return;
    }
    const raw: any = s.data as any;
    const rows: any[] = Array.isArray(raw) ? raw : (raw?.sessions || []);
    setSessions(rows.map((r: any) => ({
      id: String(r.id || ''),
      system: String(r.system || 'BUILDER'),
      user: String(r.user || 'Guest'),
      email: String(r.email || ''),
      title: String(r.title || ''),
      lastMessage: String(r.lastMessage || ''),
      messageCount: Number(r.messageCount || 0),
      status: String(r.status || 'active'),
      startedAt: r.startedAt || null,
      timestamp: r.timestamp || null,
    } as ChatSession)));
    const a: any = (raw?.analytics) || {};
    setAnalytics({
      totalSessions: Number(a.totalSessions || 0),
      activeSessions: Number(a.activeSessions || 0),
      totalMessages: Number(a.totalMessages || 0),
      avgMessagesPerSession: Number(a.avgMessagesPerSession || 0),
      bySystem: { BUILDER: Number(a.bySystem?.BUILDER || 0), MINERVA: Number(a.bySystem?.MINERVA || 0) },
    });
    if (t.success) {
      const rawT: any = t.data as any;
      const toolRows: any[] = Array.isArray(rawT) ? rawT : (rawT?.toolCalls || []);
      setToolCalls(toolRows.map((r: any) => ({
        id: String(r.id || ''), sessionId: String(r.sessionId || ''), tool: String(r.tool || ''),
        input: r.input || {}, output: r.output || {}, status: String(r.status || ''), timestamp: r.timestamp || null,
      } as ToolCall)));
    } else {
      setToolCalls([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void loadChats(); }, [loadChats]);

  // the counts are counted from the rows the server answered
  const statusBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sessions) map.set(s.status || 'unknown', (map.get(s.status || 'unknown') || 0) + 1);
    return [...map.entries()].map(([name, count]) => ({ name, count }));
  }, [sessions]);

  const toolBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of toolCalls) map.set(c.tool || 'unknown', (map.get(c.tool || 'unknown') || 0) + 1);
    const total = toolCalls.length || 1;
    return [...map.entries()]
      .map(([name, count]) => ({ name, count, pct: Math.round((count / total) * 1000) / 10 }))
      .sort((a, b) => b.count - a.count);
  }, [toolCalls]);

  const dailyMessages = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sessions) {
      if (!s.timestamp) continue;
      const day = String(s.timestamp).slice(0, 10);
      map.set(day, (map.get(day) || 0) + s.messageCount);
    }
    const days: Array<{ day: string; count: number }> = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 3600 * 1000).toISOString().slice(0, 10);
      days.push({ day: d, count: map.get(d) || 0 });
    }
    return days;
  }, [sessions]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active': return <AdminBadge variant="success" dot>Active</AdminBadge>;
      case 'archived': return <AdminBadge variant="outline" dot>{t('adm.archived')}</AdminBadge>;
      default: return <AdminBadge variant="gray" dot>{status || '—'}</AdminBadge>;
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold">{t('admin.chat.title')}</h1>
            <p className="text-gray-500 mt-1">NL → SQL/API/Vector → synthesized answers with tool calling & monitoring</p>
          </div>
          <div className="flex items-center gap-2">
            <AdminButton variant="secondary">{t('adm.export.sessions')}</AdminButton>
            <AdminButton>{t('adm.live.monitor')}</AdminButton>
          </div>
        </div>

        <AdminGrid cols={4} gap={4}>
          <AdminStatCard label={t('admin.col.sessions')} value={String(analytics.totalSessions)} change="on the server" trend="neutral" />
          <AdminStatCard label={t('admin.col.activeSessions')} value={String(analytics.activeSessions)} change="status active" trend="neutral" />
          <AdminStatCard label={t('admin.col.messages')} value={analytics.totalMessages.toLocaleString()} change="counted from the sessions" trend="neutral" />
          <AdminStatCard label={t('admin.col.avgMessages')} value={String(analytics.avgMessagesPerSession)} change="of the sessions with messages" trend="neutral" />
        </AdminGrid>

        <AdminTabs activeKey={activeTab} onTabChange={setActiveTab} variant="pills">
          <AdminTabList>
            <AdminTab value="sessions">Sessions ({sessions.length})</AdminTab>
            <AdminTab value="tools">{t('adm.tool.calling')}</AdminTab>
            <AdminTab value="analytics">{t('adm.analytics')}</AdminTab>
            <AdminTab value="config">{t('adm.configuration')}</AdminTab>
            <AdminTab value="monitoring">{t('adm.live.monitor')}</AdminTab>
          </AdminTabList>

          <AdminTabPanel value="sessions">
            <AdminSection title="Chat Sessions">
              <AdminTable
                data={sessions}
                columns={[
                  { id: 'id', header: t('admin.col.sessionId'), accessor: (s: ChatSession) => <span className="font-mono text-sm">{s.id}</span> },
                  { id: 'user', header: t('admin.col.user'), accessor: (s: ChatSession) => (
                    <div>
                      <div className="font-medium">{s.user}</div>
                      <div className="text-xs text-gray-500">{s.email}</div>
                    </div>
                  )},
                  { id: 'system', header: t('admin.col.system'), accessor: (s: ChatSession) => <AdminBadge variant="outline" size="xs">{s.system}</AdminBadge> },
                  { id: 'status', header: t('admin.col.status'), accessor: (s: ChatSession) => getStatusBadge(s.status) },
                  { id: 'title', header: t('admin.col.conversation'), accessor: (s: ChatSession) => (
                    <div>
                      <div className="font-medium">{s.title || '—'}</div>
                      <div className="text-xs text-gray-500 truncate max-w-xs">{s.lastMessage || '—'}</div>
                    </div>
                  )},
                  { id: 'messages', header: t('admin.col.messages'), accessor: (s: ChatSession) => s.messageCount },
                  { id: 'startedAt', header: t('admin.col.started'), accessor: (s: ChatSession) => s.startedAt ? new Date(s.startedAt).toLocaleString() : '—' },
                  { id: 'actions', header: t('admin.col.actions'), accessor: (s: ChatSession) => (
                    <div className="flex items-center gap-2">
                      <AdminButton variant="ghost" size="sm" onClick={() => setSelectedSession(s)}>View</AdminButton>
                      <AdminButton variant="ghost" size="sm">{t('adm.replay')}</AdminButton>
                    </div>
                  )},
                ]}
                selectable
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="tools">
            <AdminSection title="Available Tools">
              <p className="text-gray-500 mb-4">Configure tools available for AI to call during chat sessions. Tools enable NL → SQL/API/Vector → synthesized answers.</p>
              <AdminTable
                data={AVAILABLE_TOOLS}
                columns={[
                  { id: 'name', header: t('admin.col.tool'), accessor: (t: any) => <span className="font-mono">{t.name}</span> },
                  { id: 'description', header: t('admin.col.description'), accessor: 'description' },
                  { id: 'category', header: t('admin.col.category'), accessor: (t: any) => <AdminBadge variant="outline" size="xs">{t.category}</AdminBadge> },
                  { id: 'enabled', header: t('admin.col.status'), accessor: (t: any) => (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" defaultChecked={t.enabled} className="w-4 h-4 accent-indigo-500" onChange={e => toast({ type: 'success', title: 'Updated', message: `${t.name} ${e.target.checked ? 'enabled' : 'disabled'}` })} />
                      <span className="text-sm">{t.enabled ? 'Enabled' : 'Disabled'}</span>
                    </label>
                  )},
                  { id: 'actions', header: t('admin.col.actions'), accessor: (t: any) => (
                    <div className="flex items-center gap-2">
                      <AdminButton variant="ghost" size="sm">{t('adm.configure')}</AdminButton>
                      <AdminButton variant="ghost" size="sm">{t('adm.test')}</AdminButton>
                      <AdminButton variant="ghost" size="sm">{t('adm.view.schema')}</AdminButton>
                    </div>
                  )},
                ]}
                striped
                hoverable
              />
            </AdminSection>

            <AdminSection title="Tool Call Logs">
              <AdminTable
                data={toolCalls}
                columns={[
                  { id: 'id', header: t('admin.col.callId'), accessor: (t: ToolCall) => <span className="font-mono text-sm">{t.id}</span> },
                  { id: 'sessionId', header: t('admin.col.sessionId'), accessor: 'sessionId' },
                  { id: 'tool', header: t('admin.col.tool'), accessor: (t: ToolCall) => <span className="font-mono">{t.tool}</span> },
                  { id: 'input', header: 'Input', accessor: (t: ToolCall) => <pre className="text-xs bg-gray-900 p-2 rounded max-w-xs overflow-auto">{JSON.stringify(t.input, null, 2)}</pre> },
                  { id: 'output', header: 'Output', accessor: (t: ToolCall) => <pre className="text-xs bg-gray-900 p-2 rounded max-w-xs overflow-auto">{JSON.stringify(t.output, null, 2).slice(0, 100)}...</pre> },
                  { id: 'status', header: t('admin.col.status'), accessor: (t: ToolCall) => <AdminBadge variant={t.status === 'success' ? 'success' : t.status === 'error' ? 'error' : 'warning'} dot>{t.status}</AdminBadge> },
                  { id: 'timestamp', header: 'Time', accessor: (t: ToolCall) => t.timestamp ? new Date(t.timestamp).toLocaleTimeString() : '—' },
                ]}
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="analytics">
            <AdminSection title="Chat Analytics">
              <AdminGrid cols={2} gap={6}>
                <AdminCard>
                  <h4 className="font-medium mb-4">{t('adm.sessions.by.system')}</h4>
                  {analytics.totalSessions === 0 ? (
                    <p className="text-sm text-gray-500">{t('admin.empty.noConversation')}</p>
                  ) : (
                    <div className="space-y-3">
                      {[
                        { name: 'Builder chat', count: analytics.bySystem.BUILDER },
                        { name: 'Minerva tutor', count: analytics.bySystem.MINERVA },
                      ].map(item => {
                        const pct = analytics.totalSessions ? Math.round((item.count / analytics.totalSessions) * 1000) / 10 : 0;
                        return (
                          <div key={item.name}>
                            <div className="flex justify-between text-sm mb-1">
                              <span>{item.name}</span>
                              <span className="font-medium">{item.count.toLocaleString()} ({pct}%)</span>
                            </div>
                            <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                              <div className="h-full bg-indigo-500" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </AdminCard>

                <AdminCard>
                  <h4 className="font-medium mb-4">{t('adm.sessions.by.status')}</h4>
                  {analytics.totalSessions === 0 ? (
                    <p className="text-sm text-gray-500">{t('admin.empty.noConversation')}</p>
                  ) : (
                    <div className="space-y-3">
                      {statusBreakdown.map(item => {
                        const pct = analytics.totalSessions ? Math.round((item.count / analytics.totalSessions) * 1000) / 10 : 0;
                        return (
                          <div key={item.name}>
                            <div className="flex justify-between text-sm mb-1">
                              <span>{item.name}</span>
                              <span className="font-medium">{item.count.toLocaleString()} ({pct}%)</span>
                            </div>
                            <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                              <div className="h-full bg-green-500" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </AdminCard>
              </AdminGrid>

              <AdminGrid cols={2} gap={6}>
                <AdminCard>
                  <h4 className="font-medium mb-4">{t('adm.messages.per.day.last.14.days')}</h4>
                  {dailyMessages.length === 0 ? (
                    <p className="text-sm text-gray-500">{t('admin.empty.noMessage')}</p>
                  ) : (
                    <div className="h-64 flex items-end justify-around">
                      {dailyMessages.map((d) => (
                        <div key={d.day} className="w-6 bg-indigo-500 rounded-t" style={{ height: `${Math.max(4, Math.round(d.count))}px` }} title={`${d.day}: ${d.count}`} />
                      ))}
                    </div>
                  )}
                </AdminCard>

                <AdminCard>
                  <h4 className="font-medium mb-4">{t('adm.tool.calls.by.tool')}</h4>
                  {toolBreakdown.length === 0 ? (
                    <p className="text-sm text-gray-500">{t('admin.empty.noToolCall')}</p>
                  ) : (
                    <div className="space-y-3">
                      {toolBreakdown.map(item => (
                        <div key={item.name}>
                          <div className="flex justify-between text-sm mb-1">
                            <span className="font-mono">{item.name}</span>
                            <span className="font-medium">{item.count.toLocaleString()}</span>
                          </div>
                          <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                            <div className="h-full bg-orange-500" style={{ width: `${item.pct}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </AdminCard>
              </AdminGrid>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="config">
            <AdminSection title="Chat Configuration">
              <AdminCard variant="outlined">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <h4 className="font-medium mb-4">{t('adm.default.ai.model')}</h4>
                    <AdminSelect
                      label="Primary Model"
                      options={[
                        { value: 'openrouter:gpt-4o', label: 'GPT-4o (OpenRouter)' },
                        { value: 'openrouter:claude-3.5-sonnet', label: 'Claude 3.5 Sonnet (OpenRouter)' },
                        { value: 'google-ai:gemini-1.5-pro', label: 'Gemini 1.5 Pro (Google AI)' },
                        { value: 'nvidia:nemotron-3-ultra', label: 'Nemotron 3 Ultra (NVIDIA)' },
                        { value: 'groq:llama-3.3-70b-versatile', label: 'Llama 3.3 70B (Groq)' },
                      ]}
                    />
                    <AdminSelect
                      label="Fallback Model"
                      options={[
                        { value: 'groq:llama-3.1-8b-instant', label: 'Llama 3.1 8B (Groq - Fast)' },
                        { value: 'nvidia:llama-3.1-nemotron-70b', label: 'Nemotron 70B (NVIDIA)' },
                        { value: 'openrouter:gpt-4o-mini', label: 'GPT-4o Mini (OpenRouter)' },
                      ]}
                      className="mt-4"
                    />
                  </div>
                  <div>
                    <h4 className="font-medium mb-4">{t('adm.session.limits')}</h4>
                    <AdminInput label="Max Messages per Session" type="number" defaultValue="100" className="mb-4" />
                    <AdminInput label="Session Timeout (minutes)" type="number" defaultValue="30" className="mb-4" />
                    <AdminInput label="Max Tokens per Request" type="number" defaultValue="4096" className="mb-4" />
                    <AdminInput label="Temperature" type="number" step="0.1" defaultValue="0.7" className="mb-4" />
                  </div>
                </div>
              </AdminCard>
            </AdminSection>

            <AdminSection title="System Prompt & Instructions">
              <AdminCard variant="outlined">
                <AdminInput
                  label="System Prompt"
                  placeholder="You are a helpful AI assistant for Future BRTS..."
                  className="min-h-[200px] font-mono text-sm"
                />
                <div className="mt-4 grid grid-cols-2 gap-4">
                  <AdminSelect
                    label="Response Language"
                    options={[
                      { value: 'auto', label: 'Auto-detect' },
                      { value: 'en', label: 'English' },
                      { value: 'hi', label: 'Hindi' },
                      { value: 'hinglish', label: 'Hinglish' },
                    ]}
                  />
                  <AdminSelect
                    label="Reasoning Mode"
                    options={[
                      { value: 'standard', label: 'Standard' },
                      { value: 'detailed', label: 'Detailed (Chain of Thought)' },
                      { value: 'concise', label: 'Concise' },
                    ]}
                  />
                </div>
              </AdminCard>
            </AdminSection>

            <AdminSection title="Builder/Tutor Chat Integration">
              <AdminCard variant="outlined">
                <h4 className="font-medium mb-4">{t('adm.tool.calling.for.builder.tutor')}</h4>
                <p className="text-gray-500 mb-4">Enable specific tools for the Builder (code generation) and Tutor (educational) chat modes.</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <h5 className="font-medium mb-3">🔧 Builder Mode Tools</h5>
                    <div className="space-y-2">
                      {['execute_code', 'search_docs', 'create_file', 'run_tests', 'deploy_preview', 'git_operations'].map(tool => (
                        <label key={tool} className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" defaultChecked className="w-4 h-4 accent-indigo-500" />
                          <span className="text-sm font-mono">{tool}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h5 className="font-medium mb-3">🎓 Tutor Mode Tools</h5>
                    <div className="space-y-2">
                      {['search_knowledge', 'generate_quiz', 'create_flashcards', 'explain_concept', 'grade_assignment', 'track_progress'].map(tool => (
                        <label key={tool} className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" defaultChecked className="w-4 h-4 accent-indigo-500" />
                          <span className="text-sm font-mono">{tool}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </AdminCard>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="monitoring">
            <AdminSection title="Live Session Monitor">
              <AdminCard variant="outlined">
                <div className="flex items-center justify-between mb-4">
                  <h4 className="font-medium">{t('adm.active.sessions')}</h4>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" defaultChecked className="w-4 h-4 accent-indigo-500" />
                    <span className="text-sm">{t('admin.label.autoRefresh')}</span>
                  </label>
                </div>
                <AdminTable
                  data={sessions.filter(s => s.status === 'active')}
                  columns={[
                    { id: 'id', header: t('admin.col.sessionId'), accessor: (s: ChatSession) => <span className="font-mono text-sm">{s.id}</span> },
                    { id: 'user', header: t('admin.col.user'), accessor: (s: ChatSession) => s.user },
                    { id: 'system', header: t('admin.col.system'), accessor: (s: ChatSession) => s.system },
                    { id: 'messages', header: t('admin.col.messages'), accessor: (s: ChatSession) => s.messageCount },
                    { id: 'duration', header: 'Duration', accessor: (s: ChatSession) => {
                      if (!s.startedAt) return '—';
                      const mins = Math.floor((Date.now() - new Date(s.startedAt).getTime()) / 60000);
                      return `${mins}m`;
                    }},
                    { id: 'actions', header: t('admin.col.actions'), accessor: () => (
                      <AdminButton variant="ghost" size="sm">{t('adm.view.live')}</AdminButton>
                    )},
                  ]}
                  striped
                  hoverable
                />
              </AdminCard>
            </AdminSection>

            <AdminSection title="Metrics from the server">
              <AdminGrid cols={4} gap={4}>
                <AdminStatCard label={t('admin.col.activeSessions')} value={String(analytics.activeSessions)} change="status active" trend="neutral" />
                <AdminStatCard label={t('admin.col.sessions')} value={String(analytics.totalSessions)} change="counted on the server" trend="neutral" />
                <AdminStatCard label={t('admin.col.messages')} value={analytics.totalMessages.toLocaleString()} change="in all the sessions" trend="neutral" />
                <AdminStatCard label={t('admin.col.avgMessages')} value={String(analytics.avgMessagesPerSession)} change="of the sessions with messages" trend="neutral" />
              </AdminGrid>
            </AdminSection>

            <AdminSection title="Tool calls (all the conversations)">
              <AdminCard variant="outlined">
                {toolBreakdown.length === 0 ? (
                  <p className="text-sm text-gray-500">{t('admin.empty.noToolCall')}</p>
                ) : (
                  <div className="space-y-3">
                    {toolBreakdown.map(item => (
                      <div key={item.name} className="flex items-center gap-4">
                        <span className="w-32 font-mono text-sm">{item.name}</span>
                        <div className="flex-1 h-4 bg-gray-700 rounded-full overflow-hidden">
                          <div className="h-full bg-indigo-500" style={{ width: `${item.pct}%` }} />
                        </div>
                        <span className="w-16 text-right text-sm text-gray-500">{item.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </AdminCard>
            </AdminSection>
          </AdminTabPanel>
        </AdminTabs>
      </div>

      <AdminToast />
    </AdminLayout>
  );
};

export default ChatIntegration;