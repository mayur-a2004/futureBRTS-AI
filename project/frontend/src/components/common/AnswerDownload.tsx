// Download one stored chat answer as PDF / Word / Excel. The server builds the file from the answer
// saved in the person's own chat; a failure shows the server's own message.
import { useState } from 'react';
import { FileDown } from 'lucide-react';

type Format = 'pdf' | 'docx' | 'xlsx';
const LABEL: Record<Format, string> = { pdf: 'PDF', docx: 'Word', xlsx: 'Excel' };

export const downloadAnswer = async (url: string) => {
    const token = localStorage.getItem('fbrts_token') || '';
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.message || `The server answered ${res.status}.`);
    }
    const blob = await res.blob();
    const cd = res.headers.get('content-disposition') || '';
    const star = cd.match(/filename\*=UTF-8''([^;]+)/i);
    const plain = cd.match(/filename="([^"]+)"/i);
    const name = star ? decodeURIComponent(star[1]) : plain ? plain[1] : 'answer';
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 5000);
};

interface Props {
    /** export URL without the format, e.g. /api/builder/message/ID/export?sessionId=S */
    baseUrl: string;
    onError: (message: string) => void;
    className?: string;
}

export default function AnswerDownload({ baseUrl, onError, className = '' }: Props) {
    const [busy, setBusy] = useState<Format | null>(null);
    const go = async (f: Format) => {
        setBusy(f);
        try { await downloadAnswer(`${baseUrl}${baseUrl.includes('?') ? '&' : '?'}format=${f}`); }
        catch (e: any) { onError(e?.message || 'Download failed.'); }
        finally { setBusy(null); }
    };
    return (
        <div className={`flex items-center gap-1 text-[10px] text-gray-400 ${className}`}>
            <FileDown size={11} />
            {(Object.keys(LABEL) as Format[]).map(f => (
                <button
                    key={f}
                    type="button"
                    disabled={busy !== null}
                    onClick={() => go(f)}
                    className="px-1.5 py-0.5 rounded-md bg-white/5 border border-white/5 hover:text-white disabled:opacity-50 cursor-pointer"
                    title={`Download this answer as ${LABEL[f]}`}
                >
                    {busy === f ? '…' : LABEL[f]}
                </button>
            ))}
        </div>
    );
}
