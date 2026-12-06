# FutureBuilder Chat Systems - Master Implementation Plan
## Builder Chat (Business Hacker) + Tutor Chat (Minerva Education OS)

---

## 🎯 **VISION STATEMENT**

| Chat System | Core Mission | Target Experience |
|-------------|--------------|-------------------|
| **Builder Chat** | "Tiger Business Hacker War Room" — Real competitor intelligence, actionable growth hacks | User drops competitor name/location → Gets live Meta ads, GMB data, website tech stack, marketplace presence, customer sentiment → Ranked exploit playbook |
| **Tutor Chat (Minerva)** | "Master Blaster Teacher" — Real teacher feel, scientifically accurate, visual-first | Every concept → Diagram + 3D model + Video + Interactive sim + Voice + Mermaid flowchart — feels like a legend teacher wrote it |

---

## 🏗️ **BUILDER CHAT — PHASED ARCHITECTURE**

### **PHASE 1: LIVE INTELLIGENCE LAYER** ✅ **DONE & DEPLOYED**

| Component | Status | Details |
|-----------|--------|---------|
| Multi-source Search | ✅ | Brave → Bing → SerpAPI → Google CSE → DuckDuckGo fallback |
| Credibility Scoring | ✅ | Domain authority (gov/edu > official > medium > low) + recency + snippet quality |
| Caching | ✅ | 5-min search, 1-min live feeds |
| Fact Checking | ✅ | `factCheck(claim)` with sources |
| Live Feeds | ✅ | Stocks (Yahoo), News (Bing), Govt portals, Academic (Crossref) |
| Builder Integration | ✅ | Injected in `generateResponse` + `generateResponseStream` |
| Auto-detection | ✅ | Business, news, ticker, academic, govt, stock queries |

**API Keys Needed (env):**
```
BRAVE_SEARCH_API_KEY=
BING_SEARCH_API_KEY=
SERPAPI_KEY=
GOOGLE_CSE_API_KEY=
GOOGLE_CSE_ID=
```

---

### **PHASE 2: SPECIALIZED PERSONA SYSTEM** 🔄 **BACKEND READY, STREAMING BUG + FRONTEND PENDING**

#### **2A: Persona Registry (✅ Created - `personaConfig.ts`)**

| Persona | Icon | Core Expertise | Trigger Keywords |
|---------|------|----------------|------------------|
| `business_strategist` | 🐅 | GTM, fundraising, competitive intel, unit economics | business, startup, strategy, gtm, fundraising, competitor, market entry, cac, ltv |
| `senior_engineer` | ⚙️ | System design, scalability, code review, tech debt, k8s | architecture, system design, scalability, microservices, kubernetes, database, performance |
| `legal_expert` | ⚖️ | Contracts, compliance, IP, GDPR/DPDP, fundraising legal | contract, legal, compliance, gdpr, privacy, nda, ip, patent, trademark, term sheet |
| `medical_expert` | 🏥 | Clinical knowledge, guidelines, pharmacology, health tech | medical, clinical, diagnosis, treatment, drug, guideline, fda, clinical trial |
| `financial_analyst` | 📊 | Valuation, DCF, comps, M&A, portfolio, risk | valuation, dcf, financial model, equity research, earnings, ma, ipo, wacc |
| `product_manager` | 📱 | PRD, roadmap, metrics, experimentation, growth | product, prd, roadmap, metrics, experiment, a/b test, user research, okr |

#### **2B: Auto-Detection Logic (✅ Implemented)**
```typescript
detectPersonaFromQuery(query: string): PersonaId | null
// Scores each persona by keyword match length, picks highest
```

#### **2C: Explicit Selection (Frontend Needed)**
```typescript
// Frontend sends: systemContext.userContext.selectedPersona = "business_strategist"
```

#### **2D: Tool Access Control (Config Ready, Enforcement Pending)**

