import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { prisma } from './config/prisma.js';
import { closeSocketServer, initSocketServer } from './realtime/socketServer.js';
import { startBookingEmailPollingScheduler } from './services/bookingEmailService.js';
import { startIstMidnightClosingScheduler } from './services/dailyFlowService.js';

const app = createApp();
const server = http.createServer(app);
initSocketServer(server);
const midnightTimer = startIstMidnightClosingScheduler();
const emailPollTimer = startBookingEmailPollingScheduler();

server.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'Hospitality HMS Backend listening');
});

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down gracefully...');
  clearInterval(midnightTimer);
  clearInterval(emailPollTimer);
  await closeSocketServer();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
