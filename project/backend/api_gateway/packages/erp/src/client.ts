import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import crypto from 'crypto';
import { logger } from '@future-os/shared/logger';
import { decrypt } from '@future-os/shared/encryption';

export interface ERPConfig {
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  timeout?: number;
}

export interface ERPUserTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  schoolId: string;
  brtsView: string;
  trackId: string;
  erpClassId?: string;
  erpSectionId?: string;
  erpTrackId?: string;
  gradeNumber?: number;
  sections?: Array<{ erpSectionId: string; erpTrackId: string; erpClassId: string }>;
  studentId?: string;
}

/**
 * ERP API Client for /me endpoints and server-to-server calls
 */
export class ERPClient {
  private client: AxiosInstance;
  private config: ERPConfig;
  private userTokens: ERPUserTokens | null = null;
  private clientCredentialsToken: { token: string; expiresAt: Date } | null = null;

  constructor(config: ERPConfig) {
    this.config = config;
    this.client = axios.create({
      baseURL: config.baseUrl,
      timeout: config.timeout || 30000,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
    });

    // Request interceptor for auth
    this.client.interceptors.request.use(async (requestConfig) => {
      // Add user token if available
      if (this.userTokens && !requestConfig.headers['Authorization']) {
        if (new Date() < this.userTokens.expiresAt) {
          requestConfig.headers['Authorization'] = `Bearer ${this.userTokens.accessToken}`;
        } else {
          // Try to refresh
          await this.refreshUserToken();
          if (this.userTokens) {
            requestConfig.headers['Authorization'] = `Bearer ${this.userTokens.accessToken}`;
          }
        }
      }
      return requestConfig;
    });

    // Response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      async (error) => {
        if (error.response?.status === 401 && this.userTokens) {
          // Try to refresh token once
          await this.refreshUserToken();
          if (this.userTokens) {
            error.config.headers['Authorization'] = `Bearer ${this.userTokens.accessToken}`;
            return this.client.request(error.config);
          }
        }
        return Promise.reject(error);
      }
    );
  }

  /**
   * Set user tokens (decrypted from storage)
   */
  setUserTokens(tokens: ERPUserTokens): void {
    this.userTokens = tokens;
  }

  /**
   * Get client credentials token for server-to-server calls
   */
  async getClientCredentialsToken(): Promise<string> {
    if (this.clientCredentialsToken && new Date() < this.clientCredentialsToken.expiresAt) {
      return this.clientCredentialsToken.token;
    }

    try {
      const response = await this.client.post('/oauth/token', {
        grant_type: 'client_credentials',
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        scope: 'erp:read erp:write',
      });

      this.clientCredentialsToken = {
        token: response.data.access_token,
        expiresAt: new Date(Date.now() + (response.data.expires_in - 60) * 1000),
      };

      return this.clientCredentialsToken.token;
    } catch (err) {
      logger.error({ err }, 'Failed to get client credentials token');
      throw new Error('Failed to authenticate with ERP');
    }
  }

  /**
   * Refresh user access token
   */
  async refreshUserToken(): Promise<void> {
    if (!this.userTokens?.refreshToken) {
      throw new Error('No refresh token available');
    }

    try {
      const response = await this.client.post('/oauth/token', {
        grant_type: 'refresh_token',
        refresh_token: this.userTokens.refreshToken,
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
      });

      this.userTokens = {
        ...this.userTokens,
        accessToken: response.data.access_token,
        refreshToken: response.data.refresh_token || this.userTokens.refreshToken,
        expiresAt: new Date(Date.now() + (response.data.expires_in - 60) * 1000),
      };
    } catch (err) {
      logger.error({ err }, 'Failed to refresh user token');
      this.userTokens = null;
      throw new Error('Session expired, please login again');
    }
  }

  // ============================================================
  // /me API Endpoints
  // ============================================================

  async getProfile(): Promise<any> {
    const response = await this.client.get('/api/v1/me/profile');
    return response.data;
  }

  async getTimetable(): Promise<any> {
    const response = await this.client.get('/api/v1/me/timetable');
    return response.data;
  }

  async getHomework(filter?: string): Promise<any> {
    const response = await this.client.get('/api/v1/me/homework', {
      params: { filter },
    });
    return response.data;
  }

  async getMaterials(): Promise<any> {
    const response = await this.client.get('/api/v1/me/materials');
    return response.data;
  }

  async getSchoolRoadmap(): Promise<any> {
    const response = await this.client.get('/api/v1/me/school-roadmap');
    return response.data;
  }

  async getExams(): Promise<any> {
    const response = await this.client.get('/api/v1/me/exams');
    return response.data;
  }

  async getResults(): Promise<any> {
    const response = await this.client.get('/api/v1/me/results');
    return response.data;
  }

  async getAttendance(): Promise<any> {
    const response = await this.client.get('/api/v1/me/attendance');
    return response.data;
  }

  async getFees(): Promise<any> {
    const response = await this.client.get('/api/v1/me/fees');
    return response.data;
  }

  async getNotices(): Promise<any> {
    const response = await this.client.get('/api/v1/me/notices');
    return response.data;
  }

  async getCalendar(): Promise<any> {
    const response = await this.client.get('/api/v1/me/calendar');
    return response.data;
  }

  // Teacher endpoints
  async getTeacherSections(): Promise<any> {
    const response = await this.client.get('/api/v1/me/teacher/sections');
    return response.data;
  }

  async getSectionStudents(sectionId: string): Promise<any> {
    const response = await this.client.get(`/api/v1/me/teacher/sections/${sectionId}/students`);
    return response.data;
  }

  async getClassmates(): Promise<any> {
    const response = await this.client.get('/api/v1/me/classmates');
    return response.data;
  }

  async getCodes(): Promise<any> {
    const response = await this.client.get('/api/v1/me/codes');
    return response.data;
  }

  async getMarkingKey(assignmentId: string, submissionId: string): Promise<any> {
    const token = await this.getClientCredentialsToken();
    const response = await this.client.get(
      `/api/v1/assignments/${assignmentId}/submissions/${submissionId}/marking-key`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
  }

  // ============================================================
  // School Admin Endpoints (Client Credentials)
  // ============================================================

  async getSchoolCurriculum(board: string, medium: string, class_: string, subject: string): Promise<any> {
    const token = await this.getClientCredentialsToken();
    const response = await this.client.get('/api/v1/school/curriculum', {
      headers: { Authorization: `Bearer ${token}` },
      params: { board, medium, class: class_, subject },
    });
    return response.data;
  }

  async getSchoolStudents(schoolId: string): Promise<any> {
    const token = await this.getClientCredentialsToken();
    const response = await this.client.get(`/api/v1/schools/${schoolId}/students`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
  }

  async getSchoolTeachers(schoolId: string): Promise<any> {
    const token = await this.getClientCredentialsToken();
    const response = await this.client.get(`/api/v1/schools/${schoolId}/teachers`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
  }

  async syncSchoolData(schoolId: string, data: any): Promise<any> {
    const token = await this.getClientCredentialsToken();
    const response = await this.client.post(`/api/v1/schools/${schoolId}/sync`, data, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
  }

  // ============================================================
  // Utility Methods
  // ============================================================

  async downloadFile(fileUrl: string, accessToken: string): Promise<ArrayBuffer> {
    const response = await this.client.get(fileUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
      responseType: 'arraybuffer',
    });
    return response.data;
  }

  getUserTokens(): ERPUserTokens | null {
    return this.userTokens;
  }

  clearUserTokens(): void {
    this.userTokens = null;
  }
}

/**
 * Factory function to create ERP client for a user
 */
export async function createERPMeClient(
  userId: string,
  prisma: any
): Promise<ERPClient | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { erpTokens: true },
  });

  if (!user?.erpTokens?.accessTokenEnc) {
    return null;
  }

  try {
    const ERP_BASE_URL = process.env.ERP_BASE_URL || 'http://localhost:8080';
    const ERP_CLIENT_ID = process.env.ERP_CLIENT_ID || '';
    const ERP_CLIENT_SECRET = process.env.ERP_CLIENT_SECRET || '';

    const client = new ERPClient({
      baseUrl: ERP_BASE_URL,
      clientId: ERP_CLIENT_ID,
      clientSecret: ERP_CLIENT_SECRET,
    });

    // Decrypt tokens
    const accessToken = decrypt(user.erpTokens.accessTokenEnc);
    const refreshToken = decrypt(user.erpTokens.refreshTokenEnc);

    client.setUserTokens({
      accessToken,
      refreshToken,
      expiresAt: user.erpTokens.expiresAt ? new Date(user.erpTokens.expiresAt) : new Date(0),
      schoolId: user.erpTokens.schoolId || '',
      brtsView: user.erpTokens.brtsView || '',
      trackId: user.erpTokens.trackId || '',
      erpClassId: user.erpTokens.erpClassId,
      erpSectionId: user.erpTokens.erpSectionId,
      erpTrackId: user.erpTokens.erpTrackId,
      gradeNumber: user.erpTokens.gradeNumber,
      sections: user.erpTokens.sections,
      studentId: user.erpTokens.studentId,
    });

    return client;
  } catch (error) {
    logger.error({ err: error, userId }, 'Failed to create ERP client');
    return null;
  }
}

/**
 * Create ERP client with client credentials (server-to-server)
 */
export async function createERPClientCredentialsClient(): Promise<ERPClient> {
  const ERP_BASE_URL = process.env.ERP_BASE_URL || 'http://localhost:8080';
  const ERP_CLIENT_ID = process.env.ERP_CLIENT_ID || '';
  const ERP_CLIENT_SECRET = process.env.ERP_CLIENT_SECRET || '';

  const client = new ERPClient({
    baseUrl: ERP_BASE_URL,
    clientId: ERP_CLIENT_ID,
    clientSecret: ERP_CLIENT_SECRET,
  });

  return client;
}

export default ERPClient;