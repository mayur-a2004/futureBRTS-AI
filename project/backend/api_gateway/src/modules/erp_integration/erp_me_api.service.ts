import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import { getDynamicConfig } from '../../shared/utils/dynamicConfig';
import * as crypto from 'crypto';

/**
 * ERP /me API Client Service
 * Reads school data from ERP using the user's ERP access token
 * Implements B-5: /me readers for tutor, dashboard, parent view, teacher tools; staff view (4.4)
 */

interface ERPMeClientConfig {
    baseUrl: string;
    accessToken: string;
    authorization?: string; // full Authorization header (client auth); default Bearer accessToken
}

interface ERPApiResponse<T> {
    success: boolean;
    data: T;
    meta?: {
        page?: number;
        pageSize?: number;
        total?: number;
        etag?: string;
        updatedAt?: string;
    };
}

export interface ERPTimetableEntry {
    day: string;
    period: number;
    start: string;
    end: string;
    subjectName: string;
    teacherName: string;
    room: string;
    substitute: boolean;
}

export interface ERPHomeworkAssignment {
    assignmentId: string;
    title: string;
    description: string;
    subjectName: string;
    chapterTitle: string;
    dueDate: string;
    maxMarks: number;
    submissionType: string;
    attachments: ERPAttachment[];
    mySubmission?: ERPSubmission;
}

export interface ERPAttachment {
    name: string;
    kind: 'image' | 'document' | 'media';
    url: string; // 5-minute link
    streamUrl?: string; // 3-hour link for MP4/MP3
    sizeBytes: number;
}

export interface ERPSubmission {
    submissionId: string;
    studentId?: string;   // the student the hand-in belongs to (the ERP sends it)
    status: 'SUBMITTED' | 'AI_EVALUATED' | 'TEACHER_VERIFIED' | 'PENDING' | 'OVERDUE';
    submittedAt: string;
    teacherScore?: number;
    aiScore?: number;
    publishedAt?: string;
    files: ERPSubmissionFile[];
}

export interface ERPSubmissionFile {
    name: string;
    sizeBytes: number;
    url: string; // 5-minute link
    streamUrl?: string;
    uploadedAt: string;
}

export interface ERPMaterial {
    resourceId: string;
    title: string;
    resourceType: string;
    subjectName: string;
    chapterTitle: string;
    fileUrl: string; // 5-minute link
    streamUrl?: string;
    externalLink?: string;
    sizeBytes: number;
}

export interface ERPSchoolRoadmapItem {
    subjectName: string;
    term: string;
    chapterNo: number;
    chapterTitle: string;
    targetStartDate: string;
    targetEndDate: string;
    status: string;
    completionPercentage: number;
}

export interface ERPExam {
    examId: string;
    examName: string;
    subjectName: string;
    date: string;
    start: string;
    end: string;
}

export interface ERPResult {
    examId: string;
    examName: string;
    subjectName: string;
    marks: number;
    maxMarks: number;
    grade: string;
    rank?: number | null;
    publishedAt: string;
}

export interface ERPAttendance {
    overallPercentage: number;
    workingDays: number;
    daysPresent: number;
    days: Array<{ date: string; status: string }>;
}

export interface ERPFees {
    total: number;
    paid: number;
    due: number;
    installments: Array<{
        title: string;
        amount: number;
        dueDate: string;
        status: string;
    }>;
    payLink?: string | null;
}

export interface ERPNotice {
    noticeId: string;
    title: string;
    message: string;
    type: string;
    createdAt: string;
    readAt?: string;
}

export interface ERPTeacherSection {
    sectionId: string;
    sectionName: string;
    classId: string;
    className: string;
    subjectId: string;
    subjectName: string;
}

/** The exam ticket of the student: the papers they sit, the day, the room and the seat. */
export interface ERPHallTicket {
    hallTicketNo: string;
    examType: string;
    examCycleId: string;
    academicYear: string;
    standardGrade: string;
    section: string;
    studentId: string;
    studentName: string;
    rollNumber: number;
    ticketKind: string;
    status: string;
    issuedDate: string;
    subjects: Array<{
        subjectName: string;
        examDate: string;
        startTime: string;
        endTime: string;
        roomNo: string;
        seatNo: string;
        maxMarks: number;
        passMarks: number;
        attendance: string;
    }>;
}

