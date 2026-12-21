// ── School branding of the student's school ─────────────────────────────────
// The logo, the principal's signature and the school stamp of the school the
// student is linked to. Everything comes from the ERP (/school/branding, read
// through the BRTS gateway). Nothing is drawn when the school has not set it.

import React, { useCallback, useEffect, useState } from 'react';
import { Image, Loader2, School } from 'lucide-react';
import { studentPortalApi, PortalBranding } from '@/api/studentPortal.api';
import { fileSrc } from '@/utils/fileUrl';
import { useI18n } from '@/i18n';

type SchoolBrandingProps = {
  /** School name shown when branding is not set (from the login). */
  schoolName?: string | null;
  /** City of the school shown when branding is not set (from the login). */
  city?: string | null;
};

export const SchoolBranding: React.FC<SchoolBrandingProps> = ({ schoolName, city }) => {
  const { t } = useI18n();
  const [branding, setBranding] = useState<PortalBranding | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const r = await studentPortalApi.schoolBranding();
    if (!r.success) {
      setError(r.message || t('student.branding.error'));
    } else {
      setBranding(r.data || null);
    }
    setLoading(false);
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  const hasPicture = Boolean(branding?.logoUrl || branding?.principalSignatureUrl || branding?.schoolStampUrl);
  const empty = !hasPicture && !branding?.name;

  return (
    <section className="bg-gray-900/50 border border-gray-800 rounded-2xl shadow-xl overflow-hidden">
      <header className="flex items-center justify-between gap-3 px-5 py-3 border-b border-gray-800">
        <h2 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-gray-200">
          <School className="text-indigo-400 w-4 h-4" /> {t('student.branding.title')}
        </h2>
      </header>
      <div className="p-5">
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <Loader2 className="w-3 h-3 animate-spin" /> {t('common.loading')}
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-300">{error}</div>
        ) : empty ? (
          <div className="rounded-xl border border-dashed border-gray-700 bg-gray-950/50 p-8 text-center">
            <Image className="w-8 h-8 mx-auto text-gray-700 mb-2" />
            <p className="text-xs font-black text-gray-400">{t('student.branding.noData')}</p>
            <p className="text-[10px] text-gray-600 mt-1">
              {branding?.name || schoolName || '—'}{branding?.name || schoolName ? ` · ${city || '—'}` : ''}
            </p>
          </div>
        ) : (
          <>
            <div className="mb-4">
              <p className="text-[10px] font-black uppercase text-gray-500">{t('student.branding.schoolName') ?? 'School'}</p>
              <h3 className="text-lg font-black text-white">{branding?.name || schoolName || '—'}</h3>
              {city ? (
                <p className="text-xs text-gray-400 mt-0.5">
                  <span className="font-black uppercase text-[10px] text-gray-500 mr-1">{t('student.branding.city')}</span>
                  {city}
                </p>
              ) : null}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {branding?.logoUrl ? (
                <figure className="rounded-xl border border-gray-700 bg-gray-950 overflow-hidden flex flex-col">
                  <img
                    src={fileSrc(branding.logoUrl)}
                    alt="School logo"
                    className="flex-1 w-full object-contain bg-white/5"
                    loading="lazy"
                  />
                  <figcaption className="px-3 py-1.5 text-[10px] font-black text-gray-400 bg-gray-900/80">
                    {t('student.branding.logo')}
                  </figcaption>
                </figure>
              ) : null}
              {branding?.principalSignatureUrl ? (
                <figure className="rounded-xl border border-gray-700 bg-gray-950 overflow-hidden flex flex-col">
                  <img
                    src={fileSrc(branding.principalSignatureUrl)}
                    alt="Principal's signature"
                    className="flex-1 w-full object-contain bg-white/5"
                    loading="lazy"
                  />
                  <figcaption className="px-3 py-1.5 text-[10px] font-black text-gray-400 bg-gray-900/80">
                    {t('student.branding.signature')}
                  </figcaption>
                </figure>
              ) : null}
              {branding?.schoolStampUrl ? (
                <figure className="rounded-xl border border-gray-700 bg-gray-950 overflow-hidden flex flex-col">
                  <img
                    src={fileSrc(branding.schoolStampUrl)}
                    alt="School stamp"
                    className="flex-1 w-full object-contain bg-white/5"
                    loading="lazy"
                  />
                  <figcaption className="px-3 py-1.5 text-[10px] font-black text-gray-400 bg-gray-900/80">
                    {t('student.branding.stamp')}
                  </figcaption>
                </figure>
              ) : null}
              {!branding?.logoUrl && !branding?.principalSignatureUrl && !branding?.schoolStampUrl && branding?.name ? (
                <div className="col-span-3 rounded-xl border border-dashed border-gray-700 bg-gray-950 p-8 text-center">
                  <Image className="w-8 h-8 mx-auto text-gray-700 mb-2" />
                  <p className="text-xs font-black text-gray-400">{t('student.branding.noData')}</p>
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>
    </section>
  );
};

export default SchoolBranding;
