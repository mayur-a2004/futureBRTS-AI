import { getDynamicConfig, setDynamicConfig } from '../../../shared/utils/dynamicConfig';
import { getProviderResponse } from '../../../shared/services/openai.service';
import axios from 'axios';
import * as crypto from 'crypto';

/**
 * Media & Language Engine (Track V)
 * - YouTube Data API v3 with channel allow-list
 * - Sketchfab 3D model search with caching
 * - Mermaid diagram generator (AI → JSON → validated Mermaid)
 * - Smart Board drawing steps
 * - Language preference per user (R13)
 */

interface YouTubeVideo {
    videoId: string;
    title: string;
    channelTitle: string;
    channelId: string;
    thumbnail: string;
    duration: string;
    viewCount: number;
    publishedAt: string;
    language: string;
    relevanceScore: number;
}

interface SketchfabModel {
    uid: string;
    name: string;
    viewerUrl: string;
    thumbnails: { url: string; width: number; height: number }[];
    viewCount: number;
    user: { username: string; displayName: string };
    tags: string[];
    isEmbeddable: boolean;
    relevanceScore: number;
}

interface MermaidDiagram {
    code: string;
    type: 'flowchart' | 'sequence' | 'class' | 'state' | 'er' | 'journey' | 'gantt' | 'pie' | 'gitgraph' | 'mindmap';
    labels: string[];
    language: string;
    isValid: boolean;
    validationError?: string;
}

interface SmartBoardStep {
    primitive: 'line' | 'arrow' | 'circle' | 'rect' | 'curve' | 'label' | 'highlight' | 'step';
    params: Record<string, any>;
    label?: string;
    language?: string;
}

