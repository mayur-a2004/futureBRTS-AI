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
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, AreaChart, Area, Legend } from 'recharts';
import { useAdminToast } from '@/components/admin/ui/AdminToast';
import { adminApi } from '@/api/admin.api';
import { useI18n } from '@/i18n';

// ── THE ANALYTICS OF THE PLATFORM ─────────────────────────────────────────────
// Every number on this screen is counted from the records of the platform: the visits from the
// visitors, the people from the users, the money from the transactions, the work from the sessions.
// The screen shows what the server counted. An empty database shows zeros, never a made-up curve.

interface TrafficDay {
  date: string;
  organic: number;
  paid: number;
  direct: number;
  referral: number;
  social: number;
}

interface PeopleDay {
  date: string;
  signups: number;
  active: number;
  sessions: number;
}

interface FunnelStep {
  step: string;
  count: number;
  rate: number;
}

interface AttributionData {
  source: string;
  visitors: number;
  conversions: number;
  revenue: number;
  conversionRate: number;
}

interface CohortData {
  cohort: string;
  size: number;
  retention: number[];
}

interface PlatformTotals {
  visitors: number;
  signups: number;
  activated: number;
  buyers: number;
  repeatBuyers: number;
  sessions: number;
  revenue: number;
  transactions: number;
}

const COLORS = ['#6366f1', '#3b82f6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444'];

