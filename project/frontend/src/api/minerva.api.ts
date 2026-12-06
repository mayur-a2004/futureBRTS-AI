// 🎓 Minerva Education API — Frontend wrapper

const BASE_URL = '/api/future-education';

const authHeaders = (token?: string | null) => {
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
    };
    if (token && token !== 'null' && token !== 'undefined') {
        headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
};

const handleRes = async (res: Response) => {
    const data = await res.json();
    return data;
};

export const minervaApi = {

    // ── OFFICIAL CURRICULUM REGISTRY ─────────────
    getOfficialChapters: async (token?: string, board?: string, standard?: string, subject?: string, medium?: string) => {
        const query = new URLSearchParams();
        if (board) query.append('board', board);
        if (standard) query.append('standard', standard);
        if (subject) query.append('subject', subject);
        if (medium) query.append('medium', medium);
        const res = await fetch(`${BASE_URL}/official-chapters?${query.toString()}`, { headers: authHeaders(token) });
        return handleRes(res);
    },

    // ── PROFILE ──────────────────────────────────
    getProfile: async (token: string) => {
        const res = await fetch(`${BASE_URL}/profile`, { headers: authHeaders(token) });
        return handleRes(res);
    },
    updateProfile: async (token: string, data: any) => {
        const res = await fetch(`${BASE_URL}/profile`, {
            method: 'PUT',
            headers: authHeaders(token),
            body: JSON.stringify(data),
        });
        return handleRes(res);
    },

    // ── STATS ─────────────────────────────────────
    getStats: async (token: string, range?: string) => {
        const url = range ? `${BASE_URL}/stats?range=${range}` : `${BASE_URL}/stats`;
        const res = await fetch(url, { headers: authHeaders(token) });
        return handleRes(res);
    },
    addStudyTime: async (token: string, minutes: number) => {
        const res = await fetch(`${BASE_URL}/study-time/add`, {
            method: 'POST',
            headers: authHeaders(token),
            body: JSON.stringify({ minutes }),
        });
        return handleRes(res);
    },

    // ── CHAT ──────────────────────────────────────
    sendChat: async (token: string, message: string, session_id?: string, chat_session_id?: string, deep_study?: boolean, forceRoadmap?: boolean, file_url?: string, file_type?: string, response_mode?: string, subject?: string) => {
        const res = await fetch(`${BASE_URL}/chat`, {
            method: 'POST',
            headers: authHeaders(token),
            body: JSON.stringify({ message, session_id, chat_session_id, deep_study, forceRoadmap, file_url, file_type, response_mode, subject }),
        });
        return handleRes(res);
    },
    logMessageFeedback: async (token: string, messageId: string, type: 'up' | 'down', sessionId: string) => {
        const res = await fetch(`${BASE_URL}/chat/message/${messageId}/feedback`, {
            method: 'POST',
            headers: authHeaders(token),
            body: JSON.stringify({ type, sessionId }),
        });
        return handleRes(res);
    },
    getChatHistory: async (token: string, limit = 30) => {
        const res = await fetch(`${BASE_URL}/chat/history?limit=${limit}`, { headers: authHeaders(token) });
        return handleRes(res);
    },
    getChatSessions: async (token: string) => {
        const res = await fetch(`${BASE_URL}/chat/sessions`, { headers: authHeaders(token) });
        return handleRes(res);
    },
    createChatSession: async (token: string, title?: string) => {
        const res = await fetch(`${BASE_URL}/chat/session`, {
            method: 'POST',
            headers: authHeaders(token),
            body: JSON.stringify({ title }),
        });
        return handleRes(res);
    },
    getChatSessionMessages: async (token: string, sessionId: string) => {
        const res = await fetch(`${BASE_URL}/chat/session/${sessionId}`, { headers: authHeaders(token) });
        return handleRes(res);
    },
    renameChatSession: async (token: string, sessionId: string, title: string) => {
        const res = await fetch(`${BASE_URL}/chat/session/${sessionId}`, {
            method: 'PUT',
            headers: authHeaders(token),
            body: JSON.stringify({ title }),
        });
        return handleRes(res);
    },
    deleteChatSession: async (token: string, sessionId: string) => {
        const res = await fetch(`${BASE_URL}/chat/session/${sessionId}`, {
            method: 'DELETE',
            headers: authHeaders(token),
        });
        return handleRes(res);
    },
    togglePinChatSession: async (token: string, sessionId: string) => {
        const res = await fetch(`${BASE_URL}/chat/session/${sessionId}/pin`, {
            method: 'PUT',
            headers: authHeaders(token),
        });
        return handleRes(res);
    },

    // ── SESSIONS ──────────────────────────────────
    getSessions: async (token: string) => {
        const res = await fetch(`${BASE_URL}/sessions`, { headers: authHeaders(token) });
        return handleRes(res);
    },
    getSession: async (token: string, sessionId: string) => {
        const res = await fetch(`${BASE_URL}/session/${sessionId}`, { headers: authHeaders(token) });
        return handleRes(res);
    },

    learnNode: async (token: string, nodeId: string) => {
        const res = await fetch(`${BASE_URL}/node/${nodeId}/learn`, {
            method: 'POST',
            headers: authHeaders(token),
        });
        return handleRes(res);
    },
    updateNodePriority: async (token: string, nodeId: string, priority: 'HIGH' | 'MEDIUM' | 'LOW') => {
        const res = await fetch(`${BASE_URL}/node/${nodeId}/priority`, {
            method: 'PUT',
            headers: authHeaders(token),
            body: JSON.stringify({ priority }),
        });
        return handleRes(res);
    },

    // ── TASKS ─────────────────────────────────────
    submitTask: async (token: string, taskId: string, answer: string) => {
        const res = await fetch(`${BASE_URL}/task/${taskId}/submit`, {
            method: 'POST',
            headers: authHeaders(token),
            body: JSON.stringify({ answer }),
        });
        return handleRes(res);
    },
    getTodayHomework: async (token: string) => {
        const res = await fetch(`${BASE_URL}/homework/today`, { headers: authHeaders(token) });
        return handleRes(res);
    },

    // ── EXAMS ─────────────────────────────────────
    getExams: async (token: string) => {
        const res = await fetch(`${BASE_URL}/exams`, { headers: authHeaders(token) });
        return handleRes(res);
    },
    generateExam: async (token: string, data: { session_id: string; exam_type?: string; total_marks?: number; language?: string }) => {
        const res = await fetch(`${BASE_URL}/exam/generate`, {
            method: 'POST',
            headers: authHeaders(token),
            body: JSON.stringify(data),
        });
        return handleRes(res);
    },
    getExam: async (token: string, examId: string) => {
        const res = await fetch(`${BASE_URL}/exam/${examId}`, { headers: authHeaders(token) });
        return handleRes(res);
    },
    // the students who took the same paper and the rank of this student among them
    getExamPeerComparison: async (token: string, examId: string) => {
        const res = await fetch(`${BASE_URL}/exam/${examId}/peer-comparison`, { headers: authHeaders(token) });
        return handleRes(res);
    },
    submitExam: async (token: string, examId: string, answers: Record<number, string>, time_taken_minutes: number, tab_switches: number) => {
        const res = await fetch(`${BASE_URL}/exam/${examId}/submit`, {
            method: 'POST',
            headers: authHeaders(token),
            body: JSON.stringify({ answers, time_taken_minutes, tab_switches }),
        });
        return handleRes(res);
    },
    appealExamQuestion: async (token: string, examId: string, question_number: number, student_reason: string) => {
        const res = await fetch(`${BASE_URL}/exam/${examId}/appeal`, {
            method: 'POST',
            headers: authHeaders(token),
            body: JSON.stringify({ question_number, student_reason }),
        });
        return handleRes(res);
    },

    // ─── STUDENT TASKS ──────────────────────────────
    getAllTasks: async (token: string) => {
        const res = await fetch(`${BASE_URL}/tasks/list`, { headers: authHeaders(token) });
        return handleRes(res);
    },

    // ─── E-BUILDER ──────────────────────────────────
    generateStudyMaterial: async (token: string, data: { session_id: string; type: string; language: string }) => {
        const res = await fetch(`${BASE_URL}/builder/generate`, {
            method: 'POST',
            headers: authHeaders(token),
            body: JSON.stringify(data),
        });
        return handleRes(res);
    },
    getMaterialHistory: async (token: string) => {
        const res = await fetch(`${BASE_URL}/builder/history`, { headers: authHeaders(token) });
        return handleRes(res);
    },

    // ─── TRANSLATOR ─────────────────────────────────
    translateText: async (token: string, text: string, targetLanguage: string) => {
        const res = await fetch(`${BASE_URL}/translate`, {
            method: 'POST',
            headers: authHeaders(token),
            body: JSON.stringify({ text, targetLanguage }),
        });
        return handleRes(res);
    },

    // ─── NEW MARKET-DOMINANT API ENDPOINTS ────────────
    getDueReviews: async (token: string) => {
        const res = await fetch(`${BASE_URL}/spaced-repetition/due-reviews`, { headers: authHeaders(token) });
        return handleRes(res);
    },
    getKnowledgeMemory: async (token: string) => {
        const res = await fetch(`${BASE_URL}/knowledge-graph/memory`, { headers: authHeaders(token) });
        return handleRes(res);
    },
    streamVoice: async (token: string, text: string, voiceId?: string, language?: string) => {
        const res = await fetch(`${BASE_URL}/voice/stream`, {
            method: 'POST',
            headers: authHeaders(token),
            body: JSON.stringify({ text, voiceId, language }),
        });
        return handleRes(res);
    },
    regenerateNodeContent: async (token: string, nodeId: string) => {
        const res = await fetch(`${BASE_URL}/node/${nodeId}/regenerate`, {
            method: 'POST',
            headers: authHeaders(token)
        });
        return handleRes(res);
    },

    // ─── DELETION APIS ─────────────────────────────
    deleteSession: async (token: string, sessionId: string) => {
        const res = await fetch(`${BASE_URL}/session/${sessionId}`, {
            method: 'DELETE',
            headers: authHeaders(token)
        });
        return handleRes(res);
    },
    deleteTask: async (token: string, taskId: string) => {
        const res = await fetch(`${BASE_URL}/task/${taskId}`, {
            method: 'DELETE',
            headers: authHeaders(token)
        });
        return handleRes(res);
    },
    deleteExam: async (token: string, examId: string) => {
        const res = await fetch(`${BASE_URL}/exam/${examId}`, {
            method: 'DELETE',
            headers: authHeaders(token)
        });
        return handleRes(res);
    },
    deleteMaterial: async (token: string, materialId: string) => {
        const res = await fetch(`${BASE_URL}/builder/material/${materialId}`, {
            method: 'DELETE',
            headers: authHeaders(token)
        });
        return handleRes(res);
    },
    getLeaderboard: async (token: string) => {
        const res = await fetch(`${BASE_URL}/leaderboard`, { headers: authHeaders(token) });
        return handleRes(res);
    },
    getCertificateUrl: (token: string, sessionId: string) => {
        return `${BASE_URL}/session/${sessionId}/certificate?token=${encodeURIComponent(token)}`;
    }
};
