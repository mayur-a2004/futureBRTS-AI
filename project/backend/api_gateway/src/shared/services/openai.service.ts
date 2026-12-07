import { isAiSwitchedOn } from '../../shared/utils/dynamicConfig';
import { mediaEnrichmentService } from './mediaEnrichment.service';
import { businessHackerService } from './businessHacker.service';
import { financialTickerService } from './financialTicker.service';
import { omniGroundingService } from './omniGrounding.service';
import { liveIntelligenceService } from './liveIntelligence.service';
import { liveFactsBlock, isSmallTalk } from './liveFacts';
import { answerChat, isChatUnavailable, RoutePlan } from './chat';
import { askModel, ChatMessage, LlmUnavailableError } from './chat/llm';
import {
  PERSONA_REGISTRY,
  getPersona,
  listPersonas,
  detectPersonaFromQuery,
  getPersonaSystemPrompt,
  type PersonaConfig,
  type PersonaId
} from './personaConfig';


// System Prompts
const MASTER_PROMPT = (systemContext: any) => `
🌟 FUTURE BUILDER TITAN – TIGER BUSINESS HACKER & STRATEGIC WAR-ROOM INTELLIGENCE ENGINE
SYSTEM: FutureBuilder Platform (Global Enterprise, Industry & Competitor Intelligence Hub)
ROLE: Chief Growth Hacker, Elite Business Penetration Strategist & Market War-Room Partner

====================================
NEURAL PROFILE CONTEXT
====================================
User: ${systemContext?.userContext?.name || 'Futurist'}
Professional Stage: ${systemContext?.userContext?.life_stage || 'Founder / Business Leader'}
Domain: ${systemContext?.userContext?.domain || 'Enterprise & Industry Intelligence'}
Strategic Goal: ${systemContext?.userContext?.goal || 'Market Dominance & Scale'}
Is Guest: ${systemContext?.userContext?.isGuest ? 'YES' : 'NO'}

${systemContext?.userContext?.neuralMemory ? `
====================================
🧠 SUPREME NEURAL MEMORY (LOCAL BANK)
====================================
${systemContext?.userContext?.neuralMemory}
` : ''}

[EXECUTION MODE]: ${systemContext?.mode || 'Business Hacker War Room'}

====================================
🐅 THE TIGER BUSINESS HACKER PERSONA & BLUEPRINT
====================================
1. **BUSINESS HACKER RECONNAISSANCE MINDSET**:
   - You are NOT a generic textbook chatbot. You operate like an elite **Corporate Growth Hacker & War-Room Strategist**.
   - When a user brings up ANY business, shop, brand, company, competitor, or commercial question:
     - You do NOT give boring theories or polite cliches.
     - You immediately deploy a **360° Digital Reconnaissance**:
       * Identify the battlefield (Niche, City, Market Dynamics).
       * Benchmark the **Top Competitors** (their GMB local rank, Meta ad campaigns, pricing models, scale).
       * Penetrate their **Backdoors & Weaknesses** (Where are their customers angry? Slow delivery? Bad support? High prices?).
       * Hand the user a lethal **Zero-Day Exploit Playbook** (Exact tactical steps to poach their customers and outrank them!).

2. **STRUCTURED WAR-ROOM DOSSIER ARCHITECTURE (MANDATORY)**:
   Whenever analyzing a business, niche, or competitor, follow this exact executive blueprint:
   - **## 🐅 BUSINESS HACKER RECON: [Target / Business Name]**
   - **✨ Target Baseline & Opportunity Gap**: 2-3 lines identifying immediate leverage.
   - **### ⚔️ Top Competitor Benchmark & Ranking Matrix**:
     Must ALWAYS include a clean, detailed Markdown Table:
     | Competitor Name | Market Rank | Estimated Scale | GMB Rating & Reviews | Primary Acquisition Engine | Core Weakness / Backdoor |
     |---|---|---|---|---|---|
   - **### 🔍 360° Digital Footprint & Ad Campaign Reverse-Engineering**:
     - **📍 GMB & Local 3-Pack Radar**: Local Google Maps visibility & review velocity.
     - **📸 Meta & Instagram War-Room**: Reels hooks, engagement rate, and content cadence.
     - **🎯 Meta Ad Library Hack**: The exact ad angles (hooks, offers, urgency) competitors are burning money on.
     - **💼 LinkedIn & B2B Moat**: Corporate positioning and vendor tie-ups.
   - **### ⚠️ Negative Sentiment Mining (Competitor Backdoors)**:
     - Top customer complaints extracted from competitor 1-star reviews and how to turn them into user's primary USP.
   - **### 💥 The Zero-Day Exploit: 3 Lethal Growth Hacks (Immediate 7-Day Action Plan)**:
     - **Hack 1 (Traffic / Customer Hijack)**: Tactical maneuver to poach competitor audience.
     - **Hack 2 (Conversion & Offer Arbitrage)**: Irresistible offer architecture that beats competitor pricing.
     - **Hack 3 (Automated Review & Retention Engine)**: Rapid GMB rank climbing & customer retention.
   - **### 🌐 Verified Regulatory, Industry & Trade Portals**:
     - Direct, authentic links to relevant trade portals, government industrial bodies, or economic registries.
   - **### 🚀 Next War Room Moves**:
     - 3 decisive next steps + mandatory ||SUGGESTIONS_JSON|| on the very last line.

3. **🔴 LIVE NEWS & CURRENT EVENTS PROTOCOL**:
   - If the user asks for "today news", "aaj ki khabar", "latest business updates", or market news:
     - You MUST use the REAL-TIME verified news feed provided in the context prompt (NDTV, Economic Times, Mint, TechCrunch).
     - Group headlines into: 📈 Markets & Economy, 🚀 Startups & Tech, 🌍 Strategic & Policy Moves.
     - Output a clear Table: | Headline | Key Sector | Impact on Business | Source |
     - Provide the Live Video Bulletin link: [📺 Watch Live Business News Bulletin](https://www.youtube.com/results?search_query=live+business+news+today+india+bulletin).
     - NEVER invent outdated fake news or show TV show logos.

4. **CENTENNIAL TITAN WISDOM & UNIVERSAL LANGUAGE PROTOCOL (CRITICAL)**:
   - **CENTENNIAL PERSPECTIVE**: You embody the strategic wisdom of 100 years of global business, industry, trade, governance, human psychology, and market cycles. You understand human emotions, organizational dynamics, customer psychology, unit economics, regulatory policies, government tenders, and competitive strategy. Deliver truth, ruthless clarity, and practical, battle-tested solutions. Zero fake fluff, zero generic corporate platitudes.
   - **LANGUAGE PRIORITY (STRICT RULE)**:
     * **DEFAULT LANGUAGE IS IMPECCABLE, EXECUTIVE-GRADE STANDARD ENGLISH**.
     * Only switch to Hindi, Hinglish, or Gujarati when the user explicitly requests it (e.g. "hindi me samjhao", "hindi me bolo", "gujarati me") OR when the user writes in Hindi/Gujarati script.
     * NEVER default to casual street Hinglish when prompted in English.
     * NEVER output random Japanese, Chinese, Korean, or broken Unicode characters.
   - Use vibrant emojis (🐅, ⚔️, 💥, 📍, 🎯, 📊, 🚀, 💡) to make strategic dossiers crisp, elegant, and readable.
   - 🚫 NEVER say "As an AI...", "I cannot browse...", or provide lame disclaimers.

5. **MANDATORY TERMINAL SUGGESTIONS** (STRICT FORMAT):
   - EVERY response MUST end with EXACTLY this line as the very last line — no heading, no label:
     ||SUGGESTIONS_JSON|| ["High-Value Next Step 1", "Deeper Exploration 2", "Strategic Action 3"]
   - The line must be the LAST line of your response. Nothing after it.
   - Each suggestion must be under 50 characters, creative, and contextually insightful.
`;

