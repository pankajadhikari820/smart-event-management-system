import assert from 'node:assert/strict';
import {
  BipartiteClubGraph,
  DisjointSet,
  extractTopK,
  HashTable,
  IntervalTree,
  LRUCache,
  mergeSort,
  MinHeap,
  RingBuffer,
  Trie,
} from './index';

// 1. HashTable tests (including resizing and delete)
{
  const ht = new HashTable<number>(8);
  for (let i = 0; i < 40; i += 1) {
    ht.set(`key_${i}`, i * 10);
  }
  assert.equal(ht.size, 40);
  assert.equal(ht.get('key_17'), 170);
  assert.equal(ht.has('key_39'), true);
  assert.equal(ht.delete('key_17'), true);
  assert.equal(ht.has('key_17'), false);
  assert.equal(ht.size, 39);
  assert.ok(ht.getBucketStats().capacity >= 64);
}

// 2. Trie autocomplete tests
{
  const trie = new Trie<string>();
  trie.insert('Robotics Club', 'club_1');
  trie.insert('Robotics Workshop', 'evt_1');
  trie.insert('Radio Society', 'club_2');
  assert.equal(trie.size, 3);
  assert.equal(trie.hasExact('robotics club'), true);
  assert.equal(trie.hasExact('robo'), false);
  const matches = trie.searchPrefix('robo');
  assert.deepEqual(matches.sort(), ['club_1', 'evt_1']);
}

// 3. MinHeap waitlist priority tests
{
  const heap = new MinHeap<{ uid: string; joinedAt: number }>(
    (a, b) => a.joinedAt - b.joinedAt
  );
  heap.push({ uid: 'u3', joinedAt: 300 });
  heap.push({ uid: 'u1', joinedAt: 100 });
  heap.push({ uid: 'u2', joinedAt: 200 });
  assert.equal(heap.peek()?.uid, 'u1');
  assert.equal(heap.pop()?.uid, 'u1');
  assert.equal(heap.pop()?.uid, 'u2');
  assert.equal(heap.pop()?.uid, 'u3');
  assert.equal(heap.pop(), undefined);
}

// 4. IntervalTree venue & student timetable clash tests
{
  const tree = new IntervalTree<string>();
  tree.insert({ id: 'e1', startMs: 1000, endMs: 2000, meta: 'Auditorium' });
  tree.insert({ id: 'e2', startMs: 2000, endMs: 3000, meta: 'Auditorium' });
  tree.insert({ id: 'e3', startMs: 2500, endMs: 4000, meta: 'Lab 2' });

  // Boundary touch (2000 == 2000) does NOT clash
  const noClash = tree.findOverlaps({ startMs: 2000, endMs: 2500, ignoreId: 'e2' });
  assert.equal(noClash.length, 0);

  // Overlapping window clashes with e2 and e3
  const clashes = tree.findOverlaps({ startMs: 2100, endMs: 2600 });
  assert.deepEqual(
    clashes.map((c) => c.id).sort(),
    ['e2', 'e3']
  );
}

// 5. MergeSort & Top-K Leaderboard Heap tests
{
  const unsorted = [
    { id: 's3', score: 45, tieBreaker: 'Charu' },
    { id: 's1', score: 90, tieBreaker: 'Aarav' },
    { id: 's4', score: 90, tieBreaker: 'Bhavya' },
    { id: 's2', score: 70, tieBreaker: 'Diya' },
  ];
  const sorted = mergeSort(unsorted, (a, b) => b.score - a.score);
  assert.deepEqual(
    sorted.map((x) => x.id),
    ['s1', 's4', 's2', 's3']
  );
  const top2 = extractTopK(unsorted, 2);
  assert.deepEqual(
    top2.map((x) => x.id),
    ['s1', 's4']
  );
}

// 6. RingBuffer 2-token QR sliding window tests
{
  const rb = new RingBuffer<string>(2);
  rb.push('tok_1');
  assert.equal(rb.latest(), 'tok_1');
  assert.equal(rb.previous(), undefined);
  rb.push('tok_2');
  assert.equal(rb.latest(), 'tok_2');
  assert.equal(rb.previous(), 'tok_1');
  rb.push('tok_3');
  assert.equal(rb.latest(), 'tok_3');
  assert.equal(rb.previous(), 'tok_2');
  assert.equal(rb.contains((t) => t === 'tok_1'), false);
  assert.equal(rb.contains((t) => t === 'tok_2'), true);
}

// 7. LRUCache eviction tests
{
  const cache = new LRUCache<string, string>(2);
  cache.put('e1', 'Event 1');
  cache.put('e2', 'Event 2');
  assert.equal(cache.get('e1'), 'Event 1'); // e1 becomes MRU, e2 is LRU
  const { evictedKey } = cache.put('e3', 'Event 3');
  assert.equal(evictedKey, 'e2');
  assert.equal(cache.get('e2'), undefined);
  assert.equal(cache.get('e1'), 'Event 1');
}

// 8. DisjointSet & BipartiteClubGraph tests
{
  const dsu = new DisjointSet();
  dsu.union('s1', 's2');
  dsu.union('s2', 's3');
  dsu.add('s4');
  assert.equal(dsu.find('s1'), dsu.find('s3'));
  assert.notEqual(dsu.find('s1'), dsu.find('s4'));
  assert.equal(dsu.getCommunities().size, 2);

  const graph = new BipartiteClubGraph();
  graph.addMembership('s1', 'robotics');
  graph.addMembership('s2', 'robotics');
  graph.addMembership('s2', 'ai_club');
  graph.addMembership('s3', 'robotics');
  graph.addMembership('s3', 'ai_club');
  graph.addMembership('s3', 'music');

  const recs = graph.recommendClubsForStudent('s1', 3);
  assert.equal(recs[0]?.clubId, 'ai_club');
  assert.equal(recs[0]?.sharedPeers, 2);
}

console.log('All CEMS DSA unit tests passed.');
