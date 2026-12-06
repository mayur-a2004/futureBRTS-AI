import { Request, Response } from 'express';
import Session from './session.model';
import User from '../auth/user.model';
import { OnboardingProfile } from '../onboarding/onboarding.model';
import { openaiService, getProviderResponse } from '../../shared/services/openai.service';
import Roadmap from '../roadmap/roadmap.model';
import Task from '../roadmap/task.model';
import { LandingIntent } from '../onboarding/landing.intent.model';
import { pythonService } from '../../shared/services/python.service';
import { analyticsService } from '../analytics/analytics.service';
import IntelligenceNode from './intelligence.model';
import axios from 'axios';
import * as cheerio from 'cheerio';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import CollageProject from '../collage_project/collage_project.model';

export const builderController = {
    // ❤️ Message Feedback Logic
    logMessageFeedback: async (req: Request | any, res: Response) => {
        try {
            const { type, sessionId } = req.body;
            const { messageId } = req.params;
            const userId = req.user.id;

            await analyticsService.logFeedback({
                userId,
                sessionId,
                messageId,
                type
            });

            res.json({ success: true, message: 'Feedback logged successfully' });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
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

            const processedAttachments: any[] = [];
            let attachmentContext = "";
            const storageDir = path.join(__dirname, '../../../../storage/files');
            if (!fs.existsSync(storageDir)) {
                fs.mkdirSync(storageDir, { recursive: true });
            }

            if (attachments && Array.isArray(attachments)) {
                for (const file of attachments) {
                    try {
                        const fileId = crypto.randomUUID();
                        const extension = file.name.split('.').pop() || 'bin';
                        const fileName = `${fileId}.${extension}`;
                        const filePath = path.join(storageDir, fileName);

                        let bufferData = '';
                        if (file.preview && typeof file.preview === 'string' && file.preview.includes('base64,')) {
                            bufferData = file.preview.split('base64,')[1];
                        } else {
                            bufferData = file.preview || '';
                        }

                        if (bufferData) {
                            fs.writeFileSync(filePath, Buffer.from(bufferData, 'base64'));
                            const analysis = await pythonService.processAttachment(filePath, file.type, file.name, content);

                            let status = 'uploaded';
                            if (analysis.status === 'SUCCESS') {
                                status = 'processed';
                                const summary = analysis.summary || "Processed successfully.";
                                const fullText = analysis.extracted_text || "";
                                attachmentContext += `\n\n--- FILE ANALYSIS (${file.name}) ---\nSummary: ${summary}\nExtracted Content (Snippet): ${fullText.substring(0, 2000)}\n-----------------------------------\n`;
                            } else {
                                status = 'failed';
                                attachmentContext += `\n\n[System]: Failed to process file ${file.name}. Reason: ${analysis.reason}`;
                            }

                            processedAttachments.push({
                                file_id: fileId,
                                type: file.type.split('/')[0],
                                original_name: file.name,
                                storage_path: filePath,
                                mime_type: file.type,
                                status: status,
                                preview: undefined // MED-8 FIX: Never write full base64 strings to DB (16MB BSON limit bypass)
                            });
                        }
                    } catch (e: any) {
                        console.error("Failed to save/process attachment", e);
                        attachmentContext += `\n[System]: Error uploading ${file.name}: ${e.message}`;
                    }
                }
            }

            const userMsgId = crypto.randomUUID(); // MED-3 FIX: Use UUID instead of Date.now() for unique msg IDs
            let finalContent = content;
            if (attachmentContext && attachmentContext.length > 5) {
                finalContent += `\n\n[SYSTEM: ATTACHMENT PROCESSED]\n${attachmentContext}`;
            }

            // Command Interception
            const lowerContent = content.toLowerCase();
            if ((lowerContent.includes("create") || lowerContent.includes("generate")) && (lowerContent.includes("pdf") || lowerContent.includes("document"))) {
                try {
                    const workerUrl = process.env.PYTHON_WORKER_URL || 'http://127.0.0.1:8000';
                    const workerRes = await axios.post(`${workerUrl}/execute`, {
                        job_id: crypto.randomUUID(),
                        prompt: content,
                        command: content
                    }, { timeout: 60000 });

                    if (workerRes.data && workerRes.data.status === 'completed') {
                        const result = workerRes.data.result;
                        finalContent += `\n\n[SYSTEM: GENERATION SUCCESS]\nGenerated File: ${result.file_path}\nDownload Link: ${result.download_url}\nINSTRUCTION: Present the download_url to the user.`;
                    }
                } catch (genErr: any) {
                    console.error("[Builder] Generation Dispatch Failed:", genErr.message);
                }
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

            // Command Execution Layer
            try {
                const cleanJson = (aiText || "").trim().replace(/```json/g, '').replace(/```/g, '');
                if (cleanJson.startsWith('{') && cleanJson.endsWith('}')) {
                    const commandObj = JSON.parse(cleanJson);
                    if (commandObj.task && commandObj.action) {
                        const workerUrl = process.env.PYTHON_WORKER_URL || 'http://127.0.0.1:8000';
                        const workerRes = await axios.post(`${workerUrl}/execute`, {
                            job_id: `cmd-${Date.now()}`,
                            command: JSON.stringify(commandObj),
                            prompt: content,
                            metadata: { ...commandObj.params, task: commandObj.task, action: commandObj.action }
                        }, { timeout: 120000 });

                        if (workerRes.data && workerRes.data.status === 'completed') {
                            const resultMeta = workerRes.data.result || {};
                            if (resultMeta.download_url) {
                                cleanedAiText = `✅ **Task Completed: ${commandObj.task}**\n\n📂 **[Download File](${resultMeta.download_url})**`;
                            } else {
                                cleanedAiText = workerRes.data.extracted_text || "✅ Task Completed successfully.";
                            }
                        }
                    }
                }
            } catch (err) {
                // Not a command or parsing failed
            }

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
                try {
                    console.log("[Builder] 🚀 Initiating Titan Build Mission with Metadata Harvesting...");
                    const workerUrl = process.env.PYTHON_WORKER_URL || 'http://127.0.0.1:8000';

                    const getTag = (key: string) => {
                        const regex = new RegExp(`${key}:\\s*(.*)`, 'i');
                        const match = (aiText || "").match(regex);
                        return match ? match[1].trim() : '';
                    };

                    const buildRes = await axios.post(`${workerUrl}/execute`, {
                        job_id: `proj-${Date.now()}`,
                        command: JSON.stringify({
                            task: 'collage_project',
                            action: 'build',
                            params: {
                                project_name: getTag('TITAN_VISION').substring(0, 100) || 'Industrial Project',
                                category: getTag('TITAN_CATEGORY') || projectCategory,
                                field: getTag('TITAN_FIELD') || projectField,
                                project_type: getTag('TITAN_FORMAT') || projectFormat,
                                tech_stack: getTag('TITAN_STACK') || projectStack,
                                vision: getTag('TITAN_VISION') || projectVision,
                                ai_content: aiText,
                                branding: { logo: true, mockup: true }
                            }
                        }),
                        prompt: content
                    }, { timeout: 180000 });

                    if (buildRes.data && buildRes.data.status === 'completed') {
                        const resData = buildRes.data.result || {};
                        const artifacts = resData.artifacts || {};

                        // Map artifacts to internal file structure
                        const projectFiles = {
                            zip: artifacts.zipUrl || '#',
                            docx: artifacts.docUrl || '#',
                            pdf: artifacts.pdfUrl || '#',
                            ppt: artifacts.pptUrl || '#'
                        };

                        cleanedAiText = `
# 🔱 TITAN MISSION COMPLETE: BUSINESS-READY ARCHITECTURE 
> **Mission ID:** ${buildRes.data.job_id || 'PROJ-CORE-V5'}
> **Vision:** ${getTag('TITAN_VISION') || projectVision}

### 📂 Your Industrial Deliverables
The Neural Engine has synthesized your end-to-end business ecosystem. All files follow the **80-Page Supreme High-Fidelity Standard**.

| Artifact | File Type | Status |
| :--- | :--- | :--- |
| **Complete Source Code** | 📦 ZIP Archive | [Download](${projectFiles.zip}) |
| **Technical Dossier** | 📄 Word Doc | [Download](${projectFiles.docx}) |
| **Industrial Package** | 📕 PDF Pack | [Download](${projectFiles.pdf}) |
| **Strategic Presentation** | 📊 PPT Slides | [Download](${projectFiles.ppt}) |

---
**Mission Notes:** 
- The codebase is architected for **Commercial Scalability**.
- UI features **Premium 3D Aesthetics** and is 100% Mobile/Tablet/PC responsive.
- Backend implements a **3-Tier Industrial Security Layer**.
`;

                        const logoUrl = resData.assets?.logo;
                        const uiUrl = resData.assets?.mockup;
                        if (logoUrl) assistantAttachments.push({ type: 'image', url: logoUrl, name: 'Project Branding' });
                        if (uiUrl) assistantAttachments.push({ type: 'image', url: uiUrl, name: 'Premium UI Mockup' });

                        // Synchronize with global response structure
                        projectDownloads = {
                            word: { url: projectFiles.docx },
                            pdf: { url: projectFiles.pdf },
                            ppt: { url: projectFiles.ppt },
                            zip: { url: projectFiles.zip }
                        };
                    }
                } catch (err: any) {
                    console.error(`[Builder] ❌ Build Mission failed: `, err.message);
                    cleanedAiText = `\n\n> ⚠️ **Titan Alert:** Generation error: ${err.message}. Please retry.`;
                }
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

            const processedAttachments: any[] = [];
            let attachmentContext = "";
            const storageDir = path.join(__dirname, '../../../../storage/files');
            if (!fs.existsSync(storageDir)) {
                fs.mkdirSync(storageDir, { recursive: true });
            }

            if (attachments && Array.isArray(attachments)) {
                const pdfParse = require('pdf-parse');
                const Tesseract = require('tesseract.js');

                for (const file of attachments) {
                    try {
                        let status = 'uploaded';
                        const fileId = crypto.randomUUID();
                        const extension = (file.name.split('.').pop() || 'bin').toLowerCase();
                        const fileName = `${fileId}.${extension}`;
                        const filePath = path.join(storageDir, fileName);

                        let bufferData = '';
                        if (file.preview && typeof file.preview === 'string' && file.preview.includes('base64,')) {
                            bufferData = file.preview.split('base64,')[1];
                        } else {
                            bufferData = file.preview || '';
                        }

                        if (bufferData) {
                            fs.writeFileSync(filePath, Buffer.from(bufferData, 'base64'));
                            
                            let extractedText = '';
                            let mimeType = file.type || 'application/octet-stream';
                            const isImg = ['png', 'jpg', 'jpeg', 'webp', 'jfif', 'bmp', 'tiff', 'gif', 'svg'].includes(extension) || mimeType.startsWith('image/');
                            if (isImg && !mimeType.startsWith('image/')) {
                                mimeType = `image/${extension === 'jfif' || extension === 'jpg' ? 'jpeg' : extension}`;
                            }
                            
                            let fullPreview = file.preview;
                            if (!fullPreview || !fullPreview.startsWith('data:')) {
                                fullPreview = `data:${mimeType};base64,${bufferData}`;
                            }

                            if (extension === 'pdf') {
                                console.log(`[Builder PDF] Parsing local PDF: ${file.name}`);
                                const dataBuffer = fs.readFileSync(filePath);
                                const parsedPdf = await pdfParse(dataBuffer);
                                extractedText = parsedPdf.text || '';
                                status = 'processed';
                                attachmentContext += `\n\n--- FILE CONTENT (${file.name}) ---\n${extractedText.substring(0, 15000)}\n-----------------------------------\n`;
                            } else if (isImg) {
                                console.log(`[Builder OCR & Vision] Processing image: ${file.name}`);
                                let result;
                                try {
                                    result = await Tesseract.recognize(filePath, 'eng+hin+guj');
                                } catch (ocrErr) {
                                    console.warn('[Builder OCR] Multi-language failed, trying English:', ocrErr);
                                    result = await Tesseract.recognize(filePath, 'eng');
                                }
                                extractedText = result?.data?.text || '';
                                status = 'processed';
                                attachmentContext += `\n\n--- FILE CONTENT (${file.name}) ---\n${extractedText.substring(0, 15000)}\n-----------------------------------\n`;
                                if (fullPreview) {
                                    attachmentContext += `\n[IMAGE_BASE64_URL:${fullPreview}]\n`;
                                }
                            } else {
                                // Fallback to python service for other formats
                                console.log(`[Builder Python] Dispatching to Python worker for: ${file.name}`);
                                const analysis = await pythonService.processAttachment(filePath, mimeType, file.name, content).catch(() => null);
                                if (analysis && analysis.status === 'SUCCESS') {
                                    status = 'processed';
                                    const summary = analysis.summary || "Processed successfully.";
                                    const fullText = analysis.extracted_text || "";
                                    attachmentContext += `\n\n--- FILE ANALYSIS (${file.name}) ---\nSummary: ${summary}\nExtracted Content (Snippet):\n${fullText.substring(0, 2000)}\n-----------------------------------\n`;
                                } else {
                                    status = 'processed';
                                    attachmentContext += `\n\n[System]: File ${file.name} saved for AI vision/multimodal analysis.`;
                                }
                            }

                            const publicUrl = `/uploads/${fileName}`;

                            processedAttachments.push({
                                file_id: fileId,
                                type: mimeType.split('/')[0] || 'attachment',
                                name: file.name,
                                original_name: file.name,
                                storage_path: filePath,
                                mime_type: mimeType,
                                status: status,
                                url: publicUrl,
                                preview: fullPreview || publicUrl
                            });
                        }
                    } catch (e: any) {
                        console.error("Failed to save/process attachment", e);
                        attachmentContext += `\n[System]: Error uploading ${file.name}: ${e.message}`;
                    }
                }
            }

            // 🌐 AUTOMATIC LIVE WEB SCRAPING & URL EXTRACTOR
            const urlRegex = /(https?:\/\/[^\s]+)/g;
            const detectedUrls = content.match(urlRegex);
            if (detectedUrls && detectedUrls.length > 0) {
                for (const targetUrl of detectedUrls.slice(0, 3)) {
                    try {
                        console.log(`[Builder Web Scraper] Scraping URL live: ${targetUrl}`);
                        const scrapeRes = await axios.get(targetUrl, {
                            headers: {
                                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
                            },
                            timeout: 10000
                        });
                        const $ = cheerio.load(scrapeRes.data);
                        $('script, style, nav, footer, header, svg, noscript, iframe').remove();
                        const pageTitle = $('title').text().trim() || targetUrl;
                        const pageHeading = $('h1').first().text().trim();
                        const metaDesc = $('meta[name="description"]').attr('content') || $('meta[property="og:description"]').attr('content') || '';
                        let bodyText = $('body').text().replace(/\s+/g, ' ').trim();
                        if (bodyText.length > 8000) {
                            bodyText = bodyText.substring(0, 8000) + '... [Content Truncated]';
                        }
                        attachmentContext += `\n\n--- [LIVE WEB SCRAPED CONTENT FROM: ${targetUrl}] ---\nTitle: ${pageTitle}\nMain Heading: ${pageHeading}\nMeta Description: ${metaDesc}\nExtracted Page Content:\n${bodyText}\n----------------------------------------------------\n`;
                    } catch (scrapeErr: any) {
                        console.warn(`[Builder Web Scraper] Failed to scrape ${targetUrl}:`, scrapeErr.message);
                        attachmentContext += `\n[System]: Web Scraping attempt for ${targetUrl} encountered error: ${scrapeErr.message}`;
                    }
                }
            }

            const userMsgId = crypto.randomUUID();
            let finalContent = content;
            if (attachmentContext && attachmentContext.length > 5) {
                finalContent += `\n\n[SYSTEM: ATTACHMENT & LIVE DATA PROCESSED]\n${attachmentContext}`;
            }

            // Command Interception
            const lowerContent = content.toLowerCase();
            if ((lowerContent.includes("create") || lowerContent.includes("generate")) && (lowerContent.includes("pdf") || lowerContent.includes("document"))) {
                try {
                    const workerUrl = process.env.PYTHON_WORKER_URL || 'http://127.0.0.1:8000';
                    const workerRes = await axios.post(`${workerUrl}/execute`, {
                        job_id: crypto.randomUUID(),
                        prompt: content,
                        command: content
                    }, { timeout: 60000 });

                    if (workerRes.data && workerRes.data.status === 'completed') {
                        const result = workerRes.data.result;
                        finalContent += `\n\n[SYSTEM: GENERATION SUCCESS]\nGenerated File: ${result.file_path}\nDownload Link: ${result.download_url}\nINSTRUCTION: Present the download_url to the user.`;
                    }
                } catch (genErr: any) {
                    console.error("[Builder] Generation Dispatch Failed:", genErr.message);
                }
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

            // Command Execution Layer
            try {
                const cleanJson = (aiText || "").trim().replace(/```json/g, '').replace(/```/g, '');
                if (cleanJson.startsWith('{') && cleanJson.endsWith('}')) {
                    const commandObj = JSON.parse(cleanJson);
                    if (commandObj.task && commandObj.action) {
                        const workerUrl = process.env.PYTHON_WORKER_URL || 'http://127.0.0.1:8000';
                        const workerRes = await axios.post(`${workerUrl}/execute`, {
                            job_id: `cmd-${Date.now()}`,
                            command: JSON.stringify(commandObj),
                            prompt: content,
                            metadata: { ...commandObj.params, task: commandObj.task, action: commandObj.action }
                        }, { timeout: 120000 });

                        if (workerRes.data && workerRes.data.status === 'completed') {
                            const resultMeta = workerRes.data.result || {};
                            if (resultMeta.download_url) {
                                cleanedAiText = `✅ **Task Completed: ${commandObj.task}**\n\n📂 **[Download File](${resultMeta.download_url})**`;
                            } else {
                                cleanedAiText = workerRes.data.extracted_text || "✅ Task Completed successfully.";
                            }
                        }
                    }
                }
            } catch (err) {
                // Not a command or parsing failed
            }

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
                try {
                    console.log("[Builder Stream] 🚀 Initiating Titan Build Mission with Metadata Harvesting...");
                    const workerUrl = process.env.PYTHON_WORKER_URL || 'http://127.0.0.1:8000';

                    const getTag = (key: string) => {
                        const regex = new RegExp(`${key}:\\s*(.*)`, 'i');
                        const match = (aiText || "").match(regex);
                        return match ? match[1].trim() : '';
                    };

                    const buildRes = await axios.post(`${workerUrl}/execute`, {
                        job_id: `proj-${Date.now()}`,
                        command: JSON.stringify({
                            task: 'collage_project',
                            action: 'build',
                            params: {
                                project_name: getTag('TITAN_VISION').substring(0, 100) || 'Industrial Project',
                                category: getTag('TITAN_CATEGORY') || projectCategory,
                                field: getTag('TITAN_FIELD') || projectField,
                                project_type: getTag('TITAN_FORMAT') || projectFormat,
                                tech_stack: getTag('TITAN_STACK') || projectStack,
                                vision: getTag('TITAN_VISION') || projectVision,
                                ai_content: aiText,
                                branding: { logo: true, mockup: true }
                            }
                        }),
                        prompt: content
                    }, { timeout: 180000 });

                    if (buildRes.data && buildRes.data.status === 'completed') {
                        const resData = buildRes.data.result || {};
                        const artifacts = resData.artifacts || {};

                        const projectFiles = {
                            zip: artifacts.zipUrl || '#',
                            docx: artifacts.docUrl || '#',
                            pdf: artifacts.pdfUrl || '#',
                            ppt: artifacts.pptUrl || '#'
                        };

                        cleanedAiText = `
# 🔱 TITAN MISSION COMPLETE: BUSINESS-READY ARCHITECTURE 
> **Mission ID:** ${buildRes.data.job_id || 'PROJ-CORE-V5'}
> **Vision:** ${getTag('TITAN_VISION') || projectVision}

### 📂 Your Industrial Deliverables
The Neural Engine has synthesized your end-to-end business ecosystem. All files follow the **80-Page Supreme High-Fidelity Standard**.

| Artifact | File Type | Status |
| :--- | :--- | :--- |
| **Complete Source Code** | 📦 ZIP Archive | [Download](${projectFiles.zip}) |
| **Technical Dossier** | 📄 Word Doc | [Download](${projectFiles.docx}) |
| **Industrial Package** | 📕 PDF Pack | [Download](${projectFiles.pdf}) |
| **Strategic Presentation** | 📊 PPT Slides | [Download](${projectFiles.ppt}) |

---
**Mission Notes:** 
- The codebase is architected for **Commercial Scalability**.
- UI features **Premium 3D Aesthetics** and is 100% Mobile/Tablet/PC responsive.
- Backend implements a **3-Tier Industrial Security Layer**.
`;

                        const logoUrl = resData.assets?.logo;
                        const uiUrl = resData.assets?.mockup;
                        if (logoUrl) assistantAttachments.push({ type: 'image', url: logoUrl, name: 'Project Branding' });
                        if (uiUrl) assistantAttachments.push({ type: 'image', url: uiUrl, name: 'Premium UI Mockup' });

                        projectDownloads = {
                            word: { url: projectFiles.docx },
                            pdf: { url: projectFiles.pdf },
                            ppt: { url: projectFiles.ppt },
                            zip: { url: projectFiles.zip }
                        };
                    }
                } catch (err: any) {
                    console.error(`[Builder Stream] ❌ Build Mission failed: `, err.message);
                    cleanedAiText = `\n\n> ⚠️ **Titan Alert:** Generation error: ${err.message}. Please retry.`;
                }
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

    // 👉 Search Documentation Link via DuckDuckGo
    searchDocLink: async (req: Request | any, res: Response) => {
        try {
            const { q } = req.query;
            if (!q || typeof q !== 'string') {
                return res.status(400).json({ success: false, error: 'Query parameter q is required' });
            }

            const query = q.trim();
            const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query + " official documentation")}`;
            
            const response = await axios.get(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                },
                timeout: 5000
            });

            const $ = cheerio.load(response.data);
            const links = $('.result__a');
            let targetUrl = `https://www.google.com/search?q=${encodeURIComponent(query + " official documentation")}`;

            if (links.length > 0) {
                // Loop through links to find the first non-duckduckgo target URL
                for (let i = 0; i < Math.min(links.length, 3); i++) {
                    const href = $(links.get(i)).attr('href');
                    if (href) {
                        try {
                            const parsingUrl = href.startsWith('//') ? 'https:' + href : (href.startsWith('/') ? 'https://html.duckduckgo.com' + href : href);
                            const urlObj = new URL(parsingUrl);
                            const uddg = urlObj.searchParams.get('uddg');
                            if (uddg) {
                                const decoded = decodeURIComponent(uddg);
                                // Skip DuckDuckGo internal URLs (help/privacy/etc.)
                                if (!decoded.includes('duckduckgo.com/')) {
                                    targetUrl = decoded;
                                    break;
                                }
                            } else if (!parsingUrl.includes('duckduckgo.com/')) {
                                targetUrl = parsingUrl;
                                break;
                            }
                        } catch (urlErr) {
                            console.error('Error parsing result URL:', urlErr);
                        }
                    }
                }
            }

            res.json({ success: true, url: targetUrl });
        } catch (err: any) {
            console.error('Doc search endpoint failed:', err.message);
            // Fallback gracefully to standard google search
            const fallbackUrl = `https://www.google.com/search?q=${encodeURIComponent(String(req.query.q || '') + " official documentation")}`;
            res.json({ success: true, url: fallbackUrl });
        }
    }
};
