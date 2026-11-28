import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  KeyRound,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Institution, InstitutionType } from '../types';
import { Button } from '../components/ui/Button';

export type AuthScreenMode = 'signin' | 'register_institution' | 'register_student' | 'forgot';

interface AuthPageProps {
  initialMode?: AuthScreenMode;
  onBack: () => void;
}

function isOpNotAllowedError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err || '');
  return raw.includes('auth/operation-not-allowed');
}

function formatAuthError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is currently disabled in Firebase Console. Use the Google button below to save all your entered details and mail right now, or enable Email/Password in Firebase Console → Authentication → Sign-in method.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Try signing in or using Google Sign-In.';
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password') || raw.includes('auth/user-not-found')) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Password is too weak. Please use at least 6 characters.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in popup was closed before completing authentication.';
  }
  if (raw.includes('auth/popup-blocked')) {
    return 'Popup was blocked by your browser. Please allow popups for this site and click Google Sign-In again.';
  }
  if (raw.includes('auth/cancelled-popup-request')) {
    return 'Another sign-in window is already open. Complete or close it and try again.';
  }
  if (raw.includes('auth/unauthorized-domain')) {
    return 'This app domain is not yet authorized in Firebase Authentication → Settings → Authorized domains.';
  }
  return err instanceof Error ? err.message : fallback;
}

