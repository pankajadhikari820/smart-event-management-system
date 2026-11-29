# Data Structures Module (`src/dsa`)

Every data structure in this directory powers a live CEMS feature and is inspectable in the interactive **DSA Lab**:

| Data Structure | File | Complexity | Real CEMS Feature |
|---|---|---|---|
| Separate-Chaining Hash Table | `hashTable.ts` | O(1) avg lookup | Registration & roster indexing, duplicate scan & verification lookup |
| Prefix Tree (Trie) | `trie.ts` | O(L + k) prefix | Autocomplete search across clubs, events, and members |
| Binary Min-Heap | `minHeap.ts` | O(log n) push/pop | Automatic FIFO/priority waitlist promotion on cancellation |
| Augmented Interval Tree | `intervalSchedule.ts` | O(log n + k) query | Venue clash warnings & student timetable clash warnings |
| Merge Sort & Top-K Min-Heap | `mergeSort.ts`, `leaderboardHeap.ts` | O(n log n), O(n log k) | Campus leaderboard rankings & deterministic report sorting |
| Circular Ring Buffer | `ringBuffer.ts` | O(1) push/contains | Rotating QR 2-token sliding window (`previous`, `current`) |
| Doubly Linked List LRU Cache | `lruCache.ts` | O(1) get/put | Recently viewed events/certificates cache |
| Disjoint Set & Bipartite Graph | `graphAnalytics.ts` | O(alpha(n)) / BFS | Club community clusters & peer-based club recommendations |

Run the unit tests with: `npx tsx src/dsa/dsa.test.ts`
