class DLLNode<K, V> {
  prev: DLLNode<K, V> | null = null;
  next: DLLNode<K, V> | null = null;
  constructor(public key: K, public value: V) {}
}

/**
 * Doubly Linked List + Hash Map backed LRU Cache (O(1) get/put/evict).
 * Used in CEMS to cache recently viewed events, club feeds, and certificates.
 */
export class LRUCache<K, V> {
  private map = new Map<K, DLLNode<K, V>>();
  private head: DLLNode<K, V> | null = null;
  private tail: DLLNode<K, V> | null = null;

  constructor(public readonly capacity: number) {
    if (capacity < 1) throw new Error('LRUCache capacity must be >= 1.');
  }

  get(key: K): V | undefined {
    const node = this.map.get(key);
    if (!node) return undefined;
    this.moveToFront(node);
    return node.value;
  }

  put(key: K, value: V): { evictedKey?: K } {
    const existing = this.map.get(key);
    if (existing) {
      existing.value = value;
      this.moveToFront(existing);
      return {};
    }

    const node = new DLLNode(key, value);
    this.map.set(key, node);
    this.insertFront(node);

    if (this.map.size > this.capacity && this.tail) {
      const evictedKey = this.tail.key;
      this.removeNode(this.tail);
      this.map.delete(evictedKey);
      return { evictedKey };
    }
    return {};
  }

  entries(): { key: K; value: V }[] {
    const out: { key: K; value: V }[] = [];
    let curr = this.head;
    while (curr) {
      out.push({ key: curr.key, value: curr.value });
      curr = curr.next;
    }
    return out;
  }

  get size(): number {
    return this.map.size;
  }

  private insertFront(node: DLLNode<K, V>): void {
    node.prev = null;
    node.next = this.head;
    if (this.head) this.head.prev = node;
    this.head = node;
    if (!this.tail) this.tail = node;
  }

  private removeNode(node: DLLNode<K, V>): void {
    if (node.prev) node.prev.next = node.next;
    else this.head = node.next;

    if (node.next) node.next.prev = node.prev;
    else this.tail = node.prev;

    node.prev = null;
    node.next = null;
  }

  private moveToFront(node: DLLNode<K, V>): void {
    if (this.head === node) return;
    this.removeNode(node);
    this.insertFront(node);
  }
}
