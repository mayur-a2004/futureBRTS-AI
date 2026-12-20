// The catalogue of the virtual lab — the list of the experiments the providers have.
//
// The list is read from the providers' own listing pages (see virtual_lab_catalogue.ts)
// and kept in the database, so a screen can read it without asking the providers again.
//
// Two steps:
//   1. The seed — every experiment of the catalogue is written down with the address of
//      each of its pages. Nothing is asked of the providers here, so this is quick.
//   2. The enrichment — when a student opens an experiment, the pages of that one
//      experiment are read and the text is kept with it, so the next visit is instant.
//
// rule: every row names a real experiment of a real provider. A row is written only when
// the provider's listing page has answered, and the address of every part of the
// experiment is the address the provider itself uses.

import { logger } from '../../../shared/utils/logger';
import VirtualLab, { dropStaleLabIndexes, ILabProviderRef, LabPart } from '../models/virtual_lab.model';
import { AMRITA_EXPERIMENTS, NVL_EXPERIMENTS } from './virtual_lab_catalogue';
import {
    AMRITA_BASE, NVL_BASE, PHET_BASE, amritaEquationsOf, amritaTheoryOf, formulasIn, nvlRealLabOf, nvlTheoryOf, readAmritaExperiment, readAmritaTabs, readNvlExperiment, readPhetSimulation,
} from './virtual_lab_providers.service';

// The PhET simulations. Each slug is the address of a real simulation page.
const PHET_SLUGS = [
    'forces-and-motion-basics', 'gravity-force-lab', 'energy-skate-park-basics',
    'pendulum-lab', 'wave-on-a-string', 'wave-interference', 'ohms-law',
    'circuit-construction-kit-dc', 'charges-and-fields', 'projectile-motion',
    'vector-addition', 'under-pressure', 'density', 'buoyancy', 'color-vision',
    'geometric-optics', 'balloons-and-static-electricity', 'capacitor-lab-basics',
    'masses-and-springs', 'states-of-matter', 'gases-intro', 'gas-properties',
    'rutherford-scattering', 'nuclear-fission', 'fluid-pressure-and-flow',
    'build-an-atom', 'build-a-molecule', 'balancing-chemical-equations',
    'reactants-products-and-leftovers', 'concentration', 'ph-scale', 'acid-base-solutions',
    'molarity', 'beers-law-lab', 'diffusion', 'molecules-and-light',
    'natural-selection', 'greenhouse-effect',
    'fractions-intro', 'area-model-algebra', 'graphing-lines', 'trig-tour',
    'least-squares-regression',
];

/** The classes a simulation of the provider is taught in, from the provider's own grading.
 *  rule: PhET grades in bands — 0 Elementary, 1 Middle, 2 High, 3 University. */
const PHET_BAND_CLASSES: Record<number, string[]> = {
    0: ['1', '2', '3', '4', '5'],
    1: ['6', '7', '8'],
    2: ['9', '10'],
    3: ['11', '12'],
};

const classesOfBands = (low?: number, high?: number): string[] => {
    if (low === undefined && high === undefined) return [];
    const from = low ?? 0;
    const to = high ?? 3;
    const out: string[] = [];
    for (let band = from; band <= to; band++) for (const c of PHET_BAND_CLASSES[band] || []) out.push(c);
    if (to >= 3) out.push('jee_neet');
    return Array.from(new Set(out));
};

/** The subjects of a PhET simulation, from the words of its own page. */
const subjectsOfPhet = (title: string, description: string, slug: string): string[] => {
    const words = `${title} ${description} ${slug}`.toLowerCase();
    const out: string[] = [];
    if (/physics|motion|force|circuit|wave|optics|magnet|electric|heat|thermo|light|nuclear|projectile|pendulum|gas|pressure|density|buoyan|radioactive|decay|energy|velocity|acceleration|momentum|collision|torque|orbit/.test(words)) out.push('physics');
    if (/chemi|atom|molecule|react|acid|base|solution|concentration|solubilit|balance|molarity|beers|diffusion/.test(words)) out.push('chemistry');
    if (/biol|cell|dna|protein|enzym|genetic|evolut|natural select|bacteri|neuron|immun|populat|photosynth|greenhouse/.test(words)) out.push('biology');
    if (/math|graph|trig|algebra|fraction|equation|calculus|slope|regress|quadratic|model|statistics/.test(words)) out.push('mathematics');
    if (!out.length) out.push('science');
    return out;
};

