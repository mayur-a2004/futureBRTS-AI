import * as fs from 'fs';
import * as path from 'path';
import { getDynamicConfig } from '../../shared/utils/dynamicConfig';
import { getProviderResponse } from '../../shared/services/openai.service';

/**
 * Document Reader Service (B-13)
 * Reads DOCX, PPTX, XLSX files on the BRTS server for AI homework checking
 * Implements: DOCX / PPTX / XLSX text reader on the BRTS server (32.5)
 */

interface DocumentReadResult {
    text: string;
    metadata: {
        pageCount?: number;
        slideCount?: number;
        sheetCount?: number;
        rowCount?: number;
        author?: string;
        createdAt?: Date;
        modifiedAt?: Date;
    };
    success: boolean;
    error?: string;
}

/**
 * Read DOCX file using mammoth
 */
async function readDocx(filePath: string): Promise<DocumentReadResult> {
    try {
        let mammoth;
        try {
            mammoth = await import('mammoth');
        } catch {
            return { text: '', metadata: {}, success: false, error: 'mammoth package not installed' };
        }
        const buffer = fs.readFileSync(filePath);
        const result = await mammoth.extractRawText({ buffer });

        return {
            text: result.value,
            metadata: {},
            success: true
        };
    } catch (error: any) {
        return {
            text: '',
            metadata: {},
            success: false,
            error: `DOCX read failed: ${error.message}`
        };
    }
}

/**
 * Read PPTX file using node-pptx-parser
 */
async function readPptx(filePath: string): Promise<DocumentReadResult> {
    try {
        let PPTXParser;
        try {
            PPTXParser = await import('node-pptx-parser');
        } catch {
            return { text: '', metadata: {}, success: false, error: 'node-pptx-parser package not installed' };
        }

        const parser = new PPTXParser.default();
        const result = await parser.parse(filePath);

        let text = '';
        let slideCount = 0;

        if (result && result.slides) {
            slideCount = result.slides.length;
            for (const slide of result.slides) {
                if (slide.text) {
                    text += slide.text + '\n';
                }
            }
        }

        return {
            text: text.trim(),
            metadata: { slideCount },
            success: true
        };
    } catch (error: any) {
        return {
            text: '',
            metadata: {},
            success: false,
            error: `PPTX read failed: ${error.message}`
        };
    }
}

/**
 * Read XLSX file using xlsx (SheetJS)
 */
async function readXlsx(filePath: string): Promise<DocumentReadResult> {
    try {
        let XLSX;
        try {
            XLSX = await import('xlsx');
        } catch {
            return { text: '', metadata: {}, success: false, error: 'xlsx package not installed' };
        }
        const workbook = XLSX.readFile(filePath);

        let allText = '';
        const sheetNames = workbook.SheetNames;

        for (const sheetName of sheetNames) {
            const worksheet = workbook.Sheets[sheetName];
            const sheetText = XLSX.utils.sheet_to_txt(worksheet);
            allText += `\n--- Sheet: ${sheetName} ---\n${sheetText}`;
        }

        return {
            text: allText.trim(),
            metadata: { sheetCount: sheetNames.length },
            success: true
        };
    } catch (error: any) {
        return {
            text: '',
            metadata: {},
            success: false,
            error: `XLSX read failed: ${error.message}`
        };
    }
}

/**
 * Read PDF file (already exists in BRTS, but included for completeness)
 */
async function readPdf(filePath: string): Promise<DocumentReadResult> {
    try {
        const { parsePdf } = await import('../../shared/services/files/readFile');
        const buffer = fs.readFileSync(filePath);
        const data = await parsePdf(buffer);

        return {
            text: data.text,
            metadata: { pageCount: data.numpages },
            success: true
        };
    } catch (error: any) {
        return {
            text: '',
            metadata: {},
            success: false,
            error: `PDF read failed: ${error.message}`
        };
    }
}

/**
 * Read text file
 */
async function readText(filePath: string): Promise<DocumentReadResult> {
    try {
        const text = fs.readFileSync(filePath, 'utf-8');
        return {
            text,
            metadata: {},
            success: true
        };
    } catch (error: any) {
        return {
            text: '',
            metadata: {},
            success: false,
            error: `Text read failed: ${error.message}`
        };
    }
}

/**
 * Read CSV file
 */
async function readCsv(filePath: string): Promise<DocumentReadResult> {
    try {
        let csv;
        try {
            csv = await import('csv-parse/sync');
        } catch {
            return { text: '', metadata: {}, success: false, error: 'csv-parse package not installed' };
        }
        const content = fs.readFileSync(filePath, 'utf-8');
        const records = csv.parse(content, { columns: true, skip_empty_lines: true });

        // Convert to readable text
        const text = records.map((row: any) => Object.values(row).join(' | ')).join('\n');

        return {
            text,
            metadata: { rowCount: records.length },
            success: true
        };
    } catch (error: any) {
        return {
            text: '',
            metadata: {},
            success: false,
            error: `CSV read failed: ${error.message}`
        };
    }
}

/**
 * Main document reader - detects file type and reads accordingly
 * Supports: PDF, DOCX, PPTX, XLSX, TXT, CSV
 */
