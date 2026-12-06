import React from 'react';
import { Languages } from 'lucide-react';
import { useI18n } from '@/i18n';

// The person picks the language of the interface. The choice stays on this device.
export const LanguageSwitcher: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { lang, setLang, t, langs } = useI18n();
  return (
    <label className={`flex items-center gap-1.5 text-xs ${className}`}>
      <Languages className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span className="sr-only">{t('lang.label')}</span>
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value as any)}
        aria-label={t('lang.label')}
        className="bg-transparent text-current border border-current/20 rounded-lg px-2 py-1 text-xs outline-none focus:border-current/50"
      >
        {langs.map((l) => (
          <option key={l.code} value={l.code} className="text-slate-900">{l.label}</option>
        ))}
      </select>
    </label>
  );
};

export default LanguageSwitcher;
