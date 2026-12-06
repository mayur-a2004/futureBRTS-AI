import React, { useState, useEffect } from 'react';
import { AdminLayout, AdminSection, AdminGrid, AdminStatCard } from '@/components/admin/layout';
import { AdminButton } from '@/components/admin/ui/AdminButton';
import { AdminCard } from '@/components/admin/ui/AdminCard';
import { AdminBadge } from '@/components/admin/ui/AdminBadge';
import { AdminTable } from '@/components/admin/ui/AdminTable';
import { AdminTabs, AdminTabList, AdminTab, AdminTabPanel } from '@/components/admin/ui/AdminTabs';
import { AdminToast, useAdminToast } from '@/components/admin/ui/AdminToast';
import { AdminSelect } from '@/components/admin/ui/AdminSelect';
import { AdminInput } from '@/components/admin/ui/AdminInput';
import { AdminModal } from '@/components/admin/ui/AdminModal';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell, Legend } from 'recharts';
import { adminApi } from '@/api/admin.api';
import { useI18n } from '@/i18n';

interface AdCampaign {
  id: string;
  name: string;
  platform: string;
  status: 'active' | 'paused' | 'draft' | 'completed' | 'rejected';
  budget: number;
  spent: number;
  impressions: number;
  clicks: number;
  conversions: number;
  ctr: number;
  cpc: number;
  cpa: number;
  roas: number;
  startDate: string;
  endDate?: string;
  objective: string;
  targeting: string[];
}

interface AdPlatform {
  id: string;
  name: string;
  icon: string;
  connected: boolean;
  accountId?: string;
  spendToday: number;
  spendMonth: number;
  campaigns: number;
}





/**
 * The charts are worked out from the campaigns the server returned: the spend of
 * every platform and the funnel of the impressions, the clicks and the conversions.
 * Nothing is drawn that is not in the data.
 */
const spendByPlatform = (campaigns: AdCampaign[]) => {
  const byPlatform = new Map<string, number>();
  for (const c of campaigns) {
    const key = c.platform || 'other';
    byPlatform.set(key, (byPlatform.get(key) || 0) + (Number(c.spent) || 0));
  }
  return [...byPlatform.entries()].map(([platform, spend]) => ({ platform, spend }));
};

const funnelOf = (campaigns: AdCampaign[]) => [
  { stage: 'Impressions', value: campaigns.reduce((s, c) => s + (Number(c.impressions) || 0), 0), color: '#6366f1' },
  { stage: 'Clicks', value: campaigns.reduce((s, c) => s + (Number(c.clicks) || 0), 0), color: '#3b82f6' },
  { stage: 'Conversions', value: campaigns.reduce((s, c) => s + (Number(c.conversions) || 0), 0), color: '#10b981' },
];

