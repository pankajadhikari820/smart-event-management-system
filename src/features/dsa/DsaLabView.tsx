import React, { useMemo, useState } from 'react';
import { Cpu } from 'lucide-react';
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
} from '../../dsa';
import { Club, ClubMember, EventRecord, UserProfile } from '../../lib/types';

interface DsaLabViewProps {
  profile: UserProfile;
  clubs: Club[];
  memberships: ClubMember[];
  events: EventRecord[];
  recentlyViewed: Array<{ id: string; label: string; kind: string }>;
}

export function DsaLabView({
  profile,
  clubs,
  memberships,
  events,
  recentlyViewed,
}: DsaLabViewProps) {
  const [prefixQuery, setPrefixQuery] = useState('');
  const [hashKeyQuery, setHashKeyQuery] = useState('');
  const [heapInputs, setHeapInputs] = useState<number[]>([14, 3, 9, 1, 7]);
  const [nextHeapVal, setNextHeapVal] = useState(2);
  const [ringTokens, setRingTokens] = useState<string[]>(['tok_alpha', 'tok_beta']);
  const [tokenCounter, setTokenCounter] = useState(3);
  const [slotStart, setSlotStart] = useState(() => {
    const d = new Date(Date.now() + 86400_000);
    return d.toISOString().slice(0, 16);
  });
  const [slotEnd, setSlotEnd] = useState(() => {
    const d = new Date(Date.now() + 90000_000);
    return d.toISOString().slice(0, 16);
  });
  const [lruCache] = useState(() => {
    const cache = new LRUCache<string, string>(4);
    cache.put('Clubs', 'Clubs');
    cache.put('Events', 'Events');
    cache.put('Attendance', 'Attendance');
    return cache;
  });
  const [lruDemoOrder, setLruDemoOrder] = useState<string[]>(() =>
    lruCache.entries().map((e) => e.value)
  );

  // 1. HashTable over live events
  const hashStats = useMemo(() => {
    const table = new HashTable<EventRecord>(16);
    for (const ev of events) table.set(ev.eventId, ev);
    const firstKey = events[0]?.eventId || '';
    const lookupKey = hashKeyQuery.trim() || firstKey;
    const hit = lookupKey ? table.get(lookupKey) : undefined;
    return { stats: table.getBucketStats(), hit };
  }, [events, hashKeyQuery]);

  // 2. Trie prefix autocomplete
  const trieMatches = useMemo(() => {
    const trie = new Trie<{ kind: string; title: string }>();
    for (const ev of events) trie.insert(ev.title, { kind: 'Event', title: ev.title });
    for (const cl of clubs) trie.insert(cl.name, { kind: 'Club', title: cl.name });
    if (!prefixQuery.trim()) return [];
    return trie.searchPrefix(prefixQuery.trim(), 8);
  }, [events, clubs, prefixQuery]);

  // 3. MinHeap simulation
  const heapSortedOrder = useMemo(() => {
    const heap = new MinHeap<number>((a, b) => a - b);
    for (const n of heapInputs) heap.push(n);
    const out: number[] = [];
    while (heap.size > 0) {
      const next = heap.pop();
      if (next !== undefined) out.push(next);
    }
    return out;
  }, [heapInputs]);

  // 4. IntervalTree clash probe
  const intervalOverlaps = useMemo(() => {
    const tree = new IntervalTree<EventRecord>();
    for (const ev of events) {
      if (ev.status !== 'cancelled') {
        tree.insert({
          id: ev.eventId,
          startMs: ev.startTimeMs,
          endMs: ev.endTimeMs,
          meta: ev,
        });
      }
    }
    const startMs = new Date(slotStart).getTime();
    const endMs = new Date(slotEnd).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return [];
    return tree.findOverlaps({ startMs, endMs });
  }, [events, slotStart, slotEnd]);

  // 5. MergeSort + Top-K timing benchmark
  const sortBench = useMemo(() => {
    const t0 = performance.now();
    const sorted = mergeSort(events, (a, b) => b.registeredCount - a.registeredCount);
    const topK = extractTopK(
      events.map((e) => ({
        id: e.eventId,
        label: e.title,
        score: e.registeredCount,
      })),
      5
    );
    const dt = (performance.now() - t0).toFixed(3);
    return { sortedCount: sorted.length, topK, dt };
  }, [events]);

  // 6. DisjointSet & BipartiteClubGraph
  const graphSummary = useMemo(() => {
    const dsu = new DisjointSet();
    const graph = new BipartiteClubGraph();
    for (const m of memberships) {
      if (m.status !== 'active') continue;
      graph.addMembership(m.uid, m.clubId);
      for (const other of memberships) {
        if (other.status === 'active' && other.clubId === m.clubId && other.uid !== m.uid) {
          dsu.union(m.uid, other.uid);
        }
      }
    }
    const recs = graph.recommendClubsForStudent(profile.uid, 3);
    const clubMap = new Map(clubs.map((c) => [c.clubId, c.name]));
    return {
      communities: dsu.getCommunities().size,
      recs: recs.map((r) => ({ name: clubMap.get(r.clubId) || r.clubId, score: r.sharedPeers })),
    };
  }, [memberships, clubs, profile.uid]);

  return (
    <div className="space-y-6">
      <div className="cems-card p-6 space-y-2">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-[#1F4A38] dark:text-[#3E8B6B]" />
          <h2 className="text-base font-semibold">CEMS Data Structures Lab (Interactive PBL)</h2>
        </div>
        <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
          Every custom data structure in <code className="font-mono">src/dsa/</code> powers a live
          CEMS feature. Inspect live complexity metrics and test each structure interactively below.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. HashTable */}
        <div className="cems-card p-5 space-y-3">
          <h3 className="text-sm font-semibold">1. HashTable (Separate Chaining · O(1) Avg)</h3>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] tabular-nums">
            Indexed {hashStats.stats.size} live events across {hashStats.stats.capacity} buckets ·
            Load factor: {hashStats.stats.loadFactor.toFixed(2)} · Max chain:{' '}
            {hashStats.stats.maxChainLength}
          </p>
          <input
            type="text"
            value={hashKeyQuery}
            onChange={(e) => setHashKeyQuery(e.target.value)}
            placeholder={events[0]?.eventId || 'Enter an Event ID...'}
            className="cems-input text-xs font-mono"
          />
          <p className="text-xs">
            Lookup result:{' '}
            <span className="font-medium">
              {hashStats.hit ? `${hashStats.hit.title} (${hashStats.hit.venue})` : 'No match'}
            </span>
          </p>
        </div>

        {/* 2. Trie */}
        <div className="cems-card p-5 space-y-3">
          <h3 className="text-sm font-semibold">2. Trie Prefix Search (O(L) Autocomplete)</h3>
          <input
            type="search"
            value={prefixQuery}
            onChange={(e) => setPrefixQuery(e.target.value)}
            placeholder="Type prefix of any club or event..."
            className="cems-input text-xs"
          />
          <div className="text-xs text-[#5C615C] dark:text-[#A1A69F] space-y-1">
            {prefixQuery.trim() === '' ? (
              <p>Type characters above to traverse Trie prefix nodes.</p>
            ) : trieMatches.length === 0 ? (
              <p>No clubs or events match &quot;{prefixQuery}&quot;.</p>
            ) : (
              trieMatches.map((m, i) => (
                <p key={`${m.title}-${i}`}>
                  {m.kind}:{' '}
                  <span className="font-medium text-[#1C1E1C] dark:text-[#F2EFE9]">{m.title}</span>
                </p>
              ))
            )}
          </div>
        </div>

        {/* 3. MinHeap */}
        <div className="cems-card p-5 space-y-3">
          <h3 className="text-sm font-semibold">3. Binary Min-Heap (Waitlist Promotion Queue)</h3>
          <div className="flex items-center gap-2">
            <input
              type="number"
              value={nextHeapVal}
              onChange={(e) => setNextHeapVal(Number(e.target.value))}
              className="cems-input text-xs w-24"
            />
            <button
              type="button"
              onClick={() => setHeapInputs((prev) => [...prev, nextHeapVal])}
              className="px-3 py-1.5 rounded-lg bg-[#1F4A38] text-white text-xs font-medium"
            >
              Push Position
            </button>
            <button
              type="button"
              onClick={() => setHeapInputs((prev) => prev.slice(1))}
              className="px-3 py-1.5 rounded-lg border border-[#D3CCC0] dark:border-[#394039] text-xs font-medium"
            >
              Pop Min
            </button>
          </div>
          <p className="text-xs font-mono">
            Min-Heap Extract Order: [{heapSortedOrder.join(', ')}]
          </p>
        </div>

        {/* 4. IntervalTree */}
        <div className="cems-card p-5 space-y-3">
          <h3 className="text-sm font-semibold">4. Augmented Interval Tree (Clash Check)</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="datetime-local"
              value={slotStart}
              onChange={(e) => setSlotStart(e.target.value)}
              className="cems-input text-xs"
            />
            <input
              type="datetime-local"
              value={slotEnd}
              onChange={(e) => setSlotEnd(e.target.value)}
              className="cems-input text-xs"
            />
          </div>
          <p className="text-xs">
            Overlapping live events:{' '}
            <span className="font-semibold tabular-nums">{intervalOverlaps.length}</span>
            {intervalOverlaps.length > 0 && intervalOverlaps[0].meta && ` (${intervalOverlaps[0].meta.title})`}
          </p>
        </div>

        {/* 5. MergeSort + TopK */}
        <div className="cems-card p-5 space-y-3">
          <h3 className="text-sm font-semibold">5. Merge Sort &amp; Top-K Heap (O(N log N))</h3>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] tabular-nums">
            Sorted {sortBench.sortedCount} live events and extracted Top-5 in {sortBench.dt} ms.
          </p>
          <div className="text-xs space-y-1">
            {sortBench.topK.length === 0 ? (
              <p className="text-[#5C615C] dark:text-[#A1A69F]">No events yet.</p>
            ) : (
              sortBench.topK.map((item, idx) => (
                <p key={item.id}>
                  {idx + 1}. {item.label} ({item.score} registered)
                </p>
              ))
            )}
          </div>
        </div>

        {/* 6. RingBuffer */}
        <div className="cems-card p-5 space-y-3">
          <h3 className="text-sm font-semibold">6. RingBuffer (Capacity 2 · QR Grace Window)</h3>
          <button
            type="button"
            onClick={() => {
              const ring = new RingBuffer<string>(2);
              for (const t of ringTokens) ring.push(t);
              ring.push(`tok_${tokenCounter}`);
              setTokenCounter((n) => n + 1);
              setRingTokens(ring.toArray());
            }}
            className="px-3 py-1.5 rounded-lg bg-[#1F4A38] text-white text-xs font-medium"
          >
            Rotate Token
          </button>
          <p className="text-xs font-mono">Active Window [prev, curr]: [{ringTokens.join(', ')}]</p>
        </div>

        {/* 7. LRUCache */}
        <div className="cems-card p-5 space-y-3">
          <h3 className="text-sm font-semibold">7. LRU Cache (Doubly Linked List + HashMap)</h3>
          <div className="flex flex-wrap gap-2">
            {['Clubs', 'Events', 'Attendance', 'Certificates', 'Gallery'].map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  lruCache.put(label, label);
                  setLruDemoOrder(lruCache.entries().map((e) => e.value));
                }}
                className="px-2.5 py-1 rounded border border-[#D3CCC0] dark:border-[#394039] text-xs"
              >
                Access {label}
              </button>
            ))}
          </div>
          <p className="text-xs font-mono">Cache (MRU → LRU, cap 4): {lruDemoOrder.join(' → ')}</p>
          {recentlyViewed.length > 0 && (
            <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
              Live workspace history: {recentlyViewed.map((r) => r.label).join(', ')}
            </p>
          )}
        </div>

        {/* 8. DisjointSet & BipartiteClubGraph */}
        <div className="cems-card p-5 space-y-3">
          <h3 className="text-sm font-semibold">8. Disjoint-Set &amp; Bipartite Club Graph (BFS)</h3>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] tabular-nums">
            Connected campus peer clusters:{' '}
            <span className="font-semibold">{graphSummary.communities}</span>
          </p>
          <p className="text-xs">
            2-hop BFS recommendations for you:{' '}
            {graphSummary.recs.length === 0
              ? 'Join a club to unlock peer-graph suggestions.'
              : graphSummary.recs.map((r) => `${r.name} (${r.score} shared peers)`).join(', ')}
          </p>
        </div>
      </div>
    </div>
  );
}
