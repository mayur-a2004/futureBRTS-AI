// ── School Branding Showcase ───────────────────────────────────────────
// The school of the signed-in student: identity, address, contact and the
// real branding assets (logo, principal's signature, school stamp). Every
// value comes from the ERP; an unset asset is simply not shown — nothing
// is invented and no placeholder data is drawn.

import React, { useCallback, useEffect, useState } from 'react';
import {
  Building, MapPin, Phone, Mail, Globe, Image, FileText, ShieldCheck, Link as LinkIcon, Loader2, Printer, RefreshCw
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { studentPortalApi, PortalBranding } from '@/api/studentPortal.api';
import { fileSrc } from '@/utils/fileUrl';
import { useI18n } from '@/i18n';

type Asset = {
  /** Label shown under the asset. */
  label: string;
  /** Full link or Cloudinary URL of the asset. */
  src: string;
  /** Signatures/stamps are knocked out on print, so blend them softly. */
  blend?: boolean;
};

const AssetFigure: React.FC<Asset> = ({ src, label, blend = false }) => (
  <figure className="rounded-xl border border-white/5 bg-white/[0.02] overflow-hidden flex flex-col">
    <div className="h-48 sm:h-56 bg-white/[0.03] flex items-center justify-center">
      <img
        src={fileSrc(src)}
        alt={label}
        className="max-h-full max-w-full object-contain p-3"
        style={{ mixBlendMode: blend ? 'screen' : 'normal' }}
      />
    </div>
    <figcaption className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-gray-400 bg-white/[0.02] border-t border-white/5">
      {label}
    </figcaption>
  </figure>
);

export const SchoolBrandingPage: React.FC = () => {
  const { user } = useAuth() as any;
  const { t } = useI18n();
  const [branding, setBranding] = useState<PortalBranding | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await studentPortalApi.schoolBranding();
      if (r.success) setBranding(r.data || null);
      else setError(r.message || t('student.branding.error'));
    } catch (err: any) {
      setError(err.message || 'Connection error');
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  const hasAsset = Boolean(branding?.logoUrl || branding?.principalSignatureUrl || branding?.schoolStampUrl);

  const meta = [
    { icon: MapPin, label: 'Address', value: branding?.address || '—' },
    { icon: Phone, label: 'Phone', value: branding?.phone || '—' },
    { icon: Mail, label: 'Email', value: branding?.email || '—' },
    { icon: Globe, label: 'Website', value: branding?.website || '—' },
  ];

  const signatures: Asset[] = [
    {
      label: branding?.principalName ? `${branding.principalName} — Principal` : t('student.branding.signature'),
      src: branding?.principalSignatureUrl || '',
      blend: true,
    },
  ].filter((s) => Boolean(s.src));

  return (
    <section className="min-h-screen bg-[#05030a] text-white p-4 sm:p-8 font-inter relative overflow-x-hidden">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-6">
          <div>
            <h1 className="text-2xl font-black italic uppercase tracking-tight text-white flex items-center gap-3">
              <span className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                <Building size={24} />
              </span>
              {t('student.branding.title')}
            </h1>
            <p className="text-xs font-medium text-gray-500 mt-2 uppercase tracking-[0.2em]">{t('student.branding.subtitle')}</p>
          </div>
          <button
            onClick={() => void load()}
            disabled={loading}
            className="no-print flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-gray-300 font-bold text-xs uppercase tracking-widest transition-all disabled:opacity-50"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
            {t('common.print')}
          </button>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <Loader2 className="w-10 h-10 text-indigo-500 animate-spin" />
            <p className="text-xs font-black uppercase tracking-[0.3em] text-indigo-500/50">Loading school profile…</p>
          </div>
        ) : null}

        {error && !loading && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-6 text-center">
            <p className="text-sm font-bold text-rose-400 mb-2">{error}</p>
            <button onClick={() => void load()} className="text-[10px] font-black uppercase tracking-widest text-white/40 hover:text-white transition-colors">
              Try reconnecting
            </button>
          </div>
        )}

        {!loading && !error && (
          <>
            {/* School identity */}
            <div className="rounded-[2rem] bg-white/[0.02] border border-white/5 p-6 sm:p-8 shadow-2xl no-print">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center shrink-0">
                    {branding?.logoUrl ? (
                      <img src={fileSrc(branding.logoUrl)} alt="School logo" className="w-full h-full object-contain p-1" />
                    ) : (
                      <Building className="text-indigo-400 w-9 h-9" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xl font-black text-white uppercase tracking-tight">
                      {branding?.name || user?.schoolName || '—'}
                    </h2>
                    <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                      ERP-verified school record of your login
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider">
                  <ShieldCheck className="w-3 h-3 fill-current mr-1" /> ERP-verified
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {meta.map((m) => (
                  <div key={m.label} className="p-4 rounded-xl bg-white/[0.03] border border-white/5">
                    <div className="flex items-center gap-2 mb-1.5">
                      <m.icon className="w-4 h-4 text-indigo-400" />
                      <p className="text-[10px] font-black uppercase tracking-widest text-gray-500">{m.label}</p>
                    </div>
                    <p className="text-sm font-bold text-white truncate">{m.value}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Branding assets on file */}
            <div className="space-y-4">
              <h3 className="text-sm font-black uppercase tracking-widest text-gray-400">Branding on file</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {branding?.logoUrl ? (
                  <AssetFigure src={branding.logoUrl} label={t('student.branding.logo')} />
                ) : null}
                {signatures.length > 0 ? (
                  signatures.map((s, i) => (
                    <AssetFigure key={i} src={s.src} label={s.label} blend />
                  ))
                ) : null}
                {branding?.schoolStampUrl ? (
                  <AssetFigure src={branding.schoolStampUrl} label={t('student.branding.stamp')} blend />
                ) : null}
                {!hasAsset && (
                  <div className="col-span-3 rounded-xl border-2 border-dashed border-white/5 bg-white/[0.02] p-12 text-center">
                    <Image className="w-10 h-10 mx-auto text-gray-600 mb-3" />
                    <p className="text-sm font-black text-white">{t('student.branding.noData')}</p>
                    <p className="text-xs text-gray-500 mt-2">
                      The school has not added its logo, principal's signature or school stamp yet.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-col sm:flex-row gap-3 no-print">
              <button
                onClick={() => window.print()}
                className="flex-1 sm:flex-auto flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs uppercase tracking-widest shadow-lg shadow-indigo-500/20 transition-all"
              >
                <Printer size={16} /> Print school profile
              </button>
            </div>
          </>
        )}
      </div>
      <style>{`
        @media print {
          .no-print { display: none !important; }
          section, body { background: #ffffff !important; color: #000000 !important; }
          [class*="bg-white/"] { background: #ffffff !important; }
          [class*="border-white/"] { border-color: #666666 !important; }
          .text-white, .text-indigo-400, .text-indigo-500, .text-gray-400, .text-gray-500 { color: #000000 !important; }
          img { max-width: 100% !important; }
        }
      `}</style>
    </section>
  );
};

export default SchoolBrandingPage;
