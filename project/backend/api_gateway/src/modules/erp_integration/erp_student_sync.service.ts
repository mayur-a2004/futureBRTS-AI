// 🔄 DISABLED (P0-3): Direct ERP Database Sync REMOVED for Phase 0.
// ERP integration will use API-only (OAuth + /me/* + events), NOT direct database access.
// This service is kept for reference; all methods throw.

import { getErpConnection } from '../../config/erp_db.connection'; // DISABLED (P0-3)
import User from '../auth/user.model';
import bcrypt from 'bcryptjs';

export interface ISyncedStudentResult {
  email: string;
  fullName: string;
  studentId: string;
  grade: string | number;
  section: string;
  rollNumber: string | number;
  enrollmentNo: string;
  schoolName: string;
  board: string;
  status: 'CREATED' | 'UPDATED' | 'FAILED';
  error?: string;
}

export class ErpStudentSyncService {
  /**
   * DISABLED (P0-3): Direct ERP database sync removed.
   * ERP integration will use API-only (OAuth + /me/* + events).
   */
  // There is no default password anywhere: an account made without one is unusable until an
  // admin sets it. The parameter is gone, so no caller can slip a master password in.
  public async syncAllStudentsFromErp(): Promise<{
    success: boolean;
    totalFound: number;
    syncedCount: number;
    results: ISyncedStudentResult[];
  }> {
    throw new Error('[P0-3] Direct ERP database sync disabled. Use API-only integration.');
  }

  /**
   * DISABLED (P0-3): Direct ERP database access removed.
   * ERP academic details will come via /me/* API after SSO.
   */
  public async getErpAcademicDetailsByEmail(email: string): Promise<any> {
    console.warn('[ErpStudentSync] getErpAcademicDetailsByEmail called - ERP API not yet implemented (Phase B)');
    return null;
  }

  /**
   * DISABLED (P0-3): Direct ERP database access removed.
   */
  public async updateStudentProfileInBothDbs(userId: string, email: string, updateData: any): Promise<any> {
    throw new Error('[P0-3] Direct ERP database write disabled. Use API-only integration.');
  }
}

export const erpStudentSyncService = new ErpStudentSyncService();