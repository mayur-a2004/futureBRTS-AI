"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createChatSession = createChatSession;
exports.getChatSessions = getChatSessions;
exports.getChatSession = getChatSession;
exports.sendMessage = sendMessage;
exports.streamMessage = streamMessage;
exports.deleteChatSession = deleteChatSession;
exports.pinChatSession = pinChatSession;
exports.renameChatSession = renameChatSession;
exports.addMessageFeedback = addMessageFeedback;
exports.getChatAnalytics = getChatAnalytics;
const mongo_1 = require("@future-os/db/mongo");
const mongoose_1 = require("mongoose");
async function createChatSession(input) {
    const session = await mongo_1.ChatSession.create({
        userId: new mongoose_1.Types.ObjectId(input.userId),
        workspaceId: input.workspaceId ? new mongoose_1.Types.ObjectId(input.workspaceId) : undefined,
        title: input.title || 'New Chat',
        persona: input.persona,
        complexity: input.complexity || 'STANDARD',
        language: input.language || 'EN',
        mode: input.mode,
        context: {},
        isPinned: false,
        isArchived: false,
        messageCount: 0,
    });
    if (input.initialPrompt) {
        await mongo_1.ChatMessage.create({
            sessionId: session._id,
            role: 'USER',
            content: input.initialPrompt,
            tokensUsed: 0,
            model: 'system',
            latencyMs: 0,
        });
        session.messageCount = 1;
        session.lastMessageAt = new Date();
        await session.save();
    }
    return session;
}
async function getChatSessions(userId, options) {
    const query = { userId: new mongoose_1.Types.ObjectId(userId) };
    if (options?.workspaceId) {
        query.workspaceId = new mongoose_1.Types.ObjectId(options.workspaceId);
    }
    if (options?.mode) {
        query.mode = options.mode;
    }
    if (options?.isPinned !== undefined) {
        query.isPinned = options.isPinned;
    }
    if (options?.isArchived !== undefined) {
        query.isArchived = options.isArchived;
    }
    const sessions = await mongo_1.ChatSession.find(query)
        .sort({ isPinned: -1, lastMessageAt: -1, updatedAt: -1 })
        .skip(options?.offset || 0)
        .limit(options?.limit || 20)
        .lean();
    const total = await mongo_1.ChatSession.countDocuments(query);
    return { sessions, total };
}
async function getChatSession(sessionId, userId) {
    const session = await mongo_1.ChatSession.findOne({
        _id: new mongoose_1.Types.ObjectId(sessionId),
        userId: new mongoose_1.Types.ObjectId(userId),
    }).lean();
    if (!session) {
        return null;
    }
    const messages = await mongo_1.ChatMessage.find({ sessionId: new mongoose_1.Types.ObjectId(sessionId) })
        .sort({ createdAt: 1 })
        .lean();
    const artifacts = await mongo_1.ChatArtifact.find({ sessionId: new mongoose_1.Types.ObjectId(sessionId) })
        .sort({ position: 1 })
        .populate('artifactId')
        .lean();
    return { session, messages, artifacts };
}
async function sendMessage(input) {
    const session = await mongo_1.ChatSession.findById(new mongoose_1.Types.ObjectId(input.sessionId));
    if (!session) {
        throw new Error('Session not found');
    }
    if (session.userId.toString() !== input.userId) {
        throw new Error('Unauthorized');
    }
    const message = await mongo_1.ChatMessage.create({
        sessionId: new mongoose_1.Types.ObjectId(input.sessionId),
        role: input.role,
        content: input.content,
        model: input.model || 'unknown',
        tokensUsed: input.tokensUsed || 0,
        latencyMs: input.latencyMs || 0,
        attachments: input.attachments || [],
    });
    session.messageCount += 1;
    session.lastMessageAt = new Date();
    await session.save();
    return { message, session };
}
async function streamMessage(input) {
    // For now, just call sendMessage
    // In production, this would stream the response
    return sendMessage(input);
}
async function deleteChatSession(sessionId, userId) {
    const session = await mongo_1.ChatSession.findOneAndDelete({
        _id: new mongoose_1.Types.ObjectId(sessionId),
        userId: new mongoose_1.Types.ObjectId(userId),
    });
    if (session) {
        await mongo_1.ChatMessage.deleteMany({ sessionId: new mongoose_1.Types.ObjectId(sessionId) });
        await mongo_1.ChatArtifact.deleteMany({ sessionId: new mongoose_1.Types.ObjectId(sessionId) });
    }
    return !!session;
}
async function pinChatSession(sessionId, userId, pin) {
    const session = await mongo_1.ChatSession.findOneAndUpdate({ _id: new mongoose_1.Types.ObjectId(sessionId), userId: new mongoose_1.Types.ObjectId(userId) }, { isPinned: pin }, { new: true }).lean();
    return session;
}
async function renameChatSession(sessionId, userId, title) {
    const session = await mongo_1.ChatSession.findOneAndUpdate({ _id: new mongoose_1.Types.ObjectId(sessionId), userId: new mongoose_1.Types.ObjectId(userId) }, { title }, { new: true }).lean();
    return session;
}
async function addMessageFeedback(messageId, userId, feedback, comment) {
    const message = await mongo_1.ChatMessage.findOneAndUpdate({ _id: new mongoose_1.Types.ObjectId(messageId) }, { feedback, feedbackComment: comment }, { new: true }).lean();
    return message;
}
async function getChatAnalytics(userId) {
    const sessions = await mongo_1.ChatSession.find({ userId: new mongoose_1.Types.ObjectId(userId) }).lean();
    const totalMessages = sessions.reduce((sum, s) => sum + s.messageCount, 0);
    const totalSessions = sessions.length;
    const modes = sessions.reduce((acc, s) => {
        acc[s.mode] = (acc[s.mode] || 0) + 1;
        return acc;
    }, {});
    return { totalSessions, totalMessages, modes };
}
//# sourceMappingURL=service.js.map