| Tool | Business Strategist | Senior Engineer | Legal | Medical | Financial | PM |
|------|---------------------|-----------------|-------|---------|-----------|-----|
| webSearch | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| liveIntelligence | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| financialTicker | ✅ | ❌ | ❌ | ❌ | ✅ | ❌ |
| businessHacker | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| omniGrounding | ✅ | ❌ | ✅ | ❌ | ✅ | ❌ |
| codeExecution | ❌ | ✅ | ❌ | ❌ | ✅ | ✅ |
| documentGeneration | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| fileUpload | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

#### **2E: Model Preferences per Persona**
```typescript
business_strategist:  preferred: [groq, nvidia, openai],     fallback: [anthropic, gemini]
senior_engineer:      preferred: [groq, nvidia, anthropic],  fallback: [gemini, openrouter]
legal_expert:         preferred: [anthropic, openai, groq],  fallback: [gemini]
medical_expert:       preferred: [anthropic, openai, groq],  fallback: [gemini]
financial_analyst:    preferred: [groq, nvidia, openai],     fallback: [anthropic, gemini]
product_manager:      preferred: [groq, nvidia, openai],     fallback: [anthropic, gemini]
```

---

### **PHASE 3: REAL COMPETITOR INTELLIGENCE ENGINE** 🎯 **CORE BUSINESS HACKER FEATURE**

#### **3A: Data Sources to Integrate**

| Data Type | Source | Method | Frequency |
|-----------|--------|--------|-----------|
| **Google GMB** | Places API / SerpAPI | Place details, reviews, photos, popular times | Real-time |
| **Meta Ads Library** | Facebook Graph API / SerpAPI | Active ads, creative, targeting hints, spend estimates | Daily |
| **Website Tech Stack** | BuiltWith / Wappalyzer API / HTML scrape | CMS, analytics, ads, hosting, CDN, frameworks | Weekly |
| **Traffic Estimates** | SimilarWeb API / Semrush API / SerpAPI | Visits, sources, geography, engagement | Monthly |
| **Marketplace Presence** | Amazon/Flipkart/Meesho search APIs | Listings, ratings, pricing, BS rank | Daily |
| **Local Citations** | BrightLocal / Yext / manual scrape | NAP consistency, directory listings | Weekly |
| **Review Sentiment** | Google Reviews API / Trustpilot / G2 | Aspect-based sentiment, complaint patterns | Real-time |
| **SEO/Keywords** | Ahrefs / Semrush / DataForSEO API | Organic keywords, backlinks, content gaps | Weekly |
| **Email/Ads Spy** | MailCharts / Panoramata / custom | Email campaigns, ad creatives, funnels | Daily |

#### **3B: New Service — `competitorIntel.service.ts`**

```typescript
interface CompetitorProfile {
  businessName: string;
  location: { lat: number; lng: number; address: string };
  gmb: GMBData;
  metaAds: MetaAd[];
  website: WebsiteTechStack;
  traffic: TrafficEstimate;
  marketplaces: MarketplaceListing[];
  reviews: ReviewSentiment;
  seo: SEOProfile;
  citations: Citation[];
  // Computed
  weaknessScore: number;      // 0-100
  opportunityScore: number;   // 0-100
  exploitPlaybook: Exploit[];
}

interface Exploit {
  type: 'traffic_hijack' | 'conversion_arbitrage' | 'retention_engine' | 'review_velocity' | 'content_gap' | 'ad_angle';
  title: string;
  description: string;
  effort: 'low' | 'medium' | 'high';
  impact: 'low' | 'medium' | 'high';
  timeline: string;           // "7 days", "30 days"
  steps: string[];
  kpis: string[];
  toolsNeeded: string[];
}
```

#### **3C: Integration Flow**

```
User Input: "Analyze competitor: 'Sharma Sweets, Sector 18, Noida'"
         ↓
1. Extract business name + location (NLP + geocoding)
         ↓
2. Parallel fetch from ALL sources (Promise.all)
   - GMB → Places API
   - Meta Ads → Ads Library API
   - Website → Wappalyzer + scrape
   - Traffic → SimilarWeb
   - Marketplaces → Search APIs
   - Reviews → Google Reviews + Trustpilot
   - SEO → DataForSEO
         ↓
3. Normalize & score (credibility weighting)
         ↓
4. Generate Exploit Playbook (LLM + templates)
         ↓
5. Inject into Business Strategist persona prompt
         ↓
6. Return structured dossier + ||SUGGESTIONS_JSON||
```

