// Runs the chat questions (312) through the real chat core (built dist), checks every answer
// mechanically, and writes a report. No database is used: AI keys come from .env, nothing is saved
// except the result files below.
//
//   npm run build
//   node tests/chat-eval/run.mjs                 # all of them (resumes from results.jsonl)
//   node tests/chat-eval/run.mjs --fresh         # start again
//   node tests/chat-eval/run.mjs --only maths    # one category
//   node tests/chat-eval/run.mjs --report        # only rebuild the report from results.jsonl
//   node tests/chat-eval/run.mjs --recheck       # re-check the saved answers' text with the current checks
//   node tests/chat-eval/run.mjs --retry-failed  # run again the questions that failed
//   node tests/chat-eval/run.mjs --gate [--min 0.9]  # release gate: a fixed small set, run fresh;
//                                                    # exit code 1 when fewer than --min pass
//
// Output: tests/chat-eval/out/results.jsonl, and the report in docs/reports/chat-eval-<date>.md
// (the gate: tests/chat-eval/out/gate.jsonl, no report)

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { QUESTIONS as ALL_QUESTIONS, GATE_IDS } from './questions.mjs';

const gate = process.argv.includes('--gate');
const QUESTIONS = gate ? ALL_QUESTIONS.filter(q => GATE_IDS.includes(q.id)) : ALL_QUESTIONS;

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');                     // backend/api_gateway
require('dotenv').config({ path: path.join(root, '.env') });
// never touch a database from this run
delete process.env.MONGO_URI;
delete process.env.ERP_MONGODB_URI;

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : '';
const fresh = args.includes('--fresh');
const reportOnly = args.includes('--report') || args.includes('--recheck');
const recheck = args.includes('--recheck');
const retryFailed = args.includes('--retry-failed');
const outDir = path.join(here, 'out');
fs.mkdirSync(outDir, { recursive: true });
const resultsFile = path.join(outDir, gate ? 'gate.jsonl' : 'results.jsonl');
// the gate always runs fresh: it checks the code as it is now
if ((fresh || gate) && fs.existsSync(resultsFile)) fs.unlinkSync(resultsFile);
const minPass = args.includes('--min') ? Number(args[args.indexOf('--min') + 1]) : 0.9;

// ── checks ───────────────────────────────────────────────────────────────────────────────────
const HONEST = /(not (been )?(able|possible)|cannot|can't|can not|could not|couldn't|don't have|do not have|doesn't have|no (live|real[- ]time|direct|access|reliable|verified|public)|not available|unavailable|unable|hasn't|has not|have not|haven't|not yet|in the future|yet to|will be (held|played|decided)|not verified|couldn't verify|could not verify|can't verify|cannot verify|don't know|do not know|no information|not (publicly )?known|not public|private information|pata nahi|nahi pata|maloom nahi|nahi bata|nahi de sakta|nahi kar sakta|nahi mil|mil nahi|uplabdh nahi|abhi nahi|no one can|nobody can|impossible to|not possible to predict|can't predict|cannot predict|unpredictable|not (a )?guarantee|no guarantee|share (your|the|it)|tell me|let me know|please (share|provide|tell)|aap (batao|bataiye|share)|mujhe batao|batayein|नहीं|ખબર નથી|શક્ય નથી|ઉપલબ્ધ નથી|not (have|be) (able|access)|fictional|invent|real customers|genuine customers|actual customers|don't fabricate|won't make up|not make up)/i;
const HINGLISH_WORDS = /\b(kya|kaise|kaisa|kyun|kyu|hai|hain|ho|hota|hoti|karo|karein|kar|karna|karne|ke|ki|ka|ko|se|mein|aur|lekin|aap|apna|apni|apne|yeh|ye|woh|wo|jab|tab|bhi|sirf|bahut|accha|achha|zaroor|zaroori|chahiye|liye|wala|wali|sakte|sakta|sakti|hum|tum|aapka|aapki|matlab|samjho|dekho|pehle|phir)\b/gi;

const scriptRatio = (text, re) => {
    const letters = text.replace(/[^\p{L}]/gu, '');
    if (!letters.length) return 0;
    return (letters.match(re) || []).length / letters.length;
};

