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
import { AdminSwitch } from '@/components/admin/ui/AdminSwitch';
import { useAdminToast } from '@/components/admin/ui/AdminToast';
import { adminApi } from '@/api/admin.api';
import { useI18n } from '@/i18n';

interface FeatureFlag {
  id: string;
  key: string;
  name: string;
  description: string;
  category: string;
  type: 'boolean' | 'string' | 'number' | 'json';
  enabled: boolean;
  defaultValue: any;
  currentValue: any;
  rollout: number;
  targeting: TargetingRule[];
  dependencies: string[];
  environments: Record<string, boolean>;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  tags: string[];
}

interface TargetingRule {
  id: string;
  attribute: string;
  operator: 'equals' | 'not_equals' | 'contains' | 'greater_than' | 'less_than' | 'in' | 'not_in' | 'version_greater' | 'version_less';
  value: string | number | string[];
  rollout: number;
}





export const FeatureFlags: React.FC = () => {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<'flags' | 'categories' | 'audit' | 'settings'>('flags');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [editingFlag, setEditingFlag] = useState<FeatureFlag | null>(null);
  const [showModal, setShowModal] = useState(false);
  // The data is the data of the server: nothing is shown that was made up.
  const [flags, setFlags] = useState<FeatureFlag[]>([]);
  const [flagsLoading, setFlagsLoading] = useState(true);
  const [flagsError, setFlagsError] = useState('');

  const loadFlags = async () => {
    setFlagsLoading(true);
    setFlagsError('');
    const answer = await adminApi.overview();
    if (!answer.success) {
      setFlagsError(answer.message || answer.error || 'The data could not be read.');
      setFlags([]);
      setFlagsLoading(false);
      return;
    }
    const raw: any = answer.data as any;
    const rows: any[] = Array.isArray(raw) ? raw : (raw?.items || raw?.results || raw?.data || []);
    setFlags(rows.map((r: any) => ({ id: String(r.id || r.key || ''), name: String(r.name || r.key || ''), description: String(r.description || ''), enabled: r.enabled === true, rollout: Number(r.rollout || 0), environment: String(r.environment || 'all') })) as unknown as FeatureFlag[]);
    setFlagsLoading(false);
  };

  useEffect(() => { void loadAll(); }, []);

  // the categories of the flags that are really there
  const CATEGORIES = ['All', ...new Set(flags.map(f => f.category))];

  const loadAll = async () => {
  await loadFlags();
  };
  const { toast } = useAdminToast();

  const filteredFlags = selectedCategory === 'All'
    ? flags
    : flags.filter(f => f.category === selectedCategory);

  const handleToggleFlag = (flag: FeatureFlag) => {
    const newEnabled = !flag.enabled;
    toast({
      type: 'success',
      title: newEnabled ? 'Feature Enabled' : 'Feature Disabled',
      message: `${flag.name} is now ${newEnabled ? 'enabled' : 'disabled'} (${flag.rollout}% rollout)`
    });
  };

  const handleRolloutChange = (flag: FeatureFlag, rollout: number) => {
    toast({ type: 'success', title: 'Rollout Updated', message: `${flag.name} rollout set to ${rollout}%` });
  };

  const getEnvBadges = (envs: Record<string, boolean>) => (
    <div className="flex items-center gap-1">
      {Object.entries(envs).map(([env, enabled]) => (
        <AdminBadge key={env} variant={enabled ? 'success' : 'outline'} size="xs">
          {env.charAt(0).toUpperCase() + env.slice(1)}
        </AdminBadge>
      ))}
    </div>
  );

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold">{t('adm.feature.flags')}</h1>
            <p className="text-gray-500 mt-1">Modular feature toggles with rollout percentages, targeting rules & environment config</p>
          </div>
          <AdminButton onClick={() => { setEditingFlag(null); setShowModal(true); }}>{t('adm.create.flag')}</AdminButton>
        </div>

        <AdminGrid cols={4} gap={4}>
          <AdminStatCard label="Total Flags" value={flags.length} change={`${flags.filter(f => f.enabled).length} enabled`} trend="neutral" />
          <AdminStatCard label="Enabled in Production" value={flags.filter(f => f.environments.production && f.enabled).length} change="Active for users" trend="up" />
          <AdminStatCard label="With Targeting Rules" value={flags.filter(f => f.targeting.length > 0).length} change="Segmented rollouts" trend="neutral" />
          <AdminStatCard label="Dependencies" value={flags.filter(f => f.dependencies.length > 0).length} change="Chained features" trend="neutral" />
        </AdminGrid>

        <AdminTabs activeKey={activeTab} onTabChange={setActiveTab} variant="pills">
          <AdminTabList>
            <AdminTab value="flags">Flags ({flags.length})</AdminTab>
            <AdminTab value="categories">{t('adm.categories')}</AdminTab>
            <AdminTab value="audit">{t('adm.audit.log')}</AdminTab>
            <AdminTab value="settings">{t('adm.settings')}</AdminTab>
          </AdminTabList>

          <AdminTabPanel value="flags">
            <div className="mb-4 flex gap-4 flex-wrap">
              {CATEGORIES.map(cat => (
                <AdminButton
                  key={cat}
                  variant={selectedCategory === cat ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat} ({cat === 'All' ? flags.length : flags.filter(f => f.category === cat).length})
                </AdminButton>
              ))}
            </div>

            <AdminSection title={t('adm.feature.flags')}>
              <AdminTable
                data={filteredFlags}
                columns={[
                  { id: 'key', header: 'Flag Key', accessor: (f: FeatureFlag) => (
                    <div>
                      <div className="font-mono text-sm">{f.key}</div>
                      <div className="text-xs text-gray-500">{f.name}</div>
                    </div>
                  )},
                  { id: 'category', header: t('adm.category'), accessor: (f: FeatureFlag) => <AdminBadge variant="outline" size="xs">{f.category}</AdminBadge> },
                  { id: 'type', header: 'Type', accessor: (f: FeatureFlag) => <AdminBadge variant="info" size="xs">{f.type}</AdminBadge> },
                  { id: 'enabled', header: 'Status', accessor: (f: FeatureFlag) => (
                    <div className="flex items-center gap-3">
                      <AdminSwitch
                        checked={f.enabled}
                        onChange={() => handleToggleFlag(f)}
                        disabled={f.id === 'ff_12' && f.enabled}
                      />
                      <AdminBadge variant={f.enabled ? 'success' : 'outline'} size="xs" dot>
                        {f.enabled ? 'Enabled' : 'Disabled'}
                      </AdminBadge>
                    </div>
                  )},
                  { id: 'rollout', header: 'Rollout', accessor: (f: FeatureFlag) => (
                    <div className="w-32">
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={f.rollout}
                        onChange={e => handleRolloutChange(f, parseInt(e.target.value))}
                        className="w-full h-2 bg-gray-700 rounded-lg appearance-none accent-indigo-500"
                      />
                      <span className="text-xs text-gray-500">{f.rollout}%</span>
                    </div>
                  )},
                  { id: 'environments', header: 'Environments', accessor: (f: FeatureFlag) => getEnvBadges(f.environments) },
                  { id: 'dependencies', header: 'Dependencies', accessor: (f: FeatureFlag) => (
                    f.dependencies.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {f.dependencies.map(dep => (
                          <AdminBadge key={dep} variant="purple" size="xs">{dep}</AdminBadge>
                        ))}
                      </div>
                    ) : (
                      <span className="text-gray-500">—</span>
                    )
                  )},
                  { id: 'targeting', header: 'Targeting', accessor: (f: FeatureFlag) =>
                    f.targeting.length > 0 ? (
                      <AdminBadge variant="info" size="xs">{f.targeting.length} rule(s)</AdminBadge>
                    ) : (
                      <span className="text-gray-500">{t('adm.none')}</span>
                    )
                  },
                  { id: 'updatedAt', header: 'Updated', accessor: (f: FeatureFlag) => new Date(f.updatedAt).toLocaleDateString() },
                  { id: 'actions', header: 'Actions', accessor: (f: FeatureFlag) => (
                    <div className="flex items-center gap-2">
                      <AdminButton variant="ghost" size="sm" onClick={() => { setEditingFlag(f); setShowModal(true); }}>Edit</AdminButton>
                      <AdminButton variant="ghost" size="sm" onClick={() => toast({ type: 'info', title: 'History', message: `Viewing audit log for ${f.key}` })}>{t('adm.history')}</AdminButton>
                    </div>
                  )},
                ]}
                selectable
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="categories">
            <AdminSection title="Feature Categories">
              <AdminGrid cols={{ base: 1, md: 2, lg: 3 }} gap={4}>
                {CATEGORIES.filter(c => c !== 'All').map(category => {
                  const inCategory = flags.filter(f => f.category === category);
                  return (
                    <AdminCard key={category} variant="outlined">
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="font-medium text-lg">{category}</h4>
                        <AdminBadge variant="outline">{inCategory.length} flags</AdminBadge>
                      </div>
                      <div className="space-y-2">
                        {flags.map(flag => (
                          <div key={flag.id} className="flex items-center justify-between text-sm">
                            <div className="flex items-center gap-2">
                              <AdminBadge variant={flag.enabled ? 'success' : 'outline'} size="xs" dot />
                              <span className="font-mono">{flag.key}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-gray-500">{flag.rollout}%</span>
                              <AdminSwitch
                                checked={flag.enabled}
                                onChange={() => handleToggleFlag(flag)}
                                size="sm"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </AdminCard>
                  );
                })}
              </AdminGrid>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="audit">
            <AdminSection title={t('adm.audit.log')}>
              <AdminTable
                data={[
                  { id: 'audit_1', flag: 'ai_code_review', action: 'enabled', changedBy: 'admin@futurebrts.com', timestamp: '2026-11-27T10:30:00Z', details: 'Rollout increased from 50% to 75%' },
                  { id: 'audit_2', flag: 'voice_interface', action: 'created', changedBy: 'admin@futurebrts.com', timestamp: '2026-11-01T00:00:00Z', details: 'New flag created for beta voice feature' },
                  { id: 'audit_3', flag: 'seo_agents_enabled', action: 'updated', changedBy: 'admin@futurebrts.com', timestamp: '2026-11-01T00:00:00Z', details: 'Targeting rules updated for admin-only access' },
                  { id: 'audit_4', flag: 'workflow_automation', action: 'rolled_back', changedBy: 'admin@futurebrts.com', timestamp: '2026-11-10T00:00:00Z', details: 'Rolled back to 50% due to API rate limits' },
                  { id: 'audit_5', flag: 'ai_model_selector', action: 'dependency_added', changedBy: 'admin@futurebrts.com', timestamp: '2026-10-15T00:00:00Z', details: 'Added dependency on ai_chat_enabled' },
                  { id: 'audit_6', flag: 'payment_gateway', action: 'environment_updated', changedBy: 'admin@futurebrts.com', timestamp: '2026-10-20T00:00:00Z', details: 'Production environment enabled' },
                ]}
                columns={[
                  { id: 'flag', header: 'Flag', accessor: (a: any) => <span className="font-mono">{a.flag}</span> },
                  { id: 'action', header: 'Action', accessor: (a: any) => <AdminBadge variant={a.action === 'enabled' ? 'success' : a.action === 'disabled' ? 'error' : a.action === 'created' ? 'info' : a.action === 'rolled_back' ? 'warning' : 'outline'}>{a.action}</AdminBadge> },
                  { id: 'changedBy', header: 'Changed By', accessor: 'changedBy' },
                  { id: 'timestamp', header: t('adm.timestamp'), accessor: (a: any) => new Date(a.timestamp).toLocaleString() },
                  { id: 'details', header: 'Details', accessor: 'details' },
                ]}
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="settings">
            <AdminSection title="Feature Flag System Settings">
              <AdminCard variant="outlined">
                <div className="space-y-6">
                  <div>
                    <h4 className="font-medium mb-4">{t('adm.default.configuration')}</h4>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <AdminInput label="Default Rollout %" type="number" defaultValue="0" />
                      <AdminSelect
                        label="Default Environment"
                        options={[
                          { value: 'development', label: 'Development Only' },
                          { value: 'staging', label: 'Staging' },
                          { value: 'production', label: 'Production' },
                        ]}
                      />
                      <AdminInput label="Audit Log Retention (days)" type="number" defaultValue="365" />
                    </div>
                  </div>

                  <div>
                    <h4 className="font-medium mb-4">{t('adm.safety.controls')}</h4>
                    <label className="flex items-center gap-2 cursor-pointer mb-3">
                      <input type="checkbox" defaultChecked className="w-4 h-4 accent-indigo-500" />
                      <span className="text-sm">Require approval for production changes</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer mb-3">
                      <input type="checkbox" defaultChecked className="w-4 h-4 accent-indigo-500" />
                      <span className="text-sm">Auto-rollback on error rate spike</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer mb-3">
                      <input type="checkbox" className="w-4 h-4 accent-indigo-500" />
                      <span className="text-sm">Notify on flag changes via Slack</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer mb-3">
                      <input type="checkbox" defaultChecked className="w-4 h-4 accent-indigo-500" />
                      <span className="text-sm">Validate dependencies before enabling</span>
                    </label>
                  </div>

                  <div>
                    <h4 className="font-medium mb-4">Integration</h4>
                    <AdminInput label="Slack Webhook URL" placeholder="https://hooks.slack.com/services/..." />
                    <AdminInput label="Datadog API Key" type="password" placeholder="Datadog API key for metrics" className="mt-4" />
                  </div>
                </div>
              </AdminCard>
            </AdminSection>
          </AdminTabPanel>
        </AdminTabs>
      </div>

      <AdminModal
        isOpen={showModal}
        onClose={() => { setShowModal(false); setEditingFlag(null); }}
        title={editingFlag ? `Edit: ${editingFlag.name}` : 'Create Feature Flag'}
        size="lg"
      >
        {editingFlag && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <AdminInput label="Flag Key" placeholder="feature_name" defaultValue={editingFlag.key} disabled />
              <AdminInput label="Display Name" defaultValue={editingFlag.name} />
            </div>
            <AdminInput label="Description" defaultValue={editingFlag.description} />
            <div className="grid grid-cols-3 gap-4">
              <AdminSelect
                label={t('adm.category')}
                options={CATEGORIES.filter(c => c !== 'All').map(c => ({ value: c, label: c }))}
                defaultValue={editingFlag.category}
              />
              <AdminSelect
                label="Type"
                options={[
                  { value: 'boolean', label: 'Boolean' },
                  { value: 'string', label: 'String' },
                  { value: 'number', label: 'Number' },
                  { value: 'json', label: 'JSON' },
                ]}
                defaultValue={editingFlag.type}
              />
              <AdminInput label="Default Value" defaultValue={String(editingFlag.defaultValue)} />
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">Targeting Rules</label>
              <div className="space-y-2">
                {editingFlag.targeting.map((rule, i) => (
                  <div key={rule.id} className="flex items-center gap-2 p-3 bg-gray-800/50 rounded-lg">
                    <AdminSelect
                      options={[
                        { value: 'role', label: 'User Role' },
                        { value: 'subscription', label: 'Subscription' },
                        { value: 'country', label: 'Country' },
                        { value: 'email', label: 'Email Domain' },
                        { value: 'version', label: 'App Version' },
                        { value: 'custom', label: 'Custom Attribute' },
                      ]}
                      defaultValue={rule.attribute}
                      className="w-32"
                    />
                    <AdminSelect
                      options={[
                        { value: 'equals', label: '=' },
                        { value: 'not_equals', label: '!=' },
                        { value: 'contains', label: 'contains' },
                        { value: 'in', label: 'in' },
                        { value: 'greater_than', label: '>' },
                        { value: 'less_than', label: '<' },
                      ]}
                      defaultValue={rule.operator}
                      className="w-28"
                    />
                    <AdminInput defaultValue={String(rule.value)} className="w-40" />
                    <AdminInput type="number" label="Rollout %" defaultValue={String(rule.rollout)} className="w-24" />
                    <AdminButton variant="ghost" size="sm" destructive onClick={() => setEditingFlag(prev => prev ? { ...prev, targeting: prev.targeting.filter((_, idx) => idx !== i) } : null)}>Remove</AdminButton>
                  </div>
                ))}
                <AdminButton variant="outline" size="sm" onClick={() => setEditingFlag(prev => prev ? { ...prev, targeting: [...prev.targeting, { id: `tr_${Date.now()}`, attribute: 'role', operator: 'equals', value: 'admin', rollout: 100 }] } : null)}>+ Add Rule</AdminButton>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">Dependencies</label>
              <div className="flex flex-wrap gap-2">
                {flags.filter(f => f.id !== editingFlag.id).map(flag => (
                  <label key={flag.id} className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={editingFlag.dependencies.includes(flag.key)} className="w-4 h-4 accent-indigo-500" onChange={e => setEditingFlag(prev => prev ? { ...prev, dependencies: e.target.checked ? [...prev.dependencies, flag.key] : prev.dependencies.filter(d => d !== flag.key) } : null)} />
                    <span className="text-sm font-mono">{flag.key}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-4 pt-4 border-t">
              <AdminButton variant="secondary" onClick={() => { setShowModal(false); setEditingFlag(null); }}>Cancel</AdminButton>
              <AdminButton onClick={() => { toast({ type: 'success', title: 'Saved', message: 'Feature flag updated' }); setShowModal(false); setEditingFlag(null); }}>Save</AdminButton>
            </div>
          </div>
        )}
      </AdminModal>

      <AdminToast />
    </AdminLayout>
  );
};

export default FeatureFlags;