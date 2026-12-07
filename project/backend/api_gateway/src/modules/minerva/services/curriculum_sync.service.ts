import CurriculumSync from '../models/curriculum_sync.model';
import { getDynamicConfig } from '../../../shared/utils/dynamicConfig';
import { getProviderResponse } from '../../../shared/services/openai.service';
import axios from 'axios';
import * as crypto from 'crypto';
import * as cheerio from 'cheerio';
import { parsePdf } from '../../../shared/services/files/readFile';

/**
 * Official Curriculum Sync Service (Track W)
 * Fetches, parses, and versioning curriculum from official government sources
 * Replaces AI-memory resolver with verified government data
 */

export interface CurriculumSourceConfig {
    board: string;
    medium: string;
    class: string;
    subject: string;
    academicYear: string;
    source: 'DIKSHA' | 'NCERT' | 'CBSE' | 'GSEB' | 'UPMSP' | 'MAHARASHTRA' | 'BIHAR' | 'NIOS' | 'CISCE';
    sourceUrl: string;
    sourceIdentifier: string;
    extractionMethod: 'DIKSHA_API' | 'PDF_PARSE' | 'HTML_SCRAPE' | 'OCR' | 'MANUAL';
    language: string;
    selectors?: {
        chapterList?: string;
        chapterTitle?: string;
        chapterTopics?: string;
        topicTitle?: string;
    };
}

export interface ExtractedCurriculum {
    chapters: {
        chapterNumber: number;
        chapterId: string;
        title: string;
        titleLocal?: string;
        topics: {
            topicId: string;
            title: string;
            titleLocal?: string;
            subTopics?: string[];
            learningOutcomes?: string[];
        }[];
        sourceRef: {
            documentUrl: string;
            pageStart?: number;
            pageEnd?: number;
            sectionId?: string;
        };
        order: number;
        isOptional?: boolean;
        estimatedHours?: number;
    }[];
    rawContentHash: string;
    totalChapters: number;
    totalTopics: number;
}

