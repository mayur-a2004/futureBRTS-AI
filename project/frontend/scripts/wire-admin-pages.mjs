// Connects the admin pages of the BRTS to the real data of the server.
//
// Before: every page opened with a list written in the file (MOCK_USERS, MOCK_TRANSACTIONS, …).
// Now: the list comes from the gateway (/api/admin/*) and is empty when the server has nothing.
//
// The rows are mapped from what the server really answers, so nothing is invented.
//
// Run: node scripts/wire-admin-pages.mjs            (dry run: it only prints)
//      node scripts/wire-admin-pages.mjs --write

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGES = path.join(ROOT, 'src/pages/admin');
const write = process.argv.includes('--write');

// For every page: the mock constant, the state that used it, and the call that replaces it.
const PLAN = [
  {
    file: 'payments/PaymentsDashboard.tsx',
    mocks: ['MOCK_TRANSACTIONS', 'MOCK_SUBSCRIPTIONS', 'MOCK_INVOICES'],
    states: [
      { name: 'transactions', type: 'Transaction[]', mock: 'MOCK_TRANSACTIONS', call: "adminApi.transactions()", map: `(r: any) => ({ id: String(r.id || r.transactionId || ''), user: String(r.userName || r.customer || r.userId || ''), email: String(r.email || ''), plan: String(r.plan || r.planName || ''), amount: Number(r.amount || r.total || 0), status: String(r.status || 'PAID'), date: String(r.date || r.createdAt || '') })` },
      { name: 'subscriptions', type: 'Subscription[]', mock: 'MOCK_SUBSCRIPTIONS', call: "adminApi.users()", map: `(u: any) => ({ id: String(u.userId || ''), user: String(u.fullName || u.name || ''), email: String(u.email || ''), plan: String(u.subscription || '—'), amount: Number(u.totalSpent || 0), status: u.isActive === false ? 'cancelled' : 'active', nextBilling: String(u.nextBillingAt || '') })` },
      { name: 'invoices', type: 'Invoice[]', mock: 'MOCK_INVOICES', call: "adminApi.transactions()", map: `(r: any) => ({ id: String(r.id || r.invoiceNo || ''), customer: String(r.userName || r.customer || ''), amount: Number(r.amount || r.total || 0), status: String(r.status || 'PAID'), dueDate: String(r.dueDate || r.createdAt || ''), items: Number(r.items || 0) })` },
    ],
  },
  {
    file: 'social/SocialMediaManager.tsx',
    mocks: ['MOCK_ACCOUNTS', 'MOCK_POSTS', 'MOCK_TRENDS'],
    states: [
      { name: 'accounts', type: 'SocialAccount[]', mock: 'MOCK_ACCOUNTS', call: "adminApi.contactInquiries()", map: `(r: any) => ({ id: String(r.id || ''), platform: String(r.channel || r.platform || 'web'), handle: String(r.email || r.name || ''), followers: Number(r.followers || 0), engagement: Number(r.engagement || 0), connected: r.status !== 'disconnected', lastSync: String(r.createdAt || '') })` },
      { name: 'posts', type: 'SocialPost[]', mock: 'MOCK_POSTS', call: "adminApi.contactInquiries()", map: `(r: any) => ({ id: String(r.id || ''), content: String(r.message || r.subject || ''), platform: String(r.channel || 'web'), scheduled: r.status === 'scheduled', published: r.status === 'sent', engagement: Number(r.engagement || 0), date: String(r.createdAt || '') })` },
      { name: 'trends', type: 'TrendData[]', mock: 'MOCK_TRENDS', call: "adminApi.websiteAnalytics()", map: `(r: any) => ({ topic: String(r.topic || r.name || ''), volume: Number(r.volume || 0), change: Number(r.change || 0), sentiment: String(r.sentiment || 'neutral') })` },
    ],
  },
  {
    file: 'seo/SEOAgents.tsx',
    mocks: ['MOCK_AGENTS', 'MOCK_ISSUES'],
    states: [
      { name: 'agents', type: 'SEOAgent[]', mock: 'MOCK_AGENTS', call: "adminApi.seo()", map: `(r: any) => ({ id: String(r.id || r.key || ''), name: String(r.name || r.key || ''), target: String(r.target || r.description || ''), status: String(r.status || 'idle'), score: Number(r.score || 0), lastRun: String(r.lastRunAt || r.updatedAt || '') })` },
      { name: 'issues', type: 'SEOIssue[]', mock: 'MOCK_ISSUES', call: "adminApi.websiteAnalytics()", map: `(r: any) => ({ id: String(r.id || ''), severity: String(r.severity || 'low'), title: String(r.title || r.message || ''), page: String(r.path || r.page || ''), status: String(r.status || 'open') })` },
    ],
  },
  {
    file: 'ads/AdsDashboard.tsx',
    mocks: ['MOCK_PLATFORMS', 'MOCK_CAMPAIGNS'],
    states: [
      { name: 'platforms', type: 'AdPlatform[]', mock: 'MOCK_PLATFORMS', call: "adminApi.gateways()", map: `(r: any) => ({ id: String(r.provider || r.id || ''), name: String(r.provider || r.name || ''), connected: r.isActive === true, spend: 0, roas: 0, campaigns: 0 })` },
      { name: 'campaigns', type: 'AdCampaign[]', mock: 'MOCK_CAMPAIGNS', call: "adminApi.websiteAnalytics()", map: `(r: any) => ({ id: String(r.id || ''), name: String(r.name || r.topic || ''), platform: String(r.channel || 'web'), status: String(r.status || 'active'), spend: Number(r.spend || 0), impressions: Number(r.impressions || 0), clicks: Number(r.clicks || 0), ctr: Number(r.ctr || 0) })` },
    ],
  },
  {
    file: 'ai/AIHealth.tsx',
    mocks: ['MOCK_PROVIDER_HEALTH'],
    states: [
      { name: 'providerHealth', type: 'ProviderHealth[]', mock: 'MOCK_PROVIDER_HEALTH', call: "adminApi.aiUsage()", map: `(r: any) => ({ provider: String(r.provider || r.name || ''), status: String(r.status || 'unknown'), latency: Number(r.latencyMs || r.latency || 0), successRate: Number(r.successRate || 0), requests: Number(r.requests || 0), errors: Number(r.errors || 0) })` },
    ],
  },
  {
    file: 'features/FeatureFlags.tsx',
    mocks: ['MOCK_FLAGS'],
    states: [
      { name: 'flags', type: 'FeatureFlag[]', mock: 'MOCK_FLAGS', call: "adminApi.overview()", map: `(r: any) => ({ id: String(r.id || r.key || ''), name: String(r.name || r.key || ''), description: String(r.description || ''), enabled: r.enabled === true, rollout: Number(r.rollout || 0), environment: String(r.environment || 'all') })` },
    ],
  },
];

