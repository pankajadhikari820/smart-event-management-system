import React, { useState } from 'react';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { Upload } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { ParsedStudentRow, parseStudentRosterCsv, rosterInviteDocId } from '../../lib/csv';
import { RosterInvite } from '../../lib/types';
import { useToast } from '../../components/ToastContext';

interface CsvRosterPanelProps {
  institutionId: string;
  collegeAdminUid: string;
  invites: RosterInvite[];
  onImported: () => Promise<void>;
}

const SAMPLE_CSV = `fullName,email,rollNumber,department,year
Ananya Sharma,ananya@college.edu,22CS101,Computer Science,2nd Year
Rohan Verma,rohan@college.edu,22EC044,Electronics,2nd Year`;

export function CsvRosterPanel({
  institutionId,
  collegeAdminUid,
  invites,
  onImported,
}: CsvRosterPanelProps) {
  const { showToast } = useToast();
  const [csvText, setCsvText] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedStudentRow[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);

  const handleParse = (raw: string) => {
    setCsvText(raw);
    if (!raw.trim()) {
      setParsedRows([]);
      setParseErrors([]);
      return;
    }
    const result = parseStudentRosterCsv(raw);
    setParsedRows(result.validRows);
    setParseErrors(result.errors);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    handleParse(text);
  };

  const handleCommitImport = async () => {
    if (parsedRows.length === 0) return;
    if (!institutionId || !collegeAdminUid) {
      showToast('Missing college administrator context.', 'error');
      return;
    }
    setImporting(true);
    try {
      const now = serverTimestamp();
      const chunkSize = 200;
      for (let i = 0; i < parsedRows.length; i += chunkSize) {
        const chunk = parsedRows.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        const ids = await Promise.all(
          chunk.map((row) => rosterInviteDocId(institutionId, row.email))
        );
        const existingSnaps = await Promise.all(
          ids.map((id) => getDoc(doc(db, 'roster_invites', id)))
        );

        chunk.forEach((row, idx) => {
          const id = ids[idx];
          const existingSnap = existingSnaps[idx];
          const ref = doc(db, 'roster_invites', id);
          const safeName = (row.fullName || '').trim().slice(0, 120);
          const safeRoll = (row.rollNumber || '').trim().slice(0, 40);
          const safeDept = (row.department || '').trim().slice(0, 80);
          const safeYear = (row.year || '').trim().slice(0, 20);
          if (existingSnap.exists()) {
            const existingData = existingSnap.data() as RosterInvite;
            if (existingData.status === 'pending') {
              batch.update(ref, {
                fullName: safeName,
                rollNumber: safeRoll,
                department: safeDept,
                year: safeYear,
                updatedAt: now,
              });
            }
          } else {
            batch.set(ref, {
              institutionId,
              collegeAdminUid,
              email: (row.email || '').trim().toLowerCase(),
              fullName: safeName,
              rollNumber: safeRoll,
              department: safeDept,
              year: safeYear,
              status: 'pending',
              createdBy: collegeAdminUid,
              createdAt: now,
              updatedAt: now,
            });
          }
        });
        await batch.commit();
      }

      showToast(`Imported ${parsedRows.length} student roster entries.`, 'success');
      setCsvText('');
      setParsedRows([]);
      setParseErrors([]);
      await onImported();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, 'roster_invites');
      } catch (wrapped) {
        showToast(wrapped instanceof Error ? wrapped.message : 'CSV import failed.', 'error');
      }
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="cems-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">CSV Student Roster Import</h2>
            <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
              Columns: fullName, email, rollNumber, department, year. Matching verified emails
              auto-fill details on college code registration.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleParse(SAMPLE_CSV)}
              className="px-3 py-2 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs font-medium hover:bg-[#F3EFE9] dark:hover:bg-[#202420]"
            >
              Load Sample CSV
            </button>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs font-medium hover:bg-[#F3EFE9] dark:hover:bg-[#202420] cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Upload File</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleFileUpload(e)}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        <textarea
          rows={5}
          value={csvText}
          onChange={(e) => handleParse(e.target.value)}
          placeholder={SAMPLE_CSV}
          className="cems-input font-mono text-xs"
        />

        {parseErrors.length > 0 && (
          <div className="text-xs text-[#DC2626] bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-lg p-3 space-y-1">
            {parseErrors.slice(0, 6).map((err, idx) => (
              <p key={idx}>{err}</p>
            ))}
          </div>
        )}

        {parsedRows.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium tabular-nums">
                Ready to import {parsedRows.length} valid student rows
              </p>
              <button
                type="button"
                disabled={importing}
                onClick={() => void handleCommitImport()}
                className="px-4 py-2 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium min-h-[40px]"
              >
                {importing ? 'Importing...' : `Import ${parsedRows.length} Students`}
              </button>
            </div>
            <div className="overflow-x-auto border border-[#E5E0D8] dark:border-[#2A2F2A] rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F5] dark:bg-[#111311] border-b border-[#E5E0D8] dark:border-[#2A2F2A]">
                  <tr>
                    <th className="px-3 py-2 font-medium">Name</th>
                    <th className="px-3 py-2 font-medium">Email</th>
                    <th className="px-3 py-2 font-medium">Roll</th>
                    <th className="px-3 py-2 font-medium">Department</th>
                    <th className="px-3 py-2 font-medium">Year</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A]">
                  {parsedRows.slice(0, 10).map((row) => (
                    <tr key={row.email}>
                      <td className="px-3 py-2">{row.fullName}</td>
                      <td className="px-3 py-2 font-mono">{row.email}</td>
                      <td className="px-3 py-2 font-mono">{row.rollNumber || '-'}</td>
                      <td className="px-3 py-2">{row.department || '-'}</td>
                      <td className="px-3 py-2">{row.year || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div className="cems-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E0D8] dark:border-[#2A2F2A]">
          <h3 className="text-sm font-semibold">Imported Roster Records (Latest 30)</h3>
        </div>
        {invites.length === 0 ? (
          <p className="p-5 text-xs text-[#5C615C] dark:text-[#A1A69F]">
            No CSV student records imported yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F5] dark:bg-[#111311] border-b border-[#E5E0D8] dark:border-[#2A2F2A]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Name</th>
                  <th className="px-4 py-2.5 font-medium">Email</th>
                  <th className="px-4 py-2.5 font-medium">Department</th>
                  <th className="px-4 py-2.5 font-medium">Roll</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A]">
                {invites.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-4 py-2.5 font-medium">{inv.fullName}</td>
                    <td className="px-4 py-2.5 font-mono">{inv.email}</td>
                    <td className="px-4 py-2.5">{inv.department || '-'}</td>
                    <td className="px-4 py-2.5 font-mono">{inv.rollNumber || '-'}</td>
                    <td className="px-4 py-2.5 capitalize">{inv.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
