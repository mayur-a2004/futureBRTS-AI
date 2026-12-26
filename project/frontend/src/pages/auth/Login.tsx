import { Button } from "@/components/ui/Button"
import { Link, useNavigate } from "react-router-dom"
import { Github, ArrowRight, School, Eye, EyeOff } from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import { useState, useEffect } from "react"
import { authApi } from "../../api/auth.api"
import { minervaApi } from "../../api/minerva.api"
import { toast } from "react-toastify";


// Prevent React StrictMode double-effect from consuming a one-time SSO code twice.
const exchangedSsoCodes = new Set<string>();

const DEFAULT_UI = {
    heading: "Welcome Back",
    subtext: "Resume your journey to the future.",
    labels: { email: "Email Address", password: "Password" },
    placeholders: { email: "you@example.com", password: "••••••••" },
    ctaText: "Sign In",
    socialText: { github: "GitHub", google: "Google" },
    footerActionText: "Don't have an account?",
    footerLinkText: "Create Account",
    footerLinkPath: "/auth/register"
};

// The reason the school login came back without a login (the error codes of the SSO callback).
const SCHOOL_LOGIN_ERRORS: Record<string, string> = {
    erp_not_configured: "Login with your school is not connected yet.",
    erp_sso_state: "The school login took too long or was opened twice. Please try again.",
    erp_access_denied: "The school did not allow this login.",
    erp_consent_required: "A parent has to give consent in the school app before this login can be used.",
    erp_school_suspended: "Your school's account is paused. Please contact the school.",
    erp_already_linked: "This school account is already connected to another BRTS account.",
    erp_sso_account_missing: "The BRTS account to connect was not found. Please log in again.",
    erp_sso_no_identity: "The school did not send who you are. Please contact the school.",
};
const schoolLoginError = (code: string) =>
    SCHOOL_LOGIN_ERRORS[code] || (code.startsWith("erp_") ? "The school login did not work. Please try again." : "Login did not work. Please try again.");

const isErpSchoolLinkedWithAssignment = (u: any): boolean => {
    if (!u) return false;
    const isLinked = Boolean(u.permanentBrtsId || u.erpDetails?.schoolId || u.authProvider === 'erp_sso');
    const hasAssignment = Boolean(
        u.schoolId ||
        u.schoolName ||
        u.erpDetails?.schoolId ||
        u.erpDetails?.schoolName ||
        u.classId ||
        u.className ||
        u.grade ||
        u.erpDetails?.classId ||
        u.erpDetails?.className ||
        u.erpDetails?.grade
    );
    return isLinked && hasAssignment;
};

