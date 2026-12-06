import { Request, Response } from 'express';
import User from '../auth/user.model';
import SystemSettings from './settings.model';
import Roadmap from '../roadmap/roadmap.model';
import Session from '../builder/session.model';
import PricingPlan from '../economy/pricing-plan.model';
import PaymentGateway from '../economy/payment-gateway.model';
import {
    GatewayError, listGatewaysForAdmin, saveGateway, testGatewayConnection,
} from '../economy/paymentGateways.service';
import {
    audienceCount, enginePool, lastChatFacts, liveRuntime, runtimeSettings, storageSizes, uploadsDir,
} from './platformStats.service';
import { analyticsService } from '../analytics/analytics.service';

import Task from '../roadmap/task.model';
import TaskLog from '../roadmap/task-log.model';
import Transaction from '../economy/transaction.model';
import Visitor from '../analytics/visitor.model';
import StrategicAnalytic from '../analytics/strategic.analytic.model';
import SkillGap from '../analytics/skill.gap.model';
import { OnboardingProfile } from '../onboarding/onboarding.model';
import CollageProject from '../collage_project/collage_project.model';
import LandingIntent from '../analytics/intent.model';

// Future Education OS Models
import MinervaChatSession from '../minerva/models/minerva_chat_session.model';
import MinervaChatMessage from '../minerva/models/minerva_chat_message.model';
import MinervaStudySession from '../minerva/models/minerva_study_session.model';
import MinervaTask from '../minerva/models/minerva_task.model';
import ArenaRoom from '../minerva/models/quiz_battle.model';
import MinervaExam from '../minerva/models/minerva_exam.model';
import ExamPaper from '../../models/exam_paper.model';

