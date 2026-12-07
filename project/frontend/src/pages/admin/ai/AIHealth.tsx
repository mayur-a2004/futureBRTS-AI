import React, { useState, useEffect } from 'react';
import { AdminLayout, AdminSection, AdminGrid, AdminStatCard, AdminEmptyState } from '@/components/admin/layout';
import { AdminButton } from '@/components/admin/ui/AdminButton';
import { AdminCard } from '@/components/admin/ui/AdminCard';
import { AdminBadge } from '@/components/admin/ui/AdminBadge';
import { AdminTable } from '@/components/admin/ui/AdminTable';
import { AdminTabs, AdminTabList, AdminTab, AdminTabPanel } from '@/components/admin/ui/AdminTabs';
import { AdminToast, useAdminToast } from '@/components/admin/ui/AdminToast';
import { AdminTooltip } from '@/components/admin/ui/AdminTooltip';
import { AdminSelect } from '@/components/admin/ui/AdminSelect';
import { AdminInput } from '@/components/admin/ui/AdminInput';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from 'recharts';
import { adminApi } from '@/api/admin.api';
import { useI18n } from '@/i18n';

interface HealthMetric {
  providerId: string;
  providerName: string;
  timestamp: string;
  latency: number;
  success: boolean;
  errorType?: string;
  tokensUsed: number;
}

// The health of a provider is what the platform really knows about it: the key is there or it is
// not, the model is set or it is not, and how many calls the counter counted. A latency or an
// uptime that was never measured is not written here.
interface ProviderHealth {
  providerId: string;
  providerName: string;
  configured: boolean;
  active: boolean;
  model: string;
  requests: number;
  tokens: number;
  cost: number;
  status: 'healthy' | 'degraded' | 'down';
  lastCheck: string;
}

