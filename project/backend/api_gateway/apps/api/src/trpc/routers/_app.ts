import { router } from '../context';
import { authRouter } from './auth';
import { chatRouter } from './chat';
import { workspaceRouter } from './workspace';
import { educationRouter } from './education';
import { builderRouter } from './builder';
import { marketingRouter } from './marketing';
import { erpRouter } from './erp';
import { analyticsRouter } from './analytics';
import { economyRouter } from './economy';
import { adminRouter } from './admin';
import { aiRouterRouter } from './ai-router';
import { settingsRouter } from './settings';

export const appRouter = router({
  auth: authRouter,
  chat: chatRouter,
  workspace: workspaceRouter,
  education: educationRouter,
  builder: builderRouter,
  marketing: marketingRouter,
  erp: erpRouter,
  analytics: analyticsRouter,
  economy: economyRouter,
  admin: adminRouter,
  aiRouter: aiRouterRouter,
  settings: settingsRouter,
});

export type AppRouter = typeof appRouter;