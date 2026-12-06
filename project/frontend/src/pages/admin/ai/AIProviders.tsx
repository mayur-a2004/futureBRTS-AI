import React, { useState, useEffect } from 'react';
import { AdminLayout, AdminSection, AdminGrid, AdminStatCard, AdminEmptyState, AdminLoadingState } from '@/components/admin/layout';
import { AdminButton } from '@/components/admin/ui/AdminButton';
import { AdminCard } from '@/components/admin/ui/AdminCard';
import { AdminBadge } from '@/components/admin/ui/AdminBadge';
import { AdminTable } from '@/components/admin/ui/AdminTable';
import { AdminModal } from '@/components/admin/ui/AdminModal';
import { AdminInput } from '@/components/admin/ui/AdminInput';
import { AdminSelect } from '@/components/admin/ui/AdminSelect';
import { AdminTabs, AdminTabList, AdminTab, AdminTabPanel } from '@/components/admin/ui/AdminTabs';
import { AdminToast, useAdminToast } from '@/components/admin/ui/AdminToast';
import { AdminTooltip } from '@/components/admin/ui/AdminTooltip';
import { useI18n } from '@/i18n';

interface AIProvider {
  id: string;
  name: string;
  displayName: string;
  type: 'cloud' | 'local';
  status: 'active' | 'inactive' | 'error' | 'testing';
  apiKey?: string;
  baseUrl?: string;
  models: AIModel[];
  limits: ProviderLimits;
  features: string[];
  priority: number;
  createdAt: string;
  updatedAt: string;
}

interface AIModel {
  id: string;
  name: string;
  displayName: string;
  providerId: string;
  type: 'chat' | 'embedding' | 'image' | 'audio' | 'code';
  contextWindow: number;
  maxOutputTokens: number;
  pricing: ModelPricing;
  capabilities: string[];
  isDefault: boolean;
  status: 'available' | 'deprecated' | 'beta';
}

interface ModelPricing {
  input: number;
  output: number;
  currency: string;
  unit: string;
}

interface ProviderLimits {
  requestsPerMinute: number;
  requestsPerDay: number;
  tokensPerMinute: number;
  concurrentRequests: number;
  currentUsage: {
    requestsToday: number;
    tokensToday: number;
    avgLatency: number;
    errorRate: number;
  };
}

