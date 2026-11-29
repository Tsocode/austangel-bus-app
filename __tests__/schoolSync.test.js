const mockDocuments = new Map();
const mockRealtime = new Map();
let mockBusRead;
let mockQueryRead;

function mockSnapshot(path, data) {
  const parts = path.split('/');
  return {
    id: parts[parts.length - 1],
    exists: data !== undefined,
    data: () => data,
    ref: {
      parent: { parent: { id: parts[parts.length - 3] } },
      update: async (updates) => mockDocuments.set(path, { ...mockDocuments.get(path), ...updates }),
    },
  };
}

function mockDoc(path) {
  return {
    path,
    get: async () => {
      const snapshot = mockSnapshot(path, mockDocuments.get(path));
      if (mockBusRead && path === 'buses/bus-1') await mockBusRead();
      return snapshot;
    },
  };
}

function mockQuery(collectionPath, filters = [], max = Infinity, group = false) {
  return {
    where: (field, operator, value) =>
      mockQuery(collectionPath, [...filters, { field, operator, value }], max, group),
    limit: (count) => mockQuery(collectionPath, filters, count, group),
    doc: (id) => mockDoc(`${collectionPath}/${id}`),
    get: async () => {
      const docs = [...mockDocuments.entries()]
        .filter(([path, data]) => {
          const parts = path.split('/');
          const matchesCollection = group
            ? parts[parts.length - 2] === collectionPath
            : parts.slice(0, -1).join('/') === collectionPath;
          return matchesCollection && filters.every(({ field, operator, value }) =>
            operator === 'array-contains' ? data[field]?.includes(value) : data[field] === value);
        })
        .slice(0, max)
        .map(([path, data]) => mockSnapshot(path, data));
      if (mockQueryRead) await mockQueryRead(collectionPath, filters);
      return { docs, size: docs.length, empty: docs.length === 0 };
    },
  };
}

const mockFirestore = {
  doc: mockDoc,
  collection: (path) => mockQuery(path),
  collectionGroup: (name) => mockQuery(name, [], Infinity, true),
  runTransaction: async (callback) => callback({
    get: (ref) => ref.get(),
    update: (ref, data) => mockDocuments.set(ref.path, { ...mockDocuments.get(ref.path), ...data }),
  }),
};

const mockDatabase = {
  ref: (path) => ({
    transaction: async (update) => {
      const next = update(mockRealtime.get(path));
      if (next !== undefined) mockRealtime.set(path, next);
      return { snapshot: { val: () => mockRealtime.get(path) } };
    },
  }),
};

jest.mock('firebase-admin/app', () => ({ initializeApp: jest.fn() }), { virtual: true });
jest.mock('firebase-admin/auth', () => ({ getAuth: jest.fn() }), { virtual: true });
jest.mock('firebase-admin/database', () => ({ getDatabase: () => mockDatabase }), { virtual: true });
jest.mock('firebase-admin/firestore', () => ({
  getFirestore: () => mockFirestore,
  FieldValue: { delete: jest.fn() },
}), { virtual: true });
jest.mock('firebase-functions', () => ({ setGlobalOptions: jest.fn() }), { virtual: true });
jest.mock('firebase-functions/params', () => ({ defineSecret: jest.fn() }), { virtual: true });
jest.mock('firebase-functions/v2/https', () => ({
  HttpsError: class HttpsError extends Error {
    constructor(code, message) {
      super(message);
      this.code = code;
    }
  },
  onCall: (...args) => Object.assign(args[args.length - 1], { run: args[args.length - 1] }),
}), { virtual: true });
jest.mock('firebase-functions/v2/firestore', () => ({
  onDocumentWritten: (...args) => Object.assign(args[args.length - 1], { run: args[args.length - 1] }),
}), { virtual: true });
jest.mock('stripe', () => ({ __esModule: true, default: jest.fn() }), { virtual: true });

const {
  assignSchoolBusFleet,
  syncBusRealtimeAssignment,
  syncParentAccessFromChild,
  syncParentAccessFromProfile,
} = require('../functions/src/index');

const snapshot = (data) => ({ data: () => data, exists: data !== undefined });
const busEvent = (before, after) => ({
  params: { busId: 'bus-1' },
  data: { before: snapshot(before), after: snapshot(after) },
});

beforeEach(() => {
  mockDocuments.clear();
  mockRealtime.clear();
  mockBusRead = undefined;
  mockQueryRead = undefined;
});