/** The exam-day attendance of the student, paper by paper. */
export interface ERPExamAttendance {
    hallTicketNo: string;
    examType: string;
    academicYear: string;
    studentId: string;
    subjectName: string;
    examDate: string;
    startTime: string;
    endTime: string;
    roomNo: string;
    seatNo: string;
    attendance: string;
}

/** A fee receipt: it exists only for a fee that was really paid. */
export interface ERPFeeReceipt {
    studentId: string;
    studentName: string;
    receiptNo: string;
    title: string;
    amount: number;
    installmentAmount: number;
    paidDate: string;
    mode: string;
    status: string;
}

export interface ERPSectionStudent {
    permanentBrtsId: string;
    fullName: string;
    rollNumber: number;
    consentState: string;
}

export interface ERPClassmate {
    permanentBrtsId: string;
    displayName: string;
}

export interface ERPCodes {
    boards: Array<{ value: string; label: string }>;
    mediums: Array<{ value: string; label: string }>;
    syllabi: Array<{ value: string; label: string }>;
    grades: Array<{ value: number; label: string }>;
    languages: Array<{ value: string; label: string }>;
}

export interface ERPMarkingKey {
    assignmentId: string;
    maxMarks: number;
    aiCheckAllowed: boolean;
    subjectGroup: string;
    answerKeyText: string;
    rubric: Array<{ criterion: string; marks: number }>;
    keyFiles: Array<{ name: string; url: string; sizeBytes: number }>;
}

class ERPMeApiClient {
    private client: AxiosInstance;
    private accessToken: string;
    private baseUrl: string;

    constructor(config: ERPMeClientConfig) {
        this.baseUrl = config.baseUrl;
        this.accessToken = config.accessToken;
        this.client = axios.create({
            baseURL: this.baseUrl,
            timeout: 10000,
            headers: {
                'Authorization': config.authorization || `Bearer ${this.accessToken}`,
                'Content-Type': 'application/json'
            }
        });
    }

    private async request<T>(config: AxiosRequestConfig): Promise<ERPApiResponse<T>> {
        try {
            const response = await this.client.request<ERPApiResponse<T>>(config);
            return response.data;
        } catch (error: any) {
            if (error.response?.status === 401) {
                throw new Error('ERP_TOKEN_EXPIRED');
            }
            if (error.response?.status === 403) {
                throw new Error(`ERP_FORBIDDEN: ${error.response.data?.error || 'Access denied'}`);
            }
            if (error.response?.status === 404) {
                throw new Error('ERP_NOT_FOUND');
            }
            if (error.response?.status === 429) {
                throw new Error('ERP_RATE_LIMITED');
            }
            // the ERP refused the request itself (validation, late, already marked): keep its status and words
            if (error.response?.status >= 400 && error.response?.status < 500) {
                throw Object.assign(new Error(String(error.response.data?.message || error.response.data?.error || 'Refused by the school ERP')), { status: error.response.status, code: error.response.data?.error || 'ERP_REFUSED' });
            }
            throw new Error(`ERP_ERROR: ${error.message}`);
        }
    }

    // 8.1 GET /me/profile
    async getProfile(): Promise<ERPApiResponse<any>> {
        return this.request({ method: 'GET', url: '/me/profile' });
    }

    // 8.2 GET /me/timetable
    async getTimetable(week?: string): Promise<ERPApiResponse<ERPTimetableEntry[]>> {
        const params = week ? { week } : {};
        return this.request({ method: 'GET', url: '/me/timetable', params });
    }

    // 8.3 GET /me/homework
    async getHomework(status?: 'open' | 'all'): Promise<ERPApiResponse<ERPHomeworkAssignment[]>> {
        const params = status ? { status } : {};
        return this.request({ method: 'GET', url: '/me/homework', params });
    }

    // 8.4 POST /me/homework/:assignmentId/submit
    async submitHomework(assignmentId: string, formData: FormData): Promise<ERPApiResponse<{ submissionId: string; status: string; submittedAt: string }>> {
        return this.request({
            method: 'POST',
            url: `/me/homework/${assignmentId}/submit`,
            data: formData,
            headers: { 'Content-Type': 'multipart/form-data' }
        });
    }

