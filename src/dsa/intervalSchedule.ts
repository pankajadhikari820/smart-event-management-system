export interface TimeInterval<T = string> {
  id: string;
  startMs: number;
  endMs: number;
  meta?: T;
}

class IntervalNode<T> {
  maxEnd: number;
  left: IntervalNode<T> | null = null;
  right: IntervalNode<T> | null = null;

  constructor(public readonly interval: TimeInterval<T>) {
    this.maxEnd = interval.endMs;
  }
}

/**
 * Augmented Interval Tree (O(log n + k) overlap queries).
 * Used in CEMS to detect:
 * 1. Venue clashes when organisers create or schedule campus events.
 * 2. Student timetable clashes when registering for overlapping events.
 */
export class IntervalTree<T = string> {
  private root: IntervalNode<T> | null = null;
  private count = 0;

  insert(interval: TimeInterval<T>): void {
    if (interval.endMs <= interval.startMs) return;
    this.root = this.insertNode(this.root, interval);
    this.count += 1;
  }

  private insertNode(
    node: IntervalNode<T> | null,
    interval: TimeInterval<T>
  ): IntervalNode<T> {
    if (!node) return new IntervalNode(interval);
    if (interval.startMs < node.interval.startMs) {
      node.left = this.insertNode(node.left, interval);
    } else {
      node.right = this.insertNode(node.right, interval);
    }
    if (interval.endMs > node.maxEnd) {
      node.maxEnd = interval.endMs;
    }
    return node;
  }

  findOverlaps(query: { startMs: number; endMs: number; ignoreId?: string }): TimeInterval<T>[] {
    const overlaps: TimeInterval<T>[] = [];
    if (query.endMs <= query.startMs) return overlaps;
    this.search(this.root, query.startMs, query.endMs, query.ignoreId, overlaps);
    return overlaps;
  }

  private search(
    node: IntervalNode<T> | null,
    startMs: number,
    endMs: number,
    ignoreId: string | undefined,
    out: TimeInterval<T>[]
  ): void {
    if (!node) return;

    if (
      node.interval.id !== ignoreId &&
      node.interval.startMs < endMs &&
      startMs < node.interval.endMs
    ) {
      out.push(node.interval);
    }

    if (node.left && node.left.maxEnd > startMs) {
      this.search(node.left, startMs, endMs, ignoreId, out);
    }
    if (node.right && node.interval.startMs < endMs) {
      this.search(node.right, startMs, endMs, ignoreId, out);
    }
  }

  get size(): number {
    return this.count;
  }
}
