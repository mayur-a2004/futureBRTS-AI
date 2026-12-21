// ── Uploaded file links of Future BRTS ──────────────────────────────────────
// Files are served only to logged-in users (GET /api/v1/files/:name, login +
// owning school). An  or <a> cannot send an Authorization header: the
// browser sends its own httpOnly session cookie and the server checks the
// session behind it, so the link carries no token at all.
//
// ERP branding pictures (school logo, principal's signature, school stamp)
// are Cloudinary links already — they are passed through as they are.
//
// Nothing is invented here: a missing link is an empty string, and a person
// without a photo gets the neutral silhouette, never someone else's picture.

export const API_BASE_URL = (import.meta as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL || '';

export const fileSrc = (url?: string | null): string => {
  if (!url) return '';
  const local = String(url).replace(/^\/uploads\//, '/api/v1/files/');
  if (!local.startsWith('/api/v1/files/')) return local; // external storage (e.g. Cloudinary) is already a full link
  return API_BASE_URL ? `${API_BASE_URL}${local}` : local;
};

// Neutral silhouette shown when a person has no photo (never someone else's picture).
export const NO_PHOTO =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#1e293b"/><circle cx="32" cy="24" r="12" fill="#475569"/><path d="M10 60c2-14 12-20 22-20s20 6 22 20" fill="#475569"/></svg>');

export const photoSrc = (url?: string | null): string => fileSrc(url) || NO_PHOTO;
