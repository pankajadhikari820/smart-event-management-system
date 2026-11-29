import React, { useCallback, useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { RefreshCw } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { AuditLog, College, COLLEGE_STATUS_LABELS, CollegeStatus } from '../../lib/types';
import { AppShell } from '../../components/AppShell';
import { useToast } from '../../components/ToastContext';

interface PlatformAdminHomeProps {
  uid: string;
  userName: string;
  userEmail: string;
  onGoHome: () => void;
  onLogout: () => Promise<void>;
}

export function PlatformAdminHome({
  uid,
  userName,
  userEmail,
  onGoHome,
  onLogout,
}: PlatformAdminHomeProps) {
  const { showToast } = useToast();
  const [activeNav, setActiveNav] = useState<'colleges' | 'audit'>('colleges');
  const [statusFilter, setStatusFilter] = useState<'all' | CollegeStatus>('pending');
  const [colleges, setColleges] = useState<College[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const colQuery =
        statusFilter === 'all'
          ? query(collection(db, 'colleges'), orderBy('createdAt', 'desc'), limit(25))
          : query(
              collection(db, 'colleges'),
              where('status', '==', statusFilter),
              limit(25)
            );
      const colSnap = await getDocs(colQuery);
      const fetchedColleges = colSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<College, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      setColleges(fetchedColleges);

      const logSnap = await getDocs(
        query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(20))
      );
      setAuditLogs(logSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) })));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, 'colleges');
      } catch (wrapped) {
        showToast(wrapped instanceof Error ? wrapped.message : 'Unable to load colleges.', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleStatusChange = async (college: College, nextStatus: CollegeStatus) => {
    if (!college.institutionId || !college.adminUid) {
      showToast('College record is missing institutionId or adminUid.', 'error');
      return;
    }
    setBusyId(college.id);
    const reason = ((reasons[college.id] || '').trim() || `Status changed to ${nextStatus}`).slice(0, 400);
    const actorName =
      (userName || '').trim().length >= 2 ? userName.trim().slice(0, 120) : 'Platform Admin';
    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();

      batch.update(doc(db, 'colleges', college.id), {
        status: nextStatus,
        statusReason: reason,
        updatedAt: now,
      });

      batch.set(doc(collection(db, 'audit_logs')), {
        institutionId: college.institutionId,
        collegeAdminUid: college.adminUid,
        actorUid: uid,
        actorName,
        action: `college.${nextStatus}`,
        targetCollection: 'colleges',
        targetId: college.id,
        details: `${college.name || college.id}: ${college.status} -> ${nextStatus} (${reason})`.slice(0, 500),
        createdAt: now,
      });

      await batch.commit();
      showToast(`${college.name} updated to ${COLLEGE_STATUS_LABELS[nextStatus]}.`, 'success');
      await loadData();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `colleges/${college.id}`);
      } catch (wrapped) {
        showToast(wrapped instanceof Error ? wrapped.message : 'Status update failed.', 'error');
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppShell
      workspaceTitle="Platform Administration"
      userName={userName}
      userEmail={userEmail}
      role="platform_admin"
      navItems={[
        { id: 'colleges', label: 'Colleges' },
        { id: 'audit', label: 'Audit Trail' },
      ]}
      activeNavId={activeNav}
      onSelectNav={(id) => setActiveNav(id as 'colleges' | 'audit')}
      onGoHome={onGoHome}
      onLogout={onLogout}
    >
      {activeNav === 'colleges' ? (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#F3EFE9] dark:bg-[#202420] w-fit">
              {(['pending', 'active', 'suspended', 'all'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                    statusFilter === tab
                      ? 'bg-white dark:bg-[#181B18] text-[#1C1E1C] dark:text-[#F2EFE9] shadow-sm'
                      : 'text-[#5C615C] dark:text-[#A1A69F]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs font-medium hover:bg-white dark:hover:bg-[#181B18] w-fit min-h-[40px]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh List</span>
            </button>
          </div>

          {loading ? (
            <div className="cems-card p-6 text-sm text-[#5C615C] dark:text-[#A1A69F]">
              Loading college submissions...
            </div>
          ) : colleges.length === 0 ? (
            <div className="cems-card p-8 text-center space-y-2">
              <p className="text-sm font-medium">No colleges found under "{statusFilter}".</p>
              <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
                New colleges submitted during onboarding appear under Pending.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {colleges.map((col) => (
                <div key={col.id} className="cems-card p-5 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="space-y-1">
                      <h2 className="text-base font-semibold">{col.name}</h2>
                      <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
                        {col.type} · Code <span className="font-mono">{col.joinCode}</span> ·{' '}
                        <span
                          className={
                            col.status === 'active'
                              ? 'text-[#16A34A] font-medium'
                              : col.status === 'suspended'
                              ? 'text-[#DC2626] font-medium'
                              : 'text-[#D97706] font-medium'
                          }
                        >
                          {COLLEGE_STATUS_LABELS[col.status]}
                        </span>
                      </p>
                      <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
                        Admin: {col.adminName} · {col.officialEmail} · {col.contactNumber}
                      </p>
                      <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
                        Address: {col.address}
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                      <input
                        type="text"
                        placeholder="Decision note (optional)"
                        value={reasons[col.id] || ''}
                        onChange={(e) =>
                          setReasons((prev) => ({ ...prev, [col.id]: e.target.value }))
                        }
                        className="cems-input text-xs sm:w-48"
                      />
                      {col.status !== 'active' && (
                        <button
                          type="button"
                          disabled={busyId === col.id}
                          onClick={() => void handleStatusChange(col, 'active')}
                          className="px-3.5 py-2 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium whitespace-nowrap min-h-[40px]"
                        >
                          Approve
                        </button>
                      )}
                      {col.status !== 'suspended' && (
                        <button
                          type="button"
                          disabled={busyId === col.id}
                          onClick={() => void handleStatusChange(col, 'suspended')}
                          className="px-3.5 py-2 rounded-lg border border-[#DC2626] text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-medium whitespace-nowrap min-h-[40px]"
                        >
                          Suspend
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="cems-card overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E0D8] dark:border-[#2A2F2A] flex items-center justify-between">
            <h2 className="text-sm font-semibold">Recent Governance Audit Trail (Latest 20)</h2>
            <button
              type="button"
              onClick={() => void loadData()}
              className="text-xs text-[#1F4A38] dark:text-[#3E8B6B] font-medium"
            >
              Refresh
            </button>
          </div>
          {auditLogs.length === 0 ? (
            <p className="p-6 text-sm text-[#5C615C] dark:text-[#A1A69F]">No audit entries yet.</p>
          ) : (
            <div className="divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A]">
              {auditLogs.map((log) => (
                <div key={log.id} className="px-5 py-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-medium">{log.action}</span>
                    <span className="text-[#5C615C] dark:text-[#A1A69F]">by {log.actorName}</span>
                  </div>
                  <p className="text-[#5C615C] dark:text-[#A1A69F]">{log.details}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
