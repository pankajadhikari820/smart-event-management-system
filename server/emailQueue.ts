import { MinHeap } from '../src/dsa/minHeap.js';
import type { EmailSendRequest, EmailSendResult } from './emailService.js';

export type EmailPriority = 1 | 2 | 3;

export interface QueuedEmailInput extends EmailSendRequest {
  priority?: EmailPriority;
  type?: string;
}

interface InternalEmailJob {
  id: string;
  seq: number;
  priority: EmailPriority;
  type: string;
  payload: EmailSendRequest;
  enqueuedAtMs: number;
  resolve: (result: QueuedEmailResult) => void;
}

export interface QueuedEmailResult extends EmailSendResult {
  jobId: string;
  priority: EmailPriority;
  queueDepthAtEnqueue: number;
}

export interface EmailQueueJobSummary {
  jobId: string;
  priority: EmailPriority;
  type: string;
  subject: string;
  status: EmailSendResult['status'];
  enqueuedAtMs: number;
  completedAtMs: number;
}

export interface EmailQueueStats {
  pending: number;
  processing: boolean;
  processedCount: number;
  sentCount: number;
  failedCount: number;
  notConfiguredCount: number;
  recentJobs: EmailQueueJobSummary[];
}

export type EmailTransportFn = (req: EmailSendRequest) => Promise<EmailSendResult>;

/**
 * Priority-Queue Email Dispatcher backed by a Binary Min-Heap (O(log n) enqueue/dequeue).
 * Priority 1 = Urgent (Waitlist Promotion, Event Reminder)
 * Priority 2 = High (Registration Confirmation, Certificate Issued)
 * Priority 3 = Normal (Club Updates, Announcements, Digests)
 * Tie-breaker: FIFO sequence number.
 */
export class EmailPriorityQueue {
  private readonly heap = new MinHeap<InternalEmailJob>(
    (a, b) => a.priority - b.priority || a.seq - b.seq
  );
  private seqCounter = 0;
  private processing = false;
  private processedCount = 0;
  private sentCount = 0;
  private failedCount = 0;
  private notConfiguredCount = 0;
  private recentJobs: EmailQueueJobSummary[] = [];

  constructor(private readonly sender: EmailTransportFn) {}

  enqueue(input: QueuedEmailInput): Promise<QueuedEmailResult> {
    const priority: EmailPriority =
      input.priority === 1 || input.priority === 2 || input.priority === 3
        ? input.priority
        : 2;

    const seq = ++this.seqCounter;
    const jobId = `eq_${Date.now().toString(36)}_${seq}`;

    return new Promise<QueuedEmailResult>((resolve) => {
      this.heap.push({
        id: jobId,
        seq,
        priority,
        type: (input.type || 'notification').slice(0, 40),
        payload: {
          to: input.to,
          subject: input.subject,
          text: input.text,
        },
        enqueuedAtMs: Date.now(),
        resolve,
      });

      if (!this.processing) {
        void this.drain();
      }
    });
  }

  private async drain(): Promise<void> {
    if (this.processing) return;
    this.processing = true;
    try {
      while (this.heap.size > 0) {
        const job = this.heap.pop();
        if (!job) break;
        const queueDepth = this.heap.size;
        let result: EmailSendResult;
        try {
          result = await this.sender(job.payload);
        } catch (err) {
          result = {
            sent: false,
            status: 'failed',
            error: err instanceof Error ? err.message : 'Queue transport error',
          };
        }

        this.processedCount += 1;
        if (result.status === 'sent') this.sentCount += 1;
        else if (result.status === 'not_configured') this.notConfiguredCount += 1;
        else this.failedCount += 1;

        this.recentJobs.unshift({
          jobId: job.id,
          priority: job.priority,
          type: job.type,
          subject: job.payload.subject.slice(0, 80),
          status: result.status,
          enqueuedAtMs: job.enqueuedAtMs,
          completedAtMs: Date.now(),
        });
        if (this.recentJobs.length > 12) {
          this.recentJobs = this.recentJobs.slice(0, 12);
        }

        job.resolve({
          ...result,
          jobId: job.id,
          priority: job.priority,
          queueDepthAtEnqueue: queueDepth,
        });
      }
    } finally {
      this.processing = false;
    }
  }

  getStats(): EmailQueueStats {
    return {
      pending: this.heap.size,
      processing: this.processing,
      processedCount: this.processedCount,
      sentCount: this.sentCount,
      failedCount: this.failedCount,
      notConfiguredCount: this.notConfiguredCount,
      recentJobs: [...this.recentJobs],
    };
  }
}