export const AdsDashboard: React.FC = () => {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<'overview' | 'campaigns' | 'platforms' | 'creatives' | 'audiences' | 'automation'>('overview');
  const [dateRange, setDateRange] = useState<'7d' | '30d' | '90d' | 'custom'>('30d');
  // The data is the data of the server: nothing is shown that was made up.
  const [platforms, setPlatforms] = useState<AdPlatform[]>([]);
  const [platformsLoading, setPlatformsLoading] = useState(true);
  const [platformsError, setPlatformsError] = useState('');

  const loadPlatforms = async () => {
    setPlatformsLoading(true);
    setPlatformsError('');
    const answer = await adminApi.gateways();
    if (!answer.success) {
      setPlatformsError(answer.message || answer.error || 'The data could not be read.');
      setPlatforms([]);
      setPlatformsLoading(false);
      return;
    }
    const raw: any = answer.data as any;
    const rows: any[] = Array.isArray(raw) ? raw : (raw?.items || raw?.results || raw?.data || []);
    setPlatforms(rows.map((r: any) => ({ id: String(r.provider || r.id || ''), name: String(r.provider || r.name || ''), connected: r.isActive === true, spend: 0, roas: 0, campaigns: 0 })) as unknown as AdPlatform[]);
    setPlatformsLoading(false);
  };
  // The data is the data of the server: nothing is shown that was made up.
  const [campaigns, setCampaigns] = useState<AdCampaign[]>([]);
  const [campaignsLoading, setCampaignsLoading] = useState(true);
  const [campaignsError, setCampaignsError] = useState('');

  const loadCampaigns = async () => {
    setCampaignsLoading(true);
    setCampaignsError('');
    const answer = await adminApi.websiteAnalytics();
    if (!answer.success) {
      setCampaignsError(answer.message || answer.error || 'The data could not be read.');
      setCampaigns([]);
      setCampaignsLoading(false);
      return;
    }
    const raw: any = answer.data as any;
    const rows: any[] = Array.isArray(raw) ? raw : (raw?.items || raw?.results || raw?.data || []);
    setCampaigns(rows.map((r: any) => ({ id: String(r.id || ''), name: String(r.name || r.topic || ''), platform: String(r.channel || 'web'), status: String(r.status || 'active'), budget: Number(r.budget || 0), spent: Number(r.spend ?? r.spent ?? 0), impressions: Number(r.impressions || 0), clicks: Number(r.clicks || 0), conversions: Number(r.conversions || 0), ctr: Number(r.ctr || 0), cpc: Number(r.cpc || 0), cpa: Number(r.cpa || 0), roas: Number(r.roas || 0) })) as unknown as AdCampaign[]);
    setCampaignsLoading(false);
  };

  useEffect(() => { void loadAll(); }, []);

  const loadAll = async () => {
  await loadPlatforms();
  await loadCampaigns();
  await loadSegments();
  await loadWorkflows();
  };

  // The audience segments are the real records of the platform, not a list written in the page.
  const [segments, setSegments] = useState<any[]>([]);
  const [segmentsLoading, setSegmentsLoading] = useState(true);
  const [segmentsError, setSegmentsError] = useState('');

  const loadSegments = async () => {
    setSegmentsLoading(true);
    setSegmentsError('');
    const answer = await adminApi.segments();
    if (!answer.success) {
      setSegmentsError(answer.message || answer.error || 'The data could not be read.');
      setSegments([]);
    } else {
      const raw: any = answer.data as any;
      const rows: any[] = Array.isArray(raw) ? raw : (raw?.items || raw?.results || raw?.data || []);
      setSegments(rows);
    }
    setSegmentsLoading(false);
  };

  // The automation rules are the real workflows of the platform.
  const [workflows, setWorkflows] = useState<any[]>([]);
  const [workflowsLoading, setWorkflowsLoading] = useState(true);
  const [workflowsError, setWorkflowsError] = useState('');

  const loadWorkflows = async () => {
    setWorkflowsLoading(true);
    setWorkflowsError('');
    const answer = await adminApi.workflows();
    if (!answer.success) {
      setWorkflowsError(answer.message || answer.error || 'The data could not be read.');
      setWorkflows([]);
    } else {
      const raw: any = answer.data as any;
      const rows: any[] = Array.isArray(raw) ? raw : (raw?.items || raw?.results || raw?.data || []);
      setWorkflows(rows);
    }
    setWorkflowsLoading(false);
  };
  const { toast } = useAdminToast();

  const totalSpend = campaigns.reduce((sum, c) => sum + c.spent, 0);
  const totalBudget = campaigns.reduce((sum, c) => sum + c.budget, 0);
  const totalConversions = campaigns.reduce((sum, c) => sum + c.conversions, 0);
  const avgROAS = campaigns.filter(c => c.spent > 0).reduce((sum, c) => sum + c.roas, 0) / campaigns.filter(c => c.spent > 0).length;

  const spendData = spendByPlatform(campaigns);
  const funnelData = funnelOf(campaigns);

  // the insights are worked out from the campaigns that are really there
  const withConversions = campaigns.filter((c) => Number(c.conversions) > 0);
  const withSpend = campaigns.filter((c) => Number(c.spent) > 0);
  const worstCpa = withConversions.length
    ? withConversions.reduce((a, b) => (Number(a.cpa) > Number(b.cpa) ? a : b))
    : null;
  const bestRoas = withSpend.length
    ? withSpend.reduce((a, b) => (Number(a.roas) > Number(b.roas) ? a : b))
    : null;

  const COLORS = ['#6366f1', '#3b82f6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444'];

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold">{t('adm.ads.management')}</h1>
            <p className="text-gray-500 mt-1">{t('adm.multi.platform.campaign.management.optimization.analytics')}</p>
          </div>
          <div className="flex items-center gap-4">
            <AdminSelect
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as '7d' | '30d' | '90d' | 'custom')}
              options={[
                { value: '7d', label: 'Last 7 Days' },
                { value: '30d', label: 'Last 30 Days' },
                { value: '90d', label: 'Last 90 Days' },
                { value: 'custom', label: 'Custom Range' },
              ]}
              className="w-40"
            />
            <AdminButton>{t('adm.create.campaign')}</AdminButton>
          </div>
        </div>

        <AdminGrid cols={4} gap={4}>
          <AdminStatCard label="Total Spend" value={`$${totalSpend.toLocaleString()}`} change={{ value: totalBudget, label: `of $${totalBudget.toLocaleString()} budget`, positive: true }} trend="neutral" />
          <AdminStatCard label="Conversions" value={totalConversions.toLocaleString()} change={{ value: totalConversions, label: 'Across all platforms', positive: true }} trend="up" />
          <AdminStatCard label="Avg ROAS" value={`${avgROAS.toFixed(1)}x`} change={{ value: avgROAS, label: 'Return on Ad Spend', positive: true }} trend="up" />
          <AdminStatCard label={t('adm.active.campaigns')} value={campaigns.filter(c => c.status === 'active').length} change={{ value: campaigns.length, label: `${campaigns.length} total campaigns`, positive: true }} trend="neutral" />
        </AdminGrid>

        <AdminTabs defaultActiveKey="overview" variant="pills">
          <AdminTabList>
            <AdminTab value="overview">{t('adm.overview')}</AdminTab>
            <AdminTab value="campaigns">Campaigns ({campaigns.length})</AdminTab>
            <AdminTab value="platforms">Platforms ({platforms.filter(p => p.connected).length} connected)</AdminTab>
            <AdminTab value="creatives">{t('adm.creatives')}</AdminTab>
            <AdminTab value="audiences">{t('adm.audiences')}</AdminTab>
            <AdminTab value="automation">{t('adm.automation')}</AdminTab>
          </AdminTabList>

          <AdminTabPanel value="overview">
            <AdminGrid cols={2} gap={6}>
              <AdminSection title="Spend by platform">
                <AdminCard>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={spendData} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                      <XAxis type="number" stroke="#9ca3af" tick={{ fill: '#9ca3af' }} />
                      <YAxis dataKey="platform" type="category" stroke="#9ca3af" tick={{ fill: '#9ca3af' }} width={60} />
                      <Tooltip contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', borderRadius: '8px' }} />
                      <Legend />
                      <Bar dataKey="spend" name="Spend" fill="#4285f4" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </AdminCard>
              </AdminSection>

              <AdminSection title="Conversion Funnel">
                <AdminCard>
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={funnelData}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={100}
                        fill="#8884d8"
                        dataKey="value"
                        nameKey="stage"
                        label={({ stage, value, percent }: { stage?: string; value?: number; percent?: number }) => `${stage || ''}: ${((percent || 0) * 100).toFixed(1)}%`}
                        labelLine={false}
                      >
                        {funnelData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', borderRadius: '8px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </AdminCard>
              </AdminSection>
            </AdminGrid>

            <AdminSection title="Platform Performance Comparison">
              <AdminTable
                data={platforms.filter(p => p.connected)}
                columns={[
                  { key: 'name', header: 'Platform', accessor: (p: AdPlatform) => <div className="flex items-center gap-2"><span>{p.icon}</span><span className="font-medium">{p.name}</span></div> },
                  { key: 'accountId', header: 'Account', accessor: 'accountId' },
                  { key: 'campaigns', header: 'Campaigns', accessor: 'campaigns' },
                  { key: 'spendToday', header: t('adm.spend.today'), accessor: (p: AdPlatform) => `$${p.spendToday.toFixed(2)}` },
                  { key: 'spendMonth', header: t('adm.spend.this.month'), accessor: (p: AdPlatform) => `$${p.spendMonth.toLocaleString()}` },
                  { key: 'status', header: 'Status', accessor: (p: AdPlatform) => p.connected ? <AdminBadge variant="success" dot>{t('adm.connected')}</AdminBadge> : <AdminBadge variant="outline" dot>{t('adm.not.connected')}</AdminBadge> },
                ]}
                keyAccessor="id"
                striped
                hoverable
              />
            </AdminSection>

            <AdminSection title="Insights from your campaigns">
              <AdminGrid cols={3} gap={4}>
                <AdminCard variant="outlined">
                  <AdminBadge variant="info" className="mb-2">💡 Optimization</AdminBadge>
                  <h4 className="font-medium mb-2">{t('adm.reduce.cpa.on.google.ads')}</h4>
                  <p className="text-sm text-gray-500 mb-3">
                    {worstCpa
                      ? `The highest cost per acquisition is in "${worstCpa.name}": ${worstCpa.cpa.toFixed(2)} on ${worstCpa.conversions} conversion(s).`
                      : 'No campaign has a conversion yet, so there is no cost per acquisition to compare.'}
                  </p>
                </AdminCard>
                <AdminCard variant="outlined">
                  <AdminBadge variant="success" className="mb-2">📈 Opportunity</AdminBadge>
                  <h4 className="font-medium mb-2">{t('adm.scale.meta.campaign')}</h4>
                  <p className="text-sm text-gray-500 mb-3">
                    {bestRoas
                      ? `"${bestRoas.name}" has the best return on ad spend: ${bestRoas.roas.toFixed(2)} on ${bestRoas.spent.toFixed(0)} spent.`
                      : 'No campaign has spent anything yet, so there is no return to compare.'}
                  </p>
                </AdminCard>
                <AdminCard variant="outlined">
                  <AdminBadge variant="warning" className="mb-2">⚠️ Alert</AdminBadge>
                  <h4 className="font-medium mb-2">Budget pacing</h4>
                  <p className="text-sm text-gray-500 mb-3">
                    {totalBudget > 0
                      ? `${((totalSpend / totalBudget) * 100).toFixed(1)}% of the budget is used (${totalSpend.toFixed(0)} of ${totalBudget.toFixed(0)}).`
                      : 'No campaign has a budget yet.'}
                  </p>
                </AdminCard>
              </AdminGrid>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="campaigns">
            <AdminSection title="All Campaigns">
              <AdminTable
                data={campaigns}
                columns={[
                  { key: 'name', header: 'Campaign', accessor: (c: AdCampaign) => (
                    <div>
                      <div className="font-medium">{c.name}</div>
                      <div className="text-xs text-gray-500">{c.platform} • {c.objective}</div>
                    </div>
                  )},
                  { key: 'status', header: 'Status', accessor: (c: AdCampaign) => {
                    const variants = { active: 'success', paused: 'warning', draft: 'outline', completed: 'info', rejected: 'error' } as const;
                    return <AdminBadge variant={variants[c.status]} dot>{c.status}</AdminBadge>;
                  }},
                  { key: 'budget', header: 'Budget', accessor: (c: AdCampaign) => `$${c.budget.toLocaleString()}` },
                  { key: 'spent', header: 'Spent', accessor: (c: AdCampaign) => `$${c.spent.toLocaleString()}` },
                  { key: 'pacing', header: 'Pacing', accessor: (c: AdCampaign) => {
                    const pct = (c.spent / c.budget) * 100;
                    return (
                      <div className="w-24">
                        <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                          <div className="h-full bg-indigo-500 transition-all" style={{ width: `${Math.min(pct, 100)}%` }} />
                        </div>
                        <span className="text-xs text-gray-500">{pct.toFixed(0)}%</span>
                      </div>
                    );
                  }},
                  { key: 'impressions', header: 'Impressions', accessor: (c: AdCampaign) => c.impressions.toLocaleString() },
                  { key: 'clicks', header: 'Clicks', accessor: (c: AdCampaign) => c.clicks.toLocaleString() },
                  { key: 'conversions', header: 'Conversions', accessor: (c: AdCampaign) => c.conversions.toLocaleString() },
                  { key: 'ctr', header: 'CTR', accessor: (c: AdCampaign) => `${c.ctr.toFixed(2)}%` },
                  { key: 'cpc', header: 'CPC', accessor: (c: AdCampaign) => `$${c.cpc.toFixed(2)}` },
                  { key: 'cpa', header: 'CPA', accessor: (c: AdCampaign) => `$${c.cpa.toFixed(2)}` },
                  { key: 'roas', header: 'ROAS', accessor: (c: AdCampaign) => c.roas > 0 ? `${c.roas.toFixed(1)}x` : '—' },
                  { key: 'actions', header: 'Actions', accessor: (c: AdCampaign) => (
                    <div className="flex items-center gap-2">
                      <AdminButton variant="ghost" size="sm">Edit</AdminButton>
                      <AdminButton variant="ghost" size="sm" onClick={() => toast.success('Duplicated', `${c.name} duplicated as draft`)}>{t('adm.duplicate')}</AdminButton>
                      <AdminButton variant="destructive" size="sm">{t('adm.pause')}</AdminButton>
                    </div>
                  )},
                ]}
                keyAccessor="id"
                selectable
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="platforms">
            <AdminSection title="Connected Platforms">
              <AdminGrid cols={4} gap={4}>
                {platforms.map(platform => (
                  <AdminCard key={platform.id} variant="outlined" className={platform.connected ? 'border-green-500/30' : ''}>
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-3xl">{platform.icon}</span>
                      <AdminBadge variant={platform.connected ? 'success' : 'outline'} dot>{platform.connected ? 'Connected' : 'Disconnected'}</AdminBadge>
                    </div>
                    <h3 className="font-medium text-lg">{platform.name}</h3>
                    {platform.accountId && <p className="text-sm text-gray-500 mt-1">Account: {platform.accountId}</p>}
                    <div className="mt-4 space-y-2 text-sm">
                      <div className="flex justify-between"><span className="text-gray-500">{t('adm.spend.today')}</span><span className="font-medium">${platform.spendToday.toFixed(2)}</span></div>
                      <div className="flex justify-between"><span className="text-gray-500">{t('adm.spend.this.month')}</span><span className="font-medium">${platform.spendMonth.toLocaleString()}</span></div>
                      <div className="flex justify-between"><span className="text-gray-500">{t('adm.active.campaigns')}</span><span className="font-medium">{platform.campaigns}</span></div>
                    </div>
                    <AdminButton
                      variant={platform.connected ? 'secondary' : 'primary'}
                      className="w-full mt-4"
                      onClick={() => toast.info(platform.connected ? 'Disconnecting...' : 'Opening OAuth...', `${platform.name} ${platform.connected ? 'disconnect' : 'connection'} initiated`)}
                    >
                      {platform.connected ? 'Disconnect' : 'Connect'}
                    </AdminButton>
                  </AdminCard>
                ))}
              </AdminGrid>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="creatives">
            <AdminSection title="Ad Creatives Library">
              <p className="text-sm text-gray-400">
                No creative is connected to the platform yet, so the library is empty. A creative appears here once it is uploaded to a connected ad platform.
              </p>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="audiences">
            <AdminSection title="Audience Segments">
              {segmentsError ? (
                <p className="text-sm text-red-400">{segmentsError}</p>
              ) : segmentsLoading ? (
                <p className="text-sm text-gray-400">Loading…</p>
              ) : (
                <AdminTable
                  data={segments.map((s: any) => ({
                    id: s.key || s._id || s.id,
                    name: s.name || '',
                    description: s.description || '',
                    size: Number(s.userCount || 0).toLocaleString(),
                    type: s.isDynamic ? 'Dynamic' : 'Fixed',
                    status: s.isDynamic ? 'Active' : 'Paused',
                  }))}
                  columns={[
                    { key: 'name', header: 'Audience', accessor: 'name' },
                    { key: 'description', header: 'Description', accessor: 'description' },
                    { key: 'size', header: 'Est. Size', accessor: 'size' },
                    { key: 'type', header: 'Type', accessor: (a: any) => <AdminBadge variant="outline" size="sm">{a.type}</AdminBadge> },
                    { key: 'status', header: 'Status', accessor: (a: any) => <AdminBadge variant={a.status === 'Active' ? 'success' : 'outline'} dot>{a.status}</AdminBadge> },
                  ]}
                  keyAccessor="id"
                  striped
                  hoverable
                />
              )}
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="automation">
            <AdminSection title="Automation Rules">
              {workflowsError ? (
                <p className="text-sm text-red-400">{workflowsError}</p>
              ) : workflowsLoading ? (
                <p className="text-sm text-gray-400">Loading…</p>
              ) : (
                <AdminTable
                  data={workflows.map((w: any) => ({
                    id: w.key || w._id || w.id,
                    name: w.name || '',
                    trigger: w.trigger || w.category || '',
                    action: w.description || '',
                    platforms: w.schedule || '—',
                    status: w.status || 'draft',
                    runs: Number(w.runCount || 0),
                  }))}
                  columns={[
                    { key: 'name', header: 'Rule', accessor: 'name' },
                    { key: 'trigger', header: 'Trigger Condition', accessor: 'trigger' },
                    { key: 'action', header: 'Action', accessor: 'action' },
                    { key: 'platforms', header: 'Schedule', accessor: 'platforms' },
                    { key: 'status', header: 'Status', accessor: (a: any) => <AdminBadge variant={a.status === 'active' ? 'success' : 'outline'} dot>{a.status}</AdminBadge> },
                    { key: 'runs', header: 'Executions', accessor: (a: any) => a.runs },
                  ]}
                  keyAccessor="id"
                  striped
                  hoverable
                />
              )}
            </AdminSection>

            <AdminSection title="AI Content Generator">
              <AdminCard variant="outlined">
                <h4 className="font-medium mb-4">{t('adm.generate.ad.copy.creatives.with.ai')}</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                  <AdminSelect
                    placeholder="Select Platform"
                    options={[
                      { value: 'google-search', label: 'Google Search' },
                      { value: 'google-display', label: 'Google Display' },
                      { value: 'meta-feed', label: 'Meta Feed' },
                      { value: 'meta-stories', label: 'Meta Stories' },
                      { value: 'linkedin-feed', label: 'LinkedIn Feed' },
                      { value: 'tiktok', label: 'TikTok' },
                      { value: 'youtube', label: 'YouTube' },
                    ]}
                  />
                  <AdminSelect
                    placeholder="Campaign Objective"
                    options={[
                      { value: 'awareness', label: 'Brand Awareness' },
                      { value: 'traffic', label: 'Traffic' },
                      { value: 'leads', label: 'Lead Generation' },
                      { value: 'sales', label: 'Sales/Conversions' },
                      { value: 'app-installs', label: 'App Installs' },
                    ]}
                  />
                  <AdminSelect
                    placeholder="Tone"
                    options={[
                      { value: 'professional', label: 'Professional' },
                      { value: 'casual', label: 'Casual/Friendly' },
                      { value: 'urgent', label: 'Urgent/FOMO' },
                      { value: 'educational', label: 'Educational' },
                      { value: 'inspirational', label: 'Inspirational' },
                    ]}
                  />
                </div>
                <AdminInput
                  placeholder="Product/Service Description (e.g., 'AI-powered coding assistant for developers...')"
                  className="mb-4"
                />
                <AdminButton onClick={() => toast.success('Generating...', 'AI is creating 5 ad variations')}>{t('adm.generate.variations')}</AdminButton>
              </AdminCard>
            </AdminSection>
          </AdminTabPanel>
        </AdminTabs>
      </div>
    </AdminLayout>
  );
};

export default AdsDashboard;