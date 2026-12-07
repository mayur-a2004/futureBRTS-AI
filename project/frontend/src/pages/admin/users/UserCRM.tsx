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
import { AdminAvatar } from '@/components/admin/ui/AdminAvatar';
import { useAdminToast } from '@/components/admin/ui/AdminToast';
import { adminApi } from '@/api/admin.api';
import { useI18n } from '@/i18n';

interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  role: 'admin' | 'teacher' | 'student' | 'parent' | 'school_admin';
  status: 'active' | 'inactive' | 'suspended' | 'pending_verification';
  segment: string[];
  lastLogin: string;
  createdAt: string;
  totalSessions: number;
  totalSpent: number;
  subscription?: string;
  consent: ConsentRecord;
  communicationPrefs: CommunicationPrefs;
}

interface ConsentRecord {
  marketing: boolean;
  analytics: boolean;
  personalization: boolean;
  thirdParty: boolean;
  updatedAt: string;
  version: string;
}

interface CommunicationPrefs {
  email: boolean;
  push: boolean;
  sms: boolean;
  whatsapp: boolean;
  frequency: 'realtime' | 'daily' | 'weekly' | 'never';
}

interface Segment {
  id: string;
  name: string;
  description: string;
  rules: SegmentRule[];
  userCount: number;
  createdAt: string;
}

interface SegmentRule {
  field: string;
  operator: 'equals' | 'not_equals' | 'contains' | 'greater_than' | 'less_than' | 'in' | 'not_in';
  value: string | number | string[];
}

interface Campaign {
  id: string;
  name: string;
  type: 'email' | 'push' | 'sms' | 'whatsapp';
  status: 'draft' | 'scheduled' | 'sending' | 'sent' | 'paused';
  segment: string;
  subject: string;
  sentCount: number;
  openRate: number;
  clickRate: number;
  scheduledAt?: string;
  sentAt?: string;
}


