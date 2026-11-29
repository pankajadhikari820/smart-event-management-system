class TrieNode<T> {
  children = new Map<string, TrieNode<T>>();
  items: T[] = [];
  isTerminal = false;
}

/**
 * Prefix Tree (Trie) for O(L + k) autocomplete search across
 * Events, Clubs, and Campus Directory members.
 */
export class Trie<T> {
  private root = new TrieNode<T>();
  private wordCount = 0;

  insert(text: string, item: T): void {
    const normalized = text.trim().toLowerCase();
    if (!normalized) return;

    let node = this.root;
    for (const ch of normalized) {
      let next = node.children.get(ch);
      if (!next) {
        next = new TrieNode<T>();
        node.children.set(ch, next);
      }
      node = next;
    }
    if (!node.isTerminal) {
      node.isTerminal = true;
      this.wordCount += 1;
    }
    node.items.push(item);
  }

  hasExact(text: string): boolean {
    const normalized = text.trim().toLowerCase();
    if (!normalized) return false;
    let node: TrieNode<T> | undefined = this.root;
    for (const ch of normalized) {
      node = node.children.get(ch);
      if (!node) return false;
    }
    return node.isTerminal;
  }

  searchPrefix(prefix: string, maxResults = 25): T[] {
    const normalized = prefix.trim().toLowerCase();
    let node: TrieNode<T> | undefined = this.root;
    for (const ch of normalized) {
      node = node.children.get(ch);
      if (!node) return [];
    }

    const results: T[] = [];
    const stack: TrieNode<T>[] = [node];

    while (stack.length > 0 && results.length < maxResults) {
      const curr = stack.pop()!;
      if (curr.isTerminal) {
        for (const item of curr.items) {
          results.push(item);
          if (results.length >= maxResults) break;
        }
      }
      const keys = Array.from(curr.children.keys()).sort().reverse();
      for (const k of keys) {
        stack.push(curr.children.get(k)!);
      }
    }

    return results;
  }

  get size(): number {
    return this.wordCount;
  }
}
