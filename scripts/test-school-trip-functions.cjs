const assert = require('node:assert/strict');
const path = require('node:path');
const { createRequire } = require('node:module');

if (process.env.GCLOUD_PROJECT !== 'demo-austangel-trip-test' || !process.env.FIRESTORE_EMULATOR_HOST) {
  throw new Error('Run only against the demo-austangel-trip-test Firestore emulator.');
}

const { startSchoolTrip, finishSchoolTrip, deleteMyAccount } = require('../functions/lib/index.js');
const functionsRequire = createRequire(path.join(__dirname, '..', 'functions', 'package.json'));
const { getFirestore } = functionsRequire('firebase-admin/firestore');
const { getAuth: getAdminAuth } = functionsRequire('firebase-admin/auth');
const { getDatabase } = functionsRequire('firebase-admin/database');
const { getApps } = functionsRequire('firebase-admin/app');
const { initializeApp, deleteApp } = require('firebase/app');
const {
  getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  EmailAuthProvider, reauthenticateWithCredential, signOut,
} = require('firebase/auth');
const { getFunctions, connectFunctionsEmulator, httpsCallable } = require('firebase/functions');

const db = getFirestore();
const driver = { uid: 'driver', token: {} };
const input = { busId: 'bus-1', date: '2026-12-08', shift: 'AM' };
const callStart = (auth, data = input) => startSchoolTrip.run({ auth, data });
const callFinish = (auth, tripId) => finishSchoolTrip.run({ auth, data: { tripId } });

async function waitFor(condition, description) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (await condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for ${description}.`);
}

async function getRequiredEmulators() {
  const hubResponse = await fetch('http://127.0.0.1:4400/emulators');
  if (!hubResponse.ok) throw new Error('Could not inspect the local Firebase emulator hub.');
  const emulators = await hubResponse.json();
  if (!emulators.auth || !emulators.functions || !emulators.firestore || !emulators.database) {
    throw new Error('Auth, Functions, Firestore, and Realtime Database emulators are required.');
  }
  return emulators;
}

async function testCallableTransport(emulators) {
  const app = initializeApp({ projectId: 'demo-austangel-trip-test', apiKey: 'emulator-only' }, 'trip-transport-test');
  try {
    const auth = getAuth(app);
    connectAuthEmulator(auth, `http://127.0.0.1:${emulators.auth.port}`, { disableWarnings: true });
    const functions = getFunctions(app);
    connectFunctionsEmulator(functions, '127.0.0.1', emulators.functions.port);
    const start = httpsCallable(functions, 'startSchoolTrip');
    const finish = httpsCallable(functions, 'finishSchoolTrip');
    const transportInput = { busId: 'transport-bus', date: '2026-12-08', shift: 'AM' };
    await assert.rejects(start(transportInput), { code: 'functions/unauthenticated' });

    const email = `trip-${Date.now()}@test.invalid`;
    const password = 'emulator-password';
    const { user } = await createUserWithEmailAndPassword(auth, email, password);
    await Promise.all([
      db.doc(`users/${user.uid}`).set({ role: 'driver', schoolRole: 'driver', primaryService: 'school' }),
      db.doc('buses/transport-bus').set({ driverId: user.uid, routeId: 'route-1' }),
    ]);
    const result = await start(transportInput);
    assert.equal(typeof result.data.tripId, 'string');
    assert.equal((await db.doc(`trips/${result.data.tripId}`).get()).get('driverId'), user.uid);
    const other = await createUserWithEmailAndPassword(auth, `other-${Date.now()}@test.invalid`, password);
    await db.doc(`users/${other.user.uid}`).set({ role: 'driver', schoolRole: 'driver', primaryService: 'school' });
    await assert.rejects(start(transportInput), { code: 'functions/permission-denied' });
    await assert.rejects(finish({ tripId: result.data.tripId }), { code: 'functions/permission-denied' });
    await signInWithEmailAndPassword(auth, email, password);
    await finish({ tripId: result.data.tripId });
    assert.equal((await db.doc(`trips/${result.data.tripId}`).get()).get('status'), 'completed');
    assert.equal((await db.doc('schoolBusTripLocks/transport-bus').get()).exists, false);
  } finally {
    await deleteApp(app);
  }
}

