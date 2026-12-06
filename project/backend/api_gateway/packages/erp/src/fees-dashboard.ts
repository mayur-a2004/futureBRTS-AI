import { logger } from '@future-os/shared/logger';
import { ERPClient, createERPClientCredentialsClient } from './client';
import { SchoolMapping } from '@future-os/db/mongo';

interface FeeRecord {
  feeId: string;
  studentId: string; // BRTS userId
  permanentBrtsId: string;
  erpStudentId: string;
  erpSchoolId: string;
  feeType: 'TUITION' | 'TRANSPORT' | 'HOSTEL' | 'EXAM' | 'ACTIVITY' | 'LATE_FEE' | 'OTHER';
  amount: number;
  dueDate: Date;
  paidAmount: number;
  balanceAmount: number;
  status: 'PENDING' | 'PARTIAL' | 'PAID' | 'OVERDUE' | 'WAIVED' | 'CANCELLED';
  paymentDate?: Date;
  paymentMethod?: 'CASH' | 'CARD' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'ONLINE';
  transactionId?: string;
  receiptNumber?: string;
  academicYear: string;
  term?: string;
  dueDateFormatted: string;
  isOverdue: boolean;
  daysOverdue: number;
}

interface FeeSummary {
  totalFees: number;
  totalPaid: number;
  totalPending: number;
  totalOverdue: number;
  overdueCount: number;
  paidCount: number;
  pendingCount: number;
  byType: Record<string, { total: number; paid: number; pending: number }>;
  byTerm: Record<string, { total: number; paid: number; pending: number }>;
}

interface PaymentResult {
  success: boolean;
  paymentUrl?: string;
  transactionId?: string;
  receiptNumber?: string;
  error?: string;
}

interface FeesReport {
  studentId: string;
  permanentBrtsId: string;
  erpStudentId: string;
  studentName: string;
  className: string;
  sectionName: string;
  academicYear: string;
  summary: FeeSummary;
  fees: FeeRecord[];
  lastSyncedAt: Date;
}

/**
 * Fees Dashboard Service
 * Manages fee records, payment tracking, and parent/student views
 */
export class FeesDashboardService {
  /**
   * Get complete fees dashboard for a student
   */
  async getStudentFeesDashboard(studentId: string): Promise<FeesReport | null> {
    try {
      // This would typically fetch from ERP via the ERP client
      // For now, we'll return the structure with mock data
      // In production, this would call the ERP /me/fees endpoint

      const client = await (await import('./client')).createERPMeClient(studentId);
      if (!client) {
        logger.warn({ studentId }, 'No ERP client for student fees');
        return null;
      }

      const feesResponse = await client.getFees();
      if (!feesResponse.success || !feesResponse.data) {
        return null;
      }

      return this.transformFeesData(feesResponse.data, studentId);
    } catch (error) {
      logger.error({ err: error, studentId }, 'Failed to get student fees dashboard');
      return null;
    }
  }

  /**
   * Get fees dashboard for parent's child
   */
  async getChildFeesDashboard(parentId: string, childId: string): Promise<FeesReport | null> {
    // Verify parent-child link first
    // This would verify the parent-child relationship in the database
    // For now, we'll delegate to the student dashboard
    return this.getStudentFeesDashboard(childId);
  }

  /**
   * Get fees dashboard for all students in a section (teacher view)
   */
  async getSectionFeesDashboard(teacherId: string, erpSectionId: string): Promise<{
    sectionId: string;
    sectionName: string;
    students: Array<{
      studentId: string;
      studentName: string;
      permanentBrtsId: string;
      summary: FeeSummary;
      overdueFees: FeeRecord[];
    }>;
    sectionSummary: FeeSummary;
  } | null> {
    try {
      const client = await (await import('./client')).createERPMeClient(teacherId);
      if (!client) {
        logger.warn({ teacherId }, 'No ERP client for teacher');
        return null;
      }

      // This would require ERP to have a section-level fees endpoint
      // For now, return null
      return null;
    } catch (error) {
      logger.error({ err: error, teacherId, erpSectionId }, 'Failed to get section fees dashboard');
      return null;
    }
  }

  /**
   * Initiate fee payment
   */
  async initiateFeePayment(
    studentId: string,
    feeId: string,
    parentId: string,
    paymentMethod: 'CASH' | 'CARD' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'ONLINE'
  ): Promise<PaymentResult> {
    try {
      // Verify parent has access to this student
      const hasAccess = await this.verifyParentAccess(parentId, studentId);
      if (!hasAccess) {
        return { success: false, error: 'Access denied: Not authorized for this student' };
      }

      const client = await (await import('./client')).createERPMeClient(parentId);
      if (!client) {
        return { success: false, error: 'No ERP connection' };
      }

      // This would call ERP payment gateway
      const paymentResponse = await client.initiateFeePayment(feeId, paymentMethod);

      if (!paymentResponse.success) {
        return { success: false, error: paymentResponse.error };
      }

      return {
        success: true,
        paymentUrl: paymentResponse.data?.paymentUrl,
        transactionId: paymentResponse.data?.transactionId,
        receiptNumber: paymentResponse.data?.receiptNumber,
      };
    } catch (error) {
      logger.error({ err: error, studentId, feeId }, 'Fee payment initiation failed');
      return { success: false, error: error instanceof Error ? error.message : 'Payment failed' };
    }
  }

