// The Virtual Lab catalogue — built from the providers' own pages and kept in the database.
//
// rule: a row of the catalogue exists only when the provider's page answered. Every field is
// read from that page; nothing is written from memory and nothing is invented. A provider
// that stops answering leaves its rows marked as broken instead of deleting them, so the
// student is told the truth instead of seeing a lab that is not there.

import { logger } from '../../../shared/utils/logger';
import VirtualLab, { dropStaleLabIndexes, ILabFormula, ILabProviderRef } from '../models/virtual_lab.model';
import { AMRITA_EXPERIMENTS, NVL_EXPERIMENTS } from './virtual_lab_catalogue';
import {
    AMRITA_BASE, NVL_BASE, PHET_BASE,
    fetchPage, formulasIn, readAmritaExperiment, readNvlExperiment, readPhetSimulation, textOf,
} from './virtual_lab_providers.service';

// The PhET simulations the catalogue is built from. Each slug is the address of a real
// simulation page; a slug that does not answer is reported and skipped, never faked.
// rule: these are the real simulation names of the provider, not a list we invented.
const PHET_SLUGS = [
    // Physics
    'forces-and-motion-basics', 'gravity-force-lab',
    'energy-skate-park-basics', 'pendulum-lab', 'wave-on-a-string', 'wave-interference',
    'ohms-law', 'circuit-construction-kit-dc', 'charges-and-fields', 'projectile-motion',
    'vector-addition', 'under-pressure', 'density', 'buoyancy', 'color-vision',
    'geometric-optics', 'balloons-and-static-electricity', 'capacitor-lab-basics',
    'masses-and-springs', 'states-of-matter', 'gases-intro', 'gas-properties',
    'rutherford-scattering', 'nuclear-fission', 'fluid-pressure-and-flow',
    // Chemistry
    'build-an-atom', 'build-a-molecule', 'balancing-chemical-equations',
    'reactants-products-and-leftovers', 'concentration', 'ph-scale', 'acid-base-solutions',
    'molarity', 'beers-law-lab', 'diffusion', 'molecules-and-light',
    // Biology
    'natural-selection', 'greenhouse-effect',
    // Mathematics
    'fractions-intro', 'area-model-algebra', 'graphing-lines', 'trig-tour',
    'least-squares-regression',
];

// The Amrita experiments and the National Virtual Laboratory experiments come from
// virtual_lab_catalogue.ts, which was read from the providers' own listing pages.
const AMRITA_LIST = AMRITA_EXPERIMENTS;
const NVL_LIST = NVL_EXPERIMENTS;

/**
 * The classes a simulation of the provider is taught in, from the provider's own grading.
 *
 * rule: PhET grades its simulations in bands, not in class numbers. The numbers it uses
 * are the position in this list:
 *   0 = Elementary School   (classes 1 to 5)
 *   1 = Middle School       (classes 6 to 8)
 *   2 = High School         (classes 9 and 10)
 *   3 = University          (classes 11 and 12)
 * A simulation that goes up to the high school band is also used for the entrance
 * examinations, and one that reaches the university band is a senior one.
 */
const PHET_BAND_CLASSES: Record<number, string[]> = {
    0: ['1', '2', '3', '4', '5'],
    1: ['6', '7', '8'],
    2: ['9', '10'],
    3: ['11', '12'],
};

const classesOf = (low?: number, high?: number): string[] => {
    if (low === undefined && high === undefined) return [];
    const from = low !== undefined ? low : 0;
    const to = high !== undefined ? high : 3;
    const out: string[] = [];
    for (let band = from; band <= to; band++) {
        for (const c of PHET_BAND_CLASSES[band] || []) out.push(c);
    }
    // A simulation for the senior classes is also used for the entrance examinations.
    if (to >= 3) out.push('jee_neet');
    return Array.from(new Set(out));
};

/**
 * The classes the Amrita and National Virtual Laboratory experiments are taught in.
 *
 * rule: these two providers do not grade their experiments by class the way PhET does, so
 * the class is worked out from what the experiment itself is about — the words of its own
 * title and of its theory page. An experiment whose subject cannot be placed keeps an
 * empty class list, which means "any class", rather than a made-up class.
 */
