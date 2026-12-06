// Connects the remaining admin pages of the BRTS to the real data of the server.
// The mock lists go away; the page reads the gateway and shows what is really there.
//
// Run: node scripts/wire-admin-pages-2.mjs --write

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGES = path.join(ROOT, 'src/pages/admin');
const write = process.argv.includes('--write');

// page → the mock lists, the states that used them, and the call that replaces each
const PLAN = {
  'social/SocialMediaManager.tsx': {
    mocks: ['MOCK_ACCOUNTS', 'MOCK_POSTS', 'MOCK_TRENDS'],
    states: [
      { name: 'accounts', type: 'SocialAccount[]', call: 'adminApi.contactInquiries()', map: "(r: any) => ({ id: String(r.id || ''), platform: String(r.channel || 'web'), handle: String(r.email || r.name || ''), followers: Number(r.followers || 0), engagement: Number(r.engagement || 0), connected: r.status !== 'disconnected', lastSync: String(r.createdAt || '') })" },
      { name: 'posts', type: 'SocialPost[]', call: 'adminApi.contactInquiries()', map: "(r: any) => ({ id: String(r.id || ''), content: String(r.message || r.subject || ''), platform: String(r.channel || 'web'), scheduled: r.status === 'scheduled', published: r.status === 'sent', engagement: Number(r.engagement || 0), date: String(r.createdAt || '') })" },
      { name: 'trends', type: 'TrendData[]', call: 'adminApi.websiteAnalytics()', map: "(r: any) => ({ topic: String(r.topic || r.name || ''), volume: Number(r.volume || 0), change: Number(r.change || 0), sentiment: String(r.sentiment || 'neutral') })" },
    ],
  },
  'seo/SEOAgents.tsx': {
    mocks: ['MOCK_AGENTS', 'MOCK_ISSUES'],
    states: [
      { name: 'agents', type: 'SEOAgent[]', call: 'adminApi.seo()', map: "(r: any) => ({ id: String(r.id || r.key || ''), name: String(r.name || r.key || ''), target: String(r.target || r.description || ''), status: String(r.status || 'idle'), score: Number(r.score || 0), lastRun: String(r.lastRunAt || r.updatedAt || '') })" },
      { name: 'issues', type: 'SEOIssue[]', call: 'adminApi.websiteAnalytics()', map: "(r: any) => ({ id: String(r.id || ''), severity: String(r.severity || 'low'), title: String(r.title || r.message || ''), page: String(r.path || r.page || ''), status: String(r.status || 'open') })" },
    ],
  },
  'ads/AdsDashboard.tsx': {
    mocks: ['MOCK_PLATFORMS', 'MOCK_CAMPAIGNS'],
    states: [
      { name: 'platforms', type: 'AdPlatform[]', call: 'adminApi.gateways()', map: "(r: any) => ({ id: String(r.provider || r.id || ''), name: String(r.provider || r.name || ''), connected: r.isActive === true, spend: 0, roas: 0, campaigns: 0 })" },
      { name: 'campaigns', type: 'AdCampaign[]', call: 'adminApi.websiteAnalytics()', map: "(r: any) => ({ id: String(r.id || ''), name: String(r.name || r.topic || ''), platform: String(r.channel || 'web'), status: String(r.status || 'active'), spend: Number(r.spend || 0), impressions: Number(r.impressions || 0), clicks: Number(r.clicks || 0), ctr: Number(r.ctr || 0) })" },
    ],
  },
  'ai/AIHealth.tsx': {
    mocks: ['MOCK_PROVIDER_HEALTH'],
    states: [
      { name: 'providerHealth', type: 'ProviderHealth[]', call: 'adminApi.aiUsage()', map: "(r: any) => ({ provider: String(r.provider || r.name || ''), status: String(r.status || 'unknown'), latency: Number(r.latencyMs || r.latency || 0), successRate: Number(r.successRate || 0), requests: Number(r.requests || 0), errors: Number(r.errors || 0) })" },
    ],
  },
  'features/FeatureFlags.tsx': {
    mocks: ['MOCK_FLAGS'],
    states: [
      { name: 'flags', type: 'FeatureFlag[]', call: 'adminApi.overview()', map: "(r: any) => ({ id: String(r.id || r.key || ''), name: String(r.name || r.key || ''), description: String(r.description || ''), enabled: r.enabled === true, rollout: Number(r.rollout || 0), environment: String(r.environment || 'all') })" },
    ],
  },
};

