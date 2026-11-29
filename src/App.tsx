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

type Screen = 'landing' | 'auth' | 'workspace';

function AppRoot() {
  const {
    firebaseUser,
    profile,
    college,
    isPlatformAdmin,
    authReady,
    emailVerified,
    needsOnboarding,
    authError,
    logout,
  } = useAuth();

  const [screen, setScreen] = useState<Screen>('landing');
  const [authIntent, setAuthIntent] = useState<AuthIntent>('signin');

  useEffect(() => {
    if (!authReady) return;
    if (firebaseUser && screen === 'auth') {
      setScreen('workspace');
    } else if (!firebaseUser && screen === 'workspace') {
      setScreen('landing');
    }
  }, [authReady, firebaseUser, screen]);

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
          onLogout={logout}
        />
      );
    }
  }

  return (
    <PublicLanding
      isAuthenticated={Boolean(firebaseUser && emailVerified && (profile || isPlatformAdmin))}
      onGoWorkspace={() => setScreen('workspace')}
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