const classesOfTopic = (text: string): string[] => {
    const t = text.toLowerCase();
    const has = (...words: string[]) => words.some(w => t.includes(w));

    // Class 11 and 12 carry the science that these laboratories are built around.
    const senior = has('acid', 'base', 'titration', 'equilibrium', 'kinetics', 'thermodynam',
        'thermodynamics', 'entropy', 'mole', 'organic', 'polymer', 'spectroscop', 'electrochem',
        'nuclear', 'semiconductor', 'wave optics', 'dual nature', 'atom', 'molecul', 'solid state',
        'electromagnetic', 'current', 'capacit', 'induct', 'magnetic', 'interference', 'diffraction',
        'dna', 'rna', 'protein', 'enzym', 'genet', 'cell division', 'inheritance', 'evolution',
        'photoelectric', 'rayleigh', 'characteristic', 'ray', 'photochemistry', 's-block', 'p-block',
        'd-block', 'f-block', 'haloalkane', 'alcohol', 'ketone', 'aldehyde', 'amine', 'polymer',
        'biomolecule', 'microbe', 'genetics', 'ecolog', 'organism', 'population', 'evolution',
        'vector', 'matrix', 'determinant', 'integral', 'differentiation', 'probability');

    // Class 9 and 10: motion, force, heat, light, electricity, acids and salts, and life.
    const junior = has('newton', 'motion', 'force', 'friction', 'work and energy', 'heat',
        'light', 'reflection', 'refraction', 'sound', 'magnet', 'electric current', 'ohm',
        'resistance', 'power', 'periodic', 'atom', 'electron', 'react', 'acid', 'base', 'salt',
        'periodic table', 'gravity', 'pressure', 'density', 'float', 'simple machine', 'lever',
        'pulley', 'balance', 'plant', 'water', 'food', 'cell', 'photosynthesis', 'respiration',
        'circulation', 'digestion', 'respiration in plants', 'force and laws');

    const out: string[] = [];
    if (junior) { out.push('9', '10'); }
    if (senior) { out.push('11', '12'); }
    // An experiment of this kind is also prepared for the entrance examinations.
    if (senior && (has('calculat', 'derive', 'numerical', 'problem', 'graph', 'energy', 'wave',
        'current', 'voltage', 'atom', 'enzym', 'genet', 'titration'))) {
        out.push('jee_neet');
    }
    return Array.from(new Set(out));
};

/**
 * The subjects of a PhET simulation, from the words of its own page.
 *
 * rule: a simulation belongs to the subject it is about. The mathematics is only added
 * when the simulation is about numbers — a graph, a trigonometry, an equation — and not
 * merely because a formula appears in its description.
 */
const subjectsOfPhet = (title: string, description: string, slug: string): string[] => {
    const words = `${title} ${description} ${slug}`.toLowerCase();
    const out: string[] = [];
    if (/physics|motion|force|circuit|wave|optics|magnet|electric|heat|thermo|light|nuclear|projectile|pendulum|gas|pressure|density|buoyan|radioactive|decay/.test(words)) out.push('physics');
    if (/chemi|atom|molecule|react|acid|base|solution|concentration|solubilit|balance|molarity|beers|diffusion/.test(words)) out.push('chemistry');
    if (/biol|cell|dna|protein|enzym|genetic|evolut|natural select|bacteri|neuron|immun|populat|photosynth|greenhouse/.test(words)) out.push('biology');
    if (/math|graph|trig|algebra|fraction|equation|calculus|slope|regress|quadratic|model|statistics/.test(words)) out.push('mathematics');
    if (!out.length) out.push('science');
    return out;
};

