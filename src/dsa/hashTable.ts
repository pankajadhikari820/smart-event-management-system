export interface HashBucketEntry<V> {
  key: string;
  value: V;
}

export interface HashTableStats {
  size: number;
  capacity: number;
  loadFactor: number;
  nonEmptyBuckets: number;
  maxChainLength: number;
}

/**
 * Separate-Chaining Hash Table (O(1) average lookup/insert/delete).
 * Used in CEMS for instant O(1) registration lookups, roster membership checks,
 * duplicate QR token checks, and certificate verification indexing.
 */
export class HashTable<V> {
  private buckets: HashBucketEntry<V>[][];
  private count = 0;

  constructor(initialCapacity = 32) {
    const cap = Math.max(8, initialCapacity);
    this.buckets = Array.from({ length: cap }, () => []);
  }

  private hash(key: string, capacity = this.buckets.length): number {
    let h = 2166136261;
    for (let i = 0; i < key.length; i += 1) {
      h ^= key.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) % capacity;
  }

  private resize(newCapacity: number): void {
    const oldBuckets = this.buckets;
    this.buckets = Array.from({ length: newCapacity }, () => []);
    this.count = 0;
    for (const bucket of oldBuckets) {
      for (const entry of bucket) {
        this.set(entry.key, entry.value);
      }
    }
  }

  set(key: string, value: V): void {
    if ((this.count + 1) / this.buckets.length > 0.75) {
      this.resize(this.buckets.length * 2);
    }
    const idx = this.hash(key);
    const bucket = this.buckets[idx];
    for (let i = 0; i < bucket.length; i += 1) {
      if (bucket[i].key === key) {
        bucket[i].value = value;
        return;
      }
    }
    bucket.push({ key, value });
    this.count += 1;
  }

  get(key: string): V | undefined {
    const idx = this.hash(key);
    const bucket = this.buckets[idx];
    for (let i = 0; i < bucket.length; i += 1) {
      if (bucket[i].key === key) {
        return bucket[i].value;
      }
    }
    return undefined;
  }

  has(key: string): boolean {
    return this.get(key) !== undefined;
  }

  delete(key: string): boolean {
    const idx = this.hash(key);
    const bucket = this.buckets[idx];
    for (let i = 0; i < bucket.length; i += 1) {
      if (bucket[i].key === key) {
        bucket.splice(i, 1);
        this.count -= 1;
        return true;
      }
    }
    return false;
  }

  entries(): HashBucketEntry<V>[] {
    const out: HashBucketEntry<V>[] = [];
    for (const bucket of this.buckets) {
      for (const item of bucket) {
        out.push(item);
      }
    }
    return out;
  }

  get size(): number {
    return this.count;
  }

  getBucketStats(): HashTableStats {
    let nonEmptyBuckets = 0;
    let maxChainLength = 0;
    for (const bucket of this.buckets) {
      if (bucket.length > 0) {
        nonEmptyBuckets += 1;
        if (bucket.length > maxChainLength) {
          maxChainLength = bucket.length;
        }
      }
    }
    return {
      size: this.count,
      capacity: this.buckets.length,
      loadFactor: Number((this.count / this.buckets.length).toFixed(3)),
      nonEmptyBuckets,
      maxChainLength,
    };
  }
}
