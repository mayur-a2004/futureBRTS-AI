// The official chapters of a board / medium / class / subject, from the curriculum master
// (curriculum_sync.service: the textbooks as the board published them on DIKSHA). There is no AI
// fallback and no seeded list: when the master has no textbook the answer is found = false.
import { curriculumSyncService } from './curriculum_sync.service';

export interface IResolverResult {
    found: boolean;
    error?: string;
    board: string;
    medium: string;
    class_level: string;
    subject: string;
    bookTitle: string;
    edition: string;
    isbn?: string;
    officialBookUrl: string;
    officialPdfUrl: string;
    officialSyllabusUrl: string;
    referenceSource: string;
    official_source: string;
    official_url: string;
    last_verified: string;
    source_type: string;
    chapters: { chapter_number: number; chapter_name: string; official_pdf_url?: string; topics?: string[] }[];
    books?: { id: string; name: string; chapters: number; url: string }[];
    cacheHit: boolean;
}

export const resolveOfficialCurriculum = async (
    board: string,
    medium: string,
    classLevel: string,
    subject: string,
    bookParam?: string,
): Promise<IResolverResult> => {
    const cur: any = await curriculumSyncService.getCurriculum(board, medium, classLevel, subject, bookParam);
    const found = cur.status !== 'NOT_AVAILABLE' && (cur.chapters || []).length > 0;
    return {
        found,
        error: found ? undefined : (cur.message || 'Official curriculum unavailable.'),
        board: cur.board || board,
        medium: cur.medium || medium,
        class_level: cur.class || classLevel,
        subject: cur.subject || subject,
        bookTitle: cur.textbookName || '',
        edition: cur.publishedAt ? `published on DIKSHA ${new Date(cur.publishedAt).toISOString().slice(0, 10)}` : '',
        isbn: '',
        officialBookUrl: cur.sourceUrl || '',
        officialPdfUrl: '',
        officialSyllabusUrl: '',
        referenceSource: found ? `${cur.board} textbook on DIKSHA (Ministry of Education)` : '',
        official_source: found ? 'DIKSHA' : 'None',
        official_url: cur.sourceUrl || 'None',
        last_verified: cur.lastCheckedAt ? new Date(cur.lastCheckedAt).toISOString() : '',
        source_type: found ? 'DIKSHA (diksha.gov.in)' : 'None',
        chapters: (cur.chapters || []).map((ch: any) => ({
            chapter_number: ch.chapterNumber,
            chapter_name: ch.title,
            topics: (ch.topics || []).map((t: any) => t.title),
        })),
        books: cur.books || [],
        cacheHit: false,
    };
};
