import { doc, updateDoc } from 'firebase/firestore';

import { updateBusDriver } from '@/services/firestore/buses';

jest.mock('firebase/firestore', () => ({
  doc: jest.fn((db, collection, id) => ({ db, collection, id })),
  updateDoc: jest.fn(() => Promise.resolve()),
}));

jest.mock('@/services/firebase', () => ({
  db: {},
}));

describe('updateBusDriver', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('preserves the driver ID when it is not provided', async () => {
    await updateBusDriver('bus-1', { driverName: 'Mr. Adewale' });

    expect(doc).toHaveBeenCalledWith(expect.anything(), 'buses', 'bus-1');
    expect(updateDoc).toHaveBeenCalledWith(expect.anything(), {
      driverName: 'Mr. Adewale',
      updatedAt: expect.any(Number),
    });
  });

  it('sends driverId when provided', async () => {
    await updateBusDriver('bus-2', { driverId: 'driver-123', driverName: 'Mrs. Bisi' });

    expect(updateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ driverId: 'driver-123' }));
  });

  it('clears the driver ID when explicitly set to null', async () => {
    await updateBusDriver('bus-3', { driverId: null });

    expect(updateDoc).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ driverId: null })
    );
  });
});