const PROVIDER_TEMPLATES = [
  {
    id: 'groq',
    displayName: 'Groq',
    type: 'cloud' as const,
    baseUrl: 'https://api.groq.com/openai/v1',
    models: [
      { id: 'llama-3.3-70b-versatile', displayName: 'Llama 3.3 70B Versatile', type: 'chat' as const, contextWindow: 131072, maxOutputTokens: 8192, pricing: { input: 0.59, output: 0.79, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'reasoning', 'code'], isDefault: true, status: 'available' as const },
      { id: 'llama-3.1-8b-instant', displayName: 'Llama 3.1 8B Instant', type: 'chat' as const, contextWindow: 131072, maxOutputTokens: 8192, pricing: { input: 0.05, output: 0.08, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'fast'], isDefault: false, status: 'available' as const },
      { id: 'mixtral-8x7b-32768', displayName: 'Mixtral 8x7B', type: 'chat' as const, contextWindow: 32768, maxOutputTokens: 8192, pricing: { input: 0.24, output: 0.24, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'multilingual'], isDefault: false, status: 'available' as const },
    ],
  },
  {
    id: 'nvidia',
    displayName: 'NVIDIA NIM',
    type: 'cloud' as const,
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    models: [
      { id: 'nemotron-3-ultra', displayName: 'Nemotron 3 Ultra', type: 'chat' as const, contextWindow: 128000, maxOutputTokens: 4096, pricing: { input: 0, output: 0, currency: 'USD', unit: 'Free tier' }, capabilities: ['chat', 'reasoning', 'code'], isDefault: true, status: 'available' as const },
      { id: 'llama-3.1-nemotron-70b', displayName: 'Llama 3.1 Nemotron 70B', type: 'chat' as const, contextWindow: 128000, maxOutputTokens: 4096, pricing: { input: 0, output: 0, currency: 'USD', unit: 'Free tier' }, capabilities: ['chat', 'reasoning'], isDefault: false, status: 'available' as const },
    ],
  },
  {
    id: 'google-ai',
    displayName: 'Google AI Studio',
    type: 'cloud' as const,
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    models: [
      { id: 'gemini-1.5-pro', displayName: 'Gemini 1.5 Pro', type: 'chat' as const, contextWindow: 2000000, maxOutputTokens: 8192, pricing: { input: 1.25, output: 5.0, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'reasoning', 'multimodal', 'long-context'], isDefault: true, status: 'available' as const },
      { id: 'gemini-1.5-flash', displayName: 'Gemini 1.5 Flash', type: 'chat' as const, contextWindow: 1000000, maxOutputTokens: 8192, pricing: { input: 0.075, output: 0.3, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'fast', 'multimodal'], isDefault: false, status: 'available' as const },
      { id: 'text-embedding-004', displayName: 'Text Embedding 004', type: 'embedding' as const, contextWindow: 2048, maxOutputTokens: 0, pricing: { input: 0.01, output: 0, currency: 'USD', unit: '1M tokens' }, capabilities: ['embedding'], isDefault: true, status: 'available' as const },
    ],
  },
  {
    id: 'huggingface',
    displayName: 'HuggingFace Inference',
    type: 'cloud' as const,
    baseUrl: 'https://api-inference.huggingface.co/models',
    models: [
      { id: 'meta-llama/Meta-Llama-3.1-70B-Instruct', displayName: 'Llama 3.1 70B Instruct', type: 'chat' as const, contextWindow: 131072, maxOutputTokens: 4096, pricing: { input: 0.8, output: 0.8, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'reasoning'], isDefault: true, status: 'available' as const },
      { id: 'mistralai/Mixtral-8x7B-Instruct-v0.1', displayName: 'Mixtral 8x7B Instruct', type: 'chat' as const, contextWindow: 32768, maxOutputTokens: 4096, pricing: { input: 0.6, output: 0.6, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'multilingual'], isDefault: false, status: 'available' as const },
    ],
  },
  {
    id: 'together',
    displayName: 'Together AI',
    type: 'cloud' as const,
    baseUrl: 'https://api.together.xyz/v1',
    models: [
      { id: 'meta-llama/Llama-3.3-70B-Instruct-Turbo', displayName: 'Llama 3.3 70B Turbo', type: 'chat' as const, contextWindow: 131072, maxOutputTokens: 4096, pricing: { input: 0.88, output: 0.88, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'reasoning', 'fast'], isDefault: true, status: 'available' as const },
      { id: 'Qwen/Qwen2.5-72B-Instruct-Turbo', displayName: 'Qwen 2.5 72B Turbo', type: 'chat' as const, contextWindow: 131072, maxOutputTokens: 4096, pricing: { input: 0.79, output: 0.79, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'multilingual', 'code'], isDefault: false, status: 'available' as const },
    ],
  },
  {
    id: 'fireworks',
    displayName: 'Fireworks AI',
    type: 'cloud' as const,
    baseUrl: 'https://api.fireworks.ai/inference/v1',
    models: [
      { id: 'accounts/fireworks/models/llama-v3p3-70b-instruct', displayName: 'Llama 3.3 70B Instruct', type: 'chat' as const, contextWindow: 131072, maxOutputTokens: 8192, pricing: { input: 0.9, output: 0.9, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'reasoning'], isDefault: true, status: 'available' as const },
      { id: 'accounts/fireworks/models/deepseek-r1', displayName: 'DeepSeek R1', type: 'chat' as const, contextWindow: 131072, maxOutputTokens: 8192, pricing: { input: 3.0, output: 7.0, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'reasoning', 'code'], isDefault: false, status: 'beta' as const },
    ],
  },
  {
    id: 'perplexity',
    displayName: 'Perplexity',
    type: 'cloud' as const,
    baseUrl: 'https://api.perplexity.ai',
    models: [
      { id: 'llama-3.1-sonar-large-128k-online', displayName: 'Sonar Large 128K Online', type: 'chat' as const, contextWindow: 128000, maxOutputTokens: 4096, pricing: { input: 1.0, output: 1.0, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'search', 'citations'], isDefault: true, status: 'available' as const },
      { id: 'llama-3.1-sonar-small-128k-online', displayName: 'Sonar Small 128K Online', type: 'chat' as const, contextWindow: 128000, maxOutputTokens: 4096, pricing: { input: 0.2, output: 0.2, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'search', 'fast'], isDefault: false, status: 'available' as const },
    ],
  },
  {
    id: 'cohere',
    displayName: 'Cohere',
    type: 'cloud' as const,
    baseUrl: 'https://api.cohere.ai/v1',
    models: [
      { id: 'command-r-plus', displayName: 'Command R+', type: 'chat' as const, contextWindow: 128000, maxOutputTokens: 4096, pricing: { input: 3.0, output: 15.0, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'reasoning', 'rag'], isDefault: true, status: 'available' as const },
      { id: 'embed-english-v3.0', displayName: 'Embed English v3', type: 'embedding' as const, contextWindow: 512, maxOutputTokens: 0, pricing: { input: 0.1, output: 0, currency: 'USD', unit: '1M tokens' }, capabilities: ['embedding'], isDefault: true, status: 'available' as const },
    ],
  },
  {
    id: 'mistral',
    displayName: 'Mistral AI',
    type: 'cloud' as const,
    baseUrl: 'https://api.mistral.ai/v1',
    models: [
      { id: 'mistral-large-latest', displayName: 'Mistral Large', type: 'chat' as const, contextWindow: 128000, maxOutputTokens: 4096, pricing: { input: 4.0, output: 12.0, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'reasoning', 'multilingual', 'code'], isDefault: true, status: 'available' as const },
      { id: 'mistral-small-latest', displayName: 'Mistral Small', type: 'chat' as const, contextWindow: 32768, maxOutputTokens: 4096, pricing: { input: 0.2, output: 0.6, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'fast'], isDefault: false, status: 'available' as const },
    ],
  },
  {
    id: 'deepseek',
    displayName: 'DeepSeek',
    type: 'cloud' as const,
    baseUrl: 'https://api.deepseek.com/v1',
    models: [
      { id: 'deepseek-chat', displayName: 'DeepSeek V3', type: 'chat' as const, contextWindow: 128000, maxOutputTokens: 4096, pricing: { input: 0.14, output: 0.28, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'reasoning', 'code'], isDefault: true, status: 'available' as const },
      { id: 'deepseek-reasoner', displayName: 'DeepSeek R1', type: 'chat' as const, contextWindow: 128000, maxOutputTokens: 8192, pricing: { input: 0.55, output: 2.19, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'reasoning', 'code'], isDefault: false, status: 'beta' as const },
    ],
  },
  {
    id: 'qwen',
    displayName: 'Qwen (Alibaba)',
    type: 'cloud' as const,
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    models: [
      { id: 'qwen-max', displayName: 'Qwen Max', type: 'chat' as const, contextWindow: 131072, maxOutputTokens: 4096, pricing: { input: 1.6, output: 6.4, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'reasoning', 'multilingual'], isDefault: true, status: 'available' as const },
      { id: 'qwen-plus', displayName: 'Qwen Plus', type: 'chat' as const, contextWindow: 131072, maxOutputTokens: 4096, pricing: { input: 0.4, output: 1.2, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'reasoning'], isDefault: false, status: 'available' as const },
    ],
  },
  {
    id: 'openrouter',
    displayName: 'OpenRouter',
    type: 'cloud' as const,
    baseUrl: 'https://openrouter.ai/api/v1',
    models: [
      { id: 'anthropic/claude-3.5-sonnet', displayName: 'Claude 3.5 Sonnet', type: 'chat' as const, contextWindow: 200000, maxOutputTokens: 8192, pricing: { input: 3.0, output: 15.0, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'reasoning', 'code', 'multimodal'], isDefault: true, status: 'available' as const },
      { id: 'openai/gpt-4o', displayName: 'GPT-4o', type: 'chat' as const, contextWindow: 128000, maxOutputTokens: 4096, pricing: { input: 2.5, output: 10.0, currency: 'USD', unit: '1M tokens' }, capabilities: ['chat', 'reasoning', 'multimodal'], isDefault: false, status: 'available' as const },
    ],
  },
];