async function testDeletionCallableTransport(emulators) {
  const app = initializeApp({ projectId: 'demo-austangel-trip-test', apiKey: 'emulator-only' }, 'account-deletion-transport-test');
  try {
    const auth = getAuth(app);
    connectAuthEmulator(auth, `http://127.0.0.1:${emulators.auth.port}`, { disableWarnings: true });
    const functions = getFunctions(app);
    connectFunctionsEmulator(functions, '127.0.0.1', emulators.functions.port);
    const email = `delete-transport-${Date.now()}@test.invalid`;
    const password = 'emulator-password';
    const { user } = await createUserWithEmailAndPassword(auth, email, password);
    await db.doc(`users/${user.uid}`).set({
      id: user.uid, email, role: 'passenger', travelRole: 'passenger', primaryService: 'travel',
    });
    await db.doc(`users/${user.uid}/preferences/pickupLocation`).set({
      latitude: 1, longitude: 2, address: 'Synthetic pickup', updatedAt: Date.now(),
    });

    const wrongCredential = EmailAuthProvider.credential(email, 'wrong-emulator-password');
    await assert.rejects(reauthenticateWithCredential(user, wrongCredential));
    assert.equal((await getAdminAuth().getUser(user.uid)).uid, user.uid);
    assert.equal((await db.doc(`users/${user.uid}`).get()).exists, true);

    const credential = EmailAuthProvider.credential(email, password);
    await reauthenticateWithCredential(user, credential);
    await user.getIdToken(true);
    const result = await httpsCallable(functions, 'deleteMyAccount')();
    assert.equal(result.data.success, true);
    await assert.rejects(getAdminAuth().getUser(user.uid), { code: 'auth/user-not-found' });
    assert.equal((await db.doc(`users/${user.uid}`).get()).exists, false);
    assert.equal((await db.doc(`users/${user.uid}/preferences/pickupLocation`).get()).exists, false);
    await signOut(auth);
    assert.equal(auth.currentUser, null);
  } finally {
    await deleteApp(app);
  }
}