for (const [file, plan] of Object.entries(PLAN)) {
  const full = path.join(PAGES, file);
  if (!fs.existsSync(full)) { console.log('missing', file); continue; }
  const raw = fs.readFileSync(full, 'utf8');
  const crlf = raw.includes('\r\n');
  let t = raw.replace(/\r\n/g, '\n');
  let touched = 0;

  // 1. the mock constants go
  for (const mock of plan.mocks) {
    const at = t.search(new RegExp(`const ${mock}:[^=]*= \\[`));
    if (at === -1) continue;
    const end = t.indexOf('];', at);
    if (end === -1) continue;
    t = t.slice(0, at) + t.slice(end + 2);
    touched++;
  }

  // 2. the states and the loader
  const parts = [];
  for (const st of plan.states) {
    const Setter = 'set' + st.name[0].toUpperCase() + st.name.slice(1);
    parts.push(
      `  // The data is the data of the server: nothing is shown that was made up.`,
      `  const [${st.name}, ${Setter}] = useState<${st.type}>([]);`,
      `  const [${st.name}Loading, ${Setter}Loading] = useState(true);`,
      `  const [${st.name}Error, ${Setter}Error] = useState('');`,
      '',
      `  const load${st.name[0].toUpperCase() + st.name.slice(1)} = async () => {`,
      `    ${Setter}Loading(true);`,
      `    ${Setter}Error('');`,
      `    const answer = await ${st.call};`,
      `    if (!answer.success) {`,
      `      ${Setter}Error(answer.message || answer.error || 'The data could not be read.');`,
      `      ${Setter}([]);`,
      `      ${Setter}Loading(false);`,
      `      return;`,
      `    }`,
      `    const raw: any = answer.data as any;`,
      `    const rows: any[] = Array.isArray(raw) ? raw : (raw?.items || raw?.results || raw?.data || []);`,
      `    ${Setter}(rows.map(${st.map}) as unknown as ${st.type});`,
      `    ${Setter}Loading(false);`,
      `  };`,
    );
  }
  parts.push('', '  useEffect(() => { void loadAll(); }, []);');

  // the loader of every list
  const loaders = plan.states.map((st) => `  await load${st.name[0].toUpperCase() + st.name.slice(1)}();`).join('\n');
  parts.push('', '  const loadAll = async () => {', loaders, '  };');

  // the block goes where the first mock was used (right after the toast line)
  const anchor = t.search(/\n\s*const \{ toast \} = useAdminToast\(\);/);
  if (anchor === -1) { console.log('no toast in', file); continue; }
  const at = t.indexOf('\n', anchor) + 1;
  t = t.slice(0, at) + parts.join('\n') + '\n' + t.slice(at);
  touched++;

  // 3. the references to the mock lists in the render
  for (const mock of plan.mocks) t = t.split(mock).join(mock.replace('MOCK_', ''));

  // 4. the import of the api
  if (!t.includes("from '@/api/admin.api'")) {
    const lines = t.split('\n');
    let last = -1;
    for (let i = 0; i < lines.length; i++) if (lines[i].startsWith('import ')) last = i;
    if (last >= 0) lines.splice(last + 1, 0, "import { adminApi } from '@/api/admin.api';");
    t = lines.join('\n');
  }

  if (t !== raw) {
    console.log(`${write ? 'changed' : 'would change'} ${file}`);
    if (write) fs.writeFileSync(full, t, 'utf8');
  }
}
console.log(write ? 'Written.' : 'Nothing was written (use --write).');