/** The classes an experiment is taught in, worked out from what the experiment is about.
 *  rule: the two Indian laboratories do not grade their experiments by class, so the class
 *  is worked out from the words of the experiment. An experiment that cannot be placed
 *  keeps an empty list, which means "any class", rather than a made-up class. */
const classesOfTopic = (text: string): string[] => {
    const t = text.toLowerCase();
    const has = (...words: string[]) => words.some(w => t.includes(w));

    const senior = has('acid', 'base', 'titration', 'equilibrium', 'kinetics', 'thermodynam',
        'thermodynamics', 'entropy', 'mole', 'organic', 'polymer', 'spectroscop', 'electrochem',
        'nuclear', 'semiconductor', 'optics', 'atom', 'molecul', 'solid state',
        'electromagnetic', 'current', 'capacit', 'induct', 'magnetic', 'interference', 'diffraction',
        'dna', 'rna', 'protein', 'enzym', 'genet', 'cell division', 'inheritance', 'evolution',
        'photoelectric', 'characteristic', 'ray', 'photochemistry', 's-block', 'p-block',
        'd-block', 'f-block', 'haloalkane', 'alcohol', 'ketone', 'aldehyde', 'amine',
        'biomolecule', 'microbe', 'ecolog', 'organism', 'population', 'vector', 'matrix',
        'determinant', 'integral', 'differentiation', 'probability',
        // The biotechnology and biomedical experiments of the National Virtual Laboratory.
        'antibod', 'elisa', 'western blot', 'pcr', 'chromatograph', 'spectroscop', 'immuno',
        'bacteri', 'virus', 'cell culture', 'tissue', 'clon', 'plasmid', 'chromosome',
        'microscop', 'stain', 'cultivation', 'biosensor', 'ferment', 'vaccine', 'serum',
        'blood', 'enzyme assay', 'titrat');

    const junior = has('newton', 'motion', 'force', 'friction', 'work and energy', 'heat',
        'light', 'reflection', 'refraction', 'sound', 'magnet', 'electric current', 'ohm',
        'resistance', 'periodic', 'electron', 'react', 'salt', 'gravity', 'pressure', 'density',
        'float', 'simple machine', 'lever', 'pulley', 'balance', 'plant', 'water', 'food',
        'photosynthesis', 'respiration', 'circulation', 'digestion',
        // The mechanics and the electricity of the school laboratory.
        'torque', 'inertia', 'oscillation', 'pendulum', 'collision', 'projectile', 'ballistic',
        'circuit', 'kirchhoff', 'theorem', 'ohm', 'resistor', 'capacitor', 'inductor',
        'galvanometer', 'magnetometer', 'interferometer', 'refractive', 'wavelength', 'laser',
        'optical', 'lens', 'prism', 'lattice', 'diffraction', 'polarization', 'polariser',
        'radiation', 'conduction', 'convection', 'temperature', 'thermometer', 'solenoid',
        'alternating', 'voltage', 'current', 'wave', 'elastic', 'inelastic');

    const out: string[] = [];
    if (junior) out.push('9', '10');
    if (senior) out.push('11', '12');
    if (senior && (has('calculat', 'derive', 'numerical', 'problem', 'graph', 'energy', 'wave',
        'current', 'voltage', 'atom', 'enzym', 'genet', 'titration'))) {
        out.push('jee_neet');
    }
    return Array.from(new Set(out));
};