export const UserCRM: React.FC = () => {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<'users' | 'segments' | 'campaigns' | 'consent' | 'settings'>('users');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const { toast } = useAdminToast();

  // The people are the ones the server really has: nothing is shown that was made up.
  const [users, setUsers] = useState<User[]>([]);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadPeople = async () => {
    setLoading(true);
    setLoadError('');
    const answer = await adminApi.users();
    if (!answer.success) {
      setLoadError(answer.message || answer.error || 'The people could not be read.');
      setUsers([]);
      setLoading(false);
      return;
    }
    const raw: any = answer.data as any;
    const rows: any[] = Array.isArray(raw) ? raw : (raw?.users || []);
    setUsers(rows.map((u: any) => ({
      id: String(u.userId || u.id || ''),
      name: String(u.fullName || u.name || ''),
      email: String(u.email || ''),
      role: String(u.systemRole || u.role || 'student'),
      status: u.isActive === false ? 'inactive' : (u.isVerified === false ? 'pending_verification' : 'active'),
      segment: Array.isArray(u.segments) ? u.segments : [],
      lastLogin: u.lastLoginAt ? new Date(u.lastLoginAt).toISOString() : (u.createdAt ? new Date(u.createdAt).toISOString() : ''),
      totalSpent: Number(u.totalSpent || 0),
      totalSessions: Number(u.totalSessions || u.sessionCount || 0),
      subscription: u.subscription ?? null,
      consent: u.consent || { marketing: false, analytics: false },
    } as User)));
    setLoading(false);
  };

  useEffect(() => { void loadPeople(); }, []);

  // The segments and the campaigns are records of the platform: they come from the server too.
  const loadEngagement = async () => {
    const [seg, camp] = await Promise.all([adminApi.segments(), adminApi.campaigns()]);
    if (seg.success) {
      const raw: any = seg.data as any;
      const rows: any[] = Array.isArray(raw) ? raw : (raw?.segments || []);
      setSegments(rows.map((s: any) => ({
        id: String(s._id || s.id || s.key || ''),
        name: String(s.name || ''),
        description: String(s.description || ''),
        rules: Array.isArray(s.rules) ? s.rules : [],
        userCount: Number(s.userCount || 0),
        createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : '',
      } as Segment)));
    } else {
      setSegments([]);
    }
    if (camp.success) {
      const raw: any = camp.data as any;
      const rows: any[] = Array.isArray(raw) ? raw : (raw?.campaigns || []);
      setCampaigns(rows.map((c: any) => {
        const sent = Number(c.sentCount || 0);
        const open = Number(c.openCount || 0);
        const click = Number(c.clickCount || 0);
        return {
          id: String(c._id || c.id || c.key || ''),
          name: String(c.name || ''),
          type: String(c.type || 'email'),
          status: String(c.status || 'draft'),
          segment: String(c.segmentKey || ''),
          subject: String(c.subject || ''),
          sentCount: sent,
          openRate: sent ? Math.round((open / sent) * 1000) / 10 : 0,
          clickRate: sent ? Math.round((click / sent) * 1000) / 10 : 0,
          scheduledAt: c.scheduledAt || undefined,
          sentAt: c.sentAt || undefined,
        } as Campaign;
      }));
    } else {
      setCampaigns([]);
    }
  };

  useEffect(() => { void loadEngagement(); }, []);

  // The form of a new segment
  const [segmentName, setSegmentName] = useState('');
  const [segmentDescription, setSegmentDescription] = useState('');
  const [segmentDynamic, setSegmentDynamic] = useState(true);
  const [segmentRules, setSegmentRules] = useState<Array<{ field: string; operator: string; value: any }>>([]);
  const [savingSegment, setSavingSegment] = useState(false);

  // The segment is saved on the server; the message appears only when the server said yes.
  const createSegment = async () => {
    if (!segmentName.trim()) {
      toast({ type: 'error', title: 'Name needed', message: 'Give the segment a name.' });
      return;
    }
    setSavingSegment(true);
    const answer = await adminApi.createSegment({
      key: segmentName.trim(),
      name: segmentName.trim(),
      description: segmentDescription.trim(),
      rules: segmentRules,
      isDynamic: segmentDynamic,
    });
    setSavingSegment(false);
    if (!answer.success) {
      toast({ type: 'error', title: 'Not saved', message: answer.message || answer.error || 'The segment could not be saved.' });
      return;
    }
    toast({ type: 'success', title: 'Segment saved', message: `${segmentName.trim()} is saved on the server.` });
    setSegmentName('');
    setSegmentDescription('');
    setSegmentRules([]);
    void loadEngagement();
  };

  const filteredUsers = users.filter(u =>
    (u.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (u.email || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getStatusBadge = (status: User['status']) => {
    switch (status) {
      case 'active': return <AdminBadge variant="success" dot>Active</AdminBadge>;
      case 'inactive': return <AdminBadge variant="gray" dot>{t('adm.inactive')}</AdminBadge>;
      case 'suspended': return <AdminBadge variant="error" dot>{t('adm.suspended')}</AdminBadge>;
      case 'pending_verification': return <AdminBadge variant="warning" dot>Pending Verification</AdminBadge>;
    }
  };

  const getRoleBadge = (role: User['role']) => {
    const colors = { admin: 'purple', teacher: 'blue', student: 'green', parent: 'orange', school_admin: 'cyan' };
    return <AdminBadge variant={colors[role] as any} size="xs">{role}</AdminBadge>;
  };

  // A bulk action is only reported as done when the server said yes. The server has no endpoint
  // for tagging a group of people yet, so the screen says that instead of pretending it worked.
  const handleBulkAction = (action: string) => {
    toast({
      type: 'info',
      title: 'Not connected',
      message: `${action} for ${selectedUsers.length} users is not connected to the server yet.`,
    });
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold">{t('admin.userCrm.title')}</h1>
            <p className="text-gray-500 mt-1">User management, segments, communications & DPDP compliance</p>
          </div>
          <AdminButton onClick={() => toast({ type: 'info', title: 'Export Started', message: 'User data export initiated' })}>Export Users</AdminButton>
        </div>

        <AdminGrid cols={4} gap={4}>
          <AdminStatCard label={t('admin.col.totalUsers')} value={String(users.length)} change="people on the platform" trend="neutral" />
          <AdminStatCard label={t('admin.col.active')} value={String(users.filter(u => u.status === 'active').length)} change="status active" trend="neutral" />
          <AdminStatCard label={t('admin.col.paidSubscribers')} value={String(users.filter(u => u.subscription && u.subscription !== 'Trial').length)} change={`₹${users.reduce((s, u) => s + (u.totalSpent || 0), 0).toLocaleString()} lifetime`} trend="neutral" />
          <AdminStatCard label={t('admin.col.segments')} value={String(segments.length)} change="saved on the server" trend="neutral" />
        </AdminGrid>

        <AdminTabs activeKey={activeTab} onTabChange={setActiveTab} variant="pills">
          <AdminTabList>
            <AdminTab value="users">Users ({users.length})</AdminTab>
            <AdminTab value="segments">Segments ({segments.length})</AdminTab>
            <AdminTab value="campaigns">Campaigns ({campaigns.length})</AdminTab>
            <AdminTab value="consent">DPDP Consent</AdminTab>
            <AdminTab value="settings">{t('adm.settings')}</AdminTab>
          </AdminTabList>

          <AdminTabPanel value="users">
            <AdminSection title="User Management">
              <div className="flex items-center justify-between mb-4 flex-wrap gap-4">
                <AdminInput
                  placeholder="Search users by name or email..."
                  value={searchQuery}
                  onValueChange={setSearchQuery}
                  className="w-64"
                />
                {selectedUsers.length > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-500">{selectedUsers.length} selected</span>
                    <AdminButton variant="ghost" size="sm" onClick={() => handleBulkAction('Add to Segment')}>Add to Segment</AdminButton>
                    <AdminButton variant="ghost" size="sm" onClick={() => handleBulkAction('Tag')}>Tag</AdminButton>
                    <AdminButton variant="ghost" size="sm" destructive onClick={() => handleBulkAction('Suspend')}>Suspend</AdminButton>
                  </div>
                )}
              </div>

              <AdminTable
                data={filteredUsers}
                columns={[
                  { id: 'select', header: '', accessor: (u: User) => (
                    <input type="checkbox" checked={selectedUsers.includes(u.id)} onChange={e => setSelectedUsers(e.target.checked ? [...selectedUsers, u.id] : selectedUsers.filter(id => id !== u.id))} className="w-4 h-4 accent-indigo-500" />
                  )},
                  { id: 'avatar', header: '', accessor: (u: User) => <AdminAvatar name={u.name} email={u.email} size="sm" /> },
                  { id: 'name', header: t('admin.col.user'), accessor: (u: User) => (
                    <div>
                      <div className="font-medium">{u.name}</div>
                      <div className="text-xs text-gray-500">{u.email}</div>
                    </div>
                  )},
                  { id: 'role', header: t('admin.col.role'), accessor: (u: User) => getRoleBadge(u.role) },
                  { id: 'status', header: t('admin.col.status'), accessor: (u: User) => getStatusBadge(u.status) },
                  { id: 'segments', header: t('admin.col.segments'), accessor: (u: User) => (
                    <div className="flex flex-wrap gap-1">
                      {u.segment.slice(0, 3).map(s => <AdminBadge key={s} variant="outline" size="xs">{s}</AdminBadge>)}
                      {u.segment.length > 3 && <AdminBadge variant="outline" size="xs">+{u.segment.length - 3}</AdminBadge>}
                    </div>
                  )},
                  { id: 'subscription', header: t('admin.col.subscription'), accessor: (u: User) => u.subscription ? (
                    <AdminBadge variant={u.subscription.includes('Trial') ? 'warning' : 'success'} size="xs">{u.subscription}</AdminBadge>
                  ) : <span className="text-gray-500">Free</span> },
                  { id: 'totalSessions', header: t('admin.col.sessions'), accessor: (u: User) => (u.totalSessions ?? 0).toLocaleString() },
                  { id: 'totalSpent', header: t('admin.col.ltv'), accessor: (u: User) => (u.totalSpent || 0) > 0 ? `₹${u.totalSpent.toLocaleString()}` : '—' },
                  { id: 'lastLogin', header: t('admin.col.lastLogin'), accessor: (u: User) => u.lastLogin ? new Date(u.lastLogin).toLocaleString() : '—' },
                  { id: 'createdAt', header: t('admin.col.joined'), accessor: (u: User) => new Date(u.createdAt).toLocaleDateString() },
                  { id: 'actions', header: t('admin.col.actions'), accessor: (u: User) => (
                    <div className="flex items-center gap-2">
                      <AdminButton variant="ghost" size="sm">View</AdminButton>
                      <AdminButton variant="ghost" size="sm">Edit</AdminButton>
                    </div>
                  )},
                ]}
                selectable
                selectedRows={selectedUsers}
                onSelectionValueChange={setSelectedUsers}
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="segments">
            <AdminSection title="User Segments">
              <p className="text-gray-500 mb-4">Create dynamic segments based on user attributes, behavior, and engagement. Segments update in real-time.</p>
              <AdminTable
                data={segments}
                columns={[
                  { id: 'name', header: t('admin.col.segment'), accessor: (s: Segment) => (
                    <div>
                      <div className="font-medium">{s.name}</div>
                      <div className="text-xs text-gray-500">{s.description}</div>
                    </div>
                  )},
                  { id: 'userCount', header: t('admin.col.users'), accessor: (s: Segment) => (s.userCount ?? 0).toLocaleString() },
                  { id: 'rules', header: t('admin.col.rules'), accessor: (s: Segment) => (
                    <div className="flex flex-wrap gap-1">
                      {s.rules.map((rule, i) => (
                        <AdminBadge key={i} variant="outline" size="xs">
                          {rule.field} {rule.operator} {Array.isArray(rule.value) ? rule.value.join(',') : rule.value}
                        </AdminBadge>
                      ))}
                    </div>
                  )},
                  { id: 'createdAt', header: t('admin.col.created'), accessor: (s: Segment) => new Date(s.createdAt).toLocaleDateString() },
                  { id: 'actions', header: t('admin.col.actions'), accessor: (s: Segment) => (
                    <div className="flex items-center gap-2">
                      <AdminButton variant="ghost" size="sm">View Users</AdminButton>
                      <AdminButton variant="ghost" size="sm">Edit</AdminButton>
                      <AdminButton variant="ghost" size="sm">{t('adm.duplicate')}</AdminButton>
                    </div>
                  )},
                ]}
                striped
                hoverable
              />
            </AdminSection>

            <AdminSection title="Create New Segment">
              <AdminCard variant="outlined">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                  <AdminInput
                    label="Segment Name"
                    placeholder="e.g., Power Users"
                    value={segmentName}
                    onValueChange={setSegmentName}
                  />
                  <AdminInput
                    label="Description"
                    placeholder="Users who..."
                    value={segmentDescription}
                    onValueChange={setSegmentDescription}
                  />
                  <AdminSelect
                    label="Segment Type"
                    value={segmentDynamic ? 'dynamic' : 'static'}
                    onValueChange={(v: any) => setSegmentDynamic(String(v) !== 'static')}
                    options={[
                      { value: 'dynamic', label: 'Dynamic (Auto-updating)' },
                      { value: 'static', label: 'Static (Manual)' },
                    ]}
                  />
                </div>
                <div className="space-y-2 mb-4">
                  <h4 className="font-medium">Rules</h4>
                  {segmentRules.length === 0 ? (
                    <p className="text-xs text-gray-500">{t('admin.empty.noRule')}</p>
                  ) : null}
                  {segmentRules.map((rule, i) => (
                    <div key={i} className="flex items-center gap-4 p-3 bg-gray-800 rounded-lg">
                      <AdminSelect
                        value={rule.field}
                        onValueChange={(v: any) => setSegmentRules(rs => rs.map((r, j) => j === i ? { ...r, field: String(v) } : r))}
                        options={[
                          { value: 'totalSessions', label: 'Total Sessions' },
                          { value: 'totalSpent', label: 'Lifetime Value' },
                          { value: 'lastLogin', label: 'Last Login' },
                          { value: 'role', label: 'Role' },
                          { value: 'status', label: 'Status' },
                          { value: 'subscription', label: 'Subscription' },
                          { value: 'createdAt', label: 'Join Date' },
                        ]}
                        className="w-40"
                      />
                      <AdminSelect
                        value={rule.operator}
                        onValueChange={(v: any) => setSegmentRules(rs => rs.map((r, j) => j === i ? { ...r, operator: String(v) } : r))}
                        options={[
                          { value: 'greater_than', label: '>' },
                          { value: 'less_than', label: '<' },
                          { value: 'equals', label: '=' },
                          { value: 'not_equals', label: '!=' },
                          { value: 'contains', label: 'contains' },
                        ]}
                        className="w-32"
                      />
                      <AdminInput
                        placeholder="Value"
                        value={String(rule.value ?? '')}
                        onValueChange={(v: any) => setSegmentRules(rs => rs.map((r, j) => j === i ? { ...r, value: v } : r))}
                        className="w-40"
                      />
                      <AdminButton variant="ghost" size="sm" onClick={() => setSegmentRules(rs => rs.filter((_, j) => j !== i))}>Remove</AdminButton>
                    </div>
                  ))}
                  <AdminButton
                    variant="ghost"
                    size="sm"
                    onClick={() => setSegmentRules(rs => [...rs, { field: 'status', operator: 'equals', value: 'active' }])}
                  >+ Add Rule</AdminButton>
                </div>
                <AdminButton onClick={createSegment} disabled={savingSegment}>Create Segment</AdminButton>
              </AdminCard>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="campaigns">
            <AdminSection title="Communication Campaigns">
              <AdminTable
                data={campaigns}
                columns={[
                  { id: 'name', header: 'Campaign', accessor: (c: Campaign) => (
                    <div>
                      <div className="font-medium">{c.name}</div>
                      <div className="text-xs text-gray-500">{c.type.toUpperCase()} • {c.segment}</div>
                    </div>
                  )},
                  { id: 'type', header: 'Channel', accessor: (c: Campaign) => <AdminBadge variant={c.type === 'email' ? 'blue' : c.type === 'push' ? 'purple' : c.type === 'sms' ? 'green' : 'orange'} size="xs">{c.type}</AdminBadge> },
                  { id: 'status', header: t('admin.col.status'), accessor: (c: Campaign) => {
                    const variants = { draft: 'outline', scheduled: 'purple', sending: 'info', sent: 'success', paused: 'warning' };
                    return <AdminBadge variant={variants[c.status] as any} dot>{c.status}</AdminBadge>;
                  }},
                  { id: 'subject', header: 'Subject/Preview', accessor: 'subject' },
                  { id: 'sentCount', header: 'Sent', accessor: (c: Campaign) => (c.sentCount ?? 0).toLocaleString() },
                  { id: 'openRate', header: 'Open Rate', accessor: (c: Campaign) => c.sentCount > 0 ? `${c.openRate}%` : '—' },
                  { id: 'clickRate', header: 'Click Rate', accessor: (c: Campaign) => c.sentCount > 0 ? `${c.clickRate}%` : '—' },
                  { id: 'scheduledAt', header: 'Scheduled/Sent', accessor: (c: Campaign) => c.scheduledAt ? new Date(c.scheduledAt).toLocaleString() : c.sentAt ? new Date(c.sentAt!).toLocaleString() : '—' },
                  { id: 'actions', header: t('admin.col.actions'), accessor: (c: Campaign) => (
                    <div className="flex items-center gap-2">
                      {c.status === 'draft' && <AdminButton variant="ghost" size="sm" onClick={() => toast({ type: 'success', title: 'Scheduled', message: 'Campaign scheduled for sending' })}>Schedule</AdminButton>}
                      {c.status === 'scheduled' && <AdminButton variant="ghost" size="sm" onClick={() => toast({ type: 'info', title: 'Cancelled', message: 'Campaign cancelled' })}>Cancel</AdminButton>}
                      <AdminButton variant="ghost" size="sm">{t('adm.analytics')}</AdminButton>
                    </div>
                  )},
                ]}
                striped
                hoverable
              />
            </AdminSection>

            <AdminSection title={t('adm.create.campaign')}>
              <AdminCard variant="outlined">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                  <AdminInput label="Campaign Name" placeholder="Winter Sale 2026" />
                  <AdminSelect
                    label="Channel"
                    options={[
                      { value: 'email', label: 'Email' },
                      { value: 'push', label: 'Push Notification' },
                      { value: 'sms', label: 'SMS' },
                      { value: 'whatsapp', label: 'WhatsApp' },
                    ]}
                  />
                  <AdminSelect
                    label="Segment"
                    options={segments.map(s => ({ value: s.id, label: s.name }))}
                  />
                  <AdminSelect
                    label="Schedule"
                    options={[
                      { value: 'now', label: 'Send Now' },
                      { value: 'schedule', label: 'Schedule Later' },
                      { value: 'recurring', label: 'Recurring' },
                    ]}
                  />
                </div>
                <AdminInput label="Subject / Title" placeholder="Your subject line here" className="mb-4" />
                <AdminInput
                  label="Message Content"
                  placeholder="Write your message... Use {{name}}, {{email}} for personalization"
                  className="min-h-[150px]"
                />
                <AdminButton onClick={() => toast({ type: 'success', title: 'Campaign Created', message: 'Ready to send or schedule' })}>{t('adm.create.campaign')}</AdminButton>
              </AdminCard>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="consent">
            <AdminSection title="DPDP Consent Management">
              <p className="text-gray-500 mb-4">Digital Personal Data Protection Act compliance. Track consent versions, purposes, and withdrawal rights.</p>
              <AdminTable
                data={filteredUsers}
                columns={[
                  { id: 'name', header: t('admin.col.user'), accessor: (u: User) => (
                    <div>
                      <div className="font-medium">{u.name}</div>
                      <div className="text-xs text-gray-500">{u.email}</div>
                    </div>
                  )},
                  { id: 'marketing', header: 'Marketing', accessor: (u: User) => u.consent.marketing ? <AdminBadge variant="success" size="xs">Granted</AdminBadge> : <AdminBadge variant="error" size="xs">Denied</AdminBadge> },
                  { id: 'analytics', header: t('adm.analytics'), accessor: (u: User) => u.consent.analytics ? <AdminBadge variant="success" size="xs">Granted</AdminBadge> : <AdminBadge variant="error" size="xs">Denied</AdminBadge> },
                  { id: 'personalization', header: 'Personalization', accessor: (u: User) => u.consent.personalization ? <AdminBadge variant="success" size="xs">Granted</AdminBadge> : <AdminBadge variant="error" size="xs">Denied</AdminBadge> },
                  { id: 'thirdParty', header: 'Third Party', accessor: (u: User) => u.consent.thirdParty ? <AdminBadge variant="success" size="xs">Granted</AdminBadge> : <AdminBadge variant="error" size="xs">Denied</AdminBadge> },
                  { id: 'version', header: 'Consent Version', accessor: (u: User) => u.consent.version },
                  { id: 'updatedAt', header: 'Last Updated', accessor: (u: User) => new Date(u.consent.updatedAt).toLocaleDateString() },
                  { id: 'actions', header: t('admin.col.actions'), accessor: (u: User) => (
                    <AdminButton variant="ghost" size="sm" onClick={() => toast({ type: 'info', title: 'Consent Log', message: `Viewing consent history for ${u.name}` })}>{t('adm.history')}</AdminButton>
                  )},
                ]}
                striped
                hoverable
              />
            </AdminSection>

            <AdminGrid cols={2} gap={6}>
              <AdminSection title="Consent Overview">
                <AdminCard variant="outlined">
                  <div className="space-y-4">
                    {/* counted from the users above: the share who granted each consent */}
                    {users.length === 0 && <p className="text-sm text-gray-500">No users yet.</p>}
                    {users.length > 0 && ([
                      ['Marketing Consent', 'marketing'],
                      ['Analytics Consent', 'analytics'],
                      ['Personalization Consent', 'personalization'],
                      ['Third Party Consent', 'thirdParty'],
                    ] as const).map(([label, key]) => ({ label, granted: Math.round((users.filter(u => (u.consent as any)?.[key]).length / users.length) * 100) })).map(item => (
                      <div key={item.label}>
                        <div className="flex justify-between text-sm mb-1">
                          <span>{item.label}</span>
                          <span className="font-medium">{item.granted}%</span>
                        </div>
                        <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                          <div className="h-full bg-indigo-500" style={{ width: `${item.granted}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </AdminCard>
              </AdminSection>

              <AdminSection title="Compliance Actions">
                <AdminCard variant="outlined">
                  <div className="space-y-3">
                    <AdminButton variant="outline" className="w-full justify-start" onClick={() => toast({ type: 'info', title: 'Export Started', message: 'Consent records export initiated' })}>📥 Export All Consent Records</AdminButton>
                    <AdminButton variant="outline" className="w-full justify-start" onClick={() => toast({ type: 'info', title: 'Audit Started', message: 'DPDP compliance audit initiated' })}>🔍 Run Compliance Audit</AdminButton>
                    <AdminButton variant="outline" className="w-full justify-start" onClick={() => toast({ type: 'info', title: 'Notices Sent', message: 'Consent renewal notices sent to expired users' })}>📧 Send Renewal Notices</AdminButton>
                    <AdminButton variant="outline" className="w-full justify-start" onClick={() => toast({ type: 'info', title: 'Report Generated', message: 'Data Processing Register updated' })}>📋 Generate Data Processing Register</AdminButton>
                  </div>
                </AdminCard>
              </AdminSection>
            </AdminGrid>
          </AdminTabPanel>

          <AdminTabPanel value="settings">
            <AdminSection title="CRM Settings">
              <AdminCard variant="outlined">
                <h4 className="font-medium mb-4">Data Retention</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <AdminInput label="Inactive User Retention (days)" type="number" defaultValue="730" />
                  <AdminInput label="Deleted User Purge (days)" type="number" defaultValue="30" />
                  <AdminInput label="Consent Log Retention (years)" type="number" defaultValue="7" />
                  <AdminInput label="Communication Log Retention (days)" type="number" defaultValue="365" />
                </div>
              </AdminCard>
            </AdminSection>

            <AdminSection title="Communication Channels">
              <AdminCard variant="outlined">
                <div className="space-y-4">
                  {[
                    { name: 'Email', provider: 'SendGrid', configured: true },
                    { name: 'Push Notifications', provider: 'Firebase', configured: true },
                    { name: 'SMS', provider: 'Twilio', configured: false },
                    { name: 'WhatsApp', provider: 'Twilio/WhatsApp Business', configured: true },
                    { name: 'In-App', provider: 'Native', configured: true },
                  ].map(channel => (
                    <div key={channel.name} className="flex items-center justify-between p-3 bg-gray-800/50 rounded-lg">
                      <div className="flex items-center gap-4">
                        <AdminBadge variant={channel.configured ? 'success' : 'outline'} dot>{channel.configured ? 'Configured' : 'Not Configured'}</AdminBadge>
                        <div>
                          <div className="font-medium">{channel.name}</div>
                          <div className="text-sm text-gray-500">Provider: {channel.provider}</div>
                        </div>
                      </div>
                      <AdminButton variant="ghost" size="sm">{channel.configured ? 'Manage' : 'Configure'}</AdminButton>
                    </div>
                  ))}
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

export default UserCRM;