import { MinHeap } from './minHeap';
import { mergeSort } from './mergeSort';

export interface RankedScoreItem {
  id: string;
  score: number;
  tieBreaker?: string;
}

/**
 * Top-K Min-Heap Extractor (O(n log k)).
 * Computes the top K students on the Campus Leaderboard efficiently
 * using a size-bounded Min-Heap, then orders descending via Merge Sort.
 */
export function extractTopK<T extends RankedScoreItem>(items: readonly T[], k: number): T[] {
  if (k <= 0 || items.length === 0) return [];

  const minHeap = new MinHeap<T>((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    return (b.tieBreaker || b.id).localeCompare(a.tieBreaker || a.id);
  });

  for (const item of items) {
    if (minHeap.size < k) {
      minHeap.push(item);
    } else {
      const smallestTop = minHeap.peek()!;
      if (
        item.score > smallestTop.score ||
        (item.score === smallestTop.score &&
          (item.tieBreaker || item.id).localeCompare(smallestTop.tieBreaker || smallestTop.id) < 0)
      ) {
        minHeap.pop();
        minHeap.push(item);
      }
    }
  }

  return mergeSort(minHeap.toSortedArray(), (a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (a.tieBreaker || a.id).localeCompare(b.tieBreaker || b.id);
  });
}
