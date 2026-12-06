import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { minervaApi } from '../../api/minerva.api';
import { ChevronLeft, BookOpen, Sparkles, Youtube, Lightbulb, Play, Check, MessageSquare, Zap, Mic, Volume2, VolumeX, RefreshCw, PenTool, ExternalLink, Terminal, FlaskConical } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import MinervaWhiteboardCanvas from '../../components/chat/MinervaWhiteboardCanvas';
import MinervaTopicIndexer from '../../components/minerva/MinervaTopicIndexer';
import { parseMessageToSmartBoardSteps } from '../../utils/smartBoardUtils';
import { INDIAN_LANGUAGES } from './MinervaQuizBattlePage';
import { useI18n } from '@/i18n';

const cleanOptionText = (opt: string, letter: string): string => {
    if (!opt) return '';
    const trimmed = opt.trim();
    const regex = new RegExp(`^${letter}\\s*[.)\\-:]\\s*`, 'i');
    return trimmed.replace(regex, '').trim();
};

const MinervaLearnPage: React.FC = () => {
  const { t } = useI18n();
    const { id } = useParams<{ id: string }>();
    const { token, user } = useAuth() as any;
    const navigate = useNavigate();
    const [showSmartBoard, setShowSmartBoard] = useState(false);

    // Extract YouTube video ID from various URL formats
    const extractYouTubeId = (url: string): string | null => {
        if (!url) return null;
        const patterns = [
            /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([\w-]{11})/,
            /[?&]v=([\w-]{11})/
        ];
        for (const pattern of patterns) {
            const match = url.match(pattern);
            if (match) return match[1];
        }
        return null;
    };

    const showChemistryLab = () => {
        const titleMatch = (node?.title || '').toLowerCase();
        const subjectMatch = (node?.subject || '').toLowerCase();
        return titleMatch.includes('chemistry') || titleMatch.includes('chemical') || titleMatch.includes('h2o') || titleMatch.includes('water') || titleMatch.includes('reaction') || 
               subjectMatch.includes('chemistry') || (subjectMatch.includes('science') && !subjectMatch.includes('social'));
    };

    const showMathLab = () => {
        const titleMatch = (node?.title || '').toLowerCase();
        const subjectMatch = (node?.subject || '').toLowerCase();
        return titleMatch.includes('math') || titleMatch.includes('equation') || titleMatch.includes('graph') || titleMatch.includes('slope') || titleMatch.includes('geometry') ||
               subjectMatch.includes('math') || subjectMatch.includes('statistics') || subjectMatch.includes('algebra');
    };

    const getEducationalTopicVisuals = (n: any) => {
        if (!n) return { primaryUrl: 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=900&auto=format&fit=crop', aiPrompt: 'educational illustration', label: 'Official Textbook Visual' };
        const rawTitle = (n.title || '').toLowerCase();
        const rawTopic = (n.topic || n.subject || '').toLowerCase();

        // 1. Accounting / Commerce / Finance / Business
        if (rawTitle.includes('હિસાબી') || rawTitle.includes('account') || rawTopic.includes('account') || rawTopic.includes('commerce') || rawTopic.includes('stat') || rawTitle.includes('business') || rawTitle.includes('finance') || rawTitle.includes('વેપાર')) {
            return {
                primaryUrl: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=900&auto=format&fit=crop',
                aiPrompt: 'business accounting ledger, financial balance sheet, company accounts chart, vector infographic, clean educational diagram',
                label: 'Business Accounting & Financial Ledger Visual'
            };
        }

        // 2. Chemistry / Chemical Science
        if (rawTitle.includes('chem') || rawTopic.includes('chem') || rawTitle.includes('acid') || rawTitle.includes('element') || rawTitle.includes('reaction') || rawTitle.includes('atom') || rawTitle.includes('રસાયણ')) {
            return {
                primaryUrl: 'https://images.unsplash.com/photo-1532094349884-543bc11b234d?w=900&auto=format&fit=crop',
                aiPrompt: 'chemistry laboratory beaker experiment, molecular structure, scientific diagram',
                label: 'Chemistry Molecular Laboratory Visual'
            };
        }

        // 3. Physics / Natural Science
        if (rawTitle.includes('physic') || rawTopic.includes('physic') || rawTitle.includes('force') || rawTitle.includes('motion') || rawTitle.includes('light') || rawTitle.includes('electricity') || rawTitle.includes('magnet') || rawTitle.includes('ભૌતિક')) {
            return {
                primaryUrl: 'https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=900&auto=format&fit=crop',
                aiPrompt: 'physics optics experiment, magnetic field lines, vector physics schematic, dark background',
                label: 'Physics Optics & Mechanics Visual'
            };
        }

        // 4. Biology / Life Science / EVS
        if (rawTitle.includes('bio') || rawTopic.includes('bio') || rawTitle.includes('cell') || rawTitle.includes('plant') || rawTitle.includes('dna') || rawTitle.includes('evs') || rawTitle.includes('આસપાસ') || rawTitle.includes('જીવ')) {
            return {
                primaryUrl: 'https://images.unsplash.com/photo-1530026405186-ed1f139313f8?w=900&auto=format&fit=crop',
                aiPrompt: 'biology cell membrane structure, plant anatomy, microscope visual diagram',
                label: 'Biological Cell Structure & Plant Anatomy Visual'
            };
        }

        // 5. Mathematics / Geometry / Algebra
        if (rawTitle.includes('math') || rawTopic.includes('math') || rawTitle.includes('algebra') || rawTitle.includes('geometry') || rawTitle.includes('triangle') || rawTitle.includes('number') || rawTitle.includes('ગણિત')) {
            return {
                primaryUrl: 'https://images.unsplash.com/photo-1509228468518-180dd4864904?w=900&auto=format&fit=crop',
                aiPrompt: 'mathematics geometry grid, coordinate axes, calculus algebra equations chart',
                label: 'Mathematical Geometry & Coordinate Visual'
            };
        }

        // 6. Social Science / History / Geography
        if (rawTitle.includes('histor') || rawTitle.includes('geograph') || rawTopic.includes('social') || rawTitle.includes('સામાજિક') || rawTitle.includes('civic') || rawTitle.includes('polit') || rawTitle.includes('ઈતિહાસ')) {
            return {
                primaryUrl: 'https://images.unsplash.com/photo-1447069387593-a5de0862481e?w=900&auto=format&fit=crop',
                aiPrompt: 'historical world map, antique geographic globe, social science timeline diagram',
                label: 'Historical Geography & Topography Map Visual'
            };
        }

        // 7. Language / Literature (Gujarati, Hindi, English, Sanskrit, Marathi)
        if (rawTitle.includes('gujarati') || rawTitle.includes('hindi') || rawTitle.includes('english') || rawTitle.includes('sanskrit') || rawTopic.includes('literat') || rawTopic.includes('sahitya') || rawTitle.includes('ગુજરાતી')) {
            return {
                primaryUrl: 'https://images.unsplash.com/photo-1457369804613-52c61a468e7d?w=900&auto=format&fit=crop',
                aiPrompt: 'literature open classical book manuscript, library study desk, ink pen educational illustration',
                label: 'Classic Literature & Language Grammar Visual'
            };
        }

        // Default Educational Visual
        return {
            primaryUrl: 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=900&auto=format&fit=crop',
            aiPrompt: 'educational textbook study illustration, clean vector visual diagram',
            label: 'Official Textbook Chapter Concept Visual'
        };
    };

    const [node, setNode] = useState<any>(null);
    const [tasks, setTasks] = useState<any[]>([]);
    const [ytLinks, setYtLinks] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [answers, setAnswers] = useState<Record<string, string>>({});
    const [results, setResults] = useState<Record<string, any>>({});
    const [submitting, setSubmitting] = useState<string | null>(null);
    const [regenerating, setRegenerating] = useState(false);
    const [searchParams, setSearchParams] = useSearchParams();
    const view = (searchParams.get('tab') as 'simple' | 'detailed' | 'viva') || 'simple';
    const setView = (newView: 'simple' | 'detailed' | 'viva') => {
        setSearchParams(prev => {
            prev.set('tab', newView);
            return prev;
        });
    };
    const [memoryTrick, setMemoryTrick] = useState('');
    const [boardNote, setBoardNote] = useState('');

    // AI Text-Quoted Doubt Drawer States
    const [showDoubtDrawer, setShowDoubtDrawer] = useState(false);
    const [quotedTextSnippet, setQuotedTextSnippet] = useState('');
    const [studentDoubtQuery, setStudentDoubtQuery] = useState('');
    const [doubtAnswers, setDoubtAnswers] = useState<{ role: string; content: string }[]>([]);
    const [doubtLoading, setDoubtLoading] = useState(false);
    const [showEmbeddedPdf, setShowEmbeddedPdf] = useState(true);

    const handleAskDoubtOnConcept = (conceptText: string, conceptTitle?: string) => {
        const titleHeader = conceptTitle || (node?.title ? node.title : 'Current Concept');
        const snippet = `[Topic: ${titleHeader}]\n"${(conceptText || '').substring(0, 400).trim()}"`;
        setQuotedTextSnippet(snippet);
        setShowDoubtDrawer(true);
    };

    const handleSendDoubtQuery = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!studentDoubtQuery.trim()) return;

        const qText = studentDoubtQuery.trim();
        const userMsg = `${quotedTextSnippet}\n-----------------------------------\nStudent Question: ${qText}`;
        const newHistory = [...doubtAnswers, { role: 'user', content: qText }];
        setDoubtAnswers(newHistory);
        setStudentDoubtQuery('');
        setDoubtLoading(true);

        try {
            const board = (user as any)?.board || 'CBSE';
            const std = (user as any)?.standard || '10';
            const med = (user as any)?.medium || 'English';
            const prompt = `You are a friendly AI Tutor. Solve the student's doubt based on the exact quoted textbook snippet:\n\n${userMsg}\n\nStudent Board: ${board}, Class: ${std}, Medium: ${med}. Provide a step-by-step 100% accurate explanation without any OCR errors.`;

            const res = await minervaApi.sendChat(token, prompt, undefined, undefined, false, false);
            if (res.success && res.reply) {
                setDoubtAnswers([...newHistory, { role: 'assistant', content: res.reply }]);
                speakText(res.reply.substring(0, 250));
            } else {
                setDoubtAnswers([...newHistory, { role: 'assistant', content: 'Could not fetch doubt explanation. Please try again.' }]);
            }
        } catch (err) {
            setDoubtAnswers([...newHistory, { role: 'assistant', content: 'Network error connecting to AI Tutor.' }]);
        } finally {
            setDoubtLoading(false);
        }
    };
    
    // AI Oral Viva States
    const [vivaState, setVivaState] = useState<'idle' | 'listening' | 'feedback' | 'evaluating'>('idle');
    const [vivaQuestion, setVivaQuestion] = useState('Welcome to the AI Oral Viva Room! Let me test your concept: Please explain what this topic is about?');
    const [useTextMode, setUseTextMode] = useState(false);
    const [vivaAnswerText, setVivaAnswerText] = useState('');
    const [vivaFeedback, setVivaFeedback] = useState('');
    const [vivaScore, setVivaScore] = useState<number | null>(null);
    const [vivaFinished, setVivaFinished] = useState(false);
    const vivaRecognitionRef = React.useRef<any>(null);

    const startVivaListening = () => {
        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (!SpeechRecognition) {
            alert("Speech recognition is not supported in this browser.");
            return;
        }

        try {
            if (vivaRecognitionRef.current) {
                vivaRecognitionRef.current.stop();
            }

            const rec = new SpeechRecognition();
            rec.continuous = true;
            rec.interimResults = true;
            rec.lang = selectedLanguage === 'original' ? 'en-IN' : (selectedLanguage === 'hindi' ? 'hi-IN' : 'en-IN');

            setVivaAnswerText('');
            setVivaState('listening');

            rec.onresult = (event: any) => {
                let interimTranscript = '';
                let finalTranscript = '';
                for (let i = event.resultIndex; i < event.results.length; ++i) {
                    if (event.results[i] && event.results[i][0]) {
                        const text = event.results[i][0].transcript;
                        if (event.results[i].isFinal) {
                            finalTranscript += text;
                        } else {
                            interimTranscript += text;
                        }
                    }
                }
                const activeTranscript = finalTranscript + interimTranscript;
                if (activeTranscript) {
                    setVivaAnswerText(activeTranscript);
                }
            };

            rec.onerror = (e: any) => {
                console.error("Viva Speech error:", e);
                setVivaState('idle');
            };

            vivaRecognitionRef.current = rec;
            rec.start();
        } catch (e) {
            console.error(e);
        }
    };

    const stopVivaListeningAndSubmit = async () => {
        if (vivaRecognitionRef.current) {
            try {
                vivaRecognitionRef.current.stop();
            } catch (e) {}
            vivaRecognitionRef.current = null;
        }
        await submitVivaAnswer(vivaAnswerText);
    };

    const submitVivaAnswer = async (answer: string) => {
        if (!answer.trim()) {
            alert("Pehle answer bolein ya type karein!");
            setVivaState('idle');
            return;
        }

        setVivaState('evaluating');
        try {
            const res = await fetch(`/api/minerva/node/${id}/viva/evaluate`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ answer })
            });
            const data = await res.json();
            if (data.success) {
                setVivaFeedback(data.feedback);
                setVivaScore(data.score);
                if (data.finished) {
                    setVivaFinished(true);
                    setVivaQuestion("Excellent! We have completed the Viva Room evaluation.");
                    setVivaState('feedback');
                    await loadNode();
                } else {
                    setVivaQuestion(data.nextQuestion);
                    setVivaState('feedback');
                }
            } else {
                alert(data.error || "Viva evaluation failed.");
                setVivaState('idle');
            }
        } catch (err) {
            console.error("Viva evaluation error:", err);
            alert("Connection error during Viva evaluation.");
            setVivaState('idle');
        }
    };

    // Translation States
    const selectedLanguage = searchParams.get('lang') || 'original';
    const setSelectedLanguage = (newLang: string) => {
        setSearchParams(prev => {
            prev.set('lang', newLang);
            return prev;
        });
    };
    const [translating, setTranslating] = useState<boolean>(false);
    const [translationsCache, setTranslationsCache] = useState<Record<string, Record<string, string>>>({});

    const getActiveText = () => {
        if (view === 'simple') return node?.explanation_simple || '';
        if (view === 'detailed') return node?.explanation_detailed || '';
        return vivaQuestion || '';
    };

    const getDisplayText = () => {
        const activeKey = view === 'viva' ? 'viva' : view;
        if (selectedLanguage !== 'original' && translationsCache[selectedLanguage]?.[activeKey]) {
            return translationsCache[selectedLanguage][activeKey];
        }
        return getActiveText();
    };

    const handleLanguageChange = async (lang: string) => {
        setSelectedLanguage(lang);
        if (lang === 'original') return;

        const activeKey = view === 'viva' ? 'viva' : view;
        const sourceText = getActiveText();

        if (translationsCache[lang]?.[activeKey]) {
            return;
        }

        await translateActiveText(lang, activeKey, sourceText);
    };

    const translateActiveText = async (lang: string, key: string, text: string) => {
        if (!text || !text.trim()) return;
        setTranslating(true);
        try {
            const res = await minervaApi.translateText(token, text, lang);
            if (res.success && res.translated) {
                setTranslationsCache(prev => ({
                    ...prev,
                    [lang]: {
                        ...(prev[lang] || {}),
                        [key]: res.translated
                    }
                }));
            }
        } catch (err) {
            console.error('[Translation client error]', err);
        } finally {
            setTranslating(false);
        }
    };

    // Speech Synthesis (TTS) States
    const [isSpeaking, setIsSpeaking] = useState(false);
    const [isMuted, setIsMuted] = useState<boolean>(() => {
        const stored = localStorage.getItem('minerva_tts_muted');
        return stored === null ? true : stored === 'true';
    });
    const speechUtteranceRef = React.useRef<SpeechSynthesisUtterance | null>(null);

    const speakText = (text: string) => {
        if (!window.speechSynthesis) return;
        
        // Safe cancel of previous speech
        if (speechUtteranceRef.current) {
            speechUtteranceRef.current.onend = null;
            speechUtteranceRef.current.onerror = null;
        }
        window.speechSynthesis.cancel(); 

        if (isMuted || !text) return;

        // Robust markdown and bullet point regex sanitizer (Point 4)
        const cleanText = text
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Remove MD links keeping text
            .replace(/\$\$[\s\S]*?\$\$/g, '')       // Remove display equations
            .replace(/\$[\s\S]*?\$/g, '')           // Remove inline equations
            .replace(/[*#`_\-]/g, '')                // Remove bold/italic/header symbols
            .replace(/^[ \t]*[•\+\-\*][ \t]+/gm, '') // Remove list bullet symbols
            .replace(/^[ \t]*\d+[\.\)][ \t]+/gm, '') // Remove numbered list symbols
            .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '') // Remove emojis
            .replace(/\s+/g, ' ')                   // Normalize spacing
            .trim();

        if (!cleanText) {
            setIsSpeaking(false);
            return;
        }

        const utterance = new SpeechSynthesisUtterance(cleanText);
        const voices = window.speechSynthesis.getVoices();
        
        let langCode = 'en';
        let fullLangTag = 'en-US';
        
        // Auto-resolve "original" language to node language/preference
        let activeLang = selectedLanguage || 'original';
        if (activeLang === 'original') {
            activeLang = node?.detected_language || 'english';
        }
        
        activeLang = activeLang.toLowerCase();

        if (activeLang === 'hindi' || activeLang === 'hinglish') {
            langCode = 'hi';
            fullLangTag = 'hi-IN';
        } else if (activeLang === 'marathi') {
            langCode = 'mr';
            fullLangTag = 'mr-IN';
        } else if (activeLang === 'gujarati') {
            langCode = 'gu';
            fullLangTag = 'gu-IN';
        } else if (activeLang === 'spanish') {
            langCode = 'es';
            fullLangTag = 'es-ES';
        } else if (activeLang === 'bengali') {
            langCode = 'bn';
            fullLangTag = 'bn-IN';
        } else if (activeLang === 'tamil') {
            langCode = 'ta';
            fullLangTag = 'ta-IN';
        } else if (activeLang === 'telugu') {
            langCode = 'te';
            fullLangTag = 'te-IN';
        } else if (activeLang === 'kannada') {
            langCode = 'kn';
            fullLangTag = 'kn-IN';
        } else if (activeLang === 'punjabi') {
            langCode = 'pa';
            fullLangTag = 'pa-IN';
        }

        utterance.lang = fullLangTag;

        const preferredVoice = voices.find(v => v.lang.toLowerCase().includes(langCode)) || 
                               voices.find(v => v.lang.toLowerCase().includes(fullLangTag.toLowerCase())) || 
                               voices.find(v => v.lang.includes('hi') || v.lang.includes('IN')) || 
                               voices.find(v => v.lang.includes('en'));

        const femaleVoice = voices.find(v => v.lang.toLowerCase().includes(langCode) && v.name.toLowerCase().includes('female')) || 
                            voices.find(v => v.lang.toLowerCase().includes(langCode) && (v.name.toLowerCase().includes('zira') || v.name.toLowerCase().includes('swara') || v.name.toLowerCase().includes('swar') || v.name.toLowerCase().includes('swar-in') || v.name.toLowerCase().includes('kalpana') || v.name.toLowerCase().includes('heera') || v.name.toLowerCase().includes('susan') || v.name.toLowerCase().includes('hazel') || v.name.toLowerCase().includes('zira'))) ||
                            preferredVoice;

        if (femaleVoice) {
            utterance.voice = femaleVoice;
        }

        utterance.rate = (langCode === 'en' || langCode === 'hi') ? 0.82 : 0.90;
        utterance.pitch = 1.1;

        const clearSpeakingState = () => {
            if (speechUtteranceRef.current === utterance) {
                setIsSpeaking(false);
            }
        };

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = clearSpeakingState;
        utterance.onerror = clearSpeakingState;

        speechUtteranceRef.current = utterance;

        const watchdogTimer = setTimeout(() => {
            if (isSpeaking) {
                clearSpeakingState();
            }
        }, 15000); // 15 seconds auto-clear

        setTimeout(() => {
            if (!isMuted && speechUtteranceRef.current === utterance) {
                window.speechSynthesis.speak(utterance);
            } else {
                clearTimeout(watchdogTimer);
                clearSpeakingState();
            }
        }, 100);
    };

    const stopSpeech = () => {
        if (speechUtteranceRef.current) {
            speechUtteranceRef.current.onend = null;
            speechUtteranceRef.current.onerror = null;
        }
        if (window.speechSynthesis) {
            window.speechSynthesis.cancel();
        }
        setIsSpeaking(false);
    };

    const toggleSpeech = () => {
        if (isSpeaking) {
            stopSpeech();
            setIsMuted(true);
            localStorage.setItem('minerva_tts_muted', 'true');
        } else {
            setIsMuted(false);
            localStorage.setItem('minerva_tts_muted', 'false');
            setTimeout(() => {
                speakText(getDisplayText());
            }, 50);
        }
    };

    // Auto-translate on view change or language change
    useEffect(() => {
        if (selectedLanguage === 'original' || !node) return;

        const activeKey = view === 'viva' ? 'viva' : view;
        const sourceText = getActiveText();

        if (!translationsCache[selectedLanguage]?.[activeKey]) {
            translateActiveText(selectedLanguage, activeKey, sourceText);
        }
    }, [view, selectedLanguage, node]);

    // Unified voice reproduction and mute effect
    useEffect(() => {
        if (!isMuted && node && !translating) {
            const timer = setTimeout(() => {
                speakText(getDisplayText());
            }, 600);
            return () => clearTimeout(timer);
        } else {
            stopSpeech();
        }
    }, [view, node, isMuted, translating, vivaQuestion]);

    // Clean up speech on unmount
    useEffect(() => {
        return () => {
            if (window.speechSynthesis) {
                window.speechSynthesis.cancel();
            }
        };
    }, []);

    useEffect(() => {
        if (node) {
            setVivaQuestion(`Welcome to the AI Oral Viva Room for '${node.title}'! Main aapka verbal test conduct kar raha hoon. Please explain in your own words: What do you understand by '${node.title}' and what are its key applications?`);
        }
    }, [node]);

    useEffect(() => {
        if (!token || !id) return;
        loadNode();
    }, [token, id]);

    const loadNode = async () => {
        setLoading(true);
        const res = await minervaApi.learnNode(token, id!);
        if (res.success) {
            setNode(res.node);
            setTasks(res.tasks || []);
            setYtLinks(res.youtube_links || []);
            if (res.memory_trick) setMemoryTrick(res.memory_trick);
            if (res.board_specific_note) setBoardNote(res.board_specific_note);
            setSelectedLanguage('original');
            setTranslationsCache({});
        }
        setLoading(false);
    };
    
    const handleRegenerate = async () => {
        const isFailedNode = node?.passed === false || node?.status === 'NEEDS_REVIEW' || (node?.last_score !== undefined && node?.last_score < 60);
        if (!isFailedNode) {
            if (!window.confirm("Are you sure you want to regenerate the AI content? This will reset all your existing tasks.")) return;
        }
        setRegenerating(true);
        try {
            const res = await minervaApi.regenerateNodeContent(token, id!);
            if (res.success) {
                setAnswers({});
                setResults({});
                await loadNode();
            } else {
                alert(res.error || "Regeneration failed.");
            }
        } catch (err) {
            console.error("Regeneration error:", err);
            alert("Connection error during regeneration.");
        } finally {
            setRegenerating(false);
        }
    };

    const submitTask = async (taskId: string) => {
        const answer = answers[taskId];
        if (!answer?.trim()) { alert('Pehle jawab likho!'); return; }
        setSubmitting(taskId);
        const res = await minervaApi.submitTask(token, taskId, answer);
        if (res.success) {
            setResults(prev => ({ ...prev, [taskId]: res }));
            setTasks(prev => {
                const updated = prev.map(t => t._id === taskId ? { ...t, submitted: true, ai_score: res.score, passed: res.passed } : t);
                const allDone = updated.length > 0 && updated.every(t => t.submitted);
                if (allDone) {
                    const avg = updated.reduce((s, t) => s + t.ai_score, 0) / updated.length;
                    setNode((prevNode: any) => ({
                        ...prevNode,
                        passed: avg >= 60,
                        status: avg >= 60 ? 'DONE' : 'NEEDS_REVIEW',
                        last_score: Math.round(avg)
                    }));
                }
                return updated;
            });
        }
        setSubmitting(null);
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-[#030209] flex items-center justify-center font-inter">
                <div className="text-center">
                    <Loader2 className="w-12 h-12 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                    <div className="text-gray-400 text-sm font-semibold">{t('bt.tutor.is.preparing.study.content')}</div>
                    <div className="text-gray-600 text-xs mt-1">{t('bt.analyzing.board.pattern.generating.tasks')}</div>
                </div>
            </div>
        );
    }

    if (!node) return (
        <div className="min-h-screen bg-[#030209] flex items-center justify-center font-inter text-gray-400">
            Topic not found. <button onClick={() => navigate(-1)} className="ml-2 text-indigo-400 hover:underline font-semibold">Go Back</button>
        </div>
    );

    const allTasksDone = tasks.length > 0 && tasks.every(t => t.submitted);
    const avgScore = tasks.filter(t => t.submitted).reduce((s, t) => s + t.ai_score, 0) / (tasks.filter(t => t.submitted).length || 1);

    return (
        <div className="min-h-screen bg-[#030209] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#0f0b29]/40 via-black to-black text-white font-inter relative pb-16">
            
            {/* Header */}
            <div className="sticky top-0 z-20 bg-[#030209]/95 backdrop-blur-xl border-b border-white/[0.08] px-4 md:px-6 py-3.5 shadow-xl w-full min-w-0">
                <div className="max-w-3xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                        <button onClick={() => navigate(-1)} className="p-2 bg-white/[0.05] hover:bg-white/10 border border-white/10 hover:border-white/15 rounded-xl transition-all text-gray-400 hover:text-white flex items-center justify-center active:scale-95 shrink-0">
                            <ChevronLeft size={16} />
                        </button>
                        <div className="min-w-0 flex-1">
                            <h1 className="font-bold text-xs md:text-sm truncate bg-clip-text text-transparent bg-gradient-to-r from-white to-indigo-200">{node.title}</h1>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[9px] md:text-[10px] text-gray-500 font-bold uppercase tracking-wider">
                                {node.chapter && <span className="truncate max-w-[80px] sm:max-w-none">{node.chapter}</span>}
                                <span className="text-gray-600">•</span>
                                <span className={`px-1.5 py-0.5 rounded border text-[8px] md:text-[9px]
                                    ${node.priority === 'HIGH' ? 'bg-red-500/10 text-red-400 border-red-500/20' : node.priority === 'MEDIUM' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'}`}>
                                    {node.priority} Priority
                                </span>
                                <span className="text-gray-600">•</span>
                                <span>{node.estimated_time_minutes} Mins</span>
                            </div>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 justify-end">
                        <button
                            onClick={handleRegenerate}
                            disabled={regenerating}
                            className="text-[10px] md:text-xs bg-white/[0.05] hover:bg-white/10 border border-white/5 px-2.5 py-1.5 rounded-xl transition-all font-semibold flex items-center gap-1 text-yellow-400 disabled:opacity-40 cursor-pointer active:scale-95 shrink-0"
                            title="Regenerate"
                        >
                            <RefreshCw size={12} className={regenerating ? 'animate-spin' : ''} />
                            <span>{regenerating ? 'Regen...' : 'Regenerate'}</span>
                        </button>
                        <button
                            onClick={() => navigate(`/future-education?askDoubt=${encodeURIComponent(`Mujhe topic '${node.title}' mein doubt hai, iska explanation aur reference topics clear karo.`)}&studySessionId=${node.session_id}`)}
                            className="text-[10px] md:text-xs bg-white/[0.05] hover:bg-white/10 border border-white/5 px-2.5 py-1.5 rounded-xl transition-all font-semibold flex items-center gap-1 text-indigo-400 active:scale-95 shrink-0"
                        >
                            <MessageSquare size={12} />
                            <span>Ask Doubt</span>
                        </button>
                        <button
                            onClick={() => setShowSmartBoard(true)}
                            className="text-[10px] md:text-xs bg-gradient-to-r from-amber-500 via-orange-600 to-pink-600 hover:opacity-90 border border-orange-400/20 px-2.5 py-1.5 rounded-xl transition-all font-bold flex items-center gap-1 text-white active:scale-95 shrink-0 shadow-md shadow-orange-950/20"
                            title="Open AI Touch Smart Board with Stroke Handwriting"
                        >
                            <PenTool size={12} />
                            <span>{t('bt.smart.board')}</span>
                        </button>
                        <button
                            onClick={() => navigate(`/future-education/builder?sessionId=${node.session_id}`)}
                            className="text-[10px] md:text-xs bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 border border-indigo-500/20 px-2.5 py-1.5 rounded-xl transition-all font-semibold flex items-center gap-1 text-white active:scale-95 shrink-0"
                        >
                            <Zap size={12} />
                            <span>{t('bt.e.builder')}</span>
                        </button>
                        {node.status === 'DONE' && (
                            <span className="text-[9px] md:text-xs bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-1 rounded-full font-bold shrink-0">{t('bt.complete')}</span>
                        )}
                    </div>
                </div>
            </div>

            <div className="max-w-3xl mx-auto px-6 py-6 space-y-6">

                {/* Sub-Topic Indexer Sidebar / Accordion */}
                <MinervaTopicIndexer
                    unitTitle={`${node.subject || 'Subject Blueprint'} • Chapter ${node.order_index || 1}.0`}
                    chapterTitle={node.chapter || node.title}
                    nodes={[
                        {
                            id: node._id,
                            indexCode: `1.${node.order_index || 1}`,
                            title: node.title,
                            status: node.status === 'DONE' ? 'DONE' : 'IN_PROGRESS',
                            weightageMarks: 5,
                            isBoardHighPriority: true
                        }
                    ]}
                    activeNodeId={node._id}
                    onSelectNode={() => {}}
                    isCollapsedDefault={true}
                />

                {/* View Mode & Translator Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    {/* View Mode Toggle */}
                    <div className="flex bg-white/[0.02] border border-white/5 rounded-2xl p-1.5 w-fit backdrop-blur-md shadow-lg">
                        {(['simple', 'detailed', 'viva'] as const).map(v => (
                            <button key={v} onClick={() => setView(v)}
                                className={`px-5 py-2 rounded-xl text-xs font-bold transition-all
                                    ${view === v ? 'bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-lg' : 'text-gray-400 hover:text-white'}`}>
                                {v === 'simple' ? '⚡ Story' : v === 'detailed' ? '📖 Theory' : '🎙️ AI Oral Viva'}
                            </button>
                        ))}
                    </div>

                    {/* Premium Language Translator */}
                    <div className="flex items-center gap-2 bg-white/[0.02] border border-white/5 rounded-2xl p-1.5 backdrop-blur-md shadow-lg">
                        <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider pl-2">🗣️ Translate:</span>
                        <select
                            value={selectedLanguage}
                            onChange={(e) => handleLanguageChange(e.target.value)}
                            className="bg-black/60 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white outline-none focus:border-indigo-500/50 transition-all font-semibold cursor-pointer hover:border-white/20"
                        >
                            {INDIAN_LANGUAGES.map((lang) => (
                                <option key={lang.id} value={lang.id.toLowerCase()}>{lang.name}</option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* Explanation Theory Card / AI Oral Viva Panel */}
                {view === 'viva' ? (
                    <div className="bg-gradient-to-br from-[#0c0a21] via-[#050410] to-black border border-cyan-500/25 rounded-3xl p-6 shadow-2xl backdrop-blur-md relative overflow-hidden min-h-[350px] flex flex-col justify-between animate-in fade-in duration-300">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/5 rounded-full blur-2xl pointer-events-none" />
                        
                        {/* Title Header */}
                        <div className="flex items-center justify-between border-b border-white/5 pb-4">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 bg-cyan-500/10 border border-cyan-500/20 rounded-xl flex items-center justify-center text-cyan-400 shadow-md">
                                    <Mic size={16} />
                                </div>
                                <div>
                                    <h2 className="font-bold text-sm text-gray-200">{t('bt.ai.oral.viva.room')}</h2>
                                    <p className="text-[10px] text-cyan-400/80 font-bold uppercase tracking-wider mt-0.5">{t('bt.active.retrieval.test')}</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => {
                                        setIsMuted(false);
                                        localStorage.setItem('minerva_tts_muted', 'false');
                                        setTimeout(() => {
                                            speakText(getDisplayText());
                                        }, 50);
                                    }}
                                    className="p-2 bg-white/5 hover:bg-white/10 border border-white/5 rounded-xl text-gray-400 hover:text-white transition-all flex items-center justify-center"
                                    title="Replay AI Teacher Question"
                                >
                                    <Volume2 size={13} />
                                </button>
                                <span className="text-[9px] bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 px-2 py-0.5 rounded font-black tracking-widest uppercase animate-pulse">Live</span>
                            </div>
                        </div>

                        {/* Dynamic AI Viva Illustration */}
                        {node?.title && (() => {
                            const vis = getEducationalTopicVisuals(node);
                            return (
                                <div className="mt-4 mb-2 rounded-2xl overflow-hidden border border-cyan-500/10 shadow-lg relative group">
                                    <img
                                        src={vis.primaryUrl}
                                        alt={`Viva visual for ${node.title}`}
                                        className="w-full h-36 object-cover opacity-80 transition-opacity duration-300 group-hover:opacity-100"
                                        onError={(e) => {
                                            const img = e.target as HTMLImageElement;
                                            if (!img.dataset.retried) {
                                                img.dataset.retried = 'true';
                                                img.src = `https://image.pollinations.ai/prompt/${encodeURIComponent(vis.aiPrompt)}?width=800&height=260&nologo=true&seed=viva`;
                                            } else {
                                                img.style.display = 'none';
                                            }
                                        }}
                                    />
                                    <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/90 to-transparent px-3 py-2">
                                        <span className="text-[10px] text-cyan-400/70 font-bold uppercase tracking-wider">📸 {vis.label} — {node.title}</span>
                                    </div>
                                </div>
                            );
                        })()}

                        {/* Interactive Waveform / Dialog space */}
                        <div className="flex-1 flex flex-col items-center justify-center py-6 text-center w-full">
                            {vivaState === 'evaluating' ? (
                                <div className="flex flex-col items-center gap-4 py-4">
                                    <Loader2 className="w-8 h-8 text-cyan-400 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                                    <div className="text-xs text-cyan-300 font-bold tracking-wide animate-pulse">{t('bt.ai.teacher.is.evaluating.your.answer')}</div>
                                </div>
                            ) : vivaState === 'listening' ? (
                                <div className="flex flex-col items-center gap-4 py-4 w-full max-w-lg">
                                    <div className="flex gap-1.5 items-center h-12 justify-center">
                                        {[1, 2, 3, 4, 5, 4, 3, 2, 1].map((h, i) => (
                                            <div key={i} className="w-1.5 bg-gradient-to-t from-cyan-500 to-indigo-500 rounded-full animate-bounce" style={{ height: `${h * 6}px`, animationDelay: `${i * 0.1}s` }} />
                                        ))}
                                    </div>
                                    <div className="text-xs text-cyan-300 font-bold tracking-wide animate-pulse">{t('bt.speaking.speak.clearly.into.your.mic')}</div>
                                    {vivaAnswerText && (
                                        <div className="w-full bg-white/[0.02] border border-cyan-500/10 rounded-2xl p-4 text-xs text-gray-200 leading-relaxed font-semibold italic min-h-[60px]">
                                            "{vivaAnswerText}"
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="w-full max-w-lg space-y-4">
                                    <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-4 text-xs text-gray-200 leading-relaxed font-semibold italic">
                                        {translating ? (
                                            <div className="flex items-center justify-center gap-2 text-cyan-400 font-bold py-2 animate-pulse">
                                                <Loader2 className="w-4 h-4 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
                                                <span>{t('bt.translating.question')}</span>
                                            </div>
                                        ) : (
                                            `"${getDisplayText()}"`
                                        )}
                                    </div>
                                    
                                    {vivaFeedback && (
                                        <div className="bg-white/[0.02] border border-cyan-500/20 rounded-2xl p-4 text-xs text-left space-y-2">
                                            <div className="flex items-center justify-between border-b border-white/5 pb-2">
                                                <span className="text-cyan-400 font-black uppercase tracking-wider text-[10px]">{t('bt.ai.feedback')}</span>
                                                {vivaScore !== null && (
                                                    <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${vivaScore >= 7 ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'}`}>
                                                        Score: {vivaScore}/10
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-gray-300 leading-relaxed">{vivaFeedback}</p>
                                        </div>
                                    )}

                                    {useTextMode && !vivaFinished && (
                                        <textarea
                                            value={vivaAnswerText}
                                            onChange={e => setVivaAnswerText(e.target.value)}
                                            placeholder="Apna answer detail me type karein..."
                                            rows={3}
                                            className="w-full bg-black/45 border border-white/10 rounded-2xl px-4 py-3 text-xs text-white placeholder-gray-600 outline-none focus:border-cyan-500/50 resize-none shadow-inner"
                                        />
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Speech Input Trigger Controls */}
                        <div className="border-t border-white/5 pt-4 flex flex-col gap-3">
                            {vivaFinished ? (
                                <div className="text-center py-2">
                                    <span className="text-xs bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 px-4 py-2 rounded-2xl font-black uppercase tracking-wider">
                                        🎉 Viva Exam Mastered!
                                    </span>
                                </div>
                            ) : useTextMode ? (
                                <div className="flex gap-2">
                                    <button
                                        onClick={async () => {
                                            const ans = vivaAnswerText;
                                            setVivaAnswerText('');
                                            await submitVivaAnswer(ans);
                                        }}
                                        disabled={!vivaAnswerText.trim() || vivaState === 'evaluating'}
                                        className="flex-1 bg-gradient-to-r from-cyan-500 to-indigo-600 disabled:opacity-50 text-white font-bold py-3 rounded-2xl text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                                    >
                                        <span>Submit Answer</span>
                                    </button>
                                </div>
                            ) : vivaState === 'idle' || vivaState === 'feedback' ? (
                                <button
                                    onClick={startVivaListening}
                                    className="w-full bg-gradient-to-r from-cyan-500 to-indigo-600 hover:opacity-95 text-white font-bold py-3 rounded-2xl text-xs flex items-center justify-center gap-2 shadow-lg shadow-cyan-950/20 active:scale-95 transition-all cursor-pointer"
                                >
                                    <Mic size={14} />
                                    <span>{t('bt.press.to.speak.answer')}</span>
                                </button>
                            ) : vivaState === 'listening' ? (
                                <div className="flex gap-2">
                                    <button
                                        onClick={stopVivaListeningAndSubmit}
                                        className="flex-1 bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold py-3 rounded-2xl text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                                    >
                                        <span>{t('bt.stop.submit.answer')}</span>
                                    </button>
                                    <button
                                        onClick={() => {
                                            if (vivaRecognitionRef.current) {
                                                try { vivaRecognitionRef.current.stop(); } catch (e) {}
                                                vivaRecognitionRef.current = null;
                                            }
                                            setVivaState('idle');
                                        }}
                                        className="px-5 py-3 border border-white/10 hover:bg-white/5 rounded-2xl text-xs font-bold text-gray-300 cursor-pointer"
                                    >
                                        Cancel
                                    </button>
                                </div>
                            ) : null}
                            
                            {!vivaFinished && (
                                <div className="flex justify-center text-[10px] text-gray-500 mt-1">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setUseTextMode(!useTextMode);
                                            setVivaAnswerText('');
                                            setVivaState('idle');
                                        }}
                                        className="hover:text-cyan-400 font-bold transition-colors flex items-center gap-1 cursor-pointer"
                                    >
                                        {useTextMode ? "🎙️ Switch to Voice Mode" : "⌨️ Type your Answer instead"}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="bg-white/[0.02] border border-white/5 rounded-3xl p-6 shadow-2xl backdrop-blur-md relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 rounded-full blur-2xl pointer-events-none" />
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 bg-indigo-500/10 border border-indigo-500/20 rounded-xl flex items-center justify-center text-indigo-400 shadow-md">
                                    <BookOpen size={16} />
                                </div>
                                <h2 className="font-bold text-sm text-gray-200">{view === 'simple' ? 'Concept Analogy' : 'Detailed Study Material'}</h2>
                            </div>
                            {/* AI Voice Narration Button */}
                            <button
                                onClick={toggleSpeech}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-md border
                                    ${isSpeaking 
                                        ? 'bg-cyan-500/20 border-cyan-500/35 text-cyan-300 animate-pulse' 
                                        : 'bg-white/5 border-white/5 text-gray-400 hover:text-white'
                                    }`}
                                title={isSpeaking ? "Pause Narration" : "Listen to AI Teacher"}
                            >
                                {isSpeaking ? (
                                    <>
                                        <Volume2 size={13} className="text-cyan-400 animate-bounce" />
                                        <span>{t('bt.stop.voice')}</span>
                                    </>
                                ) : (
                                    <>
                                        <VolumeX size={13} />
                                        <span>{t('bt.play.voice')}</span>
                                    </>
                                )}
                            </button>
                        </div>

                        {/* Dynamic AI Topic Illustration — High Accuracy Topic Visual */}
                        {node?.title && (() => {
                            const vis = getEducationalTopicVisuals(node);
                            return (
                                <div className="mb-5 rounded-2xl overflow-hidden border border-white/5 shadow-xl relative group bg-black/40">
                                    <img
                                        src={vis.primaryUrl}
                                        alt={`Visual illustration of ${node.title}`}
                                        className="w-full h-52 object-cover transition-transform duration-500 group-hover:scale-105"
                                        onError={(e) => {
                                            const img = e.target as HTMLImageElement;
                                            if (!img.dataset.retried) {
                                                img.dataset.retried = 'true';
                                                img.src = `https://image.pollinations.ai/prompt/${encodeURIComponent(vis.aiPrompt)}?width=800&height=360&nologo=true&seed=minerva`;
                                            } else {
                                                img.style.display = 'none';
                                            }
                                        }}
                                    />
                                    <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent px-4 py-3">
                                        <span className="text-[10px] text-gray-300 font-bold uppercase tracking-wider flex items-center gap-1.5">
                                            <Sparkles size={10} className="text-indigo-400" />
                                            {vis.label} — {node.title}
                                        </span>
                                    </div>
                                </div>
                            );
                        })()}

                        <div className="text-slate-200 text-base md:text-[16.5px] leading-relaxed font-medium prose prose-invert max-w-none space-y-4 [&_p]:mb-5 [&_p]:text-base [&_p]:md:text-[16.5px] [&_p]:leading-[1.85] [&_p]:whitespace-pre-wrap [&_p]:break-words [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-4 [&_strong]:text-white [&_strong]:font-bold [&_code]:bg-white/10 [&_code]:px-2 [&_code]:py-1 [&_code]:rounded [&_code]:text-indigo-300 [&_code]:font-mono [&_code]:text-sm [&_code]:whitespace-pre-wrap [&_code]:break-words">
                            {translating ? (
                                <div className="flex flex-col items-center justify-center py-12 text-center">
                                    <Loader2 className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-4 text-indigo-400" />
                                    <div className="text-indigo-300 text-xs font-bold tracking-wide animate-pulse">{t('bt.education.os.is.translating.this.section')}</div>
                                    <div className="text-gray-500 text-[10px] mt-1 font-semibold">{t('bt.keeping.definitions.and.formatting.intact')}</div>
                                </div>
                            ) : (
                                <ReactMarkdown 
                                    remarkPlugins={[remarkGfm]}
                                    components={{
                                        a: ({ node, ...props }) => (
                                            <a 
                                                {...props} 
                                                target="_blank" 
                                                rel="noopener noreferrer" 
                                                className="text-cyan-400 hover:text-cyan-300 underline font-semibold inline-flex items-center gap-1"
                                            />
                                        ),
                                        p: ({ node, ...props }) => (
                                            <p className="text-slate-200 text-base md:text-[16.5px] leading-[1.85] mb-5 font-medium whitespace-pre-wrap break-words" {...props} />
                                        ),
                                        h1: ({ node, ...props }) => (
                                            <h1 className="text-2xl md:text-3xl font-black text-white mt-8 mb-4 tracking-tight border-b border-white/10 pb-3" {...props} />
                                        ),
                                        h2: ({ node, ...props }) => (
                                            <h2 className="text-xl md:text-2xl font-bold text-indigo-300 mt-7 mb-4 tracking-tight" {...props} />
                                        ),
                                        h3: ({ node, ...props }) => (
                                            <h3 className="text-lg md:text-xl font-bold text-cyan-400 mt-6 mb-3 tracking-tight" {...props} />
                                        ),
                                        ul: ({ node, ...props }) => (
                                            <ul className="list-disc pl-6 space-y-3 my-5 text-slate-200 text-base md:text-[16.5px]" {...props} />
                                        ),
                                        ol: ({ node, ...props }) => (
                                            <ol className="list-decimal pl-6 space-y-3 my-5 text-slate-200 text-base md:text-[16.5px]" {...props} />
                                        ),
                                        li: ({ node, ...props }) => (
                                            <li className="text-slate-200 text-base md:text-[16.5px] leading-relaxed whitespace-pre-wrap break-words" {...props} />
                                        ),
                                        pre: ({ node, children, ...props }: any) => (
                                            <pre className="bg-zinc-950/90 border border-white/10 rounded-2xl p-5 my-5 font-mono text-sm md:text-[15px] text-indigo-200 whitespace-pre-wrap break-words shadow-2xl overflow-x-hidden" {...props}>
                                                {children}
                                            </pre>
                                        ),
                                        code: ({ node, inline, className, children, ...props }: any) => (
                                            inline ? (
                                                <code className="bg-indigo-500/15 text-indigo-300 px-2 py-0.5 rounded-lg font-mono text-sm border border-indigo-500/20 whitespace-pre-wrap break-words" {...props}>
                                                    {children}
                                                </code>
                                            ) : (
                                                <code className="font-mono text-sm md:text-[15px] text-slate-200 whitespace-pre-wrap break-words" {...props}>
                                                    {children}
                                                </code>
                                            )
                                        )
                                    }}
                                >
                                    {getDisplayText()}
                                </ReactMarkdown>
                            )}

                            {/* 💡 1-Click "Ask AI Doubt on This Concept" Action Bar */}
                            <div className="mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-2 text-xs text-gray-400">
                                    <Sparkles size={14} className="text-amber-400" />
                                    <span>{t('bt.have.a.doubt.on.this.concept.extract.exact.text.snippet.ask.ai')}</span>
                                </div>
                                <button
                                    onClick={() => handleAskDoubtOnConcept(getDisplayText(), node?.title)}
                                    className="px-4 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-2xl text-xs font-bold transition-all shadow-lg flex items-center gap-2 cursor-pointer"
                                >
                                    <MessageSquare size={14} />
                                    <span>💡 Ask AI Doubt on This Concept</span>
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* 📖 Official Board Textbook Live Embedded PDF Reader Box */}
                {view !== 'viva' && node?.title && (
                    <div className="bg-indigo-950/20 border border-indigo-500/30 rounded-3xl p-6 shadow-2xl backdrop-blur-md space-y-4">
                        <div className="flex items-center justify-between border-b border-white/10 pb-3">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center justify-center font-bold">
                                    📖
                                </div>
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h2 className="font-black text-sm text-white">Official Board Textbook PDF Reader ({node?.title})</h2>
                                        <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-full text-[10px] font-bold">
                                            🏛️ Verified Govt Authority
                                        </span>
                                    </div>
                                    <p className="text-[10px] text-indigo-300 font-semibold">Source: {node?.reference_source || 'Official SCERT / NCERT / DIKSHA Portal'} • 100% Board &amp; Medium Aligned</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                                {(node?.official_book_url || node?.official_pdf_url) && (
                                    <a
                                        href={node?.official_pdf_url || node?.official_book_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1"
                                    >
                                        🌐 Open Official Govt Textbook Portal ↗
                                    </a>
                                )}
                                <a
                                    href={`/api/v1/minerva/chapter-pdf/download?direct=true&chapterTitle=${encodeURIComponent(node.title)}&board=${encodeURIComponent(node.board || (user as any)?.board || 'GSEB')}&standard=${encodeURIComponent(node.grade_level || (user as any)?.standard || '10')}&subject=${encodeURIComponent(node.subject || (user as any)?.selectedSubject || 'Mathematics')}&medium=${encodeURIComponent(node.medium || (user as any)?.medium || 'Gujarati')}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1"
                                >
                                    📥 Download Official PDF ↗
                                </a>
                                <button
                                    onClick={() => setShowEmbeddedPdf(!showEmbeddedPdf)}
                                    className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition-all"
                                >
                                    {showEmbeddedPdf ? 'Hide PDF Box' : '📄 Open Live PDF Reader'}
                                </button>
                            </div>
                        </div>

                        {showEmbeddedPdf && (
                            <div className="space-y-3">
                                <iframe
                                    src={`/api/v1/minerva/chapter-pdf/download?chapterTitle=${encodeURIComponent(node.title)}&board=${encodeURIComponent(node.board || (user as any)?.board || 'GSEB')}&standard=${encodeURIComponent(node.grade_level || (user as any)?.standard || '10')}&subject=${encodeURIComponent(node.subject || (user as any)?.selectedSubject || 'Mathematics')}&medium=${encodeURIComponent(node.medium || (user as any)?.medium || 'Gujarati')}#toolbar=1`}
                                    title={`Official Board Textbook PDF - ${node.title}`}
                                    className="w-full h-[520px] rounded-2xl bg-white border border-white/10 shadow-2xl"
                                />
                            </div>
                        )}
                    </div>
                )}

                {/* Full-Screen 3D Interactive Open Virtual Lab Suite Launch Banner */}
                <div className="p-4 rounded-3xl bg-gradient-to-r from-indigo-950/60 via-purple-950/40 to-slate-950/60 border border-indigo-500/30 flex items-center justify-between gap-4 flex-wrap shadow-2xl">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-indigo-600/30 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
                            <FlaskConical size={20} />
                        </div>
                        <div>
                            <h3 className="text-sm font-black text-white">{t('bt.full.screen.3d.interactive.virtual.open.lab.suite')}</h3>
                            <p className="text-xs text-indigo-200">Class 11/12 Science &amp; Higher Engineering Stream Practicals &amp; Open Sandbox</p>
                        </div>
                    </div>
                    <a
                        href="/future-education/virtual-lab"
                        target="_blank"
                        rel="noreferrer"
                        className="px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-black text-xs rounded-2xl shadow-lg flex items-center gap-1.5 transition-all"
                    >
                        🧪 Open Full-Screen 3D Virtual Lab ↗
                    </a>
                </div>

                {/* Visual Simulation labs for Science & Maths */}
                {view !== 'viva' && showChemistryLab() && <ChemistryLab />}
                {view !== 'viva' && showMathLab() && <MathLab />}

                {/* Real World Example Card */}
                {node.real_world_example && (
                    <div className="bg-emerald-950/5 border border-emerald-500/10 rounded-3xl p-6 shadow-xl backdrop-blur-md">
                        <div className="flex items-center gap-2.5 mb-3">
                            <span className="text-xl">🎯</span>
                            <h2 className="font-bold text-sm text-emerald-400">{t('bt.real.world.application')}</h2>
                        </div>
                        <div className="text-gray-300 text-xs leading-relaxed font-medium">{node.real_world_example}</div>
                    </div>
                )}

                {/* Practical Setup, Software Installation & Official Links Card */}
                {(node.practical_setup_guide || (node.official_download_links && node.official_download_links.length > 0) || (node.terminal_commands && node.terminal_commands.length > 0)) && (
                    <div className="bg-gradient-to-br from-indigo-950/30 via-slate-900/40 to-purple-950/20 border border-indigo-500/30 rounded-3xl p-6 shadow-2xl backdrop-blur-md space-y-4">
                        <div className="flex items-center gap-2.5 border-b border-white/10 pb-3">
                            <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center justify-center font-bold">
                                🛠️
                            </div>
                            <div>
                                <h2 className="font-bold text-sm text-indigo-300">Practical Setup, Tools &amp; Software Installation Guide</h2>
                                <p className="text-[10px] text-gray-400 font-semibold">Official Download Links, Environment Setup &amp; Terminal Commands</p>
                            </div>
                        </div>

                        {/* Step-by-Step Setup Guide */}
                        {node.practical_setup_guide && (
                            <div className="text-gray-300 text-xs leading-relaxed font-medium bg-black/30 border border-white/5 rounded-2xl p-4">
                                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                    {node.practical_setup_guide}
                                </ReactMarkdown>
                            </div>
                        )}

                        {/* Official Software & IDE Download Links */}
                        {node.official_download_links && node.official_download_links.length > 0 && (
                            <div>
                                <div className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                                    <span>🔗 Official Software &amp; Tool Download Links</span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    {node.official_download_links.map((link: any, lIdx: number) => (
                                        <a
                                            key={lIdx}
                                            href={link.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.03] hover:bg-indigo-500/10 border border-white/10 hover:border-indigo-500/40 text-xs text-gray-200 hover:text-white transition-all group shadow-sm"
                                        >
                                            <div className="flex items-center gap-2 truncate">
                                                <span className="text-sm">📥</span>
                                                <div className="truncate">
                                                    <div className="font-bold truncate">{link.name}</div>
                                                    <div className="text-[9px] text-indigo-300/80 font-semibold">{link.category || 'Official Download'}</div>
                                                </div>
                                            </div>
                                            <ExternalLink size={14} className="text-indigo-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
                                        </a>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Terminal Installation Commands */}
                        {node.terminal_commands && node.terminal_commands.length > 0 && (
                            <div>
                                <div className="text-[10px] font-black text-emerald-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                                    <Terminal size={12} />
                                    <span>💻 Terminal Setup &amp; Package Installation Commands</span>
                                </div>
                                <div className="bg-zinc-950 border border-emerald-500/20 rounded-2xl p-4 font-mono text-xs text-emerald-300 space-y-2 shadow-inner">
                                    {node.terminal_commands.map((cmd: string, cIdx: number) => (
                                        <div key={cIdx} className="flex items-start gap-2 group">
                                            <span className="text-emerald-500 font-bold select-none">$</span>
                                            <span className="select-all flex-1 font-semibold">{cmd}</span>
                                            <button
                                                onClick={() => navigator.clipboard.writeText(cmd)}
                                                className="text-[9px] text-gray-500 hover:text-white opacity-60 group-hover:opacity-100 transition-opacity"
                                                title="Copy Command"
                                            >
                                                Copy
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Key Points & Formulas Dashboard */}
                {(node.key_points?.length > 0 || node.key_formulas?.length > 0) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {node.key_points?.length > 0 && (
                            <div className="bg-white/[0.02] border border-white/5 rounded-3xl p-6 shadow-xl backdrop-blur-md">
                                <h2 className="font-bold text-xs text-gray-200 mb-4 flex items-center gap-2 uppercase tracking-wider">
                                    <Sparkles size={14} className="text-indigo-400" /> Key takeaways
                                </h2>
                                <ul className="space-y-3">
                                    {node.key_points.map((pt: string, i: number) => (
                                        <li key={i} className="flex items-start gap-2.5 text-xs text-gray-300 font-medium">
                                            <span className="text-indigo-400 mt-0.5">•</span>
                                            <span>{pt}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {node.key_formulas?.length > 0 && (
                            <div className="bg-white/[0.02] border border-white/5 rounded-3xl p-6 shadow-xl backdrop-blur-md">
                                <h2 className="font-bold text-xs text-gray-200 mb-4 flex items-center gap-2 uppercase tracking-wider">
                                    <Lightbulb size={14} className="text-amber-400" /> formulas & rules
                                </h2>
                                <ul className="space-y-3">
                                    {node.key_formulas.map((f: string, i: number) => (
                                        <li key={i} className="text-xs font-mono bg-black/40 border border-white/5 rounded-xl px-4 py-3 text-amber-300 shadow-inner">
                                            {f}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                )}

                {/* Memory Mnemonic Trick Card */}
                {memoryTrick && (
                    <div className="bg-amber-950/5 border border-amber-500/10 rounded-2xl p-5 shadow-lg backdrop-blur-md">
                        <div className="text-xs font-bold text-amber-400 mb-1 flex items-center gap-1.5 uppercase tracking-wider">🧠 Memory Mnemonic</div>
                        <div className="text-xs text-gray-300 font-medium leading-relaxed">{memoryTrick}</div>
                    </div>
                )}

                {/* Board Specific Note */}
                {boardNote && (
                    <div className="bg-indigo-950/10 border border-indigo-500/10 rounded-2xl p-5 shadow-lg backdrop-blur-md">
                        <div className="text-xs font-bold text-indigo-300 mb-1 flex items-center gap-1.5 uppercase tracking-wider">📋 Board Exam Focus</div>
                        <div className="text-xs text-gray-300 font-medium leading-relaxed">{boardNote}</div>
                    </div>
                )}

                {/* Youtube Videos — Smart Cards with Language Labels (Placed ABOVE Practice Tasks) */}
                {ytLinks.length > 0 && (
                    <div className="space-y-4 mb-8">
                        <h2 className="font-bold text-xs text-gray-200 flex items-center gap-2 uppercase tracking-wider">
                            <Youtube size={16} className="text-red-500 animate-pulse" />
                            Curated YouTube Lessons
                            <span className="ml-auto text-[9px] text-gray-500 font-normal normal-case tracking-normal">{t('bt.hindi.english.regional')}</span>
                        </h2>
                        <div className="grid grid-cols-1 gap-4">
                            {ytLinks.map((yt: any, i: number) => {
                                const videoId = extractYouTubeId(yt.url);
                                const langLabel: Record<string, string> = {
                                    hindi: '🇮🇳 Hindi', english: '🇬🇧 English', hinglish: '🔀 Hinglish',
                                    marathi: 'मराठी', gujarati: 'ગુજ', bengali: 'বাং', tamil: 'தமிழ்',
                                    telugu: 'తెలుగు', kannada: 'ಕನ್ನಡ', malayalam: 'മലയാ', punjabi: 'ਪੰਜਾਬ',
                                    odia: 'ଓଡ଼ିଆ', assamese: 'অসমীয়া', urdu: 'اردو',
                                };
                                const langBadge = yt.lang ? (langLabel[yt.lang] || yt.lang.toUpperCase()) : null;

                                // If it's a real video URL with ID — embed as full inline iframe
                                if (videoId) {
                                    return (
                                        <div key={i} className="bg-black/40 border border-white/5 hover:border-red-500/30 rounded-2xl overflow-hidden shadow-xl transition-all group">
                                            {/* Language badge overlay */}
                                            {langBadge && (
                                                <div className="px-4 pt-3 pb-1 flex items-center gap-2">
                                                    <span className="text-[9px] font-black bg-red-600/20 text-red-300 px-2.5 py-0.5 rounded-full border border-red-500/20 uppercase tracking-wide">{langBadge}</span>
                                                    {yt.channel && <span className="text-[9px] text-gray-500 font-semibold">{yt.channel}</span>}
                                                </div>
                                            )}
                                            {/* Inline iframe — plays directly on page */}
                                            <div className="relative w-full" style={{ paddingBottom: '56.25%' }}>
                                                <iframe
                                                    src={`https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1&color=red`}
                                                    title={yt.title || `Video ${i + 1}`}
                                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                                    allowFullScreen
                                                    className="absolute inset-0 w-full h-full"
                                                    loading="lazy"
                                                />
                                            </div>
                                            <div className="p-3 border-t border-white/5">
                                                <div className="text-xs font-semibold text-gray-200 line-clamp-2 leading-snug">{yt.title}</div>
                                            </div>
                                        </div>
                                    );
                                }

                                // Search URL — render as a YouTube-style search card (old data)
                                const searchQuery = yt.title || '';
                                const searchUrl = yt.url || `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}`;
                                
                                return (
                                    <a
                                        key={i}
                                        href={searchUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="block bg-black/40 border border-white/5 hover:border-red-500/40 rounded-2xl overflow-hidden shadow-xl transition-all group"
                                    >
                                        {/* YouTube-style thumbnail area */}
                                        <div className="relative w-full bg-gradient-to-br from-red-950/40 via-black to-gray-950/60" style={{ paddingBottom: '45%' }}>
                                            <div className="absolute inset-0 flex items-center justify-center">
                                                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(239,68,68,0.08)_0%,_transparent_70%)]" />
                                                <div className="relative z-10 flex flex-col items-center gap-3">
                                                    <div className="w-16 h-16 bg-red-600 group-hover:bg-red-500 rounded-2xl flex items-center justify-center shadow-[0_0_30px_rgba(239,68,68,0.4)] group-hover:shadow-[0_0_40px_rgba(239,68,68,0.6)] transition-all duration-300 group-hover:scale-110">
                                                        <Play size={28} className="text-white ml-1" />
                                                    </div>
                                                    <span className="text-[10px] font-black text-white/60 uppercase tracking-widest">{t('bt.find.on.youtube')}</span>
                                                </div>
                                                <div className="absolute bottom-3 right-4 flex items-center gap-1.5">
                                                    <Youtube size={14} className="text-red-500" />
                                                    <span className="text-[10px] font-black text-white/40 tracking-wide">{t('bt.youtube')}</span>
                                                </div>
                                                {langBadge && (
                                                    <div className="absolute top-3 left-3">
                                                        <span className="text-[9px] font-black bg-red-600/80 text-white px-2 py-0.5 rounded-full uppercase tracking-wider border border-red-500/30 backdrop-blur-sm">
                                                            {langBadge}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        {/* Card info footer */}
                                        <div className="px-4 py-3 flex items-center gap-3 border-t border-white/5">
                                            <div className="w-7 h-7 bg-red-500/15 border border-red-500/25 rounded-lg flex items-center justify-center flex-shrink-0">
                                                <Youtube size={13} className="text-red-400" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="text-xs font-semibold text-gray-200 group-hover:text-white transition-colors line-clamp-2 leading-snug">{searchQuery}</div>
                                                <div className="text-[10px] text-red-400/60 mt-0.5 font-semibold">Tap to open on YouTube — regenerate topic for inline embed ↗</div>
                                            </div>
                                        </div>
                                    </a>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Practice Tasks (Placed BELOW YouTube Lessons) */}
                {tasks.length > 0 ? (
                    <div className="space-y-4">
                        <h2 className="font-bold text-xs text-gray-200 flex items-center gap-2 uppercase tracking-wider">
                            <span>📝</span> Practice tasks & Topic Quiz
                            {allTasksDone && (
                                <span className={`ml-auto text-[9px] font-bold px-2 py-0.5 rounded-full border ${avgScore >= 60 ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-red-500/10 text-red-400 border-red-500/20'}`}>
                                    {avgScore >= 60 ? '✓ 60%+ Passed' : '⚠️ Score < 60% (Failed)'}
                                </span>
                            )}
                        </h2>
                        <div className="space-y-4">
                            {tasks.map((task: any, ti: number) => (
                                <div key={task._id} className={`rounded-3xl border p-6 shadow-xl backdrop-blur-md transition-all
                                    ${task.submitted 
                                        ? (task.passed ? 'border-emerald-500/20 bg-emerald-950/5' : 'border-red-500/20 bg-red-950/5') 
                                        : 'border-white/5 bg-white/[0.01]'}`}>
                                    
                                    <div className="flex items-center justify-between mb-3 border-b border-white/5 pb-2.5">
                                        <div className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Task {ti + 1} • {task.marks} Marks</div>
                                        {task.submitted && (
                                            <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border
                                                ${task.passed ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-red-500/10 text-red-400 border-red-500/20'}`}>
                                                {task.ai_score}% {task.passed ? 'Passed' : 'Needs Review'}
                                            </span>
                                        )}
                                    </div>

                                    <div className="text-xs text-gray-200 leading-relaxed font-semibold mb-4">{task.prompt}</div>

                                    {/* MCQ Choices */}
                                    {task.type === 'mcq' && task.options?.length > 0 && (
                                        <div className="space-y-2 mb-4">
                                            {task.options.map((opt: string, oi: number) => {
                                                const studentAns = answers[task._id] || task.student_answer || task.user_answer || results[task._id]?.student_answer;
                                                const isStudentChoice = studentAns === opt || studentAns === String.fromCharCode(65 + oi) || studentAns?.startsWith(String.fromCharCode(65 + oi));
                                                const isCorrectOpt = task.correct_answer === opt || task.correct_answer === String.fromCharCode(65 + oi) || task.correct_answer?.startsWith(String.fromCharCode(65 + oi));
                                                
                                                let buttonStyle = 'bg-white/[0.01] border-white/5 text-gray-400 hover:bg-white/5 hover:text-white';
                                                if (task.submitted) {
                                                    if (isStudentChoice && (task.passed || isCorrectOpt)) {
                                                        buttonStyle = 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300 shadow-lg shadow-emerald-950/20';
                                                    } else if (isStudentChoice && !task.passed) {
                                                        buttonStyle = 'bg-rose-500/15 border-rose-500/50 text-rose-300 shadow-lg shadow-rose-950/20';
                                                    } else if (isCorrectOpt) {
                                                        buttonStyle = 'bg-indigo-500/15 border-indigo-500/50 text-indigo-300 shadow-lg shadow-indigo-950/20';
                                                    }
                                                } else if (answers[task._id] === opt) {
                                                    buttonStyle = 'bg-indigo-600/20 border-indigo-500/50 text-white shadow-lg shadow-indigo-950/20';
                                                }

                                                return (
                                                    <button key={oi}
                                                        onClick={() => !task.submitted && setAnswers(prev => ({ ...prev, [task._id]: opt }))}
                                                        className={`w-full text-left text-xs px-4 py-3 rounded-xl border transition-all font-semibold flex items-center justify-between
                                                            ${buttonStyle} ${task.submitted ? 'cursor-default' : 'cursor-pointer'}`}>
                                                        <div>
                                                            <span className="font-black mr-2">{String.fromCharCode(65 + oi)}.</span>{cleanOptionText(opt, String.fromCharCode(65 + oi))}
                                                        </div>
                                                        {task.submitted && isStudentChoice && (
                                                            <span className={`text-[9px] font-black px-2 py-0.5 rounded-full border ${task.passed || isCorrectOpt ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' : 'bg-rose-500/20 text-rose-300 border-rose-500/30'}`}>
                                                                Your Answer {task.passed || isCorrectOpt ? '✓' : '✗'}
                                                            </span>
                                                        )}
                                                        {task.submitted && !isStudentChoice && isCorrectOpt && (
                                                            <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                                                                Correct Choice ✓
                                                            </span>
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {/* Submitted Answer Display for Non-MCQ / Written Tasks */}
                                    {task.submitted && task.type !== 'mcq' && (
                                        <div className="mb-4 p-4 rounded-2xl border border-white/10 bg-black/40 space-y-1">
                                            <div className="text-[10px] font-black uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
                                                <span>👤</span> Your Submitted Answer:
                                            </div>
                                            <div className="text-xs md:text-sm font-semibold text-slate-100 whitespace-pre-wrap leading-relaxed">
                                                {answers[task._id] || task.student_answer || task.user_answer || results[task._id]?.student_answer || task.answer || "Answer Submitted & Graded"}
                                            </div>
                                        </div>
                                    )}

                                    {/* Written answer input */}
                                    {task.type !== 'mcq' && !task.submitted && (
                                        <textarea
                                            value={answers[task._id] || ''}
                                            onChange={e => setAnswers(prev => ({ ...prev, [task._id]: e.target.value }))}
                                            placeholder="Write your explanation answer here..."
                                            rows={3}
                                            className="w-full bg-black/40 border border-white/5 rounded-2xl px-4 py-3 text-xs text-white placeholder-gray-600 outline-none focus:border-indigo-500/40 resize-none mb-4 shadow-inner"
                                        />
                                    )}

                                    {/* Submit Answer */}
                                    {!task.submitted && (
                                        <button onClick={() => submitTask(task._id)}
                                            disabled={submitting === task._id}
                                            className="text-xs bg-gradient-to-br from-indigo-500 to-purple-600 hover:opacity-90 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl transition-all font-bold flex items-center gap-1.5 shadow-lg shadow-indigo-950/20">
                                            {submitting === task._id ? (
                                                <Loader2 size={12} className="animate-spin" />
                                            ) : (
                                                <Check size={12} />
                                            )}
                                            <span>{t('bt.submit.to.ai.teacher')}</span>
                                        </button>
                                    )}

                                    {/* Grading Feedback Results */}
                                    {(results[task._id] || task.submitted) && (
                                        <div className="mt-4 space-y-3 pt-3 border-t border-white/5">
                                            <div className={`p-4 rounded-2xl border ${(results[task._id]?.passed ?? task.passed) ? 'bg-emerald-950/10 border-emerald-500/20' : 'bg-red-950/10 border-red-500/20'}`}>
                                                <div className="font-bold text-xs mb-1.5 flex items-center gap-1">
                                                    <span>{(results[task._id]?.passed ?? task.passed) ? '✅ Passed!' : '❌ Needs revision'}</span>
                                                </div>
                                                <div className="text-gray-300 text-xs leading-relaxed font-medium">
                                                    {results[task._id]?.feedback || task.ai_feedback || task.feedback || (task.passed ? "Great effort! Your response meets the core concept criteria." : "Review the key concepts and attempt again.")}
                                                </div>
                                            </div>
                                            {(results[task._id]?.correction || task.correct_answer || task.solution) && (
                                                <div className="p-4 bg-indigo-950/10 border border-indigo-500/25 rounded-2xl text-xs text-gray-300">
                                                    <span className="font-bold text-indigo-300 block mb-1">{t('bt.model.answer.explanation')}</span>
                                                    {results[task._id]?.correction || task.correct_answer || task.solution}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>

                        {/* Completion card with 60% pass threshold & dynamic unlock/regen buttons */}
                        {allTasksDone && (
                            <div className={`p-6 rounded-3xl border text-center shadow-2xl backdrop-blur-md relative overflow-hidden
                                ${avgScore >= 60 ? 'bg-emerald-950/10 border-emerald-500/20' : 'bg-rose-950/10 border-rose-500/20'}`}>
                                <div className="text-3xl mb-2">{avgScore >= 60 ? '🎉' : '⚠️'}</div>
                                <h3 className="font-black text-sm">{avgScore >= 60 ? 'Topic Mastery Achieved!' : 'Passing Threshold Not Met (< 60%)'}</h3>
                                <p className="text-xs text-gray-400 mt-1 mb-4 max-w-sm mx-auto">
                                    Your average score is <span className="font-bold text-white">{Math.round(avgScore)}%</span>. 
                                    {avgScore >= 60 
                                        ? ' Excellent job! The next roadmap topic has been unlocked automatically.' 
                                        : ' You need at least 60% to unlock the next roadmap topic. Generate a fresh set of practice questions to attempt again!'}
                                </p>
                                <div className="flex flex-wrap items-center justify-center gap-3">
                                    {avgScore < 60 ? (
                                        <button 
                                            onClick={handleRegenerate} 
                                            disabled={regenerating} 
                                            className="text-xs bg-gradient-to-br from-amber-500 to-rose-600 hover:opacity-90 px-5 py-2.5 rounded-xl transition-all font-bold text-white shadow-lg flex items-center gap-1.5 cursor-pointer"
                                        >
                                            <RefreshCw size={12} className={regenerating ? 'animate-spin' : ''} />
                                            <span>{regenerating ? 'Generating Fresh Quiz...' : '🔄 Generate Fresh Practice Quiz Tasks'}</span>
                                        </button>
                                    ) : (
                                        <button onClick={() => navigate(-1)} className="text-xs bg-gradient-to-br from-emerald-500 to-teal-600 hover:opacity-90 px-5 py-2.5 rounded-xl transition-all font-bold text-white shadow-lg flex items-center gap-1.5">
                                            <span>🔓 Next Topic Unlocked — Back to Roadmap</span>
                                        </button>
                                    )}
                                    <button onClick={() => navigate(-1)} className="text-xs bg-white/5 hover:bg-white/10 px-5 py-2.5 rounded-xl transition-all font-bold text-gray-300">
                                        ← Back to Session Map
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="p-6 rounded-3xl border border-indigo-500/20 bg-indigo-950/10 text-center shadow-xl backdrop-blur-md">
                        <div className="text-3xl mb-2">⚡</div>
                        <h3 className="font-bold text-sm text-gray-200">{t('bt.practice.quiz.tasks')}</h3>
                        <p className="text-xs text-gray-400 mt-1 mb-4">No active practice tasks found for this topic yet. Generate dynamic questions to test your understanding.</p>
                        <button onClick={handleRegenerate} disabled={regenerating} className="text-xs bg-gradient-to-br from-indigo-500 to-purple-600 px-5 py-2.5 rounded-xl font-bold text-white hover:opacity-90 flex items-center gap-1.5 mx-auto">
                            <Sparkles size={13} />
                            <span>{regenerating ? 'Generating Questions...' : '✨ Generate Practice Quiz Tasks'}</span>
                        </button>
                    </div>
                )}
            </div>

            {/* 🤖 Slide-Over AI Tutor Chat Drawer (Text-Quoted Doubt Resolution) */}
            {showDoubtDrawer && (
                <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm transition-opacity">
                    <div className="w-full max-w-lg bg-[#080514] border-l border-indigo-500/30 h-full flex flex-col shadow-2xl animate-in slide-in-from-right duration-300">
                        {/* Drawer Header */}
                        <div className="p-4 border-b border-white/10 flex items-center justify-between bg-indigo-950/40">
                            <div className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-xl bg-purple-600/20 text-purple-400 border border-purple-500/30 flex items-center justify-center font-bold">
                                    🤖
                                </div>
                                <div>
                                    <h3 className="font-bold text-xs text-white">{t('bt.ai.tutor.doubt.resolution')}</h3>
                                    <p className="text-[10px] text-gray-400 font-medium">100% Zero-Mismatch Text Snippet Quoted Context</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setShowDoubtDrawer(false)}
                                className="p-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-all text-xs"
                            >
                                ✖
                            </button>
                        </div>

                        {/* Quoted Snippet Context Box */}
                        <div className="p-4 bg-indigo-950/20 border-b border-white/10 space-y-2">
                            <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest block">📌 Quoted Textbook Content Snippet:</span>
                            <div className="p-3 rounded-xl bg-black/60 border border-indigo-500/20 text-xs font-mono text-indigo-200 max-h-36 overflow-y-auto leading-relaxed whitespace-pre-wrap">
                                {quotedTextSnippet || '[No snippet selected]'}
                            </div>
                        </div>

                        {/* Chat History */}
                        <div className="flex-1 p-4 overflow-y-auto space-y-4 text-xs font-mono">
                            {doubtAnswers.length === 0 ? (
                                <div className="text-center py-12 text-gray-500 space-y-2">
                                    <MessageSquare className="mx-auto text-indigo-400 opacity-60" size={32} />
                                    <p className="font-semibold text-gray-400">{t('bt.ask.your.question.below.about.this.exact.snippet')}</p>
                                    <p className="text-[10px]">{t('bt.ai.will.provide.a.step.by.step.resolution.without.any.ocr.errors')}</p>
                                </div>
                            ) : (
                                doubtAnswers.map((msg, mIdx) => (
                                    <div key={mIdx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                                        <div className={`p-3.5 rounded-2xl max-w-[90%] text-xs leading-relaxed ${
                                            msg.role === 'user' 
                                                ? 'bg-indigo-600 text-white rounded-br-none shadow-md' 
                                                : 'bg-white/5 border border-white/10 text-gray-200 rounded-bl-none shadow-md'
                                        }`}>
                                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                                {msg.content}
                                            </ReactMarkdown>
                                        </div>
                                    </div>
                                ))
                            )}
                            {doubtLoading && (
                                <div className="flex items-center gap-2 text-indigo-400 text-xs font-bold py-2 animate-pulse">
                                    <Loader2 className="w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                                    <span>{t('bt.ai.tutor.is.analyzing.quoted.snippet')}</span>
                                </div>
                            )}
                        </div>

                        {/* Input Box */}
                        <form onSubmit={handleSendDoubtQuery} className="p-4 border-t border-white/10 bg-black/40 flex items-center gap-2">
                            <input
                                type="text"
                                value={studentDoubtQuery}
                                onChange={e => setStudentDoubtQuery(e.target.value)}
                                placeholder="Puchein: Is line ko simple Hindi/Gujarati me samjhao..."
                                className="flex-1 bg-zinc-900 border border-white/10 rounded-2xl px-4 py-2.5 text-xs text-white placeholder-gray-500 outline-none focus:border-indigo-500"
                            />
                            <button
                                type="submit"
                                disabled={doubtLoading || !studentDoubtQuery.trim()}
                                className="px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-2xl text-xs font-bold transition-all shadow-md cursor-pointer disabled:opacity-50"
                            >
                                Send 🚀
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

// Loader Fallback Helper
const Loader2 = ({ className, size }: { className?: string, size?: number }) => (
    <svg className={className} width={size || 24} height={size || 24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
);

const ChemistryLab: React.FC = () => {
    const [combined, setCombined] = useState(false);
    const [combining, setCombining] = useState(false);

    const triggerCombination = () => {
        setCombining(true);
        setTimeout(() => {
            setCombined(true);
            setCombining(false);
        }, 1500);
    };

    const resetLab = () => {
        setCombined(false);
        setCombining(false);
    };

    return (
        <div className="bg-[#05030b] border border-cyan-500/20 rounded-3xl p-5 shadow-xl relative overflow-hidden mt-6">
            <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/5 rounded-full blur-xl pointer-events-none" />
            <h3 className="text-xs font-black text-cyan-400 mb-4 uppercase tracking-wider flex items-center gap-2">
                🧪 Interactive Chemistry Lab: Synthesis of H₂O
            </h3>
            
            <div className="h-44 bg-black/40 border border-white/5 rounded-2xl relative flex items-center justify-center overflow-hidden mb-4 shadow-inner">
                {/* Scan line effect */}
                <div className="absolute inset-x-0 h-px bg-cyan-500/10 top-0 animate-[bounce_3s_infinite]" />

                {combined ? (
                    <div className="flex flex-col items-center animate-in zoom-in duration-500">
                        <div className="w-12 h-12 rounded-full bg-blue-500/20 border-2 border-blue-400 flex items-center justify-center text-blue-300 font-black text-xs shadow-[0_0_20px_rgba(59,130,246,0.5)]">
                            H₂O
                        </div>
                        <span className="text-[10px] font-black text-blue-400 mt-2 uppercase tracking-widest">Water Molecule Synthesized</span>
                    </div>
                ) : combining ? (
                    <div className="relative w-full h-full flex items-center justify-center">
                        {/* Flying atoms */}
                        <div className="absolute w-8 h-8 rounded-full bg-red-500/20 border border-red-500 flex items-center justify-center text-red-400 font-bold text-xs animate-[ping_1.5s_infinite]">O</div>
                        <div className="absolute w-6 h-6 rounded-full bg-blue-400/20 border border-blue-400 flex items-center justify-center text-blue-300 font-bold text-xs animate-[bounce_0.5s_infinite]" style={{ left: '20%' }}>H</div>
                        <div className="absolute w-6 h-6 rounded-full bg-blue-400/20 border border-blue-400 flex items-center justify-center text-blue-300 font-bold text-xs animate-[bounce_0.5s_infinite]" style={{ right: '20%' }}>H</div>
                        <span className="text-[10px] text-cyan-400 animate-pulse font-bold tracking-widest uppercase">Aligning Electron Shells...</span>
                    </div>
                ) : (
                    <div className="relative w-full h-full flex items-center justify-center gap-8">
                        {/* Separate Atoms */}
                        <div className="w-8 h-8 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-400 font-bold text-xs animate-pulse">O</div>
                        <span className="text-gray-600 font-bold">+</span>
                        <div className="w-6 h-6 rounded-full bg-blue-400/10 border border-blue-400/30 flex items-center justify-center text-blue-300 font-bold text-xs animate-bounce">H</div>
                        <div className="w-6 h-6 rounded-full bg-blue-400/10 border border-blue-400/30 flex items-center justify-center text-blue-300 font-bold text-xs animate-bounce" style={{ animationDelay: '0.2s' }}>H</div>
                    </div>
                )}
            </div>

            <div className="flex justify-between items-center">
                <span className="text-[10px] font-mono text-gray-500">Equation: 2H₂ + O₂ → 2H₂O</span>
                {combined ? (
                    <button onClick={resetLab} className="bg-white/5 hover:bg-white/10 text-white font-bold text-[10px] px-3.5 py-1.5 rounded-xl border border-white/5 transition-all">
                        Reset Lab
                    </button>
                ) : (
                    <button onClick={triggerCombination} disabled={combining} className="bg-gradient-to-r from-cyan-500 to-blue-600 hover:opacity-90 text-white font-black text-[10px] uppercase tracking-wider px-4 py-2 rounded-xl shadow-md transition-all active:scale-95 disabled:opacity-50">
                        {combining ? 'Combining...' : 'Synthesize Molecule'}
                    </button>
                )}
            </div>
        </div>
    );
};

const MathLab: React.FC = () => {
    const { t } = useI18n();
    const [slope, setSlope] = useState(1);
    const [intercept, setIntercept] = useState(0);

    return (
        <div className="bg-[#05030b] border border-indigo-500/20 rounded-3xl p-5 shadow-xl relative overflow-hidden mt-6">
            <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/5 rounded-full blur-xl pointer-events-none" />
            <h3 className="text-xs font-black text-indigo-400 mb-4 uppercase tracking-wider flex items-center gap-2">
                📐 Interactive Geometry: Linear Equation Grapher
            </h3>

            <div className="h-44 bg-black/40 border border-white/5 rounded-2xl relative flex items-center justify-center overflow-hidden mb-4 shadow-inner">
                {/* SVG coordinate plane */}
                <svg className="w-full h-full" viewBox="0 0 200 200">
                    {/* Grid lines */}
                    <line x1="0" y1="100" x2="200" y2="100" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5" />
                    <line x1="100" y1="0" x2="100" y2="200" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5" />
                    {[20, 40, 60, 80, 120, 140, 160, 180].map(val => (
                        <React.Fragment key={val}>
                            <line x1={val} y1="0" x2={val} y2="200" stroke="rgba(255,255,255,0.02)" strokeWidth="0.5" />
                            <line x1="0" y1={val} x2="200" y2={val} stroke="rgba(255,255,255,0.02)" strokeWidth="0.5" />
                        </React.Fragment>
                    ))}
                    
                    {/* Dynamic line y = mx + c */}
                    <line 
                        x1="0" 
                        y1={100 + (slope * 50) - (intercept * 10)} 
                        x2="200" 
                        y2={100 - (slope * 50) - (intercept * 10)} 
                        stroke="#6366f1" 
                        strokeWidth="2.5" 
                        className="transition-all duration-300"
                    />

                    {/* Intersection dot */}
                    <circle 
                        cx="100" 
                        cy={100 - (intercept * 10)} 
                        r="3.5" 
                        fill="#f43f5e" 
                        className="transition-all duration-300"
                    />
                </svg>
                
                <span className="absolute top-2 left-3 text-[10px] font-mono text-gray-500">{t('bt.cartesian.plane')}</span>
                <span className="absolute top-2 right-3 text-[10px] font-mono text-indigo-400 font-bold bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/20">
                    y = {slope}x {intercept >= 0 ? `+ ${intercept}` : `- ${Math.abs(intercept)}`}
                </span>
            </div>

            <div className="space-y-3">
                <div className="flex items-center gap-3">
                    <span className="text-[10px] font-bold text-gray-400 w-16 uppercase">{t('bt.slope.m')}</span>
                    <input 
                        type="range" 
                        min="-2" 
                        max="2" 
                        step="0.5" 
                        value={slope} 
                        onChange={e => setSlope(Number(e.target.value))}
                        className="flex-1 accent-indigo-500 h-1 bg-white/5 rounded-lg appearance-none cursor-pointer"
                    />
                </div>
                <div className="flex items-center gap-3">
                    <span className="text-[10px] font-bold text-gray-400 w-16 uppercase">{t('bt.intercept.c')}</span>
                    <input 
                        type="range" 
                        min="-5" 
                        max="5" 
                        step="1" 
                        value={intercept} 
                        onChange={e => setIntercept(Number(e.target.value))}
                        className="flex-1 accent-indigo-500 h-1 bg-white/5 rounded-lg appearance-none cursor-pointer"
                    />
                    <span className="text-[10px] font-mono font-bold text-indigo-300 w-6 text-right">{intercept}</span>
                </div>
            </div>
        </div>
    );
};

export default MinervaLearnPage;
