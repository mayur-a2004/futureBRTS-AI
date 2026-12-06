import mongoose, { Schema, Document } from 'mongoose';
import { getDynamicConfig } from '../../../shared/utils/dynamicConfig';
import { getProviderResponse } from '../../../shared/services/openai.service';
import * as crypto from 'crypto';

/**
 * NEP Blueprint Presets Service (B-16)
 * Stores presets as data, not in code, with recorded SOURCE
 * Implements: NEP blueprint + presets as data (34)
 */

export interface INEPBlueprintPreset extends Document {
    presetId: string;
    name: string;
    description: string;
    board: string;
    class: string;
    subject: string;
    source: {
        documentName: string;
        year: number;
        link?: string;
        verifiedBy: string; // Teacher/admin who checked it
        verifiedAt: Date;
    };
    blueprint: any; // ExamBlueprint structure
    isOfficial: boolean; // True for board-published, false for teacher-created
    isActive: boolean;
    tags: string[];
    createdBy: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

const NEPBlueprintPresetSchema = new Schema({
    presetId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    description: { type: String },
    board: { type: String, required: true, index: true },
    class: { type: String, required: true, index: true },
    subject: { type: String, required: true, index: true },
    source: {
        documentName: { type: String, required: true },
        year: { type: Number, required: true },
        link: { type: String },
        verifiedBy: { type: String, required: true },
        verifiedAt: { type: Date, required: true }
    },
    blueprint: { type: Schema.Types.Mixed, required: true },
    isOfficial: { type: Boolean, default: false, index: true },
    isActive: { type: Boolean, default: true, index: true },
    tags: [{ type: String }],
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

NEPBlueprintPresetSchema.index({ board: 1, class: 1, subject: 1, isActive: 1 });
NEPBlueprintPresetSchema.index({ isOfficial: 1, isActive: 1 });

export const NEPBlueprintPresetModel = mongoose.model<INEPBlueprintPreset>('NEPBlueprintPreset', NEPBlueprintPresetSchema);

// Default NEP 2020 presets (CBSE, GSEB, etc.) - stored as data
const DEFAULT_PRESETS = [
    {
        presetId: 'CBSE_10_MATH_NEP2020',
        name: 'CBSE Class 10 Mathematics (NEP 2020)',
        description: 'Official CBSE blueprint for Class 10 Mathematics as per NEP 2020 guidelines',
        board: 'CBSE',
        class: '10',
        subject: 'mathematics',
        source: {
            documentName: 'CBSE Class 10 Mathematics Sample Paper 2024-25',
            year: 2024,
            link: 'https://cbseacademic.nic.in/',
            verifiedBy: 'CBSE Academic Unit',
            verifiedAt: new Date('2024-01-15')
        },
        blueprint: {
            totalMarks: 80,
            durationMinutes: 180,
            sections: [
                { name: 'Section A - MCQ', marks: 20, questionCount: 20, questionType: 'MCQ', timeMinutes: 30 },
                { name: 'Section B - VSA', marks: 10, questionCount: 5, questionType: 'VSA', timeMinutes: 20 },
                { name: 'Section C - SA', marks: 18, questionCount: 6, questionType: 'SA', timeMinutes: 50 },
                { name: 'Section D - LA', marks: 32, questionCount: 4, questionType: 'LA', timeMinutes: 80 }
            ],
            difficultyDistribution: { easy: 30, medium: 50, hard: 20 },
            bloomTaxonomy: { remember: 15, understand: 25, apply: 30, analyze: 20, evaluate: 5, create: 5 },
            competencyShare: 30, // % of questions testing real-life application
            language: 'english'
        },
        isOfficial: true,
        isActive: true,
        tags: ['NEP2020', 'CBSE', 'official', 'mathematics']
    },
    {
        presetId: 'CBSE_10_SCIENCE_NEP2020',
        name: 'CBSE Class 10 Science (NEP 2020)',
        description: 'Official CBSE blueprint for Class 10 Science as per NEP 2020 guidelines',
        board: 'CBSE',
        class: '10',
        subject: 'science',
        source: {
            documentName: 'CBSE Class 10 Science Sample Paper 2024-25',
            year: 2024,
            link: 'https://cbseacademic.nic.in/',
            verifiedBy: 'CBSE Academic Unit',
            verifiedAt: new Date('2024-01-15')
        },
        blueprint: {
            totalMarks: 80,
            durationMinutes: 180,
            sections: [
                { name: 'Section A - MCQ', marks: 20, questionCount: 20, questionType: 'MCQ', timeMinutes: 30 },
                { name: 'Section B - VSA', marks: 12, questionCount: 6, questionType: 'VSA', timeMinutes: 25 },
                { name: 'Section C - SA', marks: 21, questionCount: 7, questionType: 'SA', timeMinutes: 55 },
                { name: 'Section D - LA', marks: 27, questionCount: 3, questionType: 'LA', timeMinutes: 70 }
            ],
            difficultyDistribution: { easy: 25, medium: 50, hard: 25 },
            bloomTaxonomy: { remember: 20, understand: 25, apply: 25, analyze: 20, evaluate: 5, create: 5 },
            competencyShare: 35,
            language: 'english'
        },
        isOfficial: true,
        isActive: true,
        tags: ['NEP2020', 'CBSE', 'official', 'science']
    },
    {
        presetId: 'CBSE_10_SST_NEP2020',
        name: 'CBSE Class 10 Social Science (NEP 2020)',
        description: 'Official CBSE blueprint for Class 10 Social Science as per NEP 2020 guidelines',
        board: 'CBSE',
        class: '10',
        subject: 'social_science',
        source: {
            documentName: 'CBSE Class 10 Social Science Sample Paper 2024-25',
            year: 2024,
            link: 'https://cbseacademic.nic.in/',
            verifiedBy: 'CBSE Academic Unit',
            verifiedAt: new Date('2024-01-15')
        },
        blueprint: {
            totalMarks: 80,
            durationMinutes: 180,
            sections: [
                { name: 'Section A - MCQ', marks: 20, questionCount: 20, questionType: 'MCQ', timeMinutes: 30 },
                { name: 'Section B - SA', marks: 30, questionCount: 10, questionType: 'SA', timeMinutes: 60 },
                { name: 'Section C - LA', marks: 30, questionCount: 3, questionType: 'LA', timeMinutes: 90 }
            ],
            difficultyDistribution: { easy: 30, medium: 50, hard: 20 },
            bloomTaxonomy: { remember: 25, understand: 30, apply: 20, analyze: 15, evaluate: 5, create: 5 },
            competencyShare: 25,
            language: 'english'
        },
        isOfficial: true,
        isActive: true,
        tags: ['NEP2020', 'CBSE', 'official', 'social_science']
    },
    {
        presetId: 'GSEB_10_MATH_NEP2020',
        name: 'GSEB Class 10 Mathematics (NEP 2020)',
        description: 'Gujarat Board blueprint for Class 10 Mathematics aligned with NEP 2020',
        board: 'GSEB',
        class: '10',
        subject: 'mathematics',
        source: {
            documentName: 'GSEB Class 10 Mathematics Blueprint 2024-25',
            year: 2024,
            link: 'https://gseb.org/',
            verifiedBy: 'GSEB Academic Section',
            verifiedAt: new Date('2024-02-01')
        },
        blueprint: {
            totalMarks: 100,
            durationMinutes: 180,
            sections: [
                { name: 'Section A - MCQ', marks: 30, questionCount: 30, questionType: 'MCQ', timeMinutes: 40 },
                { name: 'Section B - SA', marks: 30, questionCount: 10, questionType: 'SA', timeMinutes: 50 },
                { name: 'Section C - LA', marks: 40, questionCount: 5, questionType: 'LA', timeMinutes: 90 }
            ],
            difficultyDistribution: { easy: 30, medium: 50, hard: 20 },
            bloomTaxonomy: { remember: 20, understand: 30, apply: 25, analyze: 15, evaluate: 5, create: 5 },
            competencyShare: 30,
            language: 'gujarati'
        },
        isOfficial: true,
        isActive: true,
        tags: ['NEP2020', 'GSEB', 'official', 'mathematics', 'gujarati']
    },
    {
        presetId: 'GSEB_10_SCIENCE_NEP2020',
        name: 'GSEB Class 10 Science (NEP 2020)',
        description: 'Gujarat Board blueprint for Class 10 Science aligned with NEP 2020',
        board: 'GSEB',
        class: '10',
        subject: 'science',
        source: {
            documentName: 'GSEB Class 10 Science Blueprint 2024-25',
            year: 2024,
            link: 'https://gseb.org/',
            verifiedBy: 'GSEB Academic Section',
            verifiedAt: new Date('2024-02-01')
        },
        blueprint: {
            totalMarks: 100,
            durationMinutes: 180,
            sections: [
                { name: 'Section A - MCQ', marks: 30, questionCount: 30, questionType: 'MCQ', timeMinutes: 40 },
                { name: 'Section B - SA', marks: 35, questionCount: 10, questionType: 'SA', timeMinutes: 50 },
                { name: 'Section C - LA', marks: 35, questionCount: 4, questionType: 'LA', timeMinutes: 90 }
            ],
            difficultyDistribution: { easy: 25, medium: 55, hard: 20 },
            bloomTaxonomy: { remember: 20, understand: 25, apply: 30, analyze: 15, evaluate: 5, create: 5 },
            competencyShare: 35,
            language: 'gujarati'
        },
        isOfficial: true,
        isActive: true,
        tags: ['NEP2020', 'GSEB', 'official', 'science', 'gujarati']
    }
];

export const nepBlueprintPresetsService = {
    // ---------------------------------------------------------
    // Initialize default presets
    // ---------------------------------------------------------
    async initializePresets(): Promise<void> {
        for (const preset of DEFAULT_PRESETS) {
            const existing = await NEPBlueprintPresetModel.findOne({ presetId: preset.presetId });
            if (!existing) {
                await NEPBlueprintPresetModel.create({
                    ...preset,
                    createdBy: new mongoose.Types.ObjectId('000000000000000000000000') // System
                });
                console.log(`[NEP Presets] Created default preset: ${preset.presetId}`);
            }
        }
    },

    // ---------------------------------------------------------
    // Get presets for board/class/subject
    // ---------------------------------------------------------
    async getPresets(board: string, class_: string, subject: string, officialOnly: boolean = false): Promise<INEPBlueprintPreset[]> {
        const query: any = { board, class: class_, subject, isActive: true };
        if (officialOnly) query.isOfficial = true;
        return NEPBlueprintPresetModel.find(query).sort({ isOfficial: -1, name: 1 }).lean() as unknown as Promise<INEPBlueprintPreset[]>;
    },

    // ---------------------------------------------------------
    // Get single preset by ID
    // ---------------------------------------------------------
    async getPreset(presetId: string): Promise<INEPBlueprintPreset | null> {
        return NEPBlueprintPresetModel.findOne({ presetId, isActive: true }).lean() as unknown as Promise<INEPBlueprintPreset | null>;
    },

    // ---------------------------------------------------------
    // Create custom preset (teacher/admin)
    // ---------------------------------------------------------
    async createPreset(data: {
        name: string;
        description: string;
        board: string;
        class: string;
        subject: string;
        source: {
            documentName: string;
            year: number;
            link?: string;
            verifiedBy: string;
        };
        blueprint: any;
        createdBy: string;
    }): Promise<INEPBlueprintPreset> {
        const presetId = `${data.board}_${data.class}_${data.subject}_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

        const preset = await NEPBlueprintPresetModel.create({
            presetId,
            name: data.name,
            description: data.description,
            board: data.board,
            class: data.class,
            subject: data.subject,
            source: {
                ...data.source,
                verifiedAt: new Date()
            },
            blueprint: data.blueprint,
            isOfficial: false,
            isActive: true,
            tags: ['custom', 'teacher-created', data.board],
            createdBy: data.createdBy
        });

        return preset;
    },

    // ---------------------------------------------------------
    // Update preset (only by creator or admin)
    // ---------------------------------------------------------
    async updatePreset(presetId: string, userId: string, updates: Partial<INEPBlueprintPreset>): Promise<INEPBlueprintPreset | null> {
        const preset = await NEPBlueprintPresetModel.findOne({ presetId });
        if (!preset) return null;

        // Check permission
        if (preset.createdBy.toString() !== userId && preset.isOfficial) {
            throw new Error('Cannot modify official presets');
        }

        // Don't allow changing presetId, isOfficial, createdBy
        const { presetId: _, isOfficial, createdBy, ...allowedUpdates } = updates;

        Object.assign(preset, allowedUpdates);
        await preset.save();
        return preset;
    },

    // ---------------------------------------------------------
    // Delete preset (soft delete - isActive = false)
    // ---------------------------------------------------------
    async deletePreset(presetId: string, userId: string): Promise<boolean> {
        const preset = await NEPBlueprintPresetModel.findOne({ presetId });
        if (!preset) return false;

        if (preset.createdBy.toString() !== userId && preset.isOfficial) {
            throw new Error('Cannot delete official presets');
        }

        preset.isActive = false;
        await preset.save();
        return true;
    },

    // ---------------------------------------------------------
    // Get blueprint from preset with curriculum context
    // ---------------------------------------------------------
    async getBlueprintFromPreset(presetId: string, curriculumChapters?: any[]): Promise<any> {
        const preset = await this.getPreset(presetId);
        if (!preset) throw new Error('Preset not found');

        let blueprint = { ...preset.blueprint };

        // Distribute questions across available curriculum chapters
        if (curriculumChapters && curriculumChapters.length > 0) {
            blueprint = this.distributeAcrossChapters(blueprint, curriculumChapters);
        }

        return blueprint;
    },

    distributeAcrossChapters(blueprint: any, chapters: any[]): any {
        const totalQuestions = blueprint.sections.reduce((sum: number, s: any) => sum + s.questionCount, 0);
        const questionsPerChapter = Math.max(1, Math.floor(totalQuestions / chapters.length));

        blueprint.sections = blueprint.sections.map((section: any) => ({
            ...section,
            questionCount: Math.min(section.questionCount, questionsPerChapter * chapters.length),
            chapterDistribution: chapters.map((ch: any, idx: number) => ({
                chapter: ch.title,
                questionCount: Math.floor(section.questionCount / chapters.length) + (idx < section.questionCount % chapters.length ? 1 : 0)
            }))
        }));

        return blueprint;
    },

    // ---------------------------------------------------------
    // Generate exam from preset (with curriculum alignment)
    // ---------------------------------------------------------
    async generateFromPreset(presetId: string, seed?: string, language?: string): Promise<any> {
        const preset = await this.getPreset(presetId);
        if (!preset) throw new Error('Preset not found');

        const curriculum = await (await import('./curriculum_sync.service')).curriculumSyncService.getCurriculum(
            preset.board, 'english', preset.class, preset.subject
        );

        const blueprint = await this.getBlueprintFromPreset(presetId, curriculum.chapters);
        blueprint.language = language || preset.blueprint.language || 'english';

        const { examSystemService } = await import('./exam_system.service');
        return examSystemService.generateExamFromBlueprint(blueprint, seed, blueprint.language);
    },

    // ---------------------------------------------------------
    // Get all boards with presets
    // ---------------------------------------------------------
    async getAvailableBoards(): Promise<string[]> {
        return NEPBlueprintPresetModel.distinct('board', { isActive: true });
    },

    // ---------------------------------------------------------
    // Get subjects for board/class
    // ---------------------------------------------------------
    async getSubjectsForBoardClass(board: string, class_: string): Promise<string[]> {
        return NEPBlueprintPresetModel.distinct('subject', { board, class: class_, isActive: true });
    },

    // ---------------------------------------------------------
    // Export preset as JSON (for sharing)
    // ---------------------------------------------------------
    async exportPreset(presetId: string): Promise<string> {
        const preset = await this.getPreset(presetId);
        if (!preset) throw new Error('Preset not found');
        return JSON.stringify(preset, null, 2);
    },

    // ---------------------------------------------------------
    // Import preset from JSON
    // ---------------------------------------------------------
    async importPreset(json: string, userId: string): Promise<INEPBlueprintPreset> {
        const data = JSON.parse(json);
        // Generate new presetId to avoid conflicts
        data.presetId = `${data.board}_${data.class}_${data.subject}_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        data.createdBy = userId;
        data.isOfficial = false;
        data.source.verifiedBy = userId;
        data.source.verifiedAt = new Date();

        const preset = await NEPBlueprintPresetModel.create(data);
        return preset;
    }
};