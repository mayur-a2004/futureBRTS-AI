// ── School Branding ─────────────────────────────────────────────────────────
// The logo, principal's signature and school stamp of the school of the signed-in
// student, plus school name and city from erpDetails (/api/auth.me). ERP owns it
// (GET /school/branding, proxied through the BRTS gateway).

import React from 'react';
import { useAuth } from '@/context/AuthContext';
import { SchoolBranding } from '@/components/branding/SchoolBranding';
import { useI18n } from '@/i18n';

export const SchoolBrandingPage: React.FC = () => {
  const { user } = useAuth() as any;
  const { t } = useI18n();

  const erp: any = user?.erpDetails || {};
  const schoolName = erp.schoolName || user.schoolName || '';
  const city = erp.address?.city || user.city || '';

  return (
    <section className="min-h-screen bg-gray-950 text-gray-100 px-4 py-6 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="mb-6">
          <h1 className="text-lg font-black text-white flex items-center gap-2">
            <span className="w-5 h-5 text-indigo-400 rounded bg-indigo-900 flex items-center justify-center text-[10px] font-bold">
              S
            </span>
            {t('student.branding.title')}
          </h1>
          <p className="text-[11px] text-gray-500 mt-0.5">{t('student.branding.subtitle')}</p>
        </div>
        <SchoolBranding
          schoolName={schoolName || undefined}
          city={city || undefined}
        />
      </div>
    </section>
  );
};

export default SchoolBrandingPage;