#### **3D: Required API Keys (New)**
```
GOOGLE_PLACES_API_KEY=
FACEBOOK_ACCESS_TOKEN=
SIMILARWEB_API_KEY=
SEMRUSH_API_KEY=
DATAFORSEO_LOGIN=
DATAFORSEO_PASSWORD=
BUILTWITH_API_KEY=
WAPPALYZER_API_KEY=
TRUSTPILOT_API_KEY=
BRIGHTLOCAL_API_KEY=
```

---

### **PHASE 4: ADVANCED WAR ROOM FEATURES**

| Feature | Description | Priority |
|---------|-------------|----------|
| **Continuous Monitoring** | Webhook/polling for competitor changes → auto-alert | High |
| **Ad Creative Generator** | AI generates counter-ads based on competitor gaps | Medium |
| **Review Response Bot** | Drafts replies to negative reviews using sentiment | Medium |
| **Local SEO Optimizer** | GMB post scheduler, Q&A seeder, photo uploader | High |
| **Marketplace Spy** | Tracks competitor pricing, stock, BS rank changes | High |
| **Funnel Reconstructor** | From ad → landing page → checkout → email sequence | Medium |
| **Partnership Mapper** | Finds supplier/vendor/cross-promo opportunities | Low |
| **Regulatory Watch** | Monitors local govt tenders, licenses, policy changes | Medium |

---

## 🎓 **TUTOR CHAT (MINERVA) — PHASED ARCHITECTURE**

### **PHASE 1: LIVE INTELLIGENCE FOR EDUCATION** ✅ **DONE**

| Component | Status |
|-----------|--------|
| Education-focused live search | ✅ Injected in `getMinervaChat` + `executeProductionLearningEngine` |
| Auto-detection (news, academic, exam, govt) | ✅ |
| Exam/syllabus change alerts | ✅ Via live intelligence |
| Govt scheme/policy updates | ✅ For commerce, economics, polity |

---

### **PHASE 2: REAL VIRTUAL LAB ENGINE** 🎯 **CORE FEATURE — NOT STARTED**

#### **2A: Architecture — `realVirtualLabEngine.ts`**

```typescript
interface VirtualLabConfig {
  // 1. PhET Interactive Simulations (iframe embed)
  phet: {
    simulationId: string;           // e.g., "forces-and-motion-basics"
    embedUrl: string;               // https://phet.colorado.edu/sims/html/.../en.html
    fallbackUrl: string;            // Offline mirror
    params: Record<string, any>;    // Pre-set sliders for concept
  };
  
  // 2. Sketchfab 3D Models (Three.js GLTF loader)
  sketchfab: {
    modelId: string;                // e.g., "e4b3e83b3e944b94a2b270a4484931a7"
    viewerUrl: string;              // https://sketchfab.com/models/.../embed
    annotations: Annotation[];      // Clickable labels on model
    autoRotate: boolean;
    cameraPresets: CameraPreset[];  // Pre-defined views
  };
  
  // 3. YouTube Data API v3 (Verified educational channels)
  youtube: {
    videoId: string;
    channelId: string;              // Verified: KhanAcademy, NPTEL, TED-Ed, etc.
    startTime: number;              // Deep link to concept
    endTime: number;
    captions: boolean;
    playlistId?: string;            // Full course playlist
  };
  
  // 4. Custom Three.js Simulations (Physics/Math accurate)
  custom: {
    type: 'physics' | 'math' | 'chemistry' | 'biology';
    engine: 'cannon-es' | 'ammo.js' | 'rapier' | 'custom';
    config: SimulationConfig;       // Sliders, outputs, equations
    visualMapping: VisualElement[]; // Particles, graphs, vectors
  };
  
  // 5. Mermaid Diagrams (Flowcharts, sequences, state machines)
  mermaid: {
    schema: string;                 // Valid mermaid.js code
    theme: 'default' | 'dark' | 'forest' | 'neutral';
    interactive: boolean;           // Click nodes → details
  };
  
  // 6. GeoGebra / Desmos (Math visualizations)
  interactive: {
    type: 'geogebra' | 'desmos';
    query: string;                  // Equation or construction
    params: Record<string, number>; // Slider defaults
  };
  
  // 7. Voice/TTS (ElevenLabs / Azure Speech)
  voice: {
    script: string;                 // Teacher-style narration
    voiceId: string;                // ElevenLabs voice
    language: string;               // en-IN, hi-IN, gu-IN
    speed: number;
  };
  
  // 8. Assessment Integration
  assessment: {
    mcqs: MCQ[];
    shortAnswer: ShortQ[];
    viva: VivaQ[];
    adaptiveDifficulty: boolean;
  };
}
```

