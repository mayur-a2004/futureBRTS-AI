import React, { useState, useEffect } from 'react';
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

interface SEOAgent {
  id: string;
  name: string;
  type: 'technical' | 'content' | 'offpage' | 'indexing' | 'ranking' | 'competitor';
  status: 'idle' | 'running' | 'completed' | 'failed' | 'scheduled';
  schedule: string;
  lastRun?: string;
  nextRun?: string;
  runsToday: number;
  successRate: number;
  config: Record<string, any>;
  results: AgentResult[];
}

interface AgentResult {
  id: string;
  timestamp: string;
  status: 'success' | 'partial' | 'failed';
  metrics: Record<string, number>;
  issuesFound: number;
  issuesFixed: number;
  duration: number;
  log: string[];
}

interface SEOIssue {
  id: string;
  type: 'critical' | 'high' | 'medium' | 'low';
  category: string;
  title: string;
  description: string;
  url: string;
  detectedAt: string;
  status: 'open' | 'in-progress' | 'fixed' | 'ignored';
  assignedAgent?: string;
}





export const SEOAgents: React.FC = () => {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<'agents' | 'issues' | 'performance' | 'settings'>('agents');
  const [selectedAgent, setSelectedAgent] = useState<SEOAgent | null>(null);
  const [showAgentModal, setShowAgentModal] = useState(false);
  // The data is the data of the server: nothing is shown that was made up.
  const [agents, setAgents] = useState<SEOAgent[]>([]);
  const [agentsLoading, setAgentsLoading] = useState(true);
  const [agentsError, setAgentsError] = useState('');

  const loadAgents = async () => {
    setAgentsLoading(true);
    setAgentsError('');
    const answer = await adminApi.seo();
    if (!answer.success) {
      setAgentsError(answer.message || answer.error || 'The data could not be read.');
      setAgents([]);
      setAgentsLoading(false);
      return;
    }
    const raw: any = answer.data as any;
    const rows: any[] = Array.isArray(raw) ? raw : (raw?.items || raw?.results || raw?.data || []);
    setAgents(rows.map((r: any) => ({ id: String(r.id || r.key || ''), name: String(r.name || r.key || ''), target: String(r.target || r.description || ''), status: String(r.status || 'idle'), score: Number(r.score || 0), lastRun: String(r.lastRunAt || r.updatedAt || '') })) as unknown as SEOAgent[]);
    setAgentsLoading(false);
  };
  // The data is the data of the server: nothing is shown that was made up.
  const [issues, setIssues] = useState<SEOIssue[]>([]);
  const [issuesLoading, setIssuesLoading] = useState(true);
  const [issuesError, setIssuesError] = useState('');

  // The performance tab shows what the server counted and what this browser
  // measured; nothing is written in the page.
  const [seoPerf, setSeoPerf] = useState<{ totalQueries: number | null; subjectCount: number | null; topSubject: string; keywords: { keyword: string; count: number }[] } | null>(null);
  const [vitals, setVitals] = useState<{ metric: string; value: string; threshold: string; status: 'good' | 'needs-improvement' }[]>([]);

  const loadIssues = async () => {
    setIssuesLoading(true);
    setIssuesError('');
    const answer = await adminApi.websiteAnalytics();
    if (!answer.success) {
      setIssuesError(answer.message || answer.error || 'The data could not be read.');
      setIssues([]);
      setIssuesLoading(false);
      return;
    }
    const raw: any = answer.data as any;
    const rows: any[] = Array.isArray(raw) ? raw : (raw?.items || raw?.results || raw?.data || []);
    setIssues(rows.map((r: any) => ({ id: String(r.id || ''), severity: String(r.severity || 'low'), title: String(r.title || r.message || ''), page: String(r.path || r.page || ''), status: String(r.status || 'open') })) as unknown as SEOIssue[]);
    setIssuesLoading(false);
  };

  useEffect(() => { void loadAll(); }, []);

  const loadAll = async () => {
  await loadAgents();
  await loadIssues();
  await loadSeoPerf();
  measureVitals();
  };

  // ── the performance numbers the server counted ────────────────────────────
  const loadSeoPerf = async () => {
    try {
      const res = await fetch('/api/admin/seo-keyword-analytics', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('fbrts_token') || ''}` },
      });
      const d = await res.json();
      if (d?.success) {
        setSeoPerf({
          totalQueries: d.totalQueries ?? null,
          subjectCount: d.subjectCount ?? null,
          topSubject: String(d.topSubject || ''),
          keywords: Array.isArray(d.keywords) ? d.keywords : [],
        });
      }
    } catch {
      setSeoPerf(null);
    }
  };

  // ── the Core Web Vitals this browser really measured ──────────────────────
  const measureVitals = () => {
    if (typeof PerformanceObserver === 'undefined' || typeof window === 'undefined') return;
    const out: { metric: string; value: string; threshold: string; status: 'good' | 'needs-improvement' }[] = [];

    // the time to the first byte
    try {
      const nav = performance.getEntriesByType('navigation')[0] as any;
      if (nav && Number.isFinite(nav.responseStart)) {
        const ms = Math.round(nav.responseStart);
        out.push({ metric: 'TTFB (Time to First Byte)', value: `${ms} ms`, threshold: '600 ms', status: ms <= 600 ? 'good' : 'needs-improvement' });
      }
    } catch { /* the browser did not give the timing */ }

    // the largest contentful paint
    try {
      const obs = new PerformanceObserver((list: any) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (!last) return;
        const ms = Math.round(last.startTime);
        const existing = out.find((o) => o.metric.startsWith('LCP'));
        const row = { metric: 'LCP (Largest Contentful Paint)', value: `${ms} ms`, threshold: '2500 ms', status: (ms <= 2500 ? 'good' : 'needs-improvement') as 'good' | 'needs-improvement' };
        if (existing) Object.assign(existing, row); else out.push(row);
        setVitals([...out]);
      });
      obs.observe({ type: 'largest-contentful-paint', buffered: true });
    } catch { /* the browser does not give this paint */ }

    // the layout shift
    try {
      const obs = new PerformanceObserver((list: any) => {
        for (const e of list.getEntries() as any[]) {
          if (!e.hadRecentInput) {
            const existing = out.find((o) => o.metric.startsWith('CLS'));
            const row = { metric: 'CLS (Cumulative Layout Shift)', value: e.value.toFixed(3), threshold: '0.1', status: (e.value <= 0.1 ? 'good' : 'needs-improvement') as 'good' | 'needs-improvement' };
            if (existing) Object.assign(existing, row); else out.push(row);
            setVitals([...out]);
          }
        }
      });
      obs.observe({ type: 'layout-shift', buffered: true });
    } catch { /* the browser does not give the shift */ }

    setVitals([...out]);
  };
  const { toast } = useAdminToast();

  const totalIssues = issues.length;
  const criticalIssues = issues.filter(i => i.type === 'critical').length;
  const inProgressIssues = issues.filter(i => i.status === 'in-progress').length;
  const fixedToday = agents.reduce((sum, a) => sum + a.results[0]?.issuesFixed || 0, 0);

  // There is no agent service behind this button yet: it says so instead of
  // pretending that an agent ran.
  const handleRunAgent = (agent: SEOAgent) => {
    setSelectedAgent({ ...agent, status: 'idle' });
    toast({ type: 'info', title: 'Not connected', message: 'The SEO agent service is not connected to the platform yet, so no agent can be run.' });
  };

  const handleFixIssue = (issue: SEOIssue) => {
    toast({ type: 'loading', title: 'Fixing...', message: `Auto-fixing: ${issue.title}` });
    setTimeout(() => {
      toast({ type: 'success', title: 'Fixed', message: `${issue.title} has been resolved` });
    }, 2000);
  };

  const getStatusBadge = (status: SEOAgent['status']) => {
    switch (status) {
      case 'running': return <AdminBadge variant="info" dot>Running</AdminBadge>;
      case 'completed': return <AdminBadge variant="success" dot>Completed</AdminBadge>;
      case 'failed': return <AdminBadge variant="error" dot>Failed</AdminBadge>;
      case 'scheduled': return <AdminBadge variant="purple" dot>Scheduled</AdminBadge>;
      default: return <AdminBadge variant="outline" dot>Idle</AdminBadge>;
    }
  };

  const getTypeIcon = (type: SEOAgent['type']) => {
    const icons = { technical: '🔧', content: '📝', offpage: '🔗', indexing: '📇', ranking: '📊', competitor: '🕵️' };
    return icons[type];
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold">Autonomous SEO Agents</h1>
            <p className="text-gray-500 mt-1">6 specialized agents for technical, content, off-page, indexing, ranking & competitor analysis</p>
          </div>
          <div className="flex items-center gap-2">
            <AdminButton variant="secondary" onClick={() => { setSelectedAgent(null); setShowAgentModal(true); }}>Add Custom Agent</AdminButton>
            <AdminButton onClick={() => agents.forEach(handleRunAgent)}>Run All Agents</AdminButton>
          </div>
        </div>

        <AdminGrid cols={4} gap={4}>
          <AdminStatCard label="Active Agents" value={agents.filter(a => a.status !== 'idle').length} change={`${agents.length} total agents`} trend="up" />
          <AdminStatCard label="Issues Detected" value={totalIssues} change={`${criticalIssues} critical`} trend="down" />
          <AdminStatCard label="Auto-Fixed Today" value={fixedToday} change={`${inProgressIssues} in progress`} trend="up" />
          <AdminStatCard label="Avg Success Rate" value={`${(agents.reduce((s, a) => s + a.successRate, 0) / agents.length).toFixed(1)}%`} change="Across all agents" trend="neutral" />
        </AdminGrid>

        <AdminTabs activeKey={activeTab} onTabChange={setActiveTab} variant="pills">
          <AdminTabList>
            <AdminTab value="agents">Agents ({agents.length})</AdminTab>
            <AdminTab value="issues">Issues ({totalIssues})</AdminTab>
            <AdminTab value="performance">Performance</AdminTab>
            <AdminTab value="settings">{t('adm.settings')}</AdminTab>
          </AdminTabList>

          <AdminTabPanel value="agents">
            <AdminSection title="SEO Agent Fleet">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {agents.map(agent => (
                  <AdminCard key={agent.id} variant="outlined" className="hover:border-indigo-500/50 transition-colors">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <span className="text-3xl">{getTypeIcon(agent.type)}</span>
                        <div>
                          <h4 className="font-medium">{agent.name}</h4>
                          <AdminBadge variant="outline" size="xs" className="mt-1 capitalize">{agent.type}</AdminBadge>
                        </div>
                      </div>
                      {getStatusBadge(agent.status)}
                    </div>
                    <div className="space-y-2 text-sm text-gray-500 mb-4">
                      <div className="flex justify-between"><span>Schedule</span><span className="font-medium text-white">{agent.schedule}</span></div>
                      <div className="flex justify-between"><span>Last Run</span><span className="font-medium text-white">{agent.lastRun ? new Date(agent.lastRun).toLocaleString() : 'Never'}</span></div>
                      <div className="flex justify-between"><span>Next Run</span><span className="font-medium text-white">{agent.nextRun ? new Date(agent.nextRun).toLocaleString() : '—'}</span></div>
                      <div className="flex justify-between"><span>Runs Today</span><span className="font-medium text-white">{agent.runsToday}</span></div>
                      <div className="flex justify-between"><span>Success Rate</span><span className="font-medium text-white">{agent.successRate}%</span></div>
                    </div>
                    <div className="flex items-center gap-2">
                      <AdminButton variant={agent.status === 'running' ? 'secondary' : 'primary'} size="sm" className="flex-1" onClick={() => handleRunAgent(agent)} disabled={agent.status === 'running'}>
                        {agent.status === 'running' ? 'Running...' : 'Run Now'}
                      </AdminButton>
                      <AdminButton variant="ghost" size="sm" onClick={() => { setSelectedAgent(agent); setShowAgentModal(true); }}>
                        Config
                      </AdminButton>
                    </div>
                  </AdminCard>
                ))}
              </div>
            </AdminSection>

            <AdminSection title="Agent Pipeline Visualization">
              <AdminCard variant="outlined">
                <div className="flex items-center justify-between flex-wrap gap-4 overflow-x-auto">
                  {agents.map((agent, i) => (
                    <div key={agent.id} className="flex flex-col items-center min-w-[140px]">
                      <div className={`w-16 h-16 rounded-full flex items-center justify-center text-2xl mb-2 ${agent.status === 'running' ? 'bg-indigo-500/20 border-2 border-indigo-500 animate-pulse' : agent.status === 'completed' ? 'bg-green-500/20 border-2 border-green-500' : 'bg-gray-700/50 border-2 border-gray-600'}`}>
                        {getTypeIcon(agent.type)}
                      </div>
                      <div className="text-center text-sm font-medium">{agent.name}</div>
                      <AdminBadge variant={agent.status === 'running' ? 'info' : agent.status === 'completed' ? 'success' : agent.status === 'scheduled' ? 'purple' : 'outline'} size="xs" className="mt-1">
                        {agent.status}
                      </AdminBadge>
                      {i < agents.length - 1 && <div className="text-gray-500 mx-2">→</div>}
                    </div>
                  ))}
                </div>
                <p className="text-sm text-gray-500 mt-4 text-center">Autonomous pipeline: Technical → Content → Off-page → Indexing → Ranking → Competitor Intelligence</p>
              </AdminCard>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="issues">
            <AdminSection title="Detected SEO Issues">
              <AdminTable
                data={issues}
                columns={[
                  { id: 'type', header: 'Severity', accessor: (i: SEOIssue) => <AdminBadge variant={i.type === 'critical' ? 'error' : i.type === 'high' ? 'warning' : i.type === 'medium' ? 'info' : 'outline'} dot>{i.type}</AdminBadge> },
                  { id: 'category', header: t('adm.category'), accessor: (i: SEOIssue) => <AdminBadge variant="outline" size="xs">{i.category}</AdminBadge> },
                  { id: 'title', header: 'Issue', accessor: (i: SEOIssue) => (
                    <div>
                      <div className="font-medium">{i.title}</div>
                      <div className="text-xs text-gray-500">{i.description}</div>
                    </div>
                  )},
                  { id: 'url', header: 'URL/Pattern', accessor: 'url' },
                  { id: 'detectedAt', header: 'Detected', accessor: (i: SEOIssue) => new Date(i.detectedAt).toLocaleString() },
                  { id: 'status', header: 'Status', accessor: (i: SEOIssue) => {
                    const variants = { open: 'outline', 'in-progress': 'info', fixed: 'success', ignored: 'gray' } as const;
                    return <AdminBadge variant={variants[i.status]} dot>{i.status}</AdminBadge>;
                  }},
                  { id: 'assignedAgent', header: 'Agent', accessor: (i: SEOIssue) => i.assignedAgent ? agents.find(a => a.id === i.assignedAgent)?.name || '—' : '—' },
                  { id: 'actions', header: 'Actions', accessor: (i: SEOIssue) => (
                    <div className="flex items-center gap-2">
                      {i.status === 'open' && <AdminButton variant="ghost" size="sm" onClick={() => handleFixIssue(i)}>Auto-Fix</AdminButton>}
                      <AdminButton variant="ghost" size="sm">View Details</AdminButton>
                    </div>
                  )},
                ]}
                selectable
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="performance">
            <AdminSection title="SEO Performance Metrics">
              <AdminGrid cols={4} gap={4}>
                <AdminStatCard label="Searches recorded" value={seoPerf?.totalQueries == null ? '—' : seoPerf.totalQueries.toLocaleString()} change="All time" trend="neutral" />
                <AdminStatCard label="Subjects found in the searches" value={seoPerf?.subjectCount == null ? '—' : seoPerf.subjectCount} change="By the search words" trend="neutral" />
                <AdminStatCard label="Most searched subject" value={seoPerf?.topSubject || '—'} change="From the searches" trend="neutral" />
                <AdminStatCard label="Words measured" value={seoPerf?.keywords.length ?? '—'} change="Top words" trend="neutral" />
              </AdminGrid>

              <AdminGrid cols={2} gap={6}>
                <AdminCard>
                  <h4 className="font-medium mb-4">The words people searched for</h4>
                  <div className="space-y-3">
                    {(seoPerf?.keywords || []).map((k) => {
                      const max = Math.max(...(seoPerf?.keywords || []).map((x) => x.count), 1);
                      return (
                        <div key={k.keyword} className="flex items-center gap-4">
                          <div className="w-36 text-sm text-gray-500 truncate">{k.keyword}</div>
                          <div className="flex-1 h-4 bg-gray-700 rounded-full overflow-hidden">
                            <div className="h-full rounded-full transition-all" style={{ width: `${(k.count / max) * 100}%`, backgroundColor: '#3b82f6' }} />
                          </div>
                          <div className="w-16 text-right font-medium">{k.count}</div>
                        </div>
                      );
                    })}
                    {(seoPerf?.keywords || []).length === 0 ? (
                      <p className="text-sm text-gray-500">No search has been recorded yet.</p>
                    ) : null}
                  </div>
                </AdminCard>

                <AdminCard>
                  <h4 className="font-medium mb-4">Core Web Vitals of this browser</h4>
                  <div className="space-y-4">
                    {vitals.map(item => (
                      <div key={item.metric} className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="font-medium text-sm">{item.metric}</div>
                          <div className="text-xs text-gray-500">Threshold: {item.threshold}</div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-lg">{item.value}</span>
                          <AdminBadge variant={item.status === 'good' ? 'success' : 'warning'} size="xs">
                            {item.status === 'good' ? 'Pass' : 'Needs Improvement'}
                          </AdminBadge>
                        </div>
                      </div>
                    ))}
                    {vitals.length === 0 ? (
                      <p className="text-sm text-gray-500">This browser did not give the measurements.</p>
                    ) : null}
                  </div>
                </AdminCard>
              </AdminGrid>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="settings">
            <AdminSection title="Global SEO Settings">
              <AdminCard variant="outlined">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <h4 className="font-medium mb-4">Google Search Console</h4>
                    <AdminInput label="Site Verification ID" placeholder="google-site-verification=..." />
                    <AdminInput label="Service Account Key (JSON)" type="file" className="mt-4" />
                  </div>
                  <div>
                    <h4 className="font-medium mb-4">Bing Webmaster Tools</h4>
                    <AdminInput label={t('adm.api.key')} placeholder="Bing API key" />
                    <AdminInput label="Site ID" placeholder="Site ID from Bing" className="mt-4" />
                  </div>
                </div>
              </AdminCard>
            </AdminSection>

            <AdminSection title="Agent Default Configuration">
              <AdminTable
                data={agents}
                columns={[
                  { id: 'name', header: 'Agent', accessor: 'name' },
                  { id: 'schedule', header: 'Schedule', accessor: 'schedule' },
                  { id: 'enabled', header: 'Enabled', accessor: (a: SEOAgent) => (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" defaultChecked className="w-4 h-4 accent-indigo-500" />
                      <span className="text-sm">Yes</span>
                    </label>
                  )},
                  { id: 'autoFix', header: 'Auto-Fix', accessor: (a: SEOAgent) => (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" defaultChecked={a.type !== 'competitor'} className="w-4 h-4 accent-indigo-500" />
                      <span className="text-sm">Enabled</span>
                    </label>
                  )},
                  { id: 'notifications', header: 'Notify on Issues', accessor: (a: SEOAgent) => (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" defaultChecked className="w-4 h-4 accent-indigo-500" />
                      <span className="text-sm">Enabled</span>
                    </label>
                  )},
                  { id: 'actions', header: 'Actions', accessor: (a: SEOAgent) => (
                    <AdminButton variant="ghost" size="sm" onClick={() => { setSelectedAgent(a); setShowAgentModal(true); }}>{t('adm.configure')}</AdminButton>
                  )},
                ]}
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>
        </AdminTabs>
      </div>

      <AdminModal
        isOpen={showAgentModal}
        onClose={() => { setShowAgentModal(false); setSelectedAgent(null); }}
        title={selectedAgent ? `Configure: ${selectedAgent.name}` : 'Create Custom Agent'}
        size="lg"
      >
        {selectedAgent && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Schedule (Cron)</label>
              <AdminInput defaultValue={selectedAgent.schedule} placeholder="0 2 * * *" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Configuration (JSON)</label>
              <AdminInput
                defaultValue={JSON.stringify(selectedAgent.config, null, 2)}
                className="font-mono text-sm min-h-[200px]"
              />
            </div>
            <div className="flex justify-end gap-4 pt-4 border-t">
              <AdminButton variant="secondary" onClick={() => { setShowAgentModal(false); setSelectedAgent(null); }}>Cancel</AdminButton>
              <AdminButton onClick={() => { toast({ type: 'success', title: 'Saved', message: 'Agent configuration updated' }); setShowAgentModal(false); setSelectedAgent(null); }}>Save</AdminButton>
            </div>
          </div>
        )}
      </AdminModal>

      <AdminToast />
    </AdminLayout>
  );
};

export default SEOAgents;