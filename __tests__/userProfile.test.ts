import { getDoc, runTransaction, setDoc, updateDoc } from 'firebase/firestore';

import {
  beginSignupProfileSetup,
  updateUserPreferredService,
  upsertUserProfile,
  waitForSignupProfileSetup,
} from '@/services/firestore/users';

jest.mock('firebase/firestore', () => ({
  doc: jest.fn(() => ({ path: 'users/user-1' })),
  getDoc: jest.fn(),
  runTransaction: jest.fn(),
  setDoc: jest.fn(),
  updateDoc: jest.fn(),
}));
jest.mock('@/services/firebase', () => ({ db: {} }));

describe('user profile setup', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('includes the required user ID when creating a profile', async () => {
    jest.mocked(getDoc).mockResolvedValue({ exists: () => false } as Awaited<ReturnType<typeof getDoc>>);
    jest.mocked(setDoc).mockResolvedValue(undefined);

    await upsertUserProfile({
      id: 'user-1',
      email: 'user@example.test',
      displayName: 'Test User',
      role: 'parent',
      primaryService: 'school',
      schoolRole: 'parent',
    });

    expect(setDoc).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ id: 'user-1', role: 'parent', schoolRole: 'parent' })
    );
    expect(updateDoc).not.toHaveBeenCalled();
  });

  it('waits for signup profile setup before continuing', async () => {
    const finish = beginSignupProfileSetup();
    let completed = false;
    const waiting = waitForSignupProfileSetup().then(() => { completed = true; });

    await Promise.resolve();
    expect(completed).toBe(false);
    finish();
    await waiting;
    expect(completed).toBe(true);
  });

  it('updates the service without rewriting protected profile fields', async () => {
    const transaction = { get: jest.fn(), update: jest.fn() };
    transaction.get.mockResolvedValue({ exists: () => true, data: () => ({ primaryService: 'school' }) });
    jest.mocked(runTransaction).mockImplementation(async (_db, operation) => operation(transaction as never) as never);

    await updateUserPreferredService('user-1', 'travel');

    expect(transaction.update).toHaveBeenCalledWith(
      expect.anything(),
      { preferredService: 'travel', updatedAt: expect.any(Number) }
    );
    expect(updateDoc).not.toHaveBeenCalled();
    expect(getDoc).not.toHaveBeenCalled();
  });

  it('fails safely when a user profile is missing instead of creating one', async () => {
    const transaction = { get: jest.fn().mockResolvedValue({ exists: () => false }), update: jest.fn() };
    jest.mocked(runTransaction).mockImplementation(async (_db, operation) => operation(transaction as never) as never);

    await expect(updateUserPreferredService('user-1', 'travel')).rejects.toMatchObject({ code: 'account/profile-not-found' });
    expect(transaction.update).not.toHaveBeenCalled();
    expect(setDoc).not.toHaveBeenCalled();
  });
});