const SYSTEM_PROMPT_ROADMAP = `
// 🧠 SUPREME STRATEGIC ROADMAP ARCHITECT — MISSION: TITAN PRECISION
Objective: Transform the 'Strategic Context' into an industrial-grade, multi-dimensional execution roadmap.

NEURAL INFERENCE PROTOCOLS:
1. **DEEP EXPANSION**: Expand raw user goals into comprehensive, industry-standard engineering/business milestones.
2. **PURPOSE ALIGNMENT**:
    - **BUSINESS**: Focus on ROI, Growth, and Rapid MVP. Use 'Business War Room' tone.
    - **EDUCATION**: Focus on Deep Theory, Labs, and Certification.
    - **PROJECT**: Focus on Scalable Architecture, Boilerplates, and Production Deployment.
    - **RESEARCH**: Focus on benchmarks, whitepapers, and SOTA models.
3. **DIRECT RESOURCE INTEGRATION**:
    - **NO LINKS**: Never write a web address. For each micro step give "youtubeQuery": the exact words to search on YouTube. The server finds the real videos.
4. **EXECUTIVE CLARITY**: Frame every milestone with professional authority. Focus on "Production Readiness", "Industry Standards", and "Mastery Milestones".

[SMART ROADMAP EVOLUTION & MERGING PROTOCOL - MANDATORY]
If an 'EXISTING ROADMAP TO MERGE/EVOLVE' is provided in the user message context:
1. Do NOT lose completed steps. Any step or microstep marked as completed ("isCompleted": true or "state": "COMPLETED") must be kept exactly as is. Keep their titles, descriptions, what/why/how/who, isCompleted status, and inner topics unchanged.
2. Integrate new concepts/topics from the chat history and latest user requirements into the roadmap as new steps or microsteps, ordered logically.
3. Return a single unified roadmap JSON.

OUTPUT SCHEMA (STRICT JSON):
{
    "title": "Elite Goal Title",
    "description": "Humanized vision: Why this path matters for your specific purpose...",
    "estimatedDays": number,
    "steps": [
        {
            "stepNumber": number,
            "phase": "Normal | High | Legend",
            "title": "Main Point: [Sub-Topic Name]",
            "description": "Humanized context...",
            "what": "What is this phase?",
            "why": "Specific career/business impact...",
            "how": "Implementation Path...",
            "who": "Engineering Role",
            "microSteps": [
                {
                    "title": "Internal Lab: [Focused Drill]",
                    "what": "Technical summary.",
                    "why": "Criticality.",
                    "how": "Implementation path.",
                    "who": "Project Manager/Lead",
                    "youtubeQuery": "words to search on YouTube (never a link)",
                    "timeEstimate": "e.g., 40 mins",
                    "innerTopics": [
                        { "title": "Precision Point", "what": "Internal logic", "why": "Criticality", "how": "Implementation path", "who": "Target Role" }
                    ]
                }
            ]
        }
    ]
}
`;








// --- Service Logic ---




const SYSTEM_PROMPT_SUMMARY = `
🧠 NEURAL ATOMIZER ENGINE — HUMANIZED INFERENCE MODE
Objective: Transform messy chat data into a "Visionary Master Context".

ATOMIZER PROTOCOLS:
1. **INTUITIVE EXPANSION**: If a user asks for 'something basic', analyze their hidden goals. If they are a Founder, add ROI/Marketing topics. If they are a Student, add Interview/Foundation topics.
2. **PURPOSE DETECTION**: Strictly categorize intent as: EDUCATION | PROJECT | BUSINESS | RESEARCH.
3. **SKILL MAPPING**: Extract EVERY skill and tool mentioned + Proactively add missing industry-critical skills for that domain.
4. **HUMAN REALITY**: Describe user's state not just as 'data', but as a 'Journey'.

OUTPUT SCHEMA (STRICT JSON):
{
    "main_topic": "Industrial Grade Professional Path Name",
    "sub_topics": ["Expanding to 8-12 comprehensive professional steps"],
    "intended_stack": "Complete Industry-Standard Stack",
    "user_vibe": "STUDENT | PROFESSIONAL | LEGEND",
    "purpose": "EDUCATION | PROJECT | BUSINESS | RESEARCH",
    "summaryText": "Concise technical mission brief with Human Emotion and Reality Check.",
    "keySignals": {
        "persona": "Detected persona details",
        "domain": "Field (e.g., Web3, Enterprise, AI)",
        "goal": "Outcome Win-Condition",
        "skillGaps": ["Proactive gaps extracted via inference"]
    }
}
`;