/** The words a student would search this experiment for. */
const keywordsOf = (title: string, description: string, extra: string[] = []): string[] => {
    const stop = new Set(['the', 'and', 'with', 'for', 'this', 'that', 'from', 'how', 'what', 'your',
        'you', 'are', 'can', 'will', 'see', 'use', 'into', 'than', 'then', 'them', 'their', 'there',
        'when', 'which', 'while', 'about', 'also', 'more', 'most', 'some', 'such', 'only', 'other',
        'same', 'each', 'both', 'any', 'all', 'not', 'but', 'has', 'was', 'its', 'sim', 'simulation']);
    const words = `${title} ${description}`.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/);
    const out = new Set<string>(extra.map(k => k.toLowerCase()));
    for (const w of words) if (w.length > 2 && !stop.has(w)) out.add(w);
    return Array.from(out).slice(0, 24);
};

/**
 * The address of each part of an Amrita experiment. The provider names its own pages with
 * the cnt parameter, so these are the real addresses.
 *
 * rule: the number of a part is not the same in every experiment — a neurophysiology
 * experiment calls its theory "cnt=381" and a mechanics one "cnt=1". The numbers are
 * therefore read out of the experiment's own tab bar; the numbers below are only the
 * fallback for a page whose tab bar could not be read.
 */
const amritaPages = (sub: number, brch: number, sim: number, cnt?: Partial<Record<LabPart, number>>): ILabProviderRef[] => ([
    { cnt: 1, part: 'THEORY' as const },
    { cnt: 2, part: 'PROCEDURE' as const },
    { cnt: 3, part: 'SELF_EVAL' as const },
    { cnt: 4, part: 'SIMULATION' as const },
    { cnt: 5, part: 'ASSIGNMENT' as const },
    { cnt: 6, part: 'REFERENCE' as const },
    { cnt: 7, part: 'FEEDBACK' as const },
]).map(p => {
    const number = cnt?.[p.part] ?? p.cnt;
    const url = `${AMRITA_BASE}/?sub=${sub}&brch=${brch}&sim=${sim}&cnt=${number}`;
    return {
        provider: 'amrita' as const,
        providerLabId: `${sub}-${brch}-${sim}`,
        canonicalUrl: url,
        embedUrl: url,
        // Whether the provider allows framing is checked when the experiment is opened.
        embeddable: true,
        embedNote: '',
        language: 'en',
        parts: [p.part],
    };
});

/**
 * The address of each part of a National Virtual Lab experiment.
 *
 * rule: the running simulation is not at "simulation.html" — that page only holds the menu
 * of the site and a frame. The simulation itself is at "simulation/index.html", which is
 * the page a student actually works in.
 */
const nvlPages = (host: string, slug: string): ILabProviderRef[] => ([
    { file: 'theory.html', part: 'THEORY' as const },
    { file: 'procedure.html', part: 'PROCEDURE' as const },
    { file: 'pretest.html', part: 'PRETEST' as const },
    { file: 'posttest.html', part: 'POSTTEST' as const },
    { file: 'references.html', part: 'REFERENCE' as const },
    { file: 'simulation/index.html', part: 'SIMULATION' as const },
]).map(p => {
    const url = `https://${host}/exp/${slug}/${p.file}`;
    return {
        provider: 'nvl' as const,
        providerLabId: `${host}/${slug}`,
        canonicalUrl: url,
        embedUrl: url,
        embeddable: true,
        embedNote: '',
        language: 'en',
        parts: [p.part],
    };
});

/**
 * Write down the catalogue. The rows that are already there are left alone, so this can
 * run at every start of the server without touching what has been read.
 *
 * The PhET simulations are asked for their own page, because the provider holds the title
 * and the learning goals there. The two Indian laboratories are not asked: their titles
 * were read from their listing pages and are kept in virtual_lab_catalogue.ts.
 */
