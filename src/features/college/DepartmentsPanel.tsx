import React, { useState } from 'react';
import { collection, deleteDoc, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { Department } from '../../lib/types';
import { useToast } from '../../components/ToastContext';

interface DepartmentsPanelProps {
  institutionId: string;
  collegeAdminUid: string;
  departments: Department[];
  onUpdated: () => Promise<void>;
}

export function DepartmentsPanel({
  institutionId,
  collegeAdminUid,
  departments,
  onUpdated,
}: DepartmentsPanelProps) {
  const { showToast } = useToast();
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!institutionId || !collegeAdminUid) {
      showToast('Missing college administrator context.', 'error');
      return;
    }
    if (deptName.trim().length < 2 || deptCode.trim().length < 1) return;
    setSaving(true);
    try {
      const batch = writeBatch(db);
      const ref = doc(collection(db, 'departments'));
      batch.set(ref, {
        institutionId,
        collegeAdminUid,
        name: deptName.trim().slice(0, 100),
        code: deptCode.trim().toUpperCase().slice(0, 20),
        createdBy: collegeAdminUid,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      setDeptName('');
      setDeptCode('');
      showToast('Department added.', 'success');
      await onUpdated();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, 'departments');
      } catch (wrapped) {
        showToast(wrapped instanceof Error ? wrapped.message : 'Failed to add department.', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDepartment = async (deptId: string) => {
    try {
      await deleteDoc(doc(db, 'departments', deptId));
      showToast('Department removed.', 'info');
      await onUpdated();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={(e) => void handleAddDepartment(e)}
        className="cems-card p-5 flex flex-col sm:flex-row gap-3"
      >
        <input
          type="text"
          required
          value={deptName}
          onChange={(e) => setDeptName(e.target.value)}
          placeholder="Department name (e.g. Computer Science)"
          className="cems-input flex-1"
        />
        <input
          type="text"
          required
          value={deptCode}
          onChange={(e) => setDeptCode(e.target.value.toUpperCase())}
          placeholder="Code (CSE)"
          className="cems-input sm:w-32 font-mono uppercase"
        />
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium whitespace-nowrap min-h-[40px]"
        >
          Add Department
        </button>
      </form>

      <div className="cems-card divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A]">
        {departments.length === 0 ? (
          <p className="p-5 text-xs text-[#5C615C] dark:text-[#A1A69F]">
            No departments added yet.
          </p>
        ) : (
          departments.map((dept) => (
            <div key={dept.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">{dept.name}</p>
                <p className="text-xs font-mono text-[#5C615C] dark:text-[#A1A69F]">{dept.code}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleDeleteDepartment(dept.id)}
                aria-label={`Remove ${dept.name}`}
                className="p-2 rounded-lg text-[#5C615C] hover:text-[#DC2626] hover:bg-[#F3EFE9] dark:hover:bg-[#202420]"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
