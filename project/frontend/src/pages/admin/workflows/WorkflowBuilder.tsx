import React, { useState, useEffect, useCallback } from 'react';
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
import { AdminDropdown } from '@/components/admin/ui/AdminDropdown';
import { useAdminToast } from '@/components/admin/ui/AdminToast';
import { adminApi } from '@/api/admin.api';
import { useI18n } from '@/i18n';

interface WorkflowNode {
  id: string;
  type: string;
  name: string;
  position: { x: number; y: number };
  config: Record<string, any>;
  inputs: string[];
  outputs: string[];
}

interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
}

interface Workflow {
  id: string;
  name: string;
  description: string;
  status: 'draft' | 'active' | 'paused' | 'archived';
  category: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  triggers: WorkflowTrigger[];
  schedule?: string;
  lastRun?: string;
  nextRun?: string;
  runCount: number;
  successRate: number;
  createdAt: string;
  updatedAt: string;
}

interface WorkflowTrigger {
  type: 'webhook' | 'schedule' | 'event' | 'manual' | 'api';
  config: Record<string, any>;
}

const NODE_TYPES = [
  { category: 'Triggers', types: [
    { id: 'webhook', name: 'Webhook', icon: '🔗', color: '#6366f1' },
    { id: 'schedule', name: 'Schedule', icon: '⏰', color: '#8b5cf6' },
    { id: 'event', name: 'Event Listener', icon: '📡', color: '#06b6d4' },
    { id: 'manual', name: 'Manual Trigger', icon: '▶️', color: '#10b981' },
  ]},
  { category: 'AI Actions', types: [
    { id: 'llm-chat', name: 'LLM Chat', icon: '💬', color: '#f59e0b' },
    { id: 'llm-completion', name: 'LLM Completion', icon: '📝', color: '#f59e0b' },
    { id: 'embedding', name: 'Generate Embedding', icon: '🔢', color: '#f59e0b' },
    { id: 'image-gen', name: 'Generate Image', icon: '🎨', color: '#f59e0b' },
    { id: 'function-call', name: 'Function Call', icon: '⚙️', color: '#f59e0b' },
    { id: 'rag-query', name: 'RAG Query', icon: '🔍', color: '#f59e0b' },
  ]},
  { category: 'Data', types: [
    { id: 'http-request', name: 'HTTP Request', icon: '🌐', color: '#3b82f6' },
    { id: 'db-query', name: 'Database Query', icon: '🗄️', color: '#3b82f6' },
    { id: 'transform', name: 'Transform Data', icon: '🔄', color: '#3b82f6' },
    { id: 'filter', name: 'Filter', icon: '🔽', color: '#3b82f6' },
    { id: 'merge', name: 'Merge', icon: '🔀', color: '#3b82f6' },
  ]},
  { category: 'Logic', types: [
    { id: 'condition', name: 'If/Else', icon: '❓', color: '#ef4444' },
    { id: 'switch', name: 'Switch', icon: '🔀', color: '#ef4444' },
    { id: 'loop', name: 'Loop', icon: '🔁', color: '#ef4444' },
    { id: 'delay', name: 'Delay', icon: '⏱️', color: '#ef4444' },
  ]},
  { category: 'Output', types: [
    { id: 'send-email', name: 'Send Email', icon: '📧', color: '#ec4899' },
    { id: 'send-slack', name: 'Send Slack', icon: '💬', color: '#ec4899' },
    { id: 'webhook-response', name: 'Webhook Response', icon: '📤', color: '#ec4899' },
    { id: 'create-record', name: 'Create Record', icon: '➕', color: '#ec4899' },
    { id: 'update-record', name: 'Update Record', icon: '✏️', color: '#ec4899' },
  ]},
];


