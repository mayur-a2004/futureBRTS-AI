// 👉 Frontend API wrapper for Auth
// 👉 Local aur social auth redirects yaha se trigger hote hain

const BASE_URL = '/api/auth';

const safeFetch = async (url: string, options?: RequestInit) => {
    try {
        const res = await fetch(url, options);
        // Backend often returns JSON even on error, so try to parse
        const data = await res.json().catch(() => null);

        if (!res.ok) {
            return {
                success: false,
                status: res.status,
                error: data?.error || 'Request failed'
            };
        }
        return data;
    } catch (err) {
        console.error(`API Network Error (${url})`, err);
        return {
            success: false,
            error: 'Network error. Please check your connection.'
        };
    }
};

export const authApi = {
    getUIContent: async () => {
        // UI Content is optional enhancement, keep it soft fail if needed but no mock data
        const data = await safeFetch(`${BASE_URL}/ui-content`);
        if (data && data.success) return data;
        return { success: false, error: 'Used Default UI' };
    },

    login: async (credentials: any) => {
        return await safeFetch(`${BASE_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(credentials)
        });
    },

    register: async (data: any) => {
        return await safeFetch(`${BASE_URL}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
    },

    getMe: async (token: string) => {
        return await safeFetch(`${BASE_URL}/me`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
    },

    googleLogin: () => {
        window.location.href = `${BASE_URL}/google`;
    },

    githubLogin: () => {
        window.location.href = `${BASE_URL}/github`;
    },

    // ── Login with your school (FutureBuilder ERP, OAuth with PKCE; the server does the exchange) ──
    // whether the server has the ERP SSO settings (true / false; nothing else is told)
    schoolSsoStatus: async (): Promise<boolean> => {
        const data = await safeFetch('/api/integrations/erp/status');
        return Boolean(data && data.ssoConfigured);
    },

    // Journey A: the browser goes to the server, which redirects to the ERP login
    schoolLogin: () => {
        window.location.href = '/api/integrations/erp/auth/start';
    },

    // Journey C: ERP SSO callback returns ?code=<hex>; exchange it for a token + user
    ssoExchange: async (code: string) => {
        return await safeFetch(`${BASE_URL}/sso-exchange`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code })
        });
    },

    // Journey B: a logged-in BRTS account connects its school account
    schoolLinkUrl: async (token: string) => {
        return await safeFetch('/api/integrations/erp/auth/link', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
    },

    // disconnect: the ERP login is ended and the ERP is told UNLINKED; the BRTS account stays
    schoolUnlink: async (token: string) => {
        return await safeFetch('/api/integrations/erp/links', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` }
        });
    },

    updateStudentProfile: async (token: string, updateData: any) => {
        return await safeFetch(`${BASE_URL}/student-profile`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(updateData)
        });
    },

    changePassword: async (token: string, currentPassword: string, newPassword: string) => {
        return await safeFetch(`${BASE_URL}/change-password`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ currentPassword, newPassword })
        });
    }
};
