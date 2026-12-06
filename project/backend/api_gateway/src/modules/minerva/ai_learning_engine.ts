/**
 * Minerva's answer engine.
 *
 * One chat core (shared/services/chat) answers every question: a small model decides what kind of
 * question it is (a study topic, news, a price, small talk…) and which free sources to read; the
 * teacher prompt adapts to what is really known about the learner (class/board from the profile
 * or the school; nothing is assumed for a direct user); figures, links and citations are checked
 * before the answer is shown.
 *
 * The old engine made 3–5 AI calls per question (analysis, plan, explanation, 3D scoring) plus
 * canned "verified" cards for TV, shopping, maps and government portals. On the free tier
 * (~8,000 tokens a minute per model) those calls failed or cut each other off.
 */
import { answerChat, isChatUnavailable } from '../../shared/services/chat';
import { youtubeTool } from '../../shared/services/chat/tools';
import { AiUnavailableError } from '../../shared/services/openai.service';

const LAB_SUBJECTS = ['biology', 'chemistry', 'physics', 'mathematics', 'statistics', 'accounting', 'geography', 'economics'];

const labSubject = (subject: string): string => {
    const s = String(subject || '').toLowerCase();
    if (/bio|anatomy|botany|zoology/.test(s)) return 'biology';
    if (/chem/.test(s)) return 'chemistry';
    if (/phys|astronom/.test(s)) return 'physics';
    if (/math|algebra|geometry|calculus|trigonometr|arithmetic/.test(s)) return 'mathematics';
    if (/statist|probabilit/.test(s)) return 'statistics';
    if (/account/.test(s)) return 'accounting';
    if (/geograph/.test(s)) return 'geography';
    if (/econom/.test(s)) return 'economics';
    return LAB_SUBJECTS.includes(s) ? s : 'general';
};

const plainText = (md: string) => md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\|\|SUGGESTIONS_JSON\|\|[\s\S]*$/, '')
    .replace(/\[(\d+)\]/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#*_>`|]/g, ' ')
    .replace(/---+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** True for "hi", "thanks", "ok" and the like (kept for other callers). */
export const isCasualGreeting = (msg: string): boolean => {
    const clean = String(msg || '').trim().toLowerCase().replace(/[\s!?.,;:]+$/, '').trim();
    return /^(hi+|hello+|hey+|hlo|namaste|good (morning|afternoon|evening|night)|how are you|how r u|kese ho|kaise ho|thank ?you|thanks?|thx|dhanyawad|shukriya|ok|okay|done|got it|noted|alright|perfect|understood|bye|goodbye|see you|tata)$/i.test(clean);
};

export const executeProductionLearningEngine = async (
    message: string,
    studentProfile: any,
    chatHistory: any[],
    _deep_study?: boolean,
    forceLab?: boolean,
    rawQuery?: string,
    imageBase64?: string | null,
    imageMimeType?: string | null
): Promise<{
    intent: any;
    reply: string;
    lab_config: any | null;
    suggestions: string[];
}> => {
    const p = studentProfile || {};
    // the question itself routes the answer; an uploaded file's text goes along as the attachment
    const question = String(rawQuery || message || '').trim();
    const attachmentText = rawQuery && message && message !== rawQuery ? message : '';
    const history = (chatHistory || []).map((m: any) => ({
        role: m.role === 'student' || m.role === 'user' ? 'user' : 'assistant',
        content: String(m.content || ''),
    }));

    let out;
    try {
        out = await answerChat({
            surface: 'minerva',
            message: question || (imageBase64 ? 'Explain this image step by step.' : ''),
            history,
            profile: {
                name: p.firstName || p.studentName || p.name || '',
                isGuest: Boolean(p.isGuest),
                grade: p.grade_level || p.standard || '',
                board: p.board || '',
                school: p.school_name || p.schoolName || '',
                examGoal: p.target_exam || p.exam_goal || '',
                preferredLanguage: p.language_preference || '',
            },
            attachmentText,
            imageDataUrl: imageBase64 && imageMimeType ? `data:${imageMimeType};base64,${imageBase64}` : undefined,
        });
    } catch (e: any) {
        if (e instanceof AiUnavailableError) throw e;
        if (isChatUnavailable(e)) throw new AiUnavailableError(e.message);
        throw new AiUnavailableError();
    }

    const plan = out.plan;
    const isStudy = plan.mode === 'teacher' && !!plan.topic;
    let reply = out.body;

    // a real video for a study topic (the title and link YouTube gave; nothing made up)
    if (isStudy && !out.sources.some(s => /youtube\.com\/watch/.test(s.url))) {
        const level = p.grade_level ? ` class ${p.grade_level}` : '';
        const yt = await youtubeTool(`${plan.topic}${level} explained`, 1).catch(() => null);
        if (yt?.ok && yt.items[0]) reply += `\n\n🎥 **Video:** [${yt.items[0].title.replace(/[[\]]/g, '')}](${yt.items[0].url})${yt.items[0].source ? ` — ${yt.items[0].source}` : ''}`;
    }

    const subject = labSubject(plan.subject);
    const lab_config = (isStudy && (subject !== 'general' || forceLab)) ? {
        subject,
        topic: plan.topic.slice(0, 60),
        grade_level: p.grade_level || '',
        board: p.board || '',
        sensitivity_level: 0,
        content_layers: ['text', 'voice', 'youtube', 'sketchfab'],
        diagram_type: 'biology_general_diagram',
        mermaid_schema: null,
        three_js_config: null,
        sketchfab_model_id: null,
        sketchfab_viewer_url: null,
        sketchfab_thumbnail: null,
        interactive_config: null,
        sketchfab_hint: plan.topic,               // the 3D lab searches Sketchfab with this itself
        youtube_query: `${plan.topic}${p.grade_level ? ` class ${p.grade_level}` : ''} explained`,
        voice_script: plainText(out.body).slice(0, 1200),
        auto_open: true,
        sandbox_config: null,
    } : null;

    return {
        intent: {
            intent: plan.mode === 'teacher' ? 'learn_topic' : plan.mode,
            subject: plan.subject || (plan.mode === 'teacher' ? 'General' : ''),
            topic: plan.topic,
            confidence: plan.source === 'model' ? 0.9 : 0.6,
        },
        reply,
        lab_config,
        suggestions: out.suggestions,
    };
};