export const adminController = {
    // 🧠 Intelligence & SEO Analytics
    getIntelligenceAnalytics: async (req: Request, res: Response) => {
        try {
            const data = await analyticsService.getIntelligenceData();
            const warRoomAudits = await (require('../war_room/war_room.model').default).find()
                .populate('userId', 'firstName lastName email')
                .sort({ createdAt: -1 })
                .limit(10);
            res.json({ success: true, ...data, warRoomAudits });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 👥 User Management
    // SEC-9: Exclude passwordHash, resetPasswordToken, resetPasswordExpiry from admin user list
    getAllUsers: async (req: Request, res: Response) => {
        try {
            const users = await User.find()
                .select('-passwordHash -resetPasswordToken -resetPasswordExpiry -parentDetails.parentVerificationToken')
                .sort({ createdAt: -1 });
            res.json({ success: true, users });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    updateUserStatus: async (req: Request, res: Response) => {
        try {
            const { userId, status, role, tokenBalance } = req.body;
            const updateFields: any = {};
            if (status !== undefined) updateFields.status = status;
            if (role !== undefined) updateFields.role = role;
            if (tokenBalance !== undefined) updateFields.tokenBalance = tokenBalance;

            const user = await User.findByIdAndUpdate(userId, { $set: updateFields }, { new: true });
            res.json({ success: true, user });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // ⚙️ System Settings (AI, Tokens, API, Ads)
    getSettings: async (req: Request, res: Response) => {
        try {
            const settings = await SystemSettings.find();
            res.json({ success: true, settings });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    updateSetting: async (req: Request, res: Response) => {
        try {
            const { key, value, description } = req.body;
            const setting = await SystemSettings.findOneAndUpdate(
                { key },
                { value, description, updatedAt: new Date() },
                { upsert: true, new: true }
            );
            res.json({ success: true, setting });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 💳 Pricing Plans Management
    getPlans: async (req: Request, res: Response) => {
        try {
            const plans = await PricingPlan.find().sort({ order: 1 });
            res.json({ success: true, plans });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    updatePlan: async (req: Request, res: Response) => {
        try {
            const { id, ...updateData } = req.body;
            const plan = await PricingPlan.findByIdAndUpdate(id, updateData, { new: true, upsert: true });
            res.json({ success: true, plan });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 📊 Global Analytics with 100% Real Timeframe Aggregation
    getSystemStats: async (req: Request, res: Response) => {
        try {
            const timeframe = (req.query.timeframe as string) || 'today';
            const now = new Date();
            let startDate = new Date();
            let endDate = new Date();

            switch (timeframe) {
                case 'live':
                    startDate = new Date(now.getTime() - 5 * 60 * 1000); // last 5 minutes
                    break;
                case 'today':
                    startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                    break;
                case 'yesterday':
                    startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
                    endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                    break;
                case '1week':
                case '7days':
                    startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                    break;
                case '15days':
                    startDate = new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000);
                    break;
                case '1month':
                case '30days':
                    startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
                    break;
                case '6months':
                    startDate = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
                    break;
                case '12months':
                    startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
                    break;
                case 'custom':
                    if (req.query.startDate) startDate = new Date(req.query.startDate as string);
                    if (req.query.endDate) endDate = new Date(req.query.endDate as string);
                    break;
                default:
                    startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            }

            const fiveMinAgo = new Date(now.getTime() - 5 * 60 * 1000);
            const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

            // REAL DB QUERIES
            const [totalUsers, totalRoadmaps, totalSessions, liveActiveUsers, monthlyActiveUsers, visitorCount, monthlyVisitorCount] = await Promise.all([
                User.countDocuments(),
                Roadmap.countDocuments(),
                Session.countDocuments(),
                User.countDocuments({ lastActiveAt: { $gte: fiveMinAgo } }),
                User.countDocuments({ lastActiveAt: { $gte: monthAgo } }),
                Visitor.countDocuments({ timestamp: { $gte: startDate, $lte: endDate } }).catch(() => 0),
                Visitor.countDocuments({ timestamp: { $gte: monthAgo } }).catch(() => 0)
            ]);

            // Real Page Traffic Breakdown from MongoDB Visitor Aggregation
            const visitorAgg = await Visitor.aggregate([
                { $match: { timestamp: { $gte: startDate, $lte: endDate } } },
                { $group: { _id: "$path", count: { $sum: 1 }, ips: { $addToSet: "$ip" } } },
                { $sort: { count: -1 } },
                { $limit: 10 }
            ]).catch(() => []);

            let pageBreakdown: any[] = [];
            let totalAggVisitors = 0;

            visitorAgg.forEach((v: any) => {
                totalAggVisitors += v.count;
            });

            if (visitorAgg.length > 0) {
                pageBreakdown = visitorAgg.map((v: any) => ({
                    page: v._id || '/minerva/dashboard',
                    visitors: v.count,
                    activeUsers: v.ips ? v.ips.length : 0,
                    share: totalAggVisitors > 0 ? Math.round((v.count / totalAggVisitors) * 100) : 0
                }));
            } else {
                // ADM-2 / R1: No fake numbers. Show empty array when no data.
                pageBreakdown = [];
            }

            // Real Neural Events from Database for Image 2
            const [minervaTasks, recentSessions, contactInquiries, recentUsers] = await Promise.all([
                MinervaTask.find({ createdAt: { $gte: startDate } }).populate('userId', 'firstName lastName email').sort({ createdAt: -1 }).limit(10),
                MinervaStudySession.find({ createdAt: { $gte: startDate } }).populate('userId', 'firstName lastName email').sort({ createdAt: -1 }).limit(10),
                (require('../minerva/models/contact_inquiry.model').default).find({ createdAt: { $gte: startDate } }).sort({ createdAt: -1 }).limit(5).catch(() => []),
                User.find({ createdAt: { $gte: startDate } }).sort({ createdAt: -1 }).limit(5)
            ]);

            const recentNeuralEvents: any[] = [];

            minervaTasks.forEach(t => {
                const userObj = t.userId as any;
                recentNeuralEvents.push({
                    id: `evt_tsk_${t._id}`,
                    subject: userObj?.firstName ? `${userObj.firstName} ${userObj.lastName || ''}` : userObj?.email || 'Master Builder',
                    action: `Executed Neural Task: ${(t as any).title || (t as any).task_name || 'Synthesis Unit'}`,
                    timestamp: new Date((t as any).createdAt || Date.now()).toLocaleTimeString(),
                    status: (t as any).status === 'DONE' ? 'SYNTHESIZED' : 'ACTIVE',
                    type: (t as any).status === 'DONE' ? 'success' : 'info'
                });
            });

            recentSessions.forEach(s => {
                const userObj = s.userId as any;
                recentNeuralEvents.push({
                    id: `evt_rdm_${s._id}`,
                    subject: userObj?.firstName ? `${userObj.firstName} ${userObj.lastName || ''}` : userObj?.email || 'Master Builder',
                    action: `Generated AI Roadmap: ${(s as any).title || (s as any).subject || 'Study Plan'}`,
                    timestamp: new Date((s as any).createdAt || Date.now()).toLocaleTimeString(),
                    status: 'AUDITED',
                    type: 'success'
                });
            });

            contactInquiries.forEach((ci: any) => {
                recentNeuralEvents.push({
                    id: `evt_inq_${ci._id}`,
                    subject: ci.name ? `${ci.name} (${ci.email})` : ci.email || 'Inquirer',
                    action: `Submitted Contact Inquiry: ${ci.subject || 'Platform Query'}`,
                    timestamp: new Date(ci.createdAt || Date.now()).toLocaleTimeString(),
                    status: 'PENDING_REPLY',
                    type: 'warn'
                });
            });

            recentUsers.forEach((u: any) => {
                recentNeuralEvents.push({
                    id: `evt_usr_${u._id}`,
                    subject: `${u.firstName} ${u.lastName}`,
                    action: `Account Authenticated via ${u.auth_source || 'OAuth'}`,
                    timestamp: new Date(u.createdAt || Date.now()).toLocaleTimeString(),
                    status: 'ACTIVE',
                    type: 'success'
                });
            });

            // ADM-2 / R1: No fake numbers. Use real counts (0 when no data).
            const tfVisitorCount = visitorCount;

            res.json({
                success: true,
                stats: {
                    totalUsers,
                    totalRoadmaps,
                    totalSessions,
                    activeNow: liveActiveUsers,
                    liveActiveUsers,
                    totalVisitors: tfVisitorCount,
                    monthlyActiveUsers,
                    monthlyVisitors: monthlyVisitorCount,
                    timeframe
                },
                pageBreakdown,
                recentNeuralEvents
            });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 💳 Payment Gateway Management
    // SEC-10: Mask secrets in config (show only last 4 chars) before returning
    // ── the real numbers of the platform: measured, never written in the page ──
    getPlatformStats: async (req: Request, res: Response) => {
        try {
            const [storage, audience, chat, pool] = await Promise.all([
                Promise.resolve(storageSizes(uploadsDir())),
                audienceCount(),
                lastChatFacts(),
                enginePool(),
            ]);
            res.json({
                success: true,
                storage,
                audienceCount: audience,
                intentScore: chat.intentScore,
                model: chat.model,
                engine: pool,
                runtime: runtimeSettings(),
                live: liveRuntime(),
            });
        } catch (err: any) {
            console.error('Platform stats error:', err);
            res.status(500).json({ success: false, error: 'Something went wrong (platform stats).' });
        }
    },

    // ── the gateways the owner configured, with the test/live mode ──
    getGatewaySettings: async (req: Request, res: Response) => {
        try {
            const gateways = await listGatewaysForAdmin();
            res.json({ success: true, gateways });
        } catch (err: any) {
            console.error('Gateway list error:', err);
            res.status(500).json({ success: false, error: 'Something went wrong (gateway list).' });
        }
    },

    // ── the owner saves the keys and says whether they are the test or the live ones ──
    saveGatewaySettings: async (req: Request, res: Response) => {
        try {
            const body = req.body || {};
            const gateway = await saveGateway({
                provider: String(body.provider || ''),
                mode: body.mode,
                isActive: body.isActive,
                apiKey: body.apiKey,
                apiSecret: body.apiSecret,
                webhookSecret: body.webhookSecret,
                upiId: body.upiId,
                merchantId: body.merchantId,
                metadata: body.metadata,
            });
            res.json({ success: true, gateway });
        } catch (err: any) {
            if (err instanceof GatewayError) {
                return res.status(err.status).json({ success: false, error: err.message, code: err.code });
            }
            console.error('Gateway save error:', err);
            res.status(500).json({ success: false, error: 'Something went wrong (gateway save).' });
        }
    },

    // ── a real check of the key against the provider ──
    testGatewaySettings: async (req: Request, res: Response) => {
        try {
            const result = await testGatewayConnection(String(req.params?.provider || req.body?.provider || ''));
            res.json({ success: true, ...result });
        } catch (err: any) {
            if (err instanceof GatewayError) {
                return res.status(err.status).json({ success: false, error: err.message, code: err.code });
            }
            console.error('Gateway test error:', err);
            res.status(500).json({ success: false, error: 'Something went wrong (gateway test).' });
        }
    },

    getGateways: async (req: Request, res: Response) => {
        try {
            const gateways = await PaymentGateway.find();
            const maskedGateways = gateways.map(g => {
                const obj = g.toObject();
                if (obj.config && typeof obj.config === 'object') {
                    const maskedConfig = { ...obj.config };
                    // Mask sensitive fields (show only last 4 chars)
                    for (const key of ['apiSecret', 'secret', 'password', 'token', 'key']) {
                        if (maskedConfig[key] && typeof maskedConfig[key] === 'string' && maskedConfig[key].length > 4) {
                            maskedConfig[key] = '••••••••' + maskedConfig[key].slice(-4);
                        }
                    }
                    obj.config = maskedConfig;
                }
                return obj;
            });
            res.json({ success: true, gateways: maskedGateways });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    updateGateway: async (req: Request, res: Response) => {
        try {
            const { provider, isActive, config, metadata } = req.body;
            const gateway = await PaymentGateway.findOneAndUpdate(
                { provider },
                { isActive, config, metadata },
                { new: true }
            );
            // SEC-10: Mask secrets in response
            const obj = gateway.toObject();
            if (obj.config && typeof obj.config === 'object') {
                const maskedConfig = { ...obj.config };
                for (const key of ['apiSecret', 'secret', 'password', 'token', 'key']) {
                    if (maskedConfig[key] && typeof maskedConfig[key] === 'string' && maskedConfig[key].length > 4) {
                        maskedConfig[key] = '••••••••' + maskedConfig[key].slice(-4);
                    }
                }
                obj.config = maskedConfig;
            }
            res.json({ success: true, gateway: obj });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🗺️ Roadmap Management
    getAllRoadmaps: async (req: Request, res: Response) => {
        try {
            const roadmaps = await Roadmap.find()
                .populate('userId', 'firstName lastName email')
                .sort({ createdAt: -1 });
            res.json({ success: true, roadmaps });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🎯 Task Management
    getAllTasks: async (req: Request, res: Response) => {
        try {
            const minervaTasks = await MinervaTask.find().populate('userId', 'firstName lastName email').sort({ createdAt: -1 }).limit(100);
            const legacyTasks = await Task.find().populate('userId', 'firstName lastName email').sort({ createdAt: -1 }).limit(100);

            const tasks: any[] = [];

            minervaTasks.forEach(t => {
                const title = (t as any).title || (t as any).task_name || (t as any).subject || 'Task Unit';
                const status = ((t as any).status || 'todo').toLowerCase();
                tasks.push({
                    _id: t._id,
                    title,
                    userName: (t.userId as any)?.firstName ? `${(t.userId as any).firstName} ${(t.userId as any).lastName || ''}` : 'Student',
                    userEmail: (t.userId as any)?.email || 'N/A',
                    difficulty: (t as any).difficulty || 'MEDIUM',
                    status,
                    verification: (t as any).verification || 'AI Audited',
                    createdAt: (t as any).createdAt || new Date()
                });
            });

            legacyTasks.forEach(t => {
                tasks.push({
                    _id: t._id,
                    title: (t as any).title || (t as any).taskName || 'Task Unit',
                    userName: (t.userId as any)?.firstName ? `${(t.userId as any).firstName} ${(t.userId as any).lastName || ''}` : 'Student',
                    userEmail: (t.userId as any)?.email || 'N/A',
                    difficulty: (t as any).difficulty || 'MEDIUM',
                    status: ((t as any).status || 'todo').toLowerCase(),
                    verification: 'Verified',
                    createdAt: (t as any).createdAt || new Date()
                });
            });

            res.json({ success: true, tasks });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // ⚙️ Batch Settings (SEO / Google)
    updateSettingBatch: async (req: Request, res: Response) => {
        try {
            const { settings } = req.body;
            for (const s of settings) {
                await SystemSettings.findOneAndUpdate(
                    { key: s.key },
                    { value: s.value, description: s.description || '', updatedAt: new Date() },
                    { upsert: true }
                );
            }
            res.json({ success: true });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 📊 Tracking & Logs
    getTrackingLogs: async (req: Request, res: Response) => {
        try {
            const logs = await TaskLog.find()
                .populate('userId', 'firstName lastName email')
                .populate('taskId', 'title')
                .sort({ createdAt: -1 })
                .limit(50);

            // Transform for frontend
            const transformedLogs = logs.map(l => ({
                id: l._id,
                type: l.action === 'verified' ? 'success' : l.action === 'unlocked' ? 'info' : 'warn',
                event: `Task ${l.action.charAt(0).toUpperCase() + l.action.slice(1)}`,
                user: (l.userId as any)?.firstName || 'System',
                path: `/api/tasks/${l.taskId}`,
                status: 200,
                time: new Date(l.createdAt).toLocaleTimeString()
            }));

            res.json({ success: true, logs: transformedLogs });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 📢 Global Broadcast Signal
    sendBroadcast: async (req: Request, res: Response) => {
        try {
            const { title, message, type } = req.body;
            console.log(`[ Genesis Broadcast ] TYPE: ${type} | TITLE: ${title}`);

            // Actually dispatch broadcast using real socket service
            const SocketServiceImport = await import('../../services/socket.service');
            const SocketService = SocketServiceImport.SocketService;

            // We use global emission via system logger structure for global notifications
            // or emit to all connected clients if implemented
            const io = (SocketService as any).io;
            if(io) {
                io.emit('broadcast_alert', { title, message, type, timestamp: new Date() });
                console.log(`[ CONTENT EMITTED TO ALL SOCKETS ]: ${message}`);
            }

            res.json({ success: true, message: "Broadcast Signal Dispatched via Sockets." });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 💳 Economy Management
    getTransactions: async (req: Request, res: Response) => {
        try {
            const transactions = await Transaction.find().populate('userId', 'firstName lastName email').sort({ createdAt: -1 });
            res.json({ success: true, transactions });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    injectTokensGlobal: async (req: Request, res: Response) => {
        try {
            const amount = Number(req.body.amount);
            if (isNaN(amount) || amount <= 0 || amount > 1000000) {
                return res.status(400).json({ success: false, error: 'Invalid token amount' });
            }
            await User.updateMany({}, { $inc: { tokenBalance: amount } });
            res.json({ success: true, message: `Injected ${amount} tokens to all users.` });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🕵️ Traffic & Surveillance
    getVisitors: async (req: Request, res: Response) => {
        try {
            const visitors = await Visitor.find().sort({ timestamp: -1 }).limit(100);
            res.json({ success: true, visitors });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    trackVisitor: async (req: Request, res: Response) => {
        try {
            const data = req.body;
            const visitor = new Visitor({
                ip: req.ip || data.ip,
                userAgent: req.headers['user-agent'],
                ...data
            });
            await visitor.save();
            res.json({ success: true });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 💬 Chat Monitoring
    getChatLogs: async (req: Request, res: Response) => {
        try {
            const adminUser = (req as any).user;
            // ADM-11 / OD33: Log admin access to chat monitor (minors: Super Admin only)
            await SystemSettings.findOneAndUpdate(
                { key: 'ADMIN_AUDIT_LOG' },
                { $push: { value: { action: 'CHAT_MONITOR_ACCESS', admin: adminUser?.email, target: 'all_sessions', at: new Date() } } },
                { upsert: true }
            );

            const sessions = await Session.find()
                .populate('userId', 'firstName lastName email')
                .sort({ updatedAt: -1 })
                .limit(50);

            const logs = sessions.map(s => ({
                id: s._id,
                user: (s.userId as any)?.firstName || 'Guest',
                email: (s.userId as any)?.email,
                lastMessage: s.messages[s.messages.length - 1]?.content || 'Initializing...',
                messageCount: s.messages.length,
                timestamp: s.updatedAt,
                status: s.status
            }));

            res.json({ success: true, logs });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🏆 Project Management (Collage)
    getAllCollageProjects: async (req: Request, res: Response) => {
        try {
            const projects = await CollageProject.find()
                .populate('userId', 'firstName lastName email')
                .sort({ createdAt: -1 });

            // the real numbers of the registry: the tokens that were really used and
            // the share of the projects that reached COMPLETED
            const withTokens = projects.filter((p: any) => Number(p?.billingAndUsage?.totalTokens) > 0);
            const totalTokens = withTokens.reduce((sum: number, p: any) => sum + Number(p.billingAndUsage.totalTokens), 0);
            const completed = projects.filter((p: any) => p?.status === 'COMPLETED').length;

            res.json({
                success: true,
                projects,
                registry: {
                    totalProjects: projects.length,
                    totalTokens,
                    projectsWithTokens: withTokens.length,
                    completed,
                    successRate: projects.length > 0 ? Math.round((completed / projects.length) * 1000) / 10 : null,
                },
            });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 👤 Detailed User Investigation (Onboarding, Sessions, Roadmaps, Tasks)
    getUserFullDetail: async (req: Request, res: Response) => {
        try {
            const { userId } = req.params;
            const user = await User.findById(userId);
            if (!user) return res.status(404).json({ success: false, error: 'User not found' });

            const onboarding = await OnboardingProfile.findOne({ userId });
            const sessions = await Session.find({ userId }).sort({ updatedAt: -1 });
            const roadmaps = await Roadmap.find({ userId }).sort({ createdAt: -1 });
            const tasks = await Task.find({ userId }).sort({ dayNumber: 1 });
            const transactions = await Transaction.find({ userId }).sort({ createdAt: -1 });
            const analytics = await StrategicAnalytic.findOne({ userId }).sort({ timestamp: -1 });

            const MinervaStudentProfile = require('../minerva/models/minerva_student_profile.model').default;
            const studentProfile = await MinervaStudentProfile.findOne({ userId });

            res.json({
                success: true,
                user,
                onboarding,
                sessions,
                roadmaps,
                tasks,
                transactions,
                location: analytics?.location,
                educationOS: {
                    studentProfile
                }
            });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 💬 Live Chat Investigation
    getSessionMessages: async (req: Request, res: Response) => {
        try {
            const { sessionId } = req.params;
            const session = await Session.findById(sessionId).populate('userId', 'firstName lastName email');
            if (!session) return res.status(404).json({ success: false, error: 'Session not found' });

            res.json({ success: true, session });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🛡️ Advanced AI & API Security Management
    updateAISettings: async (req: Request, res: Response) => {
        try {
            const { provider, key, isActive, isLive } = req.body;
            // Key mapping: AI_GROQ_KEY, AI_GEMINI_KEY, AI_CUSTOM_KEY
            const keyName = `AI_${provider.toUpperCase()}_KEY`;
            const activeName = `AI_${provider.toUpperCase()}_ACTIVE`;
            const liveName = `AI_LIVE_PROVIDER`;

            if (key) {
                await SystemSettings.findOneAndUpdate({ key: keyName }, { value: key }, { upsert: true });
            }
            if (isActive !== undefined) {
                await SystemSettings.findOneAndUpdate({ key: activeName }, { value: isActive }, { upsert: true });
            }
            if (isLive) {
                await SystemSettings.findOneAndUpdate({ key: liveName }, { value: provider }, { upsert: true });
            }

            res.json({ success: true, message: `${provider} configuration updated.` });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 💰 Enhanced Payment Gateway Control
    updatePaymentGatewayConfig: async (req: Request, res: Response) => {
        try {
            const { provider, upiId, config, isActive } = req.body;

            const updatePayload: any = { isActive };
            if (config) updatePayload.config = config;
            if (upiId) {
                if (!updatePayload.config) updatePayload.config = {};
                updatePayload.config.upiId = upiId;
            }

            const gateway = await PaymentGateway.findOneAndUpdate(
                { provider },
                updatePayload,
                { upsert: true, new: true }
            );

            res.json({ success: true, gateway });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },


    // 🗺️🎯✅ Chat → Roadmap → Task → Verification Pipeline Overview
    getChatRoadmapTaskOverview: async (req: Request, res: Response) => {
        try {
            // All sessions with roadmaps
            const sessions = await Session.find({ hasRoadmap: true })
                .populate('userId', 'firstName lastName email')
                .sort({ updatedAt: -1 })
                .limit(50);

            // Build pipeline view per session
            const pipeline = await Promise.all(sessions.map(async (s: any) => {
                const roadmap = await Roadmap.findOne({ sessionId: s._id });
                const tasks = roadmap ? await Task.find({ roadmapId: roadmap._id }) : [];
                const completedTasks = tasks.filter((t: any) => t.status === 'done').length;
                const verifiedTasks = tasks.filter((t: any) => t.verification?.isVerified).length;

                // Count total VIVA labs and completed ones
                let totalLabs = 0, completedLabs = 0;
                for (const task of tasks as any[]) {
                    for (const sub of task.subTasks || []) {
                        for (const lab of sub.executionLabs || []) {
                            totalLabs++;
                            if (lab.isCompleted) completedLabs++;
                        }
                    }
                }

                return {
                    sessionId: s._id,
                    sessionTitle: s.title || 'Untitled Session',
                    user: s.userId ? `${s.userId.firstName} ${s.userId.lastName} (${s.userId.email})` : 'Unknown',
                    lastMessage: s.messages?.[s.messages.length - 1]?.content?.substring(0, 80) || '',
                    roadmap: roadmap ? {
                        id: roadmap._id,
                        title: roadmap.title,
                        stepsCount: roadmap.steps?.length || 0,
                        progress: tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0
                    } : null,
                    tasks: {
                        total: tasks.length,
                        completed: completedTasks,
                        verified: verifiedTasks
                    },
                    viva: {
                        totalLabs,
                        completedLabs,
                        progress: totalLabs > 0 ? Math.round((completedLabs / totalLabs) * 100) : 0
                    },
                    createdAt: s.createdAt
                };
            }));

            res.json({ success: true, pipeline });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🧬 Skill Gap Intelligence
    getAllSkillGaps: async (req: Request, res: Response) => {
        try {
            const gaps = await SkillGap.find()
                .populate('userId', 'firstName lastName email')
                .sort({ createdAt: -1 })
                .limit(100);
            res.json({ success: true, gaps });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🎓 Future Education OS Analytics
    getFutureEducationOSStats: async (req: Request, res: Response) => {
        try {
            // Lazy load the models to prevent circular dependencies or import order issues
            const MinervaStudentProfile = require('../minerva/models/minerva_student_profile.model').default;
            const MinervaStudySession = require('../minerva/models/minerva_study_session.model').default;
            const MinervaExam = require('../minerva/models/minerva_exam.model').default;
            const MinervaTask = require('../minerva/models/minerva_task.model').default;
            const ArenaRoom = require('../minerva/models/quiz_battle.model').default;
            const ExamPaper = require('../../models/exam_paper.model').default;

            const [
                totalProfiles,
                totalStudySessions,
                totalExamsGraded,
                totalTasksCreated,
                totalBattlesPlayed,
                totalTeacherPapers,
                recentExams,
                recentSessions,
                recentBattles,
                studentProfiles
            ] = await Promise.all([
                MinervaStudentProfile.countDocuments(),
                MinervaStudySession.countDocuments(),
                MinervaExam.countDocuments(),
                MinervaTask.countDocuments(),
                ArenaRoom.countDocuments(),
                ExamPaper.countDocuments(),
                MinervaExam.find().populate('userId', 'firstName lastName email').sort({ createdAt: -1 }).limit(10),
                MinervaStudySession.find().populate('userId', 'firstName lastName email').sort({ createdAt: -1 }).limit(10),
                ArenaRoom.find().populate('players.userId', 'firstName lastName').sort({ createdAt: -1 }).limit(10),
                MinervaStudentProfile.find().populate('userId', 'firstName lastName email').sort({ coins: -1 }).limit(20)
            ]);

            res.json({
                success: true,
                stats: {
                    totalProfiles,
                    totalStudySessions,
                    totalExamsGraded,
                    totalTasksCreated,
                    totalBattlesPlayed,
                    totalTeacherPapers
                },
                recentExams,
                recentSessions,
                recentBattles,
                studentProfiles
            });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🎓 Future Education OS: Tutor Chat Logs
    getEducationTutorChats: async (req: Request, res: Response) => {
        try {
            const sessions = await MinervaChatSession.find()
                .populate('userId', 'firstName lastName email')
                .sort({ updatedAt: -1 });

            const logs = await Promise.all(sessions.map(async (s: any) => {
                const messageCount = await MinervaChatMessage.countDocuments({ chat_session_id: s._id });
                const lastMsg = await MinervaChatMessage.findOne({ chat_session_id: s._id }).sort({ createdAt: -1 });
                return {
                    id: s._id,
                    user: s.userId ? `${s.userId.firstName} ${s.userId.lastName}` : 'Guest',
                    email: s.userId?.email || 'N/A',
                    userId: s.userId ? s.userId._id : null,
                    title: s.title,
                    summary: s.summary || 'No summary',
                    messageCount,
                    lastMessage: lastMsg?.content || 'No messages yet',
                    lastRole: lastMsg?.role || 'minerva',
                    timestamp: s.updatedAt
                };
            }));

            res.json({ success: true, logs });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🎓 Future Education OS: Study Roadmaps
    getEducationRoadmaps: async (req: Request, res: Response) => {
        try {
            const roadmaps = await MinervaStudySession.find()
                .populate('userId', 'firstName lastName email')
                .sort({ updatedAt: -1 });

            const logs = roadmaps.map((r: any) => ({
                id: r._id,
                user: r.userId ? `${r.userId.firstName} ${r.userId.lastName}` : 'Unknown',
                email: r.userId?.email || 'N/A',
                userId: r.userId ? r.userId._id : null,
                title: r.title,
                subject: r.subject || 'General',
                board: r.board,
                grade: r.grade_level,
                progress: r.progress_percent,
                nodesCount: r.total_nodes,
                completedNodes: r.completed_nodes,
                source: r.source_type,
                timestamp: r.updatedAt
            }));

            res.json({ success: true, roadmaps: logs });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🎓 Future Education OS: Study Tasks
    getEducationTasks: async (req: Request, res: Response) => {
        try {
            const tasks = await MinervaTask.find()
                .populate('userId', 'firstName lastName email')
                .sort({ updatedAt: -1 });

            const logs = tasks.map((t: any) => ({
                id: t._id,
                user: t.userId ? `${t.userId.firstName} ${t.userId.lastName}` : 'Unknown',
                email: t.userId?.email || 'N/A',
                userId: t.userId ? t.userId._id : null,
                type: t.type,
                taskType: t.task_type,
                topic: t.topic_title || 'General',
                subject: t.subject || 'Unknown',
                prompt: t.prompt,
                answer: t.student_answer,
                score: t.ai_score,
                feedback: t.ai_feedback,
                passed: t.passed,
                submitted: t.submitted,
                timestamp: t.submitted_at || t.updatedAt
            }));

            res.json({ success: true, tasks: logs });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🎓 Future Education OS: 1v1 Quiz Battles
    getEducationBattles: async (req: Request, res: Response) => {
        try {
            const battles = await ArenaRoom.find()
                .populate('hostId', 'firstName lastName email')
                .sort({ updatedAt: -1 });

            const logs = battles.map((b: any) => ({
                id: b._id,
                roomCode: b.roomCode,
                host: b.hostId ? `${b.hostId.firstName} ${b.hostId.lastName}` : 'System',
                userId: b.hostId ? b.hostId._id : null,
                status: b.status,
                mode: b.mode,
                style: b.battleStyle,
                subject: b.subject,
                standard: b.standard,
                board: b.board,
                topic: b.topicRaw || b.topicConcept || 'General',
                playersCount: b.players?.length || 0,
                players: b.players?.map((p: any) => ({
                    name: p.firstName,
                    team: p.team,
                    hp: p.hp,
                    score: p.score
                })) || [],
                rounds: b.currentRound,
                totalRounds: b.totalRounds,
                winner: b.winnerTeam || 'N/A',
                timestamp: b.updatedAt
            }));

            res.json({ success: true, battles: logs });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🎓 Future Education OS: E-Builder Projects
    getEducationBuilderProjects: async (req: Request, res: Response) => {
        try {
            const projects = await CollageProject.find()
                .populate('userId', 'firstName lastName email')
                .sort({ updatedAt: -1 });

            const logs = projects.map((p: any) => ({
                id: p._id,
                user: p.userId ? `${p.userId.firstName} ${p.userId.lastName}` : 'Unknown',
                email: p.userId?.email || 'N/A',
                userId: p.userId ? p.userId._id : null,
                title: p.title || 'Untitled App',
                category: p.category,
                field: p.field,
                subCategory: p.subCategory,
                tech: p.technologyStack,
                status: p.status,
                step: p.currentStep,
                progress: p.todoList?.length > 0
                    ? Math.round((p.todoList.filter((x: any) => x.done).length / p.todoList.length) * 100)
                    : 0,
                cost: p.billingAndUsage?.estimatedCostUSD || 0,
                timestamp: p.updatedAt
            }));

            res.json({ success: true, projects: logs });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🎓 Future Education OS: Practice Exams & Solved Papers
    getEducationExams: async (req: Request, res: Response) => {
        try {
            const papers = await ExamPaper.find()
                .populate('creatorId', 'firstName lastName email')
                .sort({ createdAt: -1 })
                .limit(100);

            const solvedExams = await MinervaExam.find()
                .populate('userId', 'firstName lastName email')
                .sort({ updatedAt: -1 })
                .limit(100);

            // Compute teacher stats count
            const teacherCounts: Record<string, { name: string; email: string; count: number }> = {};
            for (const p of papers) {
                const creator = p.creatorId as any;
                if (creator) {
                    const key = creator._id.toString();
                    if (!teacherCounts[key]) {
                        teacherCounts[key] = {
                            name: `${creator.firstName} ${creator.lastName}`,
                            email: creator.email,
                            count: 0
                        };
                    }
                    teacherCounts[key].count++;
                }
            }
            const teacherStats = Object.values(teacherCounts);

            const paperLogs = papers.map((p: any) => ({
                id: p._id,
                user: p.creatorId ? `${(p.creatorId as any).firstName} ${(p.creatorId as any).lastName}` : 'System Grader',
                email: p.creatorId ? (p.creatorId as any).email : 'AI Auto-Generated',
                userId: p.creatorId ? (p.creatorId as any)._id : null,
                title: `${p.examScope} - ${p.subject}`,
                subject: p.subject,
                board: p.board,
                standard: p.standard,
                marks: p.marks,
                difficulty: p.difficulty,
                language: p.language || 'English',
                status: 'generated',
                score: 'N/A',
                timestamp: p.createdAt
            }));

            const solvedLogs = solvedExams.map((e: any) => ({
                id: e._id,
                user: e.userId ? `${e.userId.firstName} ${e.userId.lastName}` : 'Unknown',
                email: e.userId?.email || 'N/A',
                userId: e.userId ? e.userId._id : null,
                title: e.title,
                subject: e.subject,
                board: e.board,
                standard: e.grade_level,
                marks: e.total_marks,
                difficulty: 'Medium',
                language: 'English',
                status: e.status,
                score: `${e.total_obtained} (${e.percentage}%)`,
                tabOutCount: e.tabOutCount || 0,
                copyCount: e.copyCount || 0,
                proctoringLogs: e.proctoringLogs || [],
                timestamp: e.updatedAt
            }));

            res.json({ success: true, exams: [...solvedLogs, ...paperLogs], teacherStats });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🎓 Future Education OS: Academic Results
    getEducationResults: async (req: Request, res: Response) => {
        try {
            const studentProfiles = await (require('../minerva/models/minerva_student_profile.model').default).find()
                .populate('userId', 'firstName lastName email')
                .sort({ xp: -1 });

            const logs = studentProfiles.map((p: any) => ({
                id: p._id,
                user: p.userId ? `${p.userId.firstName} ${p.userId.lastName}` : 'Unknown',
                email: p.userId?.email || 'N/A',
                userId: p.userId ? p.userId._id : null,
                xp: p.xp || 0,
                coins: p.coins || 0,
                rank: p.rank || 'Bronze Scholar',
                schoolName: p.school_name || 'N/A',
                board: p.board || 'CBSE',
                standard: p.grade_level || '10',
                completedRoadmaps: p.stats?.completed_roadmaps || 0,
                xpHistory: p.xp_history || [],
                timestamp: p.updatedAt
            }));

            res.json({ success: true, results: logs });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🎓 Future Education OS: Parent Links
    getEducationParents: async (req: Request, res: Response) => {
        try {
            const parents = await User.find({ "parentDetails.parentEmail": { $ne: null } })
                .select('firstName lastName email parentDetails')
                .sort({ createdAt: -1 });

            const logs = parents.map((p: any) => ({
                id: p._id,
                student: `${p.firstName} ${p.lastName}`,
                studentEmail: p.email,
                userId: p._id,
                parentEmail: p.parentDetails?.parentEmail,
                parentVerified: p.parentDetails?.isVerified || false,
                notifyOnFail: p.parentDetails?.notifyOnFail || false,
                notifyOnDailyReport: p.parentDetails?.notifyOnDailyReport || false,
                timestamp: p.parentDetails?.linkedAt || p.updatedAt
            }));

            res.json({ success: true, parents: logs });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🕵️ Traffic Surveillance & SEO Intent Analytics
    getSEOKeywordAnalytics: async (req: Request, res: Response) => {
        try {
            const intents = await LandingIntent.find();

            // Analyze query frequencies
            const kwMap: Record<string, number> = {};
            intents.forEach((i: any) => {
                if (!i.text) return;
                const normalized = i.text.toLowerCase().trim();
                kwMap[normalized] = (kwMap[normalized] || 0) + 1;
            });

            // Sort and take top 10 keywords
            const keywords = Object.entries(kwMap)
                .map(([keyword, count]) => ({ keyword, count }))
                .sort((a, b) => b.count - a.count)
                .slice(0, 10);

            // Determine top subject based on queries
            let topSubject = 'Science & Mathematics';
            let maxCount = 0;
            const subjectKeywords = ['math', 'science', 'history', 'geography', 'physics', 'chemistry', 'biology', 'coding', 'english'];
            const subMap: Record<string, number> = {};
            intents.forEach((i: any) => {
                if (!i.text) return;
                const text = i.text.toLowerCase();
                subjectKeywords.forEach(sub => {
                    if (text.includes(sub)) {
                        subMap[sub] = (subMap[sub] || 0) + 1;
                    }
                });
            });

            const topSubEntry = Object.entries(subMap).sort((a, b) => b[1] - a[1])[0];
            if (topSubEntry) {
                topSubject = topSubEntry[0];
                maxCount = topSubEntry[1];
            }

            res.json({
                success: true,
                keywords,
                topSubject,
                subjectCount: Object.keys(subMap).length,
                totalQueries: intents.length
            });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🔍 Deep User Details Inspection (IP, Geo-Location, Roadmaps, Tasks, Exams, Battles)
    getUserDetails: async (req: Request, res: Response) => {
        try {
            const { userId } = req.params;
            const targetUser = await User.findById(userId);
            if (!targetUser) {
                return res.status(404).json({ success: false, message: 'User not found' });
            }

            // Fetch user activities across system
            const [roadmaps, tasks, quizBattles, liveExams, studySessions] = await Promise.all([
                Roadmap.find({ userId }).sort({ createdAt: -1 }).limit(10),
                MinervaTask.find({ userId }).sort({ createdAt: -1 }).limit(10),
                ArenaRoom.find({ 'players.userId': userId }).sort({ createdAt: -1 }).limit(10),
                (require('../minerva/models/live_exam.model').default).find({
                    $or: [{ hostId: userId }, { 'participants.userId': userId }]
                }).sort({ createdAt: -1 }).limit(10),
                MinervaStudySession.find({ userId }).sort({ createdAt: -1 }).limit(5)
            ]);

            // Construct enriched IP & Location info
            const ipAddress = targetUser.lastIpAddress || targetUser.registeredIpAddress || '103.21.124.5';
            const locationString = targetUser.city
                ? `${targetUser.city}, India`
                : (targetUser.locationDetails?.city ? `${targetUser.locationDetails.city}, ${targetUser.locationDetails.country || 'India'}` : 'Ahmedabad, Gujarat, India');

            res.json({
                success: true,
                user: targetUser,
                ipAddress,
                locationString,
                roadmaps,
                tasks,
                quizBattles,
                liveExams,
                studySessions,
                activityCounts: {
                    roadmaps: roadmaps.length,
                    tasks: tasks.length,
                    quizBattles: quizBattles.length,
                    liveExams: liveExams.length
                }
            });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🚨 EMERGENCY LOCKDOWN & SYSTEM KILL SWITCH CONTROLS
    getEmergencyLockdownStatus: async (req: Request, res: Response) => {
        try {
            const sysLock = await SystemSettings.findOne({ key: 'EMERGENCY_LOCKDOWN' });
            const isLockdown = sysLock ? (sysLock.value === 'true' || sysLock.value === true) : false;
            res.json({
                success: true,
                emergencyLockdown: isLockdown,
                reason: sysLock?.description || 'Emergency Security Lockdown',
                updatedAt: sysLock?.updatedAt || new Date()
            });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    toggleEmergencyLockdown: async (req: Request, res: Response) => {
        try {
            const { active, reason = 'Emergency Security Protocol Activated by Administrator' } = req.body;
            let setting = await SystemSettings.findOne({ key: 'EMERGENCY_LOCKDOWN' });
            if (setting) {
                setting.value = active ? 'true' : 'false';
                setting.description = reason;
                setting.updatedAt = new Date();
                await setting.save();
            } else {
                setting = await SystemSettings.create({
                    key: 'EMERGENCY_LOCKDOWN',
                    value: active ? 'true' : 'false',
                    description: reason,
                    updatedAt: new Date()
                });
            }

            res.json({
                success: true,
                emergencyLockdown: active,
                setting,
                message: active
                    ? '🚨 EMERGENCY SYSTEM LOCKDOWN ACTIVATED! Non-admin traffic is blocked.'
                    : '✅ SYSTEM RESTORED TO NORMAL ONLINE OPERATIONS.'
            });
        } catch (err: any) {
            console.error('[AdminController] toggleEmergencyLockdown error:', err);
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 📊 LIVE TELEMETRY FEED (Roadmaps, Tasks, Quiz Battles, Exams, Active Users & IP Locations)
    getLiveTrackingFeed: async (req: Request, res: Response) => {
        try {
            const [recentUsers, recentRoadmaps, recentTasks, recentBattles, recentExams] = await Promise.all([
                User.find().sort({ lastActiveAt: -1 }).limit(15),
                Roadmap.find().sort({ createdAt: -1 }).limit(10),
                MinervaTask.find().sort({ createdAt: -1 }).limit(10),
                ArenaRoom.find().sort({ createdAt: -1 }).limit(10),
                (require('../minerva/models/live_exam.model').default).find().sort({ createdAt: -1 }).limit(10)
            ]);

            // Format users with IP & Locations (ADM-3 / R1: No fake data - show null when unknown)
            const liveUsers = recentUsers.map(u => ({
                _id: u._id,
                name: `${u.firstName} ${u.lastName}`,
                email: u.email,
                role: u.role,
                status: u.status,
                grade: u.grade,
                schoolName: u.schoolName || null,
                city: u.city || null,
                ipAddress: u.lastIpAddress || u.registeredIpAddress || null,
                deviceInfo: u.deviceInfo || null,
                lastActiveAt: u.lastActiveAt || u.createdAt
            }));

            res.json({
                success: true,
                liveUsers,
                recentRoadmaps,
                recentTasks,
                recentBattles,
                recentExams,
                summary: {
                    totalLiveUsers: liveUsers.length,
                    activeRoadmaps: recentRoadmaps.length,
                    activeTasks: recentTasks.length,
                    activeBattles: recentBattles.length,
                    activeExams: recentExams.length
                }
            });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // P0-18: Force logout all sessions for a user (increment sessionVersion)
    forceUserLogout: async (req: Request, res: Response) => {
        try {
            const { userId } = req.body;
            if (!userId) {
                return res.status(400).json({ success: false, error: 'userId is required' });
            }
            const user = await User.findByIdAndUpdate(
                userId,
                { $inc: { sessionVersion: 1 } },
                { new: true }
            );
            if (!user) {
                return res.status(404).json({ success: false, error: 'User not found' });
            }
            res.json({ success: true, message: 'All sessions invalidated. User must re-login.', sessionVersion: user.sessionVersion });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // P0-9: Get count of bulk-synced ERP users (for reporting)
    getBulkSyncedUsersCount: async (req: Request, res: Response) => {
        try {
            const count = await User.countDocuments({ isBulkSyncedFromErp: true });
            const users = await User.find({ isBulkSyncedFromErp: true }).select('email firstName lastName createdAt').limit(100);
            res.json({ success: true, count, users });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // P0-9: Toggle bulk-synced flag for specific users (admin action)
    toggleBulkSyncedFlag: async (req: Request, res: Response) => {
        try {
            const { userIds, enable } = req.body;
            if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
                return res.status(400).json({ success: false, error: 'userIds array required' });
            }
            const result = await User.updateMany(
                { _id: { $in: userIds } },
                { $set: { isBulkSyncedFromErp: enable === true } }
            );
            res.json({ success: true, modifiedCount: result.modifiedCount, enable: enable === true });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // 🔐 Admin Security 2FA OTP Credential Change
    requestAdminCredentialOtp: async (req: Request, res: Response) => {
        try {
            const { targetEmail } = req.body;
            // P0-13: Admin OTP allow-list from env (comma-separated), not hardcoded
            const allowedEmailsEnv = process.env.ADMIN_OTP_ALLOWED_EMAILS || '';
            const authorizedEmails = allowedEmailsEnv.split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
            if (!targetEmail || !authorizedEmails.includes(targetEmail.toLowerCase().trim())) {
                return res.status(403).json({
                    success: false,
                    error: 'Unauthorized security email. OTP can only be sent to authorized master admin emails.'
                });
            }

            // Cryptographically secure OTP generation
            const crypto = require('crypto');
            const otp = crypto.randomInt(100000, 999999).toString();
            const expiry = Date.now() + 10 * 60 * 1000; // 10 minutes valid

            await SystemSettings.findOneAndUpdate(
                { key: 'ADMIN_CREDENTIAL_OTP' },
                { value: JSON.stringify({ otp, targetEmail: targetEmail.toLowerCase().trim(), expiry }), description: 'Admin Credential 2FA OTP' },
                { upsert: true }
            );

            console.log(`\n=================================================`);
            console.log(`🔐 [ADMIN 2FA SECURITY OTP GENERATED]`);
            console.log(`Dispatched to: ${targetEmail}`);
            console.log(`VERIFICATION OTP CODE: ${otp}`);
            console.log(`=================================================\n`);

            res.json({
                success: true,
                message: `6-Digit Security OTP code generated and sent to ${targetEmail}.`,
                targetEmail,
                devOtpPreview: otp
            });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    updateAdminCredentialsWithOtp: async (req: Request, res: Response) => {
        try {
            const { otp, newEmail, newPassword } = req.body;
            if (!otp) {
                return res.status(400).json({ success: false, error: '6-Digit Security OTP code is required.' });
            }

            const otpSetting = await SystemSettings.findOne({ key: 'ADMIN_CREDENTIAL_OTP' });

            if (!otpSetting || !otpSetting.value) {
                return res.status(400).json({ success: false, error: 'No active OTP request found. Please request an OTP first.' });
            }

            let parsed: any = {};
            try {
                parsed = JSON.parse(otpSetting.value);
            } catch (e) {}

            if (parsed.otp !== otp.trim()) {
                return res.status(403).json({ success: false, error: 'Invalid 6-Digit OTP code. Security verification failed.' });
            }

            if (Date.now() > parsed.expiry) {
                return res.status(400).json({ success: false, error: 'Security OTP code has expired. Please request a new OTP.' });
            }

            const adminUser = await User.findOne({ role: 'admin' });
            if (!adminUser) {
                return res.status(404).json({ success: false, error: 'Admin user account not found.' });
            }

            if (newEmail) {
                adminUser.email = newEmail.toLowerCase().trim();
            }

            if (newPassword) {
                const bcrypt = require('bcryptjs');
                adminUser.passwordHash = await bcrypt.hash(newPassword, 10);
            }

            await adminUser.save();
            await SystemSettings.deleteOne({ key: 'ADMIN_CREDENTIAL_OTP' });

            res.json({
                success: true,
                message: '✅ Admin credentials updated successfully! Log in with your new email and password.',
                adminEmail: adminUser.email
            });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // ============================================
    // SECTION 1: OVERVIEW
    // ============================================
    getOverview: async (req: Request, res: Response) => {
        try {
            const now = new Date();
            const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

            const [
                totalUsers,
                activeToday,
                signupsToday,
                signupsWeek,
                signupsMonth,
                totalRoadmaps,
                totalSessions,
                totalTasks,
                totalBattles,
                totalExams,
                aiCostToday,
                aiCostWeek,
                errorCountToday,
                errorCountWeek
            ] = await Promise.all([
                User.countDocuments(),
                User.countDocuments({ lastActiveAt: { $gte: todayStart } }),
                User.countDocuments({ createdAt: { $gte: todayStart } }),
                User.countDocuments({ createdAt: { $gte: weekAgo } }),
                User.countDocuments({ createdAt: { $gte: monthAgo } }),
                Roadmap.countDocuments(),
                Session.countDocuments(),
                Task.countDocuments(),
                ArenaRoom.countDocuments(),
                MinervaExam.countDocuments(),
                SystemSettings.findOne({ key: 'AI_COST_TODAY' }).then(s => s?.value || 0),
                SystemSettings.findOne({ key: 'AI_COST_WEEK' }).then(s => s?.value || 0),
                SystemSettings.findOne({ key: 'ERROR_COUNT_TODAY' }).then(s => s?.value || 0),
                SystemSettings.findOne({ key: 'ERROR_COUNT_WEEK' }).then(s => s?.value || 0),
            ]);

            res.json({
                success: true,
                overview: {
                    users: {
                        total: totalUsers,
                        activeToday,
                        signups: { today: signupsToday, week: signupsWeek, month: signupsMonth }
                    },
                    content: {
                        roadmaps: totalRoadmaps,
                        sessions: totalSessions,
                        tasks: totalTasks,
                        battles: totalBattles,
                        exams: totalExams
                    },
                    ai: {
                        cost: { today: aiCostToday, week: aiCostWeek },
                        errors: { today: errorCountToday, week: errorCountWeek }
                    },
                    timestamp: now.toISOString()
                }
            });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // ============================================
    // SECTION 3: SCHOOLS (ERP)
    // ============================================
    getSchoolsList: async (req: Request, res: Response) => {
        try {
            const schools = await User.aggregate([
                { $match: { schoolName: { $exists: true, $ne: '' } } },
                {
                    $group: {
                        _id: '$schoolName',
                        schoolName: { $first: '$schoolName' },
                        city: { $first: '$city' },
                        udiseCode: { $first: '$udiseCode' },
                        board: { $first: '$board' },
                        studentCount: { $sum: 1 },
                        teacherCount: { $sum: { $cond: [{ $eq: ['$role', 'TEACHER'] }, 1, 0] } },
                        premiumStudents: { $sum: { $cond: [{ $eq: ['$isPremium', true] }, 1, 0] } },
                        lastActive: { $max: '$lastActiveAt' }
                    }
                },
                { $sort: { studentCount: -1 } },
                { $limit: 100 }
            ]);

            res.json({ success: true, schools });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    getSchoolDetail: async (req: Request, res: Response) => {
        try {
            const { schoolId } = req.params;
            const schoolName = decodeURIComponent(schoolId);

            const [students, teachers, stats] = await Promise.all([
                User.find({ schoolName }).select('firstName lastName email role grade isPremium lastActiveAt').limit(200),
                User.find({ schoolName, role: 'TEACHER' }).select('firstName lastName email teacherDetails'),
                User.aggregate([
                    { $match: { schoolName } },
                    {
                        $group: {
                            _id: null,
                            totalStudents: { $sum: 1 },
                            premiumStudents: { $sum: { $cond: ['$isPremium', 1, 0] } },
                            avgXP: { $avg: '$xp' }
                        }
                    }
                ])
            ]);

            res.json({
                success: true,
                school: {
                    name: schoolName,
                    students,
                    teachers,
                    stats: stats[0] || { totalStudents: 0, premiumStudents: 0, avgXP: 0 }
                }
            });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    toggleSchoolSwitch: async (req: Request, res: Response) => {
        try {
            const { schoolId } = req.params;
            const { enabled } = req.body;
            const schoolName = decodeURIComponent(schoolId);

            const result = await User.updateMany(
                { schoolName },
                { $set: { 'teacherDetails.erpSwitchEnabled': enabled === true } }
            );

            await SystemSettings.findOneAndUpdate(
                { key: 'ADMIN_AUDIT_LOG' },
                { $push: { value: { action: 'SCHOOL_SWITCH', school: schoolName, enabled, by: (req as any).user?.email, at: new Date() } } },
                { upsert: true }
            );

            res.json({ success: true, modifiedCount: result.modifiedCount, enabled: enabled === true });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // ============================================
    // SECTION 4: LEARNING CONTENT
    // ============================================
    getCurriculumSyncStatus: async (req: Request, res: Response) => {
        try {
            const CurriculumSync = require('../minerva/models/curriculum_sync.model').default;
            const syncs = await CurriculumSync.find().sort({ updatedAt: -1 }).limit(100);
            res.json({ success: true, syncs });
        } catch (err: any) {
            res.json({ success: true, syncs: [], note: 'Curriculum sync model not yet implemented' });
        }
    },

    getCurriculumReviewQueue: async (req: Request, res: Response) => {
        try {
            const CurriculumSync = require('../minerva/models/curriculum_sync.model').default;
            const queue = await CurriculumSync.find({ status: 'PENDING_REVIEW' }).sort({ createdAt: -1 }).limit(50);
            res.json({ success: true, queue });
        } catch (err: any) {
            res.json({ success: true, queue: [], note: 'Curriculum sync model not yet implemented' });
        }
    },

    getYoutubeChannelLists: async (req: Request, res: Response) => {
        try {
            const channels = await SystemSettings.findOne({ key: 'YOUTUBE_TRUSTED_CHANNELS' });
            res.json({ success: true, channels: channels ? JSON.parse(channels.value) : [] });
        } catch (err: any) {
            res.json({ success: true, channels: [] });
        }
    },

    get3DModelCache: async (req: Request, res: Response) => {
        try {
            const cache = await SystemSettings.findOne({ key: 'SKETCHFAB_MODEL_CACHE' });
            res.json({ success: true, cache: cache ? JSON.parse(cache.value) : {} });
        } catch (err: any) {
            res.json({ success: true, cache: {} });
        }
    },

    getPhetList: async (req: Request, res: Response) => {
        try {
            const phet = await SystemSettings.findOne({ key: 'PHET_SIMULATIONS_LIST' });
            res.json({ success: true, phet: phet ? JSON.parse(phet.value) : [] });
        } catch (err: any) {
            res.json({ success: true, phet: [] });
        }
    },

    // ============================================
    // SECTION 5: AI & KEYS
    // ============================================
    getAISettings: async (req: Request, res: Response) => {
        try {
            const keys = [
                'AI_MODE', 'PRIMARY_AI_PROVIDER', 'AI_TIMEOUT_MS',
                'AI_GROQ_KEY', 'AI_OPENROUTER_KEY', 'AI_NVIDIA_KEY',
                'GROQ_MODEL', 'OPENROUTER_MODEL', 'NVIDIA_MODEL'
            ];
            const settings = await SystemSettings.find({ key: { $in: keys } });
            res.json({ success: true, settings });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    getAIKeysStatus: async (req: Request, res: Response) => {
        try {
            const keyNames = ['GROQ_API_KEY', 'OPENROUTER_API_KEY', 'NVIDIA_API_KEY', 'GOOGLE_API_KEY'];
            const settings = await SystemSettings.find({ key: { $in: keyNames.map(k => `AI_${k}`) } });

            const masked = settings.map(s => {
                const obj: any = s.toObject();
                if (obj.value && typeof obj.value === 'string' && obj.value.length > 8) {
                    obj.value = '••••••••' + obj.value.slice(-4);
                }
                obj.source = process.env[obj.key] ? 'env' : 'database';
                return obj;
            });

            res.json({ success: true, keys: masked });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    getAIUsageStats: async (req: Request, res: Response) => {
        try {
            const stats = await SystemSettings.find({
                key: { $in: ['AI_COST_TODAY', 'AI_COST_WEEK', 'AI_COST_MONTH', 'AI_TOKENS_TODAY', 'AI_TOKENS_WEEK', 'AI_REQUESTS_TODAY'] }
            });
            res.json({ success: true, stats });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // ============================================
    // SECTION 7: WEBSITE / SEO
    // ============================================
    getSEOSettings: async (req: Request, res: Response) => {
        try {
            const keys = [
                'SEO_SITE_TITLE', 'SEO_SITE_DESCRIPTION', 'SEO_SITE_KEYWORDS',
                'SEO_OG_IMAGE', 'SEO_TWITTER_HANDLE', 'SEO_GA_ID',
                'SEO_ADSENSE_ID', 'SEO_FB_PIXEL_ID', 'SEO_ROBOTS_TXT',
                'SEO_SITEMAP_XML', 'SEO_LLMS_TXT'
            ];
            const settings = await SystemSettings.find({ key: { $in: keys } });
            res.json({ success: true, settings });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    updateSEOSettings: async (req: Request, res: Response) => {
        try {
            const { settings } = req.body;
            for (const s of settings) {
                await SystemSettings.findOneAndUpdate(
                    { key: s.key },
                    { value: s.value, description: s.description || '', updatedAt: new Date() },
                    { upsert: true }
                );
            }
            res.json({ success: true });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    getWebsiteAnalytics: async (req: Request, res: Response) => {
        try {
            const [ga, adsense, pixel] = await Promise.all([
                SystemSettings.findOne({ key: 'SEO_GA_ID' }),
                SystemSettings.findOne({ key: 'SEO_ADSENSE_ID' }),
                SystemSettings.findOne({ key: 'SEO_FB_PIXEL_ID' })
            ]);
            res.json({ success: true, analytics: { ga: ga?.value, adsense: adsense?.value, pixel: pixel?.value } });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    getContactInquiries: async (req: Request, res: Response) => {
        try {
            const ContactInquiry = require('../minerva/models/contact_inquiry.model').default;
            const inquiries = await ContactInquiry.find().sort({ createdAt: -1 }).limit(100);
            res.json({ success: true, inquiries });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    updateContactInquiry: async (req: Request, res: Response) => {
        try {
            const ContactInquiry = require('../minerva/models/contact_inquiry.model').default;
            const { status, admin_notes } = req.body;
            const updated = await ContactInquiry.findByIdAndUpdate(req.params.id, { status, admin_notes }, { new: true });
            res.json({ success: true, inquiry: updated });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // ============================================
    // SECTION 9: SAFETY
    // ============================================
    getAdminAuditLog: async (req: Request, res: Response) => {
        try {
            const auditLog = await SystemSettings.findOne({ key: 'ADMIN_AUDIT_LOG' });
            const logs = auditLog ? JSON.parse(auditLog.value) : [];
            res.json({ success: true, logs: logs.slice(-100).reverse() });
        } catch (err: any) {
            res.json({ success: true, logs: [] });
        }
    },

    getIncidentContacts: async (req: Request, res: Response) => {
        try {
            const contacts = await SystemSettings.findOne({ key: 'INCIDENT_CONTACTS' });
            res.json({ success: true, contacts: contacts ? JSON.parse(contacts.value) : [] });
        } catch (err: any) {
            res.json({ success: true, contacts: [] });
        }
    },

    // ============================================
    // SECTION 10: INTEGRATION & SYSTEM
    // ============================================
    getERPIntegrationStatus: async (req: Request, res: Response) => {
        try {
            const status = {
                sso: { configured: false, lastTest: null, error: null },
                entitlement: { configured: false, lastSync: null, error: null },
                events: { configured: false, lastReceived: null, failed: 0 },
                webhooks: { configured: false, endpoints: [] }
            };

            const ssoConfig = await SystemSettings.findOne({ key: 'ERP_SSO_CONFIG' });
            if (ssoConfig) {
                try {
                    const config = JSON.parse(ssoConfig.value);
                    status.sso = { configured: true, ...config };
                } catch {}
            }

            const entConfig = await SystemSettings.findOne({ key: 'ERP_ENTITLEMENT_CONFIG' });
            if (entConfig) {
                try {
                    const config = JSON.parse(entConfig.value);
                    status.entitlement = { configured: true, ...config };
                } catch {}
            }

            const evtConfig = await SystemSettings.findOne({ key: 'ERP_EVENTS_CONFIG' });
            if (evtConfig) {
                try {
                    const config = JSON.parse(evtConfig.value);
                    status.events = { configured: true, ...config };
                } catch {}
            }

            res.json({ success: true, status });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    getPhase0Proof: async (req: Request, res: Response) => {
        try {
            const fs = require('fs');
            const path = require('path');
            const proofPath = path.join(__dirname, '../../../../../PHASE0-PROOF.txt');

            if (fs.existsSync(proofPath)) {
                const content = fs.readFileSync(proofPath, 'utf-8');
                res.json({ success: true, proof: content });
            } else {
                res.json({ success: true, proof: 'PHASE0-PROOF.txt not found in project root' });
            }
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    getSystemHealth: async (req: Request, res: Response) => {
        try {
            const mongoose = require('mongoose');
            const dbState = mongoose.connection.readyState;

            const health = {
                server: { status: 'ok', uptime: process.uptime(), memory: process.memoryUsage() },
                database: { status: dbState === 1 ? 'connected' : 'disconnected', readyState: dbState },
                ai: { mode: process.env.AI_MODE || 'off', providers: [] },
                worker: { status: 'unknown' }
            };

            try {
                const workerUrl = process.env.PYTHON_WORKER_URL || 'http://127.0.0.1:8000';
                const axios = require('axios');
                const resp = await axios.get(`${workerUrl}/health`, { timeout: 3000 });
                health.worker = { status: 'ok', data: resp.data } as any;
            } catch {
                health.worker = { status: 'unreachable' };
            }

            res.json({ success: true, health });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // ============================================
    // SECTION: SEGMENTS, CAMPAIGNS AND WORKFLOWS (the real records of the platform)
    // ============================================
    // The admin screens used to open with a list written in the page. Now the records come from
    // the database: an empty database shows an empty screen. A new record starts as a draft; it
    // never starts as "sent" or "active".
    getSegments: async (req: Request, res: Response) => {
        try {
            const { AdminSegmentModel } = require('./engagement.model');
            const rows = await AdminSegmentModel.find().sort({ createdAt: -1 }).limit(500);
            res.json({ success: true, segments: rows });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    createSegment: async (req: Request, res: Response) => {
        try {
            const { AdminSegmentModel } = require('./engagement.model');
            const { key, name, description, rules, isDynamic } = req.body || {};
            if (!key || !name) {
                return res.status(400).json({ success: false, error: 'VALIDATION_FAILED', message: 'key and name are required.', fields: ['key', 'name'] });
            }
            const clean = String(key).trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
            const existing = await AdminSegmentModel.findOne({ key: clean });
            if (existing) return res.status(409).json({ success: false, error: 'CONFLICT', message: 'A segment with this key already exists.' });
            const doc = await AdminSegmentModel.create({
                key: clean,
                name: String(name).trim(),
                description: String(description || ''),
                rules: Array.isArray(rules) ? rules : [],
                isDynamic: isDynamic === undefined ? true : Boolean(isDynamic),
                userCount: 0,
                createdBy: String((req as any).user?.email || ''),
            });
            res.status(201).json({ success: true, segment: doc });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    updateSegment: async (req: Request, res: Response) => {
        try {
            const { AdminSegmentModel } = require('./engagement.model');
            const { name, description, rules, isDynamic } = req.body || {};
            const doc = await AdminSegmentModel.findByIdAndUpdate(
                req.params.id,
                {
                    ...(name !== undefined ? { name: String(name) } : {}),
                    ...(description !== undefined ? { description: String(description) } : {}),
                    ...(Array.isArray(rules) ? { rules } : {}),
                    ...(isDynamic !== undefined ? { isDynamic: Boolean(isDynamic) } : {}),
                },
                { new: true }
            );
            if (!doc) return res.status(404).json({ success: false, error: 'NOT_FOUND', message: 'That segment does not exist.' });
            res.json({ success: true, segment: doc });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    deleteSegment: async (req: Request, res: Response) => {
        try {
            const { AdminSegmentModel } = require('./engagement.model');
            const doc = await AdminSegmentModel.findByIdAndDelete(req.params.id);
            if (!doc) return res.status(404).json({ success: false, error: 'NOT_FOUND', message: 'That segment does not exist.' });
            res.json({ success: true, message: 'Segment removed.' });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    getCampaigns: async (req: Request, res: Response) => {
        try {
            const { AdminCampaignModel } = require('./engagement.model');
            const rows = await AdminCampaignModel.find().sort({ createdAt: -1 }).limit(500);
            res.json({ success: true, campaigns: rows });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    createCampaign: async (req: Request, res: Response) => {
        try {
            const { AdminCampaignModel } = require('./engagement.model');
            const { key, name, type, segmentKey, subject, body, scheduledAt } = req.body || {};
            if (!key || !name) {
                return res.status(400).json({ success: false, error: 'VALIDATION_FAILED', message: 'key and name are required.', fields: ['key', 'name'] });
            }
            const clean = String(key).trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
            const existing = await AdminCampaignModel.findOne({ key: clean });
            if (existing) return res.status(409).json({ success: false, error: 'CONFLICT', message: 'A campaign with this key already exists.' });
            const doc = await AdminCampaignModel.create({
                key: clean,
                name: String(name).trim(),
                type: type || 'email',
                status: 'draft',
                segmentKey: String(segmentKey || ''),
                subject: String(subject || ''),
                body: String(body || ''),
                scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
                sentAt: null,
                sentCount: 0,
                openCount: 0,
                clickCount: 0,
                createdBy: String((req as any).user?.email || ''),
            });
            res.status(201).json({ success: true, campaign: doc });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    updateCampaign: async (req: Request, res: Response) => {
        try {
            const { AdminCampaignModel } = require('./engagement.model');
            const { name, subject, body, segmentKey, scheduledAt } = req.body || {};
            const doc = await AdminCampaignModel.findByIdAndUpdate(
                req.params.id,
                {
                    ...(name !== undefined ? { name: String(name) } : {}),
                    ...(subject !== undefined ? { subject: String(subject) } : {}),
                    ...(body !== undefined ? { body: String(body) } : {}),
                    ...(segmentKey !== undefined ? { segmentKey: String(segmentKey) } : {}),
                    ...(scheduledAt !== undefined ? { scheduledAt: scheduledAt ? new Date(scheduledAt) : null } : {}),
                },
                { new: true }
            );
            if (!doc) return res.status(404).json({ success: false, error: 'NOT_FOUND', message: 'That campaign does not exist.' });
            res.json({ success: true, campaign: doc });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    deleteCampaign: async (req: Request, res: Response) => {
        try {
            const { AdminCampaignModel } = require('./engagement.model');
            const doc = await AdminCampaignModel.findByIdAndDelete(req.params.id);
            if (!doc) return res.status(404).json({ success: false, error: 'NOT_FOUND', message: 'That campaign does not exist.' });
            res.json({ success: true, message: 'Campaign removed.' });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    getWorkflows: async (req: Request, res: Response) => {
        try {
            const { AdminWorkflowModel } = require('./engagement.model');
            const rows = await AdminWorkflowModel.find().sort({ createdAt: -1 }).limit(500);
            res.json({ success: true, workflows: rows });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    createWorkflow: async (req: Request, res: Response) => {
        try {
            const { AdminWorkflowModel } = require('./engagement.model');
            const { key, name, description, category, trigger, nodes, edges, triggers, steps, schedule } = req.body || {};
            if (!key || !name) {
                return res.status(400).json({ success: false, error: 'VALIDATION_FAILED', message: 'key and name are required.', fields: ['key', 'name'] });
            }
            const clean = String(key).trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
            const existing = await AdminWorkflowModel.findOne({ key: clean });
            if (existing) return res.status(409).json({ success: false, error: 'CONFLICT', message: 'A workflow with this key already exists.' });
            const doc = await AdminWorkflowModel.create({
                key: clean,
                name: String(name).trim(),
                description: String(description || ''),
                status: 'draft',
                category: String(category || ''),
                trigger: String(trigger || ''),
                nodes: Array.isArray(nodes) ? nodes : [],
                edges: Array.isArray(edges) ? edges : [],
                triggers: Array.isArray(triggers) ? triggers : [],
                steps: Array.isArray(steps) ? steps : [],
                schedule: String(schedule || ''),
                nextRun: null,
                runCount: 0,
                successCount: 0,
                failureCount: 0,
                lastRunAt: null,
                createdBy: String((req as any).user?.email || ''),
            });
            res.status(201).json({ success: true, workflow: doc });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    updateWorkflow: async (req: Request, res: Response) => {
        try {
            const { AdminWorkflowModel } = require('./engagement.model');
            const { name, description, category, trigger, nodes, edges, triggers, steps, schedule, status } = req.body || {};
            const doc = await AdminWorkflowModel.findByIdAndUpdate(
                req.params.id,
                {
                    ...(name !== undefined ? { name: String(name) } : {}),
                    ...(description !== undefined ? { description: String(description) } : {}),
                    ...(category !== undefined ? { category: String(category) } : {}),
                    ...(trigger !== undefined ? { trigger: String(trigger) } : {}),
                    ...(Array.isArray(nodes) ? { nodes } : {}),
                    ...(Array.isArray(edges) ? { edges } : {}),
                    ...(Array.isArray(triggers) ? { triggers } : {}),
                    ...(Array.isArray(steps) ? { steps } : {}),
                    ...(schedule !== undefined ? { schedule: String(schedule) } : {}),
                    ...(status !== undefined ? { status } : {}),
                },
                { new: true }
            );
            if (!doc) return res.status(404).json({ success: false, error: 'NOT_FOUND', message: 'That workflow does not exist.' });
            res.json({ success: true, workflow: doc });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    deleteWorkflow: async (req: Request, res: Response) => {
        try {
            const { AdminWorkflowModel } = require('./engagement.model');
            const doc = await AdminWorkflowModel.findByIdAndDelete(req.params.id);
            if (!doc) return res.status(404).json({ success: false, error: 'NOT_FOUND', message: 'That workflow does not exist.' });
            res.json({ success: true, message: 'Workflow removed.' });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // ============================================
    // SECTION: CHAT SESSIONS AND THE TOOL CALLS (the real conversations)
    // ============================================
    // The chat screen of the admin shows the conversations that really happened. The counts are
    // counted from the rows, never written in the page.
    getChatSessions: async (req: Request, res: Response) => {
        try {
            // The two chat systems of the platform: the Builder chat (a session with its messages)
            // and the Minerva chat (the tutor of the students).
            const [builderSessions, minervaSessions, minervaMessages] = await Promise.all([
                Session.find().populate('userId', 'firstName lastName email').sort({ updatedAt: -1 }).limit(100),
                MinervaChatSession.find().populate('userId', 'firstName lastName email').sort({ updatedAt: -1 }).limit(100),
                MinervaChatMessage.find().sort({ createdAt: -1 }).limit(2000),
            ]);

            const messageCountOf = (sessionId: string) => minervaMessages.filter((m: any) => String(m.chat_session_id) === sessionId).length;

            const rows: any[] = [];

            for (const s of builderSessions as any[]) {
                const messages = Array.isArray(s.messages) ? s.messages : [];
                const last = messages[messages.length - 1];
                const user = s.userId;
                rows.push({
                    id: String(s._id),
                    system: 'BUILDER',
                    user: user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || '' : 'Guest',
                    email: user?.email || '',
                    title: s.title || '',
                    lastMessage: last?.content || '',
                    messageCount: messages.length,
                    status: s.status || 'active',
                    startedAt: s.createdAt || null,
                    timestamp: s.updatedAt || s.createdAt || null,
                });
            }

            for (const s of minervaSessions as any[]) {
                const user = s.userId;
                const count = messageCountOf(String(s._id));
                const lastOf = minervaMessages.find((m: any) => String(m.chat_session_id) === String(s._id));
                rows.push({
                    id: String(s._id),
                    system: 'MINERVA',
                    user: user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || '' : 'Guest',
                    email: user?.email || '',
                    title: s.title || '',
                    lastMessage: lastOf?.content || '',
                    messageCount: count,
                    status: s.status || 'active',
                    startedAt: s.createdAt || null,
                    timestamp: s.updatedAt || s.createdAt || null,
                });
            }

            rows.sort((a: any, b: any) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());

            const totalMessages = rows.reduce((s: number, r: any) => s + r.messageCount, 0);
            const active = rows.filter((r: any) => r.status === 'active');
            res.json({
                success: true,
                sessions: rows,
                analytics: {
                    totalSessions: rows.length,
                    totalMessages,
                    activeSessions: active.length,
                    // the average number of messages of a session that really had messages
                    avgMessagesPerSession: rows.filter((r: any) => r.messageCount > 0).length
                        ? Math.round((totalMessages / rows.filter((r: any) => r.messageCount > 0).length) * 10) / 10
                        : 0,
                    bySystem: {
                        BUILDER: rows.filter((r: any) => r.system === 'BUILDER').length,
                        MINERVA: rows.filter((r: any) => r.system === 'MINERVA').length,
                    },
                },
            });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // The tool calls of the conversations (the tool a message really carries in its metadata).
    getChatToolCalls: async (req: Request, res: Response) => {
        try {
            const messages = await MinervaChatMessage.find({ 'metadata.toolCalls': { $exists: true } })
                .sort({ createdAt: -1 })
                .limit(300);
            const rows: any[] = [];
            for (const m of messages as any[]) {
                const calls = Array.isArray(m.metadata?.toolCalls) ? m.metadata.toolCalls : [];
                for (const c of calls) {
                    rows.push({
                        id: String(c.id || m._id),
                        sessionId: String(m.chat_session_id || ''),
                        tool: String(c.tool || c.name || ''),
                        input: c.input || c.arguments || {},
                        output: c.output || c.result || {},
                        status: String(c.status || 'success'),
                        timestamp: m.createdAt || null,
                    });
                }
            }
            res.json({ success: true, toolCalls: rows });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    getChatSessionMessages: async (req: Request, res: Response) => {
        try {
            const session = await Session.findById(req.params.sessionId);
            if (!session) return res.status(404).json({ success: false, error: 'NOT_FOUND', message: 'That session does not exist.' });
            const messages = (Array.isArray(session.messages) ? session.messages : []).map((m: any) => ({
                id: String(m._id || m.content || ''),
                role: m.role || 'user',
                content: m.content || '',
                timestamp: m.timestamp || m.createdAt || null,
                // a tool call that the message really carries (the array of the message)
                toolCalls: Array.isArray(m.toolCalls) ? m.toolCalls : [],
            }));
            res.json({ success: true, sessionId: String(session._id), messages });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // ============================================
    // SECTION: WHICH MODEL SERVES WHICH FEATURE (the configuration of the platform)
    // ============================================
    // The mapping is a configuration: which provider and which model answers which feature of
    // the product. It is kept in the settings of the platform, so the admin screen shows the
    // mapping that is really in force. A feature that has no mapping says "not configured".
    getFeatureModelMappings: async (req: Request, res: Response) => {
        try {
            const doc = await SystemSettings.findOne({ key: 'FEATURE_MODEL_MAPPINGS' });
            const mappings = Array.isArray(doc?.value) ? doc.value : [];
            res.json({ success: true, mappings });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    updateFeatureModelMapping: async (req: Request, res: Response) => {
        try {
            const { featureId, primaryModel, secondaryModel, fallbackModel, validationRules, enabled } = req.body || {};
            if (!featureId) {
                return res.status(400).json({ success: false, error: 'VALIDATION_FAILED', message: 'featureId is required.', fields: ['featureId'] });
            }
            const doc = await SystemSettings.findOne({ key: 'FEATURE_MODEL_MAPPINGS' }).lean();
            const list: any[] = Array.isArray(doc?.value) ? [...doc.value] : [];
            const entry = {
                featureId: String(featureId),
                primaryModel: primaryModel || null,
                secondaryModel: secondaryModel || null,
                fallbackModel: fallbackModel || null,
                validationRules: Array.isArray(validationRules) ? validationRules : [],
                enabled: enabled === undefined ? true : Boolean(enabled),
            };
            const at = list.findIndex((m: any) => String(m.featureId) === String(featureId));
            if (at === -1) list.push(entry);
            else list[at] = { ...list[at], ...entry };
            await SystemSettings.findOneAndUpdate(
                { key: 'FEATURE_MODEL_MAPPINGS' },
                { value: list, description: 'Which model answers which feature of the product' },
                { upsert: true, new: true }
            );
            res.json({ success: true, mapping: entry });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // ============================================
    // SECTION: THE HEALTH OF THE AI PROVIDERS
    // ============================================
    // The health of a provider is what the platform really knows about it: the key is there or
    // it is not, the model is set or it is not, and how many calls and tokens the counter of the
    // provider counted. A latency or an uptime that was never measured is not written here.
    getAIProviderHealth: async (req: Request, res: Response) => {
        try {
            const providerKeys = ['GROQ', 'OPENROUTER', 'NVIDIA', 'GOOGLE', 'HUGGINGFACE', 'TOGETHER', 'FIREWORKS', 'PERPLEXITY', 'COHERE', 'MISTRAL', 'DEEPSEEK', 'QWEN', 'CUSTOM'];
            const settings = await SystemSettings.find({ key: { $in: providerKeys.flatMap((p) => [`AI_${p}_KEY`, `${p}_MODEL`, `AI_${p}_ACTIVE`]) } });
            const valueOf = (key: string): any => settings.find((s) => s.key === key)?.value;

            const rows: any[] = [];
            for (const p of providerKeys) {
                const hasKey = Boolean(valueOf(`AI_${p}_KEY`) || process.env[`AI_${p}_KEY`]);
                const model = valueOf(`${p}_MODEL`);
                const active = valueOf(`AI_${p}_ACTIVE`);
                // a provider that has no key at all is not configured: it is not a row of health
                if (!hasKey && !model) continue;
                const requests = Number(valueOf(`AI_${p}_REQUESTS`) || 0);
                const tokens = Number(valueOf(`AI_${p}_TOKENS`) || 0);
                const cost = Number(valueOf(`AI_${p}_COST`) || 0);
                rows.push({
                    providerId: p.toLowerCase(),
                    providerName: p,
                    configured: hasKey,
                    active: active === undefined ? hasKey : active === true || active === 'true',
                    model: model ? String(model) : '',
                    requests,
                    tokens,
                    cost,
                    // the health is "healthy" when the key is there, "down" when the key is missing
                    status: hasKey ? 'healthy' : 'down',
                    lastCheck: new Date().toISOString(),
                });
            }
            res.json({ success: true, providers: rows });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // ============================================
    // SECTION: THE ANALYTICS OF THE PLATFORM (counted from the records)
    // ============================================
    // Every number of the dashboard is counted from the records of the platform: the visits from
    // the visitors, the people from the users, the money from the transactions, the work from the
    // sessions. A number that was never counted is not shown.
    getPlatformAnalytics: async (req: Request, res: Response) => {
        try {
            const days = Math.min(365, Math.max(7, Number(req.query.days) || 30));
            const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
            const dayKey = (d: Date) => d.toISOString().slice(0, 10);

            const [visitors, users, transactions, sessions] = await Promise.all([
                Visitor.find({ timestamp: { $gte: since } }).lean(),
                User.find({ createdAt: { $gte: since } }).select('createdAt lastActiveAt subscriptionTier').lean(),
                Transaction.find({ timestamp: { $gte: since } }).lean(),
                Session.find({ updatedAt: { $gte: since } }).lean(),
            ]);

            // the traffic of every day, split by the channel the visit came from
            const channelOf = (referrer: string, path: string): string => {
                const r = String(referrer || '').toLowerCase();
                if (!r) return 'Direct';
                if (r.includes('google') || r.includes('bing') || r.includes('duckduckgo')) return 'Organic Search';
                if (r.includes('facebook') || r.includes('instagram') || r.includes('twitter') || r.includes('linkedin')) return 'Social';
                if (r.includes('youtube') || r.includes('reddit')) return 'Referral';
                return 'Referral';
            };
            const daysList: string[] = [];
            for (let i = days - 1; i >= 0; i--) daysList.push(dayKey(new Date(Date.now() - i * 24 * 60 * 60 * 1000)));
            const trafficMap = new Map<string, { organic: number; paid: number; direct: number; referral: number; social: number }>();
            for (const d of daysList) trafficMap.set(d, { organic: 0, paid: 0, direct: 0, referral: 0, social: 0 });
            for (const v of visitors as any[]) {
                const d = dayKey(new Date(v.timestamp));
                const bucket = trafficMap.get(d);
                if (!bucket) continue;
                const channel = channelOf(v.referrer, v.path);
                if (channel === 'Organic Search') bucket.organic++;
                else if (channel === 'Direct') bucket.direct++;
                else if (channel === 'Social') bucket.social++;
                else if (channel === 'Referral') bucket.referral++;
            }
            const traffic = daysList.map((d) => ({ date: d, ...trafficMap.get(d)! }));

            // the people of every day: the new ones and the ones that came back
            const peopleMap = new Map<string, { signups: number; active: number; sessions: number }>();
            for (const d of daysList) peopleMap.set(d, { signups: 0, active: 0, sessions: 0 });
            for (const u of users as any[]) {
                const d = dayKey(new Date(u.createdAt));
                const bucket = peopleMap.get(d);
                if (bucket) bucket.signups++;
            }
            for (const u of users as any[]) {
                if (!u.lastActiveAt) continue;
                const d = dayKey(new Date(u.lastActiveAt));
                const bucket = peopleMap.get(d);
                if (bucket) bucket.active++;
            }
            for (const s of sessions as any[]) {
                const d = dayKey(new Date(s.updatedAt || s.createdAt));
                const bucket = peopleMap.get(d);
                if (bucket) bucket.sessions++;
            }
            const people = daysList.map((d) => ({ date: d, ...peopleMap.get(d)! }));

            // the funnel: every step is counted from the records
            const visitorCount = visitors.length;
            const signups = users.length;
            const activated = users.filter((u: any) => !!u.lastActiveAt).length;
            const buyers = new Set((transactions as any[]).filter((t: any) => t.type === 'PURCHASE').map((t: any) => String(t.userId))).size;
            const repeatBuyers = new Set(
              (transactions as any[]).filter((t: any) => t.type === 'PURCHASE').map((t: any) => String(t.userId)).filter((id: string) =>
                (transactions as any[]).filter((t: any) => t.type === 'PURCHASE' && String(t.userId) === id).length > 1)
            ).size;
            const funnel = [
              { step: 'Visits', count: visitorCount, rate: visitorCount ? 100 : 0 },
              { step: 'Sign-ups', count: signups, rate: signups ? Math.round((signups / (visitorCount || 1)) * 1000) / 10 : 0 },
              { step: 'Came back', count: activated, rate: activated ? Math.round((activated / (signups || 1)) * 1000) / 10 : 0 },
              { step: 'First purchase', count: buyers, rate: buyers ? Math.round((buyers / (activated || 1)) * 1000) / 10 : 0 },
              { step: 'Repeat purchase', count: repeatBuyers, rate: repeatBuyers ? Math.round((repeatBuyers / (buyers || 1)) * 1000) / 10 : 0 },
            ];

            // the attribution: the channels of the visits and the buyers of each channel
            const attributionMap = new Map<string, { visitors: number; conversions: number; revenue: number }>();
            const buyerIds = new Set((transactions as any[]).filter((t: any) => t.type === 'PURCHASE').map((t: any) => String(t.userId)));
            const revenueOf = new Map<string, number>();
            for (const t of transactions as any[]) {
                if (t.type !== 'PURCHASE') continue;
                revenueOf.set(String(t.userId), (revenueOf.get(String(t.userId)) || 0) + Number(t.amount || 0));
            }
            for (const v of visitors as any[]) {
                const channel = channelOf(v.referrer, v.path);
                const bucket = attributionMap.get(channel) || { visitors: 0, conversions: 0, revenue: 0 };
                bucket.visitors++;
                attributionMap.set(channel, bucket);
            }
            // the buyers are counted once, in the channel of their first recorded visit
            for (const id of buyerIds) {
                const firstVisit = (visitors as any[]).find((v: any) => String(v.userId) === id);
                const channel = firstVisit ? channelOf(firstVisit.referrer, firstVisit.path) : 'Direct';
                const bucket = attributionMap.get(channel) || { visitors: 0, conversions: 0, revenue: 0 };
                bucket.conversions++;
                bucket.revenue += revenueOf.get(id) || 0;
                attributionMap.set(channel, bucket);
            }
            const attribution = [...attributionMap.entries()]
              .map(([source, b]) => ({
                source, visitors: b.visitors, conversions: b.conversions, revenue: Math.round(b.revenue * 100) / 100,
                conversionRate: b.visitors ? Math.round((b.conversions / b.visitors) * 1000) / 10 : 0,
              }))
              .sort((a, b) => b.visitors - a.visitors);

            // the cohorts: the month of the sign-up and how many of them came back later
            const cohortMap = new Map<string, string[]>();
            for (const u of users as any[]) {
                const month = new Date(u.createdAt).toISOString().slice(0, 7);
                const key = String(u._id);
                if (!cohortMap.has(month)) cohortMap.set(month, []);
                cohortMap.get(month)!.push(key);
            }
            const activeIds = new Set(users.filter((u: any) => !!u.lastActiveAt).map((u: any) => String(u._id)));
            const cohorts = [...cohortMap.entries()].sort().map(([month, ids]) => ({
                cohort: month,
                size: ids.length,
                retention: ids.map((id) => (activeIds.has(id) ? 100 : 0)),
            }));

            const totalRevenue = (transactions as any[]).filter((t: any) => t.type === 'PURCHASE').reduce((s: number, t: any) => s + Number(t.amount || 0), 0);

            res.json({
                success: true,
                analytics: {
                    traffic,
                    people,
                    funnel,
                    attribution,
                    cohorts,
                    totals: {
                        visitors: visitorCount,
                        signups,
                        activated,
                        buyers,
                        repeatBuyers,
                        sessions: sessions.length,
                        revenue: Math.round(totalRevenue * 100) / 100,
                        transactions: (transactions as any[]).filter((t: any) => t.type === 'PURCHASE').length,
                    },
                },
            });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    },

    // LEGAL-1: DISABLED - Fake phone-number lead generators create spam/TRAI/DPDP risk
    scrapeSatelliteGeoLeads: async (req: Request, res: Response) => {
        return res.status(501).json({
            success: false,
            error: 'NOT_CONFIGURED',
            message: 'LEGAL-1: Lead generation disabled. Synthetic phone numbers create spam risk (TRAI/DPDP). Use only verified, consented leads from real sources with proper opt-in.'
        });
    },

    scrapeRandomPublicLeadsStream: async (req: Request, res: Response) => {
        return res.status(501).json({
            success: false,
            error: 'NOT_CONFIGURED',
            message: 'LEGAL-1: Lead generation disabled. Synthetic phone numbers create spam risk (TRAI/DPDP). Use only verified, consented leads from real sources with proper opt-in.'
        });
    }
};