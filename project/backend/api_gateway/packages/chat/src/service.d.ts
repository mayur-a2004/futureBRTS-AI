export interface CreateChatSessionInput {
    userId: string;
    title?: string;
    initialPrompt?: string;
    mode: 'TUTOR' | 'BUILDER' | 'MARKETING' | 'GENERAL';
    workspaceId?: string;
    persona: 'CHILD' | 'STUDENT' | 'ADULT' | 'SENIOR' | 'EXPERT';
    complexity?: 'SIMPLE' | 'STANDARD' | 'DEEP' | 'EXPERT';
    language?: 'EN' | 'HI' | 'GU' | 'MR' | 'BN' | 'TA' | 'TE';
}
export interface SendMessageInput {
    sessionId: string;
    userId: string;
    content: string;
    role: 'USER' | 'ASSISTANT' | 'SYSTEM' | 'TOOL';
    model?: string;
    tokensUsed?: number;
    latencyMs?: number;
    attachments?: Array<{
        type: 'image' | 'pdf' | 'document' | 'code' | 'audio' | 'video';
        url: string;
        name: string;
        size: number;
        mimeType: string;
        ocrText?: string;
    }>;
}
export declare function createChatSession(input: CreateChatSessionInput): Promise<any>;
export declare function getChatSessions(userId: string, options?: {
    workspaceId?: string;
    mode?: 'TUTOR' | 'BUILDER' | 'MARKETING' | 'GENERAL';
    isPinned?: boolean;
    isArchived?: boolean;
    limit?: number;
    offset?: number;
}): Promise<{
    sessions: any;
    total: any;
}>;
export declare function getChatSession(sessionId: string, userId: string): Promise<{
    session: any;
    messages: any;
    artifacts: any;
} | null>;
export declare function sendMessage(input: SendMessageInput): Promise<{
    message: any;
    session: any;
}>;
export declare function streamMessage(input: SendMessageInput): Promise<{
    message: any;
    session: any;
}>;
export declare function deleteChatSession(sessionId: string, userId: string): Promise<boolean>;
export declare function pinChatSession(sessionId: string, userId: string, pin: boolean): Promise<any>;
export declare function renameChatSession(sessionId: string, userId: string, title: string): Promise<any>;
export declare function addMessageFeedback(messageId: string, userId: string, feedback: 'POSITIVE' | 'NEGATIVE', comment?: string): Promise<any>;
export declare function getChatAnalytics(userId: string): Promise<{
    totalSessions: any;
    totalMessages: any;
    modes: any;
}>;
//# sourceMappingURL=service.d.ts.map