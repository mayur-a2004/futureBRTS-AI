import { askModel } from '../../shared/services/chat/llm';
import { wikiTool, SourceItem } from '../../shared/services/chat/tools';
import { quoteOnPage, AskFn } from '../minerva/bookQuestions';

// The worked answer ("hal") of a roadmap task, written only from a real source.
//   1. The source is read first (Wikipedia: search + the page lines that match the task).
//   2. The AI writes the steps from that text only, and copies for every step the exact sentence
//      of the source it rests on.
//   3. Every quote is looked up in the source text. A step whose quote is not there is dropped.
//   4. No step left (or no source found) → NO_SOURCE: nothing is shown as an answer.
// The answer is labelled as the AI's, checked against the named source; it is not a teacher's.

export interface SolutionStep { text: string; quote: string; source: number }
export interface TaskSolution {
    status: 'CHECKED' | 'NO_SOURCE';
    steps: SolutionStep[];
    sources: { title: string; url: string; source: string }[];
    dropped: number;
    model: string;
    madeAt: Date;
    note?: string;
}

export type SourceFn = (query: string, focus: string) => Promise<SourceItem[]>;

const wikiSources: SourceFn = async (query, focus) => {
    const r = await wikiTool(query, 'en', focus);
    return r.ok ? r.items.filter(i => i.url && i.text) : [];
};

const clip = (s: any, n: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

const parseJson = (text: string): any => {
    const t = String(text || '');
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b <= a) return null;
    try { return JSON.parse(t.slice(a, b + 1)); } catch { return null; }
};

export const solveTask = async (o: {
    title: string; description?: string; roadmapTitle?: string;
    ask?: AskFn; sources?: SourceFn;
}): Promise<TaskSolution> => {
    const ask = o.ask || askModel;
    const find = o.sources || wikiSources;
    const title = clip(o.title, 200);
    const focus = clip(`${o.title} ${o.description || ''}`, 400);
    const empty = (note: string, model = ''): TaskSolution => ({ status: 'NO_SOURCE', steps: [], sources: [], dropped: 0, model, madeAt: new Date(), note });

    // the task's own words first; then with the roadmap's title for context
    let found = await find(title, focus);
    if (!found.length && o.roadmapTitle) found = await find(clip(`${o.title} ${o.roadmapTitle}`, 200), focus);
    found = found.slice(0, 2);
    if (!found.length) return empty('No source page was found for this task, so no answer is given.');

    const sourceBlock = found.map((s, i) => `[${i + 1}] ${s.title} (${s.url})\n${clip(s.text, 2500)}`).join('\n\n');
    const res = await ask([
        {
            role: 'system',
            content: 'You write the worked answer of a learning task for a student, using ONLY the source text given. ' +
                'Answer as JSON: {"steps":[{"text":"one step of the answer, in simple words","quote":"the exact sentence of the source this step rests on, copied letter for letter","source":1}]}. ' +
                'At most 6 steps. Every step needs a quote copied exactly from the source text (no change, no "..."). ' +
                'If the source does not hold the answer, answer {"steps":[]}. Do not add facts that are not in the source.',
        },
        { role: 'user', content: `TASK: ${title}\n${clip(o.description, 600)}\n\nSOURCE TEXT:\n${sourceBlock}` },
    ], { tier: 'answer', json: true, maxTokens: 1400, temperature: 0.1, strong: true });

    const raw: any[] = Array.isArray(parseJson(res.text)?.steps) ? parseJson(res.text).steps : [];
    const steps: SolutionStep[] = [];
    let dropped = 0;
    for (const s of raw.slice(0, 8)) {
        const text = clip(s?.text, 800), quote = clip(s?.quote, 600);
        const idx = Number(s?.source) || 1;
        const src = found[idx - 1];
        if (!text || !src || !quoteOnPage(quote, String(src.text || ''))) { dropped++; continue; }
        steps.push({ text, quote, source: idx });
    }
    const sources = found.map(s => ({ title: s.title, url: s.url, source: s.source || '' }));
    if (!steps.length) {
        return { ...empty('The AI could not back any step with a sentence of the source, so no answer is given.', res.model), sources, dropped };
    }
    return { status: 'CHECKED', steps, sources, dropped, model: res.model, madeAt: new Date() };
};
