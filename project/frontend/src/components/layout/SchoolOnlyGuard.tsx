import React from 'react';
import { Link } from 'react-router-dom';
import { School, ShieldAlert, GraduationCap, Settings } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

interface SchoolOnlyGuardProps {
  children: React.ReactNode;
  studentOnly?: boolean;
  allowStaff?: boolean;
}

export function isUserSchoolLinked(user: any): boolean {
  if (!user) return false;
  return Boolean(
    user.permanentBrtsId ||
    user.authProvider === 'erp_sso' ||
    user.erpDetails?.schoolId ||
    user.erpDetails?.studentId ||
    user.erpTokens?.schoolId ||
    user.erpTokens?.accessTokenEnc
  );
}

export function isUserSchoolStaff(user: any): boolean {
  if (!user) return false;
  const r = String(user.role || '').toUpperCase();
  const v = String(user.erpDetails?.brtsView || user.erpTokens?.brtsView || '').toUpperCase();
  return (
    Boolean(user.isTeacher) ||
    ['TEACHER', 'PRINCIPAL', 'ADMIN', 'STAFF', 'SCHOOL_ADMIN'].includes(r) ||
    ['TEACHER', 'PRINCIPAL', 'ADMIN', 'STAFF'].includes(v)
  );
}

export const SchoolOnlyGuard: React.FC<SchoolOnlyGuardProps> = ({
  children,
  studentOnly = false,
  allowStaff = true,
}) => {
  const { user } = useAuth() as any;
  const linked = isUserSchoolLinked(user);
  const staff = isUserSchoolStaff(user);

  if (!linked) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-white/10 bg-[#0d0a1a] p-8 text-center space-y-5 shadow-2xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
            <School size={28} />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-black text-white">School Account Required</h2>
            <p className="text-sm text-gray-400 leading-relaxed">
              This section is only available when you sign in with your School account (ERP SSO) or connect your school from Settings.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <Link
              to="/settings"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold uppercase tracking-wider transition-colors"
            >
              <Settings size={15} /> Connect School
            </Link>
            <Link
              to="/future-education"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-200 text-xs font-bold uppercase tracking-wider transition-colors"
            >
              Back to Learning Hub
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (studentOnly && staff && !allowStaff) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-amber-500/20 bg-[#0d0a1a] p-8 text-center space-y-5 shadow-2xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <ShieldAlert size={28} />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-black text-white">Student Account Only</h2>
            <p className="text-sm text-gray-400 leading-relaxed">
              You are signed in as <span className="text-white font-semibold">{user?.name || 'School Staff'}</span> ({String(user?.role || 'Staff').toUpperCase()}). Student ID Card, Fee Receipts, and Hall Tickets are only shown for student accounts.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <Link
              to="/future-education/teacher-dashboard"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold uppercase tracking-wider transition-colors"
            >
              <GraduationCap size={15} /> Teacher Workspace
            </Link>
            <Link
              to="/student/school-branding"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-200 text-xs font-bold uppercase tracking-wider transition-colors"
            >
              School Branding
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

export default SchoolOnlyGuard;
