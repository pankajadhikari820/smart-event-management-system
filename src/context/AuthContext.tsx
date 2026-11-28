import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  ClubMember,
  FIELD_LIMITS,
  Institution,
  InstitutionType,
  NotificationPrefs,
  UserProfile,
  UserRole,
} from '../types';

export interface InstitutionSignupPayload {
  mode: 'institution_head';
  institutionName: string;
  institutionType: InstitutionType;
  officialEmail?: string;
  contactNumber: string;
  address: string;
  website?: string;
  logoUrl?: string;
  fullName: string;
}

export interface StudentSignupPayload {
  mode: 'student';
  institutionId: string;
  institutionName: string;
  institutionOwnerUid: string;
  fullName: string;
  studentId?: string;
  department?: string;
  course?: string;
  year?: string;
}

export type OnboardingPayload = InstitutionSignupPayload | StudentSignupPayload;

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  institution: Institution | null;
  clubMemberships: ClubMember[];
  pendingClubInvitations: ClubMember[];
  needsOnboarding: boolean;
  authInitError: string | null;
  loading: boolean;
  authReady: boolean;
  isEmailVerified: boolean;
  isPlatformAdmin: boolean;
  isPlatformAdminLoaded?: boolean;
  isInstitutionHead: boolean;
  signInWithGoogle: (pendingOnboarding?: OnboardingPayload) => Promise<{ needsOnboarding: boolean }>;
  signUpWithEmail: (email: string, password: string, onboarding: OnboardingPayload) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  completeOnboarding: (onboarding: OnboardingPayload) => Promise<void>;
  retryInitProfile: () => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  changePassword: (newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
  updateOwnProfile: (updates: {
    fullName?: string;
    studentId?: string;
    department?: string;
    course?: string;
    year?: string;
    profileImage?: string;
    notificationPrefs?: NotificationPrefs;
  }) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const PENDING_ONBOARDING_KEY = 'cems_pending_onboarding_v2';

function clampStr(value: string | undefined, maxLen: number): string {
  return (value || '').trim().slice(0, maxLen);
}

function ensureMinStr(value: string | undefined, minLen: number, maxLen: number, fallback: string): string {
  const cleaned = clampStr(value, maxLen);
  return cleaned.length >= minLen ? cleaned : fallback;
}

function generateInstitutionId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  const rand = Math.random().toString(36).slice(2, 7);
  return `inst_${slug || 'campus'}_${rand}`;
}