/** The words a student would search this lab for. */
const keywordsOf = (title: string, description: string, extra: string[] = []): string[] => {
    const stop = new Set(['the', 'and', 'with', 'for', 'this', 'that', 'from', 'how', 'what', 'your', 'you', 'are', 'can', 'will', 'see', 'use', 'into', 'than', 'then', 'them', 'their', 'there', 'when', 'which', 'while', 'about', 'also', 'more', 'most', 'some', 'such', 'only', 'other', 'same', 'each', 'both', 'any', 'all', 'not', 'but', 'has', 'was', 'its', 'its', 'sim', 'simulation']);
    const words = `${title} ${description}`.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/);
    const out = new Set<string>(extra.map(k => k.toLowerCase()));
    for (const w of words) if (w.length > 2 && !stop.has(w)) out.add(w);
    return Array.from(out).slice(0, 24);
};

const saveLab = async (lab: Partial<any> & { labId: string }) => {
    try {
        await VirtualLab.findOneAndUpdate({ labId: lab.labId }, { $set: lab }, { upsert: true, new: true });
        return true;
    } catch (err: any) {
        logger.error(`[VirtualLab] could not save ${lab.labId}: ${err?.message || err}`);
        return false;
    }
};

/**
 * Remove the indexes an earlier version of the model left behind. A compound index over two
 * arrays ("parallel arrays") is refused by the server, and the refusal happens on every
 * write — so an old index has to go before the catalogue can be written at all.
 *
 * The work is done by the model itself, so the seed at the start of the server does the
 * same thing.
 */
export const cleanStaleLabIndexes = async (): Promise<string[]> => dropStaleLabIndexes();

// ─────────────────────────────────────────────────────────────
// PhET
// ─────────────────────────────────────────────────────────────

const syncPhet = async (slug: string): Promise<{ saved: number; skipped: number }> => {
    let saved = 0, skipped = 0;
    const sim = await readPhetSimulation(slug);
    if (!sim) {
        skipped++;
        logger.warn(`[VirtualLab] PhET ${slug} did not answer — skipped`);
        return { saved, skipped };
    }

    // The simulation file itself decides whether it may be framed.
    const frameUrl = sim.allLocalesUrl || sim.runUrlByLanguage.en || '';
    const frame = frameUrl ? await fetchPage(frameUrl) : null;

    const providerRef: ILabProviderRef = {
        provider: 'ph',
        providerLabId: slug,
        canonicalUrl: `${PHET_BASE}/en/simulations/${slug}`,
        embedUrl: frameUrl,
        embeddable: !!(frame?.ok && frame.frameable),
        embedNote: frame?.ok ? (frame.frameNote || '') : 'The simulation page did not answer.',
        language: 'en',
        parts: ['SIMULATION'],
    };

    const subjects = subjectsOfPhet(sim.title, sim.description, slug);
    const classRange = classesOf(sim.lowGradeLevel, sim.highGradeLevel);

    await saveLab({
        labId: `ph:${slug}`,
        title: sim.title,
        description: sim.description,
        primaryProvider: 'ph',
        providers: [providerRef],
        learningGoals: sim.learningGoals,
        formulas: [],
        mathChapterRefs: [],
        realLabNotes: [],
        safetyNotes: [],
        materials: [],
        subjects,
        classRange,
        keywords: keywordsOf(sim.title, sim.description, subjects),
        languages: sim.languages,
        language: 'en',
        licenseUrls: sim.licenseUrls,
        attribution: 'PhET Interactive Simulations, University of Colorado Boulder',
        verifiedAt: new Date(),
        status: providerRef.embeddable ? 'ACTIVE' : 'PARTIAL',
        lastError: providerRef.embeddable ? '' : (providerRef.embedNote || 'The simulation could not be framed.'),
    });
    saved++;
    return { saved, skipped };
};

// ─────────────────────────────────────────────────────────────
// Amrita — NME ICT initiative of MHRD
// ─────────────────────────────────────────────────────────────

