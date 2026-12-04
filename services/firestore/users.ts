import { doc, getDoc, runTransaction, setDoc, updateDoc } from 'firebase/firestore';

import { AustangelUser, ServiceType } from '@/models/user';
import { db } from '@/services/firebase';

const USERS_COLLECTION = 'users';

let pendingSignupProfile: Promise<void> | null = null;

export function beginSignupProfileSetup(): () => void {
  if (pendingSignupProfile) {
    throw new Error('A signup profile is already being created.');
  }

  let finish: () => void = () => {};
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  pendingSignupProfile = pending;

  return () => {
    if (pendingSignupProfile === pending) pendingSignupProfile = null;
    finish();
  };
}

export async function waitForSignupProfileSetup(): Promise<void> {
  await pendingSignupProfile;
}

export async function getUserProfile(uid: string): Promise<AustangelUser | null> {
  const ref = doc(db, USERS_COLLECTION, uid);
  const snapshot = await getDoc(ref);
  if (!snapshot.exists()) {
    return null;
  }

  const data = snapshot.data();
  return {
    id: snapshot.id,
    email: data.email ?? '',
    role: data.role,
    primaryService: data.primaryService,
    preferredService: data.preferredService,
    schoolRole: data.schoolRole,
    travelRole: data.travelRole,
    firstName: data.firstName,
    lastName: data.lastName,
    displayName: data.displayName,
    phoneNumber: data.phoneNumber,
    photoURL: data.photoURL,
    assignedBusId: data.assignedBusId,
    childIds: data.childIds,
    fleetId: data.fleetId,
    travelGroupIds: data.travelGroupIds,
    verificationStatus: data.verificationStatus,
    licenseNumber: data.licenseNumber,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  } as AustangelUser;
}

export async function upsertUserProfile(user: AustangelUser): Promise<void> {
  const ref = doc(db, USERS_COLLECTION, user.id);
  const userDoc = await getDoc(ref);

  const updateData = {
    email: user.email,
    role: user.role,
    primaryService: user.primaryService ?? 'school',
    preferredService: user.preferredService ?? user.primaryService ?? 'school',
    schoolRole: user.schoolRole ?? null,
    travelRole: user.travelRole ?? null,
    firstName: user.firstName ?? null,
    lastName: user.lastName ?? null,
    displayName: user.displayName,
    phoneNumber: user.phoneNumber ?? null,
    photoURL: user.photoURL ?? null,
    assignedBusId: user.assignedBusId ?? null,
    childIds: user.childIds ?? [],
    fleetId: user.fleetId ?? null,
    travelGroupIds: user.travelGroupIds ?? [],
    verificationStatus: user.verificationStatus ?? null,
    licenseNumber: user.licenseNumber ?? null,
    createdAt: user.createdAt ?? Date.now(),
    updatedAt: Date.now(),
  };

  if (userDoc.exists()) {
    // Document exists - use updateDoc to trigger 'update' rule
    await updateDoc(ref, updateData);
  } else {
    // Document doesn't exist - use setDoc to create it
    await setDoc(ref, { id: user.id, ...updateData });
  }
}

export async function updateUserDisplayName(uid: string, displayName: string): Promise<void> {
  const ref = doc(db, USERS_COLLECTION, uid);
  await updateDoc(ref, {
    displayName,
    updatedAt: Date.now(),
  });
}

export async function updateUserPreferredService(uid: string, preferredService: ServiceType): Promise<void> {
  const ref = doc(db, USERS_COLLECTION, uid);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) {
      const error = new Error('Account profile not found.') as Error & { code: string };
      error.code = 'account/profile-not-found';
      throw error;
    }

    const data = snapshot.data();
    const currentPreference = data.preferredService ?? data.primaryService ?? 'school';
    if (currentPreference === preferredService) return;

    transaction.update(ref, {
      preferredService,
      updatedAt: Date.now(),
    });
  });
}
