import nodemailer from 'nodemailer';
import { EmailPriorityQueue, EmailQueueStats } from './emailQueue.js';

export interface EmailSendRequest {
  to: string;
  subject: string;
  text: string;
}

export interface EmailSendResult {
  sent: boolean;
  status: 'sent' | 'failed' | 'not_configured';
  messageId?: string;
  error?: string;
}

export interface NotificationCapabilities {
  emailConfigured: boolean;
  emailProvider: 'gmail_smtp';
  smsFallback: {
    enabled: true;
    mode: 'whatsapp_intent';
    reason: string;
  };
  smsAdapter: {
    enabled: false;
    status: 'disabled';
    reason: string;
  };
  queueStats: EmailQueueStats;
}

export async function sendGmailNotification(req: EmailSendRequest): Promise<EmailSendResult> {
  const user = (process.env.GMAIL_USER || '').trim();
  const pass = (process.env.GMAIL_APP_PASSWORD || '').trim();

  if (!user || !pass) {
    return {
      sent: false,
      status: 'not_configured',
      error: 'GMAIL_USER and GMAIL_APP_PASSWORD are not configured in environment variables.',
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user, pass },
    });

    const info = await transporter.sendMail({
      from: `CEMS Campus <${user}>`,
      to: req.to,
      subject: req.subject,
      text: req.text,
    });

    return {
      sent: true,
      status: 'sent',
      messageId: info.messageId,
    };
  } catch (err) {
    return {
      sent: false,
      status: 'failed',
      error: err instanceof Error ? err.message : 'SMTP delivery failed.',
    };
  }
}

export const gmailEmailQueue = new EmailPriorityQueue(sendGmailNotification);

export function getNotificationCapabilities(): NotificationCapabilities {
  const user = (process.env.GMAIL_USER || '').trim();
  const pass = (process.env.GMAIL_APP_PASSWORD || '').trim();
  return {
    emailConfigured: Boolean(user && pass),
    emailProvider: 'gmail_smtp',
    smsFallback: {
      enabled: true,
      mode: 'whatsapp_intent',
      reason: 'Zero-cost WhatsApp share intent (wa.me) active as SMS fallback.',
    },
    smsAdapter: {
      enabled: false,
      status: 'disabled',
      reason: 'Zero-cost mode: paid SMS gateway disabled; WhatsApp share intent used instead.',
    },
    queueStats: gmailEmailQueue.getStats(),
  };
}
