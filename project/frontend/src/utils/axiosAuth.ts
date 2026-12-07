import axios from 'axios';

// Calls to this site's own API (/api/...) carry the login token, like the fetch() helpers do.
// Without it the axios calls of the student and teacher workspaces were answered 401 and the pages
// showed nothing. The token is never added to a request for another site.
axios.interceptors.request.use((config) => {
    const url = String(config.url || '');
    const sameSite = url.startsWith('/api/') || url.startsWith(`${window.location.origin}/api/`);
    if (!sameSite) return config;
    const headers: any = config.headers || {};
    const has = typeof headers.get === 'function' ? headers.get('Authorization') : headers.Authorization;
    if (!has) {
        const token = localStorage.getItem('fbrts_token') || '';
        if (token && token !== 'null' && token !== 'undefined') {
            if (typeof headers.set === 'function') headers.set('Authorization', `Bearer ${token}`);
            else headers.Authorization = `Bearer ${token}`;
            config.headers = headers;
        }
    }
    return config;
});
