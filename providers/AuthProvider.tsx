import { User as FirebaseUser, onAuthStateChanged } from 'firebase/auth';
import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AustangelUser, UserRole, ServiceType } from '@/models/user';
import { auth } from '@/services/firebase';
import { getUserProfile, updateUserPreferredService, waitForSignupProfileSetup } from '@/services/firestore/users';

type AuthStatus = 'idle' | 'loading' | 'authorized' | 'unauthorized' | 'profile-error';
const PROFILE_REQUEST_TIMEOUT_MS = 10_000;

function withTimeout<T>(operation: Promise<T>, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(message)), PROFILE_REQUEST_TIMEOUT_MS);
    operation.then(resolve, reject).finally(() => clearTimeout(timeout));
  });
}

interface AuthContextValue {
  status: AuthStatus;
  firebaseUser: FirebaseUser | null;
  profile: AustangelUser | null;
  role: UserRole | null;
  reloadProfile: () => Promise<void>;
  primaryService?: ServiceType;
  switchService: (service: ServiceType) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function useAuthContext(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuthContext must be used within AuthProvider');
  }
  return value;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<AustangelUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [primaryService, setPrimaryService] = useState<ServiceType>('school');
  const pendingServicePreference = useRef<ServiceType | null>(null);
  const serviceSwitchInFlight = useRef(false);
  const profileRequestId = useRef(0);

  const loadProfile = async (firebaseAccount: FirebaseUser) => {
    const requestId = ++profileRequestId.current;
    const isCurrentRequest = () =>
      profileRequestId.current === requestId && auth.currentUser?.uid === firebaseAccount.uid;
    setStatus('loading');
    try {
      await waitForSignupProfileSetup();
      if (!isCurrentRequest()) return;
      const userProfile = await withTimeout(
        getUserProfile(firebaseAccount.uid),
        'Profile request timed out'
      );
      if (!isCurrentRequest()) return;
      if (!userProfile) {
        throw new Error('Account profile not found.');
      }

      const service = pendingServicePreference.current ?? userProfile.preferredService ?? userProfile.primaryService ?? 'school';
      setProfile(userProfile);
      setPrimaryService(service);
      setStatus('authorized');
    } catch (error) {
      if (!isCurrentRequest()) return;
      console.warn('Could not load the account profile:', error);
      setProfile(null);
      setStatus('profile-error');
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setFirebaseUser(user);
        loadProfile(user).catch(() => {
          setProfile(null);
          setStatus('profile-error');
        });
      } else {
        profileRequestId.current += 1;
        pendingServicePreference.current = null;
        setFirebaseUser(null);
        setProfile(null);
        setStatus('unauthorized');
      }
    });

    return () => {
      profileRequestId.current += 1;
      unsubscribe();
    };
  }, []);

  const switchService = useCallback(async (service: ServiceType) => {
    if (serviceSwitchInFlight.current) {
      throw new Error('A service change is already in progress.');
    }
    serviceSwitchInFlight.current = true;
    try {
      const signedInUser = auth.currentUser;
      if (signedInUser) {
        const persistedService = profile?.preferredService ?? profile?.primaryService;
        if (persistedService !== service) {
          await withTimeout(
            updateUserPreferredService(signedInUser.uid, service),
            'Saving the service selection timed out.'
          );
        }
      }

      pendingServicePreference.current = service;
      setPrimaryService(service);
      setProfile((current) => current ? { ...current, preferredService: service } : current);
    } finally {
      serviceSwitchInFlight.current = false;
    }
  }, [profile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      firebaseUser,
      profile,
      role: profile?.role ?? null,
      primaryService,
      switchService,
      reloadProfile: async () => {
        if (firebaseUser) {
          await loadProfile(firebaseUser);
        }
      },
    }),
    [status, firebaseUser, profile, primaryService, switchService]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