function generateJoinCode(name: string): string {
  const prefix = name
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 4) || 'CEMS';
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${num}`;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [, setAuthTick] = useState(0);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [institution, setInstitution] = useState<Institution | null>(null);
  const [clubMemberships, setClubMemberships] = useState<ClubMember[]>([]);
  const [pendingClubInvitations, setPendingClubInvitations] = useState<ClubMember[]>([]);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [authInitError, setAuthInitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [authReady, setAuthReady] = useState(false);
  const initInFlightRef = useRef<Map<string, Promise<boolean>>>(new Map());

  const unsubProfileRef = useRef<(() => void) | null>(null);
  const unsubInstitutionRef = useRef<(() => void) | null>(null);
  const unsubMembershipsRef = useRef<(() => void) | null>(null);
  const activeListenerUidRef = useRef<string | null>(null);

  const clearRealtimeListeners = useCallback(() => {
    if (unsubProfileRef.current) unsubProfileRef.current();
    if (unsubInstitutionRef.current) unsubInstitutionRef.current();
    if (unsubMembershipsRef.current) unsubMembershipsRef.current();
    unsubProfileRef.current = null;
    unsubInstitutionRef.current = null;
    unsubMembershipsRef.current = null;
    activeListenerUidRef.current = null;
  }, []);

  const commitOnboardingToFirestore = useCallback(
    async (user: User, payload: OnboardingPayload) => {
      if (!user.emailVerified) return;
      const batch = writeBatch(db);
      const userRef = doc(db, 'users', user.uid);
      const pubRef = doc(db, 'public_profiles', user.uid);
      const safePhoto = clampStr(user.photoURL || '', 500);
      const safeEmail = ensureMinStr(user.email || '', 3, FIELD_LIMITS.EMAIL_MAX, 'member@campus.edu');
      const defaultPrefs: NotificationPrefs = {
        eventAnnouncements: true,
        attendanceAlerts: true,
        certificateAlerts: true,
        clubInvitations: true,
      };

      if (payload.mode === 'institution_head') {
        const instId = generateInstitutionId(payload.institutionName);
        const instRef = doc(db, 'institutions', instId);
        const safeInstName = ensureMinStr(payload.institutionName, 2, FIELD_LIMITS.INST_NAME_MAX, 'Campus Institution');
        const safeOwnerName = ensureMinStr(payload.fullName || user.displayName || '', 2, FIELD_LIMITS.NAME_MAX, 'Institution Head');
        const safeOfficialEmail = ensureMinStr(payload.officialEmail || safeEmail, 3, FIELD_LIMITS.EMAIL_MAX, safeEmail);
        const safeContact = ensureMinStr(payload.contactNumber, 3, 40, 'Not provided');
        const safeAddress = ensureMinStr(payload.address, 3, 300, 'Campus Main Address');
        const joinCode = generateJoinCode(safeInstName);

        batch.set(instRef, {
          name: safeInstName,
          type: payload.institutionType,
          officialEmail: safeOfficialEmail,
          contactNumber: safeContact,
          address: safeAddress,
          website: clampStr(payload.website, 250),
          logoUrl: clampStr(payload.logoUrl, 500),
          academicYear: '2026-2027',
          joinCode,
          ownerUid: user.uid,
          ownerName: safeOwnerName,
          status: 'active',
          policies: {
            requireClubApproval: true,
            requireEventApproval: true,
            practiceMinPercent: 75,
            requireEventDayPresent: true,
            certificateTagline: 'For exemplary participation and verified attendance compliance.',
          },
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const baseProfile = {
          uid: user.uid,
          fullName: safeOwnerName,
          institutionId: instId,
          institutionName: safeInstName,
          institutionOwnerUid: user.uid,
          studentId: 'HEAD-01',
          department: 'Administration',
          course: 'Leadership',
          year: '2026-2027',
          role: 'Institution Head' as UserRole,
          profileImage: safePhoto,
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        batch.set(userRef, {
          ...baseProfile,
          email: safeEmail,
          notificationPrefs: defaultPrefs,
        });
        batch.set(pubRef, baseProfile);
      } else {
        const safeName = ensureMinStr(payload.fullName || user.displayName || '', 2, FIELD_LIMITS.NAME_MAX, 'Student Member');
        const baseProfile = {
          uid: user.uid,
          fullName: safeName,
          institutionId: payload.institutionId,
          institutionName: clampStr(payload.institutionName, FIELD_LIMITS.INST_NAME_MAX),
          institutionOwnerUid: payload.institutionOwnerUid,
          studentId: clampStr(payload.studentId, FIELD_LIMITS.ROLL_MAX),
          department: clampStr(payload.department, FIELD_LIMITS.DEPT_MAX),
          course: clampStr(payload.course, FIELD_LIMITS.DEPT_MAX),
          year: clampStr(payload.year, 20),
          role: 'Student' as UserRole,
          profileImage: safePhoto,
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        batch.set(userRef, {
          ...baseProfile,
          email: safeEmail,
          notificationPrefs: defaultPrefs,
        });
        batch.set(pubRef, baseProfile);
      }

      if (user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
        batch.set(doc(db, 'admins', user.uid), {
          uid: user.uid,
          email: safeEmail,
          grantedBy: 'system_bootstrap',
          createdAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
        setAuthInitError(null);
        setNeedsOnboarding(false);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      }
    },
    []
  );

  const checkOrInitUserProfile = useCallback(
    async (user: User): Promise<boolean> => {
      if (!user.emailVerified) return false;
      const existingPromise = initInFlightRef.current.get(user.uid);
      if (existingPromise) return existingPromise;

      const task = (async (): Promise<boolean> => {
        setAuthInitError(null);
        const userSnap = await getDoc(doc(db, 'users', user.uid));
        if (userSnap.exists()) {
          const data = userSnap.data() as Record<string, unknown>;
          if (!data.email && user.email) {
            updateDoc(doc(db, 'users', user.uid), {
              email: clampStr(user.email, FIELD_LIMITS.EMAIL_MAX),
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
          if (user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
            getDoc(doc(db, 'admins', user.uid))
              .then((adminSnap) => {
                if (adminSnap.exists() && !(adminSnap.data() as Record<string, unknown>).email && user.email) {
                  return updateDoc(doc(db, 'admins', user.uid), {
                    email: clampStr(user.email, FIELD_LIMITS.EMAIL_MAX),
                  });
                }
              })
              .catch(() => {});
          }
          setNeedsOnboarding(false);
          return false;
        }

        // Check pending onboarding saved during email or Google signup
        let pending: OnboardingPayload | null = null;
        try {
          const raw = sessionStorage.getItem(PENDING_ONBOARDING_KEY);
          if (raw) {
            pending = JSON.parse(raw) as OnboardingPayload;
            sessionStorage.removeItem(PENDING_ONBOARDING_KEY);
          }
        } catch {
          // ignore storage errors
        }

        if (pending) {
          await commitOnboardingToFirestore(user, pending);
          return false;
        }

        // Bootstrap platform admin convenience: initialize default university workspace if none exists
        if (user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
          await commitOnboardingToFirestore(user, {
            mode: 'institution_head',
            institutionName: 'Graphic Era University',
            institutionType: 'University',
            officialEmail: user.email || BOOTSTRAP_ADMIN_EMAIL,
            contactNumber: '+91-135-2642727',
            address: 'Clement Town, Dehradun, Uttarakhand',
            website: 'https://geu.ac.in',
            logoUrl: '/src/assets/images/campus_crest_emblem_1795786385799.jpg',
            fullName: user.displayName || 'Institution Head',
          });
          return false;
        }

        setNeedsOnboarding(true);
        return true;
      })();

      initInFlightRef.current.set(user.uid, task);
      try {
        return await task;
      } finally {
        initInFlightRef.current.delete(user.uid);
      }
    },
    [commitOnboardingToFirestore]
  );

  const subscribeUserRealtime = useCallback(
    (user: User) => {
      if (!user.emailVerified) return;
      if (activeListenerUidRef.current === user.uid && unsubProfileRef.current) return;

      clearRealtimeListeners();
      activeListenerUidRef.current = user.uid;

      unsubProfileRef.current = onSnapshot(
        doc(db, 'users', user.uid),
        (snap) => {
          if (snap.exists()) {
            const p = snap.data() as UserProfile;
            setProfile(p);
            setNeedsOnboarding(false);
            setAuthInitError(null);

            if (unsubInstitutionRef.current) unsubInstitutionRef.current();
            if (p.institutionId) {
              unsubInstitutionRef.current = onSnapshot(
                doc(db, 'institutions', p.institutionId),
                (instSnap) => {
                  if (instSnap.exists()) {
                    const rawInst = instSnap.data() as Record<string, unknown>;
                    if (!rawInst.officialEmail && rawInst.ownerUid === user.uid && user.email) {
                      updateDoc(doc(db, 'institutions', instSnap.id), {
                        officialEmail: clampStr(user.email, FIELD_LIMITS.EMAIL_MAX),
                        updatedAt: serverTimestamp(),
                      }).catch(() => {});
                    }
                    setInstitution({ id: instSnap.id, ...(rawInst as Omit<Institution, 'id'>) });
                  }
                },
                (err) => {
                  console.error('Institution listener note:', err);
                }
              );
            }
          } else {
            setProfile(null);
            if (!initInFlightRef.current.has(user.uid)) {
              setNeedsOnboarding(true);
            }
          }
          setLoading(false);
          setAuthReady(true);
        },
        (err) => {
          console.error('User profile listener error:', err);
          setAuthInitError(err instanceof Error ? err.message : 'Unable to load user profile.');
          setLoading(false);
          setAuthReady(true);
        }
      );

      const membershipQuery = query(
        collection(db, 'club_members'),
        where('userId', '==', user.uid)
      );
      unsubMembershipsRef.current = onSnapshot(
        membershipQuery,
        (snap) => {
          const all = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClubMember, 'id'>) }));
          setClubMemberships(all.filter((m) => m.membershipStatus === 'active'));
          setPendingClubInvitations(all.filter((m) => m.membershipStatus === 'invited'));
        },
        (err) => {
          console.error('Membership listener note:', err);
        }
      );
    },
    [clearRealtimeListeners]
  );

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      clearRealtimeListeners();
      setFirebaseUser(user);
      setAuthTick((t) => t + 1);

      if (!user) {
        setProfile(null);
        setInstitution(null);
        setClubMemberships([]);
        setPendingClubInvitations([]);
        setNeedsOnboarding(false);
        setAuthInitError(null);
        setLoading(false);
        setAuthReady(true);
        return;
      }

      if (!user.emailVerified) {
        setProfile(null);
        setInstitution(null);
        setNeedsOnboarding(false);
        setAuthInitError(null);
        setLoading(false);
        setAuthReady(true);
        return;
      }

      try {
        await checkOrInitUserProfile(user);
      } catch (err) {
        console.error('Onboarding check note:', err);
        setAuthInitError(err instanceof Error ? err.message : 'Profile initialization failed.');
        setNeedsOnboarding(true);
      }

      subscribeUserRealtime(user);
    });

    return () => {
      unsubAuth();
      clearRealtimeListeners();
    };
  }, [checkOrInitUserProfile, clearRealtimeListeners, subscribeUserRealtime]);

  const signInWithGoogle = async (pendingOnboarding?: OnboardingPayload) => {
    if (pendingOnboarding && typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(PENDING_ONBOARDING_KEY, JSON.stringify(pendingOnboarding));
      } catch {
        // ignore
      }
    }
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      setFirebaseUser(cred.user);
      setAuthTick((t) => t + 1);
      const needOnboard = await checkOrInitUserProfile(cred.user);
      subscribeUserRealtime(cred.user);
      return { needsOnboarding: needOnboard };
    } catch (err) {
      if (pendingOnboarding && typeof window !== 'undefined') {
        try {
          sessionStorage.removeItem(PENDING_ONBOARDING_KEY);
        } catch {
          // ignore
        }
      }
      throw err;
    }
  };

  const signUpWithEmail = async (email: string, password: string, onboarding: OnboardingPayload) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, {
      displayName: clampStr(onboarding.fullName, FIELD_LIMITS.NAME_MAX),
    });
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(PENDING_ONBOARDING_KEY, JSON.stringify(onboarding));
      } catch {
        // ignore
      }
    }
    await sendEmailVerification(cred.user);
  };

  const signInWithEmail = async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    setFirebaseUser(cred.user);
    setAuthTick((t) => t + 1);
    if (cred.user.emailVerified) {
      await checkOrInitUserProfile(cred.user);
      subscribeUserRealtime(cred.user);
    }
  };

  const completeOnboarding = async (onboarding: OnboardingPayload) => {
    if (!auth.currentUser) throw new Error('Please sign in first.');
    await commitOnboardingToFirestore(auth.currentUser, onboarding);
    subscribeUserRealtime(auth.currentUser);
  };

  const retryInitProfile = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    setFirebaseUser(auth.currentUser);
    setAuthTick((t) => t + 1);
    if (auth.currentUser.emailVerified) {
      await checkOrInitUserProfile(auth.currentUser);
      subscribeUserRealtime(auth.currentUser);
    }
  };

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) throw new Error('No signed-in user found.');
    await sendEmailVerification(auth.currentUser);
  };

  const requestPasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const changePassword = async (newPassword: string) => {
    if (!auth.currentUser) throw new Error('Not signed in.');
    await updatePassword(auth.currentUser, newPassword);
  };

  const logout = async () => {
    clearRealtimeListeners();
    await signOut(auth);
  };

  const refreshUser = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    setFirebaseUser(auth.currentUser);
    setAuthTick((t) => t + 1);
    if (auth.currentUser.emailVerified) {
      try {
        await checkOrInitUserProfile(auth.currentUser);
      } catch (err) {
        setAuthInitError(err instanceof Error ? err.message : 'Profile initialization failed.');
        setNeedsOnboarding(true);
      }
      subscribeUserRealtime(auth.currentUser);
    }
  };

  const updateOwnProfile = async (updates: {
    fullName?: string;
    studentId?: string;
    department?: string;
    course?: string;
    year?: string;
    profileImage?: string;
    notificationPrefs?: NotificationPrefs;
  }) => {
    if (!firebaseUser || !profile) throw new Error('Authentication required.');
    const publicPayload: Record<string, unknown> = {
      fullName: clampStr(updates.fullName ?? profile.fullName, FIELD_LIMITS.NAME_MAX),
      studentId: clampStr(updates.studentId ?? profile.studentId, FIELD_LIMITS.ROLL_MAX),
      department: clampStr(updates.department ?? profile.department, FIELD_LIMITS.DEPT_MAX),
      course: clampStr(updates.course ?? profile.course, FIELD_LIMITS.DEPT_MAX),
      year: clampStr(updates.year ?? profile.year, 20),
      profileImage: clampStr(updates.profileImage ?? profile.profileImage, 500),
      updatedAt: serverTimestamp(),
    };
    const privatePayload: Record<string, unknown> = {
      ...publicPayload,
      email: clampStr(profile.email || firebaseUser.email || '', FIELD_LIMITS.EMAIL_MAX) || 'member@campus.edu',
      notificationPrefs: updates.notificationPrefs ?? profile.notificationPrefs ?? {
        eventAnnouncements: true,
        attendanceAlerts: true,
        certificateAlerts: true,
        clubInvitations: true,
      },
    };

    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), privatePayload);
      await updateDoc(doc(db, 'public_profiles', firebaseUser.uid), publicPayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
    }
  };

  const isPlatformAdmin =
    Boolean(firebaseUser?.emailVerified) &&
    (profile?.role === 'Platform Admin' ||
      firebaseUser?.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase());

  const isInstitutionHead =
    Boolean(firebaseUser?.emailVerified) &&
    (profile?.role === 'Institution Head' ||
      (Boolean(institution) && institution?.ownerUid === firebaseUser?.uid) ||
      isPlatformAdmin);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        institution,
        clubMemberships,
        pendingClubInvitations,
        needsOnboarding,
        authInitError,
        loading,
        authReady,
        isEmailVerified: Boolean(firebaseUser?.emailVerified),
        isPlatformAdmin,
        isInstitutionHead,
        signInWithGoogle,
        signUpWithEmail,
        signInWithEmail,
        completeOnboarding,
        retryInitProfile,
        resendVerificationEmail,
        requestPasswordReset,
        changePassword,
        logout,
        updateOwnProfile,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