async function testAccountDeletion() {
  const adminAuth = getAdminAuth();
  const now = Math.floor(Date.now() / 1000);
  await assert.rejects(deleteMyAccount.run({ auth: null, data: {} }), { code: 'unauthenticated' });
  await assert.rejects(deleteMyAccount.run({
    auth: { uid: 'stale-user', token: { auth_time: now - 301 } }, data: {},
  }), { code: 'failed-precondition' });

  for (const activeTrip of [
    { id: 'active-passenger-trip', role: 'passenger', passengerId: 'uid', driverId: 'other-driver', status: 'accepted' },
    { id: 'active-driver-trip', role: 'driver', passengerId: 'other-passenger', driverId: 'uid', status: 'in_progress' },
  ]) {
    const activeUser = await adminAuth.createUser({
      uid: `delete-active-${activeTrip.role}-${Date.now()}`,
      email: `delete-active-${activeTrip.role}-${Date.now()}@test.invalid`,
    });
    const travelRole = activeTrip.role;
    await Promise.all([
      db.doc(`users/${activeUser.uid}`).set({
        id: activeUser.uid, role: travelRole, travelRole, primaryService: 'travel',
      }),
      db.doc(`travelTrips/${activeTrip.id}-${activeUser.uid}`).set({
        passengerId: activeTrip.passengerId === 'uid' ? activeUser.uid : activeTrip.passengerId,
        driverId: activeTrip.driverId === 'uid' ? activeUser.uid : activeTrip.driverId,
        status: activeTrip.status,
      }),
    ]);
    await assert.rejects(deleteMyAccount.run({
      auth: { uid: activeUser.uid, token: { auth_time: now } }, data: {},
    }), { code: 'failed-precondition' });
    assert.equal((await adminAuth.getUser(activeUser.uid)).uid, activeUser.uid);
    await db.doc(`travelTrips/${activeTrip.id}-${activeUser.uid}`).delete();
    await db.doc(`users/${activeUser.uid}`).delete();
    await adminAuth.deleteUser(activeUser.uid);
  }

  const admin = await adminAuth.createUser({
    uid: `delete-admin-${Date.now()}`, email: `delete-admin-${Date.now()}@test.invalid`,
  });
  await db.doc(`users/${admin.uid}`).set({ id: admin.uid, role: 'admin', schoolRole: 'admin' });
  await assert.rejects(deleteMyAccount.run({
    auth: { uid: admin.uid, token: { auth_time: now } }, data: {},
  }), { code: 'failed-precondition' });
  await adminAuth.deleteUser(admin.uid);

  const claimOnlyAdmin = await adminAuth.createUser({
    uid: `delete-claim-admin-${Date.now()}`, email: `delete-claim-admin-${Date.now()}@test.invalid`,
  });
  await adminAuth.setCustomUserClaims(claimOnlyAdmin.uid, { role: 'admin' });
  await db.doc(`users/${claimOnlyAdmin.uid}`).set({ id: claimOnlyAdmin.uid, role: 'parent' });
  await assert.rejects(deleteMyAccount.run({
    auth: { uid: claimOnlyAdmin.uid, token: { auth_time: now, role: 'admin' } }, data: {},
  }), { code: 'failed-precondition' });
  assert.equal((await adminAuth.getUser(claimOnlyAdmin.uid)).uid, claimOnlyAdmin.uid);
  await db.doc(`users/${claimOnlyAdmin.uid}`).delete();
  await adminAuth.deleteUser(claimOnlyAdmin.uid);

  const blocked = await adminAuth.createUser({
    uid: `delete-blocked-${Date.now()}`, email: `delete-blocked-${Date.now()}@test.invalid`,
  });
  await db.doc(`users/${blocked.uid}`).set({ id: blocked.uid, role: 'parent', primaryService: 'school' });
  await db.doc('trips/delete-blocking-school-trip').set({
    driverId: blocked.uid, status: 'in_progress', busId: 'unrelated-test-bus',
  });
  await assert.rejects(deleteMyAccount.run({
    auth: { uid: blocked.uid, token: { auth_time: now } }, data: {},
  }), { code: 'failed-precondition' });
  assert.equal((await adminAuth.getUser(blocked.uid)).uid, blocked.uid);
  await db.doc('trips/delete-blocking-school-trip').delete();
  await adminAuth.deleteUser(blocked.uid);

  const user = await adminAuth.createUser({
    uid: `delete-user-${Date.now()}`, email: `delete-user-${Date.now()}@test.invalid`,
  });
  const uid = user.uid;
  await Promise.all([
    db.doc(`users/${uid}`).set({ id: uid, role: 'parent', primaryService: 'school' }),
    db.doc(`users/${uid}/children/owned-child`).set({ firstName: 'Synthetic' }),
    db.doc(`users/other-parent/children/shared-child`).set({
      guardianIds: [uid, 'other-parent'], assignedBusId: 'shared-parent-bus',
    }),
    db.doc(`buses/shared-parent-bus`).set({
      parentIds: [uid, 'other-parent'], routeId: 'shared-parent-route',
    }),
    db.doc(`routes/shared-parent-route`).set({ parentIds: [uid, 'other-parent'] }),
    db.doc(`checkIns/parent-checkin-${uid}`).set({
      parentId: uid, childId: 'owned-child', recordedBy: 'other-staff', latitude: 1,
      longitude: 2, note: 'synthetic private note', type: 'picked_up', timestamp: now,
    }),
    db.doc(`checkIns/staff-checkin-${uid}`).set({
      parentId: 'other-parent', childId: 'shared-child', recordedBy: uid, latitude: 3,
      longitude: 4, note: 'synthetic staff note', type: 'dropped_off', timestamp: now,
    }),
    db.doc(`travelTrips/completed-passenger-trip-${uid}`).set({
      passengerId: uid, status: 'completed',
    }),
    db.doc(`liveLocations/${uid}`).set({ userId: uid, latitude: 1, longitude: 2 }),
    db.doc(`adminPromotionAttempts/${uid}`).set({ count: 1 }),
  ]);
  await waitFor(async () => {
    const [bus, route] = await Promise.all([
      db.doc('buses/shared-parent-bus').get(),
      db.doc('routes/shared-parent-route').get(),
    ]);
    return [bus.get('parentIds'), route.get('parentIds')].every((ids) =>
      Array.isArray(ids) && ids.includes(uid) && ids.includes('other-parent')
    );
  }, 'derived shared bus and route parent access before account deletion');
  const realtime = getDatabase();
  await Promise.all([
    realtime.ref(`userBusAccess/${uid}`).set({ buses: { 'shared-parent-bus': true } }),
    realtime.ref(`activeTravelTrips/${uid}`).set({ tripId: 'synthetic' }),
  ]);

  const result = await deleteMyAccount.run({
    auth: { uid, token: { auth_time: Math.floor(Date.now() / 1000) } }, data: {},
  });
  assert.equal(result.success, true);
  await assert.rejects(adminAuth.getUser(uid), { code: 'auth/user-not-found' });
  assert.equal((await db.doc(`users/${uid}`).get()).exists, false);
  assert.equal((await db.doc(`users/${uid}/children/owned-child`).get()).exists, false);
  assert.deepEqual((await db.doc('users/other-parent/children/shared-child').get()).get('guardianIds'), ['other-parent']);
  await waitFor(async () => {
    const [bus, route] = await Promise.all([
      db.doc('buses/shared-parent-bus').get(),
      db.doc('routes/shared-parent-route').get(),
    ]);
    return JSON.stringify(bus.get('parentIds')) === JSON.stringify(['other-parent']) &&
      JSON.stringify(route.get('parentIds')) === JSON.stringify(['other-parent']);
  }, 'remaining parent access after account deletion');
  const parentCheckin = (await db.doc(`checkIns/parent-checkin-${uid}`).get()).data();
  assert.equal(parentCheckin.parentId, 'deleted-account');
  assert.equal(parentCheckin.childId, 'deleted-account');
  assert.equal(parentCheckin.note, undefined);
  assert.equal(parentCheckin.latitude, undefined);
  assert.equal(parentCheckin.type, 'picked_up');
  const staffCheckin = (await db.doc(`checkIns/staff-checkin-${uid}`).get()).data();
  assert.equal(staffCheckin.recordedBy, 'deleted-account');
  assert.equal(staffCheckin.note, undefined);
  assert.equal(staffCheckin.longitude, undefined);
  assert.equal((await db.doc(`travelTrips/completed-passenger-trip-${uid}`).get()).exists, false);
  assert.equal((await db.doc(`liveLocations/${uid}`).get()).exists, false);
  assert.equal((await db.doc(`adminPromotionAttempts/${uid}`).get()).exists, false);
  assert.equal((await realtime.ref(`userBusAccess/${uid}`).get()).exists(), false);
  assert.equal((await realtime.ref(`activeTravelTrips/${uid}`).get()).exists(), false);
}

