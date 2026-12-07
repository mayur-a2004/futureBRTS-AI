import React, { useCallback, useEffect, useState } from 'react';
import { Upload, Download, Trash2, Loader2, RefreshCw, FileSpreadsheet } from 'lucide-react';

const API = '/api/data-tool';
const authHeaders = (): Record<string, string> => {
  const t = localStorage.getItem('fbrts_token');
  return t ? { Authorization: `Bearer ${t}` } : {};
};

interface Info { keepDays: number; maxMb: number; rowLimit: number; plan: string; limits: Record<string, number | null>; numberCheck: { connected: boolean; reason: string }; filters: { key: string; label: string }[]; notChecked: string[] }
interface Preview { sheet: string; headers: string[]; guess: { phone: string; email: string }; sample: any[][]; rowsInFile: number; rowLimit: number }
interface Counts { rows: number; phoneValid: number; mobile: number; landline: number; international: number; phoneInvalid: number; phoneMissing: number; phoneDuplicate: number; emailOk: number; emailNoMail: number; emailInvalid: number; emailDuplicate: number; inLeads: number }
interface Job {
  _id: string; fileName: string; headers: string[]; phoneColumn: string; emailColumn: string;
  status: 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED'; progress: string; error: string;
  rowsInFile: number; rowLimit: number; counts: Counts; createdAt: string;
}
interface Row { _id: string; n: number; values: any[]; phone: string; otherPhones: string[]; phoneStatus: string; phoneType: string; phoneNote: string; duplicateOf: number | null; email: string; emailStatus: string; inLeads: string }

const PHONE_WORDS: Record<string, string> = { VALID: 'usable', INVALID: 'wrong', DUPLICATE: 'repeated', MISSING: 'empty' };
const EMAIL_WORDS: Record<string, string> = { OK: 'receives mail', NO_MAIL_SERVER: 'no mail server', INVALID: 'not an e-mail', DUPLICATE: 'repeated', MISSING: '' };
const n = (v: number | undefined) => (v ?? 0).toLocaleString('en-IN');