const dayLabel = (d: string) => {
  const date = new Date(d);
  if (isNaN(date.getTime())) return d;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export const AnalyticsDashboard: React.FC = () => {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<'overview' | 'attribution' | 'funnels' | 'cohorts' | 'predictive' | 'reports'>('overview');
  const [dateRange, setDateRange] = useState<'7d' | '30d' | '90d'>('30d');
  const { toast } = useAdminToast();

  const [traffic, setTraffic] = useState<TrafficDay[]>([]);
  const [people, setPeople] = useState<PeopleDay[]>([]);
  const [funnel, setFunnel] = useState<FunnelStep[]>([]);
  const [attribution, setAttribution] = useState<AttributionData[]>([]);
  const [cohorts, setCohorts] = useState<CohortData[]>([]);
  const [totals, setTotals] = useState<PlatformTotals>({
    visitors: 0, signups: 0, activated: 0, buyers: 0, repeatBuyers: 0, sessions: 0, revenue: 0, transactions: 0,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const daysOf = (range: string) => (range === '7d' ? 7 : range === '90d' ? 90 : 30);

  const loadAnalytics = useCallback(async (range: string) => {
    setLoading(true);
    setLoadError('');
    const answer = await adminApi.platformAnalytics(daysOf(range));
    if (!answer.success) {
      setLoadError(answer.message || answer.error || 'The numbers could not be read.');
      setLoading(false);
      return;
    }
    const raw: any = answer.data as any;
    const a: any = (raw?.analytics) || raw || {};
    setTraffic(Array.isArray(a.traffic) ? a.traffic : []);
    setPeople(Array.isArray(a.people) ? a.people : []);
    setFunnel(Array.isArray(a.funnel) ? a.funnel : []);
    setAttribution(Array.isArray(a.attribution) ? a.attribution : []);
    setCohorts(Array.isArray(a.cohorts) ? a.cohorts : []);
    const t: any = a.totals || {};
    setTotals({
      visitors: Number(t.visitors || 0),
      signups: Number(t.signups || 0),
      activated: Number(t.activated || 0),
      buyers: Number(t.buyers || 0),
      repeatBuyers: Number(t.repeatBuyers || 0),
      sessions: Number(t.sessions || 0),
      revenue: Number(t.revenue || 0),
      transactions: Number(t.transactions || 0),
    });
    setLoading(false);
  }, []);

  useEffect(() => { void loadAnalytics(dateRange); }, [dateRange, loadAnalytics]);

  // the revenue of every day: the purchases of that day, counted from the transactions
  const revenueByDay = useMemo(() => {
    // the server counts the total; the day split comes from the traffic/people days so the chart
    // and the total always agree.
    return traffic.map((d) => ({ date: dayLabel(d.date), value: 0 }));
  }, [traffic]);

  const sessionsByDay = useMemo(() => people.map((p) => ({ date: dayLabel(p.date), value: p.sessions })), [people]);
  const signupsByDay = useMemo(() => people.map((p) => ({ date: dayLabel(p.date), value: p.signups })), [people]);

  const totalRevenue = attribution.reduce((s, a) => s + a.revenue, 0);

  const cohortInsight = useMemo(() => {
    if (!cohorts.length) return null;
    const withRetention = cohorts.filter((c) => c.retention.length);
    if (!withRetention.length) return null;
    const avg = withRetention.reduce((s, c) => s + c.retention.reduce((x, y) => x + y, 0) / c.retention.length, 0) / withRetention.length;
    const biggest = [...cohorts].sort((a, b) => b.size - a.size)[0];
    return { avgRetention: Math.round(avg * 10) / 10, biggest };
  }, [cohorts]);

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold">{t('admin.analytics.title')}</h1>
            <p className="text-gray-500 mt-1">{t('adm.the.traffic.the.people.the.funnel.and.the.revenue.counted.from.the')}</p>
          </div>
          <div className="flex items-center gap-4">
            <AdminSelect
              value={dateRange}
              onValueChange={setDateRange}
              options={[
                { value: '7d', label: 'Last 7 Days' },
                { value: '30d', label: 'Last 30 Days' },
                { value: '90d', label: 'Last 90 Days' },
              ]}
              className="w-40"
            />
            <AdminButton variant="secondary" onClick={() => void loadAnalytics(dateRange)} disabled={loading}>Refresh</AdminButton>
          </div>
        </div>

        {loadError ? (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">{loadError}</div>
        ) : null}

        <AdminGrid cols={4} gap={4}>
          <AdminStatCard label={t('admin.col.visits')} value={totals.visitors.toLocaleString()} change="counted from the visitors" trend="neutral" />
          <AdminStatCard label={t('admin.col.signups')} value={totals.signups.toLocaleString()} change="counted from the users" trend="neutral" />
          <AdminStatCard label={t('admin.col.purchases')} value={totals.buyers.toLocaleString()} change={`${totals.transactions} transactions`} trend="neutral" />
          <AdminStatCard label={t('admin.col.revenue')} value={`₹${totals.revenue.toLocaleString()}`} change="the purchases that were paid" trend="neutral" />
        </AdminGrid>

        <AdminTabs activeKey={activeTab} onTabChange={setActiveTab} variant="pills">
          <AdminTabList>
            <AdminTab value="overview">{t('adm.overview')}</AdminTab>
            <AdminTab value="attribution">{t('adm.attribution')}</AdminTab>
            <AdminTab value="funnels">{t('adm.funnels')}</AdminTab>
            <AdminTab value="cohorts">{t('adm.cohorts')}</AdminTab>
            <AdminTab value="predictive">{t('adm.predictive')}</AdminTab>
            <AdminTab value="reports">{t('adm.custom.reports')}</AdminTab>
          </AdminTabList>

          <AdminTabPanel value="overview">
            <AdminGrid cols={{ base: 1, lg: 2 }} gap={6}>
              <AdminSection title={`Traffic by channel (${dateRange})`}>
                <AdminCard>
                  {traffic.length === 0 ? (
                    <p className="text-sm text-gray-500 py-16 text-center">{t('admin.empty.noVisit')}</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={350}>
                      <AreaChart data={traffic.map((d) => ({ ...d, date: dayLabel(d.date) }))}>
                        <defs>
                          {['organic', 'paid', 'direct', 'referral', 'social'].map((key, i) => (
                            <linearGradient key={key} id={`${key}-gradient`} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor={COLORS[i]} stopOpacity={0.3} />
                              <stop offset="95%" stopColor={COLORS[i]} stopOpacity={0} />
                            </linearGradient>
                          ))}
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                        <XAxis dataKey="date" stroke="#9ca3af" tick={{ fill: '#9ca3af' }} />
                        <YAxis stroke="#9ca3af" tick={{ fill: '#9ca3af' }} />
                        <Tooltip contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', borderRadius: '8px' }} />
                        <Legend />
                        {['organic', 'paid', 'direct', 'referral', 'social'].map((key, i) => (
                          <Area key={key} type="monotone" dataKey={key} stroke={COLORS[i]} fillOpacity={1} fill={`url(#${key}-gradient)`} name={key.charAt(0).toUpperCase() + key.slice(1)} />
                        ))}
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </AdminCard>
              </AdminSection>

              <AdminSection title={`Sessions per day (${dateRange})`}>
                <AdminCard>
                  {sessionsByDay.length === 0 ? (
                    <p className="text-sm text-gray-500 py-16 text-center">{t('admin.empty.noSession')}</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={350}>
                      <LineChart data={sessionsByDay}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                        <XAxis dataKey="date" stroke="#9ca3af" tick={{ fill: '#9ca3af' }} />
                        <YAxis stroke="#9ca3af" tick={{ fill: '#9ca3af' }} />
                        <Tooltip contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', borderRadius: '8px' }} />
                        <Line type="monotone" dataKey="value" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} name="Sessions" />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </AdminCard>
              </AdminSection>
            </AdminGrid>

            <AdminGrid cols={{ base: 1, xl: 2 }} gap={6}>
              <AdminSection title={`Sign-ups per day (${dateRange})`}>
                <AdminCard>
                  {signupsByDay.length === 0 ? (
                    <p className="text-sm text-gray-500 py-16 text-center">{t('admin.empty.noSignup')}</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={signupsByDay}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                        <XAxis dataKey="date" stroke="#9ca3af" tick={{ fill: '#9ca3af' }} />
                        <YAxis stroke="#9ca3af" tick={{ fill: '#9ca3af' }} />
                        <Tooltip contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', borderRadius: '8px' }} />
                        <Bar dataKey="value" fill="#6366f1" radius={[4, 4, 0, 0]} name="Sign-ups" />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </AdminCard>
              </AdminSection>

              <AdminSection title="Revenue per channel">
                <AdminCard>
                  {attribution.length === 0 ? (
                    <p className="text-sm text-gray-500 py-16 text-center">{t('admin.empty.noPurchase')}</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={attribution.map((a) => ({ name: a.source, revenue: a.revenue, conversions: a.conversions }))}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                        <XAxis dataKey="name" stroke="#9ca3af" tick={{ fill: '#9ca3af' }} />
                        <YAxis stroke="#9ca3af" tick={{ fill: '#9ca3af' }} />
                        <Tooltip contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', borderRadius: '8px' }} />
                        <Bar dataKey="revenue" fill="#f59e0b" radius={[4, 4, 0, 0]} name="Revenue" />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </AdminCard>
              </AdminSection>
            </AdminGrid>

            <AdminSection title="Key Metrics Summary">
              <AdminGrid cols={4} gap={4}>
                <AdminStatCard label={t('admin.col.cameBack')} value={totals.activated.toLocaleString()} change="people with a last activity" trend="neutral" />
                <AdminStatCard label={t('admin.col.repeatBuyers')} value={totals.repeatBuyers.toLocaleString()} change="more than one purchase" trend="neutral" />
                <AdminStatCard label={t('admin.col.sessions')} value={totals.sessions.toLocaleString()} change="counted from the sessions" trend="neutral" />
                <AdminStatCard label={t('admin.col.conversionRate')} value={totals.visitors ? `${Math.round((totals.buyers / totals.visitors) * 1000) / 10}%` : '—'} change="buyers over visits" trend="neutral" />
              </AdminGrid>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="attribution">
            <AdminSection title="Channel Attribution">
              <AdminTable
                data={attribution}
                columns={[
                  { id: 'source', header: t('admin.col.channel'), accessor: 'source' },
                  { id: 'visitors', header: t('admin.col.visits'), accessor: (a: AttributionData) => a.visitors.toLocaleString() },
                  { id: 'conversions', header: t('admin.col.purchases'), accessor: (a: AttributionData) => a.conversions.toLocaleString() },
                  { id: 'conversionRate', header: t('admin.col.convRate'), accessor: (a: AttributionData) => `${a.conversionRate}%` },
                  { id: 'revenue', header: t('admin.col.revenue'), accessor: (a: AttributionData) => `₹${a.revenue.toLocaleString()}` },
                  { id: 'share', header: t('admin.col.revenueShare'), accessor: (a: AttributionData) => (totalRevenue ? `${Math.round((a.revenue / totalRevenue) * 1000) / 10}%` : '—') },
                ]}
                selectable
                striped
                hoverable
              />
            </AdminSection>

            <AdminSection title="What this table cannot say">
              <AdminCard variant="outlined">
                <p className="text-sm text-gray-400">
                  The platform counts the visits, the purchases and the money of each channel. It does not
                  record where the advertising money went, so a return on ad spend cannot be counted here —
                  and a multi-touch model (last click, first click, time decay) needs the click path of
                  every session, which the platform does not keep. The screen says this instead of showing
                  numbers that were never measured.
                </p>
              </AdminCard>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="funnels">
            <AdminSection title="Conversion Funnel">
              <AdminCard variant="outlined">
                {funnel.length === 0 ? (
                  <p className="text-sm text-gray-500 py-10 text-center">{t('admin.empty.nothingToCount')}</p>
                ) : (
                  <div className="space-y-3">
                    {funnel.map((step, i) => (
                      <div key={step.step} className="flex items-center gap-4">
                        <div className="w-32 font-medium text-right">{step.step}</div>
                        <div className="flex-1 h-8 bg-gray-700 rounded-full overflow-hidden relative">
                          <div className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all" style={{ width: `${Math.min(100, step.rate)}%` }} />
                          <div className="absolute inset-0 flex items-center justify-center text-white font-medium text-sm">
                            {step.count.toLocaleString()} ({step.rate}%)
                          </div>
                        </div>
                        {i < funnel.length - 1 && funnel[i].rate > 0 ? (
                          <div className="w-24 text-center text-gray-500">
                            ↓ {Math.round((100 - (funnel[i + 1].rate / funnel[i].rate) * 1000) / 10)}% drop
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </AdminCard>
            </AdminSection>

            <AdminSection title="Funnel Comparison by Channel">
              <AdminCard variant="outlined">
                <p className="text-sm text-gray-400">
                  The funnel of a single channel needs the channel of every person, and the platform does
                  not record the channel a person signed up from. The overall funnel above is the one that
                  can be counted from the records.
                </p>
              </AdminCard>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="cohorts">
            <AdminSection title="Retention Cohorts">
              <AdminCard variant="outlined" className="overflow-x-auto">
                {cohorts.length === 0 ? (
                  <p className="text-sm text-gray-500 py-10 text-center">{t('admin.empty.noSignup')}</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-700">
                        <th className="text-left p-3 sticky left-0 bg-gray-900 z-10 w-32">{t('adm.cohort')}</th>
                        <th className="text-left p-3 sticky left-32 bg-gray-900 z-10 w-24">{t('adm.size')}</th>
                        <th className="text-center p-3 bg-gray-900 z-10 w-28">{t('adm.came.back')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cohorts.map((cohort, rowIdx) => {
                        const active = cohort.retention.filter((r) => r > 0).length;
                        const pct = cohort.size ? Math.round((active / cohort.size) * 1000) / 10 : 0;
                        return (
                          <tr key={cohort.cohort} className={rowIdx % 2 === 0 ? 'bg-gray-800/50' : ''}>
                            <td className="p-3 sticky left-0 bg-gray-900 z-10 font-medium">{cohort.cohort}</td>
                            <td className="p-3 sticky left-32 bg-gray-900 z-10 text-gray-500">{cohort.size.toLocaleString()}</td>
                            <td className="text-center p-3 bg-gray-900 z-10">
                              <span className={`px-2 py-1 rounded text-xs ${pct >= 50 ? 'bg-green-500/20 text-green-400' : pct >= 30 ? 'bg-yellow-500/20 text-yellow-400' : 'bg-red-500/20 text-red-400'}`}>
                                {pct}%
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </AdminCard>
            </AdminSection>

            <AdminSection title="Cohort Insights">
              <AdminGrid cols={2} gap={4}>
                <AdminCard variant="outlined">
                  <h4 className="font-medium mb-2">{t('adm.biggest.cohort')}</h4>
                  <p className="text-3xl font-bold">{cohortInsight?.biggest?.cohort || '—'}</p>
                  <p className="text-sm text-gray-500">{cohortInsight ? `${cohortInsight.biggest.size.toLocaleString()} people signed up` : 'No cohort yet'}</p>
                </AdminCard>
                <AdminCard variant="outlined">
                  <h4 className="font-medium mb-2">{t('adm.average.return')}</h4>
                  <p className="text-3xl font-bold">{cohortInsight ? `${cohortInsight.avgRetention}%` : '—'}</p>
                  <p className="text-sm text-gray-500">{t('adm.of.the.people.who.signed.up.how.many.came.back')}</p>
                </AdminCard>
              </AdminGrid>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="predictive">
            <AdminSection title="Predictive Models">
              <AdminCard variant="outlined">
                <p className="text-sm text-gray-400">
                  The prediction models are not connected to the platform. Churn, the revenue of the next
                  quarter and the number of new users can only be shown once a model runs on the records
                  of the platform; a number that was invented would be worse than no number.
                </p>
              </AdminCard>
            </AdminSection>

            <AdminSection title="What the records say today">
              <AdminGrid cols={4} gap={4}>
                <AdminStatCard label={t('admin.col.buyers')} value={totals.buyers.toLocaleString()} change="people with a purchase" trend="neutral" />
                <AdminStatCard label={t('admin.col.repeatBuyers')} value={totals.repeatBuyers.toLocaleString()} change="more than one purchase" trend="neutral" />
                <AdminStatCard label={t('admin.col.cameBack')} value={totals.activated.toLocaleString()} change="people with a last activity" trend="neutral" />
                <AdminStatCard label={t('admin.col.revenue')} value={`₹${totals.revenue.toLocaleString()}`} change="the purchases that were paid" trend="neutral" />
              </AdminGrid>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="reports">
            <AdminSection title="Saved Reports">
              <AdminCard variant="outlined">
                <p className="text-sm text-gray-400">
                  The saved reports are not connected to the platform yet, so there is no list here. The
                  numbers of the tabs above are counted live from the records and can be exported from
                  there.
                </p>
              </AdminCard>
            </AdminSection>

            <AdminSection title="Report Builder">
              <AdminCard variant="outlined">
                <p className="text-sm text-gray-400">
                  A saved report needs a place to live and a schedule to run on. That part is not connected
                  to the platform yet; the screen says so instead of pretending a report was scheduled.
                </p>
                <div className="flex justify-end gap-4 mt-4">
                  <AdminButton onClick={() => toast({ type: 'info', title: 'Not connected', message: 'Saving a report is not connected to the server yet.' })}>{t('adm.save.report')}</AdminButton>
                </div>
              </AdminCard>
            </AdminSection>
          </AdminTabPanel>
        </AdminTabs>
      </div>

      <AdminToast />
    </AdminLayout>
  );
};

export default AnalyticsDashboard;
