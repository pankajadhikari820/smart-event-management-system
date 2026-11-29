import React, { useMemo, useState } from 'react';
import { Plus, Search, Users } from 'lucide-react';
import { BipartiteClubGraph, DisjointSet, HashTable, Trie } from '../../dsa';
import {
  Club,
  ClubCategory,
  ClubMember,
  UserProfile,
} from '../../lib/types';
import { useToast } from '../../components/ToastContext';
import {
  createClubApplication,
  requestJoinClub,
  updateClubStatus,
} from './clubService';
import { ClubMembersModal } from './ClubMembersModal';

interface ClubsPanelProps {
  profile: UserProfile;
  clubs: Club[];
  memberships: ClubMember[];
  onRefresh: () => Promise<void>;
  onClubCreatedOrApproved?: (clubName: string, type: 'created' | 'approved') => Promise<void>;
}

const CATEGORIES: ClubCategory[] = [
  'Technical',
  'Cultural',
  'Sports',
  'Literary',
  'Social',
  'Other',
];

export function ClubsPanel({
  profile,
  clubs,
  memberships,
  onRefresh,
  onClubCreatedOrApproved,
}: ClubsPanelProps) {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'pending' | 'mine'>('all');
  const [showForm, setShowForm] = useState(false);
  const [selectedClub, setSelectedClub] = useState<Club | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<ClubCategory>('Technical');
  const [description, setDescription] = useState('');

  const isFacultyOrAdmin =
    profile.role === 'college_admin' || profile.role === 'faculty_coordinator';

  const myMembershipMap = useMemo(() => {
    const table = new HashTable<ClubMember>(32);
    for (const m of memberships) {
      if (m.uid === profile.uid) {
        table.set(m.clubId, m);
      }
    }
    return table;
  }, [memberships, profile.uid]);

  const { recommendations, communityCount } = useMemo(() => {
    const graph = new BipartiteClubGraph();
    const dsu = new DisjointSet();
    for (const m of memberships) {
      if (m.status === 'active') {
        graph.addMembership(m.uid, m.clubId);
        dsu.union(`u:${m.uid}`, `c:${m.clubId}`);
      }
    }
    const recs = graph
      .recommendClubsForStudent(profile.uid, 3)
      .map((r) => ({
        club: clubs.find((c) => c.clubId === r.clubId && c.status === 'active'),
        sharedPeers: r.sharedPeers,
      }))
      .filter((x): x is { club: Club; sharedPeers: number } => Boolean(x.club));

    return {
      recommendations: recs,
      communityCount: dsu.getCommunities().size,
    };
  }, [clubs, memberships, profile.uid]);

  const filteredClubs = useMemo(() => {
    let base = clubs;
    if (search.trim()) {
      const trie = new Trie<Club>();
      for (const c of clubs) {
        trie.insert(c.name, c);
        trie.insert(c.category, c);
      }
      const seen = new Set<string>();
      base = trie.searchPrefix(search, 50).filter((c) => {
        if (seen.has(c.clubId)) return false;
        seen.add(c.clubId);
        return true;
      });
    }

    return base.filter((c) => {
      if (filter === 'active') return c.status === 'active';
      if (filter === 'pending') return c.status === 'pending';
      if (filter === 'mine') {
        const mem = myMembershipMap.get(c.clubId);
        return c.leadUid === profile.uid || mem?.status === 'active';
      }
      return true;
    });
  }, [clubs, filter, myMembershipMap, profile.uid, search]);

  const handleCreateClub = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('create');
    try {
      await createClubApplication({
        profile,
        name,
        category,
        description,
        approveImmediately: isFacultyOrAdmin,
      });
      showToast(
        isFacultyOrAdmin
          ? `Club "${name.trim()}" created and activated.`
          : `Club application "${name.trim()}" submitted for approval.`,
        'success'
      );
      if (onClubCreatedOrApproved) {
        await onClubCreatedOrApproved(name.trim(), isFacultyOrAdmin ? 'approved' : 'created');
      }
      setName('');
      setDescription('');
      setShowForm(false);
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create club.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusChange = async (club: Club, status: 'active' | 'suspended') => {
    setBusyId(club.id);
    try {
      await updateClubStatus(club, status, isFacultyOrAdmin ? profile.uid : club.facultyAdvisorUid);
      showToast(`Club "${club.name}" marked ${status}.`, 'success');
      if (status === 'active' && onClubCreatedOrApproved) {
        await onClubCreatedOrApproved(club.name, 'approved');
      }
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleJoin = async (club: Club) => {
    setBusyId(club.id);
    try {
      await requestJoinClub(club, profile);
      showToast(`Join request sent to ${club.name}.`, 'success');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Join request failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Campus Clubs &amp; Societies</h2>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
            {clubs.length} college clubs · {communityCount} connected student-club clusters (Union-Find)
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium min-h-[40px] w-fit whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{isFacultyOrAdmin ? 'Create Club' : 'Apply for New Club'}</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={(e) => void handleCreateClub(e)} className="cems-card p-5 space-y-4">
          <h3 className="text-sm font-semibold">
            {isFacultyOrAdmin ? 'Register Official Campus Club' : 'Submit Club Application'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Club Name</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. ACM Student Chapter"
                className="cems-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ClubCategory)}
                className="cems-input"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Mission &amp; Activities</label>
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={800}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe club goals, weekly activities, and student eligibility..."
                className="cems-input"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={busyId === 'create'}
              className="px-4 py-2 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium min-h-[40px]"
            >
              {busyId === 'create'
                ? 'Submitting...'
                : isFacultyOrAdmin
                ? 'Create Active Club'
                : 'Submit Application'}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs font-medium min-h-[40px]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {recommendations.length > 0 && (
        <div className="cems-card p-4 space-y-2">
          <p className="text-xs font-semibold text-[#1F4A38] dark:text-[#3E8B6B]">
            Recommended via Peer Club Graph (Bipartite BFS)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {recommendations.map(({ club, sharedPeers }) => (
              <div
                key={club.clubId}
                className="p-3 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] bg-[#FAF8F5] dark:bg-[#111311] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{club.name}</p>
                  <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] tabular-nums">
                    {sharedPeers} peer overlap{sharedPeers > 1 ? 's' : ''}
                  </p>
                </div>
                {!myMembershipMap.has(club.clubId) && (
                  <button
                    type="button"
                    disabled={busyId === club.id}
                    onClick={() => void handleJoin(club)}
                    className="px-2.5 py-1.5 rounded border border-[#1F4A38] dark:border-[#3E8B6B] text-xs font-medium shrink-0"
                  >
                    Join
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#F3EFE9] dark:bg-[#202420] w-fit">
          {(['all', 'active', 'pending', 'mine'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                filter === tab
                  ? 'bg-white dark:bg-[#181B18] text-[#1C1E1C] dark:text-[#F2EFE9] shadow-sm'
                  : 'text-[#5C615C] dark:text-[#A1A69F]'
              }`}
            >
              {tab === 'mine' ? 'My Clubs' : tab}
            </button>
          ))}
        </div>

        <div className="relative sm:w-72">
          <Search className="w-4 h-4 text-[#5C615C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Trie prefix search clubs..."
            className="cems-input pl-9 text-xs"
          />
        </div>
      </div>

      {filteredClubs.length === 0 ? (
        <div className="cems-card p-8 text-center space-y-2">
          <p className="text-sm font-medium">No clubs match this filter.</p>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
            Apply for a new student club or switch the status filter above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredClubs.map((club) => {
            const mem = myMembershipMap.get(club.clubId);
            const isLead = club.leadUid === profile.uid;
            const canManage = isLead || isFacultyOrAdmin;

            return (
              <div key={club.id} className="cems-card p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold">{club.name}</h3>
                    <span
                      className={`text-xs font-medium shrink-0 ${
                        club.status === 'active'
                          ? 'text-[#16A34A]'
                          : club.status === 'suspended'
                          ? 'text-[#DC2626]'
                          : 'text-[#D97706]'
                      }`}
                    >
                      {club.status === 'active'
                        ? 'Active'
                        : club.status === 'suspended'
                        ? 'Suspended'
                        : 'Pending'}
                    </span>
                  </div>

                  <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] tabular-nums">
                    {club.category} · Lead: {club.leadName} · {club.memberCount} member
                    {club.memberCount === 1 ? '' : 's'}
                  </p>
                  <p className="text-sm text-[#5C615C] dark:text-[#A1A69F] leading-relaxed">
                    {club.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E5E0D8] dark:border-[#2A2F2A]">
                  {club.status === 'active' && !mem && !isLead && (
                    <button
                      type="button"
                      disabled={busyId === club.id}
                      onClick={() => void handleJoin(club)}
                      className="px-3 py-1.5 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium min-h-[36px]"
                    >
                      Request to Join
                    </button>
                  )}

                  {mem && (
                    <span className="text-xs font-medium text-[#1F4A38] dark:text-[#3E8B6B]">
                      {mem.status === 'active'
                        ? `${mem.position} (Active)`
                        : mem.status === 'pending'
                        ? 'Join Request Pending'
                        : 'Request Declined'}
                    </span>
                  )}

                  {canManage && (
                    <button
                      type="button"
                      onClick={() => setSelectedClub(club)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs font-medium hover:bg-[#F3EFE9] dark:hover:bg-[#202420] min-h-[36px]"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Members &amp; Roles</span>
                    </button>
                  )}

                  {isFacultyOrAdmin && club.status !== 'active' && (
                    <button
                      type="button"
                      disabled={busyId === club.id}
                      onClick={() => void handleStatusChange(club, 'active')}
                      className="px-3 py-1.5 rounded-lg bg-[#1F4A38] text-white text-xs font-medium min-h-[36px]"
                    >
                      Approve Club
                    </button>
                  )}

                  {isFacultyOrAdmin && club.status === 'active' && (
                    <button
                      type="button"
                      disabled={busyId === club.id}
                      onClick={() => void handleStatusChange(club, 'suspended')}
                      className="px-3 py-1.5 rounded-lg border border-[#DC2626] text-[#DC2626] text-xs font-medium min-h-[36px]"
                    >
                      Suspend
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selectedClub && (
        <ClubMembersModal
          club={selectedClub}
          members={memberships.filter((m) => m.clubId === selectedClub.clubId)}
          onClose={() => setSelectedClub(null)}
          onUpdated={onRefresh}
        />
      )}
    </div>
  );
}
