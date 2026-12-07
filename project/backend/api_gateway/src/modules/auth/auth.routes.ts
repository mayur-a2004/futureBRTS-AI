// 👉 Auth routes mapping
// 👉 Isme local aur social routes list kiye gaye hain

import express from 'express';
import { authController } from './auth.controller';
import { authMiddleware, adminMiddleware } from '../../shared/middleware/auth.middleware';
import { loginLimiter } from '../../shared/middleware/security.shield';

// Type assertion to help TypeScript with large controller file
const authCtrl = authController as any;

const router = express.Router();

router.post('/register', authCtrl.register);
// P0-1b: Strict login rate limiting (5 attempts per 15 min per account+IP)
router.post('/login', loginLimiter, authCtrl.login);
router.post('/google', authCtrl.googleAuth);
router.post('/google-one-tap', authCtrl.googleOneTap);
router.post('/teacher/register', authMiddleware, authCtrl.registerTeacher);
router.post('/teacher/login', loginLimiter, authCtrl.loginTeacher);
router.post('/forgot-password', loginLimiter, authCtrl.forgotPassword);
router.post('/reset-password', loginLimiter, authCtrl.resetPassword);

router.get('/me', authMiddleware, authCtrl.getMe);
router.put('/update-profile', authMiddleware, authCtrl.updateProfile);
router.put('/student-profile', authMiddleware, authCtrl.updateStudentProfile);
router.put('/change-password', authMiddleware, authCtrl.changePassword);
router.delete('/delete-account', authMiddleware, authCtrl.deleteAccount);
router.post('/update-onboarding', authMiddleware, authCtrl.updateOnboardingStatus);
router.get('/ui-content', authCtrl.getUIContent);
router.post('/erp/sync-students', authMiddleware, adminMiddleware, authCtrl.syncErpStudents);
router.get('/erp/students', authMiddleware, adminMiddleware, authCtrl.getErpStudents);

// 📮 India Pincode, Schools & Govt UDISE+ Auto-Lookup Routes
router.get('/pincode/:pincode', authCtrl.getPincodeDetails);
router.get('/schools', authCtrl.getSchoolsByLocation);
router.get('/udise/:query', authCtrl.getUdiseSchoolDetails);
router.get('/udise-live-search', authCtrl.searchUdiseLiveGateway);

router.get('/google', authCtrl.googleRedirect);
router.get('/google/callback', authCtrl.socialCallback);
router.get('/github', authCtrl.githubRedirect);
router.get('/github/callback', authCtrl.socialCallback);


export default router;
