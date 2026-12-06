import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { Server as SocketIOServer } from 'socket.io';
import { createContext } from './trpc/context';
import { appRouter } from './trpc/routers/_app';
import * as trpcExpress from '@trpc/server/adapters/express';
import { setupSocketIO } from './realtime/socket';
import { startCronJobs } from './jobs/cron';
import { registerERPIntegrationRoutes } from './routes/erpIntegration';
import { connectMongo } from '@future-os/db/mongo';
import { connectRedis } from '@future-os/db/redis';
import { logger } from '@future-os/shared/logger';
import { errorHandler } from './middleware/errorHandler';
import { authMiddleware } from './middleware/auth';
import { erpEntitlementMiddleware } from './middleware/erpEntitlement';

const app = express();
const httpServer = createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

const PORT = process.env.PORT || 7001;

// Trust proxy for rate limiting behind reverse proxy
app.set('trust proxy', 1);

// Security middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'https:', 'blob:'],
      fontSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'", 'https:', 'wss:'],
      frameSrc: ["'self'"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));

app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
}));

app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Rate limiting
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000,
  message: { error: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(globalLimiter);

// Stricter rate limit for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many authentication attempts' },
});
app.use('/api/auth', authLimiter);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), uptime: process.uptime() });
});

// ERP Integration Routes (B-endpoints for ERP team)
registerERPIntegrationRoutes(app);

// tRPC middleware
app.use(
  '/trpc',
  trpcExpress.createExpressMiddleware({
    router: appRouter,
    createContext,
    onError: ({ error, type, path, input, ctx }) => {
      logger.error({ error, type, path, input }, 'tRPC Error');
    },
  })
);

// Socket.io setup
setupSocketIO(io);

// Error handler (must be last)
app.use(errorHandler);

// Start server
async function start() {
  try {
    // Connect databases
    await connectMongo();
    logger.info('MongoDB connected');

    try {
      await connectRedis();
      logger.info('Redis connected');
    } catch (error) {
      logger.warn('Redis connection failed, continuing without it', { error: error instanceof Error ? error.message : String(error) });
    }

    // Start cron jobs
    startCronJobs();

    httpServer.listen(PORT, () => {
      logger.info(`🚀 Future OS API running on port ${PORT}`);
      logger.info(`📡 tRPC endpoint: http://localhost:${PORT}/trpc`);
      logger.info(`🔌 Socket.io: ws://localhost:${PORT}`);
    });
  } catch (error) {
    logger.error({ error: error instanceof Error ? error.message : String(error), stack: error instanceof Error ? error.stack : undefined }, 'Failed to start server');
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down gracefully');
  httpServer.close(() => {
    process.exit(0);
  });
});

process.on('SIGINT', async () => {
  logger.info('SIGINT received, shutting down gracefully');
  httpServer.close(() => {
    process.exit(0);
  });
});

start();