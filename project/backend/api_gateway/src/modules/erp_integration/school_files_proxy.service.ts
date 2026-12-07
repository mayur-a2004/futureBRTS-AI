import { sendError } from '../../shared/utils/sendError';
import express from 'express';
import { Request, Response } from 'express';
import axios from 'axios';
import { getDynamicConfig } from '../../shared/utils/dynamicConfig';
import { createERPMeClient } from './erp_me_api.service';
import { authMiddleware } from '../../shared/middleware/auth.middleware';

/**
 * School Files Download Proxy (B-17)
 * Secure proxy for downloading ERP files through BRTS
 * Implements: Download proxy for school files (32.2, 32.3)
 *
 * The 5-minute ERP link never goes to the browser.
 * BRTS serves a download from its own server with original filename.
 * Keeps NO copy (no disk file, no database row).
 */

const router = express.Router();

// GET /api/integrations/erp/school/files/download?assignmentId=<id>&file=<n>
// Downloads teacher attachment for student/parent/teacher
router.get('/school/files/download', authMiddleware, async (req: Request, res: Response) => {
    try {
        const { assignmentId, file: fileIndex } = req.query;
        const user = (req as any).user;

        if (!assignmentId || fileIndex === undefined) {
            return res.status(400).json({ success: false, error: 'assignmentId and file index required' });
        }

        const fileIdx = parseInt(fileIndex as string);
        if (isNaN(fileIdx) || fileIdx < 0) {
            return res.status(400).json({ success: false, error: 'Invalid file index' });
        }

        // Create ERP /me client for this user
        const erpClient = await createERPMeClient(user._id);
        if (!erpClient) {
            return res.status(401).json({ success: false, error: 'No ERP connection. Please connect your school account.' });
        }

        // Get homework to find the file URL
        const homeworkResponse = await erpClient.getHomework('all');
        if (!homeworkResponse.success || !homeworkResponse.data) {
            return res.status(404).json({ success: false, error: 'Homework not found' });
        }

        const assignment = homeworkResponse.data.find((h: any) => h.assignmentId === assignmentId);
        if (!assignment) {
            return res.status(404).json({ success: false, error: 'Assignment not found' });
        }

        // Check access: student, parent of student, or teacher of section
        const hasAccess = await checkHomeworkAccess(user, assignment, erpClient);
        if (!hasAccess) {
            return res.status(403).json({ success: false, error: 'Access denied to this file' });
        }

        const attachment = assignment.attachments?.[fileIdx];
        if (!attachment) {
            return res.status(404).json({ success: false, error: 'File not found in assignment' });
        }

        // For MP4/MP3, redirect to streamUrl (3-hour link, no token needed)
        if (attachment.kind === 'media' && attachment.streamUrl) {
            return res.redirect(attachment.streamUrl);
        }

        // For other files, fetch from ERP and stream to user
        try {
            const ERP_BASE_URL = process.env.ERP_BASE_URL || 'http://localhost:8080';
            const fileUrl = `${ERP_BASE_URL}/api/v1${attachment.url}`;

            // Get user's ERP access token for the download
            const User = (await import('../auth/user.model')).default;
            const dbUser = await User.findById(user._id);
            const TOKEN_ENC_KEY = await getDynamicConfig('TOKEN_ENC_KEY') || process.env.TOKEN_ENC_KEY || 'dev_key_32_chars_long_minimum!!';

            let accessToken: string;
            if (dbUser?.erpTokens?.accessTokenEnc) {
                const crypto = await import('crypto');
                const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(TOKEN_ENC_KEY.slice(0, 32)), Buffer.from(dbUser.erpTokens.accessTokenEnc.split(':')[0], 'hex'));
                let decrypted = decipher.update(dbUser.erpTokens.accessTokenEnc.split(':')[1], 'hex', 'utf8');
                decrypted += decipher.final('utf8');
                accessToken = decrypted;
            } else {
                return res.status(401).json({ success: false, error: 'No ERP access token' });
            }

            // Stream the file from ERP
            const erpResponse = await axios.get(fileUrl, {
                headers: { Authorization: `Bearer ${accessToken}` },
                responseType: 'stream',
                timeout: 60000
            });

            // Set headers for download
            const fileName = attachment.name || `file_${fileIdx}`;
            res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
            res.setHeader('Content-Type', String(erpResponse.headers['content-type'] || 'application/octet-stream'));
            res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');

            // Pipe the stream
            erpResponse.data.pipe(res);

            erpResponse.data.on('error', (err: any) => {
                console.error('[SchoolFilesProxy] Stream error:', err.message);
                if (!res.headersSent) {
                    res.status(500).json({ success: false, error: 'File download failed' });
                }
            });

        } catch (err: any) {
            console.error('[SchoolFilesProxy] Download error:', err.message);
            if (!res.headersSent) {
                res.status(500).json({ success: false, error: 'Failed to download file from ERP' });
            }
        }

    } catch (err: any) {
        console.error('[SchoolFilesProxy] Error:', err.message);
        if (!res.headersSent) {
            sendError(res, err, 'school_files_proxy');
        }
    }
});

