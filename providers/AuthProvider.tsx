import { User as FirebaseUser, onAuthStateChanged } from 'firebase/auth';
import { ReactNode, createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { AustangelUser, UserRole, ServiceType } from '@/models/user';
import { auth } from '@/services/firebase';
import { getUserProfile, updateUserPrimaryService, waitForSignupProfileSetup } from '@/services/firestore/users';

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
  switchService?: (service: ServiceType) => Promise<void>;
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
  const preferredService = useRef<ServiceType | null>(null);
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

      const service = preferredService.current ?? userProfile.primaryService ?? 'school';
      const activeProfile = { ...userProfile, primaryService: service };
      setProfile(activeProfile);
      setPrimaryService(service);
      if (userProfile.primaryService !== service) {
        void withTimeout(
          updateUserPrimaryService(userProfile.id, service),
          'Saving the service selection timed out.'
        ).catch((error) => {
          console.warn('Could not save the selected service:', error);
          Alert.alert('Service preference not saved', 'Your selection may not be remembered. Check your connection and try again.');
        });
      }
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
        preferredService.current = null;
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

  const switchService = async (service: ServiceType) => {
    if (profile && profile.primaryService !== service) {
      await withTimeout(updateUserPrimaryService(profile.id, service), 'Saving the service selection timed out.');
    }
    preferredService.current = service;
    setPrimaryService(service);
    if (profile) {
      const nextProfile = { ...profile, primaryService: service };
      setProfile(nextProfile);
    }
  };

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
    [status, firebaseUser, profile, primaryService]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