#### **2B: Subject-Specific Configurations**

| Subject | PhET Sims | Sketchfab Models | Custom Three.js | YouTube Channels |
|---------|-----------|------------------|-----------------|------------------|
| **Physics** | forces, gravity, energy, pendulum, projectile, waves, optics, circuits, charge, capacitor | solar system, particle detector, engine, telescope | Projectile motion, wave interference, EM field viz, circuit sim | KhanAcademy, NPTEL, PhysicsWallah, Veritasium |
| **Chemistry** | build-atom, build-molecule, balancing, reactants, ph-scale, concentration, molarity, beer-law, states-matter, gas-properties | H2O, glucose, benzene, caffeine, DNA, protein, aspirin, NaCl crystal | Molecular builder, titration curve, orbital viz, reaction kinetics | KhanAcademy, NPTEL, NileRed, CrashCourse |
| **Biology** | natural-selection, neuron, gene-expression, greenhouse | cell, mitochondria, DNA, heart, brain, eye, ear, kidney, lung | Cell division, neural network, blood flow, photosynthesis | KhanAcademy, NPTEL, AmoebaSisters, CrashCourse |
| **Mathematics** | fractions, ratio, area (PhET math) | 3D surfaces, geometric solids, fractals | Function grapher, vector field, complex plane, topology | KhanAcademy, NPTEL, 3Blue1Brown, MathAntics |

#### **2C: Content Generation Pipeline**

```
Student Query: "Explain photosynthesis with diagram and 3D model"
         ↓
1. analyzeStudentInput() → subject=biology, concept=photosynthesis
         ↓
2. planVisualizationAndResources() → 
   - phet: "greenhouse" (photosynthesis sim)
   - sketchfab: "chloroplast 3d model"
   - youtube: "photosynthesis animation" (KhanAcademy)
   - mermaid: flowchart of light/calvin cycle
   - custom: particle sim of O2 bubbles
         ↓
3. retrieve3DModel() → Sketchfab API → validated model ID
         ↓
4. resolveYouTubeVideo() → YouTube Data API v3 → verified educational channel
         ↓
5. verifyAndGenerateExplanation() → LLM generates teacher-style Hinglish explanation
         ↓
6. validateContentAndConfidence() → QA engine scores >90% or regenerate
         ↓
7. Build VirtualLabConfig + inject into response metadata
         ↓
8. Frontend renders: Text + Mermaid + PhET iframe + Sketchfab embed + YouTube + Three.js canvas + Voice button
```

#### **2D: Required API Keys**
```
SKETCHFAB_API_TOKEN=
YOUTUBE_DATA_API_KEY=
ELEVENLABS_API_KEY=           # For TTS
AZURE_SPEECH_KEY=             # Alternative TTS
AZURE_SPEECH_REGION=
```

---

### **PHASE 3: PEDAGOGICAL INTELLIGENCE & RAG**

#### **3A: Knowledge Graph (Cross-Session Memory)**

```typescript
interface StudentKnowledgeGraph {
  studentId: string;
  nodes: ConceptNode[];         // Concepts learned, mastery level
  edges: ConceptEdge[];         // Prerequisites, relationships
  gaps: KnowledgeGap[];         // Detected weak areas
  learningPath: LearningPath;   // Personalized curriculum
  spacedRepetition: SRSchedule; // Anki-style review schedule
}

interface ConceptNode {
  conceptId: string;            // e.g., "photosynthesis_light_reactions"
  subject: string;
  mastery: 0-100;               // Validated by assessments
  lastReviewed: Date;
  nextReview: Date;
  confidence: number;
  sources: string[];            // Which sessions covered this
}
```

