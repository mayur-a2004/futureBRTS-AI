import mongoose, { Schema, Document } from 'mongoose';

// The Virtual Lab catalogue — one row per real experiment of a real provider.
//
// Every field here is read from the provider's own page (PhET's metadata, Amrita's Theory /
// Procedure / Self Evaluation pages, the National Virtual Lab's theory and procedure pages).
// Nothing is invented: a row exists only when the provider's page answered, and every row
// keeps the address it was read from so the content can be checked again later.
//
// A row is one *concept*, not one provider page: the same Ohm's Law experiment can carry the
// PhET simulation, the Amrita theory and procedure pages and the National Virtual Lab's
// formula all together, so the student sees one experiment with all of its parts.

// Where a piece of the experiment comes from. Every provider named here is a public,
// free portal whose pages allow being framed (checked again at every sync).
export type LabProvider = 'ph' | 'amrita' | 'nvl' | 'diksha' | 'geogebra' | 'labxchange';

export interface ILabProviderRef {
    provider: LabProvider;
    /** The provider's own id for this experiment (PhET slug, Amrita sim number, NVL slug). */
    providerLabId: string;
    /** The page a student opens for this part of the experiment. */
    canonicalUrl: string;
    /** The page that is shown inside the frame, when the provider lets us frame it. */
    embedUrl?: string;
    /** Whether the provider really allows this page to be framed. Checked, never assumed. */
    embeddable: boolean;
    /** Why it cannot be framed, when it cannot. */
    embedNote?: string;
    /** The language the provider's page is written in. */
    language: string;
    /** The parts of the experiment this provider contributes. */
    parts: LabPart[];
}

export type LabPart =
    | 'SIMULATION'   // the running simulation
    | 'THEORY'       // what the experiment is about
    | 'PROCEDURE'    // how it is done, step by step
    | 'REAL_LAB'     // how the real laboratory differs from the screen
    | 'SELF_EVAL'    // the questions the student answers afterwards
    | 'ASSIGNMENT'   // the longer questions the student writes on
    | 'REFERENCE'    // the books and papers the experiment is based on
    | 'PRETEST'      // the questions before the experiment
    | 'POSTTEST'     // the questions after the experiment
    | 'FEEDBACK';

// One formula of the mathematics behind the experiment.
export interface ILabFormula {
    /** The formula as the provider wrote it (LaTeX or plain text). */
    expression: string;
    /** What each symbol means. */
    symbols?: { symbol: string; meaning: string }[];
    /** The derivation, when the provider gave one. */
    derivation?: string;
    /** The subject the formula belongs to (Mathematics, Physics, Chemistry…). */
    subject?: string;
    /** The chapter of the official textbook this formula belongs to. */
    chapterRef?: string;
}

/**
 * One chapter of the official textbook that an experiment belongs to.
 *
 * The chapter is the one DIKSHA (the government's own textbook repository) publishes for
 * that class and subject — so the class a student picks really does decide the chapters,
 * and the experiments, that the student is shown.
 */
export interface ILabSyllabusRef {
    /** The class as the textbook names it ("Class 10"). */
    class: string;
    /** The subject of the textbook ("Science", "Mathematics", "Physics"…). */
    subject: string;
    /** The chapter number inside that textbook. */
    chapterNumber: number;
    /** The chapter's own title, as the board published it. */
    chapterTitle: string;
    /** The chapter's id on DIKSHA. */
    chapterId: string;
    /** Where the student can read that chapter. */
    sourceUrl?: string;
    /**
     * How the experiment was tied to the chapter.
     *  - 'DIKSHA_LAB'  the government itself lists this experiment under this chapter
     *  - 'TITLE'       the experiment's own title is the chapter's title
     *  - 'TOPIC'       the experiment teaches the topics the chapter teaches
     */
    match: 'DIKSHA_LAB' | 'TITLE' | 'TOPIC';
}

export interface IVirtualLab extends Document {
    /** A stable id of our own, built from the provider and the provider's id. */
    labId: string;
    title: string;
    description: string;
    /** The provider that owns the simulation itself. */
    primaryProvider: LabProvider;
    /** Every provider page that makes up this experiment. */
    providers: ILabProviderRef[];

    /** The learning goals the provider wrote for this experiment. */
    learningGoals: string[];

    // ── The mathematics of the experiment ──────────────────────────────────
    /** The formulas the provider's theory page gave, with their symbols. */
    formulas: ILabFormula[];
    /** The official textbook chapters this experiment's mathematics belongs to. */
    mathChapterRefs: { subject: string; chapterTitle: string; sourceUrl?: string }[];

    // ── The real laboratory ────────────────────────────────────────────────
    /** The provider's own notes on how the real laboratory differs from the screen. */
    realLabNotes: string[];
    /** The provider's own safety instructions. */
    safetyNotes: string[];
    /** The equipment the provider lists for the real experiment. */
    materials: string[];

    // ── The experiment's place in a school ──────────────────────────────────
    /** The subjects (physics, chemistry, biology, mathematics…). */
    subjects: string[];
    /** The classes the experiment is taught in, as the provider graded it. */
    classRange: string[];
    /**
     * The chapters of the official textbook (DIKSHA — diksha.gov.in, Ministry of Education)
     * that this experiment belongs to.
     *
     * rule: the class of an experiment is not decided here by a guess. It is the class of the
     * chapter of the government's own textbook that the experiment teaches, so that the list a
     * student sees for a standard is the list of that standard's own chapters.
     */
    syllabusRefs: ILabSyllabusRef[];
    /** The words a student would search for. */
    keywords: string[];

