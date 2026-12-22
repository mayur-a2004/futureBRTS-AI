import { sendError } from '../../shared/utils/sendError';
import { Request, Response } from 'express';
import User, { IUser } from '../auth/user.model';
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

  // POST /api/v1/onboarding/save-step — saves partial onboarding summary (no school required for direct users)
  static async saveStep(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.id || (req as any).user?._id;
      if (!userId) {
        res.status(401).json({ success: false, error: 'User must be authenticated' });
        return;
      }
      const { life_stage, stream, field, class_level, role, final_goal, target_outcome } = req.body || {};
      const user = await User.findById(userId);
      if (!user) {
        res.status(404).json({ success: false, error: 'User not found' });
        return;
      }
      if (life_stage) user.life_stage = String(life_stage);
      if (stream) user.stream = String(stream);
      if (field) user.field = String(field);
      if (class_level) user.class_level = String(class_level);
      if (role) user.role = String(role) as IUser['role'];
      if (final_goal) user.final_goal = String(final_goal);
      if (target_outcome) user.target_outcome = String(target_outcome);
      await user.save();
      res.json({ success: true, message: 'Onboarding step saved.' });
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

// Direct (non-school) users may complete onboarding without a school name —
// city/schoolName are optional for them. Only explicit school-linked users require them.
const isSchoolStudent = req.body.isSchoolStudent === true;
if (isSchoolStudent && (!city || !schoolName)) {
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
