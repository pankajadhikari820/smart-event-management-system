import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../../lib/firebase';
import { apiGet } from '../../lib/api';
import { College, ServerSessionInfo, UserProfile, UserRole } from '../../lib/types';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  college: College | null;
  isPlatformAdmin: boolean;
  effectiveRole: UserRole | null;
  serverSession: ServerSessionInfo | null;
  authReady: boolean;
  emailVerified: boolean;
  needsOnboarding: boolean;
  legacyProfilePath: string | null;
  authError: string | null;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (fullName: string, email: string, password: string) => Promise<User>;
  resendVerificationEmail: () => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  refreshVerificationState: () => Promise<boolean>;
  logout: () => Promise<void>;
}

const VALID_COLLEGE_ROLES = new Set([
  'college_admin',
  'faculty_coordinator',
  'club_lead',
  'student',
]);

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [college, setCollege] = useState<College | null>(null);
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const [serverSession, setServerSession] = useState<ServerSessionInfo | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [legacyProfilePath, setLegacyProfilePath] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const syncServerAndAdminState = useCallback(async (user: User) => {
    try {
      const session = await apiGet<ServerSessionInfo>('/api/auth/session');
      setServerSession(session);
    } catch {
      setServerSession(null);
    }

    if (!user.emailVerified) {
      setIsPlatformAdmin(false);
      return;
    }

    try {
      const adminSnap = await getDoc(doc(db, 'platform_admins', user.uid));
      setIsPlatformAdmin(adminSnap.exists());
    } catch {
      setIsPlatformAdmin(false);
    }
  }, []);

  useEffect(() => {
    let unsubUser: (() => void) | null = null;
    let unsubCollege: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubUser) {
        unsubUser();
        unsubUser = null;
      }
      if (unsubCollege) {
        unsubCollege();
        unsubCollege = null;
      }

      setFirebaseUser(user);
      setEmailVerified(Boolean(user?.emailVerified));
      setLegacyProfilePath(null);
      setAuthError(null);

      if (!user) {
        setProfile(null);
        setCollege(null);
        setIsPlatformAdmin(false);
        setServerSession(null);
        setProfileLoaded(true);
        setAuthReady(true);
        return;
      }

      setProfileLoaded(false);
      await syncServerAndAdminState(user);

      unsubUser = onSnapshot(
        doc(db, 'users', user.uid),
        (snap) => {
          if (snap.exists()) {
            const raw = snap.data() as Partial<UserProfile> & { role?: string };
            const isValidPhase1Role =
              typeof raw.role === 'string' && VALID_COLLEGE_ROLES.has(raw.role);
            const hasInstitutionId =
              typeof raw.institutionId === 'string' && raw.institutionId.length > 0;

            if (!isValidPhase1Role || !hasInstitutionId) {
              setProfile(null);
              setCollege(null);
              setLegacyProfilePath(`users/${user.uid}`);
              setProfileLoaded(true);
              setAuthReady(true);
              return;
            }

            setLegacyProfilePath(null);
            const nextProfile = raw as UserProfile;
            setProfile(nextProfile);

            if (unsubCollege) {
              unsubCollege();
              unsubCollege = null;
            }
            unsubCollege = onSnapshot(
              doc(db, 'colleges', nextProfile.institutionId),
              (colSnap) => {
                if (colSnap.exists()) {
                  const colData = {
                    id: colSnap.id,
                    ...(colSnap.data() as Omit<College, 'id'>),
                  };
                  setCollege(colData);
                  if (!nextProfile.collegeAdminUid && colData.adminUid) {
                    setProfile((prev) =>
                      prev ? { ...prev, collegeAdminUid: colData.adminUid } : prev
                    );
                  }
                } else {
                  setCollege(null);
                  if (!nextProfile.collegeAdminUid) {
                    setLegacyProfilePath(`users/${user.uid}`);
                  }
                }
              },
              () => {
                setCollege(null);
              }
            );
          } else {
            setLegacyProfilePath(null);
            setProfile(null);
            setCollege(null);
          }
          setProfileLoaded(true);
          setAuthReady(true);
        },
        (err) => {
          setProfile(null);
          setCollege(null);
          setProfileLoaded(true);
          setAuthReady(true);
          if (user.emailVerified) {
            try {
              handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
            } catch (wrapped) {
              setAuthError(wrapped instanceof Error ? wrapped.message : 'Unable to load profile');
            }
          }
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubUser) unsubUser();
      if (unsubCollege) unsubCollege();
    };
  }, [syncServerAndAdminState]);

  const loginWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const loginWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const registerWithEmail = async (fullName: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, { displayName: fullName.trim() });
    await sendEmailVerification(cred.user);
    return cred.user;
  };

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) throw new Error('No signed-in user found.');
    await sendEmailVerification(auth.currentUser);
  };

  const sendResetEmail = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const refreshVerificationState = async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    await current.reload();
    await current.getIdToken(true);
    setEmailVerified(current.emailVerified);
    await syncServerAndAdminState(current);
    return current.emailVerified;
  };

  const logout = async () => {
    await signOut(auth);
  };

  const effectiveRole: UserRole | null = isPlatformAdmin
    ? 'platform_admin'
    : profile?.role || null;

  const needsOnboarding =
    Boolean(firebaseUser) &&
    emailVerified &&
    authReady &&
    profileLoaded &&
    !profile &&
    !legacyProfilePath &&
    !isPlatformAdmin;

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        college,
        isPlatformAdmin,
        effectiveRole,
        serverSession,
        authReady: authReady && profileLoaded,
        emailVerified,
        needsOnboarding,
        legacyProfilePath,
        authError,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        resendVerificationEmail,
        sendResetEmail,
        refreshVerificationState,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