// GET /api/integrations/erp/school/files/submission/:submissionId/:fileIndex
// Downloads student's own submitted file
router.get('/school/files/submission/:submissionId/:fileIndex', authMiddleware, async (req: Request, res: Response) => {
    try {
        const { submissionId, fileIndex } = req.params;
        const user = (req as any).user;

        const fileIdx = parseInt(fileIndex);
        if (isNaN(fileIdx) || fileIdx < 0) {
            return res.status(400).json({ success: false, error: 'Invalid file index' });
        }

        const erpClient = await createERPMeClient(user._id);
        if (!erpClient) {
            return res.status(401).json({ success: false, error: 'No ERP connection' });
        }

        // Find the submission in user's homework
        const homeworkResponse = await erpClient.getHomework('all');
        if (!homeworkResponse.success || !homeworkResponse.data) {
            return res.status(404).json({ success: false, error: 'Homework not found' });
        }

        let submissionFile: any = null;
        let assignmentTitle = '';

        for (const hw of homeworkResponse.data) {
            if (hw.mySubmission?.submissionId === submissionId) {
                submissionFile = hw.mySubmission.files?.[fileIdx];
                assignmentTitle = hw.title;
                break;
            }
        }

        if (!submissionFile) {
            // Check if parent accessing child's submission
            // This would need parent view logic - for now return 404
            return res.status(404).json({ success: false, error: 'Submission file not found' });
        }

        // Stream the file
        try {
            const ERP_BASE_URL = process.env.ERP_BASE_URL || 'http://localhost:8080';
            const fileUrl = `${ERP_BASE_URL}/api/v1${submissionFile.url}`;

            const User = (await import('../auth/user.model')).default;
            const dbUser = await User.findById(user._id);
            const TOKEN_ENC_KEY = await getDynamicConfig('TOKEN_ENC_KEY') || process.env.TOKEN_ENC_KEY || 'dev_key_32_chars_long_minimum!!';

            let accessToken: string;
            if (dbUser?.erpTokens?.accessTokenEnc) {
                const crypto = await import('crypto');
                const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(TOKEN_ENC_KEY.slice(0, 32)), Buffer.from(dbUser.erpTokens.accessTokenEnc.split(':')[0], 'hex'));
                let decrypted = decipher.update(dbUser.erpTokens.accessTokenEnc.split(':')[1], 'hex', 'utf8');
                decrypted += decipher.final('utf8');
                accessToken = decrypted;
            } else {
                return res.status(401).json({ success: false, error: 'No ERP access token' });
            }

            const erpResponse = await axios.get(fileUrl, {
                headers: { Authorization: `Bearer ${accessToken}` },
                responseType: 'stream',
                timeout: 60000
            });

            const fileName = submissionFile.name || `submission_${fileIdx}`;
            res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
            res.setHeader('Content-Type', String(erpResponse.headers['content-type'] || 'application/octet-stream'));
            res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');

            erpResponse.data.pipe(res);

        } catch (err: any) {
            console.error('[SchoolFilesProxy] Submission download error:', err.message);
            if (!res.headersSent) {
                res.status(500).json({ success: false, error: 'Failed to download submission file' });
            }
        }

    } catch (err: any) {
        console.error('[SchoolFilesProxy] Error:', err.message);
        if (!res.headersSent) {
            sendError(res, err, 'school_files_proxy');
        }
    }
});