#### **3B: RAG Pipeline for Education**

```
1. Curriculum Corpus Ingestion
   - NCERT PDFs (Class 6-12) → chunk → embed → vector DB
   - State board textbooks → chunk → embed
   - JEE/NEET previous papers → chunk → embed
   - Verified educational sites (DIKSHA, ePathshala) → chunk → embed
   
2. Query-Time Retrieval
   Student asks: "How does CRISPR work?"
   → Embed query
   → Vector search (top-k=10) with subject filter
   → Re-rank by: grade_level, board, curriculum alignment
   → Inject as context for LLM
   
3. Hallucination Guard
   → Every factual claim must have citation from corpus
   → Validation engine cross-checks against trusted sources
   → Confidence score < 90% → regenerate
```

#### **3C: Adaptive Teaching Engine**

| Feature | Implementation |
|---------|----------------|
| **Learning Style Detection** | Track: visual vs textual vs interactive preference → adapt content_layers |
| **Difficulty Calibration** | Bayesian knowledge tracing → adjust explanation depth |
| **Misconception Detection** | Pattern match wrong answers → targeted remediation |
| **Spaced Repetition** | SM-2 algorithm → schedule reviews in chat + notifications |
| **Goal-Based Path** | "JEE Physics in 6 months" → backward design → daily missions |
| **Peer Comparison** | Anonymous percentile on concept mastery → motivation |

---

### **PHASE 4: MULTIMODAL & PRODUCTION FEATURES**

| Feature | Tech Stack | Priority |
|---------|------------|----------|
| **Real-time Voice Chat** | WebRTC + ElevenLabs streaming TTS + Whisper STT | High |
| **Handwriting Recognition** | Canvas + Google Vision / custom CNN | Medium |
| **AR/VR Lab Mode** | WebXR + Three.js + Sketchfab AR | Low |
| **Collaborative Study Rooms** | Yjs + WebRTC + shared whiteboard | Medium |
| **Offline-First PWA** | Service Worker + IndexedDB + background sync | High |
| **Parent/Teacher Dashboard** | Separate portal with progress analytics | Medium |
| **Print/PDF Export** | Puppeteer server-side rendering | Low |
| **Multi-language (12 Indian)** | NLLB-200 / IndicTrans2 + voice per language | High |

---

## 🔧 **SHARED INFRASTRUCTURE (Both Chats)**

### **RAG & Vector Database**
```
Architecture: PostgreSQL + pgvector OR Pinecone / Weaviate / Qdrant
Collections:
  - builder_knowledge (business cases, frameworks, templates)
  - tutor_curriculum (NCERT, boards, competitive exams)
  - user_memories (cross-session, per-user, encrypted)
  - competitor_intel (cached competitor profiles)
  - web_cache (live intelligence results, 5-min TTL)
```

### **Caching Strategy**
| Layer | TTL | Invalidation |
|-------|-----|--------------|
| L1: In-memory (Node) | 1 min | Manual |
| L2: Redis | 5 min | TTL + tag-based |
| L3: PostgreSQL | 24 hr | Cron + webhook |
| L4: Vector DB | Permanent | Re-embed on corpus update |

### **Observability**
```
- Langfuse / LangSmith for LLM tracing
- Custom events: persona_switch, lab_opened, exploit_generated
- Metrics: latency_p50/p95, token_cost, user_satisfaction (thumbs up/down)
- Alerts: confidence < 80%, provider failures, API quota exceeded
```

---

## 📋 **IMPLEMENTATION SEQUENCE (Recommended)**

### **Sprint 1 (Week 1-2): Builder Phase 3 Core**
- [ ] Create `competitorIntel.service.ts`
- [ ] Integrate Google Places API (GMB)
- [ ] Integrate Facebook Ads Library API
- [ ] Integrate Wappalyzer/BuiltWith (website tech)
- [ ] Build Exploit Playbook generator
- [ ] Wire into Business Strategist persona
- [ ] Test with 5 real competitors

