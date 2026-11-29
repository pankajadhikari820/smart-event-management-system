import React, { useState } from 'react';
import { MailCheck, RefreshCw } from 'lucide-react';
import { useAuth } from './AuthContext';
import { useToast } from '../../components/ToastContext';

interface EmailVerificationGateProps {
  userEmail: string;
  formatError: (err: unknown) => string;
}

export function EmailVerificationGate({
  userEmail,
  formatError,
}: EmailVerificationGateProps) {
  const { resendVerificationEmail, refreshVerificationState, logout } = useAuth();
  const { showToast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#111311] flex items-center justify-center p-4">
      <div className="cems-card max-w-md w-full p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#F3EFE9] dark:bg-[#202420] text-[#1F4A38] dark:text-[#3E8B6B]">
            <MailCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold">Verify Your Email</h1>
            <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">{userEmail}</p>
          </div>
        </div>

        <p className="text-sm text-[#5C615C] dark:text-[#A1A69F] leading-relaxed">
          A verification link was sent to your inbox. Open the link, then click Continue below to
          proceed with onboarding.
        </p>

        {errorText && (
          <p className="text-xs text-[#DC2626] bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-lg p-3">
            {errorText}
          </p>
        )}

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={async () => {
              setSubmitting(true);
              setErrorText(null);
              try {
                const verified = await refreshVerificationState();
                if (!verified) {
                  setErrorText('Email is still unverified. Click the link in your inbox first.');
                } else {
                  showToast('Email verified.', 'success');
                }
              } catch (err) {
                setErrorText(formatError(err));
              } finally {
                setSubmitting(false);
              }
            }}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] dark:hover:bg-[#4CA37E] text-white text-sm font-medium min-h-[44px]"
          >
            <RefreshCw className="w-4 h-4" />
            <span>I Verified My Email (Continue)</span>
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={async () => {
              setSubmitting(true);
              try {
                await resendVerificationEmail();
                showToast('Verification email resent.', 'info');
              } catch (err) {
                setErrorText(formatError(err));
              } finally {
                setSubmitting(false);
              }
            }}
            className="w-full px-4 py-2.5 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] text-sm font-medium hover:bg-[#F3EFE9] dark:hover:bg-[#202420] min-h-[44px]"
          >
            Resend Verification Email
          </button>

          <button
            type="button"
            onClick={() => void logout()}
            className="text-xs text-[#5C615C] hover:text-[#1C1E1C] dark:text-[#A1A69F] dark:hover:text-[#F2EFE9] py-2"
          >
            Use a different account
          </button>
        </div>
      </div>
    </div>
  );
}
