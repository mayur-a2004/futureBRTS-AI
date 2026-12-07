import React from 'react';
import { useSearchParams } from 'react-router-dom';
import GuestChat from '../public/GuestChat';
import { useI18n } from '@/i18n';

// The AI assistant a school ERP opens in a frame. A sign-in from the ERP needs the school's secret
// key, which never goes to a browser, so it cannot be checked here: the frame is the public guest
// chat and says so. No student name, class or school is shown that the server did not confirm.
export const EmbedOSPage: React.FC = () => {
  const { t } = useI18n();
  const [searchParams] = useSearchParams();
  const fromErp = !!searchParams.get('token');

  return (
    <div style={{ width: '100vw', height: '100vh', margin: 0, padding: 0, overflow: 'hidden', background: '#090d16', display: 'flex', flexDirection: 'column' }}>
      <div data-testid="embed-session" style={{
        minHeight: '36px', background: 'linear-gradient(90deg, #1e1b4b 0%, #0f172a 100%)', borderBottom: '1px solid rgba(255,255,255,0.08)',
        display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 16px', color: '#cbd5e1', fontSize: '12px', fontFamily: 'Inter, sans-serif',
      }}>
        <strong style={{ color: '#f8fafc' }}>{t('bt.future.education.os')} AI</strong>
        <span style={{ color: '#64748b' }}>|</span>
        <span style={{ color: '#fbbf24' }}>
          {fromErp
            ? 'Guest session: sign-in from the school ERP is not connected yet, so nothing is saved to your account.'
            : 'Guest session: nothing is saved to an account.'}
        </span>
      </div>
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <GuestChat />
      </div>
    </div>
  );
};

export default EmbedOSPage;