export function AuthPage({ initialMode = 'signin', onBack }: AuthPageProps) {
  const {
    firebaseUser,
    profile,
    isEmailVerified,
    needsOnboarding,
    authInitError,
    signInWithGoogle,
    signUpWithEmail,
    signInWithEmail,
    completeOnboarding,
    retryInitProfile,
    resendVerificationEmail,
    requestPasswordReset,
    refreshUser,
    logout,
  } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<AuthScreenMode>(initialMode);
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [opNotAllowed, setOpNotAllowed] = useState(false);

  // Common auth fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');

  // Institution registration fields
  const [institutionName, setInstitutionName] = useState('');
  const [institutionType, setInstitutionType] = useState<InstitutionType>('University');
  const [officialEmail, setOfficialEmail] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [address, setAddress] = useState('');
  const [website, setWebsite] = useState('');

  // Student registration fields
  const [selectedInstId, setSelectedInstId] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [studentId, setStudentId] = useState('');
  const [department, setDepartment] = useState('');
  const [course, setCourse] = useState('B.Tech');
  const [year, setYear] = useState('2nd Year');

  // Google post-auth onboarding choice
  const [googleOnboardRole, setGoogleOnboardRole] = useState<'institution_head' | 'student'>('student');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'institutions'), where('status', '==', 'active')),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Institution, 'id'>) }));
        setInstitutions(list);
        if (list.length > 0 && !selectedInstId) {
          setSelectedInstId(list[0].id);
        }
      },
      () => {}
    );
    return () => unsub();
  }, [selectedInstId]);

  const matchedJoinInstitution = joinCodeInput.trim()
    ? institutions.find((i) => i.joinCode.toUpperCase() === joinCodeInput.trim().toUpperCase())
    : institutions.find((i) => i.id === selectedInstId);

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setOpNotAllowed(false);
    setBusy(true);
    try {
      const res = await signInWithGoogle();
      if (!res.needsOnboarding) {
        showToast('Signed in with Google', 'success');
      }
    } catch (err) {
      const msg = formatAuthError(err, 'Google authentication failed.');
      setErrorMsg(msg);
      showToast('Sign-in failed', 'error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setOpNotAllowed(false);
    setBusy(true);
    try {
      await signInWithEmail(email, password);
      showToast('Signed in', 'success');
    } catch (err) {
      setOpNotAllowed(isOpNotAllowedError(err));
      setErrorMsg(formatAuthError(err, 'Invalid email or password.'));
    } finally {
      setBusy(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setOpNotAllowed(false);
    setBusy(true);
    try {
      await requestPasswordReset(email);
      showToast('Password reset sent', 'success', `Check ${email} for reset instructions.`);
      setMode('signin');
    } catch (err) {
      setOpNotAllowed(isOpNotAllowedError(err));
      setErrorMsg(formatAuthError(err, 'Unable to send reset email.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setOpNotAllowed(false);
    if (institutionName.trim().length < 2 || fullName.trim().length < 2) {
      setErrorMsg('Institution name and head full name are required.');
      return;
    }
    setBusy(true);
    try {
      await signUpWithEmail(email, password, {
        mode: 'institution_head',
        institutionName: institutionName.trim(),
        institutionType,
        officialEmail: (officialEmail || email).trim(),
        contactNumber: contactNumber.trim() || 'Not provided',
        address: address.trim() || 'Campus Main Address',
        website: website.trim(),
        fullName: fullName.trim(),
      });
      showToast('Account created', 'success', 'Check your inbox to verify your email address.');
    } catch (err) {
      setOpNotAllowed(isOpNotAllowedError(err));
      setErrorMsg(formatAuthError(err, 'Unable to create institution account.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterInstitutionWithGoogle = async () => {
    setErrorMsg('');
    setOpNotAllowed(false);
    if (institutionName.trim().length < 2 || fullName.trim().length < 2) {
      setErrorMsg('Please enter Institution Name and Head Full Name first.');
      return;
    }
    setBusy(true);
    try {
      const res = await signInWithGoogle({
        mode: 'institution_head',
        institutionName: institutionName.trim(),
        institutionType,
        officialEmail: (officialEmail || email).trim(),
        contactNumber: contactNumber.trim() || 'Not provided',
        address: address.trim() || 'Campus Main Address',
        website: website.trim(),
        fullName: fullName.trim(),
      });
      if (!res.needsOnboarding) {
        showToast('Institution & email registered', 'success');
      }
    } catch (err) {
      const msg = formatAuthError(err, 'Google authentication failed.');
      setErrorMsg(msg);
      showToast('Registration failed', 'error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setOpNotAllowed(false);
    if (!matchedJoinInstitution) {
      setErrorMsg('Select an active institution or enter a valid institution Join Code.');
      return;
    }
    setBusy(true);
    try {
      await signUpWithEmail(email, password, {
        mode: 'student',
        institutionId: matchedJoinInstitution.id,
        institutionName: matchedJoinInstitution.name,
        institutionOwnerUid: matchedJoinInstitution.ownerUid,
        fullName: fullName.trim(),
        studentId: studentId.trim(),
        department: department.trim(),
        course: course.trim(),
        year: year.trim(),
      });
      showToast('Student account created', 'success', 'Verify your email to activate workspace access.');
    } catch (err) {
      setOpNotAllowed(isOpNotAllowedError(err));
      setErrorMsg(formatAuthError(err, 'Unable to register student account.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterStudentWithGoogle = async () => {
    setErrorMsg('');
    setOpNotAllowed(false);
    if (!matchedJoinInstitution) {
      setErrorMsg('Select an active institution or enter a valid institution Join Code.');
      return;
    }
    if (fullName.trim().length < 2) {
      setErrorMsg('Please enter your Full Name first.');
      return;
    }
    setBusy(true);
    try {
      const res = await signInWithGoogle({
        mode: 'student',
        institutionId: matchedJoinInstitution.id,
        institutionName: matchedJoinInstitution.name,
        institutionOwnerUid: matchedJoinInstitution.ownerUid,
        fullName: fullName.trim(),
        studentId: studentId.trim(),
        department: department.trim(),
        course: course.trim(),
        year: year.trim(),
      });
      if (!res.needsOnboarding) {
        showToast('Student account & email registered', 'success');
      }
    } catch (err) {
      const msg = formatAuthError(err, 'Google authentication failed.');
      setErrorMsg(msg);
      showToast('Registration failed', 'error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteGoogleOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      if (googleOnboardRole === 'institution_head') {
        if (institutionName.trim().length < 2) {
          throw new Error('Please enter your institution name.');
        }
        await completeOnboarding({
          mode: 'institution_head',
          institutionName,
          institutionType,
          officialEmail: officialEmail || firebaseUser?.email || '',
          contactNumber: contactNumber || 'Not provided',
          address: address || 'Campus Main Address',
          website,
          fullName: fullName || firebaseUser?.displayName || 'Institution Head',
        });
      } else {
        if (!matchedJoinInstitution) {
          throw new Error('Select an active institution or enter a valid Join Code.');
        }
        await completeOnboarding({
          mode: 'student',
          institutionId: matchedJoinInstitution.id,
          institutionName: matchedJoinInstitution.name,
          institutionOwnerUid: matchedJoinInstitution.ownerUid,
          fullName: fullName || firebaseUser?.displayName || 'Student Member',
          studentId,
          department,
          course,
          year,
        });
      }
      showToast('Institutional profile activated', 'success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Onboarding failed.');
    } finally {
      setBusy(false);
    }
  };

  // Screen A: Email verification pending
  if (firebaseUser && !isEmailVerified) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#111311] flex items-center justify-center p-4">
        <div className="cems-card max-w-md w-full p-6 sm:p-8 space-y-5 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#E9F2ED] dark:bg-[#182B22] text-[#1F4A38] dark:text-[#86C4A6] flex items-center justify-center mx-auto">
            <MailCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold font-display">Verify Your Email Address</h1>
            <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] leading-relaxed">
              We sent a verification link to <strong>{firebaseUser.email}</strong>. Click the link, then
              refresh status below to unlock your institutional portal.
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            <Button
              loading={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await refreshUser();
                  if (!firebaseUser.emailVerified) {
                    showToast(
                      'Checking verification',
                      'info',
                      'If you already clicked the email link, wait a second and click again.'
                    );
                  }
                } finally {
                  setBusy(false);
                }
              }}
              icon={<RefreshCw className="w-4 h-4" />}
            >
              I Have Verified My Email
            </Button>
            <Button
              variant="outline"
              onClick={async () => {
                await resendVerificationEmail();
                showToast('Verification email re-sent', 'info');
              }}
            >
              Resend Verification Email
            </Button>
            <Button variant="ghost" onClick={logout} icon={<LogOut className="w-4 h-4" />}>
              Use Another Account
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Screen B: Google Sign-In completed, needs Institutional Onboarding
  if (firebaseUser && isEmailVerified && needsOnboarding) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#111311] py-10 px-4">
        <div className="max-w-xl mx-auto cems-card p-6 sm:p-8 space-y-6">
          {authInitError && (
            <div className="rounded-xl border border-[#B9382C]/30 bg-[#FBECEB] dark:bg-[#2B1715] p-3 text-xs text-[#B9382C] dark:text-[#E98A84]">
              {authInitError}
            </div>
          )}
          <div className="flex items-start justify-between gap-4 border-b border-[#E5E0D8] dark:border-[#2A2F2A] pb-4">
            <div>
              <h1 className="text-xl font-bold font-display">Complete Institutional Setup</h1>
              <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] mt-1">
                Signed in as <strong>{firebaseUser.email}</strong>. Choose how to bind your account.
              </p>
            </div>
            <Button size="sm" variant="ghost" onClick={logout} icon={<LogOut className="w-3.5 h-3.5" />}>
              Sign Out
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setGoogleOnboardRole('student')}
              className={`p-4 rounded-xl border text-left cursor-pointer transition-all ${
                googleOnboardRole === 'student'
                  ? 'border-[#1F4A38] bg-[#E9F2ED]/60 dark:bg-[#182B22] dark:border-[#3E8B6B]'
                  : 'border-[#E5E0D8] dark:border-[#2A2F2A]'
              }`}
            >
              <Users className="w-5 h-5 text-[#1F4A38] dark:text-[#86C4A6] mb-2" />
              <p className="text-sm font-bold font-display">Join Institution (Student)</p>
              <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F] mt-0.5">
                Explore events, join clubs, scan QR attendance, and earn certificates.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setGoogleOnboardRole('institution_head')}
              className={`p-4 rounded-xl border text-left cursor-pointer transition-all ${
                googleOnboardRole === 'institution_head'
                  ? 'border-[#1F4A38] bg-[#E9F2ED]/60 dark:bg-[#182B22] dark:border-[#3E8B6B]'
                  : 'border-[#E5E0D8] dark:border-[#2A2F2A]'
              }`}
            >
              <Building2 className="w-5 h-5 text-[#C86442] dark:text-[#DF7B57] mb-2" />
              <p className="text-sm font-bold font-display">Register Institution (Head)</p>
              <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F] mt-0.5">
                Create an isolated campus tenant for your university, college, or organization.
              </p>
            </button>
          </div>

          <form onSubmit={handleCompleteGoogleOnboarding} className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1">Your Full Name</label>
              <input
                type="text"
                required
                value={fullName || firebaseUser.displayName || ''}
                onChange={(e) => setFullName(e.target.value)}
                className="cems-input"
              />
            </div>

            {googleOnboardRole === 'institution_head' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Institution Name</label>
                  <input
                    type="text"
                    required
                    value={institutionName}
                    onChange={(e) => setInstitutionName(e.target.value)}
                    placeholder="e.g. Graphic Era University"
                    className="cems-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Institution Type</label>
                  <select
                    value={institutionType}
                    onChange={(e) => setInstitutionType(e.target.value as InstitutionType)}
                    className="cems-input"
                  >
                    <option value="University">University</option>
                    <option value="College">College</option>
                    <option value="School">School</option>
                    <option value="Other Organization">Other Organization</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Contact Number</label>
                  <input
                    type="text"
                    required
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value)}
                    placeholder="+91-135-0000000"
                    className="cems-input"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Official Email (Optional)</label>
                  <input
                    type="email"
                    value={officialEmail}
                    onChange={(e) => setOfficialEmail(e.target.value)}
                    placeholder={firebaseUser.email || 'office@campus.edu'}
                    className="cems-input"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Campus Address</label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="City, State"
                    className="cems-input"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Select Active Institution</label>
                  <select
                    value={selectedInstId}
                    onChange={(e) => setSelectedInstId(e.target.value)}
                    className="cems-input"
                  >
                    {institutions.length === 0 ? (
                      <option value="">No registered institutions yet — register an institution first</option>
                    ) : (
                      institutions.map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.name} ({inst.type})
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Or Enter Institution Join Code (Optional)</label>
                  <input
                    type="text"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value)}
                    placeholder="e.g. GRAP-4821"
                    className="cems-input font-mono uppercase"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Student ID</label>
                    <input
                      type="text"
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      placeholder="STU-2026-01"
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
                    <label className="block text-xs font-medium mb-1">Year</label>
                    <input
                      type="text"
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                      placeholder="3rd Year"
                      className="cems-input"
                    />
                  </div>
                </div>
              </div>
            )}

            {errorMsg && <p className="text-xs text-[#B9382C] dark:text-[#E98A84]">{errorMsg}</p>}
            <Button type="submit" loading={busy} className="w-full" icon={<CheckCircle2 className="w-4 h-4" />}>
              Activate Workspace
            </Button>
          </form>
        </div>
      </div>
    );
  }

  // Screen C: Authenticated & verified, loading or recovering institutional profile
  if (firebaseUser && isEmailVerified && !profile) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#111311] flex items-center justify-center p-4">
        <div className="cems-card max-w-md w-full p-6 sm:p-8 space-y-5 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#E9F2ED] dark:bg-[#182B22] text-[#1F4A38] dark:text-[#86C4A6] flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold font-display">Opening Your Workspace</h1>
            <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] leading-relaxed">
              Signed in as <strong>{firebaseUser.email}</strong>. Loading your institutional profile...
            </p>
          </div>
          {authInitError && (
            <div className="rounded-xl border border-[#B9382C]/30 bg-[#FBECEB] dark:bg-[#2B1715] p-3 text-xs text-[#B9382C] dark:text-[#E98A84] text-left">
              {authInitError}
            </div>
          )}
          <div className="flex flex-col gap-2.5">
            <Button
              loading={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await retryInitProfile();
                } catch (err) {
                  showToast('Retry failed', 'error', formatAuthError(err, 'Unable to load workspace.'));
                } finally {
                  setBusy(false);
                }
              }}
              icon={<RefreshCw className="w-4 h-4" />}
            >
              Open Workspace Now
            </Button>
            <Button variant="ghost" onClick={logout} icon={<LogOut className="w-4 h-4" />}>
              Sign Out &amp; Use Another Account
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#111311] py-8 px-4 sm:px-6 flex flex-col justify-center">
      <div className="max-w-xl w-full mx-auto space-y-5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#5C615C] dark:text-[#A1A69F] hover:text-[#1C1E1C] dark:hover:text-[#F2EFE9] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Public Portal
        </button>

        <div className="cems-card p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3">
            <img
              src="/src/assets/images/campus_crest_emblem_1795786385799.jpg"
              alt="CEMS Emblem"
              className="w-10 h-10 rounded-xl object-cover border border-[#E5E0D8] dark:border-[#2A2F2A]"
            />
            <div>
              <h1 className="text-xl font-bold font-display">CEMS Institutional Access</h1>
              <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
                Sign in, launch a new campus tenant, or join your institution as a student.
              </p>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F3EFE9] dark:bg-[#202420]">
            {[
              { id: 'signin' as const, label: 'Sign In' },
              { id: 'register_student' as const, label: 'Join Student' },
              { id: 'register_institution' as const, label: 'New Institution' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setErrorMsg('');
                  setOpNotAllowed(false);
                }}
                className={`py-2 px-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  mode === tab.id
                    ? 'bg-white dark:bg-[#181B18] text-[#1F4A38] dark:text-[#86C4A6] shadow-xs'
                    : 'text-[#5C615C] dark:text-[#A1A69F]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Google Quick Auth */}
          <div className="space-y-3">
            <Button
              variant="outline"
              onClick={handleGoogleSignIn}
              loading={busy}
              className="w-full"
              icon={<ShieldCheck className="w-4 h-4 text-[#1F4A38] dark:text-[#86C4A6]" />}
            >
              Continue with Google Account
            </Button>
            <div className="relative flex items-center py-1">
              <div className="flex-1 border-t border-[#E5E0D8] dark:border-[#2A2F2A]" />
              <span className="px-3 text-[11px] uppercase tracking-wider text-[#5C615C] dark:text-[#A1A69F]">
                or email credentials
              </span>
              <div className="flex-1 border-t border-[#E5E0D8] dark:border-[#2A2F2A]" />
            </div>
          </div>

          {mode === 'signin' && (
            <form onSubmit={handleSignInSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@university.edu"
                  className="cems-input"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium">Password</label>
                  <button
                    type="button"
                    onClick={() => setMode('forgot')}
                    className="text-xs text-[#1F4A38] dark:text-[#86C4A6] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="cems-input"
                />
              </div>
              {errorMsg && (
                <div className="rounded-xl border border-[#B9382C]/30 bg-[#FBECEB] dark:bg-[#2B1715] p-3 space-y-2">
                  <p className="text-xs text-[#B9382C] dark:text-[#E98A84] leading-relaxed">{errorMsg}</p>
                  {opNotAllowed && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleGoogleSignIn}
                        loading={busy}
                        icon={<ShieldCheck className="w-3.5 h-3.5" />}
                      >
                        Sign In with Google Instead
                      </Button>
                      <a
                        href="https://console.firebase.google.com/project/linear-raceway-cw1rw/authentication/providers"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-medium underline text-[#1F4A38] dark:text-[#86C4A6]"
                      >
                        Open Firebase Sign-in Providers
                      </a>
                    </div>
                  )}
                </div>
              )}
              <Button type="submit" loading={busy} className="w-full">
                Sign In to Workspace
              </Button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleResetSubmit} className="space-y-4">
              <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
                Enter your registered email to receive a password reset link.
              </p>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@university.edu"
                className="cems-input"
              />
              {errorMsg && <p className="text-xs text-[#B9382C] dark:text-[#E98A84]">{errorMsg}</p>}
              <div className="flex gap-2">
                <Button type="submit" loading={busy} className="flex-1" icon={<KeyRound className="w-4 h-4" />}>
                  Send Reset Link
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg('');
                    setOpNotAllowed(false);
                  }}
                >
                  Back
                </Button>
              </div>
            </form>
          )}

          {mode === 'register_institution' && (
            <form onSubmit={handleRegisterInstitution} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Institution Name</label>
                  <input
                    type="text"
                    required
                    value={institutionName}
                    onChange={(e) => setInstitutionName(e.target.value)}
                    placeholder="Graphic Era University"
                    className="cems-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Institution Type</label>
                  <select
                    value={institutionType}
                    onChange={(e) => setInstitutionType(e.target.value as InstitutionType)}
                    className="cems-input"
                  >
                    <option value="University">University</option>
                    <option value="College">College</option>
                    <option value="School">School</option>
                    <option value="Other Organization">Other Organization</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Contact Number</label>
                  <input
                    type="text"
                    required
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value)}
                    placeholder="+91-135-0000000"
                    className="cems-input"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Campus Address</label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Clement Town, Dehradun"
                    className="cems-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Head Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Dr. Ananya Verma"
                    className="cems-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Head Login Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="head@campus.edu"
                    className="cems-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Official Email (Optional)</label>
                  <input
                    type="email"
                    value={officialEmail}
                    onChange={(e) => setOfficialEmail(e.target.value)}
                    placeholder="office@campus.edu"
                    className="cems-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="cems-input"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Website (Optional)</label>
                  <input
                    type="url"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://campus.edu"
                    className="cems-input"
                  />
                </div>
              </div>
              {errorMsg && (
                <div className="rounded-xl border border-[#B9382C]/30 bg-[#FBECEB] dark:bg-[#2B1715] p-3 space-y-2">
                  <p className="text-xs text-[#B9382C] dark:text-[#E98A84] leading-relaxed">{errorMsg}</p>
                  {opNotAllowed && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleRegisterInstitutionWithGoogle}
                        loading={busy}
                        icon={<ShieldCheck className="w-3.5 h-3.5" />}
                      >
                        Save Details &amp; Register with Google
                      </Button>
                      <a
                        href="https://console.firebase.google.com/project/linear-raceway-cw1rw/authentication/providers"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-medium underline text-[#1F4A38] dark:text-[#86C4A6]"
                      >
                        Enable Email/Password in Firebase Console
                      </a>
                    </div>
                  )}
                </div>
              )}
              <div className="space-y-2.5">
                <Button type="submit" loading={busy} className="w-full" icon={<Building2 className="w-4 h-4" />}>
                  Register Institution &amp; Head Account
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  loading={busy}
                  onClick={handleRegisterInstitutionWithGoogle}
                  className="w-full"
                  icon={<ShieldCheck className="w-4 h-4 text-[#1F4A38] dark:text-[#86C4A6]" />}
                >
                  Register Above Details &amp; Mail with Google
                </Button>
              </div>
            </form>
          )}

          {mode === 'register_student' && (
            <form onSubmit={handleRegisterStudent} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Select Active Institution</label>
                  <select
                    value={selectedInstId}
                    onChange={(e) => setSelectedInstId(e.target.value)}
                    className="cems-input"
                  >
                    {institutions.length === 0 ? (
                      <option value="">No institutions registered yet</option>
                    ) : (
                      institutions.map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.name} ({inst.type})
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Or Institution Join Code</label>
                  <input
                    type="text"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value)}
                    placeholder="Optional Join Code (e.g. GRAP-4821)"
                    className="cems-input font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Aarav Sharma"
                    className="cems-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Student ID</label>
                  <input
                    type="text"
                    required
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="GEU-2026-108"
                    className="cems-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Department</label>
                  <input
                    type="text"
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Computer Science"
                    className="cems-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Course &amp; Year</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={course}
                      onChange={(e) => setCourse(e.target.value)}
                      placeholder="B.Tech"
                      className="cems-input"
                    />
                    <input
                      type="text"
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                      placeholder="3rd Year"
                      className="cems-input"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@campus.edu"
                    className="cems-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="cems-input"
                  />
                </div>
              </div>
              {errorMsg && (
                <div className="rounded-xl border border-[#B9382C]/30 bg-[#FBECEB] dark:bg-[#2B1715] p-3 space-y-2">
                  <p className="text-xs text-[#B9382C] dark:text-[#E98A84] leading-relaxed">{errorMsg}</p>
                  {opNotAllowed && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleRegisterStudentWithGoogle}
                        loading={busy}
                        icon={<ShieldCheck className="w-3.5 h-3.5" />}
                      >
                        Save Details &amp; Join with Google
                      </Button>
                      <a
                        href="https://console.firebase.google.com/project/linear-raceway-cw1rw/authentication/providers"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-medium underline text-[#1F4A38] dark:text-[#86C4A6]"
                      >
                        Enable Email/Password in Firebase Console
                      </a>
                    </div>
                  )}
                </div>
              )}
              <div className="space-y-2.5">
                <Button type="submit" loading={busy} className="w-full" icon={<Users className="w-4 h-4" />}>
                  Create Student Account
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  loading={busy}
                  onClick={handleRegisterStudentWithGoogle}
                  className="w-full"
                  icon={<ShieldCheck className="w-4 h-4 text-[#1F4A38] dark:text-[#86C4A6]" />}
                >
                  Join Using Details Above with Google
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
