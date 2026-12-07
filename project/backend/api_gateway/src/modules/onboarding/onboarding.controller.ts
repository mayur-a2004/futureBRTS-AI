import { sendError } from '../../shared/utils/sendError';
import { Request, Response } from 'express';
import { OnboardingService } from './onboarding.service';

export class OnboardingController {

  // GET /api/v1/onboarding/cities
  static async getCities(req: Request, res: Response): Promise<void> {
    try {
      const cities = await OnboardingService.getCities();
      res.json({ success: true, cities });
    } catch (err: any) {
      sendError(res, err, 'onboarding');
    }
  }

  // GET /api/v1/onboarding/schools?city=Ahmedabad
  static async getSchoolsByCity(req: Request, res: Response): Promise<void> {
    try {
      const city = (req.query.city as string) || 'Ahmedabad';
      const schools = await OnboardingService.getSchoolsByCity(city);
      res.json({ success: true, city, schools });
    } catch (err: any) {
      sendError(res, err, 'onboarding');
    }
  }

  // POST /api/v1/onboarding/register-school
  static async registerCustomSchool(req: Request, res: Response): Promise<void> {
    try {
      const { city, schoolName, board } = req.body;
      if (!city || !schoolName) {
        res.status(400).json({ success: false, error: 'City and School Name are required' });
        return;
      }

      const school = await OnboardingService.registerCustomSchool({
        city,
        schoolName,
        board,
        userId: (req as any).user?.id || (req as any).user?._id
      });

      res.json({ success: true, message: 'Custom School Registered Successfully', school });
    } catch (err: any) {
      sendError(res, err, 'onboarding');
    }
  }

  // POST /api/v1/onboarding/complete
  static async completeRegistration(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.id || (req as any).user?._id || req.body.userId;
      if (!userId) {
        res.status(401).json({ success: false, error: 'User must be authenticated to complete registration' });
        return;
      }

      let { 
        city, schoolName, udiseCode, tenantOrgId, educationType, board, medium, standard, section, stream, branch, semester,
        firstName, lastName, rollNumber, enrollmentNo, grNumber, mobile_number, parentName, parentPhone, parentEmail
      } = req.body;

      const effectiveTenantOrgId = tenantOrgId || (schoolName ? schoolName.toLowerCase().replace(/[^a-z0-9]/g, '_') : '');

      if (!city || !schoolName) {
        res.status(400).json({ success: false, error: 'City and School Name are required' });
        return;
      }

      const result = await OnboardingService.completeStudentRegistration({
        userId,
        firstName,
        lastName,
        city,
        schoolName,
        udiseCode,
        tenantOrgId: effectiveTenantOrgId,
        educationType: educationType || 'k12',
        board,
        medium,
        standard,
        section,
        stream,
        branch,
        semester,
        rollNumber,
        enrollmentNo,
        grNumber,
        mobile_number,
        parentName,
        parentPhone,
        parentEmail
      });

      res.json(result);
    } catch (err: any) {
      sendError(res, err, 'onboarding');
    }
  }

  // GET /api/v1/onboarding/status
  static async getStatus(req: Request, res: Response): Promise<void> {
    try {
      const user = (req as any).user;
      res.json({
        success: true,
        isOnboarded: !!user?.onboardingCompleted,
        user: user ? {
          id: user._id || user.id,
          city: user.city || '',
          schoolName: user.schoolName || '',
          tenantOrgId: user.tenantOrgId || '',
          educationType: user.educationType || '',
          board: user.board || '',
          standard: user.standard || '',
          section: user.section || '',
          stream: user.stream || '',
          onboardingCompleted: !!user.onboardingCompleted
        } : null
      });
    } catch (err: any) {
      sendError(res, err, 'onboarding');
    }
  }
}