### **Sprint 2 (Week 3-4): Builder Phase 3+4 + Fixes**
- [ ] Add SimilarWeb/Semrush (traffic)
- [ ] Add marketplace search (Amazon/Flipkart)
- [ ] Add review sentiment analysis
- [ ] Fix Phase 2 streaming bug in openai.service.ts
- [ ] Build Frontend Persona Selector UI
- [ ] Deploy & QA with real users

### **Sprint 3 (Week 5-6): Tutor Phase 2 Core**
- [ ] Create `realVirtualLabEngine.ts`
- [ ] PhET iframe embed system
- [ ] Sketchfab API + Three.js GLTF loader
- [ ] YouTube Data API v3 integration (verified channels only)
- [ ] Custom Three.js sim engine (cannon-es physics)
- [ ] Mermaid interactive diagrams

### **Sprint 4 (Week 7-8): Tutor Phase 2+3**
- [ ] ElevenLabs TTS integration
- [ ] Subject-specific lab configs (Physics, Chem, Bio, Math)
- [ ] RAG pipeline: NCERT ingestion → vector DB
- [ ] Knowledge Graph schema + student tracking
- [ ] Validation engine integration

### **Sprint 5 (Week 9-10): Polish & Scale**
- [ ] Cross-session memory for both chats
- [ ] Observability dashboard
- [ ] Load testing & cost optimization
- [ ] Multi-language support (Hindi, Gujarati, Marathi)
- [ ] Documentation & API specs

---

## 💰 **ESTIMATED COSTS (Monthly at Scale)**

| Service | Est. Monthly Cost | Notes |
|---------|-------------------|-------|
| **Search APIs** | $200-500 | Brave $49, Bing $100, SerpAPI $50, Google CSE $100 |
| **Competitor Intel APIs** | $500-2000 | Places $200, Facebook $0, SimilarWeb $500, Semrush $200, DataForSEO $100 |
| **Sketchfab** | $0-50 | Free tier sufficient |
| **YouTube Data API** | $0 | Free quota (10k units/day) |
| **ElevenLabs TTS** | $100-500 | $0.18/1k chars |
| **Vector DB (Pinecone)** | $70-500 | Starter $70, Scale $500 |
| **LLM Providers** | $500-3000 | Groq free tier, NVIDIA free, OpenAI/Anthropic pay-per-use |
| **Redis/PostgreSQL** | $50-200 | Managed cloud |
| **Total** | **$1,420 - $7,100** | Depending on usage |

---

## ✅ **DEFINITION OF DONE (Per Phase)**

| Phase | Builder Chat | Tutor Chat |
|-------|--------------|------------|
| **Phase 1** | Live search + feeds working ✅ | Live education search working ✅ |
| **Phase 2** | 6 personas + auto-detect + selector UI + tool enforcement | Real Virtual Lab: PhET + Sketchfab + YouTube + Custom Three.js + Mermaid + Voice |
| **Phase 3** | Full competitor dossier (GMB, Meta, Website, Traffic, Marketplace, Reviews, SEO) + Exploit Playbook | RAG + Knowledge Graph + Spaced Repetition + Adaptive Teaching |
| **Phase 4** | Monitoring + Ad Generator + Review Bot + Local SEO + Funnel Reconstructor | Voice Chat + AR/VR + Collaborative + Offline PWA + Multi-lang + Parent Dashboard |

---

## 🚀 **NEXT IMMEDIATE ACTIONS**

1. **Fix Phase 2 streaming bug** in `openai.service.ts` (duplicate persona injection)
2. **Commit & push Phase 2 backend** (personaConfig.ts + openai modifications)
3. **Create `competitorIntel.service.ts`** — start with GMB + Meta Ads + Website tech
4. **Build Frontend Persona Selector** (dropdown in Builder chat header)
5. **Create `realVirtualLabEngine.ts`** — PhET iframe + Sketchfab embed first

---

**This plan is exhaustive. Every component is specified with interfaces, data sources, APIs, and sequence. Ready to execute sprint by sprint.**