/** A person's own Excel / CSV list: phones and e-mails checked, filtered and downloaded. */
export default function DataToolPage() {
  const [info, setInfo] = useState<Info | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [cols, setCols] = useState({ phoneColumn: '', emailColumn: '' });
  const [agree, setAgree] = useState(false);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [open, setOpen] = useState<Job | null>(null);
  const [filter, setFilter] = useState('all');
  const [rows, setRows] = useState<{ list: Row[]; total: number; page: number; pages: number }>({ list: [], total: 0, page: 1, pages: 0 });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadJobs = useCallback(async () => {
    const r = await fetch(`${API}/jobs`, { headers: authHeaders() });
    const j = await r.json().catch(() => null);
    if (r.ok && j?.success) setJobs(j.data);
    else setError(j?.error || 'The list of files could not be loaded.');
  }, []);

  const openJob = useCallback(async (id: string) => {
    const r = await fetch(`${API}/jobs/${id}`, { headers: authHeaders() });
    const j = await r.json().catch(() => null);
    if (r.ok && j?.success) setOpen(j.data);
    else setError(j?.error || 'The file could not be opened.');
  }, []);

  const loadRows = useCallback(async (id: string, f: string, page: number) => {
    const r = await fetch(`${API}/jobs/${id}/rows?filter=${encodeURIComponent(f)}&page=${page}`, { headers: authHeaders() });
    const j = await r.json().catch(() => null);
    if (r.ok && j?.success) setRows({ list: j.data, total: j.meta.total, page: j.meta.page, pages: j.meta.pages });
    else setError(j?.error || 'The rows could not be loaded.');
  }, []);

  useEffect(() => {
    fetch(`${API}/info`, { headers: authHeaders() }).then(r => r.json()).then(j => { if (j?.success) setInfo(j); })
      .catch(() => setError('The tool settings could not be loaded.'));
    loadJobs();
  }, [loadJobs]);

  useEffect(() => { if (open?.status === 'DONE') loadRows(open._id, filter, 1); }, [open?._id, open?.status, filter, loadRows]);

  // the open file follows the list at once when the list shows it has moved on (e.g. just finished)
  useEffect(() => {
    if (!open) return;
    const row = jobs.find(j => j._id === open._id);
    if (row && row.status !== open.status) openJob(open._id);
  }, [jobs, open, openJob]);

  // a file being checked is refreshed until it ends
  useEffect(() => {
    const running = jobs.some(j => j.status === 'QUEUED' || j.status === 'RUNNING') || (open && ['QUEUED', 'RUNNING'].includes(open.status));
    if (!running) return;
    const t = window.setInterval(() => { loadJobs(); if (open) openJob(open._id); }, 2500);
    return () => window.clearInterval(t);
  }, [jobs, open, loadJobs, openJob]);

  const choose = async (f: File | null) => {
    setFile(f); setPreview(null); setError('');
    if (!f) return;
    const fd = new FormData();
    fd.append('file', f);
    setBusy(true);
    try {
      const r = await fetch(`${API}/preview`, { method: 'POST', headers: authHeaders(), body: fd });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j?.success) { setError(j?.error || 'The file could not be read.'); return; }
      setPreview(j.data);
      setCols({ phoneColumn: j.data.guess.phone, emailColumn: j.data.guess.email });
    } finally { setBusy(false); }
  };

  const start = async () => {
    if (!file) return;
    setError('');
    const fd = new FormData();
    fd.append('file', file);
    fd.append('agree', String(agree));
    fd.append('phoneColumn', cols.phoneColumn);
    fd.append('emailColumn', cols.emailColumn);
    setBusy(true);
    try {
      const r = await fetch(`${API}/jobs`, { method: 'POST', headers: authHeaders(), body: fd });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j?.success) { setError(j?.error || 'The check could not be started.'); return; }
      setFile(null); setPreview(null); setAgree(false);
      setFilter('all');
      await loadJobs();
      await openJob(j.data._id);
    } finally { setBusy(false); }
  };

  const download = async (id: string) => {
    const r = await fetch(`${API}/jobs/${id}/export.xlsx?filter=${encodeURIComponent(filter)}`, { headers: authHeaders() });
    if (!r.ok) { setError('The Excel file could not be made.'); return; }
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement('a');
    a.href = url; a.download = `checked-${filter}-${id.slice(-6)}.xlsx`; a.click();
    URL.revokeObjectURL(url);
  };

  const numberCheck = async (id: string) => {
    setError('');
    const r = await fetch(`${API}/jobs/${id}/number-check`, { method: 'POST', headers: authHeaders() });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j?.success) setError(j?.error || 'The number check could not be started.');
  };

  const remove = async (id: string) => {
    if (!window.confirm('Delete this file and all its rows?')) return;
    const r = await fetch(`${API}/jobs/${id}`, { method: 'DELETE', headers: authHeaders() });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j?.success) { setError(j?.error || 'Not deleted.'); return; }
    if (open?._id === id) setOpen(null);
    loadJobs();
  };

  const input = 'bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-indigo-500/60';
  const c = open?.counts;
  const stat = (label: string, v: number | undefined, f?: string) => (
    <button key={label} disabled={!f} onClick={() => f && setFilter(f)} className={`text-left p-2 rounded-xl border ${filter === f ? 'border-indigo-500/60 bg-indigo-500/10' : 'border-white/10 bg-white/[0.02]'}`}>
      <div className="text-lg font-black">{n(v)}</div><div className="text-[11px] text-gray-400">{label}</div>
    </button>
  );

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto text-white space-y-6">
      <div>
        <h1 className="text-2xl font-black flex items-center gap-2"><FileSpreadsheet size={22} /> Data Cleaner</h1>
        <p className="text-xs text-gray-400 mt-1">
          Upload your own Excel or CSV list. Each phone is checked for its written form (mobile, landline, other country), repeats and mistakes; each e-mail for its form and whether its domain receives mail.
          {info && <> Your plan ({info.plan}) checks up to {n(info.rowLimit)} rows per file ({info.maxMb} MB){info.limits.dataFilesPerDay !== null && <>, {n(info.limits.dataFilesPerDay ?? 0)} files a day</>}. Files and results are deleted after {info.keepDays} days; the uploaded file itself is not kept.</>}
        </p>
        {info && <ul className="text-[11px] text-amber-300/80 mt-2 list-disc ml-5">{info.notChecked.map(t => <li key={t}>{t}</li>)}</ul>}
      </div>

      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 space-y-3">
        <label className="flex items-center gap-2 text-sm cursor-pointer w-fit bg-white/10 rounded-xl px-4 py-2">
          <Upload size={16} /> {file ? file.name : 'Choose .xlsx / .xls / .csv'}
          <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => choose(e.target.files?.[0] || null)} />
        </label>
        {busy && !preview && <div className="text-xs text-indigo-300 flex items-center gap-1"><Loader2 size={12} className="animate-spin" /> Reading…</div>}
        {preview && (
          <div className="space-y-3">
            <div className="text-xs text-gray-400">
              Sheet "{preview.sheet}" · {n(preview.rowsInFile)} rows
              {preview.rowsInFile > preview.rowLimit && <span className="text-amber-300"> · only the first {n(preview.rowLimit)} rows will be checked on your plan</span>}
            </div>
            <div className="flex flex-wrap gap-3">
              <label className="text-xs text-gray-300 flex items-center gap-2">Phone column
                <select className={input} value={cols.phoneColumn} onChange={e => setCols({ ...cols, phoneColumn: e.target.value })}>
                  <option value="">(none)</option>{preview.headers.map(h => <option key={h} value={h}>{h}</option>)}
                </select>
              </label>
              <label className="text-xs text-gray-300 flex items-center gap-2">E-mail column
                <select className={input} value={cols.emailColumn} onChange={e => setCols({ ...cols, emailColumn: e.target.value })}>
                  <option value="">(none)</option>{preview.headers.map(h => <option key={h} value={h}>{h}</option>)}
                </select>
              </label>
            </div>
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-xs">
                <thead className="bg-white/5 text-gray-400"><tr>{preview.headers.map(h => <th key={h} className={`text-left p-2 ${h === cols.phoneColumn || h === cols.emailColumn ? 'text-indigo-300' : ''}`}>{h}</th>)}</tr></thead>
                <tbody>{preview.sample.map((r, i) => <tr key={i} className="border-t border-white/5">{preview.headers.map((h, k) => <td key={h} className="p-2">{String(r[k] ?? '')}</td>)}</tr>)}</tbody>
              </table>
            </div>
            <label className="flex items-start gap-2 text-[11px] text-gray-400">
              <input type="checkbox" className="mt-0.5" checked={agree} onChange={e => setAgree(e.target.checked)} />
              This list is mine or I have the right to use it. I will follow the DPDP Act 2023 and TRAI rules (no messages to DND numbers, no bulk WhatsApp without opt-in).
            </label>
            <button onClick={start} disabled={busy || !agree || (!cols.phoneColumn && !cols.emailColumn)} className="flex items-center gap-2 bg-indigo-600 disabled:opacity-40 rounded-xl px-4 py-2 text-sm font-bold">
              {busy ? <Loader2 size={16} className="animate-spin" /> : <FileSpreadsheet size={16} />} Check the list
            </button>
          </div>
        )}
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-sm">{error}</div>}

      <div className="grid lg:grid-cols-4 gap-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-gray-300">Your files</h2>
            <button onClick={loadJobs} className="text-gray-400 hover:text-white" title="Refresh"><RefreshCw size={14} /></button>
          </div>
          {jobs.length === 0 && <p className="text-xs text-gray-500">No file yet.</p>}
          {jobs.map(j => (
            <div key={j._id} onClick={() => { setFilter('all'); openJob(j._id); }} className={`cursor-pointer p-3 rounded-xl border ${open?._id === j._id ? 'border-indigo-500/60 bg-indigo-500/10' : 'border-white/10 bg-white/[0.02]'}`}>
              <div className="text-sm font-semibold break-all">{j.fileName || 'file'}</div>
              <div className="text-[11px] text-gray-400">
                {j.status === 'DONE' ? `${n(j.counts.rows)} rows · ${n(j.counts.phoneValid)} usable phones` : j.status === 'FAILED' ? `Failed: ${j.error}` : j.progress || 'Waiting…'}
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-3 space-y-3">
          {!open && <p className="text-xs text-gray-500">Open a file to see its rows.</p>}
          {open && ['QUEUED', 'RUNNING'].includes(open.status) && <div className="flex items-center gap-2 text-sm text-indigo-300"><Loader2 size={14} className="animate-spin" /> {open.progress || 'Waiting…'}</div>}
          {open?.status === 'FAILED' && <div className="text-sm text-rose-300">{open.error}</div>}
          {open?.status === 'DONE' && c && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-gray-400">
                  {open.fileName} · phone column: {open.phoneColumn || '(none)'} · e-mail column: {open.emailColumn || '(none)'}
                  {open.rowsInFile > c.rows && <span className="text-amber-300"> · {n(open.rowsInFile - c.rows)} rows over your plan limit were not checked</span>}
                </div>
                <div className="flex gap-2">
                  <button onClick={() => download(open._id)} className="flex items-center gap-1 text-xs bg-emerald-600 rounded-lg px-3 py-1.5"><Download size={14} /> Excel ({info?.filters.find(f => f.key === filter)?.label || filter})</button>
                  {open.phoneColumn && <button onClick={() => numberCheck(open._id)} title={info?.numberCheck.connected ? '' : info?.numberCheck.reason} className="text-xs bg-white/10 rounded-lg px-3 py-1.5">Switched on? (paid add-on{info && !info.numberCheck.connected ? ', not connected' : ''})</button>}
                  <button onClick={() => remove(open._id)} className="flex items-center gap-1 text-xs bg-white/10 rounded-lg px-3 py-1.5"><Trash2 size={14} /> Delete</button>
                </div>
              </div>
              <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
                {stat('All rows', c.rows, 'all')}
                {open.phoneColumn && <>
                  {stat('Usable phones', c.phoneValid, 'valid')}
                  {stat('Mobiles', c.mobile, 'mobile')}
                  {stat('Landlines', c.landline, 'landline')}
                  {stat('Other countries', c.international, 'international')}
                  {stat('Wrong phones', c.phoneInvalid, 'invalid')}
                  {stat('Repeated phones', c.phoneDuplicate, 'duplicate')}
                  {stat('No phone', c.phoneMissing, 'missing')}
                  {stat('In my Lead Finder', c.inLeads, 'in_leads')}
                </>}
                {open.emailColumn && <>
                  {stat('E-mail receives mail', c.emailOk, 'email_ok')}
                  {stat('E-mail wrong / no mail server', c.emailInvalid + c.emailNoMail, 'email_bad')}
                  {stat('Repeated e-mails', c.emailDuplicate)}
                </>}
              </div>
              <div className="overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full text-xs">
                  <thead className="bg-white/5 text-gray-400">
                    <tr><th className="text-left p-2">Row</th>{open.headers.slice(0, 4).map(h => <th key={h} className="text-left p-2">{h}</th>)}<th className="text-left p-2">Phone</th><th className="text-left p-2">Check</th><th className="text-left p-2">E-mail</th></tr>
                  </thead>
                  <tbody>
                    {rows.list.map(r => (
                      <tr key={r._id} className="border-t border-white/5 align-top">
                        <td className="p-2 text-gray-500">{r.n}</td>
                        {open.headers.slice(0, 4).map((h, k) => <td key={h} className="p-2">{String(r.values?.[k] ?? '')}</td>)}
                        <td className="p-2 font-mono">{r.phone || '—'}{r.otherPhones?.length ? <div className="text-gray-500">{r.otherPhones.join(', ')}</div> : null}</td>
                        <td className="p-2">
                          <span className={r.phoneStatus === 'VALID' ? 'text-emerald-300' : r.phoneStatus === 'MISSING' ? 'text-gray-500' : 'text-amber-300'}>{PHONE_WORDS[r.phoneStatus]}</span>
                          {r.phoneType && <span className="text-gray-500"> · {r.phoneType.toLowerCase()}</span>}
                          {r.duplicateOf && <div className="text-gray-500">same as row {r.duplicateOf}</div>}
                          {r.phoneNote && <div className="text-gray-500">{r.phoneNote}</div>}
                          {r.inLeads && <div className="text-indigo-300">Lead Finder: {r.inLeads}</div>}
                        </td>
                        <td className="p-2">{r.email}{r.email && <div className="text-gray-500">{EMAIL_WORDS[r.emailStatus]}</div>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center gap-3 text-xs text-gray-400">
                <span>{n(rows.total)} rows</span>
                <button disabled={rows.page <= 1} onClick={() => loadRows(open._id, filter, rows.page - 1)} className="disabled:opacity-30">‹ Back</button>
                <span>page {rows.page} of {rows.pages || 1}</span>
                <button disabled={rows.page >= rows.pages} onClick={() => loadRows(open._id, filter, rows.page + 1)} className="disabled:opacity-30">Next ›</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