export async function readDocument(filePath: string, mimeType?: string): Promise<DocumentReadResult> {
    const ext = path.extname(filePath).toLowerCase();

    // Check file size (max 15MB for documents per contract 23.2)
    const stats = fs.statSync(filePath);
    const maxSize = 15 * 1024 * 1024; // 15MB
    if (stats.size > maxSize) {
        return {
            text: '',
            metadata: {},
            success: false,
            error: `File too large: ${stats.size} bytes (max ${maxSize})`
        };
    }

    switch (ext) {
        case '.pdf':
            return readPdf(filePath);
        case '.docx':
            return readDocx(filePath);
        case '.pptx':
            return readPptx(filePath);
        case '.xlsx':
            return readXlsx(filePath);
        case '.txt':
        case '.md':
            return readText(filePath);
        case '.csv':
            return readCsv(filePath);
        default:
            return {
                text: '',
                metadata: {},
                success: false,
                error: `Unsupported file type: ${ext}`
            };
    }
}

/**
 * Read document from ERP file URL (downloads via BRTS proxy, reads, cleans up)
 * Used for homework checking (32.5)
 */
export async function readDocumentFromERP(
    fileUrl: string,
    accessToken: string,
    expectedMimeType?: string
): Promise<DocumentReadResult> {
    const axios = (await import('axios')).default;
    const tmpDir = path.join(__dirname, '../../../../tmp');
    if (!fs.existsSync(tmpDir)) {
        fs.mkdirSync(tmpDir, { recursive: true });
    }

    const tempFileName = `erp_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const tempFilePath = path.join(tmpDir, tempFileName);

    try {
        // Download file from ERP (5-minute signed URL)
        const response = await axios.get(fileUrl, {
            headers: { Authorization: `Bearer ${accessToken}` },
            responseType: 'stream',
            timeout: 30000,
            maxContentLength: 15 * 1024 * 1024, // 15MB
            maxBodyLength: 15 * 1024 * 1024
        });

        // Determine extension from content-type or URL
        const contentType = String(response.headers['content-type'] || '');
        let ext = '.bin';
        if (contentType.includes('pdf')) ext = '.pdf';
        else if (contentType.includes('wordprocessingml')) ext = '.docx';
        else if (contentType.includes('presentationml')) ext = '.pptx';
        else if (contentType.includes('spreadsheetml')) ext = '.xlsx';
        else if (contentType.includes('text/csv')) ext = '.csv';
        else if (contentType.includes('text/plain')) ext = '.txt';

        const finalPath = tempFilePath + ext;

        // Save to temp file
        const writer = fs.createWriteStream(finalPath);
        response.data.pipe(writer);

        await new Promise<void>((resolve, reject) => {
            writer.on('finish', resolve);
            writer.on('error', reject);
        });

        // Read the document
        const result = await readDocument(finalPath);
        return result;

    } catch (error: any) {
        return {
            text: '',
            metadata: {},
            success: false,
            error: `ERP download failed: ${error.message}`
        };
    } finally {
        // Cleanup temp file
        try {
            if (fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath);
            if (fs.existsSync(tempFilePath + '.pdf')) fs.unlinkSync(tempFilePath + '.pdf');
            if (fs.existsSync(tempFilePath + '.docx')) fs.unlinkSync(tempFilePath + '.docx');
            if (fs.existsSync(tempFilePath + '.pptx')) fs.unlinkSync(tempFilePath + '.pptx');
            if (fs.existsSync(tempFilePath + '.xlsx')) fs.unlinkSync(tempFilePath + '.xlsx');
            if (fs.existsSync(tempFilePath + '.txt')) fs.unlinkSync(tempFilePath + '.txt');
            if (fs.existsSync(tempFilePath + '.csv')) fs.unlinkSync(tempFilePath + '.csv');
        } catch {}
    }
}

/**
 * Extract text from multiple ERP files for homework checking
 * Returns combined text with file references
 */
export async function extractTextFromERPFiles(
    files: Array<{ url: string; name: string; kind: string }>,
    accessToken: string
): Promise<{ combinedText: string; fileResults: Array<{ name: string; text: string; success: boolean; error?: string }> }> {
    const fileResults = [];
    let combinedText = '';

    for (const file of files) {
        const result = await readDocumentFromERP(file.url, accessToken);
        fileResults.push({
            name: file.name,
            text: result.text,
            success: result.success,
            error: result.error
        });

        if (result.success && result.text.trim()) {
            combinedText += `\n\n=== FILE: ${file.name} (${file.kind}) ===\n${result.text}`;
        }
    }

    return { combinedText, fileResults };
}

/**
 * Check if a file type is supported for AI reading (per contract 23.5)
 */
export function isSupportedForAIReading(mimeType: string, extension: string): boolean {
    const supportedTypes = [
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // docx
        'application/vnd.openxmlformats-officedocument.presentationml.presentation', // pptx
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // xlsx
        'text/plain',
        'text/csv',
        'text/markdown'
    ];

    const supportedExts = ['.pdf', '.docx', '.pptx', '.xlsx', '.txt', '.md', '.csv'];

    return supportedTypes.includes(mimeType.toLowerCase()) ||
           supportedExts.includes(extension.toLowerCase());
}

/**
 * Get the AI processing task type for a file (per contract 23.5)
 */
export function getAIProcessingTask(mimeType: string, extension: string): string {
    if (mimeType === 'application/pdf' || extension === '.pdf') return 'PDF_TEXT_READ';
    if (mimeType.includes('wordprocessingml') || extension === '.docx') return 'DOCX_TEXT_READ';
    if (mimeType.includes('presentationml') || extension === '.pptx') return 'PPTX_TEXT_READ';
    if (mimeType.includes('spreadsheetml') || extension === '.xlsx') return 'XLSX_TEXT_READ';
    if (mimeType.startsWith('text/') || ['.txt', '.md', '.csv'].includes(extension)) return 'TEXT_READ';
    return 'NOT_SUPPORTED';
}

export { DocumentReadResult };