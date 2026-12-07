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

// There are no built-in presets: a blueprint marked official needs the board's own paper, so presets
// are made by a teacher or admin (isOfficial false) with the source they used.
export const nepBlueprintPresetsService = {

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