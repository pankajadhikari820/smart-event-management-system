/**
 * Fixed-Capacity Circular Ring Buffer (O(1) push/contains).
 * Used in CEMS for the Rotating QR Attendance 2-token sliding window
 * ([previousToken, currentToken]) and bounded scan telemetry.
 */
export class RingBuffer<T> {
  private buffer: (T | undefined)[];
  private head = 0;
  private count = 0;

  constructor(public readonly capacity: number) {
    if (capacity < 1) {
      throw new Error('RingBuffer capacity must be at least 1.');
    }
    this.buffer = new Array<T | undefined>(capacity);
  }

  push(item: T): void {
    this.buffer[this.head] = item;
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) {
      this.count += 1;
    }
  }

  contains(predicate: (item: T) => boolean): boolean {
    for (const item of this.toArray()) {
      if (predicate(item)) return true;
    }
    return false;
  }

  latest(): T | undefined {
    if (this.count === 0) return undefined;
    const idx = (this.head - 1 + this.capacity) % this.capacity;
    return this.buffer[idx];
  }

  previous(): T | undefined {
    if (this.count < 2) return undefined;
    const idx = (this.head - 2 + this.capacity) % this.capacity;
    return this.buffer[idx];
  }

  toArray(): T[] {
    const out: T[] = [];
    const start = (this.head - this.count + this.capacity) % this.capacity;
    for (let i = 0; i < this.count; i += 1) {
      const val = this.buffer[(start + i) % this.capacity];
      if (val !== undefined) out.push(val);
    }
    return out;
  }

  get size(): number {
    return this.count;
  }
}
