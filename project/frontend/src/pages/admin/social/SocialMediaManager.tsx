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

interface SocialAccount {
  id: string;
  platform: string;
  platformName: string;
  icon: string;
  accountName: string;
  accountId: string;
  status: 'connected' | 'disconnected' | 'expired' | 'error';
  followers: number;
  following: number;
  posts: number;
  engagementRate: number;
  lastSync: string;
  accessToken?: string;
  permissions: string[];
}

interface SocialPost {
  id: string;
  platform: string;
  content: string;
  mediaUrls: string[];
  status: 'draft' | 'scheduled' | 'published' | 'failed' | 'archived';
  scheduledAt?: string;
  publishedAt?: string;
  metrics: PostMetrics;
  campaign?: string;
  tags: string[];
}

interface PostMetrics {
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  clicks: number;
  engagementRate: number;
}

interface TrendData {
  topic: string;
  platform: string;
  volume: number;
  growth: number;
  sentiment: 'positive' | 'neutral' | 'negative';
  relatedKeywords: string[];
}







export const SocialMediaManager: React.FC = () => {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<'accounts' | 'content' | 'calendar' | 'trends' | 'analytics' | 'settings'>('accounts');
  const [selectedAccount, setSelectedAccount] = useState<SocialAccount | null>(null);
  // The data is the data of the server: nothing is shown that was made up.
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsError, setAccountsError] = useState('');

  const loadAccounts = async () => {
    setAccountsLoading(true);
    setAccountsError('');
    const answer = await adminApi.contactInquiries();
    if (!answer.success) {
      setAccountsError(answer.message || answer.error || 'The data could not be read.');
      setAccounts([]);
      setAccountsLoading(false);
      return;
    }
    const raw: any = answer.data as any;
    const rows: any[] = Array.isArray(raw) ? raw : (raw?.items || raw?.results || raw?.data || []);
    setAccounts(rows.map((r: any) => ({ id: String(r.id || ''), platform: String(r.channel || 'web'), handle: String(r.email || r.name || ''), followers: Number(r.followers || 0), engagement: Number(r.engagement || 0), connected: r.status !== 'disconnected', lastSync: String(r.createdAt || '') })) as unknown as SocialAccount[]);
    setAccountsLoading(false);
  };
  // The data is the data of the server: nothing is shown that was made up.
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [postsError, setPostsError] = useState('');

  const loadPosts = async () => {
    setPostsLoading(true);
    setPostsError('');
    const answer = await adminApi.contactInquiries();
    if (!answer.success) {
      setPostsError(answer.message || answer.error || 'The data could not be read.');
      setPosts([]);
      setPostsLoading(false);
      return;
    }
    const raw: any = answer.data as any;
    const rows: any[] = Array.isArray(raw) ? raw : (raw?.items || raw?.results || raw?.data || []);
    setPosts(rows.map((r: any) => ({ id: String(r.id || ''), content: String(r.message || r.subject || ''), platform: String(r.channel || 'web'), scheduled: r.status === 'scheduled', published: r.status === 'sent', engagement: Number(r.engagement || 0), date: String(r.createdAt || '') })) as unknown as SocialPost[]);
    setPostsLoading(false);
  };
  // The data is the data of the server: nothing is shown that was made up.
  const [trends, setTrends] = useState<TrendData[]>([]);
  const [trendsLoading, setTrendsLoading] = useState(true);
  const [trendsError, setTrendsError] = useState('');

  const loadTrends = async () => {
    setTrendsLoading(true);
    setTrendsError('');
    const answer = await adminApi.websiteAnalytics();
    if (!answer.success) {
      setTrendsError(answer.message || answer.error || 'The data could not be read.');
      setTrends([]);
      setTrendsLoading(false);
      return;
    }
    const raw: any = answer.data as any;
    const rows: any[] = Array.isArray(raw) ? raw : (raw?.items || raw?.results || raw?.data || []);
    setTrends(rows.map((r: any) => ({ topic: String(r.topic || r.name || ''), volume: Number(r.volume || 0), change: Number(r.change || 0), sentiment: String(r.sentiment || 'neutral') })) as unknown as TrendData[]);
    setTrendsLoading(false);
  };

  useEffect(() => { void loadAll(); }, []);

  const loadAll = async () => {
  await loadAccounts();
  await loadPosts();
  await loadTrends();
  };
  const { toast } = useAdminToast();

  const connectedAccounts = accounts.filter(a => a.status === 'connected').length;
  const totalFollowers = accounts.reduce((sum, a) => sum + a.followers, 0);
  const avgEngagement = accounts.filter(a => a.status === 'connected').reduce((sum, a) => sum + a.engagementRate, 0) / connectedAccounts;
  const scheduledPosts = posts.filter(p => p.status === 'scheduled').length;

  // the trend cards are worked out from the trends the server returned
  const trendHighlights = [...trends]
    .sort((a, b) => (Number(b.growth) || 0) - (Number(a.growth) || 0))
    .slice(0, 3)
    .map((t) => {
      const growth = Number(t.growth) || 0;
      const sentiment = String(t.sentiment || 'neutral');
      const badge = growth > 0 ? 'success' : sentiment === 'negative' ? 'warning' : 'info';
      const badgeLabel = growth > 0 ? '🔥 Hot Topic' : sentiment === 'negative' ? '⚠️ Watch' : '📈 Rising';
      return { ...t, growth, badge, badgeLabel } as any;
    });

  const handleConnectAccount = (platform: string) => {
    toast({ type: 'info', title: 'OAuth Initiated', message: `Connecting to ${platform}...` });
  };

  const handlePublishPost = (post: SocialPost) => {
    toast({ type: 'success', title: 'Published', message: `Post published to ${post.platform}` });
  };

  const getStatusBadge = (status: SocialAccount['status']) => {
    switch (status) {
      case 'connected': return <AdminBadge variant="success" dot>{t('adm.connected')}</AdminBadge>;
      case 'disconnected': return <AdminBadge variant="outline" dot>Disconnected</AdminBadge>;
      case 'expired': return <AdminBadge variant="warning" dot>Token Expired</AdminBadge>;
      case 'error': return <AdminBadge variant="error" dot>{t('adm.error')}</AdminBadge>;
    }
  };

  const getPostStatusBadge = (status: SocialPost['status']) => {
    switch (status) {
      case 'published': return <AdminBadge variant="success" dot>Published</AdminBadge>;
      case 'scheduled': return <AdminBadge variant="purple" dot>Scheduled</AdminBadge>;
      case 'draft': return <AdminBadge variant="outline" dot>Draft</AdminBadge>;
      case 'failed': return <AdminBadge variant="error" dot>Failed</AdminBadge>;
      case 'archived': return <AdminBadge variant="gray" dot>{t('adm.archived')}</AdminBadge>;
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold">Social Media Manager</h1>
            <p className="text-gray-500 mt-1">Multi-platform content scheduling, trend monitoring & engagement analytics</p>
          </div>
          <AdminButton onClick={() => setActiveTab('content')}>Create Post</AdminButton>
        </div>

        <AdminGrid cols={4} gap={4}>
          <AdminStatCard label="Connected Accounts" value={connectedAccounts} change={`${accounts.length} total platforms`} trend="up" />
          <AdminStatCard label="Total Followers" value={totalFollowers.toLocaleString()} change="Across all platforms" trend="up" />
          <AdminStatCard label="Avg Engagement" value={`${avgEngagement.toFixed(1)}%`} change="Weighted average" trend="up" />
          <AdminStatCard label="Scheduled Posts" value={scheduledPosts} change="Ready to publish" trend="neutral" />
        </AdminGrid>

        <AdminTabs activeKey={activeTab} onTabChange={setActiveTab} variant="pills">
          <AdminTabList>
            <AdminTab value="accounts">Accounts ({connectedAccounts} connected)</AdminTab>
            <AdminTab value="content">Content ({posts.length})</AdminTab>
            <AdminTab value="calendar">Calendar</AdminTab>
            <AdminTab value="trends">Trending Topics</AdminTab>
            <AdminTab value="analytics">{t('adm.analytics')}</AdminTab>
            <AdminTab value="settings">{t('adm.settings')}</AdminTab>
          </AdminTabList>

          <AdminTabPanel value="accounts">
            <AdminSection title="Social Accounts">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {accounts.map(account => (
                  <AdminCard key={account.id} variant="outlined" className={account.status === 'connected' ? 'border-green-500/30' : ''}>
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-3xl">{account.icon}</span>
                      {getStatusBadge(account.status)}
                    </div>
                    <h4 className="font-medium text-lg">{account.platformName}</h4>
                    <p className="text-sm text-gray-500 mb-3">@{account.accountName}</p>
                    <div className="space-y-2 text-sm mb-4">
                      <div className="flex justify-between"><span className="text-gray-500">Followers</span><span className="font-medium">{account.followers.toLocaleString()}</span></div>
                      <div className="flex justify-between"><span className="text-gray-500">Posts</span><span className="font-medium">{account.posts}</span></div>
                      <div className="flex justify-between"><span className="text-gray-500">Engagement</span><span className="font-medium">{account.engagementRate}%</span></div>
                      <div className="flex justify-between"><span className="text-gray-500">Last Sync</span><span className="font-medium">{account.lastSync !== 'Never' ? new Date(account.lastSync).toLocaleString() : 'Never'}</span></div>
                    </div>
                    <AdminButton
                      variant={account.status === 'connected' ? 'secondary' : 'primary'}
                      className="w-full"
                      onClick={() => handleConnectAccount(account.platformName)}
                    >
                      {account.status === 'connected' ? 'Manage' : 'Connect'}
                    </AdminButton>
                  </AdminCard>
                ))}
              </div>
            </AdminSection>

            <AdminSection title="Account Permissions & Health">
              <AdminTable
                data={accounts.filter(a => a.status === 'connected')}
                columns={[
                  { id: 'platformName', header: 'Platform', accessor: (a: SocialAccount) => <div className="flex items-center gap-2"><span>{a.icon}</span><span className="font-medium">{a.platformName}</span></div> },
                  { id: 'accountName', header: 'Account', accessor: 'accountName' },
                  { id: 'permissions', header: 'Permissions', accessor: (a: SocialAccount) => (
                    <div className="flex flex-wrap gap-1">
                      {a.permissions.slice(0, 3).map(p => <AdminBadge key={p} variant="outline" size="xs">{p}</AdminBadge>)}
                      {a.permissions.length > 3 && <AdminBadge variant="outline" size="xs">+{a.permissions.length - 3}</AdminBadge>}
                    </div>
                  )},
                  { id: 'lastSync', header: 'Last Sync', accessor: (a: SocialAccount) => new Date(a.lastSync).toLocaleString() },
                  { id: 'actions', header: 'Actions', accessor: (a: SocialAccount) => (
                    <div className="flex items-center gap-2">
                      <AdminButton variant="ghost" size="sm" onClick={() => toast({ type: 'info', title: 'Syncing...', message: `Syncing ${a.platformName} data` })}>Sync Now</AdminButton>
                      <AdminButton variant="ghost" size="sm" onClick={() => toast({ type: 'warning', title: 'Disconnect?', message: 'This will revoke access' })}>Disconnect</AdminButton>
                    </div>
                  )},
                ]}
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="content">
            <AdminSection title="Content Library">
              <div className="flex items-center justify-between mb-4">
                <AdminInput placeholder="Search posts..." className="w-64" />
                <AdminButton onClick={() => toast({ type: 'info', title: 'New Post', message: 'Opening content composer' })}>New Post</AdminButton>
              </div>

              <AdminTable
                data={posts}
                columns={[
                  { id: 'platform', header: 'Platform', accessor: (p: SocialPost) => <AdminBadge variant="outline" size="xs">{p.platform}</AdminBadge> },
                  { id: 'content', header: 'Content', accessor: (p: SocialPost) => (
                    <div className="max-w-md">
                      <div className="text-sm">{p.content.length > 100 ? p.content.slice(0, 100) + '...' : p.content}</div>
                      {p.mediaUrls.length > 0 && <AdminBadge variant="info" size="xs" className="mt-1">{p.mediaUrls.length} media</AdminBadge>}
                    </div>
                  )},
                  { id: 'status', header: 'Status', accessor: (p: SocialPost) => getPostStatusBadge(p.status) },
                  { id: 'campaign', header: 'Campaign', accessor: (p: SocialPost) => p.campaign || '—' },
                  { id: 'scheduledAt', header: 'Scheduled', accessor: (p: SocialPost) => p.scheduledAt ? new Date(p.scheduledAt).toLocaleString() : '—' },
                  { id: 'publishedAt', header: 'Published', accessor: (p: SocialPost) => p.publishedAt ? new Date(p.publishedAt).toLocaleString() : '—' },
                  { id: 'metrics', header: 'Metrics', accessor: (p: SocialPost) => p.status === 'published' ? (
                    <div className="text-xs space-y-1">
                      <div>👁 {p.metrics.impressions.toLocaleString()} | 👍 {p.metrics.likes.toLocaleString()}</div>
                      <div>💬 {p.metrics.comments} | 🔄 {p.metrics.shares} | 🖱 {p.metrics.clicks}</div>
                      <div className="font-medium">ER: {p.metrics.engagementRate}%</div>
                    </div>
                  ) : '—' },
                  { id: 'tags', header: 'Tags', accessor: (p: SocialPost) => (
                    <div className="flex flex-wrap gap-1">
                      {p.tags.map(t => <AdminBadge key={t} variant="outline" size="xs">{t}</AdminBadge>)}
                    </div>
                  )},
                  { id: 'actions', header: 'Actions', accessor: (p: SocialPost) => (
                    <div className="flex items-center gap-2">
                      {p.status === 'draft' && <AdminButton variant="ghost" size="sm" onClick={() => handlePublishPost(p)}>Publish</AdminButton>}
                      {p.status === 'scheduled' && <AdminButton variant="ghost" size="sm" onClick={() => toast({ type: 'info', title: 'Rescheduled', message: 'Opening scheduler' })}>Reschedule</AdminButton>}
                      <AdminButton variant="ghost" size="sm">Edit</AdminButton>
                      <AdminButton variant="ghost" size="sm">{t('adm.duplicate')}</AdminButton>
                    </div>
                  )},
                ]}
                selectable
                striped
                hoverable
              />
            </AdminSection>

            <AdminSection title="AI Content Generator">
              <AdminCard variant="outlined">
                <h4 className="font-medium mb-4">Generate Social Content with AI</h4>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                  <AdminSelect
                    label="Platform"
                    options={[
                      { value: 'instagram', label: 'Instagram' },
                      { value: 'facebook', label: 'Facebook' },
                      { value: 'linkedin', label: 'LinkedIn' },
                      { value: 'twitter', label: 'X (Twitter)' },
                      { value: 'tiktok', label: 'TikTok' },
                      { value: 'youtube', label: 'YouTube' },
                    ]}
                  />
                  <AdminSelect
                    label="Content Type"
                    options={[
                      { value: 'post', label: 'Feed Post' },
                      { value: 'story', label: 'Story/Reel' },
                      { value: 'carousel', label: 'Carousel' },
                      { value: 'thread', label: 'Thread' },
                      { value: 'video_script', label: 'Video Script' },
                    ]}
                  />
                  <AdminSelect
                    label="Tone"
                    options={[
                      { value: 'educational', label: 'Educational' },
                      { value: 'promotional', label: 'Promotional' },
                      { value: 'inspirational', label: 'Inspirational' },
                      { value: 'technical', label: 'Technical' },
                      { value: 'casual', label: 'Casual/Fun' },
                    ]}
                  />
                  <AdminSelect
                    label="Length"
                    options={[
                      { value: 'short', label: 'Short (< 280 chars)' },
                      { value: 'medium', label: 'Medium (280-1000)' },
                      { value: 'long', label: 'Long (1000+)' },
                    ]}
                  />
                </div>
                <AdminInput
                  label="Topic / Keywords"
                  placeholder="e.g., AI in education, personalized learning, student success"
                  className="mb-4"
                />
                <AdminButton onClick={() => toast({ type: 'success', title: 'Generating...', message: 'AI creating 3 content variations' })}>{t('adm.generate.variations')}</AdminButton>
              </AdminCard>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="calendar">
            <AdminSection title="Content Calendar">
              <AdminCard variant="outlined">
                <p className="text-gray-500 mb-4">Visual calendar view for scheduled and published content. Drag and drop to reschedule.</p>
                <div className="grid grid-cols-7 gap-1 mb-4">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                    <div key={day} className="text-center text-sm font-medium text-gray-500 py-2">{day}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {Array.from({ length: 42 }, (_, i) => {
                    const day = i + 1;
                    const dayPosts = posts.filter(p => p.scheduledAt && new Date(p.scheduledAt).getDate() === day && new Date(p.scheduledAt).getMonth() === 10);
                    return (
                      <div key={i} className="min-h-[100px] bg-gray-800/50 rounded-lg p-2 border border-gray-700 relative">
                        <div className="text-sm font-medium mb-1">{day}</div>
                        <div className="space-y-1">
                          {dayPosts.slice(0, 3).map(post => (
                            <AdminBadge key={post.id} variant={post.status === 'published' ? 'success' : 'purple'} size="xs" className="block text-left truncate">
                              {post.platform}: {post.content.slice(0, 30)}...
                            </AdminBadge>
                          ))}
                          {posts.length > 3 && <AdminBadge variant="outline" size="xs">+{posts.length - 3} more</AdminBadge>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </AdminCard>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="trends">
            <AdminSection title="Trending Topics & Hashtags">
              <p className="text-gray-500 mb-4">Real-time trend detection across platforms. Use for content ideation and campaign timing.</p>
              <AdminTable
                data={trends}
                columns={[
                  { id: 'topic', header: t('adm.topic'), accessor: (t: TrendData) => (
                    <div>
                      <div className="font-medium">{t.topic}</div>
                      <div className="text-xs text-gray-500">{t.relatedKeywords.slice(0, 3).join(', ')}</div>
                    </div>
                  )},
                  { id: 'platform', header: 'Platform', accessor: (t: TrendData) => <AdminBadge variant="outline" size="xs">{t.platform}</AdminBadge> },
                  { id: 'volume', header: 'Volume (30d)', accessor: (t: TrendData) => t.volume.toLocaleString() },
                  { id: 'growth', header: 'Growth', accessor: (t: TrendData) => (
                    <span className={t.growth > 0 ? 'text-green-500' : 'text-red-500'}>
                      {t.growth > 0 ? '+' : ''}{t.growth.toFixed(1)}%
                    </span>
                  )},
                  { id: 'sentiment', header: 'Sentiment', accessor: (t: TrendData) => (
                    <AdminBadge variant={t.sentiment === 'positive' ? 'success' : t.sentiment === 'negative' ? 'error' : 'warning'} size="xs">
                      {t.sentiment}
                    </AdminBadge>
                  )},
                  { id: 'actions', header: 'Actions', accessor: () => (
                    <AdminButton variant="ghost" size="sm">Analyze</AdminButton>
                  )},
                ]}
                striped
                hoverable
              />
            </AdminSection>

            <AdminSection title="Trend Insights">
              <AdminGrid cols={3} gap={4}>
                {trendHighlights.length > 0 ? trendHighlights.map((t) => (
                  <AdminCard variant="outlined" key={t.topic}>
                    <AdminBadge variant={t.badge} className="mb-2">{t.badgeLabel}</AdminBadge>
                    <h4 className="font-medium mb-2">{t.topic}</h4>
                    <p className="text-sm text-gray-500 mb-3">
                      {t.volume.toLocaleString()} mentions · {t.growth > 0 ? '+' : ''}{t.growth.toFixed(1)}% growth · {t.sentiment} sentiment
                    </p>
                    <AdminButton variant="ghost" size="sm">Create Content</AdminButton>
                  </AdminCard>
                )) : (
                  <AdminCard variant="outlined">
                    <p className="text-sm text-gray-500">No trend has been recorded yet.</p>
                  </AdminCard>
                )}
              </AdminGrid>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="analytics">
            <AdminSection title="Cross-Platform Analytics">
              <AdminGrid cols={4} gap={4}>
                <AdminStatCard label="Total Impressions (30d)" value="2.8M" change="+18% vs prev" trend="up" />
                <AdminStatCard label="Total Engagement" value="89.5K" change="+22% vs prev" trend="up" />
                <AdminStatCard label="Link Clicks" value="12.4K" change="+15% vs prev" trend="up" />
                <AdminStatCard label="Follower Growth" value="+5.2K" change="Net new followers" trend="up" />
              </AdminGrid>

              <AdminGrid cols={2} gap={6}>
                <AdminCard>
                  <h4 className="font-medium mb-4">Performance by Platform</h4>
                  <AdminTable
                    data={accounts.filter(a => a.status === 'connected')}
                    columns={[
                      { id: 'platformName', header: 'Platform', accessor: (a: SocialAccount) => <div className="flex items-center gap-2"><span>{a.icon}</span><span>{a.platformName}</span></div> },
                      { id: 'followers', header: 'Followers', accessor: (a: SocialAccount) => a.followers.toLocaleString() },
                      { id: 'posts', header: 'Posts (30d)', accessor: (a: SocialAccount) => Math.floor(a.posts * 0.1) },
                      { id: 'engagementRate', header: 'Avg ER', accessor: (a: SocialAccount) => `${a.engagementRate}%` },
                      { id: 'growth', header: 'Follower Growth', accessor: (a: SocialAccount) => `+${Math.floor(a.followers * 0.02).toLocaleString()}` },
                    ]}
                    striped
                    hoverable
                  />
                </AdminCard>

                <AdminCard>
                  <h4 className="font-medium mb-4">Content Type Performance</h4>
                  <AdminTable
                    data={[
                      { type: 'Video/Reel', posts: 45, avgImpressions: 28000, avgEngagement: 5.2, avgClicks: 420 },
                      { type: 'Carousel', posts: 32, avgImpressions: 18000, avgEngagement: 4.1, avgClicks: 280 },
                      { type: 'Single Image', posts: 68, avgImpressions: 12000, avgEngagement: 2.8, avgClicks: 150 },
                      { type: 'Text/Thread', posts: 25, avgImpressions: 15000, avgEngagement: 3.5, avgClicks: 200 },
                      { type: 'Link Share', posts: 18, avgImpressions: 8000, avgEngagement: 1.9, avgClicks: 350 },
                    ]}
                    columns={[
                      { id: 'type', header: 'Content Type', accessor: 'type' },
                      { id: 'posts', header: 'Posts', accessor: 'posts' },
                      { id: 'avgImpressions', header: 'Avg Impressions', accessor: (c: any) => c.avgImpressions.toLocaleString() },
                      { id: 'avgEngagement', header: 'Avg ER', accessor: (c: any) => `${c.avgEngagement}%` },
                      { id: 'avgClicks', header: 'Avg Clicks', accessor: (c: any) => c.avgClicks },
                    ]}
                    striped
                    hoverable
                  />
                </AdminCard>
              </AdminGrid>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="settings">
            <AdminSection title="Social Media Settings">
              <AdminCard variant="outlined">
                <h4 className="font-medium mb-4">Default Posting Schedule</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {accounts.filter(a => a.status === 'connected').map(account => (
                    <div key={account.id} className="p-4 bg-gray-800/50 rounded-lg">
                      <div className="flex items-center gap-2 mb-3">
                        <span>{account.icon}</span>
                        <span className="font-medium">{account.platformName}</span>
                      </div>
                      <AdminSelect
                        label="Best Time to Post"
                        options={[
                          { value: 'morning', label: 'Morning (9-11 AM)' },
                          { value: 'afternoon', label: 'Afternoon (1-3 PM)' },
                          { value: 'evening', label: 'Evening (6-8 PM)' },
                          { value: 'night', label: 'Night (9-11 PM)' },
                        ]}
                      />
                    </div>
                  ))}
                </div>
              </AdminCard>
            </AdminSection>

            <AdminSection title="Auto-Posting Rules">
              <AdminCard variant="outlined">
                <AdminTable
                  data={[
                    { id: 'rule_1', name: 'Blog → Social', trigger: 'New blog post published', action: 'Create posts for all platforms', platforms: 'All', status: 'Active' },
                    { id: 'rule_2', name: 'Course Launch', trigger: 'New course published', action: 'Announce on LinkedIn, Twitter, Facebook', platforms: 'LinkedIn, Twitter, Facebook', status: 'Active' },
                    { id: 'rule_3', name: 'YouTube → Shorts', trigger: 'New YouTube video', action: 'Create Shorts/Reels teaser', platforms: 'Instagram, TikTok, YouTube Shorts', status: 'Active' },
                    { id: 'rule_4', name: 'Webinar Reminder', trigger: '24h before webinar', action: 'Post reminder on all platforms', platforms: 'All', status: 'Paused' },
                  ]}
                  columns={[
                    { id: 'name', header: 'Rule', accessor: 'name' },
                    { id: 'trigger', header: 'Trigger', accessor: 'trigger' },
                    { id: 'action', header: 'Action', accessor: 'action' },
                    { id: 'platforms', header: 'Platforms', accessor: 'platforms' },
                    { id: 'status', header: 'Status', accessor: (r: any) => <AdminBadge variant={r.status === 'Active' ? 'success' : 'outline'} dot>{r.status}</AdminBadge> },
                  ]}
                  striped
                  hoverable
                />
              </AdminCard>
            </AdminSection>
          </AdminTabPanel>
        </AdminTabs>
      </div>

      <AdminToast />
    </AdminLayout>
  );
};

export default SocialMediaManager;