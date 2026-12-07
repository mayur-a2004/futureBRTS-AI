import { Request, Response } from 'express';
import { openaiService } from '../../shared/services/openai.service';
import { readAttachment, attachmentBlock } from '../../shared/services/files/readFile';
import { fetchPublicPage, UnsafeUrlError } from '../../shared/services/files/safeFetch';

export const guestController = {
    chat: async (req: Request, res: Response) => {
        try {
            const { message, history, guestSessionId, attachments } = req.body;

            if (!message && (!attachments || attachments.length === 0)) {
                return res.status(400).json({ success: false, error: "Message or attachment is required" });
            }

            const cleanSessionId = guestSessionId || ('guest_ephemeral_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now());

            // Files of a guest are read and given to the AI, never stored (a guest has no account).
            let attachmentContext = '';
            const processedAttachments: any[] = [];
            let imageDataUrl = '';
            if (Array.isArray(attachments)) {
                for (const file of attachments.slice(0, 3)) {
                    const name = String(file?.name || 'file').replace(/[\\/\r\n]/g, '_').slice(0, 200);
                    const preview = typeof file?.preview === 'string' ? file.preview : '';
                    const b64 = preview.includes('base64,') ? preview.split('base64,')[1] : preview;
                    if (!b64) continue;
                    const buffer = Buffer.from(b64, 'base64');
                    if (buffer.length > 15 * 1024 * 1024) { attachmentContext += `\n[FILE: ${name} — larger than 15 MB, not read.]\n`; continue; }
                    const r = await readAttachment(buffer, name, String(file?.type || ''));
                    attachmentContext += attachmentBlock(name, r);
                    if (r.imageDataUrl && !imageDataUrl) imageDataUrl = r.imageDataUrl;
                    processedAttachments.push({ type: r.kind, name, mime_type: String(file?.type || ''), status: r.ok ? 'processed' : 'not_read', note: r.note });
                }
            }

            // a public web page the guest pasted is read safely (public addresses only, honest client name)
            const promptContent = message || '';
            for (const targetUrl of (promptContent.match(/https?:\/\/[^\s<>"')\]]+/g) || []).slice(0, 3)) {
                try {
                    const page = await fetchPublicPage(targetUrl);
                    attachmentContext += `\n\n--- WEB PAGE: ${page.url} ---\nTitle: ${page.title}\nMain heading: ${page.heading}\nDescription: ${page.description}\nText:\n${page.text}\n--- END OF PAGE ---\n`;
                } catch (pageErr: any) {
                    attachmentContext += `\n[WEB PAGE: ${targetUrl} — could not be read (${pageErr instanceof UnsafeUrlError ? pageErr.message : 'the site did not answer'}). Do not guess what it says.]\n`;
                }
            }
            if (imageDataUrl) attachmentContext += `\n[IMAGE_BASE64_URL:${imageDataUrl}]\n`;

            let finalMessage = promptContent;
            if (attachmentContext && attachmentContext.length > 5) {
                finalMessage += `\n\n[SYSTEM: ATTACHMENTS & LIVE WEB DATA PROCESSED]\n${attachmentContext}`;
            }

            // Process response in isolated ephemeral guest context
            const response = await openaiService.generateResponse(
                { title: "Guest Ephemeral Session", lastMsg: "", id: cleanSessionId } as any,
                finalMessage,
                { mode: 'guest', sessionState: {}, userContext: { persona: 'PROFESSIONAL', isGuest: true, guestId: cleanSessionId } },
                history || []
            );

            res.json({ success: true, response, processedAttachments });
        } catch (err: any) {
            console.error("Guest Chat Error:", err);
            res.status(err?.status || 500).json({ success: false, code: err?.code, error: err.message });
        }
    }
};

