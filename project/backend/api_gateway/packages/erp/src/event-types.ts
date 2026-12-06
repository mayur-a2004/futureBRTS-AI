// Auto-generated from event-schemas.json
// Event type definitions for ERP → BRTS webhook events

export type ERPEventType =
  | 'SCHOOL_CREATED'
  | 'SCHOOL_UPDATED'
  | 'SCHOOL_SUSPENDED'
  | 'SCHOOL_REACTIVATED'
  | 'STUDENT_ADMITTED'
  | 'STUDENT_TRANSFERRED'
  | 'STUDENT_EXITED'
  | 'STAFF_JOINED'
  | 'STAFF_LEFT'
  | 'BRTS_CONSENT_GIVEN'
  | 'BRTS_CONSENT_WITHDRAWN'
  | 'BRTS_LINKED'
  | 'BRTS_UNLINKED'
  | 'BRTS_HIDDEN'
  | 'FEE_PAID'
  | 'INVOICE_PAID'
  | 'CLASS_TEST_SCHEDULED'
  | 'CLASS_TEST_PUBLISHED'
  | 'HOMEWORK_ASSIGNED'
  | 'HOMEWORK_AI_CHECKED'
  | 'NOTE_SHARED'
  | 'PERMISSIONS_CHANGED'
  | 'ROLE_ASSIGNED';

export interface ERPEventBase {
  eventId: string;
  eventType: ERPEventType;
  schoolId: string;
  occurredAt: string; // ISO8601
}

export interface ERPSchoolEventData {
  schoolId: string;
  code: string;
  name: string;
  board: string;
  medium: string;
  trustId: string;
  isTest: boolean;
  changedFields?: string[];
  reason?: string;
  suspendedBy?: string;
  suspendedAt?: string;
  reactivatedBy?: string;
  reactivatedAt?: string;
}

export interface ERPStudentEventData {
  studentId: string;
  permanentBrtsId: string;
  fullName?: string;
  email?: string;
  phone?: string;
  dateOfBirth?: string;
  gender?: string;
  class?: string;
  section?: string;
  stream?: string;
  medium?: string;
  board?: string;
  rollNumber?: string;
  enrollmentNo?: string;
  erpSectionId?: string;
  erpClassId?: string;
  erpTrackId?: string;
  gradeNumber?: number;
  parentDetails?: {
    parentEmail: string;
    parentPhone: string;
  };
  fromSectionId?: string;
  toSectionId?: string;
  fromClassId?: string;
  toClassId?: string;
  fromSchoolId?: string;
  toSchoolId?: string;
  effectiveFrom?: string;
  exitReason?: string;
  exitDate?: string;
  tcNumber?: string;
}

export interface ERPStaffEventData {
  staffId: string;
  permanentBrtsId: string;
  fullName: string;
  email: string;
  phone: string;
  role: string;
  subjects: string[];
  assignedClasses: string[];
  assignedSections: string[];
  joiningDate: string;
  erpEmployeeId: string;
  exitReason?: string;
  exitDate?: string;
}

