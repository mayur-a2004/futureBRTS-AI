// 👉 Auth routes mapping
// 👉 Isme local aur social routes list kiye gaye hain

import express from 'express';
import { authController } from './auth.controller';
import { authMiddleware } from '../../shared/middleware/auth.middleware';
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
router.post('/teacher/login', authCtrl.loginTeacher);
router.post('/forgot-password', authCtrl.forgotPassword);
router.post('/reset-password', authCtrl.resetPassword);

router.get('/me', authMiddleware, authCtrl.getMe);
router.put('/update-profile', authMiddleware, authCtrl.updateProfile);
router.put('/student-profile', authMiddleware, authCtrl.updateStudentProfile);
router.put('/change-password', authMiddleware, authCtrl.changePassword);
router.delete('/delete-account', authMiddleware, authCtrl.deleteAccount);
router.post('/update-onboarding', authMiddleware, authCtrl.updateOnboardingStatus);
router.get('/ui-content', authCtrl.getUIContent);
router.post('/erp/sync-students', authCtrl.syncErpStudents);
router.get('/erp/students', authCtrl.getErpStudents);

// 📮 India Pincode, Schools & Govt UDISE+ Auto-Lookup Routes
router.get('/pincode/:pincode', authCtrl.getPincodeDetails);
router.get('/schools', authCtrl.getSchoolsByLocation);
router.get('/udise/:query', authCtrl.getUdiseSchoolDetails);
router.get('/udise-live-search', authCtrl.searchUdiseLiveGateway);

router.get('/google', authCtrl.googleRedirect);
router.get('/google/callback', authCtrl.socialCallback);
router.get('/github', authCtrl.githubRedirect);
router.get('/github/callback', authCtrl.socialCallback);

// 🔐 Admin Account Security 2FA OTP Routes
router.post('/admin/request-credential-otp', authCtrl.requestAdminCredentialOtp);
router.post('/admin/update-credentials-otp', authCtrl.updateAdminCredentialsWithOtp);

export default router;
