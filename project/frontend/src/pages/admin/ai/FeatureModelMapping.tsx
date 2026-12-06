import React, { useState, useEffect, useCallback } from 'react';
import { AdminLayout, AdminSection, AdminGrid, AdminStatCard, AdminEmptyState } from '@/components/admin/layout';
import { AdminButton } from '@/components/admin/ui/AdminButton';
import { AdminCard } from '@/components/admin/ui/AdminCard';
import { AdminBadge } from '@/components/admin/ui/AdminBadge';
import { AdminTable } from '@/components/admin/ui/AdminTable';
import { AdminModal } from '@/components/admin/ui/AdminModal';
import { AdminInput } from '@/components/admin/ui/AdminInput';
import { AdminSelect } from '@/components/admin/ui/AdminSelect';
import { AdminTabs, AdminTabList, AdminTab, AdminTabPanel } from '@/components/admin/ui/AdminTabs';
import { AdminToast, useToast } from '@/components/admin/ui/AdminToast';
import { AdminTooltip } from '@/components/admin/ui/AdminTooltip';
import { useAdminToast } from '@/components/admin/ui/AdminToast';
import { adminApi } from '@/api/admin.api';
import { useI18n } from '@/i18n';

interface FeatureModelMapping {
  featureId: string;
  featureName: string;
  featureDescription: string;
  category: string;
  primaryModel: ModelAssignment;
  secondaryModel: ModelAssignment | null;
  fallbackModel: ModelAssignment | null;
  validationRules: ValidationRule[];
  enabled: boolean;
}

interface ModelAssignment {
  providerId: string;
  providerName: string;
  modelId: string;
  modelName: string;
  confidence: number;
  config?: Record<string, any>;
}

interface ValidationRule {
  type: 'confidence' | 'latency' | 'cost' | 'content' | 'schema';
  threshold: number;
  operator: 'gt' | 'lt' | 'gte' | 'lte' | 'eq';
  action: 'fallback' | 'reject' | 'retry' | 'escalate';
}

const FEATURES = [
  {
    featureId: 'chat-completion',
    featureName: 'Chat Completion',
    featureDescription: 'General purpose chat and conversation',
    category: 'Core AI',
  },
  {
    featureId: 'code-generation',
    featureName: 'Code Generation',
    featureDescription: 'Generate, complete, and explain code',
    category: 'Developer Tools',
  },
  {
    featureId: 'reasoning',
    featureName: 'Complex Reasoning',
    featureDescription: 'Multi-step reasoning and problem solving',
    category: 'Core AI',
  },
  {
    featureId: 'embedding',
    featureName: 'Text Embeddings',
    featureDescription: 'Vector embeddings for search and RAG',
    category: 'Vector Search',
  },
  {
    featureId: 'image-generation',
    featureName: 'Image Generation',
    featureDescription: 'Generate images from text prompts',
    category: 'Multimodal',
  },
  {
    featureId: 'image-analysis',
    featureName: 'Image Analysis',
    featureDescription: 'Analyze and describe images',
    category: 'Multimodal',
  },
  {
    featureId: 'audio-transcription',
    featureName: 'Audio Transcription',
    featureDescription: 'Speech to text conversion',
    category: 'Audio',
  },
  {
    featureId: 'text-to-speech',
    featureName: 'Text to Speech',
    featureDescription: 'Generate speech from text',
    category: 'Audio',
  },
  {
    featureId: 'content-moderation',
    featureName: 'Content Moderation',
    featureDescription: 'Detect harmful or inappropriate content',
    category: 'Safety',
  },
  {
    featureId: 'sql-generation',
    featureName: 'SQL Generation',
    featureDescription: 'Natural language to SQL queries',
    category: 'Data & Analytics',
  },
  {
    featureId: 'summarization',
    featureName: 'Summarization',
    featureDescription: 'Summarize long documents and conversations',
    category: 'NLP',
  },
  {
    featureId: 'translation',
    featureName: 'Translation',
    featureDescription: 'Multi-language translation',
    category: 'NLP',
  },
  {
    featureId: 'sentiment-analysis',
    featureName: 'Sentiment Analysis',
    featureDescription: 'Analyze sentiment and emotion in text',
    category: 'NLP',
  },
  {
    featureId: 'entity-extraction',
    featureName: 'Entity Extraction',
    featureDescription: 'Extract named entities from text',
    category: 'NLP',
  },
  {
    featureId: 'function-calling',
    featureName: 'Function Calling',
    featureDescription: 'Structured function/tool calling',
    category: 'Developer Tools',
  },
  {
    featureId: 'rag-retrieval',
    featureName: 'RAG Retrieval',
    featureDescription: 'Retrieval augmented generation',
    category: 'Vector Search',
  },
  {
    featureId: 'agent-planning',
    featureName: 'Agent Planning',
    featureDescription: 'Autonomous agent task planning',
    category: 'Agents',
  },
  {
    featureId: 'web-search',
    featureName: 'Web Search',
    featureDescription: 'Real-time web search and citations',
    category: 'Tools',
  },
];

