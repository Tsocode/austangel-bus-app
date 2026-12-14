const fs = require('node:fs');
const path = require('node:path');
const {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} = require('@firebase/rules-unit-testing');
const { deleteField, doc, getDoc, setDoc, updateDoc } = require('firebase/firestore');
const { ref, get, set } = require('firebase/database');

const projectId = 'demo-austangel-rules';
let env;

const profiles = {
  parent: { role: 'parent', primaryService: 'school', schoolRole: 'parent' },
  driver: { role: 'driver', primaryService: 'school', schoolRole: 'driver', assignedBusId: 'bus-1' },
  attendant: { role: 'attendant', primaryService: 'school', schoolRole: 'attendant', assignedBusId: 'bus-1' },
  unassignedDriver: { role: 'driver', primaryService: 'school', schoolRole: 'driver' },
  passenger: { role: 'passenger', primaryService: 'travel', travelRole: 'passenger' },
  travelDriver: { role: 'driver', primaryService: 'travel', travelRole: 'driver', verificationStatus: 'verified' },
  adminProfileOnly: { role: 'admin', primaryService: 'school' },
};

async function seed() {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const [uid, profile] of Object.entries(profiles)) {
      await setDoc(doc(db, 'users', uid), {
        id: uid, email: `${uid}@test.invalid`, displayName: uid,
        createdAt: 1, updatedAt: 1, childIds: [], travelGroupIds: [], ...profile,
      });
    }
    // Legacy accounts can predate newer optional profile fields and contain
    // historical keys. A preference-only update must keep those fields intact.
    await setDoc(doc(db, 'users', 'legacy-parent'), {
      id: 'legacy-parent', email: 'legacy-parent@test.invalid', displayName: 'Legacy parent',
      role: 'parent', primaryService: 'school', schoolRole: 'parent', createdAt: 1,
      legacyNote: 'preserve-me',
    });
    await setDoc(doc(db, 'users', 'parent', 'children', 'child-1'), {
      id: 'child-1', firstName: 'Test', lastName: 'Child', guardianIds: ['parent'], defaultBusId: null,
    });
    await setDoc(doc(db, 'users', 'parent', 'children', 'assigned-child'), {
      id: 'assigned-child', firstName: 'Assigned', lastName: 'Child', guardianIds: ['parent'], assignedBusId: 'bus-1',
    });
    await setDoc(doc(db, 'users', 'other-parent', 'children', 'child-2'), {
      id: 'child-2', firstName: 'Other', lastName: 'Child', guardianIds: ['other-parent'], defaultBusId: null,
    });
    await setDoc(doc(db, 'travelTrips', 'passenger-trip'), {
      tripType: 'other', passengerId: 'passenger', driverId: null,
      pickupLocation: { latitude: 1, longitude: 2, address: 'Pickup address' },
      dropoffLocation: { latitude: 3, longitude: 4, address: 'Dropoff address' },
      requestedTime: 1, status: 'requested', paymentStatus: 'paid', createdAt: 1, updatedAt: 1,
    });
    await setDoc(doc(db, 'travelTrips', 'another-passenger-trip'), {
      tripType: 'other', passengerId: 'someone-else', driverId: null,
      pickupLocation: { latitude: 1, longitude: 2, address: 'Pickup address' },
      dropoffLocation: { latitude: 3, longitude: 4, address: 'Dropoff address' },
      requestedTime: 1, status: 'requested', paymentStatus: 'paid', createdAt: 1, updatedAt: 1,
    });
    await setDoc(doc(db, 'buses', 'bus-1'), { nickname: 'Test bus', driverId: 'driver', assignedAttendants: ['attendant'] });
    await setDoc(doc(db, 'buses', 'bus-2'), { nickname: 'Other test bus', driverId: 'other-driver' });
    await setDoc(doc(db, 'trips', 'trip-1'), {
      busId: 'bus-1', routeId: 'route-1', driverId: 'driver', date: '2026-12-08',
      shift: 'AM', startTime: 1, status: 'in_progress', createdAt: 1, updatedAt: 1,
    });
    await setDoc(doc(db, 'drivers', 'travelDriver'), {
      id: 'travelDriver', userId: 'travelDriver', firstName: 'Test', lastName: 'Driver', phoneNumber: '000',
      verificationStatus: 'verified', isAvailable: true, totalTrips: 0, acceptanceRate: 0, rating: 0,
      lastActive: 1, createdAt: 1, updatedAt: 1,
    });
  });
}