    // 8.4 POST /me/homework/:assignmentId/submit as JSON: { answerText?, fileUrls? (≤5 http(s) links) }
    async submitHomeworkAnswer(assignmentId: string, body: { answerText?: string; fileUrls?: string[] }): Promise<ERPApiResponse<{ submissionId: string; status: string; submittedAt: string }>> {
        return this.request({ method: 'POST', url: `/me/homework/${encodeURIComponent(assignmentId)}/submit`, data: body });
    }

    // 8.5 GET /me/materials
    async getMaterials(subjectId?: string, chapter?: string): Promise<ERPApiResponse<ERPMaterial[]>> {
        const params: any = {};
        if (subjectId) params.subjectId = subjectId;
        if (chapter) params.chapter = chapter;
        return this.request({ method: 'GET', url: '/me/materials', params });
    }

    // 8.6 GET /me/school-roadmap
    async getSchoolRoadmap(subjectId?: string): Promise<ERPApiResponse<ERPSchoolRoadmapItem[]>> {
        const params = subjectId ? { subjectId } : {};
        return this.request({ method: 'GET', url: '/me/school-roadmap', params });
    }

    // 8.7 GET /me/exams
    /**
     * The entitlement of one person (contract §7.1): the limits the school gave.
     */
    async getEntitlement(permanentBrtsId: string): Promise<ERPApiResponse<any>> {
        return this.request({ method: 'GET', url: `/integrations/brts/entitlement/${encodeURIComponent(permanentBrtsId)}` });
    }

    async getExams(): Promise<ERPApiResponse<ERPExam[]>> {
        return this.request({ method: 'GET', url: '/me/exams' });
    }

    // 8.8 GET /me/results
    async getResults(): Promise<ERPApiResponse<ERPResult[]>> {
        return this.request({ method: 'GET', url: '/me/results' });
    }

    // 8.9 GET /me/attendance
    async getAttendance(from?: string, to?: string): Promise<ERPApiResponse<ERPAttendance>> {
        const params: any = {};
        if (from) params.from = from;
        if (to) params.to = to;
        return this.request({ method: 'GET', url: '/me/attendance', params });
    }

    // 8.10 GET /me/fees
    async getFees(): Promise<ERPApiResponse<ERPFees>> {
        return this.request({ method: 'GET', url: '/me/fees' });
    }

    // 8.11 GET /me/notices
    async getNotices(): Promise<ERPApiResponse<ERPNotice[]>> {
        return this.request({ method: 'GET', url: '/me/notices' });
    }

    // 8.12 GET /me/calendar (P3) — ERP requires ISO from/to dates
    async getCalendar(from?: string, to?: string, type?: string): Promise<ERPApiResponse<any[]>> {
        const now = new Date();
        const defaultFrom = new Date(now.getTime() - 90 * 24 * 3600 * 1000).toISOString().slice(0, 10);
        const defaultTo = new Date(now.getTime() + 180 * 24 * 3600 * 1000).toISOString().slice(0, 10);
        const params: any = {
            from: from || defaultFrom,
            to: to || defaultTo,
        };
        if (type) params.type = type;
        return this.request({ method: 'GET', url: '/me/calendar', params });
    }

    // 8.13 Teacher: GET /me/sections
    async getTeacherSections(): Promise<ERPApiResponse<ERPTeacherSection[]>> {
        return this.request({ method: 'GET', url: '/me/sections' });
    }

    // 8.13 Teacher: GET /me/sections/:id/students
    async getSectionStudents(sectionId: string): Promise<ERPApiResponse<ERPSectionStudent[]>> {
        return this.request({ method: 'GET', url: `/me/sections/${sectionId}/students` });
    }

    // 8.14 GET /me/classmates
    async getClassmates(): Promise<ERPApiResponse<ERPClassmate[]>> {
        return this.request({ method: 'GET', url: '/me/classmates' });
    }