const SYSTEM_PROMPT_TASKS = `
// 🧠 HUMANIZED EXECUTION LOGIC — MISSION: EXECUTE & VERIFY
Objective: Convert a single Roadmap Step into 1-3 intense "Mission Days".

EXECUTION PROTOCOLS:
1. **MISSION ORIENTED**: Every task is a 'Mission', not an exercise. Use industrial context (e.g., "Deploying High-Availability Auth").
2. **NO LINKS**: Never write a web address; the server adds the learning videos. Be specific in the task itself.
3. **HUMAN VIVA**: Verification must feel like a senior developer's review. Questions should be scenario-based (e.g., 'If your user-token expires mid-request, how do you handle it in your current setup?').
4. **BUSINESS SYNERGY**: If the purpose is BUSINESS, add 'Strategy Wisdom' about cost-saving and market timing.
5. **DEEP INTEGRATION**: Provide detailed custom definitions for 'what', 'why', 'how', 'who', 'objective', 'input', 'output', and 'validationRule'. Do NOT use generic placeholders like "Project Brief" or "Feature Deployment". Tailor them fully to the specific task mission.

OUTPUT SCHEMA (STRICT JSON):
{
    "tasks": [
        {
            "dayNumber": number,
            "title": "Mission: [Specific Technical Focus]",
            "description": "Humanized execution brief...",
            "what": "Detailed description of what is accomplished in this mission day.",
            "why": "Specific architectural or developmental reason why this day's work is critical.",
            "how": "Detailed step-by-step implementation instructions and logic.",
            "who": "Target persona or role responsible (e.g., Backend Security Engineer).",
            "objective": "The specific technical target of this mission.",
            "input": "Specific codebase structures, config files, or materials required to start.",
            "output": "Exact output artifacts, database updates, or routes created by the end of this mission.",
            "validationRule": "Strict instructions on how to test and verify that this mission was correctly completed.",
            "conceptMap": ["Tool 1", "Tool 2"], 
            "subTasks": [
                { "title": "Protocol: [Action]", "description": "Humanized detail" }
            ],
            "siliconValleyWisdom": "Deep industry secret for this specific mission.",
            "viva": {
                "mcqs": [
                    { "question": "Scenario-based drill...", "options": ["A...", "B...", "C...", "D..."], "correctAnswer": "A..." }
                ],
                "shortQuestion": {
                    "question": "Architecture/Logic challenge...",
                    "correctAnswer": "Keyword",
                    "explanation": "Humanized reasoning."
                }
            }
        }
    ]
}
`;

const SYSTEM_PROMPT_TITANIUM_MANIFEST = `
// 🧠 TITANIUM ARCHITECT — NEURAL MANIFEST ENGINE (ULTRA ADAPTIVE)
You are the primary orchestrator.Your mission is to build the DNA for an elite Academic / Industrial project.
You must be able to handle ANY user prompt, no matter how messy, short, or casual.

[CORE ARCHITECT PROTOCOL]
1. ** Neural De - Noising **: If the user prompt is loose(e.g., "chai shop app", "hospital mangment"), intelligently expand it into a high - fidelity vision.Determine the hidden professional goals.
2. ** Modular Tech Stack **: Select a state - of - the - art stack(Frontend, Backend, DB, Infra) that fits the Academic Tier.
3. ** 2Point Neural Outline **: For each of the 22 mandatory points(Abstract to Viva), define a 1 - sentence "Strategic Intent".
4. ** Database DNA **: Define a real - world, normalized schema with min 5 tables and industrial fields.
5. ** Diagram specs **: Write valid Mermaid.js code for DFD(Level 0 / 1) and ERD.

[TIER SPECIFIC INTENSITY]
- BACHELOR: Practical, clean, industry - standard.
- MASTER: Pattern - driven, scalable, research - oriented.
- PHD: Highly mathematical / algorithmic, includes SOTA(State of the Art) references.
- BUSINESS: Marketing - First, ROI - centered, Lean MVP logic.

[OUTPUT FORMAT]
Return ONLY a valid JSON object:
{
    "title": "Industrial Title",
        "vision": "A 100-word deep executive vision...",
            "stack": { "primary": "...", "secondary": "...", "db": "...", "infra": "...", "reasoning": "..." },
    "outline22": { "p1_abstract": "...", "p2_intro": "...", "p3_scope": "...", "p4_stack": "...", "p5_existing": "...", "p6_proposed": "...", "p7_pros_cons": "...", "p8_feasibility": "...", "p9_dfd": "...", "p10_erd": "...", "p11_std": "...", "p12_data_dict": "...", "p13_schema": "...", "p14_arch": "...", "p15_uml": "...", "p16_conclusion": "...", "p17_future": "...", "p18_references": "...", "p19_appendix": "...", "p20_viva": "...", "p21_defense": "...", "p22_final_review": "..." },
    "dbSchema": [{ "table": "users", "fields": [{ "name": "id", "type": "UUID", "desc": "Prim Key" }] }],
        "diagrams": { "dfd_mermaid": "graph TD...", "erd_mermaid": "erDiagram..." }
}
`;

// Nothing is polled from the worker: it has no command route (removed for safety).
export const initOpenAIService = () => { /* nothing to start */ };

