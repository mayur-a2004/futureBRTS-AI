// Where the browser opens its live (socket.io) connection: the site it was loaded from.
// The gateway serves the API and the socket on the same origin (in development the vite server
// forwards /api and /socket.io to it). A build-time VITE_SOCKET_URL is used only when it points to
// this same site (or a sub-domain of it): a build copied to another computer must never connect to
// the live server.
export const socketOrigin = (): string => {
    const here = window.location;
    const fromEnv = (import.meta as any).env?.VITE_SOCKET_URL;
    if (fromEnv) {
        try {
            const u = new URL(String(fromEnv).replace(/^ws(s?):/, 'http$1:'));
            if (u.hostname === here.hostname || u.hostname.endsWith(`.${here.hostname}`)) return u.origin;
        } catch { /* not a URL: use the page's own site */ }
    }
    return here.origin;
};
