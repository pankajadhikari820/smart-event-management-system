/**
 * Disjoint Set Union (Union-Find with Path Compression & Union by Rank)
 * + Bipartite Club-Student Graph (BFS club recommendations).
 */
export class DisjointSet {
  private parent = new Map<string, string>();
  private rank = new Map<string, number>();

  add(id: string): void {
    if (!this.parent.has(id)) {
      this.parent.set(id, id);
      this.rank.set(id, 0);
    }
  }

  find(id: string): string {
    this.add(id);
    const p = this.parent.get(id)!;
    if (p !== id) {
      const root = this.find(p);
      this.parent.set(id, root);
      return root;
    }
    return id;
  }

  union(a: string, b: string): boolean {
    const rootA = this.find(a);
    const rootB = this.find(b);
    if (rootA === rootB) return false;

    const rankA = this.rank.get(rootA) || 0;
    const rankB = this.rank.get(rootB) || 0;
    if (rankA < rankB) {
      this.parent.set(rootA, rootB);
    } else if (rankA > rankB) {
      this.parent.set(rootB, rootA);
    } else {
      this.parent.set(rootB, rootA);
      this.rank.set(rootA, rankA + 1);
    }
    return true;
  }

  getCommunities(): Map<string, string[]> {
    const groups = new Map<string, string[]>();
    for (const id of this.parent.keys()) {
      const root = this.find(id);
      const list = groups.get(root) || [];
      list.push(id);
      groups.set(root, list);
    }
    return groups;
  }
}

export interface ClubRecommendation {
  clubId: string;
  sharedPeers: number;
}

export class BipartiteClubGraph {
  private studentToClubs = new Map<string, Set<string>>();
  private clubToStudents = new Map<string, Set<string>>();

  addMembership(studentUid: string, clubId: string): void {
    if (!this.studentToClubs.has(studentUid)) {
      this.studentToClubs.set(studentUid, new Set());
    }
    if (!this.clubToStudents.has(clubId)) {
      this.clubToStudents.set(clubId, new Set());
    }
    this.studentToClubs.get(studentUid)!.add(clubId);
    this.clubToStudents.get(clubId)!.add(studentUid);
  }

  /**
   * 2-hop Bipartite BFS: Student -> Joined Clubs -> Peers -> Unjoined Clubs.
   */
  recommendClubsForStudent(studentUid: string, maxResults = 5): ClubRecommendation[] {
    const joined = this.studentToClubs.get(studentUid) || new Set<string>();
    const counts = new Map<string, number>();

    for (const clubId of joined) {
      const peers = this.clubToStudents.get(clubId) || new Set<string>();
      for (const peerUid of peers) {
        if (peerUid === studentUid) continue;
        const peerClubs = this.studentToClubs.get(peerUid) || new Set<string>();
        for (const candidateClub of peerClubs) {
          if (joined.has(candidateClub)) continue;
          counts.set(candidateClub, (counts.get(candidateClub) || 0) + 1);
        }
      }
    }

    return Array.from(counts.entries())
      .map(([clubId, sharedPeers]) => ({ clubId, sharedPeers }))
      .sort((a, b) => b.sharedPeers - a.sharedPeers || a.clubId.localeCompare(b.clubId))
      .slice(0, maxResults);
  }
}
