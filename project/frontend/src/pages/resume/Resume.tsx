import { useEffect, useState } from "react"
import { FileText, Download, Share2, Mail, Phone, MapPin } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { useI18n } from '@/i18n';
import { useAuth } from '../../context/AuthContext';
import { minervaApi } from '../../api/minerva.api';

interface ResumeProfile {
    name?: string;
    email?: string;
    mobile_number?: string;
    school_name?: string;
    state?: string;
    board?: string;
    grade_level?: string;
    medium?: string;
    learning_style?: string;
    daily_time_minutes?: number;
}

export default function Resume() {
    const { t } = useI18n();
    const { user, token } = useAuth();
    const [profile, setProfile] = useState<ResumeProfile | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            if (!token) {
                setLoading(false);
                return;
            }
            setLoading(true);
            setLoadError('');
            try {
                const res = await minervaApi.getProfile(token);
                if (cancelled) return;
                if (res?.success && res.profile) {
                    setProfile(res.profile);
                } else {
                    setLoadError(res?.message || 'The profile could not be loaded.');
                }
            } catch (e: any) {
                if (!cancelled) setLoadError(e?.message || 'The profile could not be loaded.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        return () => { cancelled = true; };
    }, [token]);

    const fullName = (profile?.name || `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.name || '').trim();
    const email = profile?.email || user?.email || '';
    const phone = profile?.mobile_number || user?.mobile_number || '';
    const location = profile?.state || user?.city || '';

    const facts: Array<{ label: string; value: string }> = [
        { label: 'School', value: profile?.school_name || user?.schoolName || '' },
        { label: 'Board', value: profile?.board || '' },
        { label: 'Standard', value: profile?.grade_level || '' },
        { label: 'Medium', value: profile?.medium || '' },
        { label: 'Learning style', value: profile?.learning_style || '' },
        { label: 'Study time a day', value: profile?.daily_time_minutes ? `${profile.daily_time_minutes} min` : '' },
    ];
    const knownFacts = facts.filter(f => f.value);

    return (
        <div className="text-white space-y-6 animate-in fade-in duration-500">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-purple-400">Smart Resume</h1>
                    <p className="text-gray-400">AI-optimized for Applicant Tracking Systems (ATS).</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" className="border-gray-700 bg-black hover:bg-gray-900"><Share2 className="mr-2 w-4 h-4" /> Share</Button>
                    <Button className="bg-white text-black hover:bg-gray-200"><Download className="mr-2 w-4 h-4" /> PDF</Button>
                </div>
            </div>

            <div className="grid lg:grid-cols-3 gap-8">
                {/* Resume Preview */}
                <div className="lg:col-span-2 bg-white text-black p-12 rounded shadow-2xl min-h-[800px] relative overflow-hidden">
                    {/* Header */}
                    <div className="border-b-2 border-gray-800 pb-6 mb-8">
                        <h1 className="text-4xl font-bold uppercase tracking-wide text-gray-900">{fullName}</h1>
                        <div className="flex gap-4 mt-4 text-sm text-gray-600">
                            {email ? <span className="flex items-center gap-1"><Mail size={14} /> {email}</span> : null}
                            {phone ? <span className="flex items-center gap-1"><Phone size={14} /> {phone}</span> : null}
                            {location ? <span className="flex items-center gap-1"><MapPin size={14} /> {location}</span> : null}
                        </div>
                    </div>

                    {/* Content */}
                    <div className="space-y-6">
                        <section>
                            <h3 className="font-bold text-gray-900 uppercase tracking-wider border-b border-gray-300 pb-1 mb-3">Learning Profile</h3>
                            {loading ? (
                                <p className="text-sm text-gray-500">Loading your profile…</p>
                            ) : loadError ? (
                                <p className="text-sm text-red-700">{loadError}</p>
                            ) : knownFacts.length > 0 ? (
                                <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm text-gray-700">
                                    {knownFacts.map(f => (
                                        <div key={f.label} className="flex gap-2">
                                            <dt className="font-semibold text-gray-900">{f.label}:</dt>
                                            <dd>{f.value}</dd>
                                        </div>
                                    ))}
                                </dl>
                            ) : (
                                <p className="text-sm text-gray-500">No profile details yet. Complete your profile to see them here.</p>
                            )}
                        </section>

                        <section>
                            <h3 className="font-bold text-gray-900 uppercase tracking-wider border-b border-gray-300 pb-1 mb-3">Skills</h3>
                            <p className="text-sm text-gray-500">Your skills are not recorded yet. Add them to your profile to see them here.</p>
                        </section>

                        <section>
                            <h3 className="font-bold text-gray-900 uppercase tracking-wider border-b border-gray-300 pb-1 mb-3">Experience</h3>
                            <p className="text-sm text-gray-500">No work experience has been recorded for this account.</p>
                        </section>
                    </div>
                </div>

                {/* Editor / Sidebar */}
                <div className="space-y-6">
                    <div className="bg-gray-900/50 border border-gray-800 p-6 rounded-2xl">
                        <h3 className="font-bold mb-4">AI Suggestions</h3>
                        <div className="flex items-start gap-3 p-3 bg-indigo-900/20 border border-indigo-500/30 rounded-lg">
                            <FileText className="text-indigo-400 mt-1 shrink-0" size={16} />
                            <div>
                                <div className="text-sm font-bold text-indigo-200">Not connected</div>
                                <p className="text-xs text-indigo-300/80 mt-1">The resume assistant is not connected to the platform yet, so it cannot suggest anything.</p>
                            </div>
                        </div>
                    </div>

                    <div className="bg-gray-900/50 border border-gray-800 p-6 rounded-2xl">
                        <h3 className="font-bold mb-4">Templates</h3>
                        <div className="grid grid-cols-2 gap-2">
                            {[1, 2, 3, 4].map(i => (
                                <div key={i} className="aspect-[3/4] bg-gray-800 rounded-lg cursor-pointer hover:ring-2 ring-indigo-500 transition-all opacity-70 hover:opacity-100" />
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