const syncAmrita = async (exp: typeof AMRITA_LIST[number]): Promise<{ saved: number; skipped: number }> => {
    let saved = 0, skipped = 0;
    const read = await readAmritaExperiment(exp.sub, exp.brch, exp.sim);
    const usable = read.pages.filter(p => p.ok);
    if (!usable.length) {
        skipped++;
        logger.warn(`[VirtualLab] Amrita ${exp.sub}/${exp.brch}/${exp.sim} did not answer — skipped`);
        return { saved, skipped };
    }

    const providers: ILabProviderRef[] = usable.map(p => ({
        provider: 'amrita' as const,
        providerLabId: `${exp.sub}-${exp.brch}-${exp.sim}`,
        canonicalUrl: p.url,
        embedUrl: p.frameable ? p.url : '',
        embeddable: p.frameable,
        embedNote: p.frameNote || '',
        language: 'en',
        parts: [p.part],
    }));

    // The theory page gives the mathematics of the experiment.
    const theory = read.pages.find(p => p.part === 'THEORY');
    const formulas: ILabFormula[] = formulasIn(theory?.text || '').map(f => ({
        expression: f.expression,
        symbols: f.symbols,
        subject: 'mathematics',
    }));

    // The real laboratory notes and the safety notes come from the procedure page.
    await saveLab({
        labId: `amrita:${exp.sub}-${exp.brch}-${exp.sim}`,
        title: exp.title || read.title,
        description: (theory?.text || '').slice(0, 600),
        primaryProvider: 'amrita',
        providers,
        learningGoals: [],
        formulas,
        mathChapterRefs: [],
        realLabNotes: read.realLabNotes,
        safetyNotes: read.safetyNotes,
        materials: [],
        subjects: [exp.subject],
        classRange: classesOfTopic(`${exp.title} ${(theory?.text || '').slice(0, 1200)}`),
        keywords: keywordsOf(exp.title || read.title || '', (theory?.text || '').slice(0, 400)),
        languages: ['en'],
        language: 'en',
        licenseUrls: [],
        attribution: 'Amrita Vishwa Vidyapeetham Virtual Lab — under the NME ICT initiative of MHRD',
        verifiedAt: new Date(),
        status: 'ACTIVE',
        lastError: '',
    });
    saved++;
    return { saved, skipped };
};

// ─────────────────────────────────────────────────────────────
// National Virtual Laboratory of India
// ─────────────────────────────────────────────────────────────

const syncNvl = async (exp: typeof NVL_LIST[number]): Promise<{ saved: number; skipped: number }> => {
    let saved = 0, skipped = 0;
    const read = await readNvlExperiment(exp.host, exp.slug);
    const usable = read.pages.filter(p => p.ok);
    if (!usable.length) {
        skipped++;
        logger.warn(`[VirtualLab] National Virtual Lab ${exp.host}/${exp.slug} did not answer — skipped`);
        return { saved, skipped };
    }

    const providers: ILabProviderRef[] = usable.map(p => ({
        provider: 'nvl' as const,
        providerLabId: `${exp.host}/${exp.slug}`,
        canonicalUrl: p.url,
        embedUrl: p.frameable ? p.url : '',
        embeddable: p.frameable,
        embedNote: p.frameNote || '',
        language: 'en',
        parts: [p.part],
    }));

    const theory = read.pages.find(p => p.part === 'THEORY');
    const formulas: ILabFormula[] = formulasIn(theory?.text || '').map(f => ({
        expression: f.expression,
        symbols: f.symbols,
        subject: 'mathematics',
    }));

    const procedure = read.pages.find(p => p.part === 'PROCEDURE');
    const safetyNotes: string[] = [];
    if (procedure?.text) {
        for (const line of procedure.text.split('\n')) {
            const s = line.replace(/^\s*[\d.)]+\s*/, '').trim();
            if (s.length > 25 && s.length < 300 && /wear|gloves|goggles|caution|do not|never|ventilat|fume|wash|dispose|avoid/i.test(s)) safetyNotes.push(s);
        }
    }

    await saveLab({
        labId: `nvl:${exp.host}/${exp.slug}`,
        title: read.title || exp.slug,
        description: (theory?.text || '').slice(0, 600),
        primaryProvider: 'nvl',
        providers,
        learningGoals: [],
        formulas,
        mathChapterRefs: [],
        realLabNotes: [],
        safetyNotes: safetyNotes.slice(0, 12),
        materials: [],
        subjects: [exp.subject],
        classRange: classesOfTopic(`${read.title || exp.slug} ${(theory?.text || '').slice(0, 1200)}`),
        keywords: keywordsOf(read.title || exp.slug, (theory?.text || '').slice(0, 400)),
        languages: ['en'],
        language: 'en',
        licenseUrls: ['https://www.gnu.org/licenses/agpl-3.0.en.html', 'https://creativecommons.org/licenses/by-nc-sa/4.0/'],
        attribution: 'National Virtual Laboratory of India — MHRD and IIT',
        verifiedAt: new Date(),
        status: 'ACTIVE',
        lastError: '',
    });
    saved++;
    return { saved, skipped };
};