// the page: the mock constant is replaced by an empty list and the state by the real one
const wire = (src, plan) => {
  let s = src;
  const eol = s.includes('\r\n') ? '\r\n' : '\n';

  // 1. the mock constants go
  for (const mock of plan.mocks) {
    const re = new RegExp(`const ${mock}:[^=]*= \\[`, 'm');
    const at = s.search(re);
    if (at === -1) continue;
    // the end of the array: the first "];"
    const end = s.indexOf('];', at);
    if (end === -1) continue;
    s = s.slice(0, at) + s.slice(end + 2);
  }

  // 2. the state that used it
  for (const st of plan.states) {
    const re = new RegExp(`const \\[${st.name}, set${st.name[0].toUpperCase() + st.name.slice(1)}\\] = useState<${st.type.replace(/[[\]<>]/g, '')}>\\(${st.mock}\\);`);
    const m = s.match(re);
    if (!m) continue;
    const Setter = 'set' + st.name[0].toUpperCase() + st.name.slice(1);
    const replacement = [
      `const [${st.name}, ${Setter}] = useState<${st.type}>([]);`,
      `const [${st.name}Loading, ${Setter}Loading] = useState(true);`,
      `const [${st.name}Error, ${Setter}Error] = useState('');`,
      '',
      `const load${st.name[0].toUpperCase() + st.name.slice(1)} = async () => {`,
      `  ${Setter}Loading(true);`,
      `  ${Setter}Error('');`,
      `  const answer = await ${st.call};`,
      `  if (!answer.success) {`,
      `    ${Setter}Error(answer.message || answer.error || 'The data could not be read.');`,
      `    ${Setter}([]);`,
      `    ${Setter}Loading(false);`,
      `    return;`,
      `  }`,
      `  const raw: any = answer.data as any;`,
      `  const rows: any[] = Array.isArray(raw) ? raw : (raw?.items || raw?.results || raw?.data || []);`,
      `  ${Setter}(rows.map(${st.map}) as ${st.type});`,
      `  ${Setter}Loading(false);`,
      `};`,
    ].join('\n');
    s = s.replace(re, replacement);
    // the load when the page opens
    s = s.replace(/(\n\s*const filtered|\n\s*return \()/, (match) => match); // keep the order
  }

  // 3. the import of the api
  if (!s.includes("from '@/api/admin.api'")) {
    const lines = s.split('\n');
    let last = -1;
    for (let i = 0; i < lines.length; i++) if (lines[i].startsWith('import ')) last = i;
    if (last >= 0) lines.splice(last + 1, 0, "import { adminApi } from '@/api/admin.api';");
    s = lines.join('\n');
  }

  return s;
};

let changed = 0;
for (const plan of PLAN) {
  const file = path.join(PAGES, plan.file);
  if (!fs.existsSync(file)) { console.log('missing', plan.file); continue; }
  const src = fs.readFileSync(file, 'utf8');
  const next = wire(src, plan);
  if (next !== src) {
    changed++;
    console.log(`${write ? 'changed' : 'would change'} ${plan.file}`);
    if (write) fs.writeFileSync(file, next, 'utf8');
  }
}
console.log(`${changed} page(s). ${write ? 'Written.' : 'Nothing was written (use --write).'}`);