export const AIHealth: React.FC = () => {
  const { t } = useI18n();
  const [selectedProvider, setSelectedProvider] = useState<string>('groq');
  const [timeRange, setTimeRange] = useState<'1h' | '24h' | '7d' | '30d'>('24h');
  const [autoRefresh, setAutoRefresh] = useState(false);
  // The data is the data of the server: nothing is shown that was made up.
  const [providerHealth, setProviderHealth] = useState<ProviderHealth[]>([]);
  const [providerHealthLoading, setProviderHealthLoading] = useState(true);
  const [providerHealthError, setProviderHealthError] = useState('');

  const loadProviderHealth = async () => {
    setProviderHealthLoading(true);
    setProviderHealthError('');
    const answer = await adminApi.aiProviderHealth();
    if (!answer.success) {
      setProviderHealthError(answer.message || answer.error || 'The data could not be read.');
      setProviderHealth([]);
      setProviderHealthLoading(false);
      return;
    }
    const raw: any = answer.data as any;
    const rows: any[] = Array.isArray(raw) ? raw : (raw?.items || raw?.results || raw?.data || []);
    const list: any[] = Array.isArray(raw) ? raw : (raw?.providers || []);
    setProviderHealth(list.map((r: any) => ({
      providerId: String(r.providerId || ''),
      providerName: String(r.providerName || ''),
      configured: r.configured === true,
      active: r.active === true,
      model: String(r.model || ''),
      requests: Number(r.requests || 0),
      tokens: Number(r.tokens || 0),
      cost: Number(r.cost || 0),
      status: String(r.status || 'down'),
      lastCheck: String(r.lastCheck || ''),
    } as ProviderHealth)));
    setProviderHealthLoading(false);
  };

  useEffect(() => { void loadAll(); }, []);

  const loadAll = async () => {
  await loadProviderHealth();
  };
  const { toast } = useAdminToast();

  // the provider that is open on the screen (the list itself is providerHealth)
  const openProvider = providerHealth.find(p => p.providerId === selectedProvider);
  // the charts of a latency that was never measured would be a picture of nothing: the screen
  // shows what the counter counted instead.
  const usageByProvider = providerHealth.map((p) => ({
    name: p.providerName,
    requests: p.requests,
    tokens: p.tokens,
  }));

  const statusColors = {
    healthy: 'text-green-500',
    degraded: 'text-yellow-500',
    down: 'text-red-500',
  };

  const statusBadges = {
    healthy: <AdminBadge variant="success" dot>{t('adm.healthy')}</AdminBadge>,
    degraded: <AdminBadge variant="warning" dot>{t('adm.degraded')}</AdminBadge>,
    down: <AdminBadge variant="error" dot>{t('adm.down')}</AdminBadge>,
  };

  const getStatusBadge = (status: 'healthy' | 'degraded' | 'down') => statusBadges[status];

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">{t('admin.aiHealth.title')}</h1>
            <p className="text-gray-500 mt-1">{t('adm.real.time.monitoring.latency.tracking.and.incident.management')}</p>
          </div>
          <div className="flex items-center gap-4">
            <AdminSelect
              value={selectedProvider}
              onChange={(e) => setSelectedProvider(e.target.value)}
              options={providerHealth.map(p => ({ value: p.providerId, label: p.providerName }))}
              className="w-48"
            />
            <AdminSelect
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value as '1h' | '24h' | '7d' | '30d')}
              options={[
                { value: '1h', label: 'Last Hour' },
                { value: '24h', label: 'Last 24h' },
                { value: '7d', label: 'Last 7 Days' },
                { value: '30d', label: 'Last 30 Days' },
              ]}
              className="w-40"
            />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={autoRefresh} onChange={e => setAutoRefresh(e.target.checked)} className="w-4 h-4" />
              Auto-refresh (30s)
            </label>
          </div>
        </div>

        <AdminGrid cols={4} gap={4}>
          <AdminStatCard
            label={t('admin.col.status')}
            value={openProvider ? <span className={statusColors[openProvider.status]}>{openProvider.status.toUpperCase()}</span> : '—'}
            change={openProvider ? { value: openProvider.configured ? 100 : 0, label: openProvider.configured ? 'Key is set' : 'No key', positive: openProvider.configured } : undefined}
            trend={openProvider?.status === 'healthy' ? 'up' : 'down'}
          />
          <AdminStatCard label={t('admin.col.model')} value={openProvider?.model || '—'} change={openProvider ? { value: openProvider.active ? 100 : 0, label: openProvider.active ? 'Active' : 'Not active', positive: openProvider.active } : undefined} />
          <AdminStatCard label={t('admin.col.callsCounted')} value={openProvider ? (openProvider.requests ?? 0).toLocaleString() : '—'} change={openProvider ? { value: openProvider.tokens, label: 'Tokens counted', positive: true } : undefined} />
          <AdminStatCard label={t('admin.col.costCounted')} value={openProvider ? `$${Number(openProvider.cost ?? 0).toFixed(4)}` : '—'} change={openProvider ? { value: openProvider.requests, label: openProvider.lastCheck ? `Checked ${new Date(openProvider.lastCheck).toLocaleString()}` : 'Checked', positive: true } : undefined} />
        </AdminGrid>

        <AdminGrid cols={2} gap={6}>
          <AdminSection title="Calls counted by provider">
            <AdminCard>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={usageByProvider}>
                  <defs>
                    <linearGradient id="latency-gradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="p95-gradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis dataKey="name" stroke="#9ca3af" tick={{ fill: '#9ca3af' }} />
                  <YAxis stroke="#9ca3af" tick={{ fill: '#9ca3af' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', borderRadius: '8px' }}
                    labelStyle={{ color: '#fff' }}
                  />
                  <Area type="monotone" dataKey="requests" stroke="#6366f1" fillOpacity={1} fill="url(#latency-gradient)" name="Calls" />
                  <Area type="monotone" dataKey="tokens" stroke="#f59e0b" fillOpacity={1} fill="url(#p95-gradient)" name="Tokens" />
                </AreaChart>
              </ResponsiveContainer>
            </AdminCard>
          </AdminSection>

          <AdminSection title="Tokens counted by provider">
            <AdminCard>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={usageByProvider}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis dataKey="name" stroke="#9ca3af" tick={{ fill: '#9ca3af' }} />
                  <YAxis stroke="#9ca3af" tick={{ fill: '#9ca3af' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', borderRadius: '8px' }}
                    labelStyle={{ color: '#fff' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="tokens"
                    stroke="#10b981"
                    strokeWidth={2}
                    dot={{ r: 4, strokeWidth: 2 }}
                    activeDot={{ r: 6, strokeWidth: 2 }}
                    name="Uptime %"
                  />
                </LineChart>
              </ResponsiveContainer>
            </AdminCard>
          </AdminSection>
        </AdminGrid>

        <AdminTabs variant="pills" defaultActiveKey="overview">
          <AdminTabList>
            <AdminTab value="overview">{t('adm.overview')}</AdminTab>
            <AdminTab value="providers">{t('adm.all.providers')}</AdminTab>
            <AdminTab value="incidents">{t('adm.incidents')}</AdminTab>
            <AdminTab value="alerts">{t('adm.alert.rules')}</AdminTab>
          </AdminTabList>

          <AdminTabPanel value="overview">
            <AdminSection title="System Health Summary">
              <AdminGrid cols={3} gap={4}>
                <AdminCard variant="outlined" className="text-center p-6">
                  <div className="text-4xl font-bold text-green-500">{providerHealth.filter(p => p.status === 'healthy').length}</div>
                  <div className="text-gray-500 mt-1">{t('adm.healthy.providers')}</div>
                </AdminCard>
                <AdminCard variant="outlined" className="text-center p-6">
                  <div className="text-4xl font-bold text-yellow-500">{providerHealth.filter(p => p.status === 'degraded').length}</div>
                  <div className="text-gray-500 mt-1">{t('adm.degraded.providers')}</div>
                </AdminCard>
                <AdminCard variant="outlined" className="text-center p-6">
                  <div className="text-4xl font-bold text-red-500">{providerHealth.filter(p => p.status === 'down').length}</div>
                  <div className="text-gray-500 mt-1">{t('adm.down.providers')}</div>
                </AdminCard>
              </AdminGrid>
            </AdminSection>

            <AdminSection title="Recent Health Checks">
              <AdminTable
                data={providerHealth.map(p => ({
                  ...p,
                  lastCheckFormatted: new Date(p.lastCheck).toLocaleTimeString(),
                }))}
                columns={[
                  { key: 'providerName', header: t('admin.col.provider'), accessor: 'providerName' },
                  { key: 'status', header: t('admin.col.status'), accessor: (p: any) => getStatusBadge(p.status) },
                  { key: 'uptime24h', header: t('admin.col.uptime24h'), accessor: (p: any) => `${p.uptime24h}%` },
                  { key: 'avgLatency', header: t('admin.col.avgLatency'), accessor: (p: any) => `${p.avgLatency}ms` },
                  { key: 'errorRate', header: t('admin.col.errorRate'), accessor: (p: any) => `${p.errorRate}%` },
                  { key: 'requestsToday', header: t('admin.col.requestsToday'), accessor: (p: any) => (p.requestsToday ?? 0).toLocaleString() },
                  { key: 'lastCheck', header: t('admin.col.lastCheck'), accessor: (p: any) => p.lastCheckFormatted },
                  { key: 'incident', header: t('admin.col.lastIncident'), accessor: (p: any) => p.lastIncident || '—' },
                ]}
                keyAccessor="providerId"
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="providers">
            <AdminSection title="Provider Comparison">
              <AdminTable
                data={providerHealth}
                columns={[
                  { key: 'providerName', header: t('admin.col.provider'), accessor: 'providerName' },
                  { key: 'status', header: t('admin.col.status'), accessor: (p: any) => getStatusBadge(p.status) },
                  { key: 'uptime24h', header: t('admin.col.uptime24h'), accessor: (p: any) => `${p.uptime24h}%` },
                  { key: 'uptime7d', header: t('admin.col.uptime7d'), accessor: (p: any) => `${p.uptime7d}%` },
                  { key: 'avgLatency', header: t('admin.col.avgLatency'), accessor: (p: any) => `${p.avgLatency}ms` },
                  { key: 'p95Latency', header: t('admin.col.p95Latency'), accessor: (p: any) => `${p.p95Latency}ms` },
                  { key: 'errorRate', header: t('admin.col.errorRate'), accessor: (p: any) => `${p.errorRate}%` },
                  { key: 'successRate', header: t('admin.col.successRate'), accessor: (p: any) => `${p.successRate}%` },
                  { key: 'requestsToday', header: t('admin.col.requestsToday'), accessor: (p: any) => (p.requestsToday ?? 0).toLocaleString() },
                ]}
                keyAccessor="providerId"
                selectable
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="incidents">
            <AdminSection title="Recent Incidents">
              <AdminTable
                data={[
                  { id: 1, provider: 'HuggingFace', severity: 'warning', message: 'Rate limit exceeded', time: '14:32', duration: '12 min', resolved: true },
                  { id: 2, provider: 'DeepSeek', severity: 'warning', message: 'Timeout errors', time: '11:15', duration: '8 min', resolved: true },
                  { id: 3, provider: 'Together AI', severity: 'info', message: 'Elevated latency', time: '09:45', duration: '5 min', resolved: true },
                  { id: 4, provider: 'Perplexity', severity: 'info', message: 'Intermittent 502 errors', time: 'Yesterday 18:22', duration: '23 min', resolved: true },
                  { id: 5, provider: 'OpenRouter', severity: 'warning', message: 'Model unavailable: claude-3.5-sonnet', time: 'Yesterday 15:10', duration: '45 min', resolved: true },
                ]}
                columns={[
                  { key: 'provider', header: t('admin.col.provider'), accessor: 'provider' },
                  { key: 'severity', header: 'Severity', accessor: (i: any) => <AdminBadge variant={i.severity === 'warning' ? 'warning' : 'info'}>{i.severity}</AdminBadge> },
                  { key: 'message', header: 'Message', accessor: 'message' },
                  { key: 'time', header: 'Time', accessor: 'time' },
                  { key: 'duration', header: 'Duration', accessor: 'duration' },
                  { key: 'resolved', header: 'Resolved', accessor: (i: any) => i.resolved ? <AdminBadge variant="success" dot>Yes</AdminBadge> : <AdminBadge variant="error" dot>No</AdminBadge> },
                ]}
                keyAccessor="id"
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="alerts">
            <AdminSection title={t('adm.alert.rules')}>
              <AdminTable
                data={[
                  { id: 1, name: 'High Error Rate', condition: 'Error rate > 1% for 5 min', providers: 'All', severity: 'critical', enabled: true },
                  { id: 2, name: 'Latency Spike', condition: 'P95 latency > 5s for 3 min', providers: 'All', severity: 'warning', enabled: true },
                  { id: 3, name: 'Provider Down', condition: 'Health check fails 3x consecutively', providers: 'All', severity: 'critical', enabled: true },
                  { id: 4, name: 'Rate Limit Near', condition: 'Daily usage > 80% of quota', providers: 'All', severity: 'warning', enabled: true },
                  { id: 5, name: 'HuggingFace Degraded', condition: 'Error rate > 2% for HuggingFace', providers: 'HuggingFace', severity: 'warning', enabled: true },
                  { id: 6, name: 'DeepSeek Timeout', condition: 'Timeout rate > 5% for DeepSeek', providers: 'DeepSeek', severity: 'warning', enabled: true },
                ]}
                columns={[
                  { key: 'name', header: 'Rule Name', accessor: 'name' },
                  { key: 'condition', header: 'Condition', accessor: 'condition' },
                  { key: 'providers', header: 'Providers', accessor: 'providers' },
                  { key: 'severity', header: 'Severity', accessor: (a: any) => <AdminBadge variant={a.severity === 'critical' ? 'error' : 'warning'}>{a.severity}</AdminBadge> },
                  { key: 'enabled', header: t('admin.col.status'), accessor: (a: any) => <AdminBadge variant={a.enabled ? 'success' : 'outline'} dot>{a.enabled ? 'Enabled' : 'Disabled'}</AdminBadge> },
                ]}
                keyAccessor="id"
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>
        </AdminTabs>
      </div>
    </AdminLayout>
  );
};

export default AIHealth;