import { onValue, ref, set, update, Unsubscribe } from 'firebase/database';

import { realtimeDb } from '@/services/firebase';

export interface LiveLocation {
  latitude: number;
  longitude: number;
  heading?: number;
  updatedAt: number;
}

export interface LiveVehicleSpeed {
  speed: number;
  updatedAt: number;
}

const ROOT = 'liveLocations';

export function subscribeToLiveLocation(
  busId: string,
  callback: (location: LiveLocation | null) => void,
  onError: (error: Error) => void = (error) => console.warn('Live location subscription failed:', error)
): Unsubscribe {
  const locationRef = ref(realtimeDb, `${ROOT}/${busId}`);
  return onValue(locationRef, (snapshot) => {
    const value = snapshot.val();
    if (value) {
      callback(value as LiveLocation);
    } else {
      callback(null);
    }
  }, onError);
}

export async function updateLiveLocation(busId: string, location: LiveLocation): Promise<void> {
  const locationRef = ref(realtimeDb, `${ROOT}/${busId}`);
  await set(locationRef, {
    ...location,
    updatedAt: location.updatedAt ?? Date.now(),
  });
}

export function subscribeToLiveVehicleSpeed(
  busId: string,
  callback: (speed: LiveVehicleSpeed | null) => void,
  onError: (error: Error) => void = (error) => console.warn('Live speed subscription failed:', error)
): Unsubscribe {
  const speedRef = ref(realtimeDb, `liveVehicleSpeeds/${busId}`);
  return onValue(speedRef, (snapshot) => {
    const value = snapshot.val();
    callback(value ? value as LiveVehicleSpeed : null);
  }, onError);
}

export async function updateLiveVehicleSpeed(busId: string, speed: LiveVehicleSpeed): Promise<void> {
  await set(ref(realtimeDb, `liveVehicleSpeeds/${busId}`), speed);
}

export async function clearLiveVehicleSpeed(busId: string): Promise<void> {
  await set(ref(realtimeDb, `liveVehicleSpeeds/${busId}`), null);
}

/** Remove speed fields written by older app versions from the shared location node. */
export async function clearEmbeddedLiveVehicleSpeed(busId: string): Promise<void> {
  await update(ref(realtimeDb, `${ROOT}/${busId}`), { speed: null });
}
