"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.DeepLink = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const DeepLinkSchema = new mongoose_1.Schema({
    linkId: { type: String, required: true, unique: true, index: true },
    token: { type: String, required: true, unique: true, index: true },
    parentId: { type: String, required: true, index: true },
    childId: { type: String, required: true, index: true },
    erpChildId: { type: String, required: true },
    erpSchoolId: { type: String, required: true, index: true },
    type: { type: String, required: true, index: true },
    targetParams: { type: mongoose_1.Schema.Types.Mixed, default: {} },
    expiresAt: { type: Date, required: true, index: true },
    maxUses: { type: Number, default: 10 },
    usedCount: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
    lastUsedAt: { type: Date },
    lastUsedBy: { type: String },
}, { timestamps: true });
DeepLinkSchema.index({ parentId: 1, isActive: 1, expiresAt: 1 });
DeepLinkSchema.index({ token: 1 }, { unique: true });
DeepLinkSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL index
DeepLinkSchema.plugin(require('../mongo').softDeletePlugin);
exports.DeepLink = mongoose_1.default.model('DeepLink', DeepLinkSchema);
exports.default = exports.DeepLink;
//# sourceMappingURL=deep-link.model.js.map