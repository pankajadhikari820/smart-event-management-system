import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from './AuthContext';
import { useToast } from '../../components/ToastContext';
import { EmailVerificationGate } from './EmailVerificationGate';

export type AuthIntent = 'signin' | 'join' | 'register_college';

interface AuthPageProps {
  initialIntent: AuthIntent;
  onBack: () => void;
}

const DRAFT_INTENT_KEY = 'cems_onboarding_intent';

function formatAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is disabled in Firebase Console. Use "Continue with Google" or enable Email/Password under Authentication → Sign-in method.';
  }
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
    return 'Invalid email or password.';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Switch to Sign In.';
  }
  if (msg.includes('auth/weak-password')) {
    return 'Password must be at least 6 characters.';
  }
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in popup was closed before completing.';
  }
  return msg;
}

export function savePendingOnboardingIntent(intent: AuthIntent, joinCode?: string): void {
  try {
    sessionStorage.setItem(DRAFT_INTENT_KEY, JSON.stringify({ intent, joinCode: joinCode || '' }));
  } catch {
    // Ignore storage error
  }
}

export function consumePendingOnboardingIntent(): { intent: AuthIntent; joinCode: string } | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_INTENT_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(DRAFT_INTENT_KEY);
    return JSON.parse(raw) as { intent: AuthIntent; joinCode: string };
  } catch {
    return null;
  }
}

export function AuthPage({ initialIntent, onBack }: AuthPageProps) {
  const {
    firebaseUser,
    emailVerified,
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    sendResetEmail,
  } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>(
    initialIntent === 'signin' ? 'signin' : 'signup'
  );
  const [signupIntent, setSignupIntent] = useState<'join' | 'register_college'>(
    initialIntent === 'register_college' ? 'register_college' : 'join'
  );
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  if (firebaseUser && !emailVerified) {
    return (
      <EmailVerificationGate
        userEmail={firebaseUser.email || ''}
        formatError={formatAuthError}
      />
    );
  }

  const handleGoogle = async () => {
    setSubmitting(true);
    setErrorText(null);
    if (mode === 'signup') {
      savePendingOnboardingIntent(signupIntent, joinCode);
    } else if (initialIntent !== 'signin') {
      savePendingOnboardingIntent(initialIntent);
    }
    try {
      await loginWithGoogle();
    } catch (err) {
      setErrorText(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorText(null);
    try {
      if (mode === 'signin') {
        await loginWithEmail(email, password);
      } else if (mode === 'signup') {
        if (fullName.trim().length < 2) {
          throw new Error('Please enter your full name (at least 2 characters).');
        }
        savePendingOnboardingIntent(signupIntent, joinCode);
        await registerWithEmail(fullName, email, password);
        showToast('Account created. Check your inbox to verify your email.', 'info');
      } else {
        await sendResetEmail(email);
        showToast('Password reset email sent if the account exists.', 'success');
        setMode('signin');
      }
    } catch (err) {
      setErrorText(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#111311] flex flex-col justify-center p-4 sm:p-6">
      <div className="max-w-md w-full mx-auto space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5C615C] hover:text-[#1C1E1C] dark:text-[#A1A69F] dark:hover:text-[#F2EFE9] min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>

        <div className="cems-card p-6 sm:p-8 space-y-6">
          <div className="space-y-1">
            <h1 className="text-xl font-bold tracking-tight">
              {mode === 'signin'
                ? 'Sign In to CEMS'
                : mode === 'signup'
                ? 'Create CEMS Account'
                : 'Reset Password'}
            </h1>
            <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
              Campus Event &amp; Club Management System
            </p>
          </div>

          {mode !== 'reset' && (
            <>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F3EFE9] dark:bg-[#202420]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorText(null);
                  }}
                  className={`py-2 text-xs font-medium rounded-md transition-colors ${
                    mode === 'signin'
                      ? 'bg-white dark:bg-[#181B18] text-[#1C1E1C] dark:text-[#F2EFE9] shadow-sm'
                      : 'text-[#5C615C] dark:text-[#A1A69F]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setErrorText(null);
                  }}
                  className={`py-2 text-xs font-medium rounded-md transition-colors ${
                    mode === 'signup'
                      ? 'bg-white dark:bg-[#181B18] text-[#1C1E1C] dark:text-[#F2EFE9] shadow-sm'
                      : 'text-[#5C615C] dark:text-[#A1A69F]'
                  }`}
                >
                  Register
                </button>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleGoogle()}
                className="w-full px-4 py-2.5 rounded-lg border border-[#D3CCC0] dark:border-[#394039] bg-white dark:bg-[#181B18] hover:bg-[#F3EFE9] dark:hover:bg-[#202420] text-sm font-medium transition-colors min-h-[44px]"
              >
                Continue with Google
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#E5E0D8] dark:border-[#2A2F2A]" />
                <span className="px-3 text-xs text-[#5C615C] dark:text-[#A1A69F]">or with email</span>
                <div className="flex-grow border-t border-[#E5E0D8] dark:border-[#2A2F2A]" />
              </div>
            </>
          )}

          {errorText && (
            <div className="text-xs text-[#DC2626] bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-lg p-3 leading-relaxed">
              {errorText}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F3EFE9] dark:bg-[#202420]">
                  <button
                    type="button"
                    onClick={() => setSignupIntent('join')}
                    className={`py-1.5 text-xs font-medium rounded-md ${
                      signupIntent === 'join'
                        ? 'bg-white dark:bg-[#181B18] text-[#1C1E1C] dark:text-[#F2EFE9] shadow-sm'
                        : 'text-[#5C615C] dark:text-[#A1A69F]'
                    }`}
                  >
                    Join College
                  </button>
                  <button
                    type="button"
                    onClick={() => setSignupIntent('register_college')}
                    className={`py-1.5 text-xs font-medium rounded-md ${
                      signupIntent === 'register_college'
                        ? 'bg-white dark:bg-[#181B18] text-[#1C1E1C] dark:text-[#F2EFE9] shadow-sm'
                        : 'text-[#5C615C] dark:text-[#A1A69F]'
                    }`}
                  >
                    New College
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ananya Sharma"
                    className="cems-input"
                  />
                </div>

                {signupIntent === 'join' && (
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      College Code (optional now, required after verification)
                    </label>
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="e.g. GEU-2026"
                      className="cems-input font-mono uppercase"
                    />
                  </div>
                )}
              </>
            )}

            <div>
              <label className="block text-xs font-medium mb-1">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@college.edu"
                className="cems-input"
              />
            </div>

            {mode !== 'reset' && (
              <div>
                <label className="block text-xs font-medium mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="cems-input"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full px-4 py-2.5 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] dark:hover:bg-[#4CA37E] text-white text-sm font-medium transition-colors min-h-[44px]"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'signin'
                ? 'Sign In'
                : mode === 'signup'
                ? 'Create Account & Verify Email'
                : 'Send Reset Link'}
            </button>
          </form>

          <div className="text-center">
            {mode === 'signin' ? (
              <button
                type="button"
                onClick={() => setMode('reset')}
                className="text-xs text-[#5C615C] hover:text-[#1C1E1C] dark:text-[#A1A69F] dark:hover:text-[#F2EFE9]"
              >
                Forgot password?
              </button>
            ) : (
              mode === 'reset' && (
                <button
                  type="button"
                  onClick={() => setMode('signin')}
                  className="text-xs text-[#5C615C] hover:text-[#1C1E1C] dark:text-[#A1A69F] dark:hover:text-[#F2EFE9]"
                >
                  Back to Sign In
                </button>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