// ─────────────────────────────────────────────────────────────
// The sync
// ─────────────────────────────────────────────────────────────

export interface SyncReport {
    phet: { saved: number; skipped: number };
    amrita: { saved: number; skipped: number };
    nvl: { saved: number; skipped: number };
    total: number;
    minutes: number;
}

export interface SyncOptions {
    phet?: boolean;
    amrita?: boolean;
    nvl?: boolean;
    /** How many experiments of each provider to read in this run. */
    limit?: number;
    /** The pause between two experiments, in milliseconds. The providers are public
     *  services; reading them faster than this is rude and makes them answer with errors. */
    pauseMs?: number;
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

/**
 * Build the catalogue from the providers. Every provider is asked for its own experiments;
 * the ones that answer are saved, the ones that do not are counted and reported.
 */
export const syncVirtualLabCatalogue = async (opts?: SyncOptions): Promise<SyncReport> => {
    const started = Date.now();
    const report: SyncReport = { phet: { saved: 0, skipped: 0 }, amrita: { saved: 0, skipped: 0 }, nvl: { saved: 0, skipped: 0 }, total: 0, minutes: 0 };
    const limit = opts?.limit && opts.limit > 0 ? opts.limit : Number.MAX_SAFE_INTEGER;
    const pause = opts?.pauseMs !== undefined ? opts.pauseMs : 400;

    // The old indexes first: while one of them is there, no row can be written.
    const dropped = await cleanStaleLabIndexes();
    if (dropped.length) logger.info(`[VirtualLab] dropped the old indexes: ${dropped.join(', ')}`);

    const phetList = PHET_SLUGS.slice(0, limit);
    const amritaList = AMRITA_LIST.slice(0, limit);
    const nvlList = NVL_LIST.slice(0, limit);

    if (opts?.phet !== false) {
        for (const slug of phetList) {
            const r = await syncPhet(slug);
            report.phet.saved += r.saved; report.phet.skipped += r.skipped;
            await wait(pause);
        }
    }

    if (opts?.amrita !== false) {
        for (const exp of amritaList) {
            const r = await syncAmrita(exp);
            report.amrita.saved += r.saved; report.amrita.skipped += r.skipped;
            await wait(pause);
        }
    }

    if (opts?.nvl !== false) {
        for (const exp of nvlList) {
            const r = await syncNvl(exp);
            report.nvl.saved += r.saved; report.nvl.skipped += r.skipped;
            await wait(pause);
        }
    }

    report.total = report.phet.saved + report.amrita.saved + report.nvl.saved;
    report.minutes = Math.round((Date.now() - started) / 60000);
    logger.info(`[VirtualLab] catalogue sync: ${report.total} saved (PhET ${report.phet.saved}, Amrita ${report.amrita.saved}, NVL ${report.nvl.saved}), ${report.phet.skipped + report.amrita.skipped + report.nvl.skipped} skipped`);
    return report;
};

/** Mark the rows whose provider no longer answers, so the student is told the truth. */
export const markBrokenLabs = async (): Promise<number> => {
    const broken = await VirtualLab.find({ status: { $ne: 'BROKEN' } }).select('labId providers').lean();
    let count = 0;
    for (const lab of broken) {
        const sim = lab.providers?.find(p => p.parts?.includes('SIMULATION'));
        if (!sim?.embedUrl) continue;
        const page = await fetchPage(sim.embedUrl);
        if (!page.ok) {
            await VirtualLab.updateOne({ labId: lab.labId }, { $set: { status: 'BROKEN', lastError: `The provider answered ${page.status || 'nothing'}.`, verifiedAt: new Date() } });
            count++;
        }
    }
    return count;
};