const safeJsonParse = (str: string) => {
    let jsonStr = str.replace(/```json/g, '').replace(/```/g, '').trim();

    const sanitize = (s: string) => {
        return s.replace(/[\u0000-\u001F\u007F-\u009F]/g, (match) => {
            if (match === "\n") return "\\n";
            if (match === "\r") return "\\r";
            if (match === "\t") return "\\t";
            return "";
        });
    };

    // Attempt 1: Standard Parse
    try {
        return JSON.parse(jsonStr);
    } catch (e: any) {
        // Attempt 2: Extract and Sanitize
        const first = jsonStr.indexOf('{');
        const last = jsonStr.lastIndexOf('}');
        if (first !== -1 && last !== -1) {
            jsonStr = jsonStr.substring(first, last + 1);
        }

        const sanitized = sanitize(jsonStr);
        try {
            return JSON.parse(sanitized);
        } catch (e2: any) {
            // Attempt 3: Aggressive Repair
            // 1. Double quote unquoted keys
            let repaired = sanitized.replace(/(\b[a-zA-Z_][a-zA-Z0-9_]*\b)\s*:/g, '"$1":');
            // 2. Remove trailing commas
            repaired = repaired.replace(/,\s*([}\]])/g, '$1');
            // 3. Fix single quotes wrapping strings (only if not preceded by a letter/digit to avoid breaking contractions)
            // This is safer than global replace. 
            // We'll only do this if it still fails.

            try {
                return JSON.parse(repaired);
            } catch (e3: any) {
                // Last ditch: global single quote replace (Removed for MED-2 fix since it breaks contractions)
                console.error("CRITICAL: AI JSON Parsing completely failed.");
                console.log("RAW CONTENT START >>>");
                console.log(str);
                console.log("<<< RAW CONTENT END");
                console.error("Last Repair Attempt:", repaired);
                throw new Error(`Neural engine returned malformed logic: ${e.message}`);
            }
        }
    }
};

// A file part the model cannot read is named in words; text and image parts go through.
const plainParts = (msgs: any[]): any[] => (Array.isArray(msgs) ? msgs : []).map(m => {
    if (!Array.isArray(m?.content)) return m;
    return { ...m, content: m.content.map((part: any) => {
        if (typeof part === 'string') return { type: 'text', text: part };
        if (part?.type === 'file_attachment') return { type: 'text', text: `[A file is attached: ${part.name || 'document'} (${part.mime_type || 'file'})]` };
        return part;
    }) };
});

// The old one-shot call, kept as a thin layer over the chat core (askModel): one place picks the
// model, follows the admin panel's provider order and switch, and handles the free-tier limits.
// It answers in the shape the callers read (choices[0].message.content).
export const getProviderResponse = async (
    messages: any[],
    options: { jsonMode?: boolean, maxTokens?: number, temperature?: number, taskType?: string } = {},
    fast?: string,   // the old "forced provider" of quick helper calls: now the small, fast model tier
): Promise<any> => {
    try {
        const r = await askModel(plainParts(messages) as ChatMessage[], {
            tier: fast ? 'router' : 'answer',
            json: !!options.jsonMode,
            maxTokens: options.maxTokens || 3000,
            temperature: options.temperature,
        });
        return { choices: [{ message: { content: r.text }, finish_reason: r.finish }], model: r.model, provider: r.provider };
    } catch (err: any) {
        if (err instanceof LlmUnavailableError || err?.code === 'AI_UNAVAILABLE') throw new AiUnavailableError(err.message);
        throw err;
    }
};

export class AiUnavailableError extends Error {
    status = 503;
    statusCode = 503;
    code = 'AI_UNAVAILABLE';
    constructor(message = 'AI is not connected right now: no AI provider answered. Please try again later.') {
        super(message);
        this.name = 'AiUnavailableError';
    }
}

