// 🎓 Virtual Lab API — the catalogue of real experiments.
//
// The catalogue is built on the server from the providers' own pages (PhET, the Amrita
// virtual labs of MHRD, and the National Virtual Laboratory of India). The page shows
// what the server answers; an empty catalogue shows an empty screen.

const BASE_URL = '/api/future-education';

const authHeaders = (token?: string | null) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token && token !== 'null' && token !== 'undefined') {
        headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
};

export interface LabProviderRef {
    provider: 'ph' | 'amrita' | 'nvl' | 'diksha' | 'geogebra' | 'labxchange';
    providerLabId: string;
    canonicalUrl: string;
    embedUrl?: string;
    embeddable: boolean;
    embedNote?: string;
    language: string;
    parts: string[];
}

export interface LabFormula {
    expression: string;
    symbols?: { symbol: string; meaning: string }[];
    derivation?: string;
    subject?: string;
    chapterRef?: string;
}

export interface VirtualLab {
    _id: string;
    labId: string;
    title: string;
    description: string;
    primaryProvider: string;
    providers: LabProviderRef[];
    learningGoals: string[];
    formulas: LabFormula[];
    mathChapterRefs: { subject: string; chapterTitle: string; sourceUrl?: string }[];
    realLabNotes: string[];
    safetyNotes: string[];
    materials: string[];
    subjects: string[];
    classRange: string[];
    syllabusRefs: LabSyllabusRef[];
    keywords: string[];
    languages: string[];
    language: string;
    licenseUrls: string[];
    attribution: string;
    verifiedAt: string;
    status: 'ACTIVE' | 'PARTIAL' | 'BROKEN';
    lastError?: string;
}

export interface LabCatalogFilters {
    subject?: string;
    grade?: string;
    language?: string;
    provider?: string;
    q?: string;
}

/** A class of the catalogue, with the chapters of the official textbook it has. */
export interface LabClass {
    class: string;
    label: string;
    count: number;
}

/** The chapter of the official textbook an experiment belongs to. */
export interface LabSyllabusRef {
    class: string;
    subject: string;
    chapterNumber: number;
    chapterTitle: string;
    chapterId: string;
    sourceUrl?: string;
    match: 'DIKSHA_LAB' | 'TITLE' | 'TOPIC';
}

export const virtualLabApi = {

    // The catalogue. No filter means every experiment of the catalogue.
    getCatalog: async (token?: string, filters?: LabCatalogFilters) => {
        const query = new URLSearchParams();
        if (filters?.subject) query.append('subject', filters.subject);
        if (filters?.grade) query.append('grade', filters.grade);
        if (filters?.language) query.append('language', filters.language);
        if (filters?.provider) query.append('provider', filters.provider);
        if (filters?.q) query.append('q', filters.q);
        const qs = query.toString();
        const res = await fetch(`${BASE_URL}/lab/catalog${qs ? `?${qs}` : ''}`, { headers: authHeaders(token) });
        const data = await res.json().catch(() => null);
        return { success: res.ok, labs: (data?.labs || []) as VirtualLab[], message: data?.message };
    },

    // The classes the catalogue has chapters of the official textbooks for. The dropdown of
    // the page is built from this answer, so it never offers a class the textbooks have no
    // chapter for.
    getClasses: async (token?: string | null) => {
        const res = await fetch(`${BASE_URL}/lab/classes`, { headers: authHeaders(token) });
        const data = await res.json().catch(() => null);
        return { success: res.ok, classes: (data?.classes || []) as LabClass[], message: data?.message };
    },

    // One experiment with every part it has.
    getLab: async (token: string | null | undefined, labId: string) => {
        const res = await fetch(`${BASE_URL}/lab/${encodeURIComponent(labId)}`, { headers: authHeaders(token) });
        const data = await res.json().catch(() => null);
        return { success: res.ok, lab: data?.lab as VirtualLab | undefined, message: data?.message };
    },

    // The mathematics behind the experiment.
    getFormulas: async (token: string | null | undefined, labId: string) => {
        const res = await fetch(`${BASE_URL}/lab/${encodeURIComponent(labId)}/formulas`, { headers: authHeaders(token) });
        const data = await res.json().catch(() => null);
        return {
            success: res.ok,
            formulas: (data?.formulas || []) as LabFormula[],
            mathChapterRefs: (data?.mathChapterRefs || []) as { subject: string; chapterTitle: string; sourceUrl?: string }[],
        };
    },

    // The real laboratory: how it differs from the screen, and the safety rules.
    getRealLab: async (token: string | null | undefined, labId: string) => {
        const res = await fetch(`${BASE_URL}/lab/${encodeURIComponent(labId)}/real-lab`, { headers: authHeaders(token) });
        const data = await res.json().catch(() => null);
        return {
            success: res.ok,
            realLabNotes: (data?.realLabNotes || []) as string[],
            safetyNotes: (data?.safetyNotes || []) as string[],
            materials: (data?.materials || []) as string[],
        };
    },
};

export default virtualLabApi;