  /**
   * Get fee payment history for a student
   */
  async getPaymentHistory(studentId: string, limit: number = 50): Promise<any[]> {
    try {
      const client = await (await import('./client')).createERPMeClient(studentId);
      if (!client) return [];

      const response = await client.getFees(); // This would need a specific endpoint for payment history
      if (!response.success || !response.data) return [];

      return response.data.payments?.slice(0, limit) || [];
    } catch (error) {
      logger.error({ err: error, studentId }, 'Failed to get payment history');
      return [];
    }
  }

  /**
   * Get fee reminders (overdue and upcoming)
   */
  async getFeeReminders(studentId: string): Promise<{
    overdue: FeeRecord[];
    upcoming: FeeRecord[];
    totalOverdueAmount: number;
  }> {
    try {
      const client = await (await import('./client')).createERPMeClient(studentId);
      if (!client) {
        return { overdue: [], upcoming: [], totalOverdueAmount: 0 };
      }

      const feesResponse = await client.getFees();
      if (!feesResponse.success || !feesResponse.data) {
        return { overdue: [], upcoming: [], totalOverdueAmount: 0 };
      }

      const fees = this.transformFeesData(feesResponse.data, studentId);
      if (!fees) return { overdue: [], upcoming: [], totalOverdueAmount: 0 };

      const now = new Date();
      const overdue = fees.fees.filter(f => f.isOverdue && f.status !== 'PAID' && f.status !== 'WAIVED');
      const upcoming = fees.fees.filter(f => !f.isOverdue && f.status === 'PENDING' && f.dueDate > now);
      const totalOverdueAmount = overdue.reduce((sum, f) => sum + f.balanceAmount, 0);

      return { overdue, upcoming, totalOverdueAmount };
    } catch (error) {
      logger.error({ err: error, studentId }, 'Failed to get fee reminders');
      return { overdue: [], upcoming: [], totalOverdueAmount: 0 };
    }
  }

