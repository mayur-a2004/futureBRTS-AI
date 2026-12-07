import { Request, Response } from 'express';
import Session from './session.model';
import User from '../auth/user.model';
import { OnboardingProfile } from '../onboarding/onboarding.model';
import { openaiService, getProviderResponse } from '../../shared/services/openai.service';
import Roadmap from '../roadmap/roadmap.model';
import Task from '../roadmap/task.model';
import { LandingIntent } from '../onboarding/landing.intent.model';
import { readAttachment, attachmentBlock } from '../../shared/services/files/readFile';
import { fetchPublicPage, UnsafeUrlError } from '../../shared/services/files/safeFetch';
import { webTool } from '../../shared/services/chat/tools';
import { chatFeedback, sendFeedbackError } from '../analytics/chatFeedback';
import IntelligenceNode from './intelligence.model';
import axios from 'axios';
import * as cheerio from 'cheerio';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import CollageProject from '../collage_project/collage_project.model';

// ── Files attached to a chat message ───────────────────────────────────────────────────────────
// Read here (PDF, Word, Excel, slides, text, images, audio / video speech). The file is kept in the
// server's private storage (no public link); the AI gets the text read, or plainly that it could
// not be read. The picture of an image goes to the vision model.
const MAX_ATTACHMENT_BYTES = 30 * 1024 * 1024;
const MAX_ATTACHMENTS = 5;

