import AsyncStorage from '@react-native-async-storage/async-storage';
import { signOut } from 'firebase/auth';

import { finishDeletedAccountSession } from '@/services/accountDeletion';

jest.mock('@react-native-async-storage/async-storage', () => ({
  multiRemove: jest.fn(),
}));
jest.mock('firebase/auth', () => ({ signOut: jest.fn() }));
jest.mock('@/services/firebase', () => ({ auth: { id: 'auth' } }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.mocked(AsyncStorage.multiRemove).mockResolvedValue();
  jest.mocked(signOut).mockResolvedValue();
});

afterEach(() => jest.restoreAllMocks());

test('clears local preferences and signs out after deletion', async () => {
  await expect(finishDeletedAccountSession('test-user')).resolves.toBe(false);
  expect(AsyncStorage.multiRemove).toHaveBeenCalledWith([
    'settings:trip-updates:test-user',
    'settings:delay-alerts:test-user',
    'settings:weekly-summary:test-user',
  ]);
  expect(signOut).toHaveBeenCalledTimes(1);
});

test('still signs out and reports cleanup failure if local storage fails', async () => {
  jest.mocked(AsyncStorage.multiRemove).mockRejectedValue(new Error('storage failed'));
  await expect(finishDeletedAccountSession('test-user')).resolves.toBe(true);
  expect(signOut).toHaveBeenCalledTimes(1);
  expect(console.warn).toHaveBeenCalled();
});

test('reports cleanup failure if sign-out fails', async () => {
  jest.mocked(signOut).mockRejectedValue(new Error('sign-out failed'));
  await expect(finishDeletedAccountSession('test-user')).resolves.toBe(true);
  expect(console.warn).toHaveBeenCalled();
});
