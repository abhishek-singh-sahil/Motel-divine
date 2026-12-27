import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { env } from '../config/env.js';

let io: Server | null = null;

export function initSocketServer(httpServer: HttpServer): Server {
  if (io) return io;
  io = new Server(httpServer, {
    cors: {
      origin: env.NODE_ENV === 'production' ? env.FRONTEND_URL : true,
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    socket.join('hotel:main');
    socket.on('disconnect', () => {
      // Socket.io automatically cleans up room memberships on disconnect
    });
  });

  return io;
}

export function emitHotelEvent(event: string, payload: unknown): void {
  if (!io) return;
  io.to('hotel:main').emit(event, payload);
}

export async function closeSocketServer(): Promise<void> {
  if (!io) return;
  await new Promise<void>((resolve) => {
    io!.close(() => resolve());
  });
  io = null;
}
