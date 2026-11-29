import type { Express, Response } from 'express';
import { AuthenticatedRequest, requireFirebaseAuth } from './authMiddleware.js';
import { EmailPriority } from './emailQueue.js';
import {
  getNotificationCapabilities,
  gmailEmailQueue,
} from './emailService.js';

const EMAIL_RATE_WINDOW_MS = 60_000;
const MAX_EMAILS_PER_WINDOW = 20;
const emailRateBuckets = new Map<string, number[]>();

function checkEmailRateLimit(uid: string): boolean {
  const now = Date.now();
  const recent = (emailRateBuckets.get(uid) || []).filter(
    (ts) => now - ts < EMAIL_RATE_WINDOW_MS
  );
  if (recent.length >= MAX_EMAILS_PER_WINDOW) {
    emailRateBuckets.set(uid, recent);
    return false;
  }
  recent.push(now);
  emailRateBuckets.set(uid, recent);
  return true;
}

export function registerApiRoutes(app: Express): void {
  app.get('/api/health', (_req, res: Response) => {
    res.json({
      ok: true,
      phase: 7,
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

  app.get(
    '/api/notifications/capabilities',
    requireFirebaseAuth,
    (_req: AuthenticatedRequest, res: Response) => {
      res.json(getNotificationCapabilities());
    }
  );

  app.get(
    '/api/notifications/queue',
    requireFirebaseAuth,
    (_req: AuthenticatedRequest, res: Response) => {
      res.json(gmailEmailQueue.getStats());
    }
  );

  app.post(
    '/api/notifications/send-email',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const identity = req.firebaseUser;
      if (!identity || !identity.emailVerified) {
        res.status(403).json({ error: 'Verified email required to trigger notifications.' });
        return;
      }

      if (!checkEmailRateLimit(identity.uid)) {
        res.status(429).json({
          sent: false,
          status: 'failed',
          error: 'Rate limit reached (max 20 queued emails per minute).',
        });
        return;
      }

      const body = (req.body || {}) as {
        to?: unknown;
        subject?: unknown;
        text?: unknown;
        priority?: unknown;
        type?: unknown;
      };

      const targetEmail =
        typeof body.to === 'string' && body.to.trim()
          ? body.to.trim().toLowerCase()
          : identity.email.trim().toLowerCase();

      if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail) ||
        targetEmail.length > 160
      ) {
        res.status(400).json({ error: 'Invalid recipient email address.' });
        return;
      }

      const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
      const text = typeof body.text === 'string' ? body.text.trim() : '';

      if (subject.length < 2 || subject.length > 160) {
        res.status(400).json({ error: 'Subject must be between 2 and 160 characters.' });
        return;
      }
      if (text.length < 2 || text.length > 4000) {
        res.status(400).json({ error: 'Email text must be between 2 and 4000 characters.' });
        return;
      }

      const rawPriority = Number(body.priority);
      const priority: EmailPriority =
        rawPriority === 1 || rawPriority === 2 || rawPriority === 3 ? rawPriority : 2;
      const notifType = typeof body.type === 'string' ? body.type.trim().slice(0, 40) : 'notification';

      const result = await gmailEmailQueue.enqueue({
        to: targetEmail,
        subject: subject.replace(/[\r\n]+/g, ' '),
        text,
        priority,
        type: notifType,
      });

      res.json({
        ...result,
        queueStats: gmailEmailQueue.getStats(),
      });
    }
  );
}
