import type { Express, Response } from 'express';
import { AuthenticatedRequest, requireFirebaseAuth } from './authMiddleware.js';

export function registerApiRoutes(app: Express): void {
  app.get('/api/health', (_req, res: Response) => {
    res.json({
      ok: true,
      phase: 1,
      serverTimeMs: Date.now(),
    });
  });

  // Verifies caller strictly from Firebase ID token; never reads uid/role from req.body.
  app.get('/api/auth/session', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
    const identity = req.firebaseUser;
    if (!identity) {
      res.status(401).json({ error: 'Unauthenticated' });
      return;
    }

    const configuredAdminEmail = (process.env.PLATFORM_ADMIN_EMAIL || '').trim().toLowerCase();
    const matchesConfiguredAdminEmail =
      Boolean(configuredAdminEmail) &&
      identity.emailVerified &&
      identity.email.trim().toLowerCase() === configuredAdminEmail;

    res.json({
      uid: identity.uid,
      email: identity.email,
      emailVerified: identity.emailVerified,
      matchesConfiguredAdminEmail,
    });
  });
}