export const seedVirtualLabCatalogue = async (opts?: { phet?: boolean }): Promise<{ seeded: number; total: number }> => {
    let seeded = 0;

    // The old indexes first: while one of them is there, no row can be written.
    const dropped = await dropStaleLabIndexes();
    if (dropped.length) logger.info(`[VirtualLab] dropped the old indexes: ${dropped.join(', ')}`);

    // ── PhET ──────────────────────────────────────────────────────────────
    if (opts?.phet !== false) {
        for (const slug of PHET_SLUGS) {
            const existing = await VirtualLab.findOne({ labId: `ph:${slug}` }).select('title learningGoals').lean();
            if (existing?.learningGoals?.length) continue;

            const sim = await readPhetSimulation(slug);
            if (!sim) {
                logger.warn(`[VirtualLab] PhET ${slug} did not answer — not written down`);
                continue;
            }

            const embedUrl = sim.allLocalesUrl || sim.runUrlByLanguage.en || '';
            await VirtualLab.findOneAndUpdate({ labId: `ph:${slug}` }, {
                $set: {
                    labId: `ph:${slug}`,
                    title: sim.title,
                    description: sim.description,
                    primaryProvider: 'ph',
                    providers: [{
                        provider: 'ph',
                        providerLabId: slug,
                        canonicalUrl: `${PHET_BASE}/en/simulations/${slug}`,
                        embedUrl,
                        embeddable: true,
                        embedNote: '',
                        language: 'en',
                        parts: ['SIMULATION'],
                    }],
                    learningGoals: sim.learningGoals,
                    formulas: [],
                    mathChapterRefs: [],
                    realLabNotes: [],
                    safetyNotes: [],
                    materials: [],
                    subjects: subjectsOfPhet(sim.title, sim.description, slug),
                    classRange: classesOfBands(sim.lowGradeLevel, sim.highGradeLevel),
                    keywords: keywordsOf(sim.title, sim.description),
                    languages: sim.languages,
                    language: 'en',
                    licenseUrls: sim.licenseUrls,
                    attribution: 'PhET Interactive Simulations, University of Colorado Boulder',
                    verifiedAt: new Date(),
                    status: 'ACTIVE',
                    lastError: '',
                },
            }, { upsert: true });
            seeded++;
            await new Promise(r => setTimeout(r, 400));
        }
    }

    // ── Amrita ────────────────────────────────────────────────────────────
    for (const exp of AMRITA_EXPERIMENTS) {
        const labId = `amrita:${exp.sub}-${exp.brch}-${exp.sim}`;
        const classRange = classesOfTopic(exp.title);

        const existing = await VirtualLab.findOne({ labId }).select('title classRange providers').lean();
        if (existing?.title) {
            // The row is already there. Only a class that is still missing is filled in —
            // what the enrichment has read by now is never written over.
            if (!(existing.classRange || []).length && classRange.length) {
                await VirtualLab.updateOne({ labId }, { $set: { classRange } });
                seeded++;
            }
            continue;
        }

        // The numbers of the parts are the experiment's own, read out of its tab bar — a
        // neurophysiology experiment calls its theory "cnt=381" and a mechanics one "cnt=1".
        const tabs = await readAmritaTabs(exp.sub, exp.brch, exp.sim);

        await VirtualLab.findOneAndUpdate({ labId }, {
            $set: {
                labId,
                title: exp.title,
                description: '',
                primaryProvider: 'amrita',
                providers: amritaPages(exp.sub, exp.brch, exp.sim, tabs.cnt),
                learningGoals: [],
                formulas: [],
                mathChapterRefs: [],
                realLabNotes: [],
                safetyNotes: [],
                materials: [],
                subjects: [exp.subject],
                classRange,
                keywords: keywordsOf(exp.title, ''),
                languages: ['en'],
                language: 'en',
                licenseUrls: [],
                attribution: 'Amrita Vishwa Vidyapeetham Virtual Lab — under the NME ICT initiative of MHRD',
                verifiedAt: new Date(),
                status: 'PARTIAL',
                lastError: '',
            },
        }, { upsert: true });
        seeded++;
    }

    // ── National Virtual Laboratory ───────────────────────────────────────
    for (const exp of NVL_EXPERIMENTS) {
        const labId = `nvl:${exp.host}/${exp.slug}`;
        const title = exp.slug.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
        // The class is worked out from what the experiment is about, the same way the
        // Amrita rows are. A row that cannot be placed keeps an empty list, which the
        // catalogue reads as "any class".
        const classRange = classesOfTopic(`${title} ${exp.subject}`);

        const existing = await VirtualLab.findOne({ labId }).select('title classRange').lean();
        if (existing?.title) {
            // The row is already there. Only a class that is still missing is filled in —
            // what the enrichment has read by now is never written over.
            if (!(existing.classRange || []).length && classRange.length) {
                await VirtualLab.updateOne({ labId }, { $set: { classRange } });
                seeded++;
            }
            continue;
        }

        await VirtualLab.findOneAndUpdate({ labId }, {
            $set: {
                labId,
                title,
                description: '',
                primaryProvider: 'nvl',
                providers: nvlPages(exp.host, exp.slug),
                learningGoals: [],
                formulas: [],
                mathChapterRefs: [],
                realLabNotes: [],
                safetyNotes: [],
                materials: [],
                subjects: [exp.subject],
                classRange,
                keywords: keywordsOf(title, ''),
                languages: ['en'],
                language: 'en',
                licenseUrls: ['https://www.gnu.org/licenses/agpl-3.0.en.html', 'https://creativecommons.org/licenses/by-nc-sa/4.0/'],
                attribution: 'National Virtual Laboratory of India — MHRD and IIT',
                verifiedAt: new Date(),
                status: 'PARTIAL',
                lastError: '',
            },
        }, { upsert: true });
        seeded++;
    }

    const total = await VirtualLab.countDocuments({});
    logger.info(`[VirtualLab] catalogue: ${seeded} written, ${total} in all`);

    // The chapters of the official textbooks are read from DIKSHA and every experiment is
    // tied to the chapter it teaches. This is what makes the class of the page the class of
    // the textbook rather than a guess.
    try {
        const { mapLabsToSyllabus } = await import('./virtual_lab_syllabus.service');
        await mapLabsToSyllabus();
    } catch (err: any) {
        logger.warn(`[VirtualLab] the chapters of the textbooks could not be read: ${err?.message || err}`);
    }

    // The labs the government publishes inside its own chapters. Each one carries the
    // chapter it sits in, so the class of the page is the class of the textbook.
    try {
        const { syncDikshaChapterLabs } = await import('./virtual_lab_diksha.service');
        await syncDikshaChapterLabs();
    } catch (err: any) {
        logger.warn(`[VirtualLab] the labs of the government could not be read: ${err?.message || err}`);
    }

    return { seeded, total };
};