export interface ERPConsentEventData {
  permanentBrtsId: string;
  studentId: string;
  consentState: 'GIVEN' | 'WITHDRAWN';
  givenBy?: 'PARENT';
  withdrawnBy?: 'PARENT';
  givenAt?: string;
  withdrawnAt?: string;
  consentVersion: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface ERPLinkEventData {
  permanentBrtsId: string;
  erpUserId: string;
  linkedAt?: string;
  unlinkedAt?: string;
  linkMethod?: 'SSO' | 'MANUAL' | 'BULK';
  unlinkedBy?: 'USER' | 'ADMIN';
  hiddenBy?: 'ADMIN' | 'PARENT';
  hiddenAt?: string;
  reason?: string;
}

export interface ERPFeeEventData {
  studentId: string;
  permanentBrtsId: string;
  invoiceId: string;
  amountPaid: number;
  currency: 'INR';
  paymentMode: 'UPI' | 'CARD' | 'NET_BANKING' | 'CASH' | 'CHEQUE';
  transactionId: string;
  utrNumber: string;
  paidAt: string;
  feeType?: 'TUITION' | 'TRANSPORT' | 'HOSTEL' | 'ACTIVITY' | 'OTHER';
  totalAmount?: number;
}

export interface ERPClassTestEventData {
  classTestId: string;
  teacherId: string;
  erpSectionId: string;
  title: string;
  subject: string;
  chapter: string;
  topic: string;
  board: string;
  class: string;
  medium: string;
  scheduledAt: string;
  durationMinutes: number;
  totalQuestions: number;
  numberOfSets: number;
  language: string;
  blueprint: Record<string, unknown>;
  tokenCost: number;
  publishedAt?: string;
  totalStudents?: number;
  attemptedStudents?: number;
}

export interface ERPHomeworkEventData {
  assignmentId: string;
  teacherId: string;
  erpSectionId: string;
  title: string;
  description: string;
  subject: string;
  chapter: string;
  topic: string;
  assignedAt: string;
  dueAt: string;
  maxMarks: number;
  allowAiCheck: boolean;
  attachments: string[];
  submissionId?: string;
  aiScore?: number;
  aiFeedbackSummary?: string;
  breakdown?: Array<{
    criterion: string;
    aiMarks: number;
    maxMarks: number;
    comment: string;
  }>;
  aiConfidenceScore?: number;
  checkedAt?: string;
  model?: string;
  calibration?: boolean;
}

export interface ERPNoteEventData {
  noteId: string;
  teacherId: string;
  title: string;
  content: string;
  subject: string;
  chapter: string;
  topic: string;
  sectionIds: string[];
  sharedAt: string;
}

export interface ERPPermissionEventData {
  userId: string;
  permanentBrtsId: string;
  oldRole?: string;
  newRole?: string;
  role?: string;
  changedBy: string;
  assignedBy: string;
  changedAt: string;
  assignedAt: string;
  scope?: 'SCHOOL' | 'SECTION' | 'CLASS';
  scopeId?: string;
}

// Full event payload types
export type ERPEventPayload =
  | (ERPEventBase & { data: ERPSchoolEventData; eventType: 'SCHOOL_CREATED' | 'SCHOOL_UPDATED' | 'SCHOOL_SUSPENDED' | 'SCHOOL_REACTIVATED' })
  | (ERPEventBase & { data: ERPStudentEventData; eventType: 'STUDENT_ADMITTED' | 'STUDENT_TRANSFERRED' | 'STUDENT_EXITED' })
  | (ERPEventBase & { data: ERPStaffEventData; eventType: 'STAFF_JOINED' | 'STAFF_LEFT' })
  | (ERPEventBase & { data: ERPConsentEventData; eventType: 'BRTS_CONSENT_GIVEN' | 'BRTS_CONSENT_WITHDRAWN' })
  | (ERPEventBase & { data: ERPLinkEventData; eventType: 'BRTS_LINKED' | 'BRTS_UNLINKED' | 'BRTS_HIDDEN' })
  | (ERPEventBase & { data: ERPFeeEventData; eventType: 'FEE_PAID' | 'INVOICE_PAID' })
  | (ERPEventBase & { data: ERPClassTestEventData; eventType: 'CLASS_TEST_SCHEDULED' | 'CLASS_TEST_PUBLISHED' })
  | (ERPEventBase & { data: ERPHomeworkEventData; eventType: 'HOMEWORK_ASSIGNED' | 'HOMEWORK_AI_CHECKED' })
  | (ERPEventBase & { data: ERPNoteEventData; eventType: 'NOTE_SHARED' })
  | (ERPEventBase & { data: ERPPermissionEventData; eventType: 'PERMISSIONS_CHANGED' | 'ROLE_ASSIGNED' });

// Webhook headers
export interface ERPWebhookHeaders {
  'x-erp-signature': string;
  'x-erp-timestamp': string;
  'x-idempotency-key'?: string;
  'content-type': 'application/json';
}

// Results webhook payload (ERP → BRTS)
export interface ERPResultsWebhookPayload {
  items: Array<{
    idempotencyKey: string;
    schemaVersion: string;
    kind: 'HOMEWORK_AI_CHECK' | 'CLASS_TEST' | 'PRACTICE_EXAM' | 'QUIZ_SUMMARY' | 'MASTERY_SUMMARY' | 'STUDY_TIME' | 'AI_ROADMAP_PROGRESS' | 'DATA_DELETED' | 'NOTE_SHARED';
    permanentBrtsId: string;
    schoolId: string;
    occurredAt: string;
    data: Record<string, unknown>;
  }>;
}

// Results acknowledgment payload (BRTS → ERP)
export interface ERPResultsAckPayload {
  items: Array<{
    idempotencyKey: string;
    status: 'acknowledged' | 'already_acknowledged' | 'failed';
    error?: string;
  }>;
}

// Entitlement sync payload (ERP → BRTS)
export interface ERPEntitlementSyncPayload {
  schoolId: string;
  isPremium: boolean;
  premiumExpiresAt?: string;
  syncStatus: 'ACTIVE' | 'PAUSED' | 'ERROR';
  users?: Array<{
    permanentBrtsId: string;
    email: string;
    erpTokens?: {
      accessTokenEnc: string;
      refreshTokenEnc: string;
      expiresAt: string;
      schoolId: string;
      brtsView: string;
      trackId: string;
      erpClassId: string;
      erpSectionId: string;
      erpTrackId: string;
      gradeNumber: number;
      sections: Array<{ erpSectionId: string; erpTrackId: string; erpClassId: string }>;
      studentId: string;
    };
    consentState?: 'GIVEN' | 'WITHDRAWN';
    consentVersion?: string;
    consentGivenBy?: string;
    linkedStudents?: Array<{ studentId: string; permanentBrtsId: string; erpSchoolId: string }>;
  }>;
}

// User profile response (BRTS → ERP for /me/profile)
export interface BRTSUserProfileResponse {
  identity: {
    permanentBrtsId: string;
    fullName: string;
    email: string;
    phone: string;
    avatarUrl: string;
    roles: string[];
    premium: boolean;
    subscriptionTier: string;
    languagePreference?: string;
  };
  memberships: Array<{
    schoolId: string;
    erpSchoolId: string;
    role: string;
    erpClassId?: string;
    erpSectionId?: string;
    erpTrackId?: string;
    gradeNumber?: number;
    sections?: Array<{ erpSectionId: string; erpTrackId: string; erpClassId: string }>;
    studentId?: string;
    brtsView?: string;
    trackId?: string;
  }>;
  consents: Array<{
    studentId: string;
    state: 'GIVEN' | 'WITHDRAWN';
    version?: string;
    givenBy?: string;
    givenAt?: string;
  }>;
  linkedStudents: Array<{
    studentId: string;
    permanentBrtsId: string;
    erpSchoolId: string;
  }>;
  school?: {
    schoolId: string;
    name?: string;
    board?: string;
    medium?: string;
  } | null;
}