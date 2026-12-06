import { Server as SocketIOServer } from 'socket.io';
import { verifyToken } from '@future-os/auth/jwt';
import { logger } from '@future-os/shared/logger';

export function setupSocketIO(io: any) {
  // Authentication middleware for socket connections
  io.use(async (socket: any, next: any) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.query.token;
      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = await verifyToken(token);
      if (!decoded) {
        return next(new Error('Invalid token'));
      }

      socket.userId = decoded.id;
      socket.userRole = decoded.role;
      next();
    } catch (error) {
      logger.error({ err: error }, 'Socket authentication failed');
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket: any) => {
    logger.info({ userId: socket.userId, socketId: socket.id }, 'Client connected');

    // Join user-specific room
    socket.join(`user:${socket.userId}`);

    // Handle disconnection
    socket.on('disconnect', () => {
      logger.info({ userId: socket.userId, socketId: socket.id }, 'Client disconnected');
    });

    // Handle joining rooms (e.g., for real-time collaboration)
    socket.on('join-room', (roomId: string) => {
      socket.join(roomId);
      logger.debug({ userId: socket.userId, roomId }, 'User joined room');
    });

    socket.on('leave-room', (roomId: string) => {
      socket.leave(roomId);
      logger.debug({ userId: socket.userId, roomId }, 'User left room');
    });
  });

  logger.info('Socket.IO server initialized');
}

export function broadcastToUser(io: any, userId: string, event: string, data: any) {
  io.to(`user:${userId}`).emit(event, data);
}

export function broadcastToRoom(io: any, roomId: string, event: string, data: any) {
  io.to(roomId).emit(event, data);
}