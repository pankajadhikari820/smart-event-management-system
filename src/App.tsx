import React, { useEffect, useState } from 'react';
import { ThemeProvider } from './components/ThemeContext';
import { ToastProvider } from './components/ToastContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PublicLanding } from './components/PublicLanding';
import { AuthProvider, useAuth } from './features/auth/AuthContext';
import { AuthIntent, AuthPage } from './features/auth/AuthPage';
import { OnboardingScreen } from './features/onboarding/OnboardingScreen';
import { PlatformAdminHome } from './features/admin/PlatformAdminHome';
import { CollegeAdminHome } from './features/college/CollegeAdminHome';
import { RoleHomeViews } from './features/workspace/RoleHomeViews';
import { PublicVerifyPage } from './features/certificates/PublicVerifyPage';

type Screen = 'landing' | 'auth' | 'workspace' | 'verify';

function getInitialVerifyParam(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    return (params.get('verify') || '').trim();
  } catch {
    return '';
  }
}

function AppRoot() {
  const {
    firebaseUser,
    profile,
    college,
    isPlatformAdmin,
    authReady,
    emailVerified,
    needsOnboarding,
    legacyProfilePath,
    authError,
    logout,
  } = useAuth();

  const initialVerifyCode = getInitialVerifyParam();
  const [verifyCode, setVerifyCode] = useState(initialVerifyCode);
  const [screen, setScreen] = useState<Screen>(initialVerifyCode ? 'verify' : 'landing');
  const [authIntent, setAuthIntent] = useState<AuthIntent>('signin');

  useEffect(() => {
    if (!authReady) return;
    if (firebaseUser && screen === 'auth') {
      setScreen('workspace');
    } else if (!firebaseUser && screen === 'workspace') {
      setScreen('landing');
    }
  }, [authReady, firebaseUser, screen]);

  const openPublicVerify = (code = '') => {
    setVerifyCode(code);
    setScreen('verify');
  };

  if (screen === 'verify') {
    return (
      <PublicVerifyPage
        initialCode={verifyCode}
        onBack={() =>
          setScreen(
            firebaseUser && emailVerified && (profile || isPlatformAdmin)
              ? 'workspace'
              : 'landing'
          )
        }
      />
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#111311] flex items-center justify-center p-6">
        <p className="text-sm text-[#5C615C] dark:text-[#A1A69F]">Loading CEMS...</p>
      </div>
    );
  }

  if (firebaseUser && !emailVerified) {
    return <AuthPage initialIntent={authIntent} onBack={() => setScreen('landing')} />;
  }

  if (firebaseUser && authError) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#111311] flex items-center justify-center p-6">
        <div className="cems-card max-w-md w-full p-6 space-y-4">
          <h1 className="text-base font-semibold">Unable to Load Workspace</h1>
          <p className="text-xs text-[#DC2626] break-words">{authError}</p>
          <button
            type="button"
            onClick={() => void logout()}
            className="px-4 py-2 rounded-lg bg-[#1F4A38] text-white text-xs font-medium"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (firebaseUser && legacyProfilePath && !isPlatformAdmin) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#111311] flex items-center justify-center p-6">
        <div className="cems-card max-w-lg w-full p-6 space-y-4">
          <h1 className="text-base font-semibold">Pre-Rebuild Profile Found</h1>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] leading-relaxed">
            Your account still has an older <code className="font-mono">{legacyProfilePath}</code>{' '}
            document in Firestore without a matching <code className="font-mono">colleges</code>{' '}
            record and <code className="font-mono">collegeAdminUid</code>. Delete that document
            from Firebase Console, then reload to complete onboarding.
          </p>
          <button
            type="button"
            onClick={() => void logout()}
            className="px-4 py-2 rounded-lg bg-[#1F4A38] text-white text-xs font-medium"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (screen === 'auth' && !firebaseUser) {
    return <AuthPage initialIntent={authIntent} onBack={() => setScreen('landing')} />;
  }

  if (firebaseUser && needsOnboarding) {
    return <OnboardingScreen />;
  }

  if (screen === 'workspace' && firebaseUser && emailVerified) {
    if (isPlatformAdmin) {
      return (
        <PlatformAdminHome
          uid={firebaseUser.uid}
          userName={firebaseUser.displayName || 'Platform Admin'}
          userEmail={firebaseUser.email || ''}
          onGoHome={() => setScreen('landing')}
          onLogout={logout}
        />
      );
    }

    if (profile?.role === 'college_admin') {
      return (
        <CollegeAdminHome
          profile={profile}
          college={college}
          onGoHome={() => setScreen('landing')}
          onOpenPublicVerify={(code) => openPublicVerify(code)}
          onLogout={logout}
        />
      );
    }

    if (profile) {
      return (
        <RoleHomeViews
          profile={profile}
          college={college}
          onGoHome={() => setScreen('landing')}
          onOpenPublicVerify={(code) => openPublicVerify(code)}
          onLogout={logout}
        />
      );
    }
  }

  return (
    <PublicLanding
      isAuthenticated={Boolean(firebaseUser && emailVerified && (profile || isPlatformAdmin))}
      onGoWorkspace={() => setScreen('workspace')}
      onGoVerify={() => openPublicVerify('')}
      onGoAuth={(intent) => {
        setAuthIntent(intent);
        setScreen('auth');
      }}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <AppRoot />
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