export default function Login() {
    const navigate = useNavigate();
    const { login } = useAuth();
    const [ui, setUi] = useState<any>(null);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("")
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [schoolSso, setSchoolSso] = useState<boolean | null>(null);

    // 👉 Backend se UI content fetch karne ke liye useEffect aur social redirection handling
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const tokenVal = params.get("token");
        const userJson = params.get("user");
        const ssoError = params.get("error");
        const ssoReason = params.get("reason");
        if (ssoError) setError(ssoReason ? `${schoolLoginError(ssoError)} ${ssoReason}` : schoolLoginError(ssoError));
        authApi.schoolSsoStatus().then(setSchoolSso);

        if (tokenVal && userJson) {
            try {
                const userData = JSON.parse(decodeURIComponent(userJson));
                login(userData, tokenVal);
                if (isErpSchoolLinkedWithAssignment(userData)) {
                    navigate("/future-education/dashboard");
                } else if (userData.onboardingCompleted) {
                    const checkRedirect = async () => {
                        try {
                            const profileRes = await minervaApi.getProfile(tokenVal);
                            if (profileRes.success && profileRes.profile && profileRes.profile.education_type === 'school') {
                                navigate("/future-education");
                            } else {
                                navigate("/builder");
                            }
                        } catch (err) {
                            navigate("/builder");
                        }
                    };
                    checkRedirect();
                } else {
                    navigate("/onboarding");
                }
                return;
            } catch (err) {
                console.error("Failed to parse user data from social login redirect", err);
            }
        }

        const codeVal = params.get("code");
        if (codeVal && !tokenVal) {
            if (exchangedSsoCodes.has(codeVal)) return;
            exchangedSsoCodes.add(codeVal);
            // Remove the one-time code from the address bar immediately.
            try {
                window.history.replaceState({}, document.title, window.location.pathname);
            } catch {}
            const runExchange = async () => {
                try {
                    const res = await authApi.ssoExchange(codeVal);
                    if (res.success && res.token) {
                        // login() clears any stale localStorage/axios auth headers before storing new session
                        login(res.user, res.token);
                        if (isErpSchoolLinkedWithAssignment(res.user)) {
                            navigate("/future-education/dashboard");
                        } else if (res.user?.onboardingCompleted) {
                            try {
                                const profileRes = await minervaApi.getProfile(res.token);
                                if (profileRes.success && profileRes.profile && profileRes.profile.education_type === 'school') {
                                    navigate("/future-education");
                                } else {
                                    navigate("/builder");
                                }
                            } catch (err) {
                                navigate("/builder");
                            }
                        } else {
                            navigate("/onboarding");
                        }
                        return;
                    } else {
                        setError(res.error || 'School login code exchange failed.');
                    }
                } catch (err) {
                    console.error("Failed to exchange school login code", err);
                    setError('School login code exchange failed.');
                }
            };
            runExchange();
            return;
        }

        const loadUI = async () => {
            try {
                // 👉 Path: GET /api/auth/ui-content
                const res = await authApi.getUIContent();
                if (res.success) {
                    setUi(res.data.login);
                } else {
                    setUi(DEFAULT_UI);
                }
            } catch (err) {
                console.error("Failed to load login UI content, using default");
                setUi(DEFAULT_UI);
            }
        };
        loadUI();
    }, [navigate, login]);


    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        const res = await authApi.login({ email, password });

        if (res.success) {
            login(res.user, res.token);

            if (isErpSchoolLinkedWithAssignment(res.user)) {
                navigate("/future-education/dashboard");
            } else if (res.user.onboardingCompleted) {
                try {
                    const profileRes = await minervaApi.getProfile(res.token);
                    if (profileRes.success && profileRes.profile && profileRes.profile.education_type === 'school') {
                        navigate("/future-education");
                    } else {
                        navigate("/builder");
                    }
                } catch (err) {
                    navigate("/builder");
                }
            } else {
                navigate("/onboarding");
            }
        } else {
            // the server's own reason (wrong password, account locked, server error…), not one fixed text
            toast.dismiss(); // 👈 avoid stacking
            toast.error(res.message || res.error || "Login failed. Please try again.");
        }

        setLoading(false);
    };



    // 👉 Social Authentication Handlers
    const handleGoogleLogin = () => authApi.googleLogin();
    const handleGithubLogin = () => authApi.githubLogin();
    const handleSchoolLogin = () => authApi.schoolLogin();

    const content = ui || DEFAULT_UI;

    return (
        <div className="w-full animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="flex items-center gap-3 mb-4 justify-center md:justify-start">
                <div className="w-10 h-10 rounded-xl overflow-hidden flex items-center justify-center shrink-0 border border-white/10 shadow-lg shadow-indigo-500/10">
                    <img src="/logo.png" alt="Future BRTS Logo" className="w-full h-full object-cover" />
                </div>
                <span className="font-black text-sm tracking-[0.2em] uppercase text-white">
                    Future<span className="text-indigo-400">BRTS</span>
                </span>
            </div>
            <div className="space-y-2 mb-6 text-center md:text-left">
                <h2 className="text-2xl md:text-3xl font-black text-white tracking-tighter leading-tight">{content.heading}</h2>
                <p className="text-gray-500 font-medium text-xs md:text-sm">{content.subtext}</p>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase tracking-[0.25em] text-gray-400 ml-1">{content.labels.email}</label>
                    <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={content.placeholders.email}
                        className="w-full px-4 py-3 md:px-5 md:py-3.5 bg-white/[0.02] border border-white/10 rounded-xl text-white focus:outline-none focus:border-indigo-500/50 transition-all placeholder:text-gray-800 font-medium text-xs md:text-sm"
                    />
                </div>

                <div className="space-y-1.5">
                    <div className="flex justify-between items-center ml-1">
                        <label className="text-[9px] font-black uppercase tracking-[0.25em] text-gray-400">{content.labels.password}</label>
                        <Link to="/auth/forgot-password" className="text-[9px] font-black text-indigo-400 hover:text-indigo-300 transition-colors uppercase tracking-widest">Forgot?</Link>
                    </div>
                    <div className="relative">
                        <input
                            type={showPassword ? "text" : "password"}
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder={content.placeholders.password}
                            className="w-full px-4 py-3 pr-12 md:px-5 md:py-3.5 md:pr-12 bg-white/[0.02] border border-white/10 rounded-xl text-white focus:outline-none focus:border-indigo-500/50 transition-all placeholder:text-gray-800 font-medium text-xs md:text-sm"
                        />
                        <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? "Hide password" : "Show password"}
                            title={showPassword ? "Hide password" : "Show password"}
                            className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
                        >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                    </div>
                </div>

                {error && <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-500 text-[10px] font-bold text-center animate-pulse">{error}</div>}

                <div className="pt-2">
                    <Button
                        type="submit"
                        disabled={loading}
                        className="w-full py-4.5 md:py-5 text-sm md:text-base bg-white text-black hover:bg-indigo-50 rounded-xl font-black transition-all shadow-xl active:scale-[0.99] group disabled:opacity-50 flex items-center justify-center"
                    >
                        {loading ? "Verifying..." : content.ctaText} <ArrowRight className="ml-2 w-4 h-4 md:w-5 md:h-5 group-hover:translate-x-1 transition-transform" />
                    </Button>
                </div>
            </form>

            <div className="relative my-6 flex items-center gap-3">
                <div className="h-px bg-white/[0.05] flex-1"></div>
                <span className="text-[8px] uppercase tracking-[0.25em] font-black text-gray-700">Encrypted Transition</span>
                <div className="h-px bg-white/[0.05] flex-1"></div>
            </div>

            <div className="grid grid-cols-2 gap-3">
                <Button variant="outline" onClick={handleGithubLogin} className="w-full py-3.5 md:py-4.5 rounded-xl border-white/10 bg-white/[0.01] hover:bg-white/[0.05] transition-all text-[8px] md:text-[9px] font-black uppercase tracking-[0.15em] flex items-center justify-center"><Github className="mr-2 h-3.5 w-3.5" /> {content.socialText.github}</Button>
                <Button variant="outline" onClick={handleGoogleLogin} className="w-full py-3.5 md:py-4.5 rounded-xl border-white/10 bg-white/[0.01] hover:bg-white/[0.05] transition-all text-[8px] md:text-[9px] font-black uppercase tracking-[0.15em] flex items-center justify-center"><div className="mr-2 h-3 w-3 rounded-full bg-white flex items-center justify-center text-black font-black text-[7px]">G</div> {content.socialText.google}</Button>
            </div>

            <Button
                variant="outline"
                onClick={handleSchoolLogin}
                disabled={!schoolSso}
                title={schoolSso === false ? "Login with your school is not connected yet." : undefined}
                className="w-full mt-3 py-3.5 rounded-xl border-indigo-500/30 bg-indigo-500/[0.05] hover:bg-indigo-500/[0.1] transition-all text-[9px] font-black uppercase tracking-[0.15em] flex items-center justify-center disabled:opacity-40"
            >
                <School className="mr-2 h-3.5 w-3.5" /> Login with your school (FutureBuilder)
            </Button>
            {schoolSso === false && (
                <p className="mt-1.5 text-center text-[9px] text-gray-600 font-bold uppercase tracking-widest">School login: not connected</p>
            )}

            <div className="mt-6 text-center text-xs text-gray-500 font-medium">
                {content.footerActionText} <Link to={content.footerLinkPath} className="text-indigo-400 hover:text-indigo-300 font-bold transition-colors">{content.footerLinkText}</Link>
            </div>
        </div>
    );
}