    /** The languages the provider's page exists in. */
    languages: string[];
    /** The language this row's own title and description are written in. */
    language: string;

    /** The licence the provider gives for its material. */
    licenseUrls: string[];
    /** The credit line to show. */
    attribution: string;

    /** When this row was last checked against the provider. */
    verifiedAt: Date;
    /** Whether the row was checked and found complete. */
    status: 'ACTIVE' | 'PARTIAL' | 'BROKEN';
    /** What could not be read, when something could not. */
    lastError?: string;
    /** Which reading of the provider's pages this row carries. */
    contentVersion?: number;

    createdAt: Date;
    updatedAt: Date;
}

const ProviderRefSchema = new Schema({
    provider: { type: String, enum: ['ph', 'amrita', 'nvl', 'diksha', 'geogebra', 'labxchange'], required: true },
    providerLabId: { type: String, required: true },
    canonicalUrl: { type: String, required: true },
    embedUrl: { type: String, default: '' },
    embeddable: { type: Boolean, default: false },
    embedNote: { type: String, default: '' },
    language: { type: String, default: 'en' },
    parts: { type: [String], default: [] },
}, { _id: false });

const FormulaSchema = new Schema({
    expression: { type: String, required: true },
    symbols: { type: [{ symbol: String, meaning: String }], default: [] },
    derivation: { type: String, default: '' },
    subject: { type: String, default: '' },
    chapterRef: { type: String, default: '' },
}, { _id: false });

const VirtualLabSchema = new Schema({
    labId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    primaryProvider: { type: String, enum: ['ph', 'amrita', 'nvl', 'geogebra', 'labxchange'], required: true },
    providers: { type: [ProviderRefSchema], default: [] },

    learningGoals: { type: [String], default: [] },

    formulas: { type: [FormulaSchema], default: [] },
    mathChapterRefs: { type: [{ subject: String, chapterTitle: String, sourceUrl: String }], default: [] },

    realLabNotes: { type: [String], default: [] },
    safetyNotes: { type: [String], default: [] },
    materials: { type: [String], default: [] },

    subjects: { type: [String], default: [], index: true },
    classRange: { type: [String], default: [] },
    syllabusRefs: {
        type: [{
            _id: false,
            class: String,
            subject: String,
            chapterNumber: Number,
            chapterTitle: String,
            chapterId: String,
            sourceUrl: String,
            match: { type: String, enum: ['DIKSHA_LAB', 'TITLE', 'TOPIC'], default: 'TOPIC' },
        }],
        default: [],
    },
    keywords: { type: [String], default: [] },

    languages: { type: [String], default: [] },
    language: { type: String, default: 'en' },

    licenseUrls: { type: [String], default: [] },
    attribution: { type: String, default: '' },

    verifiedAt: { type: Date, default: Date.now },
    status: { type: String, enum: ['ACTIVE', 'PARTIAL', 'BROKEN'], default: 'PARTIAL', index: true },
    lastError: { type: String, default: '' },
    /**
     * Which reading of the provider's pages this row carries. When the reader is changed,
     * the number goes up, and the rows that were read by the older reader are read again.
     */
    contentVersion: { type: Number, default: 0 },
}, { timestamps: true });

// The catalogue is read by subject, by class and by word.
// rule: MongoDB cannot index two arrays of the same row (a compound index over two arrays
// is "parallel arrays" and the server refuses it), so the two are indexed one after the other.
VirtualLabSchema.index({ subjects: 1, status: 1 });
VirtualLabSchema.index({ classRange: 1, status: 1 });
VirtualLabSchema.index({ title: 'text', description: 'text', keywords: 'text' });
VirtualLabSchema.index({ 'providers.provider': 1, 'providers.providerLabId': 1 });

// The model is registered once. The type is kept narrow so that the queries below
// do not see a union of two model types.
export const VirtualLab: mongoose.Model<IVirtualLab> =
    (mongoose.models.VirtualLab as mongoose.Model<IVirtualLab>) ||
    mongoose.model<IVirtualLab>('VirtualLab', VirtualLabSchema);

/**
 * Remove the indexes an earlier version of the model left behind.
 *
 * rule: MongoDB refuses a compound index over two arrays of the same row ("parallel
 * arrays"), and the refusal happens on every write — so an old index has to go before
 * anything can be written at all.
 */
export const dropStaleLabIndexes = async (): Promise<string[]> => {
    const dropped: string[] = [];
    try {
        const indexes = await VirtualLab.collection.indexes();
        for (const ix of indexes) {
            const keys = Object.keys(ix.key || {});
            const hasArrayField = keys.some(k =>
                k.split('.').some(part => ['subjects', 'classRange', 'keywords', 'languages', 'providers'].includes(part)),
            );
            // A compound index may hold only one array field.
            if (keys.length > 1 && hasArrayField) {
                await VirtualLab.collection.dropIndex(ix.name);
                dropped.push(ix.name);
            }
        }
        // The indexes of the model itself are then built as they are written.
        await VirtualLab.syncIndexes();
    } catch (err: any) {
        // The connection may not be ready yet; the caller tries again.
    }
    return dropped;
};

export default VirtualLab;