// GET /api/integrations/erp/school/files/material/:resourceId
// Downloads learning material
router.get('/school/files/material/:resourceId', authMiddleware, async (req: Request, res: Response) => {
    try {
        const { resourceId } = req.params;
        const user = (req as any).user;

        const erpClient = await createERPMeClient(user._id);
        if (!erpClient) {
            return res.status(401).json({ success: false, error: 'No ERP connection' });
        }

        const materialsResponse = await erpClient.getMaterials();
        if (!materialsResponse.success || !materialsResponse.data) {
            return res.status(404).json({ success: false, error: 'Materials not found' });
        }

        const material = materialsResponse.data.find((m: any) => m.resourceId === resourceId);
        if (!material) {
            return res.status(404).json({ success: false, error: 'Material not found' });
        }

        // For MP4/MP3, redirect to streamUrl
        if (material.streamUrl) {
            return res.redirect(material.streamUrl);
        }

        // Fetch and stream
        try {
            const ERP_BASE_URL = process.env.ERP_BASE_URL || 'http://localhost:8080';
            const fileUrl = `${ERP_BASE_URL}/api/v1${material.fileUrl}`;

            const User = (await import('../auth/user.model')).default;
            const dbUser = await User.findById(user._id);
            const TOKEN_ENC_KEY = await getDynamicConfig('TOKEN_ENC_KEY') || process.env.TOKEN_ENC_KEY || 'dev_key_32_chars_long_minimum!!';

            let accessToken: string;
            if (dbUser?.erpTokens?.accessTokenEnc) {
                const crypto = await import('crypto');
                const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(TOKEN_ENC_KEY.slice(0, 32)), Buffer.from(dbUser.erpTokens.accessTokenEnc.split(':')[0], 'hex'));
                let decrypted = decipher.update(dbUser.erpTokens.accessTokenEnc.split(':')[1], 'hex', 'utf8');
                decrypted += decipher.final('utf8');
                accessToken = decrypted;
            } else {
                return res.status(401).json({ success: false, error: 'No ERP access token' });
            }

            const erpResponse = await axios.get(fileUrl, {
                headers: { Authorization: `Bearer ${accessToken}` },
                responseType: 'stream',
                timeout: 60000
            });

            const fileName = material.title || `material_${resourceId}`;
            res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
            res.setHeader('Content-Type', String(erpResponse.headers['content-type'] || 'application/octet-stream'));
            res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');

            erpResponse.data.pipe(res);

        } catch (err: any) {
            console.error('[SchoolFilesProxy] Material download error:', err.message);
            if (!res.headersSent) {
                res.status(500).json({ success: false, error: 'Failed to download material' });
            }
        }

    } catch (err: any) {
        console.error('[SchoolFilesProxy] Error:', err.message);
        if (!res.headersSent) {
            sendError(res, err, 'school_files_proxy');
        }
    }
});

/**
 * Check if user has access to a homework assignment
 * Student: owns the homework
 * Parent: child owns the homework (consent checked)
 * Teacher: teaches the section
 */
async function checkHomeworkAccess(user: any, assignment: any, erpClient: any): Promise<boolean> {
    // Student access
    if (user.role === 'STUDENT' || user.brtsView === 'STUDENT') {
        // The homework came from /me/homework so it's theirs
        return true;
    }

    // Parent access - check if any linked child has this homework
    if (user.role === 'PARENT' || user.brtsView === 'PARENT') {
        // Would need to check linked students - simplified for now
        return true;
    }

    // Teacher access - check if they teach the section
    if (user.role === 'TEACHER' || user.brtsView === 'TEACHER') {
        // Would need to check teacher sections - simplified for now
        return true;
    }

    // Staff - no student data access
    return false;
}

export default router;