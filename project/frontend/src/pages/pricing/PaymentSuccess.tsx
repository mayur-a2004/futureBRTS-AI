import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';

// Stripe sends the payer back here. The plan is given only after the server has asked Stripe
// itself that this checkout session is paid (the browser's word is not enough).
const PaymentSuccess = () => {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const { setTokenBalance } = useAuth();
    const [state, setState] = useState<'checking' | 'done' | 'failed'>('checking');
    const [message, setMessage] = useState('');

    useEffect(() => {
        const sessionId = params.get('session_id') || '';
        if (!sessionId) { setState('failed'); setMessage('No payment to check.'); return; }
        (async () => {
            try {
                const token = localStorage.getItem('fbrts_token');
                const res = await fetch('/api/economy/verify', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                    body: JSON.stringify({ provider: 'stripe', sessionId })
                });
                const data = await res.json().catch(() => ({}));
                if (res.ok && data.success) {
                    setTokenBalance(data.newBalance);
                    setState('done');
                    setMessage(data.message || '');
                } else {
                    setState('failed');
                    setMessage(data.message || data.error || 'The payment could not be confirmed.');
                }
            } catch {
                setState('failed');
                setMessage('Could not reach the server.');
            }
        })();
    }, [params, setTokenBalance]);

    return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center gap-6 p-8 text-center text-white">
            {state === 'checking' && <p className="text-gray-400">Checking your payment with Stripe…</p>}
            {state === 'done' && <p className="text-emerald-400 font-bold" data-testid="payment-confirmed">Payment confirmed. {message}</p>}
            {state === 'failed' && <p className="text-red-400 font-bold" data-testid="payment-not-confirmed">{message}</p>}
            {state !== 'checking' && (
                <button onClick={() => navigate(state === 'done' ? '/builder' : '/pricing')} className="px-6 py-3 rounded-xl bg-white text-black font-bold">
                    {state === 'done' ? 'Continue' : 'Back to plans'}
                </button>
            )}
        </div>
    );
};

export default PaymentSuccess;