    // 8.17 GET /me/hall-tickets — the exam tickets of the student
    async getHallTickets(): Promise<ERPApiResponse<ERPHallTicket[]>> {
        return this.request({ method: 'GET', url: '/me/hall-tickets' });
    }

    // 8.18 GET /me/exam-attendance — the exam-day attendance of the student
    async getExamAttendance(): Promise<ERPApiResponse<ERPExamAttendance[]>> {
        return this.request({ method: 'GET', url: '/me/exam-attendance' });
    }

    // 8.19 GET /me/fee-receipts — the receipts of the fees that were really paid
    async getFeeReceipts(): Promise<ERPApiResponse<ERPFeeReceipt[]>> {
        return this.request({ method: 'GET', url: '/me/fee-receipts' });
    }

    // 8.20 GET /school/branding — the logo, the principal's signature and the school stamp of the school
    async getSchoolBranding(): Promise<ERPApiResponse<any>> {
        return this.request({ method: 'GET', url: '/me/branding' });
    }

    // 8.15 GET /integrations/brts/codes (client auth - server to server)
    async getCodes(clientId: string, clientSecret: string): Promise<ERPApiResponse<ERPCodes>> {
        const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
        return this.request({
            method: 'GET',
            url: '/integrations/brts/codes',
            headers: { 'Authorization': `Basic ${auth}` }
        });
    }

    // 8.16 GET /integrations/brts/homework/:assignmentId/marking (client auth)
    async getMarkingKey(assignmentId: string, submissionId: string, clientId: string, clientSecret: string): Promise<ERPApiResponse<ERPMarkingKey>> {
        const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
        return this.request({
            method: 'GET',
            url: `/integrations/brts/homework/${assignmentId}/marking`,
            params: { submissionId },
            headers: { 'Authorization': `Basic ${auth}` }
        });
    }

    // Download file through BRTS proxy (B-17)
    async downloadFile(fileUrl: string): Promise<Buffer> {
        const response = await this.client.get(fileUrl, { responseType: 'arraybuffer' });
        return Buffer.from(response.data);
    }
}

/**
 * ERP /me client for one BRTS user (their own ERP login, contract §8).
 * Uses the stored access token while it is valid; otherwise refreshes through refreshErpLogin(), which
 * saves the ROTATED refresh token too. (Before, the new refresh token was thrown away, so the next
 * refresh re-used an old one and the ERP ended all of that person's BRTS logins; the URL also had
 * /api/v1 twice, so every call failed.)
 */
export async function createERPMeClient(userId: string): Promise<ERPMeApiClient | null> {
    try {
        const User = (await import('../auth/user.model')).default;
        const { ssoConfig, decryptErpToken, refreshErpLogin } = await import('./erp_sso.service');
        const base = ssoConfig().erpBase;
        if (!base) return null;
        const user: any = await User.findById(userId);
        if (!user || !user.erpTokens?.refreshTokenEnc) return null;
        let accessToken = '';
        const exp = user.erpTokens.expiresAt ? new Date(user.erpTokens.expiresAt).getTime() : 0;
        if (user.erpTokens.accessTokenEnc && exp - Date.now() > 60_000) accessToken = decryptErpToken(user.erpTokens.accessTokenEnc);
        else accessToken = (await refreshErpLogin(user))?.accessToken || '';
        if (!accessToken) return null;
        return new ERPMeApiClient({ baseUrl: base, accessToken });
    } catch (error: any) {
        console.error('[ERPMeClient] Failed to create client:', error.message);
        return null;
    }
}

/**
 * Server-to-server client (entitlement, codes, marking key): the ERP checks HTTP Basic client auth on
 * every call (contract §10 "Common"); there is no token step.
 */
export async function createERPClientCredentialsClient(): Promise<ERPMeApiClient> {
    const { ssoConfig } = await import('./erp_sso.service');
    const c = ssoConfig();
    if (!c.erpBase || !c.clientId || !c.clientSecret) throw new Error('NOT_CONFIGURED: ERP_BASE_URL / ERP client id / secret');
    return new ERPMeApiClient({ baseUrl: c.erpBase, accessToken: '', authorization: 'Basic ' + Buffer.from(`${c.clientId}:${c.clientSecret}`).toString('base64') });
}

export { ERPMeApiClient };