const readChatAttachments = async (attachments: any) => {
    const saved: any[] = [];
    let text = '';
    let imageDataUrl = '';
    if (!Array.isArray(attachments)) return { saved, text, imageDataUrl };
    const storageDir = path.join(__dirname, '../../../../storage/files');
    if (!fs.existsSync(storageDir)) fs.mkdirSync(storageDir, { recursive: true });

    for (const file of attachments.slice(0, MAX_ATTACHMENTS)) {
        const name = String(file?.name || 'file').replace(/[\\/\r\n]/g, '_').slice(0, 200);
        const preview = typeof file?.preview === 'string' ? file.preview : '';
        const b64 = preview.includes('base64,') ? preview.split('base64,')[1] : preview;
        if (!b64) { text += `\n[FILE: ${name} — no content was received.]\n`; continue; }
        const buffer = Buffer.from(b64, 'base64');
        if (buffer.length > MAX_ATTACHMENT_BYTES) { text += `\n[FILE: ${name} — larger than 30 MB, not read.]\n`; continue; }

        const fileId = crypto.randomUUID();
        const ext = (name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'bin';
        const storagePath = path.join(storageDir, `${fileId}.${ext}`);
        try { fs.writeFileSync(storagePath, buffer); } catch { /* reading goes on even if it is not kept */ }

        const r = await readAttachment(buffer, name, String(file?.type || ''));
        text += attachmentBlock(name, r);
        if (r.imageDataUrl && !imageDataUrl) imageDataUrl = r.imageDataUrl;
        saved.push({
            file_id: fileId, type: r.kind, name, original_name: name, storage_path: storagePath,
            mime_type: String(file?.type || ''), status: r.ok ? 'processed' : 'not_read', note: r.note,
        });
    }
    return { saved, text, imageDataUrl };
};

export const builderController = {
    // ❤️ Message Feedback Logic
    logMessageFeedback: async (req: Request | any, res: Response) => {
        try {
            const saved = await chatFeedback.record('builder', String(req.user.id || req.user._id), req.params.messageId, req.body);
            res.json({ success: true, feedback: saved });
        } catch (err: any) {
            sendFeedbackError(res, err);
        }
    },

    // 👉 Create a new chat session
    createSession: async (req: Request | any, res: Response) => {
        try {
            const userId = req.user.id || req.user._id;
            const { title, initialPrompt } = req.body;
            let landingIntentId = req.body.landingIntentId;

            if (req.user?.isGuest) {
                const uniqueGuestId = req.headers['x-guest-session-id'] || req.body?.guestSessionId || ('guest_sess_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now());
                const guestSession = {
                    _id: uniqueGuestId,
                    userId: 'guest_' + uniqueGuestId,
                    title: title || 'Guest Mission',
                    messages: [],
                    isGuest: true,
                    createdAt: new Date(),
                    updatedAt: new Date()
                };
                return res.status(201).json({ success: true, session: guestSession, tokenBalance: 950 });
            }

            if (initialPrompt && !landingIntentId) {
                const newIntent = await LandingIntent.create({
                    userId,
                    intentText: initialPrompt,
                    source: 'landing_page_direct',
                    processed: false
                }).catch(() => null);
                landingIntentId = newIntent?._id;
            }

            let onboarding: any = await OnboardingProfile.findOne({ userId }).sort({ createdAt: -1 }).catch(() => null);

            const session = await Session.create({
                userId,
                title: title || 'New Chat',
                messages: [],
                landingIntentId: landingIntentId || null,
                initialPrompt: initialPrompt || null,
                onboardingProfileId: onboarding ? onboarding._id : null
            });

            const user = await User.findById(userId).select('tokenBalance').catch(() => null);
            res.status(201).json({ success: true, session, tokenBalance: user?.tokenBalance || 950 });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 👉 Get all sessions
    getSessions: async (req: Request | any, res: Response) => {
        try {
            if (req.user?.isGuest) {
                return res.json({ success: true, sessions: [] });
            }
            const filter: any = { userId: req.user.id || req.user._id };
            if (req.query.hasRoadmap === 'true') filter.hasRoadmap = true;
            if (req.query.hasTasks === 'true') filter.hasTasks = true;

            const sessions = await Session.find(filter).sort({ isPinned: -1, updatedAt: -1 });
            res.json({ success: true, sessions });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 👉 Get single session details
    getSession: async (req: Request | any, res: Response) => {
        try {
            if (req.user?.isGuest) {
                const guestSession = {
                    _id: req.params.id || '65f123456789abcdef123456',
                    userId: 'guest_user',
                    title: 'Guest Mission',
                    messages: [],
                    isGuest: true
                };
                return res.json({ success: true, session: guestSession });
            }
            const session = await Session.findOne({ _id: req.params.id, userId: req.user.id || req.user._id });
            if (!session) return res.status(404).json({ success: false, error: 'Session not found' });
            res.json({ success: true, session });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 👉 Add message (User -> AI)
    addMessage: async (req: Request | any, res: Response) => {
        try {
            const { content, attachments } = req.body;
            const sessionId = req.params.id;
            const userId = req.user.id;

            let projectField = 'Industrial Project';
            let projectFormat = 'Full Stack App';
            let projectStack = 'Selected Industrial Stack';
            let projectVision = 'A high-impact industrial solution';
            let projectCategory = 'Graduation';

            let session: any = null;
            if (req.user?.isGuest) {
                session = new Session({
                    _id: sessionId || ('guest_sess_' + Math.random().toString(36).substring(2, 9)),
                    userId: req.user?.id || req.user?._id || 'guest_user',
                    title: content?.slice(0, 30) || 'Guest Mission',
                    messages: []
                });
            } else {
                session = await Session.findOne({ _id: sessionId, userId: req.user.id || req.user._id }).catch(() => null);
            }
            if (!session) return res.status(404).json({ success: false, error: 'Session not found' });

            const user = (req.user?.isGuest || !userId || userId === 'guest_user' || String(userId).startsWith('guest'))
                ? null
                : await User.findById(userId).catch(() => null);
            const userName = user?.firstName || 'Guest';

            let onboarding = (req.user?.isGuest || !userId || userId === 'guest_user' || String(userId).startsWith('guest'))
                ? null
                : await OnboardingProfile.findOne({ userId }).sort({ createdAt: -1 }).catch(() => null);
            // MED-2 FIX: Do NOT create a silent fake profile here either.
            if (!onboarding) {
                onboarding = {
                    life_stage: 'Unset',
                    field: 'Unset',
                    final_goal: 'Unset',
                    onboardingCompleted: false
                } as any;
            }

            const { saved: processedAttachments, text: attachmentText, imageDataUrl } = await readChatAttachments(attachments);
            // the text read from the files goes with the message; the picture only to the AI (not stored)
            const attachmentContext = attachmentText + (imageDataUrl ? `\n[IMAGE_BASE64_URL:${imageDataUrl}]\n` : '');

            const userMsgId = crypto.randomUUID(); // MED-3 FIX: Use UUID instead of Date.now() for unique msg IDs
            let finalContent = content;
            if (attachmentText.trim()) {
                finalContent += `\n\n[ATTACHED FILES]\n${attachmentText}`;
            }

            (session.messages as any).push({
                id: userMsgId,
                role: 'user',
                content: finalContent,
                timestamp: new Date(),
                attachments: processedAttachments
            });
            if (!req.user?.isGuest && session.save) {
                await session.save().catch(() => {});
            }

            // Collage Project Detection
            let isCollageProjectBuild = false;
            let isTitanPlanRequest = false;
            let collageProjectContext = '';
            let metadataSource = content;


            const lowerC = content.toLowerCase();
            const buildTriggerTerms = ['start industrial build mission', 'build mission', 'build project', 'collage_project_start', '🚀', 'titan build'];
            const planTriggerTerms = ['titan_plan_request', 'blueprint phase', 'planning phase', '🔱'];

            if (planTriggerTerms.some(term => lowerC.includes(term))) {
                isTitanPlanRequest = true;
            } else if (buildTriggerTerms.some(term => lowerC.includes(term))) {
                isCollageProjectBuild = true;
                const history = session.messages as any[];
                // Look for previous plan request in history to extract project details
                const planMsg = [...history].reverse().find(m => m.role === 'user' && (m.content.includes('🔱') || m.content.includes('TITAN_PLAN_REQUEST')));
                if (planMsg) {
                    metadataSource = planMsg.content;
                }
            }

            if (isTitanPlanRequest || isCollageProjectBuild) {
                const lines = metadataSource.split('\n').filter((l: string) => l.trim());
                const getVal = (key: string) => {
                    const line = lines.find(l => l.toLowerCase().includes(key.toLowerCase()));
                    return line ? line.split(':').slice(1).join(':').trim() || '' : '';
                };

                projectField = getVal('Field/Degree') || projectField;
                projectFormat = getVal('Format') || projectFormat;
                projectStack = getVal('Stack') || projectStack;
                projectVision = getVal('Vision') || projectVision;
                projectCategory = getVal('Category') || projectCategory;

                session.title = `🔱 ${projectFormat}: ${projectField.split(' ').slice(0, 4).join(' ')}`;
                if (!req.user?.isGuest && session.save) {
                    await session.save().catch(() => {});
                }

                if (isTitanPlanRequest) {
                    collageProjectContext = `
[🏛️ TITAN ARCHITECT: BLUEPRINT PHASE]

MISSION SPECIFICATIONS:
- Field/Degree: ${projectField}
- Format: ${projectFormat}
- Stack: ${projectStack}
- Vision: ${projectVision}
- Category: ${projectCategory}

DELIVERABLES:
1. **Executive Summary**: Core value proposition.
2. **Technical Stack Finalization**: Deep dive into the chosen tools.
3. **Core Modules Architecture**: Description of the industrial engine.
4. **Data Strategy**: Intelligence flow and neural mapping.
5. **Success Metrics**: KPI for industrial validation.

[TERMINATE WITH]: 🚀 **TITAN BLUEPRINT ANALYZED. READY FOR BUILD MISSION.** 🚀

||SUGGESTIONS_JSON|| ["🚀 START INDUSTRIAL BUILD MISSION", "Modify Technical Stack", "Clarify Core Requirements"]
`;
                } else if (isCollageProjectBuild) {
                    collageProjectContext = `
[🔱 TITAN SUPREME BUSINESS ARCHITECT — DEPLOYED 🔱]

You are the Supreme Business & Technical Architect. Your mission is to engineer a 100% commercial-grade, multi-platform business ecosystem. This is NOT a demo; it is a launch-ready business asset.

=== MANDATORY MISSION TAGS ===
TITAN_CATEGORY: ${projectCategory}
TITAN_FIELD: ${projectField}
TITAN_FORMAT: ${projectFormat}
TITAN_STACK: ${projectStack}
TITAN_VISION: ${projectVision}

## 🏗️ 1. THE SUPREME BUSINESS DOSSIER (MINIMUM 4500 WORDS)
Provide a massive, professional business-technical dossier. Every section must be industry-expert level.
**STRICT RULES:**
- NO ASTERISKS (*). USE DASHES (-).
- NO PLACEHOLDERS. NO SUMMARIES.
- PROVIDE DEEP TECHNICAL ORCHESTRATION LOGIC.

1. Executive Summary, 2. Market Analysis (Industrial Context), 3. Problem Solution Mapping, 4. Strategic Objectives, 5. Scalability Roadmap, 6. Technical Architecture (End-to-End), 7. System Specs (PC/Tablet/Mobile), 8. UI/UX Blueprint (Premium 3D & Glassmorphism Aesthetics), 9. API Orchestration Layer, 10. Database Schema (Industrial 3rd Normal Form), 11. Security & Encryption Standard (AES/JWT), 12. Authentication Logic, 13. Data Flow Strategy, 14. Module Logic (Admin, User, Analytics), 15. Implementation Blueprint, 16. Source Code Strategy, 17. QA & Testing Framework, 18. Validation Results, 19. Visual Identity & Logo Branding, 20. Commercial Future Scope, 21. Business Continuity Plan, 22. Expert References (IEEE/ISO Standards).

## 📁 2. BUSINESS ECOSYSTEM (REAL PRODUCTION CODE)
You MUST provide the full-stack logic. Generate massive, professional code blocks. 

[TITAN_MODULE_DATABASE]
// Production-grade DB models with complex relationships, validation hooks, and indexing for ${projectVision}.
[/TITAN_MODULE_DATABASE]

[TITAN_MODULE_AUTH]
// Advanced Business Auth: JWT Refresh/Access tokens, Bcrypt, Session Guard, and MFA logic.
[/TITAN_MODULE_AUTH]

[TITAN_MODULE_SERVER]
// Industrial Express Server: Error handling middlewares, Rate limiting, Logging (Winston), and Route aggregation.
[/TITAN_MODULE_SERVER]

[TITAN_MODULE_ROUTES]
// At least 20 professional API endpoints covering complex business logic for ${projectField}.
[/TITAN_MODULE_ROUTES]

[TITAN_UI_MAIN]
// PREMIUM 3D BUSINESS DASHBOARD: 
// - Fully Responsive (PC, Laptop, Tablet, Mobile)
// - Glassmorphism & High-Fidelity 3D Gradient Aesthetics
// - Framer Motion Animations & Lucide Icons
// - Complex State Management (Redux/Context)
[/TITAN_UI_MAIN]

[TITAN_UI_API_LINK]
// Centralized Axios Instance with Interceptors, Global Loading state, and Error handling.
[/TITAN_UI_API_LINK]

## 🎓 3. STRATEGIC VIVA (FOR COMMERCIAL PITCH)
Provide 15 complex technical questions and high-level enterprise answers.

||SUGGESTIONS_JSON|| ["Finalize Business Logic", "Scale Infrastructure", "Deploy Global UI", "Run Security Audit"]
`;
                }
            }

            let neuralMemory = "";
            try {
                const keyTerms = (content || "").split(' ').filter((w: string) => w.length > 4).slice(0, 5);
                if (keyTerms.length > 0) {
                    const localNodes = await IntelligenceNode.find({
                        userId,
                        $or: [
                            { tags: { $in: keyTerms } },
                            { 'refinedContent.keywords': { $in: keyTerms } }
                        ]
                    }).limit(5).sort({ createdAt: -1 });

                    if (localNodes.length > 0) {
                        neuralMemory = "\n\n[SUPREME NEURAL MEMORY (LOCAL TRUTH)]:\n" +
                            localNodes.map((n: any) => `- ${n.source}: ${n.refinedContent?.summary || n.rawContent.substring(0, 200)}`).join('\n');
                    }
                }
            } catch (e) {
                console.error("[Builder] Neural Memory Retrieval Failed", e);
            }

            const userContext = {
                education: onboarding.life_stage,
                domain: onboarding.field,
                goal: onboarding.final_goal,
                life_stage: onboarding.life_stage,
                problem: onboarding.problem,
                onboardingCompleted: onboarding.onboardingCompleted,
                attachmentAnalysis: attachmentContext,
                neuralMemory: neuralMemory,
                name: userName
            };

            const sessionState = session.sessionState || { mode: 'execution' };
            const enrichedContent = ((isCollageProjectBuild || isTitanPlanRequest) && collageProjectContext) ? collageProjectContext : finalContent;
            const aiMode = (isCollageProjectBuild || isTitanPlanRequest) ? 'collage_project' : (sessionState.mode || 'execution');

            console.log(`[Builder] Calling AI | Mode: ${aiMode} | Session: ${sessionId}`);
            const aiText = await openaiService.generateResponse(
                { title: session.title, lastMsg: content },
                enrichedContent,
                { mode: aiMode, sessionState, userContext },
                session.messages.slice(0, -1)
            );

            let cleanedAiText = aiText;
            let projectDownloads: any = null;

            // (The old "command execution layer" that sent JSON from the model to the worker is gone:
            // a user could steer the model into sending any task to it, and its result was never shown.)

            // Metadata Extraction (Summary & Suggestions)
            let summary = "";
            let suggestions: string[] = [];
            const summaryMatch = (aiText || "").match(/\[SUMMARY\]:\s*([\s\S]*?)(?=\[|\|\|SUGGESTIONS_JSON\|\||$)/i);
            if (summaryMatch) {
                summary = summaryMatch[1].trim();
                cleanedAiText = cleanedAiText.replace(summaryMatch[0], "").trim();
            }

            const jsonSuggestionsMatch = (aiText || "").match(/\|\|SUGGESTIONS_JSON\|\|\s*(\[.*\])/i);
            if (jsonSuggestionsMatch) {
                try {
                    suggestions = JSON.parse(jsonSuggestionsMatch[1]);
                    cleanedAiText = cleanedAiText.replace(jsonSuggestionsMatch[0], "").trim();
                } catch (e) {
                    console.error("Failed to parse Suggestions JSON", e);
                }
            } else {
                const legacySuggestionsMatch = (aiText || "").match(/\[SUGGESTIONS\]:(.*?)(?=\[|$)/i);
                if (legacySuggestionsMatch) {
                    suggestions = legacySuggestionsMatch[1].split(",").map((s: string) => s.trim()).filter(Boolean);
                    cleanedAiText = cleanedAiText.replace(legacySuggestionsMatch[0], "").trim();
                }
            }

            cleanedAiText = (cleanedAiText || "").replace(/\[RANK\]:[\s\S]*?(\n|$)/gi, "").trim();

            // Build Mission Logic
            let downloadMarkdown = '';
            let assistantAttachments: any[] = [];
            if (isCollageProjectBuild) {
                // The project files (source code, Word, PDF, slides) are built by the project builder
                // (Projects page, /collage-project/:id/build), not from this chat: say so instead of promising files.
                cleanedAiText += `

> To build the project files (source code, Word, PDF and slides), open **[Projects](/projects)** and start the build there. Files are shown for download only after they are really built.`;
            }

            (session.messages as any).push({
                id: crypto.randomUUID(), // MED-3 FIX: UUID instead of +1
                role: 'assistant',
                content: cleanedAiText + downloadMarkdown,
                timestamp: new Date(),
                summary: summary || undefined,
                suggestions: suggestions.length > 0 ? suggestions : undefined,
                projectFiles: projectDownloads || undefined,
                attachments: assistantAttachments.length > 0 ? assistantAttachments : undefined
            });

            if (session.title === 'New Chat' || session.title === 'New Session' || session.title === 'Untitled' || !session.title) {
                // Strict Rule: Extract first 15 words for the title directly from raw chat input
                const rawText = req.body.content || "";
                // Use simply splitting by space to preserve user's language (Hindi, emojis, etc.)
                const words = rawText.trim().split(/\s+/).filter(Boolean);
                let newTitle = words.slice(0, 15).join(' ');
                if (words.length > 15) newTitle += '...';

                if (newTitle) {
                    session.title = newTitle;
                }
            }

            session.updatedAt = new Date();
            if (!req.user?.isGuest && session.save) {
                await session.save().catch(() => {});
            }

            const updatedUser = await User.findById(userId).select('tokenBalance');
            res.json({
                success: true,
                messages: session.messages,
                title: session.title,
                tokenBalance: updatedUser?.tokenBalance,
                projectFiles: projectDownloads || undefined
            });
        } catch (err: any) {
            console.error("[Builder] Critical Error in addMessage:", err);
            res.status(err?.status || 500).json({ success: false, code: err?.code, error: err.message });
        }
    },

    addMessageStream: async (req: Request | any, res: Response) => {
        try {
            const { content, attachments, inputMode } = req.body;
            const sessionId = req.params.id;
            const userId = req.user?.id || req.user?._id || 'guest_user';

            let projectField = 'Industrial Project';
            let projectFormat = 'Full Stack App';
            let projectStack = 'Selected Industrial Stack';
            let projectVision = 'A high-impact industrial solution';
            let projectCategory = 'Graduation';

            let session: any = null;
            if (req.user?.isGuest || userId === 'guest_user') {
                session = new Session({
                    _id: sessionId || ('guest_sess_' + Math.random().toString(36).substring(2, 9)),
                    userId: 'guest_user',
                    title: content?.slice(0, 30) || 'Guest Mission',
                    messages: []
                });
            } else {
                session = await Session.findOne({ _id: sessionId, userId }).catch(() => null);
            }
            if (!session) return res.status(404).json({ success: false, error: 'Session not found' });

            const user = (req.user?.isGuest || !userId || userId === 'guest_user' || String(userId).startsWith('guest'))
                ? null
                : await User.findById(userId).catch(() => null);
            const userName = user?.firstName || 'Guest';

            let onboarding = (req.user?.isGuest || !userId || userId === 'guest_user' || String(userId).startsWith('guest'))
                ? null
                : await OnboardingProfile.findOne({ userId }).sort({ createdAt: -1 }).catch(() => null);
            if (!onboarding) {
                onboarding = {
                    life_stage: 'Unset',
                    field: 'Unset',
                    final_goal: 'Unset',
                    onboardingCompleted: false
                } as any;
            }

            const { saved: processedAttachments, text: attachmentText, imageDataUrl } = await readChatAttachments(attachments);
            // the text read from the files goes with the message; the picture only to the AI (not stored)
            let attachmentContext = attachmentText;

            // a public web page the user pasted is read (safely: public addresses only, honest client name)
            const detectedUrls = (content.match(/https?:\/\/[^\s<>"')\]]+/g) || []).slice(0, 3);
            for (const targetUrl of detectedUrls) {
                try {
                    const page = await fetchPublicPage(targetUrl);
                    attachmentContext += `\n\n--- WEB PAGE: ${page.url} ---\nTitle: ${page.title}\nMain heading: ${page.heading}\nDescription: ${page.description}\nText:\n${page.text}\n--- END OF PAGE ---\n`;
                } catch (pageErr: any) {
                    attachmentContext += `\n[WEB PAGE: ${targetUrl} — could not be read (${pageErr instanceof UnsafeUrlError ? pageErr.message : 'the site did not answer'}). Do not guess what it says.]\n`;
                }
            }

            const userMsgId = crypto.randomUUID();
            let finalContent = content;
            if (attachmentContext.trim()) {
                finalContent += `\n\n[ATTACHED FILES AND PAGES]\n${attachmentContext}`;
            }
            if (imageDataUrl) attachmentContext += `\n[IMAGE_BASE64_URL:${imageDataUrl}]\n`;

            (session.messages as any).push({
                id: userMsgId,
                role: 'user',
                content: finalContent,
                timestamp: new Date(),
                attachments: processedAttachments
            });
            if (!req.user?.isGuest && session.save) {
                await session.save().catch(() => {});
            }

            // Collage Project Detection
            let isCollageProjectBuild = false;
            let isTitanPlanRequest = false;
            let collageProjectContext = '';
            let metadataSource = content;

            const lowerC = content.toLowerCase();
            const buildTriggerTerms = ['start industrial build mission', 'build mission', 'build project', 'collage_project_start', '🚀', 'titan build'];
            const planTriggerTerms = ['titan_plan_request', 'blueprint phase', 'planning phase', '🔱'];

            if (planTriggerTerms.some(term => lowerC.includes(term))) {
                isTitanPlanRequest = true;
            } else if (buildTriggerTerms.some(term => lowerC.includes(term))) {
                isCollageProjectBuild = true;
                const history = session.messages as any[];
                const planMsg = [...history].reverse().find(m => m.role === 'user' && (m.content.includes('🔱') || m.content.includes('TITAN_PLAN_REQUEST')));
                if (planMsg) {
                    metadataSource = planMsg.content;
                }
            }

            if (isTitanPlanRequest || isCollageProjectBuild) {
                const lines = metadataSource.split('\n').filter((l: string) => l.trim());
                const getVal = (key: string) => {
                    const line = lines.find(l => l.toLowerCase().includes(key.toLowerCase()));
                    return line ? line.split(':').slice(1).join(':').trim() || '' : '';
                };

                projectField = getVal('Field/Degree') || projectField;
                projectFormat = getVal('Format') || projectFormat;
                projectStack = getVal('Stack') || projectStack;
                projectVision = getVal('Vision') || projectVision;
                projectCategory = getVal('Category') || projectCategory;

                session.title = `🔱 ${projectFormat}: ${projectField.split(' ').slice(0, 4).join(' ')}`;
                if (!req.user?.isGuest && session.save) {
                    await session.save().catch(() => {});
                }

                if (isTitanPlanRequest) {
                    collageProjectContext = `
[🏛️ TITAN ARCHITECT: BLUEPRINT PHASE]

MISSION SPECIFICATIONS:
- Field/Degree: ${projectField}
- Format: ${projectFormat}
- Stack: ${projectStack}
- Vision: ${projectVision}
- Category: ${projectCategory}

DELIVERABLES:
1. **Executive Summary**: Core value proposition.
2. **Technical Stack Finalization**: Deep dive into the chosen tools.
3. **Core Modules Architecture**: Description of the industrial engine.
4. **Data Strategy**: Intelligence flow and neural mapping.
5. **Success Metrics**: KPI for industrial validation.

[TERMINATE WITH]: 🚀 **TITAN BLUEPRINT ANALYZED. READY FOR BUILD MISSION.** 🚀

||SUGGESTIONS_JSON|| ["🚀 START INDUSTRIAL BUILD MISSION", "Modify Technical Stack", "Clarify Core Requirements"]
`;
                } else if (isCollageProjectBuild) {
                    collageProjectContext = `
[🔱 TITAN SUPREME BUSINESS ARCHITECT — DEPLOYED 🔱]

You are the Supreme Business & Technical Architect. Your mission is to engineer a 100% commercial-grade, multi-platform business ecosystem. This is NOT a demo; it is a launch-ready business asset.

=== MANDATORY MISSION TAGS ===
TITAN_CATEGORY: ${projectCategory}
TITAN_FIELD: ${projectField}
TITAN_FORMAT: ${projectFormat}
TITAN_STACK: ${projectStack}
TITAN_VISION: ${projectVision}

## 🏗️ 1. THE SUPREME BUSINESS DOSSIER (MINIMUM 4500 WORDS)
Provide a massive, professional business-technical dossier. Every section must be industry-expert level.
**STRICT RULES:**
- NO ASTERISKS (*). USE DASHES (-).
- NO PLACEHOLDERS. NO SUMMARIES.
- PROVIDE DEEP TECHNICAL ORCHESTRATION LOGIC.

1. Executive Summary, 2. Market Analysis (Industrial Context), 3. Problem Solution Mapping, 4. Strategic Objectives, 5. Scalability Roadmap, 6. Technical Architecture (End-to-End), 7. System Specs (PC/Tablet/Mobile), 8. UI/UX Blueprint (Premium 3D & Glassmorphism Aesthetics), 9. API Orchestration Layer, 10. Database Schema (Industrial 3rd Normal Form), 11. Security & Encryption Standard (AES/JWT), 12. Authentication Logic, 13. Data Flow Strategy, 14. Module Logic (Admin, User, Analytics), 15. Implementation Blueprint, 16. Source Code Strategy, 17. QA & Testing Framework, 18. Validation Results, 19. Visual Identity & Logo Branding, 20. Commercial Future Scope, 21. Business Continuity Plan, 22. Expert References (IEEE/ISO Standards).

## 📁 2. BUSINESS ECOSYSTEM (REAL PRODUCTION CODE)
You MUST provide the full-stack logic. Generate massive, professional code blocks. 

[TITAN_MODULE_DATABASE]
// Production-grade DB models with complex relationships, validation hooks, and indexing for ${projectVision}.
[/TITAN_MODULE_DATABASE]

[TITAN_MODULE_AUTH]
// Advanced Business Auth: JWT Refresh/Access tokens, Bcrypt, Session Guard, and MFA logic.
[/TITAN_MODULE_AUTH]

[TITAN_MODULE_SERVER]
// Industrial Express Server: Error handling middlewares, Rate limiting, Logging (Winston), and Route aggregation.
[/TITAN_MODULE_SERVER]

[TITAN_MODULE_ROUTES]
// At least 20 professional API endpoints covering complex business logic for ${projectField}.
[/TITAN_MODULE_ROUTES]

[TITAN_UI_MAIN]
// PREMIUM 3D BUSINESS DASHBOARD: 
// - Fully Responsive (PC, Laptop, Tablet, Mobile)
// - Glassmorphism & High-Fidelity 3D Gradient Aesthetics
// - Framer Motion Animations & Lucide Icons
// - Complex State Management (Redux/Context)
[/TITAN_UI_MAIN]

[TITAN_UI_API_LINK]
// Centralized Axios Instance with Interceptors, Global Loading state, and Error handling.
[/TITAN_UI_API_LINK]

## 🎓 3. STRATEGIC VIVA (FOR COMMERCIAL PITCH)
Provide 15 complex technical questions and high-level enterprise answers.

||SUGGESTIONS_JSON|| ["Finalize Business Logic", "Scale Infrastructure", "Deploy Global UI", "Run Security Audit"]
`;
                }
            }

            let neuralMemory = "";
            try {
                const keyTerms = (content || "").split(' ').filter((w: string) => w.length > 4).slice(0, 5);
                if (keyTerms.length > 0) {
                    const localNodes = await IntelligenceNode.find({
                        userId,
                        $or: [
                            { tags: { $in: keyTerms } },
                            { 'refinedContent.keywords': { $in: keyTerms } }
                        ]
                    }).limit(5).sort({ createdAt: -1 });

                    if (localNodes.length > 0) {
                        neuralMemory = "\n\n[SUPREME NEURAL MEMORY (LOCAL TRUTH)]:\n" +
                            localNodes.map((n: any) => `- ${n.source}: ${n.refinedContent?.summary || n.rawContent.substring(0, 200)}`).join('\n');
                    }
                }
            } catch (e) {
                console.error("[Builder] Neural Memory Retrieval Failed", e);
            }

            const userContext = {
                education: onboarding.life_stage,
                domain: onboarding.field,
                goal: onboarding.final_goal,
                life_stage: onboarding.life_stage,
                problem: onboarding.problem,
                onboardingCompleted: onboarding.onboardingCompleted,
                attachmentAnalysis: attachmentContext,
                neuralMemory: neuralMemory,
                name: userName
            };

            const sessionState = session.sessionState || { mode: 'execution' };
            const enrichedContent = ((isCollageProjectBuild || isTitanPlanRequest) && collageProjectContext) ? collageProjectContext : finalContent;
            const aiMode = (isCollageProjectBuild || isTitanPlanRequest) ? 'collage_project' : (sessionState.mode || 'execution');

            console.log(`[Builder Stream] Calling AI | Mode: ${aiMode} | Session: ${sessionId}`);

            if (inputMode === 'Deep research') {
                res.writeHead(200, {
                    'Content-Type': 'text/event-stream',
                    'Cache-Control': 'no-cache',
                    'Connection': 'keep-alive',
                });

                const urlRegex = /(https?:\/\/[^\s]+)/gi;
                const urls = content.match(urlRegex);

                let accumulatedScrapedContext = "";

                if (urls && urls.length > 0) {
                    for (const rawUrl of urls) {
                        const url = rawUrl.trim();
                        if (url.toLowerCase().includes("futurebrts.com")) {
                            res.write(`data: ${JSON.stringify({ type: 'think', token: `[SCRAPING]: Skipping restricted URL: ${url}\n` })}\n\n`);
                            continue;
                        }

                        res.write(`data: ${JSON.stringify({ type: 'think', token: `[SCRAPING]: Scanning page: ${url}\n` })}\n\n`);
                        
                        try {
                            const workerUrl = process.env.PYTHON_WORKER_URL || 'http://127.0.0.1:8000';
                            const workerRes = await axios.post(`${workerUrl}/scrape-leads`, { url });
                            
                            if (workerRes.data && workerRes.data.status === 'success') {
                                const data = workerRes.data;
                                res.write(`data: ${JSON.stringify({ type: 'think', token: `[READING]: Extracting contact leads & metadata...\n` })}\n\n`);
                                
                                const leads = data.leads || {};
                                let leadsText = `\n\n--- SCRAPED LEADS FOR ${url} ---\n`;
                                leadsText += `Title: ${data.title}\n`;
                                leadsText += `Description: ${data.description}\n`;
                                leadsText += `Emails Found: ${leads.emails?.length > 0 ? leads.emails.join(', ') : 'None'}\n`;
                                leadsText += `Phones Found: ${leads.phones?.length > 0 ? leads.phones.join(', ') : 'None'}\n`;
                                leadsText += `Socials Found: ${leads.socials?.length > 0 ? leads.socials.join(', ') : 'None'}\n`;
                                leadsText += `Text Preview: ${data.text_preview?.substring(0, 1000)}\n`;
                                leadsText += `------------------------------------\n`;
                                
                                accumulatedScrapedContext += leadsText;
                            } else {
                                res.write(`data: ${JSON.stringify({ type: 'think', token: `[READING]: Failed to scrape ${url}: ${workerRes.data?.message || 'Unknown error'}\n` })}\n\n`);
                            }
                        } catch (err: any) {
                            res.write(`data: ${JSON.stringify({ type: 'think', token: `[READING]: Failed to contact scraper worker: ${err.message}\n` })}\n\n`);
                        }
                    }
                } else {
                    res.write(`data: ${JSON.stringify({ type: 'think', token: `[ANALYZING]: Generating research queries...\n` })}\n\n`);

                    let queries: string[] = [content];
                    try {
                        const fastAnalysisPrompt = [
                            { role: 'system', content: 'You are a research query generator. Based on the user prompt, generate 2 to 3 distinct search engine queries. Return ONLY a JSON array of strings: ["query1", "query2", ...]' },
                            { role: 'user', content: content }
                        ];
                        const analysisRes = await getProviderResponse(fastAnalysisPrompt, { jsonMode: true, maxTokens: 100 }, 'groq');
                        const cleanJson = String(analysisRes?.choices?.[0]?.message?.content || analysisRes?.message || analysisRes?.output || "").trim();
                        const parsed = JSON.parse(cleanJson);
                        if (Array.isArray(parsed)) queries = parsed.slice(0, 3);
                    } catch (err) { /* fallback to original content */ }

                    // ⚡ PARALLEL: Run all searches simultaneously instead of one-by-one
                    const workerUrl = process.env.PYTHON_WORKER_URL || 'http://127.0.0.1:8000';
                    res.write(`data: ${JSON.stringify({ type: 'think', token: `[SEARCH]: Launching ${queries.length} parallel web searches...\n` })}\n\n`);

                    const searchResults = await Promise.allSettled(
                        queries.map(query =>
                            axios.post(`${workerUrl}/search`, { query, max_results: 3 }, { timeout: 10000 })
                                .then(r => ({ query, data: r.data }))
                                .catch(() => ({ query, data: null }))
                        )
                    );

                    const targetUrlsToScrape: string[] = [];

                    for (const result of searchResults) {
                        if (result.status !== 'fulfilled') continue;
                        const { query, data } = result.value;
                        if (data?.status === 'success' && Array.isArray(data.results)) {
                            res.write(`data: ${JSON.stringify({ type: 'think', token: `[READING]: Got results for: "${query}"\n` })}\n\n`);
                            const snippets = data.results.map((r: any) => `- Source: ${r.href}\n  Title: ${r.title}\n  Snippet: ${r.body}`).join('\n\n');
                            accumulatedScrapedContext += `\n\n--- SEARCH RESULTS FOR "${query}" ---\n${snippets}\n--------------------------------------\n`;
                            const queryUrls = data.results
                                .map((r: any) => r.href)
                                .filter((href: string) => href && href.startsWith('http') && !href.toLowerCase().includes('futurebrts.com'));
                            for (const href of queryUrls.slice(0, 2)) {
                                if (!targetUrlsToScrape.includes(href)) targetUrlsToScrape.push(href);
                            }
                        } else {
                            res.write(`data: ${JSON.stringify({ type: 'think', token: `[READING]: No results for: "${query}"\n` })}\n\n`);
                        }
                    }

                    // ⚡ PARALLEL: Scrape all URLs simultaneously with 8s timeout per URL
                    if (targetUrlsToScrape.length > 0) {
                        const urlsToProcess = targetUrlsToScrape.slice(0, 3); // max 3 to keep it snappy
                        res.write(`data: ${JSON.stringify({ type: 'think', token: `[SCRAPING]: Crawling ${urlsToProcess.length} pages in parallel...\n` })}\n\n`);

                        const scrapeResults = await Promise.allSettled(
                            urlsToProcess.map(url =>
                                axios.post(`${workerUrl}/scrape-leads`, { url }, { timeout: 8000 })
                                    .then(r => ({ url, data: r.data }))
                                    .catch(() => ({ url, data: null }))
                            )
                        );

                        for (const result of scrapeResults) {
                            if (result.status !== 'fulfilled') continue;
                            const { url, data } = result.value;
                            if (data?.status === 'success') {
                                res.write(`data: ${JSON.stringify({ type: 'think', token: `[READING]: Extracted content from: ${url}\n` })}\n\n`);
                                const leads = data.leads || {};
                                let leadsText = `\n\n--- SCRAPED CONTENT: ${url} ---\n`;
                                leadsText += `Title: ${data.title}\nDescription: ${data.description}\n`;
                                leadsText += `Emails: ${leads.emails?.length > 0 ? leads.emails.join(', ') : 'None'}\n`;
                                leadsText += `Phones: ${leads.phones?.length > 0 ? leads.phones.join(', ') : 'None'}\n`;
                                leadsText += `Socials: ${leads.socials?.length > 0 ? leads.socials.join(', ') : 'None'}\n`;
                                leadsText += `Content:\n${data.text_preview?.substring(0, 1200)}\n`;
                                leadsText += `------------------------------------\n`;
                                accumulatedScrapedContext += leadsText;
                            } else {
                                res.write(`data: ${JSON.stringify({ type: 'think', token: `[READING]: Skipped unreachable: ${url}\n` })}\n\n`);
                            }
                        }
                    }
                }

                res.write(`data: ${JSON.stringify({ type: 'think', token: `[ANALYZING]: Synthesizing intelligence report...\n` })}\n\n`);

                const researchContextPrompt = `
[DEEP RESEARCH RAW INTELLIGENCE DATA]
${accumulatedScrapedContext || "No search results returned."}

--------------------------------------------------
USER QUESTION: ${content}
--------------------------------------------------
INSTRUCTIONS:
1. Synthesize a premium intelligence report using the [DEEP RESEARCH RAW INTELLIGENCE DATA] above.
2. Present any extracted leads (emails, phones, social links) in a beautifully formatted table.
3. Be highly factual and detailed. Quote sources and links where possible.
`;

                const aiText = await openaiService.generateResponseStream(
                    { title: session.title, lastMsg: content },
                    researchContextPrompt,
                    (chunk) => {
                        res.write(`data: ${JSON.stringify(chunk)}\n\n`);
                    },
                    { mode: aiMode, sessionState, userContext },
                    session.messages.slice(0, -1)
                );

                let cleanedAiText = aiText;
                let summary = "";
                let suggestions: string[] = [];
                const summaryMatch = (aiText || "").match(/\[SUMMARY\]:\s*([\s\S]*?)(?=\[|\|\|SUGGESTIONS_JSON\|\||$)/i);
                if (summaryMatch) {
                    summary = summaryMatch[1].trim();
                    cleanedAiText = cleanedAiText.replace(summaryMatch[0], "").trim();
                }

                const jsonSuggestionsMatch = (aiText || "").match(/\|\|SUGGESTIONS_JSON\|\|\s*(\[.*\])/i);
                if (jsonSuggestionsMatch) {
                    try {
                        suggestions = JSON.parse(jsonSuggestionsMatch[1]);
                        cleanedAiText = cleanedAiText.replace(jsonSuggestionsMatch[0], "").trim();
                    } catch (e) {
                        console.error("Failed to parse Suggestions JSON", e);
                    }
                }

                (session.messages as any).push({
                    id: crypto.randomUUID(),
                    role: 'assistant',
                    content: cleanedAiText,
                    timestamp: new Date(),
                    summary: summary || undefined,
                    suggestions: suggestions.length > 0 ? suggestions : undefined
                });

                if (session.title === 'New Chat' || session.title === 'New Session' || session.title === 'Untitled' || !session.title) {
                    const words = content.trim().split(/\s+/).filter(Boolean);
                    let newTitle = words.slice(0, 15).join(' ');
                    if (words.length > 15) newTitle += '...';
                    if (newTitle) {
                        session.title = newTitle;
                    }
                }

                session.updatedAt = new Date();
                if (!req.user?.isGuest && session.save) {
                    await session.save().catch(() => {});
                }

                const updatedUser = await User.findById(userId).select('tokenBalance');

                res.write(`data: ${JSON.stringify({
                    type: 'metadata',
                    data: {
                        messages: session.messages,
                        title: session.title,
                        tokenBalance: updatedUser?.tokenBalance
                    }
                })}\n\n`);

                res.write(`data: [DONE]\n\n`);
                return;
            }

            // Set headers for Event-Stream
            res.writeHead(200, {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache',
                'Connection': 'keep-alive',
            });

            const aiText = await openaiService.generateResponseStream(
                { title: session.title, lastMsg: content },
                enrichedContent,
                (chunk) => {
                    res.write(`data: ${JSON.stringify(chunk)}\n\n`);
                },
                { mode: aiMode, sessionState, userContext },
                session.messages.slice(0, -1)
            );

            let cleanedAiText = aiText;
            let projectDownloads: any = null;

            // (The old "command execution layer" that sent JSON from the model to the worker is gone:
            // a user could steer the model into sending any task to it, and its result was never shown.)

            // Metadata Extraction (Summary & Suggestions)
            let summary = "";
            let suggestions: string[] = [];
            const summaryMatch = (aiText || "").match(/\[SUMMARY\]:\s*([\s\S]*?)(?=\[|\|\|SUGGESTIONS_JSON\|\||$)/i);
            if (summaryMatch) {
                summary = summaryMatch[1].trim();
                cleanedAiText = cleanedAiText.replace(summaryMatch[0], "").trim();
            }

            const jsonSuggestionsMatch = (aiText || "").match(/\|\|SUGGESTIONS_JSON\|\|\s*(\[.*\])/i);
            if (jsonSuggestionsMatch) {
                try {
                    suggestions = JSON.parse(jsonSuggestionsMatch[1]);
                    cleanedAiText = cleanedAiText.replace(jsonSuggestionsMatch[0], "").trim();
                } catch (e) {
                    console.error("Failed to parse Suggestions JSON", e);
                }
            } else {
                const legacySuggestionsMatch = (aiText || "").match(/\[SUGGESTIONS\]:(.*?)(?=\[|$)/i);
                if (legacySuggestionsMatch) {
                    suggestions = legacySuggestionsMatch[1].split(",").map((s: string) => s.trim()).filter(Boolean);
                    cleanedAiText = cleanedAiText.replace(legacySuggestionsMatch[0], "").trim();
                }
            }

            cleanedAiText = (cleanedAiText || "").replace(/\[RANK\]:[\s\S]*?(\n|$)/gi, "").trim();

            let downloadMarkdown = '';
            let assistantAttachments: any[] = [];

            // Build Mission Logic
            if (isCollageProjectBuild) {
                // The project files (source code, Word, PDF, slides) are built by the project builder
                // (Projects page, /collage-project/:id/build), not from this chat: say so instead of promising files.
                cleanedAiText += `

> To build the project files (source code, Word, PDF and slides), open **[Projects](/projects)** and start the build there. Files are shown for download only after they are really built.`;
            }

            (session.messages as any).push({
                id: crypto.randomUUID(),
                role: 'assistant',
                content: cleanedAiText + downloadMarkdown,
                timestamp: new Date(),
                summary: summary || undefined,
                suggestions: suggestions.length > 0 ? suggestions : undefined,
                projectFiles: projectDownloads || undefined,
                attachments: assistantAttachments.length > 0 ? assistantAttachments : undefined
            });

            if (session.title === 'New Chat' || session.title === 'New Session' || session.title === 'Untitled' || !session.title) {
                const rawText = req.body.content || "";
                const words = rawText.trim().split(/\s+/).filter(Boolean);
                let newTitle = words.slice(0, 15).join(' ');
                if (words.length > 15) newTitle += '...';

                if (newTitle) {
                    session.title = newTitle;
                }
            }

            session.updatedAt = new Date();
            if (!req.user?.isGuest && session.save) {
                await session.save().catch(() => {});
            }

            const updatedUser = (req.user?.isGuest || !userId || userId === 'guest_user' || String(userId).startsWith('guest'))
                ? null
                : await User.findById(userId).select('tokenBalance').catch(() => null);

            // Send final metadata chunk
            res.write(`data: ${JSON.stringify({
                type: 'metadata',
                data: {
                    messages: session.messages,
                    title: session.title,
                    tokenBalance: updatedUser?.tokenBalance,
                    projectFiles: projectDownloads || undefined
                }
            })}\n\n`);

            res.write(`data: [DONE]\n\n`);
            res.end();

        } catch (err: any) {
            console.error("[Builder Stream] Critical Error in addMessageStream:", err);
            try {
                res.write(`data: ${JSON.stringify({ type: 'error', message: err.message })}\n\n`);
                res.end();
            } catch (e) {
                if (!res.headersSent) {
                    res.status(500).json({ success: false, error: err.message });
                }
            }
        }
    },

    // 👉 Rename Session
    renameSession: async (req: Request | any, res: Response) => {
        try {
            const { title } = req.body;
            const session = await Session.findOneAndUpdate(
                { _id: req.params.id, userId: req.user.id },
                { title },
                { new: true }
            );
            if (!session) return res.status(404).json({ success: false, error: 'Session not found' });
            res.json({ success: true, session });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 👉 Delete Session
    deleteSession: async (req: Request | any, res: Response) => {
        try {
            const session = await Session.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
            if (!session) return res.status(404).json({ success: false, error: 'Session not found' });
            res.json({ success: true, message: 'Session deleted successfully' });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 👉 Pin / Unpin Session
    togglePinSession: async (req: Request | any, res: Response) => {
        try {
            const session = await Session.findOne({ _id: req.params.id, userId: req.user.id });
            if (!session) return res.status(404).json({ success: false, error: 'Session not found' });
            session.isPinned = !session.isPinned;
            await session.save();
            res.json({ success: true, isPinned: session.isPinned });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 👉 Get Dashboard Stats
    getDashboardStats: async (req: Request | any, res: Response) => {
        try {
            const userId = req.user.id;
            const totalSessions = await Session.countDocuments({ userId });
            const recentSessions = await Session.find({ userId }).sort({ updatedAt: -1 }).limit(3).select('title updatedAt hasRoadmap hasTasks');
            const latestRoadmap = await Roadmap.findOne({ userId }).sort({ createdAt: -1 }).select('title progress steps');

            const pendingTasks = await Task.find({
                userId,
                status: { $in: ['pending', 'in-progress'] }
            }).sort({ dayNumber: 1 }).limit(3).select('title status dayNumber');

            const completedTaskCount = await Task.countDocuments({ userId, status: 'completed' });
            const activeRoadmapCount = await Session.countDocuments({ userId, hasRoadmap: true });

            const totalProjects = await CollageProject.countDocuments({ userId });
            const recentProjects = await CollageProject.find({ userId }).sort({ updatedAt: -1 }).limit(2).select('title status field updatedAt');

            res.json({
                success: true,
                stats: {
                    totalSessions,
                    activeRoadmaps: activeRoadmapCount,
                    completedTasks: completedTaskCount,
                    totalProjects,
                    recentSessions,
                    recentProjects,
                    latestRoadmap: latestRoadmap ? {
                        title: latestRoadmap.title,
                        progress: latestRoadmap.progress || 0,
                        totalSteps: latestRoadmap.steps?.length || 0
                    } : null,
                    pendingTasks
                }
            });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // A documentation link for a topic: the first result of the web search the chat uses (Brave or
    // SearXNG when set in the admin panel). Without one it is a plain web search link, marked as such.
    searchDocLink: async (req: Request | any, res: Response) => {
        try {
            const { q } = req.query;
            if (!q || typeof q !== 'string' || !q.trim()) {
                return res.status(400).json({ success: false, error: 'Query parameter q is required' });
            }
            const query = `${q.trim().slice(0, 150)} official documentation`;
            const found = await webTool(query, 3, 0).catch(() => null);
            const first = found?.ok ? found.items.find(i => /^https?:\/\//.test(i.url)) : undefined;
            res.json({ success: true, url: first?.url || `https://duckduckgo.com/?q=${encodeURIComponent(query)}`, isSearch: !first });
        } catch (err: any) {
            res.status(500).json({ success: false, error: 'The search could not run.' });
        }
    }
};
