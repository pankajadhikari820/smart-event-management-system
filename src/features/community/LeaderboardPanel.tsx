import React, { useMemo } from 'react';
import { Clock, Trophy } from 'lucide-react';
import {
  AttendanceRecord,
  CertificateRecord,
  Club,
  ClubMember,
  DirectoryProfile,
  EventRecord,
  VolunteerSignup,
} from '../../lib/types';
import { computeClubRankings, computeTopStudents } from './communityService';

interface LeaderboardPanelProps {
  profiles: DirectoryProfile[];
  clubs: Club[];
  memberships: ClubMember[];
  events: EventRecord[];
  attendanceRecords: AttendanceRecord[];
  certificates: CertificateRecord[];
  volunteerSignups: VolunteerSignup[];
  recentlyViewed: Array<{ id: string; label: string; kind: string }>;
}

export function LeaderboardPanel({
  profiles,
  clubs,
  memberships,
  events,
  attendanceRecords,
  certificates,
  volunteerSignups,
  recentlyViewed,
}: LeaderboardPanelProps) {
  const topStudents = useMemo(
    () =>
      computeTopStudents(
        profiles,
        attendanceRecords,
        certificates,
        memberships,
        volunteerSignups,
        10
      ),
    [profiles, attendanceRecords, certificates, memberships, volunteerSignups]
  );

  const rankedClubs = useMemo(
    () => computeClubRankings(clubs, events, attendanceRecords),
    [clubs, events, attendanceRecords]
  );

  return (
    <div className="space-y-6">
      <div className="cems-card p-6 space-y-2">
        <div className="flex items-center gap-2">
          <Trophy className="w-4 h-4 text-[#1F4A38] dark:text-[#3E8B6B]" />
          <h2 className="text-base font-semibold">Campus Leaderboard &amp; Activity Index</h2>
        </div>
        <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
          Student top-10 rankings are extracted with a Min-Heap (O(N log K)) over real verified
          attendance (20 pts), active club memberships (10 pts), valid certificates (30 pts), and
          completed volunteer hours. Club rankings use stable Merge Sort.
        </p>
      </div>

      {recentlyViewed.length > 0 && (
        <div className="cems-card p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Clock className="w-3.5 h-3.5 text-[#1F4A38] dark:text-[#3E8B6B]" />
            <span>Recently Viewed (LRU Cache · Capacity 8)</span>
          </div>
          <div className="flex flex-wrap gap-2 text-xs text-[#5C615C] dark:text-[#A1A69F]">
            {recentlyViewed.map((item, idx) => (
              <span key={item.id}>
                {idx > 0 && <span className="mr-2">·</span>}
                <span className="font-medium text-[#1C1E1C] dark:text-[#F2EFE9]">{item.label}</span>{' '}
                ({item.kind})
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="cems-card overflow-hidden">
          <div className="p-4 border-b border-[#E5E0D8] dark:border-[#2A2F2A]">
            <h3 className="text-sm font-semibold">Top Participating Students</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F5] dark:bg-[#111311] border-b border-[#E5E0D8] dark:border-[#2A2F2A]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">#</th>
                  <th className="px-4 py-2.5 font-medium">Student</th>
                  <th className="px-4 py-2.5 font-medium">Att</th>
                  <th className="px-4 py-2.5 font-medium">Vol Hrs</th>
                  <th className="px-4 py-2.5 font-medium">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A]">
                {topStudents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-4 text-[#5C615C] dark:text-[#A1A69F]">
                      No student activity recorded yet.
                    </td>
                  </tr>
                ) : (
                  topStudents.map((row, idx) => (
                    <tr key={row.id}>
                      <td className="px-4 py-2.5 font-mono tabular-nums">{idx + 1}</td>
                      <td className="px-4 py-2.5">
                        <p className="font-medium">{row.label}</p>
                        <p className="text-[#5C615C] dark:text-[#A1A69F]">{row.department}</p>
                      </td>
                      <td className="px-4 py-2.5 tabular-nums">{row.attendances}</td>
                      <td className="px-4 py-2.5 tabular-nums">{row.volunteerHours}</td>
                      <td className="px-4 py-2.5 font-semibold tabular-nums">{row.score}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="cems-card overflow-hidden">
          <div className="p-4 border-b border-[#E5E0D8] dark:border-[#2A2F2A]">
            <h3 className="text-sm font-semibold">Active Clubs Ranking (Merge Sort)</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F5] dark:bg-[#111311] border-b border-[#E5E0D8] dark:border-[#2A2F2A]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Club</th>
                  <th className="px-4 py-2.5 font-medium">Members</th>
                  <th className="px-4 py-2.5 font-medium">Events</th>
                  <th className="px-4 py-2.5 font-medium">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A]">
                {rankedClubs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-4 text-[#5C615C] dark:text-[#A1A69F]">
                      No active clubs yet.
                    </td>
                  </tr>
                ) : (
                  rankedClubs.map((c) => (
                    <tr key={c.clubId}>
                      <td className="px-4 py-2.5">
                        <p className="font-medium">{c.name}</p>
                        <p className="text-[#5C615C] dark:text-[#A1A69F]">{c.category}</p>
                      </td>
                      <td className="px-4 py-2.5 tabular-nums">{c.memberCount}</td>
                      <td className="px-4 py-2.5 tabular-nums">{c.eventsCount}</td>
                      <td className="px-4 py-2.5 font-semibold tabular-nums">{c.activityScore}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
