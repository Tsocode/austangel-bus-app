import AsyncStorage from '@react-native-async-storage/async-storage';
import { signOut } from 'firebase/auth';

import { auth } from '@/services/firebase';

export async function finishDeletedAccountSession(uid: string): Promise<boolean> {
  let cleanupFailed = false;
  try {
    await AsyncStorage.multiRemove([
      `settings:trip-updates:${uid}`,
      `settings:delay-alerts:${uid}`,
      `settings:weekly-summary:${uid}`,
    ]);
  } catch (error) {
    cleanupFailed = true;
    console.warn('Could not clear deleted account settings:', error);
  }
  try {
    await signOut(auth);
  } catch (error) {
    cleanupFailed = true;
    console.warn('Could not sign out after account deletion:', error);
  }
  return cleanupFailed;
}
