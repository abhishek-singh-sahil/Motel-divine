import type { UserRole } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      auth?: {
        id: string;
        userId: string;
        fullName: string;
        role: UserRole;
      };
    }
  }
}