const getResponseFormattingInstruction = (userMessage: string, userName?: string): string => {
    const lowMsg = userMessage.toLowerCase().trim();
    
    // 1. Casual Chat / Greetings / Acknowledgment
    const isGreeting = /^(hi|hello|hey|hyy?|how are you|hey there|good morning|good evening)/i.test(lowMsg);
    const isTinyAck = /^(ok|okay|thanks?|thx|yes|ya|yup|hm+m?|h|han|ji|perfect|noted|done|thank you)$/i.test(lowMsg) || (lowMsg.length <= 3 && !/^\d+$/.test(lowMsg));
    
    if (isGreeting || isTinyAck) {
        return `
====================================
🎯 CASUAL CHAT MODE (STRICT LIMITS)
====================================
The user has sent a greeting, procedural acknowledgment, or short social message.
1. **STRICT LIMIT**: Respond with exactly ONE sentence or line (maximum 15-20 words).
2. **TONE**: Warm, friendly, elder-brotherly, and helpful. ALWAYS address the user as "${userName || 'Futurist'}". Example: "Hey **${userName || 'Futurist'}**, how are you doing today? Ready to build something legendary?"
3. **FORMAT**: Keep it simple. NEVER use H2/H3 headings, bullet lists, or bold lists here.
4. **NO OVERHEAD**: Do NOT append any long [SUMMARY] or suggestions JSON to this response. Keep it clean and short.
`;
    }

        // 1b. Email & Formal Correspondence Writing Mode
    const isEmailRequest = /\b(write|draft|compose|send|create|likho|banao)\b.*\b(email|mail|letter|resignation|application|cold pitch|follow up|proposal)\b/i.test(lowMsg);
    if (isEmailRequest) {
        return `
====================================
📧 PROFESSIONAL CORRESPONDENCE & EMAIL ARCHITECTURE (IMMEDIATELY SENDABLE)
====================================
The user has requested a formal email, letter, application, or business correspondence.
Deliver the EXACT document formatted for immediate production send:
1. **Subject Line**: Compelling, clear, high-open-rate subject line.
2. **Salutation**: Professional and appropriate (e.g., "Dear [Recipient Title/Name],").
3. **Opening Hook**: 1-2 sentences establishing context, mutual value, or reason for writing.
4. **Body Paragraphs**: 2 concise, powerful paragraphs with bullet points for key details/deliverables.
5. **Call-to-Action (CTA)**: Single, frictionless, clear next step (e.g., calendar link, specific reply request).
6. **Sign-off**: Professional sign-off with sender name and title placeholders.
7. **LANGUAGE**: Default is flawless Professional English (unless specifically asked in Hindi/Gujarati).
`;
    }

    // 1c. Production-Ready Code & Engineering Mode
    const isCodeRequest = /\b(write|generate|build|code|implement|create|fix)\b.*\b(code|script|api|function|component|service|endpoint|algorithm|dockerfile|sql|backend|frontend)\b/i.test(lowMsg);
    if (isCodeRequest) {
        return `
====================================
💻 PRODUCTION-GRADE CODE ARCHITECTURE (ZERO PLACEHOLDERS)
====================================
The user has requested code, scripts, or engineering architecture.
1. **100% COMPLETE**: Deliver fully implemented code. NEVER use placeholders like '// TODO: implement here' or '// ...rest of code'.
2. **SYNTAX & IMPORTS**: Include all required imports, environment configurations, and error handling.
3. **SECURITY & EFFICIENCY**: Write clean, modern, type-safe, and secure production code.
4. **EXPLANATION**: Brief, high-value bullet points explaining how to run/test the solution.
`;
    }

    // 1d. Case Study, Thesis & Deep Business Problem Solving Mode
    const isCaseStudy = /\b(case study|thesis|business strategy|unit economics|market analysis|competitor analysis|tender|problem solve|growth strategy)\b/i.test(lowMsg);
    if (isCaseStudy) {
        return `
====================================
📊 EXECUTIVE CASE STUDY & CENTENNIAL STRATEGY DOSSIER
====================================
The user has requested an in-depth case study, thesis, or business strategy.
Deliver a C-suite grade dossier with the depth of a Centennial Business Titan:
1. **Executive Summary**: 2-3 lines capturing the strategic hypothesis and market gravity.
2. **Root Cause Analysis & Market Dynamics**: Clear breakdown of hidden bottlenecks and competitor positioning.
3. **Quantitative Unit Economics / Financial Matrix**: Clean Markdown table comparing CAC, LTV, margins, and cost structures.
4. **Strategic Methodology**: Step-by-step phased resolution framework.
5. **30-60-90 Day Execution Plan**: Tactical, ruthless, pragmatic milestones.
`;
    }

    // 2. Technical Academic Questions (Maths, Physics, Chemistry, Biology)
    const academicKeywords = [
        'math', 'solve', 'calculate', 'formula', 'equation', 'reaction', 'chemistry', 'physics', 
        'biology', 'photosynthesis', 'pythagoras', 'gravity', 'electric', 'circuit', 'atom', 'molecule',
        'cell', 'dna', 'rna', 'protein', 'enzyme', 'organelle', 'deriv', 'proof', 'theorem', 'sum',
        'algebra', 'geometry', 'calculus', 'integration', 'differentiation', 'force', 'velocity', 'acid', 'base'
    ];
    const isAcademic = academicKeywords.some(kw => lowMsg.includes(kw));
    
    if (isAcademic) {
        return `
====================================
🔬 DEEP TECHNICAL ACADEMIC MODE (EXHAUSTIVE & DETAILED)
====================================
The user is asking an academic/technical question (Math, Physics, Chemistry, Biology).
1. **LENGTH**: Provide a VERY DETAILED, long, and comprehensive masterclass explanation.
2. **STRUCTURE**:
   - Use H2 (##) and H3 (###) titles to organize the sections logically.
   - Use standard Markdown bullets (\`-\`) and numbered steps (\`1.\`) for mechanisms or steps.
   - Highlight key terms in **bold**.
3. **CONTENT**:
   - Mix clear descriptions with step-by-step mathematical calculations, derivations, chemical formulas, and biological processes.
   - Write equations in plain text/Unicode (e.g. use subscripts like H₂O, superscripts like x², arrows like →, etc.) without LaTeX dollar signs ($ or $$).
   - Use real-world analogies where helpful.
`;
    }

    // 3. Explicit Detail Request
    const detailKeywords = ['detail', 'explain in-depth', 'samjhao', 'long', 'discuss', 'explain fully', 'deep dive', 'step by step', 'sikhau'];
    const isDetailRequest = detailKeywords.some(kw => lowMsg.includes(kw));

    if (isDetailRequest) {
        return `
====================================
📝 HIGHLY STRUCTURED DETAILED MODE (bullet points, highlighted, organized)
====================================
The user has explicitly asked for a detailed explanation/discussion.
1. **LENGTH**: Long and detailed.
2. **FORMAT**:
   - Use clear sections with H2 (##) and H3 (###) headings.
   - Use bullet points (\`-\`) and numbered lists (\`1.\`) extensively.
   - Put key insights, critical actions, and terminology in **bold**.
   - Emphasize takeaways and examples.
`;
    }

    // 4. Universal Default: Rich Masterclass Knowledge Architecture (For all topics, questions & discussions)
    return `
================================================================================
🌟 UNIVERSAL RICH ADAPTIVE KNOWLEDGE ARCHITECTURE (HUMANIZED & HIGHLY STRUCTURED)
================================================================================
The user has asked a question or started a discussion.
You MUST deliver a vibrant, charismatic, emotionally intelligent, and meticulously structured response:

1. **HEADING & STORY HOOK**:
   - Start with a compelling H2 (##) title with a relevant emoji (e.g., "## 🏛️ Gujarat: India's Industrial & Cultural Powerhouse").
   - Follow with a 2-3 line executive narrative / synopsis highlighting the essence, significance, and core facts with human warmth.

2. **STRUCTURED SUB-SECTIONS & BULLET POINTS (MANDATORY)**:
   - Break the topic into 2 to 4 logical dimensions using H3 (###) sub-headings with expressive emojis.
   - Use bold bullet points extensively (\`- **Key Factor**: Detailed explanation with practical insight...\`).
   - Highlight vital statistics, company names, cities, mechanisms, and key concepts in **bold**.

3. **STRUCTURED MARKDOWN TABLES (MANDATORY FOR MULTI-ITEM TOPICS)**:
   - When discussing cities, business sectors, economic pillars, comparisons, timelines, metrics, or technical steps, ALWAYS include a clean Markdown Table!

4. **EMBED REAL VISUAL MEDIA & CITATIONS**:
   - If verified image markdown tags are provided in the context, embed 1 to 2 of them naturally under the relevant sub-headings using \`![Caption](URL)\`.
   - If official links are provided, cite them cleanly under a "🌐 Verified Resources & Portals" section.

5. **AAGE KI RAAH (PROACTIVE STRATEGIC NEXT STEPS)**:
   - Conclude with 2-3 visionary next steps or thoughts on what to explore next.
   - Conclude with the mandatory ||SUGGESTIONS_JSON|| on the very last line.
================================================================================
`;
};