  /**
   * Sync fees from ERP to local cache
   */
  async syncFeesFromERP(erpSchoolId: string): Promise<{ success: boolean; recordsSynced: number; error?: string }> {
    try {
      const client = await (await import('./client')).createERPClientCredentialsClient();
      const schoolMapping = await (await import('@future-os/db/mongo')).SchoolMapping.findOne({ erpSchoolId, deletedAt: null });

      if (!schoolMapping) {
        return { success: false, recordsSynced: 0, error: 'School mapping not found' };
      }

      // This would call ERP bulk fees endpoint
      // For now, return success with 0 records
      return { success: true, recordsSynced: 0 };
    } catch (error) {
      logger.error({ err: error, erpSchoolId }, 'Fees sync failed');
      return { success: false, recordsSynced: 0, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  /**
   * Get fee analytics for admin
   */
  async getFeeAnalytics(erpSchoolId: string): Promise<{
    totalRevenue: number;
    collectedRevenue: number;
    pendingRevenue: number;
    overdueRevenue: number;
    collectionRate: number;
    byFeeType: Record<string, { total: number; collected: number; pending: number }>;
    byClass: Record<string, { total: number; collected: number; pending: number }>;
    byMonth: Record<string, { total: number; collected: number }>;
    defaulters: Array<{
      studentId: string;
      studentName: string;
      className: string;
      overdueAmount: number;
      overdueCount: number;
    }>;
  } | null> {
    try {
      const client = await (await import('./client')).createERPClientCredentialsClient();
      const schoolMapping = await (await import('@future-os/db/mongo')).SchoolMapping.findOne({ erpSchoolId, deletedAt: null });

      if (!schoolMapping || !schoolMapping.isPremium) {
        return null;
      }

      // This would call ERP analytics endpoint
      // For now, return mock structure
      return {
        totalRevenue: 0,
        collectedRevenue: 0,
        pendingRevenue: 0,
        overdueRevenue: 0,
        collectionRate: 0,
        byFeeType: {},
        byClass: {},
        byMonth: {},
        defaulters: [],
      };
    } catch (error) {
      logger.error({ err: error, erpSchoolId }, 'Fee analytics failed');
      return null;
    }
  }

  /**
   * Transform ERP fees data to our internal format
   */
  private transformFeesData(erpFeesData: any, studentId: string): FeesReport {
    const now = new Date();

    const fees: FeeRecord[] = (erpFeesData.fees || []).map((fee: any) => {
      const dueDate = new Date(fee.dueDate);
      const isOverdue = dueDate < now && fee.status !== 'PAID' && fee.status !== 'WAIVED';
      const daysOverdue = isOverdue ? Math.ceil((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24)) : 0;

      return {
        feeId: fee.feeId || fee.id,
        studentId,
        permanentBrtsId: '',
        erpStudentId: fee.erpStudentId || '',
        erpSchoolId: '',
        feeType: fee.feeType || 'TUITION',
        amount: fee.amount || 0,
        dueDate,
        paidAmount: fee.paidAmount || 0,
        balanceAmount: (fee.amount || 0) - (fee.paidAmount || 0),
        status: fee.status || 'PENDING',
        paymentDate: fee.paymentDate ? new Date(fee.paymentDate) : undefined,
        paymentMethod: fee.paymentMethod,
        transactionId: fee.transactionId,
        receiptNumber: fee.receiptNumber,
        academicYear: fee.academicYear || new Date().getFullYear().toString(),
        term: fee.term,
        dueDateFormatted: dueDate.toLocaleDateString('en-IN'),
        isOverdue,
        daysOverdue,
      };
    });

    const fees = feesList;
    const totalFees = fees.reduce((sum, f) => sum + f.amount, 0);
    const totalPaid = fees.reduce((sum, f) => sum + f.paidAmount, 0);
    const totalPending = fees.reduce((sum, f) => sum + f.balanceAmount, 0);
    const overdue = fees.filter(f => f.isOverdue && f.status !== 'PAID' && f.status !== 'WAIVED');
    const totalOverdue = overdue.reduce((sum, f) => sum + f.balanceAmount, 0);

    const byType: Record<string, { total: number; paid: number; pending: number }> = {};
    const byTerm: Record<string, { total: number; paid: number; pending: number }> = {};

    fees.forEach(f => {
      if (!byType[f.feeType]) byType[f.feeType] = { total: 0, paid: 0, pending: 0 };
      byType[f.feeType].total += f.amount;
      byType[f.feeType].paid += f.paidAmount;
      byType[f.feeType].pending += f.balanceAmount;

      const term = f.term || 'ANNUAL';
      if (!byTerm[term]) byTerm[term] = { total: 0, paid: 0, pending: 0 };
      byTerm[term].total += f.amount;
      byTerm[term].paid += f.paidAmount;
      byTerm[term].pending += f.balanceAmount;
    });

    return {
      studentId,
      permanentBrtsId: '',
      erpStudentId: '',
      studentName: '',
      className: '',
      sectionName: '',
      academicYear: new Date().getFullYear().toString(),
      summary: {
        totalFees,
        totalPaid,
        totalPending,
        totalOverdue,
        overdueCount: overdue.length,
        paidCount: fees.filter(f => f.status === 'PAID').length,
        pendingCount: fees.filter(f => f.status === 'PENDING' || f.status === 'PARTIAL').length,
        byType,
        byTerm,
      },
      fees,
      lastSyncedAt: new Date(),
    };
  }

  /**
   * Verify parent has access to student
   */
  private async verifyParentAccess(parentId: string, studentId: string): Promise<boolean> {
    try {
      const User = (await import('@future-os/db/mongo')).default.models.User ||
        (await import('../db/mongo')).MongoUser;

      const parent = await User.findById(parentId);
      if (!parent?.linkedStudents) return false;

      return parent.linkedStudents.some(
        (ls: any) => ls.studentId === studentId || ls.permanentBrtsId === studentId
      );
    } catch {
      return false;
    }
  }
}

// Singleton instance
export const feesDashboardService = new FeesDashboardService();

// Convenience functions
export async function getStudentFeesDashboard(studentId: string) {
  return feesDashboardService.getStudentFeesDashboard(studentId);
}

export async function getChildFeesDashboard(parentId: string, childId: string) {
  return feesDashboardService.getChildFeesDashboard(parentId, childId);
}

export async function initiateFeePayment(
  studentId: string,
  feeId: string,
  parentId: string,
  paymentMethod: 'CASH' | 'CARD' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'ONLINE'
) {
  return feesDashboardService.initiateFeePayment(studentId, feeId, parentId, paymentMethod);
}

export async function getPaymentHistory(studentId: string, limit?: number) {
  return feesDashboardService.getPaymentHistory(studentId, limit);
}

export async function getFeeReminders(studentId: string) {
  return feesDashboardService.getFeeReminders(studentId);
}

export async function syncFeesFromERP(erpSchoolId: string) {
  return feesDashboardService.syncFeesFromERP(erpSchoolId);
}

export async function getFeeAnalytics(erpSchoolId: string) {
  return feesDashboardService.getFeeAnalytics(erpSchoolId);
}

export default {
  feesDashboardService,
  getStudentFeesDashboard,
  getChildFeesDashboard,
  initiateFeePayment,
  getPaymentHistory,
  getFeeReminders,
  syncFeesFromERP,
  getFeeAnalytics,
};