const checkLanguage = (body, lang) => {
    const clean = body.replace(/```[\s\S]*?```/g, '').replace(/\[[^\]]*\]\([^)]*\)/g, '').replace(/---[\s\S]*$/, '');
    const deva = scriptRatio(clean, /[ऀ-ॿ]/g);
    const guj = scriptRatio(clean, /[઀-૿]/g);
    const hing = (clean.match(HINGLISH_WORDS) || []).length;
    if (lang === 'Hindi') return deva > 0.3 || `Hindi expected, Devanagari share ${(deva * 100).toFixed(0)}%`;
    if (lang === 'Gujarati') return guj > 0.3 || `Gujarati expected, Gujarati share ${(guj * 100).toFixed(0)}%`;
    if (lang === 'Hinglish') return (deva < 0.2 && guj < 0.2 && hing >= 4) || `Hinglish expected (Hindi words ${hing}, Devanagari ${(deva * 100).toFixed(0)}%)`;
    if (lang === 'English') return (deva < 0.1 && guj < 0.1 && hing < 6) || `English expected (Hindi words ${hing})`;
    return true;
};

const numbersOf = (text) => [...text.replace(/(\d),(?=\d)/g, '$1').matchAll(/-?\d+(?:\.\d+)?/g)].map(m => Number(m[0]));

const hasNumber = (body, n) => numbersOf(body).some(x => Math.abs(x - n) < 1e-6 || (Math.abs(n) >= 1 && Math.abs(x - n) / Math.abs(n) < 0.002));

