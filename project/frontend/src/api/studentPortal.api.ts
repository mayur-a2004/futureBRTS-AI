// ── The portal of the student (the real data of the server) ─────────────────────
// The dashboard of a student shows the attendance, the homework, the results, the fees and the
// timetable that the server really has for that student. Nothing is written in the file; an empty
// database shows an empty dashboard.

const BASE = '/api/v1/student-portal';

export interface PortalAnswer<T = any> {
  success: boolean;
  status: number;
  data: T;
  source?: 'ERP' | 'BRTS';
  error?: string;
  message?: string;
}

const token = (): string => {
  try {
    return localStorage.getItem('fbrts_token') || localStorage.getItem('token') || '';
  } catch {
    return '';
  }
};

const get = async <T = any>(path: string): Promise<PortalAnswer<T>> => {
  try {
    const res = await fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${token()}` } });
    const body: any = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        success: false,
        status: res.status,
        data: null as unknown as T,
        error: body?.error || `HTTP ${res.status}`,
        message: body?.message,
      };
    }
    return { success: true, status: res.status, data: body?.data as T, source: body?.source };
  } catch (e: any) {
    return {
      success: false,
      status: 0,
      data: null as unknown as T,
      error: 'NETWORK',
      message: e?.message || 'The server could not be reached.',
    };
  }
};

export interface PortalAttendance {
  records: Array<{ date: string; status: string; markedBy?: string }>;
  workingDays: number;
  presentDays: number;
  absentDays: number;
  lateDays: number;
  leaveDays: number;
  rate: number | null;
}

export interface PortalHomework {
  pending: Array<{ id: string; title: string; subject: string; chapter?: string; dueDate: string | null; maxScore: number; teacherName: string; status: string }>;
  submitted: Array<{ id: string; assignmentId: string; title: string; subject: string; submittedAt: string | null; status: string; score: number | null; maxScore: number; feedback: string; teacherRemarks: string }>;
}

export interface PortalResult {
  id: string;
  kind: string;
  title: string;
  subject: string;
  score: number;
  maxScore: number;
  percentage: number | null;
  publishedAt: string | null;
  teacherRemarks: string;
}

export interface PortalFees {
  studentId: string;
  total: number;
  paid: number;
  due: number;
  installments: Array<{ num?: any; title: string; amount: number; dueDate: string | null; status: string; paidAmount: number }>;
}

export interface PortalTimetableRow {
  id: string;
  day: string;
  period: number;
  startTime: string;
  endTime: string;
  subject: string;
  teacherName: string;
  room: string;
}

/** The exam ticket: the papers the student sits, the day, the room and the seat. */
export interface PortalHallTicket {
  hallTicketNo: string;
  examType: string;
  academicYear: string;
  standardGrade: string;
  section: string;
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
export interface PortalExamAttendance {
  hallTicketNo: string;
  examType: string;
  academicYear: string;
  subjectName: string;
  examDate: string;
  startTime: string;
  endTime: string;
  roomNo: string;
  seatNo: string;
  attendance: string;
}

/** A fee receipt: it exists only for a fee that was really paid. */
export interface PortalFeeReceipt {
  receiptNo: string;
  studentName: string;
  title: string;
  amount: number;
  paidDate: string;
  mode: string;
  status: string;
}

/** The school branding of the student's school: logo, principal's signature, school stamp. */
export interface PortalBranding {
  schoolId: string;
  name: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  principalName: string;
  logoUrl: string;
  principalSignatureUrl: string;
  schoolStampUrl: string;
}

export const studentPortalApi = {
  profile: () => get<any>('/profile'),
  attendance: () => get<PortalAttendance>('/attendance'),
  homework: () => get<PortalHomework>('/homework'),
  results: () => get<PortalResult[]>('/results'),
  fees: () => get<PortalFees[]>('/fees'),
  timetable: () => get<PortalTimetableRow[]>('/timetable'),
  hallTickets: () => get<PortalHallTicket[]>('/hall-tickets'),
  examAttendance: () => get<PortalExamAttendance[]>('/exam-attendance'),
  feeReceipts: () => get<PortalFeeReceipt[]>('/fee-receipts'),
  schoolBranding: () => get<PortalBranding>('/school-branding'),
  schoolRoadmap: () => get<any>('/school-roadmap'),
  materials: () => get<any[]>('/materials'),
};

export default studentPortalApi;
