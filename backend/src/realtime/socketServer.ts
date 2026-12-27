import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { env, getAllowedOrigins } from '../config/env.js';

let io: Server | null = null;

export function initSocketServer(httpServer: HttpServer): Server {
  if (io) return io;
  const allowed = getAllowedOrigins();
  io = new Server(httpServer, {
    maxHttpBufferSize: 1_000_000, // 1 MB cap (DoS prevention)
    cors: {
      origin: env.NODE_ENV === 'production' ? allowed : true,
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
