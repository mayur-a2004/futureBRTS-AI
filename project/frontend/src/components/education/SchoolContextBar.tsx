import React from 'react';
import { School, ShieldCheck, GraduationCap, Lock, LogOut } from 'lucide-react';
import { teacherClassKeysOf, labelFromClassKey, studentClassOf } from '../../utils/myClass';

interface SchoolContextBarProps {
  moduleTitle: string;
  selectedClass: string;
  onClassChange: (newClass: string) => void;
  selectedSubject?: string;
  onSubjectChange?: (newSubject: string) => void;
}

export const SchoolContextBar: React.FC<SchoolContextBarProps> = ({
  moduleTitle,
  selectedClass,
  onClassChange,
}) => {
  // Read user role strictly from stored session
  const storedUser = localStorage.getItem('fbrts_user') || localStorage.getItem('fbrts_teacher_user');
  const parsedUser = storedUser ? JSON.parse(storedUser) : null;
  const userRole = parsedUser?.role || (localStorage.getItem('fbrts_teacher_token') ? 'TEACHER' : 'STUDENT');

  const teacherName = parsedUser ? `${parsedUser.firstName || ''} ${parsedUser.lastName || ''}`.trim() || parsedUser.name : '';
  const schoolName = parsedUser?.teacherDetails?.schoolName || parsedUser?.schoolName || '';

  const handleTeacherLogout = () => {
    localStorage.removeItem('fbrts_teacher_token');
    localStorage.removeItem('fbrts_teacher_user');
    localStorage.removeItem('fbrts_token');
    localStorage.removeItem('fbrts_user');
    window.location.href = '/future-education/teacher';
  };

  return (
    <div className="p-5 rounded-3xl bg-gradient-to-r from-zinc-950 via-purple-950/40 to-zinc-950 border border-purple-500/20 shadow-xl mb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
      
      {/* School Org Title & Module Badge */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center text-purple-400 shrink-0 shadow-md">
          <School size={22} />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black uppercase text-purple-400 tracking-widest">
              {schoolName} • Education OS
            </span>
            <span className="px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20 text-[9px] font-bold">
              {moduleTitle}
            </span>
          </div>
          <h2 className="text-lg font-black text-white tracking-tight flex items-center gap-2">
            {userRole === 'TEACHER' ? `Faculty Workspace — ${teacherName}` : 'Student Learning Hub'}
          </h2>
        </div>
      </div>

      {/* Role Badge, Class Selector & Logout */}
      <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-end">
        
        {/* Role Badge */}
        <div className="px-3 py-1.5 rounded-2xl bg-black/60 border border-white/10 text-xs font-bold flex items-center gap-1.5 text-purple-300">
          {userRole === 'TEACHER' ? (
            <>
              <GraduationCap size={14} className="text-purple-400" />
              <span>Verified Teacher Account</span>
            </>
          ) : (
            <>
              <ShieldCheck size={14} className="text-indigo-400" />
              <span>Registered Student Account</span>
            </>
          )}
        </div>

        {/* Multi-Class Selector Dropdown (Teacher) vs Locked Badge (Student) */}
        {userRole === 'TEACHER' ? (
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 bg-black/60 border border-purple-500/30 p-1.5 rounded-2xl">
              <span className="text-[10px] font-black uppercase text-purple-400 pl-2">Active Class:</span>
              <select
                value={selectedClass}
                onChange={(e) => onClassChange(e.target.value)}
                className="bg-zinc-900 border border-white/10 rounded-xl px-3 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-purple-500 cursor-pointer"
              >
                {(() => {
                  // Only the classes on the teacher's own account; none → say so.
                  const list = teacherClassKeysOf(parsedUser);
                  if (list.length === 0) return <option value="">No classes assigned</option>;

                  const formatLabel = (raw: string) => {
                    const clean = raw.replace(/^CLASS-?/i, '');
                    if (clean.includes('_SEC_')) {
                      const parts = clean.split('_SEC_');
                      const stdNum = parts[0].replace(/[^0-9]/g, '');
                      const rest = parts[1]?.split('_') || [];
                      const sec = rest[0] || '';
                      const sub = rest.slice(1).join(' ').toLowerCase();
                      const formattedSub = sub ? sub.charAt(0).toUpperCase() + sub.slice(1) : '';
                      return `Class ${stdNum}${sec ? `-${sec}` : ''}${formattedSub ? ` (${formattedSub})` : ''}`;
                    }
                    return labelFromClassKey(raw);
                  };

                  return list.map(cId => (
                    <option key={cId} value={cId}>
                      {formatLabel(cId)}
                    </option>
                  ));
                })()}
              </select>
            </div>

            {/* 🚪 Teacher Logout Button */}
            <button
              onClick={handleTeacherLogout}
              className="px-3.5 py-2 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
              title="Log out teacher account"
            >
              <LogOut size={14} className="text-rose-400" />
              <span>Log Out</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 bg-indigo-950/60 border border-indigo-500/30 px-3 py-2 rounded-2xl text-xs font-bold text-indigo-300">
              <Lock size={14} className="text-indigo-400" />
              <span>
                {studentClassOf(parsedUser).label ? `Assigned: ${studentClassOf(parsedUser).label}` : 'No class linked yet'} {parsedUser?.board ? `(${String(parsedUser.board).toUpperCase()})` : ''}
              </span>
            </div>

            {/* 👨‍🏫 Faculty Portal Link Button (Only for Teachers) */}
            {(parsedUser?.role === 'TEACHER' || parsedUser?.role === 'teacher' || parsedUser?.isTeacher) && (
              <button
                onClick={() => window.location.href = '/future-education/teacher'}
                className="px-3.5 py-2 rounded-2xl bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 border border-purple-500/30 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                title="Faculty / Teacher Portal"
              >
                <GraduationCap size={14} className="text-purple-400" />
                <span>Teacher Portal ↗</span>
              </button>
            )}
          </div>
        )}
      </div>

    </div>
  );
};

export default SchoolContextBar;
