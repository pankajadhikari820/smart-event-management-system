import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, Copy, KeyRound, LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { consumePendingOnboardingIntent } from '../auth/AuthPage';
import { useToast } from '../../components/ToastContext';
import { College, CollegeType, RosterInvite } from '../../lib/types';
import {
  findMatchingRosterInvite,
  joinApprovedCollege,
  lookupActiveCollegeByCode,
  submitCollegeOnboarding,
} from './onboardingService';
import { CollegeRegisterForm } from './CollegeRegisterForm';

export function OnboardingScreen() {
  const { firebaseUser, serverSession, logout } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'join' | 'register_college'>('join');
  const [joinCode, setJoinCode] = useState('');
  const [matchedCollege, setMatchedCollege] = useState<College | null>(null);
  const [matchedInvite, setMatchedInvite] = useState<RosterInvite | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);

  const [fullName, setFullName] = useState(firebaseUser?.displayName || '');
  const [department, setDepartment] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [year, setYear] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const draft = consumePendingOnboardingIntent();
    if (!draft) return;
    if (draft.intent === 'register_college') {
      setTab('register_college');
    } else {
      setTab('join');
      if (draft.joinCode) setJoinCode(draft.joinCode);
    }
  }, []);

  if (!firebaseUser) return null;

  const handleLookupCollege = async () => {
    setLookingUp(true);
    setLookupError(null);
    setMatchedCollege(null);
    setMatchedInvite(null);
    try {
      const col = await lookupActiveCollegeByCode(joinCode);
      if (!col) {
        setLookupError(
          'No approved active college found for that code. Confirm the code or wait for Platform Admin approval.'
        );
        return;
      }
      setMatchedCollege(col);
      if (firebaseUser.email) {
        const invite = await findMatchingRosterInvite(col.institutionId, firebaseUser.email);
        if (invite && invite.status === 'pending') {
          setMatchedInvite(invite);
          setFullName(invite.fullName || fullName);
          if (invite.department) setDepartment(invite.department);
          if (invite.rollNumber) setRollNumber(invite.rollNumber);
          if (invite.year) setYear(invite.year);
        }
      }
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Unable to verify college code.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedCollege) {
      setLookupError('Verify a valid College Code first.');
      return;
    }
    if (fullName.trim().length < 2) {
      showToast('Enter your full name.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await joinApprovedCollege({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        fullName,
        college: matchedCollege,
        department,
        rollNumber,
        year,
        rosterInviteId: matchedInvite?.id,
      });
      showToast(`Joined ${matchedCollege.name}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not join college.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterCollegeSubmit = async (payload: {
    collegeName: string;
    collegeType: CollegeType;
    officialEmail: string;
    contactNumber: string;
    address: string;
    website: string;
  }) => {
    if (fullName.trim().length < 2) {
      showToast('Enter your full name as College Admin.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const generatedCode = await submitCollegeOnboarding({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        adminName: fullName,
        ...payload,
      });
      showToast(`College submitted for approval (Code: ${generatedCode}).`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not submit college.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#111311] py-8 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Complete Campus Onboarding</h1>
            <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] mt-1">
              Signed in as {firebaseUser.email}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs font-medium hover:bg-white dark:hover:bg-[#181B18] min-h-[40px]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>

        {serverSession?.matchesConfiguredAdminEmail && (
          <div className="cems-card p-5 space-y-3">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
              <div className="space-y-1.5 min-w-0 flex-1">
                <h2 className="text-sm font-semibold">Platform Admin Console Provisioning</h2>
                <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] leading-relaxed">
                  Your email matches <code className="font-mono">PLATFORM_ADMIN_EMAIL</code>. Add
                  document <code className="font-mono">platform_admins/{firebaseUser.uid}</code> in
                  Firebase Console (fields: uid, email, grantedBy, createdAt) and reload.
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <code className="text-xs font-mono bg-[#F3EFE9] dark:bg-[#202420] px-2.5 py-1.5 rounded border border-[#E5E0D8] dark:border-[#2A2F2A] truncate">
                    {firebaseUser.uid}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(firebaseUser.uid);
                      showToast('UID copied to clipboard.', 'info');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs font-medium hover:bg-[#F3EFE9] dark:hover:bg-[#202420]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy UID</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F3EFE9] dark:bg-[#202420]">
          <button
            type="button"
            onClick={() => setTab('join')}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-medium transition-colors ${
              tab === 'join'
                ? 'bg-white dark:bg-[#181B18] text-[#1C1E1C] dark:text-[#F2EFE9] shadow-sm'
                : 'text-[#5C615C] dark:text-[#A1A69F]'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Join Approved College</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('register_college')}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-medium transition-colors ${
              tab === 'register_college'
                ? 'bg-white dark:bg-[#181B18] text-[#1C1E1C] dark:text-[#F2EFE9] shadow-sm'
                : 'text-[#5C615C] dark:text-[#A1A69F]'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Register a College</span>
          </button>
        </div>

        {tab === 'join' ? (
          <form onSubmit={(e) => void handleJoinSubmit(e)} className="cems-card p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="text-base font-semibold">Enter College Code</h2>
              <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
                Ask your College Admin for your institution join code. Only Platform Admin
                approved colleges accept student onboarding.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                required
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="e.g. GEU-48K2"
                className="cems-input font-mono uppercase flex-1"
              />
              <button
                type="button"
                disabled={lookingUp || joinCode.trim().length < 4}
                onClick={() => void handleLookupCollege()}
                className="px-4 py-2.5 rounded-lg border border-[#D3CCC0] dark:border-[#394039] text-sm font-medium hover:bg-[#F3EFE9] dark:hover:bg-[#202420] whitespace-nowrap min-h-[44px]"
              >
                {lookingUp ? 'Checking...' : 'Verify Code'}
              </button>
            </div>

            {lookupError && (
              <p className="text-xs text-[#DC2626] bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-lg p-3">
                {lookupError}
              </p>
            )}

            {matchedCollege && (
              <div className="p-3.5 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] bg-[#FAF8F5] dark:bg-[#111311] space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#16A34A]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{matchedCollege.name}</span>
                </div>
                <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
                  {matchedCollege.type} · {matchedCollege.address}
                </p>
                {matchedInvite && (
                  <p className="text-xs text-[#1F4A38] dark:text-[#3E8B6B] pt-1">
                    CSV Roster invite matched for {matchedInvite.email}. Details pre-filled below.
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="cems-input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Department</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Computer Science"
                  className="cems-input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Roll Number / Student ID</label>
                <input
                  type="text"
                  value={rollNumber}
                  onChange={(e) => setRollNumber(e.target.value)}
                  placeholder="22CS104"
                  className="cems-input font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Year / Semester</label>
                <input
                  type="text"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="2nd Year"
                  className="cems-input"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !matchedCollege}
              className="w-full px-4 py-2.5 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] disabled:opacity-50 dark:bg-[#3E8B6B] dark:hover:bg-[#4CA37E] text-white text-sm font-medium min-h-[44px]"
            >
              {submitting ? 'Joining College...' : 'Complete Student Registration'}
            </button>
          </form>
        ) : (
          <CollegeRegisterForm
            defaultEmail={firebaseUser.email || ''}
            fullName={fullName}
            onChangeFullName={setFullName}
            submitting={submitting}
            onSubmit={handleRegisterCollegeSubmit}
          />
        )}
      </div>
    </div>
  );
}
