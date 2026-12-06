export declare function getSchoolMapping(schoolId: string): Promise<{
    schoolId: string;
    mapped: boolean;
}>;
export declare function syncCurriculum(schoolId: string): Promise<{
    success: boolean;
    synced: number;
}>;
export declare function getCurriculum(schoolId: string, board: string, medium: string, className: string, subject: string): Promise<{
    schoolId: string;
    board: string;
    medium: string;
    class: string;
    subject: string;
    chapters: never[];
}>;
export declare function getTeacherSections(teacherId: string): Promise<never[]>;
export declare function getSectionStudents(sectionId: string): Promise<never[]>;
export declare function getStudentProfile(studentId: string): Promise<{
    studentId: string;
    name: string;
    class: string;
    section: string;
}>;
export declare function getStudentHomework(studentId: string): Promise<never[]>;
export declare function getStudentTimetable(studentId: string): Promise<never[]>;
export declare function getStudentAttendance(studentId: string): Promise<never[]>;
export declare function getStudentFees(studentId: string): Promise<{
    paid: boolean;
    amount: number;
}>;
export declare function getStudentResults(studentId: string): Promise<never[]>;
export declare function getStudentNotices(studentId: string): Promise<never[]>;
export declare function submitHomework(input: any): Promise<{
    success: boolean;
    submissionId: string;
}>;
export declare function requestHomeworkAICheck(input: any): Promise<{
    checkId: string;
    status: string;
}>;
export declare function getHomeworkAICheckResult(checkId: string): Promise<{
    checkId: string;
    score: number;
    feedback: string;
}>;
export declare function createClassTest(input: any): Promise<any>;
export declare function getClassTests(teacherId: string): Promise<never[]>;
export declare function getClassTest(testId: string): Promise<{
    testId: string;
    title: string;
    questions: never[];
}>;
export declare function publishClassTestResults(testId: string, results: any): Promise<{
    success: boolean;
    published: any;
}>;
export declare function syncExamResults(input: any): Promise<{
    success: boolean;
    synced: number;
}>;
export declare function getExamResults(studentId: string): Promise<never[]>;
export declare function syncAttendance(input: any): Promise<{
    success: boolean;
    synced: number;
}>;
export declare function getFeeDetails(studentId: string): Promise<{
    total: number;
    paid: number;
    due: number;
    invoices: never[];
}>;
export declare function processFeePayment(input: any): Promise<{
    success: boolean;
    receiptId: string;
}>;
export declare function getNotices(schoolId: string): Promise<never[]>;
export declare function createNotice(input: any): Promise<any>;
export declare function getSchoolMappings(): Promise<never[]>;
export declare function createSchoolMapping(input: any): Promise<any>;
export declare function updateSchoolMapping(mappingId: string, input: any): Promise<{
    success: boolean;
    mappingId: string;
}>;
export declare function deleteSchoolMapping(mappingId: string): Promise<{
    success: boolean;
}>;
//# sourceMappingURL=service.d.ts.map