import assert from 'node:assert/strict';
import { EmailPriorityQueue } from './emailQueue.js';

async function runTests(): Promise<void> {
  const deliveredOrder: string[] = [];

  // Delay slightly so all 4 items accumulate in the Min-Heap before draining subsequent items
  const queue = new EmailPriorityQueue(async (req) => {
    await new Promise((r) => setTimeout(r, 15));
    deliveredOrder.push(req.subject);
    return { sent: true, status: 'sent', messageId: `msg_${deliveredOrder.length}` };
  });

  // First item starts drain immediately; enqueue 3 more while it is in flight
  const pFirst = queue.enqueue({
    to: 'a@example.com',
    subject: 'INFLIGHT_P3',
    text: 'Initial job',
    priority: 3,
  });
  const pLow = queue.enqueue({
    to: 'b@example.com',
    subject: 'LOW_P3',
    text: 'Club digest',
    priority: 3,
  });
  const pHigh1 = queue.enqueue({
    to: 'c@example.com',
    subject: 'URGENT_P1_FIRST',
    text: 'Waitlist promoted',
    priority: 1,
  });
  const pMed = queue.enqueue({
    to: 'd@example.com',
    subject: 'HIGH_P2',
    text: 'Certificate ready',
    priority: 2,
  });
  const pHigh2 = queue.enqueue({
    to: 'e@example.com',
    subject: 'URGENT_P1_SECOND',
    text: 'Event reminder',
    priority: 1,
  });

  await Promise.all([pFirst, pLow, pHigh1, pMed, pHigh2]);

  assert.deepEqual(deliveredOrder, [
    'INFLIGHT_P3',
    'URGENT_P1_FIRST',
    'URGENT_P1_SECOND',
    'HIGH_P2',
    'LOW_P3',
  ]);

  const stats = queue.getStats();
  assert.equal(stats.pending, 0);
  assert.equal(stats.processedCount, 5);
  assert.equal(stats.sentCount, 5);

  console.log('EmailPriorityQueue Min-Heap ordering tests passed.');
}

void runTests();