/**
 * The reading of the provider's pages that this build carries.
 *
 * rule: when the reader is changed the number goes up, and the rows that were read by the
 * older reader are emptied so that they are read again the next time they are opened.
 * Without this, a fixed reader would never reach the rows that were already read.
 */
export const CONTENT_VERSION = 3;

/** Empty the rows that were read by an older reader, so they are read again. */
export const resetStaleLabContent = async (): Promise<number> => {
    const result = await VirtualLab.updateMany(
        // The labs of the government are not read by this reader — they are read from the
        // textbooks of DIKSHA, which carry their own number. They are left alone.
        { contentVersion: { $ne: CONTENT_VERSION }, primaryProvider: { $ne: 'diksha' } },
        {
            $set: {
                description: '',
                formulas: [],
                mathChapterRefs: [],
                realLabNotes: [],
                safetyNotes: [],
                materials: [],
                learningGoals: [],
                status: 'PARTIAL',
                contentVersion: CONTENT_VERSION,
            },
        },
    );
    return result.modifiedCount || 0;
};

/**
 * Read the pages of one experiment and keep their text with it, so the student sees the
 * theory, the procedure, the mathematics and the notes of the real laboratory.
 *
 * The pages are asked for only when they are not there yet: the second visit to an
 * experiment is instant.
 */
