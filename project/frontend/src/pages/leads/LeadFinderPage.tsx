import React, { useCallback, useEffect, useState } from 'react';
import { Search, Download, Trash2, Loader2, ExternalLink, RefreshCw } from 'lucide-react';

const API = '/api/leads';
const authHeaders = (): Record<string, string> => {
  const t = localStorage.getItem('fbrts_token');
  return t ? { Authorization: `Bearer ${t}` } : {};
};

interface Found { value: string; source: string; checked?: string }
interface LeadRow {
  _id: string; name: string; category: string; address: string;
  phones: Found[]; emails: Found[]; socials: Found[];
  website: { value: string; source: string; alive: boolean | null };
  sources: string[]; confidence: number;
}
interface SearchRow {
  _id: string; category: string; words: string; place: string; areaName: string;
  status: 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED'; progress: string; error: string;
  counts: { found: number; withPhone: number; withEmail: number; withWebsite: number; sitesRead: number };
  sourcesUsed: { name: string; ok: boolean; note: string }[];
  createdAt: string; expiresAt: string;
}

const linkOf = (s: string) => /^https?:\/\//i.test(s) ? s : '';

/** Leads from open data: OpenStreetMap, the web search the admin connected, new websites, and each business's own site. */
export default function LeadFinderPage() {
  const [categories, setCategories] = useState<{ key: string; label: string }[]>([]);
  const [keepDays, setKeepDays] = useState(0);
  const [plan, setPlan] = useState<{ plan: string; limits: Record<string, number | null> } | null>(null);
  const [form, setForm] = useState({ category: '', words: '', place: '', web: true, newSites: false, limit: 100, agree: false });
  const [searches, setSearches] = useState<SearchRow[]>([]);
  const [open, setOpen] = useState<{ search: SearchRow; leads: LeadRow[] } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadList = useCallback(async () => {
    const r = await fetch(`${API}/searches`, { headers: authHeaders() });
    const j = await r.json().catch(() => null);
    if (r.ok && j?.success) setSearches(j.data);
    else setError(j?.error || 'The list could not be loaded.');
  }, []);

  const openSearch = useCallback(async (id: string) => {
    const r = await fetch(`${API}/searches/${id}`, { headers: authHeaders() });
    const j = await r.json().catch(() => null);
    if (r.ok && j?.success) setOpen(j.data);
    else setError(j?.error || 'The search could not be opened.');
  }, []);

  useEffect(() => {
    fetch(`${API}/categories`, { headers: authHeaders() }).then(r => r.json()).then(j => {
      if (j?.success) { setCategories(j.categories); setKeepDays(j.keepDays); setPlan({ plan: j.plan, limits: j.limits }); }
    }).catch(() => setError('The categories could not be loaded.'));
    loadList();
  }, [loadList]);

  // the open search follows the list at once when the list shows it has moved on (e.g. just finished)
  useEffect(() => {
    if (!open) return;
    const row = searches.find(s => s._id === open.search._id);
    if (row && row.status !== open.search.status) openSearch(open.search._id);
  }, [searches, open, openSearch]);

  // a running search is refreshed until it ends
  useEffect(() => {
    const running = searches.some(s => s.status === 'QUEUED' || s.status === 'RUNNING') || (open && ['QUEUED', 'RUNNING'].includes(open.search.status));
    if (!running) return;
    const t = window.setInterval(() => { loadList(); if (open) openSearch(open.search._id); }, 3000);
    return () => window.clearInterval(t);
  }, [searches, open, loadList, openSearch]);

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await fetch(`${API}/searches`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify(form) });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j?.success) { setError(j?.error || 'The search could not be started.'); return; }
      await loadList();
      await openSearch(j.data._id);
    } finally { setBusy(false); }
  };

  const download = async (id: string) => {
    const r = await fetch(`${API}/searches/${id}/export.xlsx`, { headers: authHeaders() });
    if (!r.ok) { setError('The Excel file could not be made.'); return; }
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement('a');
    a.href = url; a.download = `leads-${id.slice(-6)}.xlsx`; a.click();
    URL.revokeObjectURL(url);
  };

  const remove = async (id: string) => {
    if (!window.confirm('Delete this search and its leads?')) return;
    const r = await fetch(`${API}/searches/${id}`, { method: 'DELETE', headers: authHeaders() });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j?.success) { setError(j?.error || 'Not deleted.'); return; }
    if (open?.search._id === id) setOpen(null);
    loadList();
  };

  const input = 'w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-indigo-500/60';

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto text-white space-y-6">
      <div>
        <h1 className="text-2xl font-black">Lead Finder</h1>
        <p className="text-xs text-gray-400 mt-1">
          Open data only: OpenStreetMap, the web search connected in the admin panel, new websites (certificate logs) and each business's own website.
          Every phone and e-mail shows the page it was found on. Searches and leads are deleted after {keepDays || '—'} days.
        </p>
        {plan && <p className="text-[11px] text-gray-500 mt-1">Your plan: {plan.plan} · {plan.limits.leadSearchesPerDay ?? 'unlimited'} searches a day · up to {plan.limits.leadsPerSearch} leads per search</p>}
      </div>

      <form onSubmit={start} className="grid md:grid-cols-6 gap-3 bg-white/[0.03] border border-white/10 rounded-2xl p-4">
        <select className={input} value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
          <option value="">Kind of place (optional)</option>
          {categories.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
        <input className={input} placeholder="Words in the name (optional)" value={form.words} onChange={e => setForm({ ...form, words: e.target.value })} />
        <input className={input} placeholder="City / district" value={form.place} onChange={e => setForm({ ...form, place: e.target.value })} required />
        <input className={input} type="number" min={1} max={plan?.limits.leadsPerSearch ?? 500} value={form.limit} onChange={e => setForm({ ...form, limit: Number(e.target.value) })} title="Most leads" />
        <label className="flex items-center gap-2 text-xs text-gray-300"><input type="checkbox" checked={form.web} onChange={e => setForm({ ...form, web: e.target.checked })} /> Web search</label>
        <label className="flex items-center gap-2 text-xs text-gray-300"><input type="checkbox" checked={form.newSites} onChange={e => setForm({ ...form, newSites: e.target.checked })} /> New websites (needs words)</label>
        <label className="md:col-span-5 flex items-start gap-2 text-[11px] text-gray-400">
          <input type="checkbox" className="mt-0.5" checked={form.agree} onChange={e => setForm({ ...form, agree: e.target.checked })} />
          I will use these business contacts lawfully: no messages to numbers on the DND list, no bulk WhatsApp without opt-in, and I follow the DPDP Act 2023 and TRAI rules.
        </label>
        <button type="submit" disabled={busy || !form.agree || !form.place || (!form.category && !form.words)} className="flex items-center justify-center gap-2 bg-indigo-600 disabled:opacity-40 rounded-xl px-4 py-2 text-sm font-bold">
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />} Find leads
        </button>
      </form>

      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-sm">{error}</div>}

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-gray-300">Your searches</h2>
            <button onClick={loadList} className="text-gray-400 hover:text-white" title="Refresh"><RefreshCw size={14} /></button>
          </div>
          {searches.length === 0 && <p className="text-xs text-gray-500">No search yet.</p>}
          {searches.map(s => (
            <div key={s._id} onClick={() => openSearch(s._id)} className={`cursor-pointer p-3 rounded-xl border ${open?.search._id === s._id ? 'border-indigo-500/60 bg-indigo-500/10' : 'border-white/10 bg-white/[0.02]'}`}>
              <div className="text-sm font-semibold">{s.words || categories.find(c => c.key === s.category)?.label || s.category} — {s.place}</div>
              <div className="text-[11px] text-gray-400">
                {s.status === 'DONE' ? `${s.counts.found} leads · ${s.counts.withPhone} with phone · ${s.counts.withEmail} with e-mail`
                  : s.status === 'FAILED' ? `Failed: ${s.error}` : s.progress || s.status}
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-2">
          {!open && <p className="text-xs text-gray-500">Open a search to see its leads.</p>}
          {open && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 justify-between">
                <div className="text-xs text-gray-400">
                  {open.search.areaName && <div>Area: {open.search.areaName}</div>}
                  {(open.search.sourcesUsed || []).map(u => <div key={u.name}>{u.ok ? '✓' : '✗'} {u.name}: {u.note}</div>)}
                  {['QUEUED', 'RUNNING'].includes(open.search.status) && <div className="flex items-center gap-1 text-indigo-300"><Loader2 size={12} className="animate-spin" /> {open.search.progress || 'Waiting…'}</div>}
                  {open.search.status === 'FAILED' && <div className="text-rose-300">{open.search.error}</div>}
                </div>
                <div className="flex gap-2">
                  <button disabled={open.search.status !== 'DONE'} onClick={() => download(open.search._id)} className="flex items-center gap-1 text-xs bg-emerald-600 disabled:opacity-40 rounded-lg px-3 py-1.5"><Download size={14} /> Excel</button>
                  <button disabled={['QUEUED', 'RUNNING'].includes(open.search.status)} onClick={() => remove(open.search._id)} className="flex items-center gap-1 text-xs bg-white/10 disabled:opacity-40 rounded-lg px-3 py-1.5"><Trash2 size={14} /> Delete</button>
                </div>
              </div>
              {open.search.status === 'DONE' && open.leads.length === 0 && <p className="text-sm text-gray-400">No leads were found in these sources.</p>}
              <div className="overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full text-xs">
                  <thead className="bg-white/5 text-gray-400">
                    <tr><th className="text-left p-2">Name</th><th className="text-left p-2">Phones</th><th className="text-left p-2">E-mails</th><th className="text-left p-2">Website</th><th className="text-left p-2">Sources</th></tr>
                  </thead>
                  <tbody>
                    {open.leads.map(l => (
                      <tr key={l._id} className="border-t border-white/5 align-top">
                        <td className="p-2"><div className="font-semibold">{l.name || '—'}</div><div className="text-gray-500">{l.address}</div></td>
                        <td className="p-2">{l.phones.length ? l.phones.map(p => <div key={p.value}>{p.value} {linkOf(p.source) && <a href={p.source} target="_blank" rel="noreferrer" className="text-indigo-300" title={p.source}><ExternalLink size={10} className="inline" /></a>}</div>) : <span className="text-gray-600">not published</span>}</td>
                        <td className="p-2">{l.emails.length ? l.emails.map(m => <div key={m.value}>{m.value} <span className="text-gray-500">{m.checked}</span> {linkOf(m.source) && <a href={m.source} target="_blank" rel="noreferrer" className="text-indigo-300" title={m.source}><ExternalLink size={10} className="inline" /></a>}</div>) : <span className="text-gray-600">not published</span>}</td>
                        <td className="p-2">{l.website.value ? <a href={l.website.value} target="_blank" rel="noreferrer" className="text-indigo-300 break-all">{l.website.value}</a> : <span className="text-gray-600">—</span>}{l.website.alive === false && <div className="text-amber-400">did not open</div>}</td>
                        <td className="p-2 text-gray-400">{l.sources.join(', ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
