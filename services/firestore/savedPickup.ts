import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';

import { db } from '@/services/firebase';

export type SavedPickupLocation = {
  latitude: number;
  longitude: number;
  address: string;
  updatedAt: number;
};

function savedPickupRef(uid: string) {
  return doc(db, 'users', uid, 'preferences', 'pickupLocation');
}

export async function getSavedPickupLocation(uid: string): Promise<SavedPickupLocation | null> {
  const snapshot = await getDoc(savedPickupRef(uid));
  if (!snapshot.exists()) return null;
  return snapshot.data() as SavedPickupLocation;
}

export async function savePickupLocation(
  uid: string,
  location: Omit<SavedPickupLocation, 'updatedAt'>
): Promise<void> {
  await setDoc(savedPickupRef(uid), { ...location, updatedAt: Date.now() });
}

export async function deleteSavedPickupLocation(uid: string): Promise<void> {
  await deleteDoc(savedPickupRef(uid));
}