export const enrichVirtualLab = async (labId: string): Promise<boolean> => {
    const lab = await VirtualLab.findOne({ labId }).lean();
    if (!lab) return false;
    // The labs of the government are read from the textbooks of DIKSHA, not by this reader.
    // They keep the theory, the procedure and the materials they were written with.
    if (lab.primaryProvider === 'diksha') return false;
    // The content has already been read by this reading of the pages.
    if (lab.contentVersion === CONTENT_VERSION && lab.description) return false;

    try {
        if (lab.primaryProvider === 'ph') {
            const slug = lab.providers?.[0]?.providerLabId || '';
            const sim = await readPhetSimulation(slug);
            if (!sim) return false;
            await VirtualLab.updateOne({ labId }, {
                $set: {
                    title: sim.title,
                    description: sim.description,
                    learningGoals: sim.learningGoals,
                    // The mathematics the provider writes in its own words — the equation
                    // of Ohm's law and the like. Nothing is added to them.
                    formulas: formulasIn(`${sim.description}\n${sim.learningGoals.join('\n')}`).map(f => ({
                        expression: f.expression, symbols: f.symbols, subject: 'mathematics',
                    })),
                    languages: sim.languages,
                    verifiedAt: new Date(),
                    status: 'ACTIVE',
                    contentVersion: CONTENT_VERSION,
                },
            });
            return true;
        }

        if (lab.primaryProvider === 'amrita') {
            const [sub, brch, sim] = (lab.providers?.[0]?.providerLabId || '').split('-').map(Number);
            if (!sub || !brch || !sim) return false;
            const read = await readAmritaExperiment(sub, brch, sim);
            const theory = read.pages.find(p => p.part === 'THEORY');
            const procedure = read.pages.find(p => p.part === 'PROCEDURE');
            const simulation = read.pages.find(p => p.part === 'SIMULATION');

            // Not one page of the experiment answered. The row is marked broken, so the
            // student is told the truth instead of being shown an empty experiment.
            if (!read.pages.some(p => p.ok)) {
                await VirtualLab.updateOne({ labId }, {
                    $set: {
                        status: 'BROKEN',
                        lastError: 'The laboratory did not answer for this experiment.',
                        verifiedAt: new Date(),
                        contentVersion: CONTENT_VERSION,
                    },
                });
                return true;
            }

            // Whether each page may really be framed is checked now, not assumed.
            // The address of each part is the one the experiment's own tab bar gave.
            const providers = read.pages.map(p => {
                const old = lab.providers?.find(x => x.parts?.includes(p.part));
                return {
                    ...(old || {}),
                    provider: 'amrita' as const,
                    providerLabId: `${sub}-${brch}-${sim}`,
                    canonicalUrl: p.url,
                    embedUrl: p.frameable ? p.url : '',
                    embeddable: p.frameable,
                    embedNote: p.frameNote || '',
                    language: 'en',
                    parts: [p.part],
                };
            });

            await VirtualLab.updateOne({ labId }, {
                $set: {
                    title: read.title || lab.title,
                    description: amritaTheoryOf(theory?.text || '').slice(0, 1800),
                    providers,
                    // The equations of the experiment. The laboratory writes them as pictures
                    // whose description carries the equation as MathML, so the equations are
                    // read out of those pictures; the equations written as plain text are
                    // read as they are. Both are the laboratory's own words.
                    formulas: [
                        ...amritaEquationsOf(theory?.body || '').map(expression => ({
                            expression, symbols: [], subject: 'mathematics',
                        })),
                        ...formulasIn(amritaTheoryOf(theory?.text || '')).map(f => ({
                            expression: f.expression, symbols: f.symbols, subject: 'mathematics',
                        })),
                    ].filter((f, i, arr) => f.expression && arr.findIndex(o => o.expression === f.expression) === i).slice(0, 12),
                    realLabNotes: read.realLabNotes,
                    safetyNotes: read.safetyNotes,
                    materials: read.materials,
                    classRange: lab.classRange?.length ? lab.classRange : classesOfTopic(`${read.title} ${(theory?.text || '').slice(0, 1200)}`),
                    keywords: keywordsOf(read.title || lab.title, (theory?.text || '').slice(0, 500)),
                    verifiedAt: new Date(),
                    status: 'ACTIVE',
                    contentVersion: CONTENT_VERSION,
                },
            });
            return true;
        }

        if (lab.primaryProvider === 'nvl') {
            const [host, ...rest] = (lab.providers?.[0]?.providerLabId || '').split('/');
            const slug = rest.join('/');
            if (!host || !slug) return false;
            const read = await readNvlExperiment(host, slug);
            const theory = read.pages.find(p => p.part === 'THEORY');
            const procedure = read.pages.find(p => p.part === 'PROCEDURE');

            // Not one page of the experiment answered. The row is marked broken, so the
            // student is told the truth instead of being shown an empty experiment.
            if (!read.pages.some(p => p.ok)) {
                await VirtualLab.updateOne({ labId }, {
                    $set: {
                        status: 'BROKEN',
                        lastError: 'The laboratory did not answer for this experiment.',
                        verifiedAt: new Date(),
                        contentVersion: CONTENT_VERSION,
                    },
                });
                return true;
            }

            // The real laboratory: the things the experiment needs and the steps of it,
            // as the provider's own procedure page writes them.
            const realLab = nvlRealLabOf(procedure?.body || '', procedure?.text || '');
            const safetyNotes: string[] = realLab.safety;

            const providers = read.pages.map(p => {
                const old = lab.providers?.find(x => x.canonicalUrl === p.url);
                return {
                    ...(old || {}),
                    provider: 'nvl' as const,
                    providerLabId: `${host}/${slug}`,
                    canonicalUrl: p.url,
                    embedUrl: p.frameable ? p.url : '',
                    embeddable: p.frameable,
                    embedNote: p.frameNote || '',
                    language: 'en',
                    parts: [p.part],
                };
            });

            await VirtualLab.updateOne({ labId }, {
                $set: {
                    title: read.title || lab.title,
                    description: nvlTheoryOf(theory?.text || '', read.title).slice(0, 1800),
                    providers,
                    // The equations of the experiment, in the same way the Amrita pages give
                    // them: the laboratory writes some of them as pictures whose description
                    // carries the equation as MathML, and some of them as plain text.
                    formulas: [
                        ...amritaEquationsOf(theory?.body || '').map(expression => ({
                            expression, symbols: [], subject: 'mathematics',
                        })),
                        ...formulasIn(nvlTheoryOf(theory?.text || '', read.title)).map(f => ({
                            expression: f.expression, symbols: f.symbols, subject: 'mathematics',
                        })),
                    ].filter((f, i, arr) => f.expression && arr.findIndex(o => o.expression === f.expression) === i).slice(0, 12),
                    safetyNotes: safetyNotes.slice(0, 12),
                    materials: realLab.materials,
                    realLabNotes: realLab.steps,
                    classRange: lab.classRange?.length ? lab.classRange : classesOfTopic(`${read.title} ${(theory?.text || '').slice(0, 1200)}`),
                    keywords: keywordsOf(read.title || lab.title, (theory?.text || '').slice(0, 500)),
                    verifiedAt: new Date(),
                    status: 'ACTIVE',
                    contentVersion: CONTENT_VERSION,
                },
            });
            return true;
        }
    } catch (err: any) {
        logger.warn(`[VirtualLab] could not read the pages of ${labId}: ${err?.message || err}`);
        return false;
    }

    return false;
};
