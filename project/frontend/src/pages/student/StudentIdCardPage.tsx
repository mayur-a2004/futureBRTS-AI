// ── Student ID Card ─────────────────────────────────────────────────────────
// Shows student name, school name, BRTS ID, class, section, roll number
// from erpDetails (synced via /api/auth/me). No fake photos — placeholder
// silhouette if no photo. Empty state shows "—" or "No data".

import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, UserRound } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { studentPortalApi } from '@/api/studentPortal.api';
import { fileSrc } from '@/utils/fileUrl';
import { useI18n } from '@/i18n';
import { SchoolBranding } from '@/components/branding/SchoolBranding';

const silhouette =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#1e293b"/><circle cx="32" cy="24" r="12" fill="#475569"/><path d="M10 60c2-14 12-20 22-20s20 6 22 20" fill="#475569"/></svg>');

const field = (label: string, value: string | number | null | undefined) => (
  <div className="py-4 border-b border-gray-800 last:border-0">
    <p className="text-xs font-black uppercase text-gray-400 tracking-wider">{label}</p>
    <p className="text-xl font-black text-white mt-0.5">{value == null || value === '' ? '—' : value}</p>
  </div>
);

export const StudentIdCardPage: React.FC = () => {
  const { user } = useAuth() as any;
  const { t } = useI18n();
  const [branding, setBranding] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // erpDetails comes from /api/auth/me and is kept in the auth context.
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const b = await studentPortalApi.schoolBranding();
    if (b.success) setBranding(b.data || null);
    else setError(b.message || 'The school branding could not be loaded.');
    setLoading(false);
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  const erp: any = user?.erpDetails || {};
  const name =
    `${(user.firstName || '')} ${(user.lastName || '')}`.trim() || user.name || erp.fullName || '—';
  const schoolName = erp.schoolName || user.schoolName || '—';
  const brtsId = erp.permanentBrtsId || user.permanentBrtsId || '—';
  const standard = erp.className || user.standard || '—';
  const section = erp.sectionName || user.section || '—';
  const rollNumber = erp.rollNumber || user.rollNumber || '—';
  const city = erp.address?.city || user.city || '';

  const photo = user.avatarUrl || user.avatar || '';

  return (
    <section className="min-h-screen bg-gray-950 text-gray-100 px-4 py-6 sm:px-6">
      {/* The card prints on its own page */}
      <style>{`
        @media print {
          body { background: white !important; }
          .no-print { display: none !important; }
        }
      `}</style>

      <div className="max-w-md mx-auto space-y-4">
        <div className="flex items-center justify-between gap-3 mb-2">
          <h1 className="text-lg font-black text-white flex items-center gap-2">
            <UserRound className="w-5 h-5 text-indigo-400" /> {t('student.idCard.title')}
          </h1>
          <p className="text-[11px] text-gray-500">{t('student.idCard.subtitle')}</p>
        </div>

        <div className="relative max-w-md mx-auto print:mx-0 print:max-w-none break-inside-avoid">
          <div
            className="id-card rounded-3xl border border-gray-700 bg-gray-900 p-8 sm:p-10 shadow-2xl overflow-hidden relative"
          >
            <div className="absolute inset-0 bg-indigo-950/40 pointer-events-none" />
            <div className="relative z-10 grid grid-cols-12 gap-6 items-start">
              {/* Photo: silhouette if none, never someone else's picture */}
              <div className="col-span-3 flex items-center justify-center">
                <img
                  src={photo ? fileSrc(photo) : silhouette}
                  alt="Student photo"
                  className="w-32 h-32 rounded-2xl border border-gray-700 bg-gray-800 object-cover shadow-lg"
                />
              </div>
              <div className="col-span-9 space-y-2 text-left">
                <div>
                  <p className="text-xs font-black uppercase text-gray-400 tracking-wider">{t('student.idCard.school')}</p>
                  <h2 className="text-xl font-black text-white">{schoolName}</h2>
                </div>
                {city ? (
                  <span className="rounded-lg border border-gray-700 bg-gray-800 px-2.5 py-0.5 text-[10px] font-bold text-gray-300">
                    {city}
                  </span>
                ) : null}
                {field(t('student.idCard.brtsId'), brtsId)}
                {field(t('student.idCard.class'), standard)}
                {field(t('student.idCard.section'), section)}
                {field(t('student.idCard.rollNumber'), rollNumber)}
              </div>
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2 no-print">
            <button
              onClick={() => void load()}
              disabled={loading}
              className="rounded-lg border border-indigo-600 px-3 py-1.5 text-xs font-bold text-indigo-300 hover:bg-indigo-600/10 transition-all disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="mr-1 w-3 h-3 animate-spin inline-block" /> {t('student.idCard.loading')}
              ) : error ? (
                <span>{error}</span>
              ) : (
                <span>Refresh</span>
              )}
            </button>
          </div>
        </div>

        {/* School branding: logo, principal's signature, school stamp (ERP /school/branding via BRTS gateway) */}
        <section className="mt-8 no-print">
          <h2 className="text-xs font-black uppercase tracking-widest text-gray-400 mb-3">
            School branding
          </h2>
          <SchoolBranding
            schoolName={schoolName === '—' ? undefined : schoolName}
            city={city || undefined}
          />
        </section>
      </div>

      {loading ? (
        <p className="text-center mt-6 text-xs text-gray-500">{t('common.loading')}</p>
      ) : error ? (
        <p className="text-center mt-6 text-xs text-red-400">{error}</p>
      ) : null}
    </section>
  );
};

export default StudentIdCardPage;