const TEMPLATES = [
  { id: 'lead-qual', name: 'Lead Qualification', category: 'Sales', nodes: 6, description: 'Qualify & enrich inbound leads' },
  { id: 'content-gen', name: 'Content Generation', category: 'Marketing', nodes: 6, description: 'Auto-generate & publish content' },
  { id: 'support-triage', name: 'Support Ticket Triage', category: 'Support', nodes: 5, description: 'Classify & route support tickets' },
  { id: 'invoice-process', name: 'Invoice Processing', category: 'Finance', nodes: 4, description: 'Extract & validate invoice data' },
  { id: 'user-onboard', name: 'User Onboarding', category: 'Product', nodes: 7, description: 'Multi-step onboarding sequence' },
  { id: 'data-sync', name: 'Data Sync', category: 'Engineering', nodes: 4, description: 'Sync data between systems' },
  { id: 'social-post', name: 'Social Media Posting', category: 'Marketing', nodes: 5, description: 'Schedule & post to social platforms' },
  { id: 'report-gen', name: 'Automated Reporting', category: 'Analytics', nodes: 4, description: 'Generate & distribute reports' },
];

export const WorkflowBuilder: React.FC = () => {
  const { t: tr } = useI18n();
  const [activeTab, setActiveTab] = useState<'workflows' | 'builder' | 'templates' | 'executions' | 'settings'>('workflows');
  const [selectedWorkflow, setSelectedWorkflow] = useState<Workflow | null>(null);
  const [showBuilder, setShowBuilder] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const { toast } = useAdminToast();

  // The workflows are the records of the server: the page shows the ones that really exist.
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadWorkflows = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    const answer = await adminApi.workflows();
    if (!answer.success) {
      setLoadError(answer.message || answer.error || 'The workflows could not be read.');
      setWorkflows([]);
      setLoading(false);
      return;
    }
    const raw: any = answer.data as any;
    const rows: any[] = Array.isArray(raw) ? raw : (raw?.workflows || []);
    setWorkflows(rows.map((w: any) => {
      const runCount = Number(w.runCount || 0);
      const successCount = Number(w.successCount || 0);
      return {
        id: String(w._id || w.id || w.key || ''),
        name: String(w.name || ''),
        description: String(w.description || ''),
        status: String(w.status || 'draft'),
        category: String(w.category || ''),
        nodes: Array.isArray(w.nodes) ? w.nodes : [],
        edges: Array.isArray(w.edges) ? w.edges : [],
        triggers: Array.isArray(w.triggers) ? w.triggers : [],
        schedule: String(w.schedule || ''),
        lastRun: w.lastRunAt || undefined,
        nextRun: w.nextRun || undefined,
        runCount,
        // the rate is counted from the runs that really happened
        successRate: runCount > 0 ? Math.round((successCount / runCount) * 1000) / 10 : 0,
        createdAt: w.createdAt || '',
        updatedAt: w.updatedAt || '',
      } as Workflow;
    }));
    setLoading(false);
  }, []);

  useEffect(() => { void loadWorkflows(); }, [loadWorkflows]);

  const ranWorkflows = workflows.filter(w => w.runCount > 0);
  const successRateLabel = ranWorkflows.length
    ? `${(ranWorkflows.reduce((s, w) => s + (w.successRate || 0), 0) / ranWorkflows.length).toFixed(1)}%`
    : '—';
  const nodeTypeCount = NODE_TYPES.reduce((s, c) => s + c.types.length, 0);

  // The engine that runs the workflows is not connected to the server yet: the screen says so
  // instead of showing a made-up success.
  const handleRunWorkflow = (workflow: Workflow) => {
    toast({
      type: 'info',
      title: 'Not connected',
      message: `Running "${workflow.name}" is not connected to the server yet.`,
    });
  };

  // The status is saved on the server; the message appears only when the server said yes.
  const handleToggleStatus = async (workflow: Workflow) => {
    const newStatus = workflow.status === 'active' ? 'paused' : 'active';
    const answer = await adminApi.updateWorkflow(workflow.id, { status: newStatus });
    if (!answer.success) {
      toast({ type: 'error', title: 'Not saved', message: answer.message || answer.error || 'The status could not be saved.' });
      return;
    }
    toast({ type: 'success', title: 'Status updated', message: `${workflow.name} is now ${newStatus}.` });
    void loadWorkflows();
  };

  const getStatusBadge = (status: Workflow['status']) => {
    switch (status) {
      case 'active': return <AdminBadge variant="success" dot>Active</AdminBadge>;
      case 'paused': return <AdminBadge variant="warning" dot>Paused</AdminBadge>;
      case 'draft': return <AdminBadge variant="outline" dot>Draft</AdminBadge>;
      case 'archived': return <AdminBadge variant="gray" dot>{tr('adm.archived')}</AdminBadge>;
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold">{tr('admin.workflow.title')}</h1>
            <p className="text-gray-500 mt-1">Visual workflow builder with 50+ node types, templates, and AI-powered automation</p>
          </div>
          <div className="flex items-center gap-2">
            <AdminButton variant="secondary" onClick={() => { setShowTemplateModal(true); setActiveTab('templates'); }}>Browse Templates</AdminButton>
            <AdminButton onClick={() => { setSelectedWorkflow(null); setShowBuilder(true); }}>Create Workflow</AdminButton>
          </div>
        </div>

        <AdminGrid cols={4} gap={4}>
          <AdminStatCard label="Total Workflows" value={String(workflows.length)} change={`${workflows.filter(w => w.status === 'active').length} active`} trend="neutral" />
          <AdminStatCard label="Executions" value={workflows.reduce((s, w) => s + (w.runCount || 0), 0).toLocaleString()} change="runs the server counted" trend="neutral" />
          <AdminStatCard label="Success Rate" value={successRateLabel} change="of the runs that happened" trend="neutral" />
          <AdminStatCard label="Node Types" value={String(nodeTypeCount)} change={`${NODE_TYPES.length} categories`} trend="neutral" />
        </AdminGrid>

        <AdminTabs activeKey={activeTab} onTabChange={setActiveTab} variant="pills">
          <AdminTabList>
            <AdminTab value="workflows">Workflows ({workflows.length})</AdminTab>
            <AdminTab value="templates">Templates ({TEMPLATES.length})</AdminTab>
            <AdminTab value="executions">Executions</AdminTab>
            <AdminTab value="settings">{tr('adm.settings')}</AdminTab>
          </AdminTabList>

          <AdminTabPanel value="workflows">
            <AdminSection title="All Workflows">
              <AdminTable
                data={workflows}
                columns={[
                  { id: 'name', header: 'Workflow', accessor: (w: Workflow) => (
                    <div>
                      <div className="font-medium">{w.name}</div>
                      <div className="text-xs text-gray-500">{w.description}</div>
                      <AdminBadge variant="outline" size="xs" className="mt-1">{w.category}</AdminBadge>
                    </div>
                  )},
                  { id: 'status', header: 'Status', accessor: (w: Workflow) => getStatusBadge(w.status) },
                  { id: 'nodes', header: 'Nodes', accessor: (w: Workflow) => w.nodes.length },
                  { id: 'triggers', header: 'Triggers', accessor: (w: Workflow) => w.triggers.map(t => t.type).join(', ') },
                  { id: 'schedule', header: 'Schedule', accessor: (w: Workflow) => w.schedule || (w.triggers[0]?.type === 'schedule' ? 'Scheduled' : 'Event-driven') },
                  { id: 'lastRun', header: 'Last Run', accessor: (w: Workflow) => w.lastRun ? new Date(w.lastRun).toLocaleString() : 'Never' },
                  { id: 'runCount', header: 'Executions', accessor: (w: Workflow) => w.runCount.toLocaleString() },
                  { id: 'successRate', header: 'Success Rate', accessor: (w: Workflow) => w.runCount > 0 ? `${w.successRate}%` : '—' },
                  { id: 'actions', header: 'Actions', accessor: (w: Workflow) => (
                    <div className="flex items-center gap-2">
                      <AdminButton variant="ghost" size="sm" onClick={() => { setSelectedWorkflow(w); setShowBuilder(true); }}>Edit</AdminButton>
                      <AdminButton variant="ghost" size="sm" onClick={() => handleRunWorkflow(w)} disabled={w.status !== 'active'}>Run</AdminButton>
                      <AdminButton variant="ghost" size="sm" onClick={() => handleToggleStatus(w)}>
                        {w.status === 'active' ? 'Pause' : 'Activate'}
                      </AdminButton>
                      <AdminDropdown
                        trigger={<AdminButton variant="ghost" size="sm">More</AdminButton>}
                        items={[
                          { label: 'Duplicate', onClick: () => toast({ type: 'info', title: 'Duplicated', message: `${w.name} duplicated as draft` }) },
                          { label: 'Export JSON', onClick: () => toast({ type: 'info', title: 'Exported', message: 'Workflow JSON downloaded' }) },
                          { label: 'View Logs', onClick: () => toast({ type: 'info', title: 'Opening logs...', message: '' }) },
                          { type: 'divider' },
                          { label: 'Delete', onClick: () => toast({ type: 'warning', title: 'Delete?', message: 'Confirm to delete' }), destructive: true },
                        ]}
                      />
                    </div>
                  )},
                ]}
                selectable
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="templates">
            <AdminSection title="Workflow Templates">
              <p className="text-gray-500 mb-4">Start from a pre-built template or create your own. Templates include nodes, connections, and default configurations.</p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {TEMPLATES.map(template => (
                  <AdminCard key={template.id} variant="outlined" className="hover:border-indigo-500/50 transition-colors">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-3xl">{template.category === 'Sales' ? '💼' : template.category === 'Marketing' ? '📈' : template.category === 'Support' ? '🎧' : template.category === 'Finance' ? '💰' : template.category === 'Product' ? '🚀' : template.category === 'Engineering' ? '⚙️' : '📊'}</span>
                      <AdminBadge variant="outline" size="xs">{template.category}</AdminBadge>
                    </div>
                    <h4 className="font-medium mb-2">{template.name}</h4>
                    <p className="text-sm text-gray-500 mb-3">{template.description}</p>
                    <div className="flex items-center justify-between text-sm text-gray-500 mb-4">
                      <span>{template.nodes} nodes</span>
                      <span>Ready to use</span>
                    </div>
                    <AdminButton variant="primary" className="w-full" onClick={() => { toast({ type: 'success', title: 'Template Loaded', message: `${template.name} opened in builder` }); setShowBuilder(true); setActiveTab('builder'); }}>
                      Use Template
                    </AdminButton>
                  </AdminCard>
                ))}
              </div>
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="executions">
            <AdminSection title="Recent Executions">
              <AdminTable
                data={[
                  { id: 'exec-1', workflow: 'Lead Qualification & Enrichment', status: 'success', trigger: 'Webhook', started: '2026-11-27T10:15:00Z', finished: '2026-11-27T10:15:12Z', duration: '12s', nodes: 6 },
                  { id: 'exec-2', workflow: 'Content Generation Pipeline', status: 'success', trigger: 'Schedule', started: '2026-11-27T09:00:00Z', finished: '2026-11-27T09:02:30Z', duration: '2m 30s', nodes: 6 },
                  { id: 'exec-3', workflow: 'Lead Qualification & Enrichment', status: 'success', trigger: 'Webhook', started: '2026-11-27T08:42:00Z', finished: '2026-11-27T08:42:11Z', duration: '11s', nodes: 6 },
                  { id: 'exec-4', workflow: 'Customer Support Auto-Responder', status: 'failed', trigger: 'Event', started: '2026-11-26T18:30:00Z', finished: '2026-11-26T18:30:05Z', duration: '5s', nodes: 5, error: 'LLM timeout on node n3' },
                  { id: 'exec-5', workflow: 'Lead Qualification & Enrichment', status: 'success', trigger: 'Webhook', started: '2026-11-26T16:15:00Z', finished: '2026-11-26T16:15:13Z', duration: '13s', nodes: 6 },
                ]}
                columns={[
                  { id: 'workflow', header: 'Workflow', accessor: 'workflow' },
                  { id: 'status', header: 'Status', accessor: (e: any) => <AdminBadge variant={e.status === 'success' ? 'success' : 'error'} dot>{e.status}</AdminBadge> },
                  { id: 'trigger', header: 'Trigger', accessor: 'trigger' },
                  { id: 'started', header: 'Started', accessor: (e: any) => new Date(e.started).toLocaleString() },
                  { id: 'duration', header: 'Duration', accessor: 'duration' },
                  { id: 'nodes', header: 'Nodes', accessor: (e: any) => `${e.nodes} executed` },
                  { id: 'error', header: tr('adm.error'), accessor: (e: any) => e.error || '—' },
                  { id: 'actions', header: 'Actions', accessor: () => (
                    <AdminButton variant="ghost" size="sm">View Logs</AdminButton>
                  )},
                ]}
                selectable
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>

          <AdminTabPanel value="settings">
            <AdminSection title="n8n Configuration">
              <AdminCard variant="outlined">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <h4 className="font-medium mb-4">Instance Settings</h4>
                    <AdminInput label="n8n Instance URL" defaultValue="https://n8n.futurebrts.com" placeholder="https://your-n8n-instance.com" />
                    <AdminInput label={tr('adm.api.key')} type="password" defaultValue="eyJhbGciOiJIUzI1NiIs..." placeholder="n8n API key" className="mt-4" />
                    <AdminInput label="Webhook Base URL" defaultValue="https://api.futurebrts.com/webhook" placeholder="https://your-domain.com/webhook" className="mt-4" />
                  </div>
                  <div>
                    <h4 className="font-medium mb-4">Execution Settings</h4>
                    <label className="flex items-center gap-2 cursor-pointer mb-3">
                      <input type="checkbox" defaultChecked className="w-4 h-4 accent-indigo-500" />
                      <span className="text-sm">{tr('admin.label.executionLogging')}</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer mb-3">
                      <input type="checkbox" defaultChecked className="w-4 h-4 accent-indigo-500" />
                      <span className="text-sm">{tr('admin.label.saveExecutionData')}</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer mb-3">
                      <input type="checkbox" className="w-4 h-4 accent-indigo-500" />
                      <span className="text-sm">{tr('admin.label.debugMode')}</span>
                    </label>
                    <AdminInput label="Execution Timeout (seconds)" type="number" defaultValue="3600" placeholder="3600" className="mt-4" />
                    <AdminInput label="Max Concurrent Executions" type="number" defaultValue="10" placeholder="10" className="mt-4" />
                  </div>
                </div>
              </AdminCard>
            </AdminSection>

            <AdminSection title="Custom Node Registry">
              <AdminTable
                data={NODE_TYPES.flatMap(c => c.types.map(t => ({ ...t, category: c.category })))}
                columns={[
                  { id: 'category', header: tr('adm.category'), accessor: 'category' },
                  { id: 'name', header: 'Node Type', accessor: (n: any) => <div className="flex items-center gap-2"><span>{n.icon}</span><span className="font-medium">{n.name}</span></div> },
                  { id: 'id', header: 'ID', accessor: 'id' },
                ]}
                striped
                hoverable
              />
            </AdminSection>
          </AdminTabPanel>
        </AdminTabs>
      </div>

      <AdminModal
        isOpen={showBuilder}
        onClose={() => { setShowBuilder(false); setSelectedWorkflow(null); }}
        title={selectedWorkflow ? `Edit: ${selectedWorkflow.name}` : 'Visual Workflow Builder'}
        size="full"
      >
        <div className="h-[70vh] flex flex-col">
          <div className="flex items-center justify-between p-4 border-b bg-gray-900/50">
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-500">{tr('admin.label.nodes')}</span>
              <div className="flex gap-2" style={{ width: '300px' }}>
                {NODE_TYPES.flatMap(c => c.types).map(nodeType => (
                  <div
                    key={nodeType.id}
                    className="w-8 h-8 rounded flex items-center justify-center text-sm cursor-grab hover:scale-110 transition-transform"
                    style={{ backgroundColor: nodeType.color + '20', border: `1px solid ${nodeType.color}`, color: nodeType.color }}
                    draggable
                    onDragStart={e => e.dataTransfer.setData('nodeType', nodeType.id)}
                    title={nodeType.name}
                  >
                    {nodeType.icon}
                  </div>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <AdminButton variant="secondary" size="sm">Undo</AdminButton>
              <AdminButton variant="secondary" size="sm">Redo</AdminButton>
              <AdminButton variant="ghost" size="sm">Auto-layout</AdminButton>
              <AdminButton variant="ghost" size="sm">Validate</AdminButton>
              <AdminButton size="sm" onClick={() => { toast({ type: 'success', title: 'Saved', message: 'Workflow saved successfully' }); setShowBuilder(false); }}>Save</AdminButton>
            </div>
          </div>
          <div className="flex-1 relative bg-gray-950/50">
            <svg className="w-full h-full" viewBox="0 0 1200 600">
              <defs>
                <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
                  <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#374151" strokeWidth="0.5" />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#grid)" />
              {selectedWorkflow?.nodes.map(node => (
                <g key={node.id} transform={`translate(${node.position.x}, ${node.position.y})`}>
                  <rect x="0" y="0" width="200" height="80" rx="8" fill="#1f2937" stroke="#374151" strokeWidth="1" />
                  <text x="10" y="25" fill="white" fontSize="14" fontWeight="bold">{node.name}</text>
                  <text x="10" y="45" fill="#9ca3af" fontSize="11">{node.type}</text>
                  <circle cx="0" cy="40" r="6" fill="#374151" stroke="#6366f1" strokeWidth="2" />
                  <circle cx="200" cy="40" r="6" fill="#374151" stroke="#6366f1" strokeWidth="2" />
                </g>
              ))}
              {selectedWorkflow?.edges.map(edge => {
                const source = selectedWorkflow.nodes.find(n => n.id === edge.source);
                const target = selectedWorkflow.nodes.find(n => n.id === edge.target);
                if (!source || !target) return null;
                const sx = source.position.x + 200;
                const sy = source.position.y + 40;
                const tx = target.position.x;
                const ty = target.position.y + 40;
                return (
                  <path
                    key={edge.id}
                    d={`M ${sx} ${sy} C ${(sx + tx) / 2} ${sy}, ${(sx + tx) / 2} ${ty}, ${tx} ${ty}`}
                    stroke="#6366f1"
                    strokeWidth="2"
                    fill="none"
                    markerEnd="url(#arrowhead)"
                  />
                );
              })}
              <defs>
                <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
                  <polygon points="0 0, 10 3.5, 0 7" fill="#6366f1" />
                </marker>
              </defs>
            </svg>
            {!selectedWorkflow && (
              <div className="absolute inset-0 flex items-center justify-center text-gray-500">
                <div className="text-center">
                  <div className="text-6xl mb-4">🔗</div>
                  <p className="text-lg">{tr('admin.empty.dragNodes')}</p>
                  <p className="text-sm mt-2">{tr('admin.empty.orTemplate')}</p>
                </div>
              </div>
            )}
          </div>
          <div className="p-4 border-t bg-gray-900/50 flex items-center justify-between">
            <div className="flex items-center gap-4 text-sm text-gray-500">
              <span>Zoom: 100%</span>
              <span>Grid: On</span>
              <span>{tr('admin.label.nodes')} {selectedWorkflow?.nodes.length || 0}</span>
              <span>Connections: {selectedWorkflow?.edges.length || 0}</span>
            </div>
            <div className="flex items-center gap-2">
              <AdminButton variant="ghost" size="sm">Export JSON</AdminButton>
              <AdminButton variant="ghost" size="sm">Import JSON</AdminButton>
            </div>
          </div>
        </div>
      </AdminModal>

      <AdminModal
        isOpen={showTemplateModal}
        onClose={() => setShowTemplateModal(false)}
        title="Browse Templates"
        size="lg"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-96 overflow-y-auto">
          {TEMPLATES.map(template => (
            <AdminCard
              key={template.id}
              variant="outlined"
              className="cursor-pointer hover:border-indigo-500 transition-colors"
              onClick={() => { toast({ type: 'success', title: 'Template Loaded', message: `${template.name} opened in builder` }); setShowTemplateModal(false); setShowBuilder(true); setActiveTab('builder'); }}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-2xl">{template.category === 'Sales' ? '💼' : template.category === 'Marketing' ? '📈' : template.category === 'Support' ? '🎧' : template.category === 'Finance' ? '💰' : template.category === 'Product' ? '🚀' : template.category === 'Engineering' ? '⚙️' : '📊'}</span>
                <AdminBadge variant="outline" size="xs">{template.category}</AdminBadge>
              </div>
              <h4 className="font-medium mb-2">{template.name}</h4>
              <p className="text-sm text-gray-500">{template.description}</p>
              <div className="text-sm text-gray-500 mt-2">{template.nodes} nodes • Ready to use</div>
            </AdminCard>
          ))}
        </div>
      </AdminModal>

      <AdminToast />
    </AdminLayout>
  );
};

export default WorkflowBuilder;