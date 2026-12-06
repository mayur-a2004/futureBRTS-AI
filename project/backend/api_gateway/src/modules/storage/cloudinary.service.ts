// ☁️ Cloudinary Media Storage & CDN Integration Service
import crypto from 'crypto';
import dotenv from 'dotenv';
dotenv.config();

export interface ISignedUploadParams {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  uploadUrl: string;
}

export class CloudinaryService {
  private cloudName: string;
  private apiKey: string;
  private apiSecret: string;

  constructor() {
    this.cloudName = process.env.CLOUDINARY_CLOUD_NAME || '';
    this.apiKey = process.env.CLOUDINARY_API_KEY || '';
    this.apiSecret = process.env.CLOUDINARY_API_SECRET || '';
  }

  /**
   * Generates a signed direct client upload token for Cloudinary
   */
  public generateSignedUploadPreset(tenantId: string, category: string): ISignedUploadParams {
    // no key in .env: say so; never sign with a key written in the code
    if (!this.cloudName || !this.apiKey || !this.apiSecret) {
      throw Object.assign(new Error('Cloudinary is not connected (CLOUDINARY_* not set).'), { status: 501, code: 'NOT_CONFIGURED' });
    }
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `future_education/tenants/${tenantId}/${category}`;
    
    // Parameters string to sign
    const strToSign = `folder=${folder}&timestamp=${timestamp}${this.apiSecret}`;
    const signature = crypto.createHash('sha1').update(strToSign).digest('hex');

    return {
      cloudName: this.cloudName,
      apiKey: this.apiKey,
      timestamp,
      signature,
      folder,
      uploadUrl: `https://api.cloudinary.com/v1_1/${this.cloudName}/image/upload`
    };
  }

  /**
   * Helper to format an optimized CDN URL with webp format and dynamic quality
   */
  public getOptimizedCdnUrl(rawUrl: string, width = 1200): string {
    if (!rawUrl || !rawUrl.includes('cloudinary.com')) return rawUrl;
    // Insert transformation parameters before /upload/
    return rawUrl.replace('/upload/', `/upload/w_${width},f_auto,q_auto/`);
  }
}

export const cloudinaryService = new CloudinaryService();