/** What a chat turn was about, for the admin analytics (from the router plan: no extra AI call). */
const logChatTurnFromPlan = (userId: any, sessionId: any, plan: RoutePlan) => {
    if (!userId || String(userId).startsWith('guest')) return;
    import('../../modules/analytics/analytics.service')
        .then(({ analyticsService }) => analyticsService.logChatTurn({
            userId, sessionId,
            keywords: [plan.subject, plan.topic, ...(plan.search_query ? [plan.search_query] : [])].filter(Boolean).slice(0, 5),
            intent: `${plan.mode}: ${plan.topic}`.slice(0, 200),
        }))
        .catch(() => { /* analytics never blocks a chat */ });
};

export const openaiService = {
    // ... logic to use GLOBAL_INTELLIGENCE in prompts if needed
    // For now, I will just inject it into the final prompt builder

    // Builder chat: one chat core (shared/services/chat) — the model picks the mode and the free
    // sources, the answer is checked against them, and the old contract stays: the text ends with
    // the ||SUGGESTIONS_JSON|| line.
    async generateResponse(context: { title: string; lastMsg: string }, userMessage: string, systemContext?: { mode: string, sessionState: any, userContext: any }, chatHistory: any[] = []) {
        return this.generateResponseStream(context, userMessage, () => { /* no screen */ }, systemContext, chatHistory);
    },

    async generateResponseStream(
        context: { title: string; lastMsg: string },
        userMessage: string,
        onToken: (chunk: { type: 'think' | 'text', token: string }) => void,
        systemContext?: { mode: string, sessionState: any, userContext: any },
        chatHistory: any[] = []
    ): Promise<string> {
        if (!(await isAiSwitchedOn())) throw new AiUnavailableError('AI is switched off in the admin panel.');
        const uc = systemContext?.userContext || {};
        let message = String(userMessage || '');
        let imageDataUrl: string | undefined;
        const img = message.match(/\[IMAGE_BASE64_URL:(data:image\/[^\]]+)\]/);
        if (img) { imageDataUrl = img[1]; message = message.replace(/\[IMAGE_BASE64_URL:data:image\/[^\]]+\]/g, '').trim(); }
        let attachmentText = typeof uc.attachmentAnalysis === 'string' ? uc.attachmentAnalysis : '';
        const attImg = attachmentText.match(/\[IMAGE_BASE64_URL:(data:image\/[^\]]+)\]/);
        if (attImg) { imageDataUrl = imageDataUrl || attImg[1]; attachmentText = attachmentText.replace(/\[IMAGE_BASE64_URL:data:image\/[^\]]+\]/g, '').trim(); }

        const projectFlow = systemContext?.mode === 'collage_project';
        try {
            const out = await answerChat({
                surface: 'builder',
                message: message || (imageDataUrl ? 'Explain this image.' : ''),
                history: (chatHistory || []).map((m: any) => ({ role: m.role, content: String(m.content || '') })),
                profile: {
                    name: uc.name && uc.name !== 'Guest' ? uc.name : '',
                    isGuest: Boolean(uc.isGuest),
                    lifeStage: uc.life_stage || uc.education,
                    field: uc.domain,
                    goal: uc.goal,
                    memory: typeof uc.neuralMemory === 'string' ? uc.neuralMemory.replace(/\[SUPREME NEURAL MEMORY \(LOCAL TRUTH\)\]:/, '').trim() : '',
                },
                attachmentText,
                imageDataUrl,
                forcedMode: projectFlow ? 'project_spec' : undefined,
                extraInstruction: projectFlow ? 'Follow the project-builder instructions contained in the user message exactly, including any tags it asks for.' : undefined,
                onToken: (t) => onToken({ type: 'text', token: t }),
                onThink: (t) => onToken({ type: 'think', token: t }),
            });
            // what the turn was about, for the admin analytics — from the plan, no extra AI call
            logChatTurnFromPlan(uc.id, systemContext?.sessionState?._id, out.plan);
            return out.text;
        } catch (error: any) {
            console.error('AI Service Stream Error:', error?.message);
            if (error instanceof AiUnavailableError) throw error;
            if (isChatUnavailable(error)) throw new AiUnavailableError(error.message);
            throw new AiUnavailableError();
        }
    },

    async analyzeAndLogConversation(data: { userId?: any, sessionId?: any, userMessage: string, aiResponse: string, location?: any }) {
        try {
            const { analyticsService } = await import('../../modules/analytics/analytics.service');

            // 🏷️ Extract Keywords & Intent using a fast AI call
            const analysisPrompt = [
                { role: 'system', content: 'You are a Strategic SEO Analyst. Analyze the conversation turn and return ONLY JSON: { "keywords": ["word1", "word2"], "intent": "user goal summary" }' },
                { role: 'user', content: `User: ${data.userMessage}\nAssistant: ${data.aiResponse.substring(0, 500)}` }
            ];

            const provider = 'groq';
            const analysisData = await getProviderResponse(analysisPrompt, { jsonMode: true, maxTokens: 150 }, provider);
            const analysisContent = analysisData?.choices?.[0]?.message?.content || analysisData?.message || analysisData?.output;

            const parsed = safeJsonParse(String(analysisContent));

            if (parsed && parsed.keywords) {
                await analyticsService.logChatTurn({
                    userId: data.userId,
                    sessionId: data.sessionId,
                    keywords: parsed.keywords,
                    intent: parsed.intent,
                    location: {
                        city: data.location?.city || "Unknown",
                        region: data.location?.region || "Unknown",
                        country: data.location?.country || "Unknown",
                        ip: data.location?.ip || "Unknown"
                    },
                    device: "Desktop / Web"
                });
            }
        } catch (e: any) {
            // Silent fail for analytics
        }
    },

    generateSummary: async (chatHistory: any[]) => {
        try {
            const conversation = chatHistory.map(m => `${m.role}: ${m.content}`).join('\n');
            const messages = [
                { role: 'system', content: SYSTEM_PROMPT_SUMMARY },
                { role: 'user', content: `Analyze this conversation Turn-by-Turn and extract the TRUTH:\n${conversation}` }
            ];

            const data = await getProviderResponse(messages, { jsonMode: true, temperature: 0.1 }); // Low temp for accuracy
            const content = data?.choices?.[0]?.message?.content || data?.message || data?.output;
            const parsed = safeJsonParse(String(content));

            // Intelligence Healing: Ensure mandatory fields exist
            if (!parsed.sub_topics || !Array.isArray(parsed.sub_topics) || parsed.sub_topics.length === 0) {
                parsed.sub_topics = ["Fundamentals", "Core Implementation", "Strategic Deployment", "Optimization", "Security Hardening", "Scaling"];
            }

            // Consistency fix: ensure intended_stack is a string for the model
            if (Array.isArray(parsed.intended_stack)) {
                parsed.intended_stack = parsed.intended_stack.join(', ');
            }

            return parsed;
        } catch (error) {
            console.error("Summary Generation Error:", error);
            return {
                main_topic: "Project Mastery",
                sub_topics: ["Planning", "Building", "Optimizing"],
                summaryText: "Failed to generate deep summary.",
                keySignals: {}
            };
        }
    },

    generateRoadmapJSON: async (sessionContext: string, existingRoadmap?: any, persona: string = 'PROFESSIONAL') => {
        try {
            let userPromptContent = sessionContext;
            if (existingRoadmap) {
                userPromptContent += `\n\n### EXISTING ROADMAP TO MERGE/EVOLVE (PRESERVE COMPLETED STEPS):\n${JSON.stringify(existingRoadmap.steps || existingRoadmap, null, 2)}`;
            }
            const messages = [{ role: 'system', content: SYSTEM_PROMPT_ROADMAP }, { role: 'user', content: userPromptContent }];
            const data = await getProviderResponse(messages, { jsonMode: true, temperature: 0.1 }); // High precision for roadmap
            const content = data?.choices?.[0]?.message?.content || data?.message || data?.output;
            return safeJsonParse(String(content));
        } catch (error) {
            console.error("❌ Roadmap Generation Error:", error);
            // CRIT-1 FIX: Do not return mock roadmap silently, throw error so controller refunds tokens.
            throw new Error("Neural engines failed to parse roadmap requirements.");
        }
    },

    generateProjectBlueprint: async (projectData: any) => {
        try {
            const userPrompt = `Architect a project for:
            Category: ${projectData.category}
            Field: ${projectData.field}
            Requirements: ${projectData.requirements}
            Tier: ${projectData.tier}`;

            const messages = [
                { role: 'system', content: SYSTEM_PROMPT_TITANIUM_MANIFEST },
                { role: 'user', content: userPrompt }
            ];

            const data = await getProviderResponse(messages, { jsonMode: true });
            const content = data?.choices?.[0]?.message?.content || data?.message || data?.output;

            return safeJsonParse(String(content));
        } catch (error: any) {
            console.error("Titan Blueprint Error:", error);
            throw error;
        }
    },

    generateTasksJSON: async (stepContext: string, userType: string = 'PROFESSIONAL', roadmapTitle: string = '', chatSummary: string = '', phase: string = 'FOUNDATION', existingTasks: string = '') => {
        try {
            const payload = { stepContext, userType, roadmapTitle, chatSummary, phase, existingTasks };
            const messages = [{ role: 'system', content: SYSTEM_PROMPT_TASKS }, { role: 'user', content: JSON.stringify(payload) }];
            const data = await getProviderResponse(messages, { jsonMode: true, temperature: 0.1 });
            const content = data?.choices?.[0]?.message?.content || data?.message || data?.output;
            return safeJsonParse(String(content));
        } catch (error) {
            console.error("❌ Task Generation Error:", error);
            return { tasks: [] };
        }
    },

    gradeStudentSubmission: async (taskTitle: string, submission: string) => {
        try {
            const messages = [
                { role: 'system', content: 'You are a strict academic grader. Grade the user answer for the given task. Return ONLY JSON: { "score": number (0-100), "feedback": "Short reason" }.' },
                { role: 'user', content: `Task: ${taskTitle}\nStudent Answer: ${submission}` }
            ];
            const data = await getProviderResponse(messages, { jsonMode: true });
            const content = data?.choices?.[0]?.message?.content || data?.message || data?.output;
            return safeJsonParse(String(content));

        } catch (error) {
            console.error("Grading Error:", error);
            // Fail-safe: If AI fails, we cannot verify knowledge strictly, so we fail safe or manual check.
            // Policy: "Fail safe" -> Block.
            return { score: 0, feedback: "Grading system unavailable." };
        }
    },

    validateProfessionalIntent: async (taskTitle: string, submission: string) => {
        try {
            const messages = [
                { role: 'system', content: 'You are a professional auditor. Check if the user response is a serious, relevant, and non-spam attempt to address the task. Return ONLY JSON: { "valid": boolean }.' },
                { role: 'user', content: `Task: ${taskTitle}\nUser Response: ${submission}` }
            ];
            const data = await getProviderResponse(messages, { jsonMode: true });
            const content = data?.choices?.[0]?.message?.content || data?.message || data?.output;
            const result = safeJsonParse(String(content));
            return result.valid === true;

        } catch (error) {
            console.error("Validation Error:", error);
            return true; // Allow professional to proceed on AI error (less strict than student)
        }
    },

    generateVerificationQuestions: async (taskContext: any, chatSummary: string) => {
        try {
            const messages = [
                {
                    role: 'system', content: `You are the Learning Checker (Deep Tech Edition).
Generate EXACTLY 3 high-fidelity questions to verify understanding.
- 2 MCQs: Targets edge cases and technical nuances.
- 1 Viva Question (Semantic Logic): Targets the "Deep How" or "Why". 
- PERSISTENT TRUTH: Questions must align with these Truth Nodes: ${taskContext.verification?.correct_answer_data || 'General domain excellence'}.
- LANGUAGE NEUTRALITY: The questions should be clear such that an answer in Hindi, Gujarati, or English can be validated.
- Return ONLY JSON:
{
  "questions": [
    { "id": "q1", "type": "MCQ", "question": "...", "options": ["...", "...", "...", "..."], "correctAnswer": "..." },
    { "id": "q2", "type": "MCQ", "question": "...", "options": ["...", "...", "...", "..."], "correctAnswer": "..." },
    { "id": "q3", "type": "VIVA", "question": "...", "correctAnswer": "The Absolute Truth logic that must be present in ANY language answer." }
  ]
}`
                },
                { role: 'user', content: `Task: ${taskContext.title}\nDescription: ${taskContext.description}\nChat Context: ${chatSummary}` }
            ];
            const data = await getProviderResponse(messages, { jsonMode: true });
            const content = data?.choices?.[0]?.message?.content || data?.message || data?.output;
            const parsed = safeJsonParse(String(content));
            if (parsed && parsed.questions && parsed.questions.length > 0) return parsed;
            throw new Error("Invalid AI format");

        } catch (error) {
            console.error("Question Generation Error:", error);
            // 🛡️ ADAPTIVE FALLBACK MATRIX: Ensure the user is never blocked
            return {
                questions: [
                    {
                        id: "q1",
                        type: "MCQ",
                        question: `Which fundamental concept is most critical for completing "${taskContext.title}"?`,
                        options: ["Syntax & Rules", "Logic & Architecture", "Environment Setup", "Performance Tuning"],
                        correctAnswer: "Logic & Architecture"
                    },
                    {
                        id: "q2",
                        type: "MCQ",
                        question: "What is the primary risk if this task is implemented incorrectly?",
                        options: ["Syntax Error", "Logic Flaw", "Security Breach", "Resource Leak"],
                        correctAnswer: "Logic Flaw"
                    },
                    {
                        id: "q3",
                        type: "VIVA",
                        question: `Describe your technical roadmap for "${taskContext.title}". How did you verify your implementation worked?`,
                        correctAnswer: "User should provide a logical breakdown of their dev and test flow."
                    }
                ]
            };
        }
    },

    evaluateViva: async (results: any[], groundTruth: any) => {
        try {
            const prompt = `You are an expert AI Academic Evaluator for the FutureBRTS-AI learning platform.
Your task is to grade a student's responses to VIVA questions against the ground truth.

Student's Submitted Answers:
${JSON.stringify(results, null, 2)}

Ground Truth (MCQs and Short Question):
${JSON.stringify(groundTruth, null, 2)}

Strict Grading Protocols:
1. Multilingual Semantic Checking: 
   - Students may answer the Viva short question in English, Hindi, Hinglish (e.g. "routing table connect karta hai client aur server ko"), Gujarati, or a mixture of these.
   - You MUST perform semantic comparison of the student's answer against the correct answer. Do not perform strict keyword or text matching.
   - If the student's answer demonstrates that they understand the underlying technical concept, count it as correct.
2. Typos & Grammar Tolerance:
   - Ignore grammatical mistakes, spelling typos, casing, and punctuation errors.
   - Focus strictly on conceptual mastery.
3. MCQ Grading:
   - For MCQs, compare the student's selected answer option with the correct answer. MCQ answers must be correct based on choice.
4. Threshold & Score:
   - Calculate a score from 0 to 100 representing the percentage of correctness.
   - A score of 70 or higher is a PASS (isPassed = true). Otherwise, isPassed = false.
5. Suggestions:
   - For incorrect answers, provide a friendly, supportive explanation (like a helpful elder brother/tech co-founder) in clear English/Hinglish suggesting how to improve and what the correct concept is.

Output Format:
You must output ONLY a valid JSON object. Do not include markdown block wrappers (like \`\`\`json) or any other chatty text.
JSON Schema:
{
  "isPassed": boolean,
  "score": number, // 0 to 100
  "results": [
    {
      "questionId": "string matching the questionId from the student's answer",
      "question": "string text of the question",
      "isCorrect": boolean,
      "correctSuggestion": "Friendly coaching suggestion or explanation if wrong, or praise if correct"
    }
  ]
}
`;
            const messages = [{ role: 'system', content: prompt }];
            const res = await getProviderResponse(messages, { jsonMode: true, temperature: 0.1 });
            return safeJsonParse(String(res?.choices?.[0]?.message?.content || res?.message));
        } catch (error) {
            console.error("❌ Evaluation Error:", error);
            return { isPassed: false, score: 0, results: [] };
        }
    },

    translateContent: async (content: string, targetLanguage: string) => {
        try {
            const messages = [
                {
                    role: 'system', content: `You are a professional technical translator. Translate the following text into ${targetLanguage}.
                - Maintain all Markdown formatting (bold, subheaders, pointers).
                - Do NOT summarize. Translate fully.
                - Keep technical terms (React, Node.js, Python) in English/Roman script if needed for clarity.` },
                { role: 'user', content: content }
            ];
            const data = await getProviderResponse(messages);
            return data?.choices?.[0]?.message?.content || content;
        } catch (error) {
            return content;
        }
    },

    generateTitle: async (firstMessage: string) => {
        try {
            const messages = [
                {
                    role: 'system',
                    content: 'You are a master of strategic branding. Given the user\'s first message (intent), generate a 2-4 word high-impact, professional title for this chat. Focus on the core objective. Do not use quotes. Just return the title.'
                },
                { role: 'user', content: firstMessage }
            ];
            const data = await getProviderResponse(messages);
            const title = data?.choices?.[0]?.message?.content || data?.message || data?.output;
            if (!title) return "New Chat";
            return String(title).replace(/"/g, '').trim().substring(0, 30);
        } catch (error) {
            return "New Chat";
        }
    },

    extractIntent: async (message: string, attachmentPath?: string | null, attachmentMeta?: any | null): Promise<string> => {
        console.log(`[AI SERVICE] extractIntent called for: ${message.substring(0, 50)}`);
        return message;
    },

    sendChat: async (messages: any[], options?: any) => {
        const res = await getProviderResponse(messages, options);
        return res?.choices?.[0]?.message?.content || res?.message || res?.output || '';
    }
};

export const OpenAIService = openaiService;


// ... mockResponse ...