async function run() {
  const emulators = await getRequiredEmulators();
  await Promise.all([
    db.doc('users/driver').set({ role: 'driver', schoolRole: 'driver', primaryService: 'school' }),
    db.doc('users/other').set({ role: 'driver', schoolRole: 'driver', primaryService: 'school' }),
    db.doc('buses/bus-1').set({ driverId: 'driver', routeId: 'route-1' }),
    db.doc('routes/route-1').set({ name: 'Test route' }),
  ]);

  await assert.rejects(callStart(undefined), { code: 'unauthenticated' });
  await assert.rejects(callStart({ uid: 'other', token: {} }), { code: 'permission-denied' });
  await assert.rejects(callStart(driver, { ...input, date: '2026-02-31' }), { code: 'invalid-argument' });

  const [first, second] = await Promise.all([callStart(driver), callStart(driver)]);
  assert.equal(typeof first.tripId, 'string');
  assert.equal(second.tripId, first.tripId);
  const active = await db.collection('trips').where('busId', '==', input.busId)
    .where('status', '==', 'in_progress').get();
  assert.equal(active.size, 1);
  assert.equal((await db.doc('schoolBusTripLocks/bus-1').get()).get('tripId'), first.tripId);

  await assert.rejects(callFinish({ uid: 'other', token: {} }, first.tripId), { code: 'permission-denied' });
  await callFinish(driver, first.tripId);
  await callFinish(driver, first.tripId);
  assert.equal((await db.doc(`trips/${first.tripId}`).get()).get('status'), 'completed');
  assert.equal((await db.doc('schoolBusTripLocks/bus-1').get()).exists, false);

  const next = await callStart(driver);
  assert.notEqual(next.tripId, first.tripId);
  await callFinish(driver, next.tripId);
  await testCallableTransport(emulators);
  await testAccountDeletion();
  await testDeletionCallableTransport(emulators);
  console.log('Firebase callable checks passed: school-trip locking/authenticated transport and account-deletion safeguards/cleanup.');
}

async function closeAdminApps() {
  await Promise.allSettled(getApps().map((app) => app.delete()));
}

run().then(closeAdminApps).catch(async (error) => {
  console.error(error);
  await closeAdminApps();
  process.exitCode = 1;
});
