import React, { useMemo } from 'react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import { BarChart3, Download } from 'lucide-react';
import { mergeSort } from '../../dsa';
import {
  AttendanceRecord,
  CertificateRecord,
  Club,
  EventRecord,
} from '../../lib/types';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend);

interface ReportsPanelProps {
  collegeName: string;
  clubs: Club[];
  events: EventRecord[];
  attendanceRecords: AttendanceRecord[];
  certificates: CertificateRecord[];
}

export function ReportsPanel({
  collegeName,
  clubs,
  events,
  attendanceRecords,
  certificates,
}: ReportsPanelProps) {
  const sortedEvents = useMemo(
    () => mergeSort(events, (a, b) => b.registeredCount - a.registeredCount),
    [events]
  );

  const eventBarData = useMemo(() => {
    const topEvents = sortedEvents.slice(0, 8);
    return {
      labels: topEvents.map((e) => e.title.slice(0, 22)),
      datasets: [
        {
          label: 'Confirmed Registrations',
          data: topEvents.map((e) => e.registeredCount),
          backgroundColor: '#1F4A38',
        },
        {
          label: 'Capacity',
          data: topEvents.map((e) => e.capacity),
          backgroundColor: '#D3CCC0',
        },
      ],
    };
  }, [sortedEvents]);

  const categoryDoughnut = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of clubs) {
      if (c.status === 'active') {
        counts.set(c.category, (counts.get(c.category) || 0) + 1);
      }
    }
    const labels = Array.from(counts.keys());
    const values = Array.from(counts.values());
    return {
      labels: labels.length > 0 ? labels : ['No Active Clubs'],
      datasets: [
        {
          data: values.length > 0 ? values : [1],
          backgroundColor: ['#1F4A38', '#3E8B6B', '#6B8F71', '#A68A64', '#D97706', '#5C615C'],
        },
      ],
    };
  }, [clubs]);

  const presentCount = attendanceRecords.filter((a) => a.status === 'present').length;
  const flaggedCount = attendanceRecords.filter((a) => a.status === 'flagged').length;
  const validCerts = certificates.filter((c) => c.status === 'valid').length;

  const handleDownloadCsv = () => {
    const headers = [
      'Event',
      'Club',
      'Status',
      'Venue',
      'Capacity',
      'Registered',
      'Waitlisted',
      'VerifiedAttendance',
    ];
    const rows = sortedEvents.map((ev) => {
      const att = attendanceRecords.filter(
        (a) => a.eventId === ev.eventId && a.status === 'present'
      ).length;
      return [
        `"${ev.title.replaceAll('"', '""')}"`,
        `"${ev.clubName.replaceAll('"', '""')}"`,
        ev.status,
        `"${ev.venue.replaceAll('"', '""')}"`,
        ev.capacity,
        ev.registeredCount,
        ev.waitlistCount,
        att,
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `CEMS_Report_${collegeName.replace(/[^a-zA-Z0-9]+/g, '_')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="cems-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#1F4A38] dark:text-[#3E8B6B]" />
            <h2 className="text-base font-semibold">Campus Analytics &amp; CSV Reports</h2>
          </div>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
            Live institution-scoped participation metrics computed directly from verified Firestore
            records.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadCsv}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium min-h-[40px] whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Events CSV</span>
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="cems-card p-4">
          <p className="text-2xl font-bold tabular-nums">{events.length}</p>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">Total Events</p>
        </div>
        <div className="cems-card p-4">
          <p className="text-2xl font-bold tabular-nums">{presentCount}</p>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">Verified Attendances</p>
        </div>
        <div className="cems-card p-4">
          <p className="text-2xl font-bold tabular-nums">{flaggedCount}</p>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">Flagged Scans</p>
        </div>
        <div className="cems-card p-4">
          <p className="text-2xl font-bold tabular-nums">{validCerts}</p>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">Valid Certificates</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 cems-card p-6 space-y-3">
          <h3 className="text-sm font-semibold">Event Registration vs. Capacity</h3>
          {sortedEvents.length === 0 ? (
            <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">No events to chart yet.</p>
          ) : (
            <Bar
              data={eventBarData}
              options={{ responsive: true, plugins: { legend: { position: 'bottom' } } }}
            />
          )}
        </div>
        <div className="lg:col-span-4 cems-card p-6 space-y-3">
          <h3 className="text-sm font-semibold">Active Clubs by Category</h3>
          <Doughnut
            data={categoryDoughnut}
            options={{ responsive: true, plugins: { legend: { position: 'bottom' } } }}
          />
        </div>
      </div>
    </div>
  );
}