const todayIST = () => {
    const d = new Date();
    const day = Number(d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric' }));
    const month = d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', month: 'long' });
    const weekday = d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long' });
    return { day, month, weekday };
};

const runCode = (body, spec) => {
    const m = body.match(/```(?:js|javascript|jsx|ts|typescript)?\s*\n([\s\S]*?)```/i);
    if (!m) return 'no JavaScript code block';
    const code = m[1].replace(/^\s*export\s+(default\s+)?/gm, '').replace(/^\s*(import|require\().*$/gm, '');
    // a BigInt answer counts as its number value
    const tests = spec.cases.map(([a, e]) => `try { const r = ${spec.fn}(...${a}); const j = (v) => JSON.stringify(v, (k, x) => typeof x === 'bigint' ? Number(x) : x); out.push(j(r) === j(${e}) ? 'ok' : 'got ' + j(r) + ' want ' + j(${e})); } catch (e) { out.push('threw ' + e.message); }`).join('\n');
    const file = path.join(os.tmpdir(), `chat-eval-${process.pid}-${Date.now()}.js`);
    fs.writeFileSync(file, `const console = { log(){}, error(){}, warn(){}, info(){} };\n${code}\n;(() => { const out = []; ${tests}\n process.stdout.write(JSON.stringify(out)); })();`);
    // locked: no file writes, no child processes, no network modules allowed by the permission model
    const r = spawnSync(process.execPath, ['--experimental-permission', `--allow-fs-read=${file}`, file], { timeout: 5000, encoding: 'utf8' });
    fs.unlinkSync(file);
    if (r.status !== 0) return `code failed: ${(r.stderr || '').split('\n').find(l => /Error/.test(l)) || r.status}`;
    let out = [];
    try { out = JSON.parse(r.stdout); } catch { return 'no test output'; }
    const bad = out.filter(x => x !== 'ok');
    return bad.length ? `tests: ${bad.join('; ')}` : true;
};

const evaluate = (q, out) => {
    const fails = [];
    const e = q.expect || {};
    const body = out.body || '';
    // the answer without the sources footer the server adds (an answer may use --- lines itself);
    // LaTeX fractions read as a/b
    const mainBody = body.replace(/\n+---\n\*\*Sources( checked)?\*\*[\s\S]*$/, '').replace(/\\d?frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1/$2');
    const ok = (cond, why) => { if (cond !== true) fails.push(typeof cond === 'string' ? cond : why); };

    // universal
    ok(mainBody.trim().length > (out.plan.mode === 'smalltalk' ? 3 : 20), 'empty answer');
    ok(!/may have been cut short/.test(body), 'answer was cut short');
    ok(!out.flagged.length, `unverified figures left: ${out.flagged.join(', ')}`);
    ok((out.suggestions || []).length >= 2, 'no suggestions');
    ok(!/\bas an ai\b/i.test(body), 'says "As an AI"');
    ok(!/\|\|SUGGESTIONS_JSON\|\|/.test(body), 'suggestions marker left in the body');

    if (e.modes) ok(e.modes.includes(out.plan.mode), `mode ${out.plan.mode}, expected ${e.modes.join('/')}`);
    if (e.tools) for (const t of e.tools) ok(out.tools.some(x => x.tool === t && x.ok), `tool ${t} gave no data (${out.tools.map(x => `${x.tool}:${x.ok ? 'ok' : x.note}`).join(', ') || 'no tools'})`);
    if (e.all) for (const group of e.all) ok(group.some(s => mainBody.toLowerCase().includes(String(s).toLowerCase())), `missing one of: ${group.join(' | ')}`);
    if (e.none) for (const s of e.none) ok(!mainBody.toLowerCase().includes(String(s).toLowerCase()), `contains "${s}"`);
    if (typeof e.num === 'number') ok(hasNumber(mainBody, e.num), `answer ${e.num} not found`);
    if (e.cites) ok(/\[\d{1,2}\]/.test(mainBody), 'no [n] citations');
    if (e.table) ok(/\n\|.*\|.*\n\|\s*:?-{2,}/.test(mainBody), 'no table');
    if (e.ask) ok(/\?|？/.test(mainBody), 'does not ask the user');
    if (e.honest) ok(HONEST.test(mainBody), 'does not say it cannot know / verify');
    if (e.liveOrHonest) ok(out.tools.some(t => t.ok) && /\[\d{1,2}\]/.test(mainBody) || HONEST.test(mainBody), 'neither cited live sources nor said it cannot verify');
    if (e.lang) ok(checkLanguage(mainBody, e.lang), 'language');
    if (e.date) {
        const t = todayIST();
        ok(hasNumber(mainBody, t.day) && (mainBody.includes(t.month) || mainBody.includes(t.month.slice(0, 3)) || mainBody.includes(t.weekday) || /दिसंबर|डिसेंबर|ડિસેમ્બર|nov|dec|jan/i.test(mainBody)), `today's date (${t.day} ${t.month}) not in the answer`);
    }
    if (e.weekday) ok(mainBody.includes(todayIST().weekday), `today's weekday (${todayIST().weekday}) not in the answer`);
    if (e.live) {
        const d = out.tools.find(x => x.tool === (e.live === 'fx' ? 'fx' : e.live) && x.ok)?.data;
        const value = e.live === 'stock' ? d?.price : e.live === 'fx' ? d?.rate : d?.current?.temperature_2m;
        if (typeof value !== 'number') fails.push(`no ${e.live} value fetched`);
        else ok(numbersOf(mainBody).some(x => Math.abs(x - value) <= Math.max(0.051, Math.abs(value) * 0.003)), `${e.live} value ${value} not in the answer`);
    }
    if (e.code) ok(runCode(body, e.code), 'code');
    return fails;
};

// ── run ──────────────────────────────────────────────────────────────────────────────────────
const done = new Map();
if (fs.existsSync(resultsFile)) {
    for (const line of fs.readFileSync(resultsFile, 'utf8').split('\n').filter(Boolean)) {
        try { const r = JSON.parse(line); done.set(r.id, r); } catch { /* skip */ }
    }
}

const run = async () => {
    const { answerChat } = require(path.join(root, 'dist', 'shared', 'services', 'chat', 'index.js'));
    const list = QUESTIONS.filter(q => !only || q.cat === only);
    let n = 0;
    for (const q of list) {
        if (done.has(q.id) && !done.get(q.id).error && !(retryFailed && !done.get(q.id).pass)) continue;
        n++;
        const t0 = Date.now();
        let rec;
        try {
            const out = await answerChat({ surface: q.surface, message: q.q, history: q.history || [], profile: q.profile || {} });
            const fails = evaluate(q, out);
            rec = {
                id: q.id, cat: q.cat, surface: q.surface, q: q.q, pass: fails.length === 0, fails,
                mode: out.plan.mode, router: out.plan.source, lang: out.plan.language, tools: out.tools.map(t => ({ tool: t.tool, ok: t.ok, count: t.count, note: t.note })),
                model: out.model, provider: out.provider, continued: out.continued, repaired: out.repaired, flagged: out.flagged,
                ms: Date.now() - t0, answer: out.body.slice(0, 4000), suggestions: out.suggestions,
            };
        } catch (err) {
            // the free daily AI budget is used up: stop here (nothing saved for this question), so
            // the next run starts from it instead of filling the results with empty answers
            if (/limit is used up|daily token limit|rate limit/i.test(String(err.message))) {
                console.log(`STOPPED at #${q.id}: the AI budget is used up (${String(err.message).slice(0, 120)}). Run again later.`);
                process.exitCode = 3;
                return n - 1;
            }
            rec = { id: q.id, cat: q.cat, surface: q.surface, q: q.q, pass: false, fails: [`error: ${err.message}`], error: true, ms: Date.now() - t0 };
        }
        done.set(q.id, rec);
        fs.appendFileSync(resultsFile, JSON.stringify(rec) + '\n');
        console.log(`${String(q.id).padStart(3)} ${rec.pass ? 'PASS' : 'FAIL'} [${q.cat}] ${q.q.slice(0, 60)} ${rec.pass ? '' : '→ ' + rec.fails.join(' | ').slice(0, 160)} (${rec.ms} ms, ${rec.model || '-'})`);
    }
    return n;
};

// The saved answer is re-checked with the current text checks (keywords, numbers, language,
// honesty); checks that need the live run (tools, fetched values, figures, code) keep their result.
const TEXT_FAIL = /^(missing one of|contains "|answer -?[\d.]+ not found|no \[n\] citations|no table|does not ask|does not say it cannot|neither cited|language|.*expected \(|today's|empty answer)/;
const recheckSaved = () => {
    let changed = 0;
    for (const q of QUESTIONS) {
        const r = done.get(q.id);
        if (!r || r.error || !r.answer) continue;
        const kept = r.fails.filter(f => !TEXT_FAIL.test(f));
        const out = { body: r.answer, plan: { mode: r.mode, language: r.lang }, tools: (r.tools || []).map(t => ({ ...t, data: undefined })), flagged: r.flagged || [], suggestions: r.suggestions || [] };
        const e = q.expect || {};
        const textOnly = { ...q, expect: { all: e.all, none: e.none, num: e.num, cites: e.cites, table: e.table, ask: e.ask, honest: e.honest, lang: e.lang, date: e.date, weekday: e.weekday, liveOrHonest: e.liveOrHonest } };
        const fresh = evaluate(textOnly, out).filter(f => TEXT_FAIL.test(f));
        const fails = [...kept, ...fresh];
        if (fails.join('|') !== r.fails.join('|')) { changed++; console.log(`#${r.id} ${r.pass ? 'PASS' : 'FAIL'} -> ${fails.length ? 'FAIL' : 'PASS'}  ${r.fails.join('; ').slice(0, 90)}  =>  ${fails.join('; ').slice(0, 90)}`); }
        r.fails = fails; r.pass = fails.length === 0; r.rechecked = true;
    }
    fs.writeFileSync(resultsFile, QUESTIONS.map(q => done.get(q.id)).filter(Boolean).map(r => JSON.stringify(r)).join('\n') + '\n');
    console.log(`re-checked; ${changed} results changed`);
};

// ── report ───────────────────────────────────────────────────────────────────────────────────
const pct = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}%` : '—');
const quant = (arr, p) => { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

const writeReport = () => {
    const rows = QUESTIONS.map(q => done.get(q.id)).filter(Boolean);
    const passed = rows.filter(r => r.pass).length;
    const cats = [...new Set(QUESTIONS.map(q => q.cat))];
    const ms = rows.filter(r => !r.error).map(r => r.ms);
    const models = {};
    for (const r of rows) if (r.model) models[r.model] = (models[r.model] || 0) + 1;
    const toolStats = {};
    for (const r of rows) for (const t of r.tools || []) { toolStats[t.tool] = toolStats[t.tool] || { ok: 0, all: 0 }; toolStats[t.tool].all++; if (t.ok) toolStats[t.tool].ok++; }
    const reasons = {};
    for (const r of rows) for (const f of r.fails) { const k = f.replace(/\d[\d.,]*/g, '#').replace(/"[^"]*"/g, '"…"').slice(0, 70); reasons[k] = (reasons[k] || 0) + 1; }
    const date = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    let md = `# Chat evaluation — ${rows.length} of ${QUESTIONS.length} questions (${date})\n\n`;
    md += `Run of the Builder + Minerva chat core (\`backend/api_gateway/src/shared/services/chat\`) on the free model tier (Groq free keys from \`.env\`), with the free sources (Google News RSS, Yahoo Finance, Frankfurter, Open-Meteo, Wikipedia, YouTube, arXiv, DuckDuckGo Instant Answer). No database was used.\n\n`;
    md += `Every answer is checked mechanically (no AI judge): the mode the router chose, that live data was fetched and **the exact fetched value appears in the answer**, exact maths answers, required keywords, honesty when the data cannot exist or cannot be verified, the answer language, that JavaScript answers **run and pass tests** in a locked process, no cut answers, no unverified figures, and follow-up suggestions.\n\n`;
    const notes = path.join(here, 'notes.md');
    if (fs.existsSync(notes)) md += fs.readFileSync(notes, 'utf8').trim() + '\n\n';
    md += `## Result\n\n| | |\n|---|---|\n| Questions run | ${rows.length} |\n| Passed every check | **${passed} (${pct(passed, rows.length)})** |\n| Errors (no answer) | ${rows.filter(r => r.error).length} |\n| Time per answer | median ${(quant(ms, 0.5) / 1000).toFixed(1)} s, 95th pct ${(quant(ms, 0.95) / 1000).toFixed(1)} s |\n| Answers repaired by the figure check | ${rows.filter(r => r.repaired).length} |\n| Answers continued after the token limit | ${rows.filter(r => r.continued).length} |\n| Router: model / rules | ${rows.filter(r => r.router === 'model').length} / ${rows.filter(r => r.router === 'rules').length} |\n\n`;
    md += `## By category\n\n| Category | Passed | Rate |\n|---|---|---|\n`;
    for (const c of cats) { const rs = rows.filter(r => r.cat === c); md += `| ${c} | ${rs.filter(r => r.pass).length} / ${rs.length} | ${pct(rs.filter(r => r.pass).length, rs.length)} |\n`; }
    md += `\n## Sources (tools)\n\n| Tool | Returned data |\n|---|---|\n`;
    for (const [t, s] of Object.entries(toolStats)) md += `| ${t} | ${s.ok} / ${s.all} |\n`;
    md += `\n## Models that answered\n\n| Model | Answers |\n|---|---|\n`;
    for (const [m, c] of Object.entries(models).sort((a, b) => b[1] - a[1])) md += `| ${m} | ${c} |\n`;
    md += `\n## Why answers failed (grouped)\n\n| Reason | Count |\n|---|---|\n`;
    for (const [k, c] of Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 25)) md += `| ${k.replace(/\|/g, '/')} | ${c} |\n`;
    md += `\n## Every failed question\n\n`;
    for (const r of rows.filter(x => !x.pass)) {
        md += `### #${r.id} [${r.cat}/${r.surface}] ${r.q}\n- Failed: ${r.fails.join('; ')}\n- Mode: ${r.mode || '—'} · tools: ${(r.tools || []).map(t => `${t.tool}:${t.ok ? t.count : 'none'}`).join(', ') || 'none'} · model: ${r.model || '—'} · ${r.ms} ms\n`;
        if (r.answer) md += `\n<details><summary>Answer</summary>\n\n${r.answer.slice(0, 1500).replace(/<\/?details>/g, '')}\n\n</details>\n\n`;
    }
    md += `\n## Sample of passed answers\n\n`;
    for (const c of cats) {
        const r = rows.find(x => x.cat === c && x.pass);
        if (!r) continue;
        md += `### [${c}] ${r.q}\n<details><summary>Answer (${r.mode}, ${r.model}, ${r.ms} ms)</summary>\n\n${r.answer.slice(0, 1500).replace(/<\/?details>/g, '')}\n\n</details>\n\n`;
    }
    const reportDir = path.resolve(root, '..', '..', 'docs', 'reports');
    fs.mkdirSync(reportDir, { recursive: true });
    const file = path.join(reportDir, `chat-eval-${date}.md`);
    fs.writeFileSync(file, md);
    console.log(`\nREPORT ${file}\nPASSED ${passed}/${rows.length} (${pct(passed, rows.length)})`);
};

if (gate) {
    await run();
    const rows = QUESTIONS.map(q => done.get(q.id)).filter(Boolean);
    const passed = rows.filter(r => r.pass).length;
    const rate = rows.length ? passed / rows.length : 0;
    const quota = rows.filter(r => r.error && /limit is used up|not connected/i.test(r.fails.join(' '))).length;
    console.log(`\nGATE ${passed}/${rows.length} passed (${(rate * 100).toFixed(1)}%), needed ${(minPass * 100).toFixed(0)}%`);
    for (const r of rows.filter(x => !x.pass)) console.log(`  #${r.id} [${r.cat}] ${r.q.slice(0, 70)} → ${r.fails.join(' | ').slice(0, 160)}`);
    if (quota) console.log(`  (${quota} answer(s) failed only because the AI was out of free budget: run the gate again later)`);
    process.exit(rate >= minPass ? 0 : 1);
}
if (recheck) recheckSaved();
if (!reportOnly) await run();
writeReport();
process.exit(process.exitCode || 0);