export const FeatureModelMapping: React.FC = () => {
  const { t } = useI18n();
  // The providers are the ones the server really has: nothing is shown that was not set up.
  const [providers, setProviders] = useState<any[]>([]);
  useEffect(() => {
    let alive = true;
    fetch('/api/admin/ai/settings', { headers: { Authorization: `Bearer ${localStorage.getItem('fbrts_token') || ''}` } })
      .then((r) => r.json())
      .then((res: any) => {
        if (!alive) return;
        // only the providers the AI can use now (switched on and with a key), with the models the server uses
        const modelsOf = (id: string): string[] => {
          if (id === 'NVIDIA') return Array.from(new Set(Object.values(res?.nvidiaModels || {}).flatMap((t: any) => t?.pool || [])));
          if (id === 'GROQ') return res?.groqModels || [];
          return [];
        };
        const rows = (res?.providers || []).filter((p: any) => p.usable).map((p: any) => ({
          id: String(p.provider).toLowerCase(),
          name: p.label,
          displayName: p.label,
          models: modelsOf(p.provider).map((m: string) => ({ id: m, displayName: m })),
        }));
        setProviders(rows);
      })
      .catch(() => { if (alive) setProviders([]); });
    return () => { alive = false; };
  }, []);
  // The mapping of the features to the models is a configuration of the platform: it is read from
  // the server and saved on the server. A feature that has no mapping says "not configured".
  const [mappings, setMappings] = useState<FeatureModelMapping[]>([]);
  const [editingFeature, setEditingFeature] = useState<FeatureModelMapping | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const { toast } = useAdminToast();

  const loadMappings = useCallback(async () => {
    const answer = await adminApi.featureModelMappings();
    if (!answer.success) {
      setMappings([]);
      return;
    }
    const raw: any = answer.data as any;
    const rows: any[] = Array.isArray(raw) ? raw : (raw?.mappings || []);
    // the features are the catalogue of the product; the models of each one come from the server
    setMappings(FEATURES.map((f) => {
      const saved = rows.find((m: any) => String(m.featureId) === f.featureId);
      return {
        featureId: f.featureId,
        featureName: f.featureName,
        featureDescription: f.featureDescription,
        category: f.category,
        primaryModel: saved?.primaryModel || null,
        secondaryModel: saved?.secondaryModel || null,
        fallbackModel: saved?.fallbackModel || null,
        validationRules: Array.isArray(saved?.validationRules) ? saved.validationRules : [],
        enabled: saved ? saved.enabled !== false : false,
      } as FeatureModelMapping;
    }));
  }, []);

  useEffect(() => { void loadMappings(); }, [loadMappings]);

  const categories = ['all', ...new Set(mappings.map(m => m.category))];

  // The mapping is saved on the server; the message appears only when the server said yes.
  const handleSaveMapping = async (mapping: FeatureModelMapping) => {
    const answer = await adminApi.updateFeatureModelMapping({
      featureId: mapping.featureId,
      primaryModel: mapping.primaryModel,
      secondaryModel: mapping.secondaryModel,
      fallbackModel: mapping.fallbackModel,
      validationRules: mapping.validationRules,
      enabled: mapping.enabled,
    });
    if (!answer.success) {
      toast({ type: 'error', title: 'Not saved', message: answer.message || answer.error || 'The mapping could not be saved.' });
      return;
    }
    toast({ type: 'success', title: 'Mapping saved', message: `${mapping.featureName} now uses the model you chose.` });
    setShowModal(false);
    setEditingFeature(null);
    void loadMappings();
  };

  // The test sends a real call to the provider of the feature. The server has no test route for
  // it yet, so the screen says that instead of showing a made-up result.
  const handleTestMapping = (mapping: FeatureModelMapping) => {
    toast({
      type: 'info',
      title: 'Not connected',
      message: `The test of "${mapping.featureName}" is not connected to the server yet.`,
    });
  };

  const getModelDisplay = (model: ModelAssignment | null) => {
    if (!model) return <span className="text-gray-400">{t('adm.not.configured')}</span>;
    return (
      <div>
        <div className="font-medium">{model.modelName}</div>
        <div className="text-xs text-gray-500">{model.providerName} • Confidence: {(model.confidence * 100).toFixed(0)}%</div>
      </div>
    );
  };

  const filteredMappings = activeCategory === 'all'
    ? mappings
    : mappings.filter(m => m.category === activeCategory);

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">{t('admin.featureModel.title')}</h1>
            <p className="text-gray-500 mt-1">{t('adm.configure.primary.secondary.and.fallback.models.for.each.ai.featur')}</p>
            <p data-testid="feature-mapping-note" className="text-amber-500 text-xs mt-2">
              The mapping is saved for each feature. The AI calls follow the provider order and the NVIDIA task models of the AI engine page.
            </p>
          </div>
        </div>

        <AdminGrid cols={4} gap={4}>
          <AdminStatCard label="Total Features" value={mappings.length} change="AI capabilities" trend="neutral" />
          <AdminStatCard label="With Fallback" value={mappings.filter(m => m.fallbackModel).length} change="Resilience configured" trend="up" />
          <AdminStatCard label="With Secondary" value={mappings.filter(m => m.secondaryModel).length} change="Redundancy enabled" trend="up" />
          <AdminStatCard label="{t('admin.label.validationRules')}" value={mappings.reduce((sum, m) => sum + m.validationRules.length, 0)} change="Quality gates" trend="neutral" />
        </AdminGrid>

        <AdminSection title="Model Assignments">
          <div className="mb-4 flex gap-4 flex-wrap">
            {categories.map(cat => (
              <AdminButton
                key={cat}
                variant={activeCategory === cat ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setActiveCategory(cat)}
              >
                {cat === 'all' ? 'All' : cat}
              </AdminButton>
            ))}
          </div>

          <AdminTable
            data={filteredMappings}
            columns={[
              { id: 'featureName', header: 'Feature', accessor: (m: FeatureModelMapping) => (
                <div>
                  <div className="font-medium">{m.featureName}</div>
                  <div className="text-xs text-gray-500">{m.featureDescription}</div>
                  <AdminBadge variant="outline" size="xs" className="mt-1">{m.category}</AdminBadge>
                </div>
              )},
              { id: 'primary', header: 'Primary Model', accessor: (m: FeatureModelMapping) => getModelDisplay(m.primaryModel) },
              { id: 'secondary', header: 'Secondary Model', accessor: (m: FeatureModelMapping) => getModelDisplay(m.secondaryModel) },
              { id: 'fallback', header: 'Fallback Model', accessor: (m: FeatureModelMapping) => getModelDisplay(m.fallbackModel) },
              { id: 'validation', header: t('admin.label.validationRules'), accessor: (m: FeatureModelMapping) => (
                <div className="flex flex-wrap gap-1">
                  {m.validationRules.map((rule, i) => (
                    <AdminBadge key={i} variant="outline" size="xs">
                      {rule.type}: {rule.operator} {rule.threshold} → {rule.action}
                    </AdminBadge>
                  ))}
                </div>
              )},
              { id: 'enabled', header: 'Status', accessor: (m: FeatureModelMapping) => (
                <AdminBadge variant={m.enabled ? 'success' : 'outline'} dot>
                  {m.enabled ? 'Enabled' : 'Disabled'}
                </AdminBadge>
              )},
              { id: 'actions', header: 'Actions', accessor: (m: FeatureModelMapping) => (
                <div className="flex items-center gap-2">
                  <AdminButton variant="ghost" size="sm" onClick={() => { setEditingFeature(m); setShowModal(true); }}>
                    Edit
                  </AdminButton>
                  <AdminButton variant="ghost" size="sm" onClick={() => handleTestMapping(m)}>
                    Test
                  </AdminButton>
                </div>
              )},
            ]}
            selectable
            striped
            hoverable
          />
        </AdminSection>

        <AdminSection title={t('adm.pipeline.configuration')}>
          <AdminCard variant="outlined">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <h4 className="font-medium mb-3">{t('adm.layer.1.intent.classification')}</h4>
                <AdminSelect
                  placeholder="Select classifier model"
                  options={providers.flatMap(p => p.models.map((m: any) => ({ value: `${p.id}:${m.id}`, label: `${p.name} - ${m.id}` })))}
                />
              </div>
              <div>
                <h4 className="font-medium mb-3">{t('adm.layer.2.parameter.validation')}</h4>
                <AdminSelect
                  placeholder="Select validator model"
                  options={providers.flatMap(p => p.models.map((m: any) => ({ value: `${p.id}:${m.id}`, label: `${p.name} - ${m.id}` })))}
                />
              </div>
              <div>
                <h4 className="font-medium mb-3">{t('adm.layer.3.confidence.evaluation')}</h4>
                <AdminInput
                  type="number"
                  placeholder="Min confidence threshold (0-1)"
                  defaultValue="0.8"
                />
              </div>
            </div>
          </AdminCard>
        </AdminSection>
      </div>

      <AdminModal
        isOpen={showModal}
        onClose={() => { setShowModal(false); setEditingFeature(null); }}
        title={editingFeature ? `Edit: ${editingFeature.featureName}` : 'Configure Model Mapping'}
        size="lg"
      >
        {editingFeature && (
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium mb-1">{t('admin.label.primaryModel')}</label>
              <div className="grid grid-cols-2 gap-4">
                <AdminSelect
                  placeholder="Select Provider"
                  options={providers.map(p => ({ value: p.id, label: p.name }))}
                  defaultValue={editingFeature.primaryModel.providerId}
                  onChange={(e) => setEditingFeature(prev => prev ? { ...prev, primaryModel: { ...prev.primaryModel, providerId: e.target.value, providerName: providers.find(p => p.id === e.target.value)?.name || '' } } : null)}
                />
                <AdminSelect
                  placeholder="Select Model"
                  options={providers.find(p => p.id === editingFeature.primaryModel.providerId)?.models.map((m: any) => ({ value: String(m?.id ?? m), label: String(m?.displayName ?? m?.id ?? m) })) || []}
                  defaultValue={editingFeature.primaryModel.modelId}
                  onChange={(e) => setEditingFeature(prev => prev ? { ...prev, primaryModel: { ...prev.primaryModel, modelId: e.target.value, modelName: e.target.value } } : null)}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">{t('admin.label.secondaryModel')}</label>
              <div className="grid grid-cols-2 gap-4">
                <AdminSelect
                  placeholder="Select Provider"
                  options={[{ value: '', label: 'None' }, ...providers.map(p => ({ value: p.id, label: p.name }))]}
                  defaultValue={editingFeature.secondaryModel?.providerId || ''}
                  onChange={(e) => setEditingFeature(prev => prev ? {
                    ...prev,
                    secondaryModel: e.target.value ? {
                      providerId: e.target.value,
                      providerName: providers.find(p => p.id === e.target.value)?.name || '',
                      modelId: providers.find(p => p.id === e.target.value)?.models[0]?.id || '',
                      modelName: providers.find(p => p.id === e.target.value)?.models[0]?.id || '',
                      confidence: 0.85,
                    } : null
                  } : null)}
                />
                <AdminSelect
                  placeholder="Select Model"
                  options={editingFeature.secondaryModel?.providerId
                    ? providers.find(p => p.id === editingFeature.secondaryModel?.providerId)?.models.map((m: any) => ({ value: String(m?.id ?? m), label: String(m?.displayName ?? m?.id ?? m) })) || []
                    : []}
                  defaultValue={editingFeature.secondaryModel?.modelId || ''}
                  onChange={(e) => setEditingFeature(prev => prev ? {
                    ...prev,
                    secondaryModel: prev.secondaryModel ? { ...prev.secondaryModel, modelId: e.target.value, modelName: e.target.value } : null
                  } : null)}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">{t('admin.label.fallbackModel')}</label>
              <div className="grid grid-cols-2 gap-4">
                <AdminSelect
                  placeholder="Select Provider"
                  options={[{ value: '', label: 'None' }, ...providers.map(p => ({ value: p.id, label: p.name }))]}
                  defaultValue={editingFeature.fallbackModel?.providerId || ''}
                  onChange={(e) => setEditingFeature(prev => prev ? {
                    ...prev,
                    fallbackModel: e.target.value ? {
                      providerId: e.target.value,
                      providerName: providers.find(p => p.id === e.target.value)?.name || '',
                      modelId: providers.find(p => p.id === e.target.value)?.models[0]?.id || '',
                      modelName: providers.find(p => p.id === e.target.value)?.models[0]?.id || '',
                      confidence: 0.75,
                    } : null
                  } : null)}
                />
                <AdminSelect
                  placeholder="Select Model"
                  options={editingFeature.fallbackModel?.providerId
                    ? providers.find(p => p.id === editingFeature.fallbackModel?.providerId)?.models.map((m: any) => ({ value: String(m?.id ?? m), label: String(m?.displayName ?? m?.id ?? m) })) || []
                    : []}
                  defaultValue={editingFeature.fallbackModel?.modelId || ''}
                  onChange={(e) => setEditingFeature(prev => prev ? {
                    ...prev,
                    fallbackModel: prev.fallbackModel ? { ...prev.fallbackModel, modelId: e.target.value, modelName: e.target.value } : null
                  } : null)}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">{t('admin.label.validationRules')}</label>
              <div className="space-y-2">
                {editingFeature.validationRules.map((rule, i) => (
                  <div key={i} className="flex items-center gap-4 p-3 bg-gray-50 rounded-lg">
                    <AdminSelect
                      options={[
                        { value: 'confidence', label: 'Confidence' },
                        { value: 'latency', label: 'Latency (ms)' },
                        { value: 'cost', label: 'Cost' },
                        { value: 'content', label: 'Content Quality' },
                        { value: 'schema', label: 'Schema Validation' },
                      ]}
                      defaultValue={rule.type}
                      onChange={(e) => setEditingFeature(prev => prev ? {
                        ...prev,
                        validationRules: prev.validationRules.map((r, idx) => idx === i ? { ...r, type: e.target.value as any } : r)
                      } : null)}
                      className="w-32"
                    />
                    <AdminSelect
                      options={[
                        { value: 'gt', label: '>' },
                        { value: 'lt', label: '<' },
                        { value: 'gte', label: '>=' },
                        { value: 'lte', label: '<=' },
                        { value: 'eq', label: '==' },
                      ]}
                      defaultValue={rule.operator}
                      onChange={(e) => setEditingFeature(prev => prev ? {
                        ...prev,
                        validationRules: prev.validationRules.map((r, idx) => idx === i ? { ...r, operator: e.target.value as any } : r)
                      } : null)}
                      className="w-20"
                    />
                    <AdminInput
                      type="number"
                      step="0.01"
                      defaultValue={rule.threshold.toString()}
                      onChange={(e) => setEditingFeature(prev => prev ? {
                        ...prev,
                        validationRules: prev.validationRules.map((r, idx) => idx === i ? { ...r, threshold: parseFloat(e.target.value) } : r)
                      } : null)}
                      className="w-24"
                    />
                    <AdminSelect
                      options={[
                        { value: 'fallback', label: 'Fallback' },
                        { value: 'reject', label: 'Reject' },
                        { value: 'retry', label: 'Retry' },
                        { value: 'escalate', label: 'Escalate' },
                      ]}
                      defaultValue={rule.action}
                      onChange={(e) => setEditingFeature(prev => prev ? {
                        ...prev,
                        validationRules: prev.validationRules.map((r, idx) => idx === i ? { ...r, action: e.target.value as any } : r)
                      } : null)}
                      className="w-28"
                    />
                    <AdminButton variant="ghost" size="sm" destructive onClick={() => setEditingFeature(prev => prev ? {
                      ...prev,
                      validationRules: prev.validationRules.filter((_, idx) => idx !== i)
                    } : null)}>
                      Remove
                    </AdminButton>
                  </div>
                ))}
                <AdminButton variant="outline" size="sm" onClick={() => setEditingFeature(prev => prev ? {
                  ...prev,
                  validationRules: [...prev.validationRules, { type: 'confidence', threshold: 0.8, operator: 'gte', action: 'fallback' }]
                } : null)}>
                  + Add Rule
                </AdminButton>
              </div>
            </div>

            <div className="flex justify-end gap-4 pt-4 border-t">
              <AdminButton variant="secondary" onClick={() => { setShowModal(false); setEditingFeature(null); }}>Cancel</AdminButton>
              <AdminButton onClick={() => handleSaveMapping(editingFeature!)}>{t('adm.save.mapping')}</AdminButton>
            </div>
          </div>
        )}
      </AdminModal>

      <AdminToast />
    </AdminLayout>
  );
};

export default FeatureModelMapping;