export const curriculumSyncService = {
    // ---------------------------------------------------------
    // 0. The year and the addresses of the sources
    // ---------------------------------------------------------
    // The sources of the government change with the year. Before, the year and the address of
    // every source were written in the file, so a new school year fetched the old book
    // (the "2024 in 2026" problem). Now the year and the addresses are made from the year that
    // is running, and the year of a school can be asked for.
    academicYearNow(): string {
        const now = new Date();
        // the school year runs from April to March
        const start = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
        return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
    },

    // The address of the CBSE book of the year (the file name carries the year).
    cbseBookUrl(code: string, year: string): string {
        const short = year.split('-')[1];
        return `https://cbseacademic.nic.in/web_material/CurriculumMain${short}/SrSec/${code}_SrSec_${year}.pdf`;
    },

    // The address of the GSEB syllabus of the year (the file name carries the year).
    gsebSyllabusUrl(subject: string, medium: string, year: string): string {
        const short = year.split('-')[1];
        return `https://gseb.org/syllabus/10_${subject}_${medium}_${year}.pdf`;
    },

    // ---------------------------------------------------------
    // 1. Source Registry - Define all official sources
    // ---------------------------------------------------------
    getSourceRegistry(): CurriculumSourceConfig[] {
        const year = this.academicYearNow();
        return [
            // DIKSHA - Primary multi-state source (Gujarat, Maharashtra, etc.)
            {
                board: 'GSEB',
                medium: 'gujarati',
                class: '10',
                subject: 'mathematics',
                academicYear: year,
                source: 'DIKSHA',
                sourceUrl: 'https://diksha.gov.in/api/content/v1/search',
                sourceIdentifier: 'DIKSHA-GSEB-GUJ-10-MATH-' + year,
                extractionMethod: 'DIKSHA_API',
                language: 'gujarati',
                selectors: {
                    chapterList: '.content-item',
                    chapterTitle: '.title',
                    chapterTopics: '.children',
                    topicTitle: '.name'
                }
            },
            {
                board: 'GSEB',
                medium: 'english',
                class: '10',
                subject: 'mathematics',
                academicYear: year,
                source: 'DIKSHA',
                sourceUrl: 'https://diksha.gov.in/api/content/v1/search',
                sourceIdentifier: 'DIKSHA-GSEB-ENG-10-MATH-' + year,
                extractionMethod: 'DIKSHA_API',
                language: 'english'
            },
            // NCERT - CBSE and states using NCERT books
            {
                board: 'CBSE',
                medium: 'english',
                class: '10',
                subject: 'mathematics',
                academicYear: year,
                source: 'NCERT',
                sourceUrl: 'https://ncert.nic.in/textbook/pdf/kemh1dd.zip',
                sourceIdentifier: 'NCERT-CBSE-ENG-10-MATH-' + year,
                extractionMethod: 'PDF_PARSE',
                language: 'english'
            },
            {
                board: 'CBSE',
                medium: 'hindi',
                class: '10',
                subject: 'mathematics',
                academicYear: year,
                source: 'NCERT',
                sourceUrl: 'https://ncert.nic.in/textbook/pdf/khmh1dd.zip',
                sourceIdentifier: 'NCERT-CBSE-HIN-10-MATH-' + year,
                extractionMethod: 'PDF_PARSE',
                language: 'hindi'
            },
            // CBSE Academic - Official syllabus PDF
            {
                board: 'CBSE',
                medium: 'english',
                class: '10',
                subject: 'mathematics',
                academicYear: year,
                source: 'CBSE',
                sourceUrl: this.cbseBookUrl('Mathematics', year),
                sourceIdentifier: 'CBSE-ACADEMIC-ENG-10-MATH-' + year,
                extractionMethod: 'PDF_PARSE',
                language: 'english'
            },
            // GSEB Board site
            {
                board: 'GSEB',
                medium: 'gujarati',
                class: '10',
                subject: 'science',
                academicYear: year,
                source: 'GSEB',
                sourceUrl: this.gsebSyllabusUrl('science', 'gujarati', year),
                sourceIdentifier: 'GSEB-GUJ-10-SCI-' + year,
                extractionMethod: 'PDF_PARSE',
                language: 'gujarati'
            }
        ];
    },

    // ---------------------------------------------------------
    // 2. Daily Sync Pipeline
    // ---------------------------------------------------------
    async runDailySync(): Promise<{ processed: number; updated: number; errors: string[] }> {
        const sources = this.getSourceRegistry();
        const errors: string[] = [];
        let processed = 0;
        let updated = 0;

        for (const source of sources) {
            try {
                const result = await this.syncSource(source);
                if (result.updated) updated++;
                processed++;
            } catch (err: any) {
                errors.push(`${source.sourceIdentifier}: ${err.message}`);
                // Update error count in DB
                await CurriculumSync.findOneAndUpdate(
                    { sourceIdentifier: source.sourceIdentifier },
                    { $inc: { errorCount: 1 }, lastError: err.message }
                ).catch(() => {});
            }
        }

        return { processed, updated, errors };
    },

    async syncSource(source: CurriculumSourceConfig): Promise<{ updated: boolean }> {
        // 1. Fetch content and compute hash
        const { content, hash } = await this.fetchContent(source);

        // 2. Check if content changed
        const existing = await CurriculumSync.findOne({
            sourceIdentifier: source.sourceIdentifier
        }).sort({ version: -1 });

        if (existing && existing.rawContentHash === hash) {
            // No change - just update lastCheckedAt
            await CurriculumSync.findByIdAndUpdate(existing._id, {
                lastCheckedAt: new Date(),
                lastSyncAt: new Date()
            });
            return { updated: false };
        }

        // 3. Extract chapters from content
        const extracted = await this.extractCurriculum(source, content);

        // 4. Create new version
        const newVersion = (existing?.version || 0) + 1;
        const effectiveFrom = new Date();
        const effectiveUntil = existing ? new Date(existing.effectiveFrom.getTime() + 365 * 24 * 60 * 60 * 1000) : undefined;

        if (existing) {
            existing.effectiveUntil = new Date();
            existing.isActive = false;
            await existing.save();
        }

        // 5. Check against alternative sources (verification)
        let status: 'VERIFIED' | 'PARTIAL' | 'MISMATCH' = 'VERIFIED';
        let mismatchDetails = '';

        const alternatives = await this.findAlternativeSources(source);
        if (alternatives.length > 0) {
            const verification = await this.verifyAgainstAlternatives(extracted, alternatives);
            status = verification.status;
            mismatchDetails = verification.details;
        }

        // 6. Save new curriculum version
        const curriculum = await CurriculumSync.create({
            ...source,
            chapters: extracted.chapters,
            rawContentHash: hash,
            extractedAt: new Date(),
            status,
            version: newVersion,
            previousVersionId: existing?._id,
            effectiveFrom,
            effectiveUntil,
            totalChapters: extracted.totalChapters,
            totalTopics: extracted.totalTopics,
            mismatchDetails: mismatchDetails || undefined,
            alternativeSources: alternatives.map(a => a._id)
        });

        // 7. Notify affected users if syllabus changed
        if (existing && status !== 'VERIFIED') {
            await this.notifySyllabusChange(curriculum);
        }

        return { updated: true };
    },

    // ---------------------------------------------------------
    // 3. Content Fetching
    // ---------------------------------------------------------
    async fetchContent(source: CurriculumSourceConfig): Promise<{ content: any; hash: string }> {
        let content: any;

        switch (source.extractionMethod) {
            case 'DIKSHA_API':
                content = await this.fetchFromDiksha(source);
                break;
            case 'PDF_PARSE':
                content = await this.fetchPdf(source.sourceUrl);
                break;
            case 'HTML_SCRAPE':
                content = await this.fetchHtml(source.sourceUrl);
                break;
            case 'OCR':
                content = await this.fetchWithOcr(source.sourceUrl);
                break;
            default:
                throw new Error(`Unknown extraction method: ${source.extractionMethod}`);
        }

        const hash = crypto.createHash('sha256').update(JSON.stringify(content)).digest('hex');
        return { content, hash };
    },

    async fetchFromDiksha(source: CurriculumSourceConfig): Promise<any> {
        // DIKSHA API call - would need proper API key/registration
        const apiKey = await getDynamicConfig('DIKSHA_API_KEY');
        if (!apiKey) {
            throw new Error('DIKSHA_API_KEY not configured');
        }

        const params = new URLSearchParams({
            'board': source.board,
            'medium': source.medium,
            'grade': source.class,
            'subject': source.subject
        });

        const response = await axios.get(`${source.sourceUrl}?${params}`, {
            headers: { 'Authorization': `Bearer ${apiKey}` },
            timeout: 30000
        });
        return response.data;
    },

    async fetchPdf(url: string): Promise<Buffer> {
        const response = await axios.get(url, {
            responseType: 'arraybuffer',
            timeout: 60000,
            maxContentLength: 50 * 1024 * 1024 // 50MB max
        });
        return Buffer.from(response.data);
    },

    async fetchHtml(url: string): Promise<string> {
        const response = await axios.get(url, {
            timeout: 30000,
            headers: { 'User-Agent': 'FutureBRTS-CurriculumBot/1.0' }
        });
        return response.data;
    },

    async fetchWithOcr(url: string): Promise<any> {
        // Would use Tesseract.js or cloud OCR
        throw new Error('OCR extraction not yet implemented');
    },

    // ---------------------------------------------------------
    // 4. Chapter Extraction
    // ---------------------------------------------------------
    async extractCurriculum(source: CurriculumSourceConfig, content: any): Promise<ExtractedCurriculum> {
        let extracted: ExtractedCurriculum;

        switch (source.extractionMethod) {
            case 'DIKSHA_API':
                extracted = await this.extractFromDiksha(content, source);
                break;
            case 'PDF_PARSE':
                extracted = await this.extractFromPdf(content, source);
                break;
            case 'HTML_SCRAPE':
                extracted = await this.extractFromHtml(content, source);
                break;
            case 'OCR':
                extracted = await this.extractFromOcr(content, source);
                break;
            default:
                throw new Error(`Unknown extraction method: ${source.extractionMethod}`);
        }

        return extracted;
    },

    async extractFromDiksha(data: any, source: CurriculumSourceConfig): Promise<ExtractedCurriculum> {
        // Parse DIKSHA API response structure.
        // A chapter without a title is NOT a chapter: it is written down with no name at all.
        // (Before, it became "Chapter 3" — a made-up chapter in the school syllabus.)
        const rawItems: any[] = Array.isArray(data?.result?.content) ? data.result.content : [];
        const chapters = rawItems
            .map((item: any, idx: number) => ({
                item,
                idx,
                title: String(item?.name || item?.title || '').trim(),
            }))
            .filter((x: any) => x.title.length > 0)      // no name -> not a chapter
            .map((x: any, order: number) => {
                const item = x.item;
                const idx = x.idx;
                return {
                    chapterNumber: order + 1,
                    chapterId: item.identifier || `CH${idx + 1}`,
                    title: x.title,
                    titleLocal: item.nameLocal,
                    topics: (Array.isArray(item.children) ? item.children : [])
                        .map((child: any, tIdx: number) => ({
                            topicId: child.identifier || `CH${idx + 1}_T${tIdx + 1}`,
                            title: String(child.name || child.title || '').trim(),
                            titleLocal: child.nameLocal,
                            subTopics: Array.isArray(child.children) ? child.children.map((gc: any) => gc.name).filter(Boolean) : [],
                            learningOutcomes: child.learningOutcomes
                        }))
                        .filter((t: any) => t.title.length > 0)   // a topic without a name is not a topic
                    ,
                    sourceRef: {
                        documentUrl: source.sourceUrl,
                        sectionId: item.identifier
                    },
                    order,
                    isOptional: false
                };
            });

        return {
            chapters,
            rawContentHash: crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex'),
            totalChapters: chapters.length,
            totalTopics: chapters.reduce((sum, ch) => sum + ch.topics.length, 0)
        };
    },

    async extractFromPdf(pdfBuffer: Buffer, source: CurriculumSourceConfig): Promise<ExtractedCurriculum> {
        const data = await parsePdf(pdfBuffer);
        const text = data.text;

        // Simple chapter detection from PDF text
        // In production, would use more sophisticated parsing
        const chapterRegex = /(?:Chapter|CHAPTER|अध्याय|પાઠ)\s*(\d+)[\s:.-]*([^\n]+)/g;
        const chapters = [];
        let match;
        let chapterNum = 0;

        while ((match = chapterRegex.exec(text)) !== null) {
            chapterNum++;
            const title = match[2].trim();

            // Extract topics from following text (simplified)
            const chapterStart = match.index + match[0].length;
            const nextChapter = chapterRegex.exec(text);
            const chapterEnd = nextChapter ? nextChapter.index : text.length;
            const chapterText = text.slice(chapterStart, chapterEnd);

            const topicLines = chapterText.split('\n')
                .map(l => l.trim())
                .filter(l => l.length > 5 && /^[\d\w\-\•\*\.]/.test(l))
                .slice(0, 20);

            chapters.push({
                chapterNumber: chapterNum,
                chapterId: `CH${chapterNum}`,
                title,
                titleLocal: null,
                topics: topicLines.map((t, idx) => ({
                    topicId: `CH${chapterNum}_T${idx + 1}`,
                    title: t.replace(/^[\d\w\-\•\*\.]\s*/, ''),
                    titleLocal: null
                })),
                sourceRef: { documentUrl: source.sourceUrl },
                order: chapterNum - 1
            });
        }

        return {
            chapters,
            rawContentHash: crypto.createHash('sha256').update(pdfBuffer).digest('hex'),
            totalChapters: chapters.length,
            totalTopics: chapters.reduce((sum, ch) => sum + ch.topics.length, 0)
        };
    },

    async extractFromHtml(html: string, source: CurriculumSourceConfig): Promise<ExtractedCurriculum> {
        const $ = cheerio.load(html);
        const chapters = [];

        // Is this really a syllabus page? An error page, a "not found" page or a login page
        // has headings too, and the scrape used to turn those into chapters of the school
        // syllabus. Now such a page is refused: the school gets nothing instead of a wrong
        // syllabus.
        const pageText = $('body').text().replace(/\s+/g, ' ').trim().slice(0, 4000).toLowerCase();
        const looksLikeAnErrorPage = [
            'page not found', '404 not found', '404 error', 'access denied', 'please log in',
            'sign in to continue', 'page you are looking for', 'does not exist', 'error 404',
            'service unavailable', 'request failed', 'captcha', 'enable javascript',
        ].some((phrase) => pageText.includes(phrase));
        if (looksLikeAnErrorPage) {
            throw new Error(`The page at ${source.sourceUrl} is not a syllabus page (it looks like an error or a login page), so nothing was taken from it.`);
        }
        // The page must at least say what it is about (a board, a class, a subject or a syllabus).
        const looksLikeASyllabus = ['syllabus', 'curriculum', 'course structure', 'chapter', 'contents', 'subject', 'class ', 'standard']
            .some((word) => pageText.includes(word));
        if (!looksLikeASyllabus) {
            throw new Error(`The page at ${source.sourceUrl} does not look like a syllabus, so nothing was taken from it.`);
        }

        // Try common selectors
        const chapterElements = $(source.selectors?.chapterList || '.chapter, .unit, .module, h2, h3');

        chapterElements.each((idx, el) => {
            const $el = $(el);
            const title = $el.find(source.selectors?.chapterTitle || 'h3, h4, .title').first().text().trim()
                       || $el.text().trim().split('\n')[0];

            if (!title || title.length < 3) return;

            const topics: any[] = [];
            const topicElements = $el.find(source.selectors?.chapterTopics || 'li, .topic, .sub-topic');

            topicElements.each((tIdx, tEl) => {
                const topicTitle = $(tEl).find(source.selectors?.topicTitle || 'span, .name').first().text().trim()
                                || $(tEl).text().trim();
                if (topicTitle && topicTitle.length > 2) {
                    topics.push({
                        topicId: `CH${idx + 1}_T${tIdx + 1}`,
                        title: topicTitle,
                        titleLocal: null
                    });
                }
            });

            chapters.push({
                chapterNumber: idx + 1,
                chapterId: `CH${idx + 1}`,
                title,
                titleLocal: null,
                topics,
                sourceRef: { documentUrl: source.sourceUrl },
                order: idx
            });
        });

        return {
            chapters: chapters.length > 0 ? chapters : [{
                chapterNumber: 1,
                chapterId: 'CH1',
                title: 'Full Document',
                topics: [{ topicId: 'T1', title: 'Content extracted from HTML' }],
                sourceRef: { documentUrl: source.sourceUrl },
                order: 0
            }],
            rawContentHash: crypto.createHash('sha256').update(html).digest('hex'),
            totalChapters: chapters.length || 1,
            totalTopics: chapters.reduce((sum, ch) => sum + ch.topics.length, 0)
        };
    },

    async extractFromOcr(content: any, source: CurriculumSourceConfig): Promise<ExtractedCurriculum> {
        throw new Error('OCR extraction not yet implemented');
    },

    // ---------------------------------------------------------
    // 5. Verification Against Alternatives
    // ---------------------------------------------------------
    async findAlternativeSources(source: CurriculumSourceConfig): Promise<any[]> {
        return CurriculumSync.find({
            board: source.board,
            medium: source.medium,
            class: source.class,
            subject: source.subject,
            academicYear: source.academicYear,
            source: { $ne: source.source },
            isActive: true
        }).sort({ version: -1 });
    },

    async verifyAgainstAlternatives(extracted: ExtractedCurriculum, alternatives: any[]): Promise<{ status: 'VERIFIED' | 'PARTIAL' | 'MISMATCH'; details: string }> {
        if (alternatives.length === 0) return { status: 'VERIFIED', details: 'No alternative sources for comparison' };

        const alt = alternatives[0]; // Compare with latest alternative
        const altChapters = alt.chapters;

        let matched = 0;
        let total = extracted.chapters.length;
        const mismatches: string[] = [];

        for (const ch of extracted.chapters) {
            const altCh = altChapters.find((a: any) =>
                a.chapterNumber === ch.chapterNumber ||
                this.normalizeTitle(a.title) === this.normalizeTitle(ch.title)
            );

            if (altCh) {
                const topicMatch = ch.topics.filter((t: any) =>
                    altCh.topics.some((at: any) => this.normalizeTitle(at.title) === this.normalizeTitle(t.title))
                ).length;

                if (topicMatch > 0) matched++;
                else mismatches.push(`Chapter ${ch.chapterNumber}: ${ch.title} - topics don't match`);
            } else {
                mismatches.push(`Chapter ${ch.chapterNumber}: ${ch.title} - missing in alternative`);
            }
        }

        const matchRatio = total > 0 ? matched / total : 1;

        if (matchRatio >= 0.9) return { status: 'VERIFIED', details: 'High match with alternative source' };
        if (matchRatio >= 0.5) return { status: 'PARTIAL', details: `Partial match (${Math.round(matchRatio * 100)}%). Mismatches: ${mismatches.slice(0, 3).join('; ')}` };
        return { status: 'MISMATCH', details: `Low match (${Math.round(matchRatio * 100)}%). ${mismatches.slice(0, 5).join('; ')}` };
    },

    normalizeTitle(title: string): string {
        return title.toLowerCase()
            .replace(/[^\w\s]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    },

    // ---------------------------------------------------------
    // 6. Get Curriculum (Main API for all features)
    // ---------------------------------------------------------
    async getCurriculum(board: string, medium: string, class_: string, subject: string): Promise<any> {
        const now = new Date();
        const academicYear = this.getCurrentAcademicYear();

        const curriculum = await CurriculumSync.findOne({
            board,
            medium,
            class: class_,
            subject,
            academicYear,
            isActive: true,
            effectiveFrom: { $lte: now },
            $or: [
                { effectiveUntil: { $exists: false } },
                { effectiveUntil: { $gte: now } }
            ]
        }).sort({ version: -1 });

        if (!curriculum) {
            return {
                status: 'NOT_AVAILABLE',
                message: `Official syllabus for ${board}/${medium}/${class_}/${subject} not available yet`,
                board, medium, class: class_, subject,
                academicYear,
                chapters: [],
                aiSuggestionAllowed: true
            };
        }

        return {
            status: curriculum.status,
            curriculumId: curriculum._id,
            version: curriculum.version,
            board: curriculum.board,
            medium: curriculum.medium,
            class: curriculum.class,
            subject: curriculum.subject,
            academicYear: curriculum.academicYear,
            language: curriculum.language,
            chapters: curriculum.chapters.map(ch => ({
                chapterNumber: ch.chapterNumber,
                chapterId: ch.chapterId,
                title: ch.title,
                titleLocal: ch.titleLocal,
                topics: ch.topics.map(t => ({
                    topicId: t.topicId,
                    title: t.title,
                    titleLocal: t.titleLocal,
                    subTopics: t.subTopics,
                    learningOutcomes: t.learningOutcomes
                })),
                sourceRef: ch.sourceRef,
                order: ch.order,
                isOptional: ch.isOptional,
                estimatedHours: ch.estimatedHours
            })),
            totalChapters: curriculum.totalChapters,
            totalTopics: curriculum.totalTopics,
            effectiveFrom: curriculum.effectiveFrom,
            effectiveUntil: curriculum.effectiveUntil,
            verifiedAt: curriculum.verifiedAt,
            source: curriculum.source,
            mismatchDetails: curriculum.mismatchDetails
        };
    },

    getCurrentAcademicYear(): string {
        const now = new Date();
        const year = now.getMonth() >= 5 ? now.getFullYear() : now.getFullYear() - 1; // June start
        return `${year}-${String(year + 1).slice(2)}`;
    },

    // ---------------------------------------------------------
    // 7. Notification on Syllabus Change
    // ---------------------------------------------------------
    async notifySyllabusChange(curriculum: any): Promise<void> {
        // Find affected users
        const users = await require('../auth/user.model').default.find({
            board: curriculum.board,
            medium: curriculum.medium,
            standard: curriculum.class,
            $or: [
                { 'teacherDetails.subject': curriculum.subject },
                { subject: curriculum.subject }
            ]
        }).select('email firstName lastName');

        // Log for admin review queue
        await require('../admin/settings.model').default.findOneAndUpdate(
            { key: 'CURRICULUM_REVIEW_QUEUE' },
            { $push: { value: { curriculumId: curriculum._id, affectedUsers: users.length, at: new Date() } } },
            { upsert: true }
        );

        // Could send email/push notification here
        console.log(`[Curriculum Sync] Syllabus changed: ${curriculum.board}/${curriculum.medium}/${curriculum.class}/${curriculum.subject} - ${users.length} users affected`);
    }
};