async function run() {
  env = await initializeTestEnvironment({
    projectId,
    firestore: { rules: fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8') },
    database: { rules: fs.readFileSync(path.join(process.cwd(), 'database.rules.json'), 'utf8') },
  });

  try {
    await env.clearFirestore();
    await seed();

    const parentDb = env.authenticatedContext('parent').firestore();
    const otherParentDb = env.authenticatedContext('other-parent').firestore();
    const driverDb = env.authenticatedContext('driver').firestore();
    const attendantDb = env.authenticatedContext('attendant').firestore();
    const passengerDb = env.authenticatedContext('passenger').firestore();
    const travelDriverDb = env.authenticatedContext('travelDriver').firestore();
    const adminProfileDb = env.authenticatedContext('adminProfileOnly').firestore();
    const adminDb = env.authenticatedContext('server-admin', { role: 'admin' }).firestore();
    const legacyParentDb = env.authenticatedContext('legacy-parent').firestore();
    const unauthenticatedDb = env.unauthenticatedContext().firestore();

    // Service selection is an owner-only preference; it does not grant or
    // remove role permissions and is independent of profile completeness.
    for (const [uid, database] of [
      ['parent', parentDb], ['driver', driverDb], ['attendant', attendantDb],
      ['passenger', passengerDb], ['travelDriver', travelDriverDb], ['adminProfileOnly', adminProfileDb],
    ]) {
      const before = (await getDoc(doc(database, `users/${uid}`))).data();
      const nextService = before.preferredService === 'travel' ? 'school' : 'travel';
      await assertSucceeds(updateDoc(doc(database, `users/${uid}`), {
        preferredService: nextService, updatedAt: 2,
      }));
      await assertSucceeds(updateDoc(doc(database, `users/${uid}`), {
        preferredService: before.primaryService, updatedAt: 3,
      }));
      const after = (await getDoc(doc(database, `users/${uid}`))).data();
      if (after.primaryService !== before.primaryService || after.role !== before.role ||
          after.schoolRole !== before.schoolRole || after.travelRole !== before.travelRole) {
        throw new Error(`Service preference changed protected role fields for ${uid}`);
      }
    }
    await assertSucceeds(updateDoc(doc(legacyParentDb, 'users/legacy-parent'), {
      preferredService: 'travel', updatedAt: 2,
    }));
    const legacyAfter = (await getDoc(doc(legacyParentDb, 'users/legacy-parent'))).data();
    if (legacyAfter.legacyNote !== 'preserve-me' || legacyAfter.childIds !== undefined || legacyAfter.primaryService !== 'school') {
      throw new Error('Preference update did not preserve the legacy profile fields');
    }
    await assertSucceeds(updateDoc(doc(legacyParentDb, 'users/legacy-parent'), {
      preferredService: 'school', updatedAt: 3,
    }));
    await assertFails(updateDoc(doc(unauthenticatedDb, 'users/parent'), { preferredService: 'travel', updatedAt: 3 }));
    await assertFails(updateDoc(doc(otherParentDb, 'users/parent'), { preferredService: 'travel', updatedAt: 3 }));
    await assertFails(updateDoc(doc(driverDb, 'users/driver'), { preferredService: 'admin', updatedAt: 3 }));
    await assertFails(updateDoc(doc(driverDb, 'users/driver'), { primaryService: 'travel', updatedAt: 3 }));
    await assertFails(updateDoc(doc(driverDb, 'users/driver'), { preferredService: 'travel', role: 'passenger', updatedAt: 3 }));

    await assertSucceeds(getDoc(doc(parentDb, 'users/parent/children/child-1')));
    await assertFails(getDoc(doc(otherParentDb, 'users/parent/children/child-1')));
    await assertSucceeds(getDoc(doc(driverDb, 'users/parent/children/assigned-child')));
    await assertSucceeds(getDoc(doc(attendantDb, 'users/parent/children/assigned-child')));
    await assertSucceeds(setDoc(doc(parentDb, 'users/parent/children/new-child'), {
      id: 'new-child', firstName: 'New', lastName: 'Child', guardianIds: ['parent'],
    }));
    await assertFails(setDoc(doc(parentDb, 'users/parent/children/assigned-child-attack'), {
      id: 'assigned-child-attack', firstName: 'New', lastName: 'Child', guardianIds: ['parent'], assignedBusId: 'bus-1',
    }));

    await assertFails(updateDoc(doc(driverDb, 'users/driver'), { role: 'admin' }));
    await assertFails(updateDoc(doc(adminProfileDb, 'users/parent'), { role: 'admin' }));
    await assertSucceeds(updateDoc(doc(adminDb, 'users/parent'), { role: 'admin' }));

    await assertSucceeds(getDoc(doc(passengerDb, 'travelTrips/passenger-trip')));
    await assertFails(getDoc(doc(passengerDb, 'travelTrips/another-passenger-trip')));
    await assertSucceeds(getDoc(doc(travelDriverDb, 'travelTrips/passenger-trip')));
    await assertFails(setDoc(doc(passengerDb, 'travelTrips/client-created'), {
      tripType: 'other', passengerId: 'passenger', pickupLocation: { latitude: 1, longitude: 2, address: 'Pickup' },
      dropoffLocation: { latitude: 3, longitude: 4, address: 'Dropoff' }, requestedTime: 1,
      status: 'requested', createdAt: 1, updatedAt: 1,
    }));
    await assertFails(getDoc(doc(driverDb, 'travelTrips/passenger-trip')));

    const travelLocation = doc(travelDriverDb, 'liveLocations/travelDriver');
    await assertSucceeds(setDoc(travelLocation, {
      userId: 'travelDriver', tripId: 'passenger-trip', latitude: 1, longitude: 2,
      timestamp: 100, status: 'on_trip', speed: 5, bearing: 90, accuracy: 10,
    }, { merge: true }));
    await assertSucceeds(setDoc(travelLocation, {
      userId: 'travelDriver', tripId: 'passenger-trip', latitude: 1, longitude: 2,
      timestamp: 101, status: 'on_trip',
      speed: deleteField(), bearing: deleteField(), accuracy: deleteField(),
    }, { merge: true }));
    const updatedLocation = (await assertSucceeds(getDoc(travelLocation))).data();
    if ('speed' in updatedLocation || 'bearing' in updatedLocation || 'accuracy' in updatedLocation ||
        updatedLocation.timestamp !== 101) {
      throw new Error('Travel GPS sensor fields were not cleared with the new fix');
    }

    const schoolTrip = {
      busId: 'bus-1', routeId: 'route-1', driverId: 'driver', date: '2026-12-08',
      shift: 'AM', startTime: 2, status: 'in_progress', createdAt: 2, updatedAt: 2,
    };
    await assertFails(setDoc(doc(driverDb, 'trips/driver-created-trip'), schoolTrip));
    await assertFails(updateDoc(doc(driverDb, 'trips/trip-1'), {
      status: 'completed', endTime: 2, updatedAt: 2,
    }));
    await assertSucceeds(setDoc(doc(adminDb, 'trips/admin-created-trip'), {
      ...schoolTrip, driverId: 'driver', createdAt: 3, updatedAt: 3,
    }));

    const incident = {
      reportedBy: 'driver', busId: 'bus-1', description: 'Synthetic test incident',
      type: 'maintenance', createdAt: 2, status: 'open',
    };
    await assertSucceeds(setDoc(doc(driverDb, 'incidents/assigned-driver-incident'), incident));
    await assertSucceeds(setDoc(doc(attendantDb, 'incidents/assigned-attendant-incident'), {
      ...incident, reportedBy: 'attendant',
    }));
    await assertFails(setDoc(doc(env.authenticatedContext('unassignedDriver').firestore(), 'incidents/unassigned-driver-incident'), {
      ...incident, reportedBy: 'unassignedDriver',
    }));
    await assertFails(setDoc(doc(driverDb, 'incidents/other-bus-incident'), { ...incident, busId: 'bus-2' }));
    await assertFails(setDoc(doc(parentDb, 'incidents/parent-incident'), { ...incident, reportedBy: 'parent' }));
    await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), 'incidents/anonymous-incident'), incident));

    await env.withSecurityRulesDisabled(async (context) => {
      await set(ref(context.database(), '/busAssignments/bus-1'), { driverId: 'driver' });
      await set(ref(context.database(), '/userBusAccess/parent/buses/bus-1'), true);
      await set(ref(context.database(), '/liveLocations/bus-1'), { latitude: 1, longitude: 2, updatedAt: 1 });
      await set(ref(context.database(), '/liveVehicleSpeeds/bus-1'), { speed: 36, updatedAt: 1 });
    });

    const parentRtdb = env.authenticatedContext('parent').database();
    const driverRtdb = env.authenticatedContext('driver').database();
    const attendantRtdb = env.authenticatedContext('attendant').database();
    const adminRtdb = env.authenticatedContext('server-admin', { role: 'admin' }).database();
    await assertSucceeds(get(ref(parentRtdb, '/liveLocations/bus-1')));
    await assertFails(get(ref(parentRtdb, '/liveVehicleSpeeds/bus-1')));
    await assertFails(get(ref(attendantRtdb, '/liveVehicleSpeeds/bus-1')));
    await assertSucceeds(get(ref(driverRtdb, '/liveVehicleSpeeds/bus-1')));
    await assertSucceeds(get(ref(adminRtdb, '/liveVehicleSpeeds/bus-1')));
    await assertSucceeds(set(ref(driverRtdb, '/liveVehicleSpeeds/bus-1'), { speed: 45, updatedAt: 2 }));
    await assertFails(set(ref(parentRtdb, '/liveVehicleSpeeds/bus-1'), { speed: 45, updatedAt: 2 }));
    await assertFails(set(ref(driverRtdb, '/liveLocations/bus-1'), {
      latitude: 1, longitude: 2, updatedAt: 3, speed: 45,
    }));

    console.log('Firebase rule checks passed: service preference switching for all seeded roles, legacy profile preservation, immutable role scope, owner-only preference writes, parent ownership, assigned school staff, assigned-bus incident creation, assignment restrictions, server-issued admin claim, passenger trip isolation, verified driver availability, server-only booking creation, and driver/admin-only school speed access.');
  } finally {
    await env.cleanup();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