export const mediaLanguageEngine = {
    // ---------------------------------------------------------
    // 1. YouTube Search with Language & Channel Allow-List
    // ---------------------------------------------------------
    async searchYouTube(query: string, language: string = 'english', maxResults: number = 5): Promise<YouTubeVideo[]> {
        const apiKey = await getDynamicConfig('YOUTUBE_API_KEY');
        if (!apiKey) {
            console.warn('[MediaEngine] YOUTUBE_API_KEY not configured');
            return [];
        }

        // Get trusted channels for language
        const trustedChannels = await this.getTrustedChannels(language);

        // Build search query with language hints
        const langKeywords = this.getLanguageKeywords(language);
        const searchQuery = `${query} ${langKeywords.join(' ')} explanation animation`;

        try {
            const url = `https://www.googleapis.com/youtube/v3/search`;
            const params = {
                part: 'snippet',
                q: searchQuery,
                type: 'video',
                maxResults: Math.min(maxResults * 3, 50), // Fetch more to filter
                safeSearch: 'strict',
                videoEmbeddable: 'true',
                videoSyndicated: 'true',
                videoDuration: 'medium', // 4-20 minutes
                relevanceLanguage: language,
                key: apiKey
            };

            const response = await axios.get(url, { params, timeout: 10000 });
            const items = response.data.items || [];

            // Process and score videos
            const videos: YouTubeVideo[] = items.map((item: any) => ({
                videoId: item.id.videoId,
                title: item.snippet.title,
                channelTitle: item.snippet.channelTitle,
                channelId: item.snippet.channelId,
                thumbnail: item.snippet.thumbnails.high?.url || item.snippet.thumbnails.medium?.url,
                duration: '', // Would need separate call
                viewCount: 0,
                publishedAt: item.snippet.publishedAt,
                language: this.detectVideoLanguage(item.snippet.title, item.snippet.description),
                relevanceScore: 0
            }));

            // Score and filter
            const scored = videos.map(v => ({
                ...v,
                relevanceScore: this.scoreVideo(v, query, trustedChannels)
            }));

            // Sort by relevance, prefer trusted channels
            scored.sort((a, b) => {
                const aTrusted = trustedChannels.includes(a.channelId);
                const bTrusted = trustedChannels.includes(b.channelId);
                if (aTrusted !== bTrusted) return aTrusted ? -1 : 1;
                return b.relevanceScore - a.relevanceScore;
            });

            // Get duration for top results
            const topVideoIds = scored.slice(0, maxResults).map(v => v.videoId).join(',');
            if (topVideoIds) {
                try {
                    const detailsResponse = await axios.get('https://www.googleapis.com/youtube/v3/videos', {
                        params: {
                            part: 'contentDetails,statistics',
                            id: topVideoIds,
                            key: apiKey
                        },
                        timeout: 10000
                    });

                    const detailsMap = new Map<string, { duration: string; viewCount: number }>(
                        (detailsResponse.data.items || []).map((item: any) => [
                            item.id,
                            {
                                duration: item.contentDetails.duration,
                                viewCount: parseInt(item.statistics.viewCount || '0')
                            }
                        ])
                    );

                    scored.forEach(v => {
                        const det = detailsMap.get(v.videoId);
                        if (det) {
                            v.duration = det.duration;
                            v.viewCount = det.viewCount;
                        }
                    });
                } catch (e) {
                    console.warn('[MediaEngine] Failed to fetch video details:', e);
                }
            }

            return scored.slice(0, maxResults);
        } catch (err: any) {
            console.error('[MediaEngine] YouTube search error:', err.message);
            return [];
        }
    },

    getLanguageKeywords(language: string): string[] {
        const keywords: Record<string, string[]> = {
            english: ['english', 'explanation', 'tutorial', 'lesson', 'animation'],
            hindi: ['hindi', 'हिंदी', 'explanation', 'ट्यूटोरियल', 'समझाया'],
            gujarati: ['gujarati', 'ગુજરાતી', 'explanation', 'समजावणી', 'animation'],
            marathi: ['marathi', 'मराठी', 'explanation', 'समजावून', 'animation'],
            tamil: ['tamil', 'தமிழ்', 'explanation', 'animation'],
            telugu: ['telugu', 'తెలుగు', 'explanation', 'animation'],
            bengali: ['bengali', 'বাংলা', 'explanation', 'animation'],
            kannada: ['kannada', 'ಕನ್ನಡ', 'explanation', 'animation']
        };
        return keywords[language.toLowerCase()] || keywords.english;
    },

    detectVideoLanguage(title: string, description: string): string {
        const text = (title + ' ' + description).toLowerCase();
        const langPatterns: Record<string, RegExp[]> = {
            hindi: [/hindi|हिंदी|हिन्दी/],
            gujarati: [/gujarati|ગુજરાતી/],
            marathi: [/marathi|मराठी/],
            tamil: [/tamil|தமிழ்/],
            telugu: [/telugu|తెలుగు/],
            bengali: [/bengali|বাংলা/],
            kannada: [/kannada|ಕನ್ನಡ/]
        };

        for (const [lang, patterns] of Object.entries(langPatterns)) {
            if (patterns.some(p => p.test(text))) return lang;
        }
        return 'english';
    },

    scoreVideo(video: YouTubeVideo, query: string, trustedChannels: string[]): number {
        let score = 0;
        const queryLower = query.toLowerCase();
        const titleLower = video.title.toLowerCase();
        const channelLower = video.channelTitle.toLowerCase();

        // Query relevance
        queryLower.split(' ').forEach(word => {
            if (word.length > 2) {
                if (titleLower.includes(word)) score += 10;
                if (channelLower.includes(word)) score += 5;
            }
        });

        // Trusted channel boost
        if (trustedChannels.includes(video.channelId)) score += 50;

        // Educational keywords
        const eduTerms = ['explanation', 'tutorial', 'lesson', 'animation', 'concept', 'solved', 'ncert', 'cbse', 'board'];
        eduTerms.forEach(term => {
            if (titleLower.includes(term)) score += 15;
        });

        // Duration preference (4-15 min ideal)
        // Would check duration if available

        // View count (capped)
        score += Math.min(video.viewCount / 10000, 20);

        // Recency (newer slightly preferred)
        const ageDays = (Date.now() - new Date(video.publishedAt).getTime()) / (1000 * 60 * 60 * 24);
        if (ageDays < 365) score += 10;

        return score;
    },

    async getTrustedChannels(language: string): Promise<string[]> {
        const channelsSetting = await getDynamicConfig(`YOUTUBE_TRUSTED_CHANNELS_${language.toUpperCase()}`);
        if (channelsSetting) {
            try {
                return JSON.parse(channelsSetting);
            } catch {}
        }

        // Default trusted channels per language
        const defaults: Record<string, string[]> = {
            english: ['UCNvsIonJdJ5E4EXMa65cYow', 'UCsooa4yRKGN_zEE8iknghZA', 'UCX6b17PVsYBQ0ip5gyeme-Q'], // Khan Academy, etc.
            hindi: ['UCy6D9dJP3ZjlNcWY7SYrS5Q', 'UC3vV7hJ9TJnJZo9YsYnX0yA'], // Hindi channels
            gujarati: ['UCGujaratiChannels']
        };
        return defaults[language.toLowerCase()] || [];
    },

    // Admin: Add/remove trusted channel
    async updateTrustedChannels(language: string, channelIds: string[]): Promise<void> {
        await setDynamicConfig(`YOUTUBE_TRUSTED_CHANNELS_${language.toUpperCase()}`, JSON.stringify(channelIds));
    },

    // ---------------------------------------------------------
    // 2. Sketchfab 3D Model Search with Caching
    // ---------------------------------------------------------
    async searchSketchfab(query: string, language: string = 'english', maxResults: number = 10): Promise<SketchfabModel[]> {
        // Check cache first
        const cacheKey = `sketchfab:${language}:${query.toLowerCase().replace(/\s+/g, '_')}`;
        const cached = await getDynamicConfig(cacheKey);
        if (cached) {
            try {
                return JSON.parse(cached).slice(0, maxResults);
            } catch {}
        }

        try {
            const url = `https://api.sketchfab.com/v3/search`;
            const params = {
                type: 'models',
                sort_by: '-relevance',
                count: maxResults * 2,
                isEmbeddable: 'true',
                q: query
            };

            const response = await axios.get(url, { params, timeout: 10000 });
            const models = (response.data.results || []).map((item: any) => ({
                uid: item.uid,
                name: item.name,
                viewerUrl: item.viewerUrl,
                thumbnails: (item.thumbnails?.images || []).map((img: any) => ({
                    url: img.url,
                    width: img.width,
                    height: img.height
                })),
                viewCount: item.viewCount || 0,
                user: {
                    username: item.user?.username || '',
                    displayName: item.user?.displayName || item.user?.username || ''
                },
                tags: item.tags || [],
                isEmbeddable: item.isEmbeddable,
                relevanceScore: 0
            })).filter((m: SketchfabModel) => m.isEmbeddable);

            // Score models
            const scored = models.map(m => ({
                ...m,
                relevanceScore: this.scoreSketchfabModel(m, query, language)
            }));

            scored.sort((a, b) => b.relevanceScore - a.relevanceScore);
            const topResults = scored.slice(0, maxResults);

            // Cache for 7 days
            await setDynamicConfig(cacheKey, JSON.stringify(topResults), 7 * 24 * 60 * 60 * 1000);

            return topResults;
        } catch (err: any) {
            console.error('[MediaEngine] Sketchfab search error:', err.message);
            return [];
        }
    },

    scoreSketchfabModel(model: SketchfabModel, query: string, language: string): number {
        let score = 0;
        const queryLower = query.toLowerCase();
        const nameLower = model.name.toLowerCase();
        const tagsLower = model.tags.map(t => t.toLowerCase());

        // Query relevance
        queryLower.split(' ').forEach(word => {
            if (word.length > 2) {
                if (nameLower.includes(word)) score += 20;
                if (tagsLower.some(t => t.includes(word))) score += 10;
            }
        });

        // View count (capped)
        score += Math.min(model.viewCount / 1000, 30);

        // Educational tags boost
        const eduTags = ['education', 'science', 'biology', 'chemistry', 'physics', 'anatomy', 'molecule', 'cell', 'dna', 'atom'];
        eduTags.forEach(tag => {
            if (tagsLower.includes(tag)) score += 15;
        });

        return score;
    },

    // Pre-fetch models for curriculum topics (nightly job)
    async prefetchCurriculumModels(topics: string[], language: string): Promise<void> {
        for (const topic of topics) {
            try {
                await this.searchSketchfab(topic, language, 5);
                await new Promise(r => setTimeout(r, 500)); // Rate limit
            } catch (e) {
                console.warn(`[MediaEngine] Prefetch failed for ${topic}:`, e);
            }
        }
    },

    // ---------------------------------------------------------
    // 3. Mermaid Diagram Generator (AI → JSON → Validated Mermaid)
    // ---------------------------------------------------------
    async generateMermaidDiagram(aiJson: any, language: string = 'english'): Promise<MermaidDiagram> {
        try {
            // Validate AI JSON structure
            if (!aiJson.nodes || !Array.isArray(aiJson.nodes)) {
                throw new Error('Invalid diagram JSON: missing nodes array');
            }

            const diagramType = aiJson.type || 'flowchart';
            const direction = aiJson.direction || 'TD';

            // Build Mermaid code with quoted labels
            let mermaidCode = `${diagramType} ${direction}\n`;

            // Add nodes with quoted labels
            for (const node of aiJson.nodes) {
                const id = node.id.replace(/[^a-zA-Z0-9_]/g, '_');
                const label = this.escapeMermaidLabel(node.label || node.text || 'Node');
                mermaidCode += `    ${id}[${label}]\n`;
            }

            // Add edges
            if (aiJson.edges && Array.isArray(aiJson.edges)) {
                for (const edge of aiJson.edges) {
                    const from = edge.from.replace(/[^a-zA-Z0-9_]/g, '_');
                    const to = edge.to.replace(/[^a-zA-Z0-9_]/g, '_');
                    const label = edge.label ? ` "${this.escapeMermaidLabel(edge.label)}"` : '';
                    mermaidCode += `    ${from} -->|${label}| ${to}\n`;
                }
            }

            // Validate syntax (basic check)
            const validation = this.validateMermaidSyntax(mermaidCode);

            return {
                code: mermaidCode,
                type: diagramType as any,
                labels: aiJson.nodes.map((n: any) => n.label || n.text || '').filter(Boolean),
                language,
                isValid: validation.valid,
                validationError: validation.error
            };
        } catch (err: any) {
            return {
                code: '',
                type: 'flowchart',
                labels: [],
                language,
                isValid: false,
                validationError: err.message
            };
        }
    },

    escapeMermaidLabel(label: string): string {
        // Escape quotes and special chars for Mermaid
        return label.replace(/"/g, '\\"').replace(/\[/g, '\\[').replace(/\]/g, '\\]');
    },

    validateMermaidSyntax(code: string): { valid: boolean; error?: string } {
        // Basic validation
        if (!code.trim()) return { valid: false, error: 'Empty diagram' };

        const firstLine = code.trim().split('\n')[0];
        const validTypes = ['flowchart', 'graph', 'sequenceDiagram', 'classDiagram', 'stateDiagram', 'erDiagram', 'journey', 'gantt', 'pie', 'gitgraph', 'mindmap'];
        const type = firstLine.split(' ')[0];

        if (!validTypes.includes(type)) {
            return { valid: false, error: `Unknown diagram type: ${type}` };
        }

        // Check for balanced brackets
        const openBrackets = (code.match(/\[/g) || []).length;
        const closeBrackets = (code.match(/\]/g) || []).length;
        if (openBrackets !== closeBrackets) {
            return { valid: false, error: 'Unbalanced brackets in node labels' };
        }

        // Check for quoted labels
        const unquotedLabels = code.match(/\[[^"'][^\]]*[^"']\]/g);
        if (unquotedLabels && unquotedLabels.length > 0) {
            return { valid: false, error: 'Labels must be quoted with double quotes' };
        }

        return { valid: true };
    },

    // Retry with fix
    async generateMermaidWithRetry(aiPrompt: string, language: string, maxRetries: number = 2): Promise<MermaidDiagram> {
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                // Call AI to generate structured JSON
                const { getProviderResponse } = await import('../../../shared/services/openai.service');
                const messages = [
                    {
                        role: 'system',
                        content: `You are a Mermaid diagram generator. Output ONLY valid JSON with nodes and edges.
Format: {"type": "flowchart", "direction": "TD", "nodes": [{"id": "A", "label": "Start"}, {"id": "B", "label": "Process"}], "edges": [{"from": "A", "to": "B", "label": "next"}]}
Rules:
1. All labels MUST be in ${language}
2. Node IDs: alphanumeric + underscore only
3. Labels: descriptive, max 30 chars
4. Use proper Mermaid syntax
5. No markdown, no explanations - ONLY JSON`
                    },
                    { role: 'user', content: aiPrompt }
                ];

                const response = await getProviderResponse(messages as any, {
                    jsonMode: true,
                    maxTokens: 2000,
                    temperature: 0.1,
                    taskType: 'diagram'
                });

                const content = response?.choices?.[0]?.message?.content || '{}';
                const aiJson = JSON.parse(content);

                const diagram = await this.generateMermaidDiagram(aiJson, language);
                if (diagram.isValid) return diagram;

                throw new Error(diagram.validationError || 'Invalid syntax');
            } catch (err: any) {
                if (attempt === maxRetries) throw err;
                console.warn(`[MediaEngine] Mermaid generation attempt ${attempt + 1} failed:`, err.message);
                await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
            }
        }
        throw new Error('Max retries exceeded for Mermaid generation');
    },

    // ---------------------------------------------------------
    // 4. Smart Board Drawing Steps
    // ---------------------------------------------------------
    generateSmartBoardSteps(topic: string, language: string, steps: SmartBoardStep[]): SmartBoardStep[] {
        // Validate and enhance steps with language support
        return steps.map((step, idx) => ({
            ...step,
            language: step.language || language,
            label: step.label || this.getPrimitiveLabel(step.primitive, language),
            order: idx
        }));
    },

    getPrimitiveLabel(primitive: string, language: string): string {
        const labels: Record<string, Record<string, string>> = {
            line: { english: 'Draw line', hindi: 'रेखा खींचें', gujarati: 'રેખા ખેંચો' },
            arrow: { english: 'Draw arrow', hindi: 'तीर खींचें', gujarati: 'તીર ખેંચો' },
            circle: { english: 'Draw circle', hindi: 'वृत्त खींचें', gujarati: 'વર્તુળ ખેંચો' },
            rect: { english: 'Draw rectangle', hindi: 'आयत खींचें', gujarati: 'ચોરસ ખેંચો' },
            curve: { english: 'Draw curve', hindi: 'वक्र खींचें', gujarati: 'વાળ ખેંચો' },
            label: { english: 'Add label', hindi: 'लेबल जोड़ें', gujarati: 'લેબલ जोड़ો' },
            highlight: { english: 'Highlight', hindi: 'हाइलाइट करें', gujarati: 'હાઇલાઇટ કરો' },
            step: { english: 'Step', hindi: 'चरण', gujarati: 'ગતિ' }
        };
        return labels[primitive]?.[language] || labels[primitive]?.english || primitive;
    },

    // Pre-defined drawing templates for common concepts
    async getDrawingTemplate(concept: string, language: string): Promise<SmartBoardStep[]> {
        const templates: Record<string, SmartBoardStep[]> = {
            'photosynthesis': [
                { primitive: 'rect', params: { x: 100, y: 100, width: 200, height: 150, fill: '#e8f5e9' }, label: 'Chloroplast' },
                { primitive: 'label', params: { x: 200, y: 80, text: 'Chloroplast', fontSize: 14 } },
                { primitive: 'arrow', params: { from: { x: 300, y: 175 }, to: { x: 400, y: 175 } }, label: 'Light energy' },
                { primitive: 'label', params: { x: 350, y: 160, text: 'Light', fontSize: 12 } },
                { primitive: 'circle', params: { x: 150, y: 175, radius: 20, fill: '#4caf50' }, label: 'H₂O' },
                { primitive: 'arrow', params: { from: { x: 170, y: 175 }, to: { x: 190, y: 175 } } },
                { primitive: 'circle', params: { x: 150, y: 220, radius: 20, fill: '#66bb6a' }, label: 'CO₂' },
                { primitive: 'arrow', params: { from: { x: 170, y: 220 }, to: { x: 190, y: 220 } } },
                { primitive: 'arrow', params: { from: { x: 210, y: 175 }, to: { x: 280, y: 175 } } },
                { primitive: 'circle', params: { x: 250, y: 220, radius: 20, fill: '#ffeb3b' }, label: 'Glucose' },
                { primitive: 'arrow', params: { from: { x: 270, y: 220 }, to: { x: 290, y: 220 } } },
                { primitive: 'circle', params: { x: 250, y: 130, radius: 20, fill: '#fff9c4' }, label: 'O₂' },
                { primitive: 'arrow', params: { from: { x: 270, y: 150 }, to: { x: 290, y: 150 } } }
            ],
            'electric_circuit': [
                { primitive: 'rect', params: { x: 100, y: 150, width: 80, height: 50, fill: '#fff3e0' }, label: 'Battery' },
                { primitive: 'label', params: { x: 140, y: 90, text: 'Battery', fontSize: 14 } },
                { primitive: 'line', params: { from: { x: 180, y: 175 }, to: { x: 300, y: 175 } } },
                { primitive: 'rect', params: { x: 300, y: 150, width: 60, height: 50, fill: '#e3f2fd' }, label: 'Switch' },
                { primitive: 'line', params: { from: { x: 360, y: 175 }, to: { x: 480, y: 175 } } },
                { primitive: 'circle', params: { x: 480, y: 175, radius: 30, fill: '#fff9c4' }, label: 'Bulb' },
                { primitive: 'line', params: { from: { x: 480, y: 205 }, to: { x: 480, y: 280 } } },
                { primitive: 'line', params: { from: { x: 480, y: 280 }, to: { x: 100, y: 280 } } },
                { primitive: 'line', params: { from: { x: 100, y: 280 }, to: { x: 100, y: 200 } } }
            ]
        };

        return templates[concept.toLowerCase()] || [];
    },

    // ---------------------------------------------------------
    // 5. Language Preference Management
    // ---------------------------------------------------------
    async getUserLanguagePreference(userId: string): Promise<string> {
        const User = require('../auth/user.model').default;
        const user = await User.findById(userId).select('languagePreference medium');

        // Priority: user preference > ERP medium > default english
        return user?.languagePreference || user?.medium || 'english';
    },

    async setUserLanguagePreference(userId: string, language: string): Promise<void> {
        const supportedLanguages = ['english', 'hindi', 'gujarati', 'marathi', 'tamil', 'telugu', 'bengali', 'kannada'];
        if (!supportedLanguages.includes(language.toLowerCase())) {
            throw new Error(`Unsupported language: ${language}`);
        }

        await require('../auth/user.model').default.findByIdAndUpdate(userId, {
            languagePreference: language.toLowerCase()
        });
    },

    // Apply language to all generators
    async withLanguage<T>(userId: string, fn: (language: string) => Promise<T>): Promise<T> {
        const language = await this.getUserLanguagePreference(userId);
        return fn(language);
    }
};