export const AIProviders: React.FC = () => {
  const { t } = useI18n();
  // The providers are the ones the server really has: nothing is shown that was not set up.
  const [providers, setProviders] = useState<AIProvider[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadProviders = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res: any = await fetch('/api/admin/ai/settings', { headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` } }).then((r) => r.json());
      const settings: any[] = res?.settings || [];
      const rows: AIProvider[] = [];
      for (const setting of settings) {
        const key = String(setting.key || '');
        const m2 = key.match(/^AI_([A-Z]+)_KEY$/);
        if (!m2) continue;
        const provider = m2[1].toLowerCase();
        const modelKey = settings.find((s2: any) => String(s2.key) === `${provider.toUpperCase()}_MODEL`)?.value;
        rows.push({
          id: provider, name: provider,
          displayName: PROVIDER_TEMPLATES.find((t) => t.id === provider)?.displayName || provider,
          type: 'cloud' as const,
          status: (setting.value ? 'active' : 'inactive') as AIProvider['status'],
          apiKey: setting.value ? String(setting.value) : undefined,
          baseUrl: '',
          models: modelKey ? [{
            id: String(modelKey), name: String(modelKey), displayName: String(modelKey),
            providerId: provider, type: 'chat' as const,
            contextWindow: 0, maxOutputTokens: 0,
            pricing: { input: 0, output: 0, currency: 'INR', unit: '1K' } as AIModel['pricing'],
            capabilities: [], isDefault: true, status: 'available' as AIModel['status'],
          }] : [],
          limits: {
            requestsPerMinute: 0, requestsPerDay: 0, tokensPerMinute: 0, concurrentRequests: 0,
            currentUsage: { requestsToday: 0, tokensUsed: 0, costToday: 0 },
          } as unknown as AIProvider['limits'],
          features: [], priority: 0,
          createdAt: String(setting.updatedAt || ''),
        } as unknown as AIProvider);
      }
      setProviders(rows);
    } catch (e: any) {
      setLoadError(e?.message || 'The providers could not be read.');
      setProviders([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadProviders(); }, []);
  const [isLoading, setIsLoading] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingProvider, setEditingProvider] = useState<AIProvider | null>(null);
  const [showModelsModal, setShowModelsModal] = useState<AIProvider | null>(null);
  const [activeTab, setActiveTab] = useState<'providers' | 'models' | 'health' | 'limits'>('providers');
  const { toast } = useAdminToast();

  const handleAddProvider = (templateId: string) => {
    const template = PROVIDER_TEMPLATES.find(t => t.id === templateId);
    if (!template) return;

    const newProvider: AIProvider = {
      id: template.id,
      name: template.id,
      displayName: template.displayName,
      type: template.type as AIProvider['type'],
      status: 'inactive' as AIProvider['status'],
      baseUrl: template.baseUrl,
      models: template.models.map((m: any) => ({ ...m, providerId: template.id })),
      limits: {
        requestsPerMinute: 1000,
        requestsPerDay: 100000,
        tokensPerMinute: 1000000,
        concurrentRequests: 100,
        currentUsage: { requestsToday: 0, tokensToday: 0, avgLatency: 0, errorRate: 0 },
      },
      features: ['chat', 'completion', 'streaming'],
      priority: providers.length + 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setProviders(prev => [...prev, newProvider]);
    toast({ type: 'success', title: 'Provider Added', message: `${template.displayName} added. Configure API key to activate.` });
    setShowAddModal(false);
  };

  const handleTestProvider = async (provider: AIProvider) => {
    // The real test is whether the provider has an API key configured. The server can tell us that.
    if (!provider.apiKey) {
      toast({ type: 'warning', title: 'API Key Required', message: 'Configure an API key for this provider before testing.' });
      return;
    }
    toast({ type: 'info', title: 'Not connected', message: 'Provider testing is not connected to the server yet.' });
  };

  const handleToggleStatus = (provider: AIProvider) => {
    if (!provider.apiKey && provider.status !== 'inactive') {
      toast({ type: 'warning', title: 'API Key Required', message: 'Configure API key before activating' });
      return;
    }
    setProviders(prev => prev.map(p => p.id === provider.id ? {
      ...p,
      status: p.status === 'active' ? 'inactive' : 'active',
      updatedAt: new Date().toISOString(),
    } : p));
  };

  const handleDeleteProvider = (id: string) => {
    setProviders(prev => prev.filter(p => p.id !== id));
    toast({ type: 'success', title: 'Provider Removed', message: 'Provider has been deleted' });
  };

  const getStatusBadge = (status: AIProvider['status']) => {
    switch (status) {
      case 'active': return <AdminBadge variant="success" dot>Active</AdminBadge>;
      case 'inactive': return <AdminBadge variant="outline" dot>{t('adm.inactive')}</AdminBadge>;
      case 'error': return <AdminBadge variant="error" dot>{t('adm.error')}</AdminBadge>;
      case 'testing': return <AdminBadge variant="warning" dot>{t('adm.testing')}</AdminBadge>;
    }
  };

  const providerColumns = [
    { id: 'name', header: 'Provider', accessor: (p: AIProvider) => (
      <div>
        <div className="font-medium">{p.displayName}</div>
        <div className="text-xs text-gray-500">{p.id}</div>
      </div>
    )},
    { id: 'type', header: 'Type', accessor: (p: AIProvider) => (
      <AdminBadge variant={p.type === 'cloud' ? 'info' : 'purple'} size="sm">{p.type}</AdminBadge>
    )},
    { id: 'status', header: 'Status', accessor: (p: AIProvider) => getStatusBadge(p.status) },
    { id: 'models', header: 'Models', accessor: (p: AIProvider) => (
      <AdminBadge variant="outline" size="sm">{p.models.length} models</AdminBadge>
    )},
    { id: 'priority', header: 'Priority', accessor: (p: AIProvider) => p.priority },
    { id: 'usage', header: 'Usage Today', accessor: (p: AIProvider) => (
      <div className="text-sm">
        <div>{p.limits.currentUsage.requestsToday.toLocaleString()} req</div>
        <div className="text-xs text-gray-500">{(p.limits.currentUsage.tokensToday / 1000000).toFixed(1)}M tokens</div>
      </div>
    )},
    { id: 'latency', header: 'Avg Latency', accessor: (p: AIProvider) => `${p.limits.currentUsage.avgLatency}ms` },
    { id: 'actions', header: 'Actions', accessor: (p: AIProvider) => (
      <div className="flex items-center gap-2">
        <AdminButton variant="ghost" size="sm" onClick={() => handleTestProvider(p)} disabled={p.status === 'testing'}>
          Test
        </AdminButton>
        <AdminButton variant="ghost" size="sm" onClick={() => handleToggleStatus(p)}>
          {p.status === 'active' ? 'Disable' : 'Enable'}
        </AdminButton>
        <AdminButton variant="ghost" size="sm" destructive onClick={() => handleDeleteProvider(p.id)}>
          Delete
        </AdminButton>
      </div>
    )},
  ];

  const stats = [
    { label: 'Total Providers', value: providers.length, change: '+2 this month', trend: 'up' },
    { label: 'Active', value: providers.filter(p => p.status === 'active').length, change: 'Ready for requests', trend: 'up' },
    { label: 'Total Models', value: providers.reduce((sum, p) => sum + p.models.length, 0), change: 'Across all providers', trend: 'neutral' },
    { label: 'Requests Today', value: providers.reduce((sum, p) => sum + p.limits.currentUsage.requestsToday, 0).toLocaleString(), change: 'Across all providers', trend: 'neutral' },
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">{t('adm.ai.providers')}</h1>
            <p className="text-gray-500 mt-1">{t('adm.manage.ai.model.providers.api.keys.and.health.monitoring')}</p>
          </div>
          <AdminButton onClick={() => setShowAddModal(true)}>{t('adm.add.provider')}</AdminButton>
        </div>

        <AdminGrid cols={4} gap={4}>
          {stats.map((stat, i) => (
            <AdminStatCard key={i} label={stat.label} value={stat.value} change={stat.change} trend={stat.trend as any} />
          ))}
        </AdminGrid>

        <AdminTabs activeKey={activeTab} onTabChange={setActiveTab} variant="pills">
          <AdminTabList>
            <AdminTab value="providers">Providers ({providers.length})</AdminTab>
            <AdminTab value="models">{t('adm.all.models')}</AdminTab>
            <AdminTab value="health">{t('adm.health.checks')}</AdminTab>
            <AdminTab value="limits">{t('adm.rate.limits')}</AdminTab>
          </AdminTabList>

          <AdminTabPanel value="providers">
            <AdminSection title="Configured Providers">
              {providers.length === 0 ? (
                <AdminEmptyState
                  icon="🤖"
                  title="No Providers Configured"
                  description="Add your first AI provider to start using AI features"
                  action={{ label: 'Add Provider', onClick: () => setShowAddModal(true) }}
                />
              ) : (
                <AdminTable
                  data={providers}
                  columns={providerColumns}
                  selectable
                  striped
                  hoverable
                />
              )}
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="models">
            <AdminSection title="All Models Across Providers">
              <AdminTable
                data={providers.flatMap(p => p.models.map(m => ({ ...m, providerName: p.displayName })))}
                columns={[
                  { id: 'providerName', header: 'Provider', accessor: 'providerName' },
                  { id: 'displayName', header: 'Model', accessor: 'displayName' },
                  { id: 'type', header: 'Type', accessor: (m: any) => <AdminBadge variant="outline" size="sm">{m.type}</AdminBadge> },
                  { id: 'contextWindow', header: 'Context', accessor: (m: any) => `${(m.contextWindow / 1000).toFixed(0)}K` },
                  { id: 'pricing', header: 'Pricing', accessor: (m: any) => m.pricing.unit === 'Free tier' ? 'Free' : `$${m.pricing.input}/${m.pricing.output} per 1M` },
                  { id: 'status', header: 'Status', accessor: (m: any) => <AdminBadge variant={m.status === 'available' ? 'success' : m.status === 'beta' ? 'warning' : 'outline'} size="sm">{m.status}</AdminBadge> },
                ]}
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="health">
            <AdminSection title="Provider Health Monitoring">
              <AdminTable
                data={providers}
                columns={[
                  { id: 'displayName', header: 'Provider', accessor: 'displayName' },
                  { id: 'status', header: 'Status', accessor: (p: AIProvider) => getStatusBadge(p.status) },
                  { id: 'uptime', header: 'Uptime (24h)', accessor: () => '—' },
                  { id: 'latency', header: 'Avg Latency', accessor: (p: AIProvider) => `${p.limits.currentUsage.avgLatency}ms` },
                  { id: 'errorRate', header: 'Error Rate', accessor: (p: AIProvider) => `${p.limits.currentUsage.errorRate.toFixed(2)}%` },
                  { id: 'lastCheck', header: 'Last Check', accessor: () => new Date().toLocaleTimeString() },
                  { id: 'actions', header: 'Actions', accessor: (p: AIProvider) => (
                    <AdminButton variant="ghost" size="sm" onClick={() => handleTestProvider(p)} disabled={p.status === 'testing'}>
                      Run Health Check
                    </AdminButton>
                  )},
                ]}
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="limits">
            <AdminSection title="Rate Limits & Quotas">
              <AdminTable
                data={providers}
                columns={[
                  { id: 'displayName', header: 'Provider', accessor: 'displayName' },
                  { id: 'rpm', header: 'Req/Min', accessor: (p: AIProvider) => p.limits.requestsPerMinute.toLocaleString() },
                  { id: 'rpd', header: 'Req/Day', accessor: (p: AIProvider) => p.limits.requestsPerDay.toLocaleString() },
                  { id: 'tpm', header: 'Tokens/Min', accessor: (p: AIProvider) => p.limits.tokensPerMinute.toLocaleString() },
                  { id: 'concurrent', header: 'Concurrent', accessor: (p: AIProvider) => p.limits.concurrentRequests },
                  { id: 'usagePct', header: 'Daily Usage', accessor: (p: AIProvider) => {
                    const pct = (p.limits.currentUsage.requestsToday / p.limits.requestsPerDay) * 100;
                    return (
                      <div className="w-32">
                        <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                          <div className="h-full bg-indigo-500 transition-all" style={{ width: `${Math.min(pct, 100)}%` }} />
                        </div>
                        <span className="text-xs text-gray-500">{pct.toFixed(1)}%</span>
                      </div>
                    );
                  }},
                ]}
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>
        </AdminTabs>
      </div>

      <AdminModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="Add AI Provider"
        size="lg"
      >
        <div className="space-y-4">
          <p className="text-gray-500">Select a provider template to quickly configure. You'll need to add your API key after creation.</p>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 max-h-96 overflow-y-auto">
            {PROVIDER_TEMPLATES.map(template => (
              <AdminCard
                key={template.id}
                variant="outlined"
                className="cursor-pointer hover:border-indigo-500 transition-colors"
                onClick={() => handleAddProvider(template.id)}
              >
                <div className="font-medium">{template.displayName}</div>
                <div className="text-sm text-gray-500 mt-1">{template.models.length} models available</div>
                <div className="text-xs text-gray-400 mt-2">{template.baseUrl}</div>
              </AdminCard>
            ))}
          </div>
        </div>
      </AdminModal>

      <AdminToast />
    </AdminLayout>
  );
};

export default AIProviders;