test('does not move a driver from a bus with an active trip', async () => {
  mockDocuments.set('buses/bus-1', { driverId: 'driver', assignedAttendants: [] });
  mockDocuments.set('buses/bus-2', { driverId: null, assignedAttendants: [] });
  mockDocuments.set('users/driver', { role: 'driver' });
  mockDocuments.set('trips/trip-1', { busId: 'bus-1', status: 'in_progress' });

  await expect(assignSchoolBusFleet.run({
    auth: { uid: 'admin', token: { role: 'admin' } },
    data: { busId: 'bus-2', driverId: 'driver', attendantIds: [], routeId: null },
  })).rejects.toMatchObject({ code: 'failed-precondition' });
  expect(mockDocuments.get('buses/bus-1').driverId).toBe('driver');
  expect(mockDocuments.get('buses/bus-2').driverId).toBeNull();
});

test('moves a driver when both buses have no active trip', async () => {
  mockDocuments.set('buses/bus-1', { driverId: 'driver', assignedAttendants: [] });
  mockDocuments.set('buses/bus-2', { driverId: null, assignedAttendants: [] });
  mockDocuments.set('users/driver', { role: 'driver' });

  await assignSchoolBusFleet.run({
    auth: { uid: 'admin', token: { role: 'admin' } },
    data: { busId: 'bus-2', driverId: 'driver', attendantIds: [], routeId: null },
  });
  expect(mockDocuments.get('buses/bus-1').driverId).toBeNull();
  expect(mockDocuments.get('buses/bus-2').driverId).toBe('driver');
});

test('a delayed bus event cannot restore an older driver assignment', async () => {
  const oldBus = { driverId: 'old-driver', assignedAttendants: [] };
  const newBus = { driverId: 'new-driver', assignedAttendants: [] };
  mockDocuments.set('buses/bus-1', oldBus);
  mockDocuments.set('users/old-driver', { role: 'driver' });
  mockDocuments.set('users/new-driver', { role: 'driver' });
  let releaseRead;
  let started;
  const readStarted = new Promise((resolve) => { started = resolve; });
  const holdRead = new Promise((resolve) => { releaseRead = resolve; });
  mockBusRead = () => {
    mockBusRead = undefined;
    started();
    return holdRead;
  };

  const delayed = syncBusRealtimeAssignment.run(busEvent(undefined, oldBus));
  await readStarted;
  mockDocuments.set('buses/bus-1', newBus);
  await syncBusRealtimeAssignment.run(busEvent(oldBus, newBus));
  releaseRead();
  await delayed;

  expect(mockRealtime.get('busAssignments/bus-1').driverId).toBe('new-driver');
  expect(mockRealtime.get('userBusAccess/old-driver').buses).toEqual({});
  expect(mockRealtime.get('userBusAccess/new-driver').buses).toEqual({ 'bus-1': true });
});

test('a delayed user sync cannot restore revoked bus access', async () => {
  mockDocuments.set('users/parent', { role: 'parent' });
  mockDocuments.set('buses/bus-1', { parentIds: ['parent'] });
  let releaseRead;
  let started;
  const readStarted = new Promise((resolve) => { started = resolve; });
  const holdRead = new Promise((resolve) => { releaseRead = resolve; });
  mockQueryRead = (path, filters) => {
    if (path === 'buses' && filters[0]?.field === 'parentIds') {
      mockQueryRead = undefined;
      started();
      return holdRead;
    }
  };
  const event = { params: { userId: 'parent' } };
  const delayed = syncParentAccessFromProfile.run(event);
  await readStarted;
  mockDocuments.set('buses/bus-1', { parentIds: [] });
  await syncParentAccessFromProfile.run(event);
  releaseRead();
  await delayed;

  expect(mockRealtime.get('userBusAccess/parent').buses).toEqual({});
});

test('reconciles all old and new child bus fields, including legacy fields', async () => {
  mockDocuments.set('buses/bus-1', { parentIds: ['parent'] });
  mockDocuments.set('buses/bus-2', { parentIds: [] });
  mockDocuments.set('buses/bus-3', { parentIds: [] });
  mockDocuments.set('users/parent', { role: 'parent' });
  const before = { assignedBusId: 'bus-3', defaultBusId: 'bus-1', guardianIds: ['parent'] };
  const after = { assignedBusId: 'bus-3', defaultBusId: 'bus-2', guardianIds: ['parent'] };
  mockDocuments.set('users/parent/children/child', after);

  await syncParentAccessFromChild.run({
    params: { parentId: 'parent', childId: 'child' },
    data: { before: snapshot(before), after: snapshot(after) },
  });

  expect(mockDocuments.get('buses/bus-1').parentIds).toEqual([]);
  expect(mockDocuments.get('buses/bus-2').parentIds).toEqual(['parent']);
  expect(mockDocuments.get('buses/bus-3').parentIds).toEqual(['parent']);
});
