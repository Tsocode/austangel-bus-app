import { timingSafeEqual } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';
import { FieldValue, getFirestore, type QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { defineSecret } from 'firebase-functions/params';
import { setGlobalOptions } from 'firebase-functions';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import Stripe from 'stripe';
import { resolveCancellationPayment } from './travelCancellation';
import {
  calculateTravelFare,
  parseBookingInput,
  TravelFareError,
  type TravelBookingInput,
} from './travelFare';

initializeApp();
setGlobalOptions({ maxInstances: 10 });

const adminPromotionSecret = defineSecret('ADMIN_PROMOTION_SECRET');
const stripeSecret = defineSecret('STRIPE_SECRET_KEY');
const db = getFirestore();
const realtimeDb = getDatabase();
const TRAVEL_BOOKING_ENABLED = false;

function requireTravelBookingEnabled(): void {
  if (!TRAVEL_BOOKING_ENABLED) {
    throw new HttpsError('failed-precondition', 'Online booking and payments are temporarily unavailable.');
  }
}

async function getTravelFare(input: TravelBookingInput) {
  const pricingSnapshot = await db.doc('travelPricing/current').get();
  if (!pricingSnapshot.exists) {
    throw new HttpsError('failed-precondition', 'Travel pricing has not been configured.');
  }
  try {
    return calculateTravelFare(input, pricingSnapshot.data() ?? {});
  } catch (error) {
    if (error instanceof TravelFareError) throw new HttpsError(error.code, error.message);
    throw error;
  }
}

function parseTravelBookingInput(value: unknown): TravelBookingInput {
  try {
    return parseBookingInput(value);
  } catch (error) {
    if (error instanceof TravelFareError) throw new HttpsError(error.code, error.message);
    throw error;
  }
}

function isTravelPassengerProfile(user: Record<string, unknown> | undefined): boolean {
  return !!user && (user.travelRole === 'passenger' ||
    (user.role === 'passenger' && user.primaryService === 'travel'));
}

function isAdminRequest(request: { auth?: { token: Record<string, unknown> } | null }): boolean {
  return request.auth?.token.role === 'admin';
}

function secretsMatch(provided: string, expected: string): boolean {
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  return providedBuffer.length === expectedBuffer.length && timingSafeEqual(providedBuffer, expectedBuffer);
}

export const promoteToAdmin = onCall(
  { secrets: [adminPromotionSecret] },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Sign in before requesting admin access.');
    }

    const userRef = db.doc(`users/${request.auth.uid}`);
    const userSnapshot = await userRef.get();
    if (!userSnapshot.exists) {
      throw new HttpsError('failed-precondition', 'Create your user profile before requesting admin access.');
    }

    // Admin status in this document can only be written by trusted server code.
    // Let an already-approved admin repair a missing/stale Auth claim without
    // entering the promotion secret again. The secret is still required to
    // promote any account that is not already approved in Firestore.
    const existingProfile = userSnapshot.data() ?? {};
    const alreadyApprovedAdmin = existingProfile.role === 'admin' || existingProfile.schoolRole === 'admin';
    if (alreadyApprovedAdmin) {
      const auth = getAuth();
      const userRecord = await auth.getUser(request.auth.uid);
      await auth.setCustomUserClaims(request.auth.uid, {
        ...userRecord.customClaims,
        role: 'admin',
      });
      return { success: true, message: 'Admin access refreshed.' };
    }

    const adminCode = request.data?.adminCode;
    if (typeof adminCode !== 'string' || adminCode.length < 1 || adminCode.length > 256) {
      throw new HttpsError('invalid-argument', 'Enter a valid admin code.');
    }

    const expectedSecret = adminPromotionSecret.value();
    const emulatorAllowsShortSecret = process.env.FUNCTIONS_EMULATOR === 'true' &&
      process.env.ADMIN_PROMOTION_ALLOW_SHORT_SECRET === 'true';
    const minimumSecretLength = emulatorAllowsShortSecret ? 4 : 32;
    if (expectedSecret.length < minimumSecretLength) {
      throw new HttpsError('failed-precondition', 'Admin promotion is not configured securely.');
    }

    const attemptsRef = db.doc(`adminPromotionAttempts/${request.auth.uid}`);
    const now = Date.now();
    await db.runTransaction(async (transaction) => {
      const attemptsSnapshot = await transaction.get(attemptsRef);
      const attempts = attemptsSnapshot.data() ?? {};
      const windowStartedAt = typeof attempts.windowStartedAt === 'number'
        ? attempts.windowStartedAt
        : now;
      const currentCount = now - windowStartedAt > 60 * 60 * 1000
        ? 0
        : (typeof attempts.count === 'number' ? attempts.count : 0);
      if (currentCount >= 5) {
        throw new HttpsError('resource-exhausted', 'Too many attempts. Try again later.');
      }
      transaction.set(attemptsRef, {
        count: currentCount + 1,
        windowStartedAt: currentCount === 0 ? now : windowStartedAt,
        updatedAt: now,
      });
    });

    if (!secretsMatch(adminCode.trim(), expectedSecret)) {
      throw new HttpsError('permission-denied', 'Invalid admin code.');
    }

    const auth = getAuth();
    const userRecord = await auth.getUser(request.auth.uid);
    await auth.setCustomUserClaims(request.auth.uid, {
      ...userRecord.customClaims,
      role: 'admin',
    });
    await userRef.update({ role: 'admin', schoolRole: 'admin', updatedAt: Date.now() });
    await attemptsRef.delete();

    return { success: true, message: 'Admin access granted.' };
  }
);

/** Delete the caller's account and account-linked personal data. */
export const deleteMyAccount = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in before deleting your account.');
  const uid = request.auth.uid;
  const authTime = request.auth.token.auth_time;
  if (typeof authTime !== 'number' || Date.now() / 1000 - authTime > 5 * 60) {
    throw new HttpsError('failed-precondition', 'For your security, sign in again before deleting your account.');
  }

  const userRef = db.doc(`users/${uid}`);
  const [userSnapshot, driverProfile, publicDriverProfile] = await Promise.all([
    userRef.get(),
    db.doc(`drivers/${uid}`).get(),
    db.doc(`drivers_public/${uid}`).get(),
  ]);
  const userData = userSnapshot.data() ?? {};
  // Check both the authoritative token claim and profile fields. A profile can
  // be stale or incomplete; deleting an account with an admin claim would
  // otherwise remove the last administrator despite the UI's warning.
  if (request.auth.token.role === 'admin' || userData.role === 'admin' || userData.schoolRole === 'admin') {
    throw new HttpsError('failed-precondition', 'Transfer administrator access to another account before deleting this admin account.');
  }

  const [assignedBuses, parentBuses, attendantBuses, driverTrips, passengerTrips, passengerCheckins, staffCheckins] = await Promise.all([
    db.collection('buses').where('driverId', '==', uid).get(),
    db.collection('buses').where('parentIds', 'array-contains', uid).get(),
    db.collection('buses').where('assignedAttendants', 'array-contains', uid).get(),
    db.collection('trips').where('driverId', '==', uid).where('status', '==', 'in_progress').limit(1).get(),
    db.collection('travelTrips').where('passengerId', '==', uid).get(),
    db.collection('checkIns').where('parentId', '==', uid).get(),
    db.collection('checkIns').where('recordedBy', '==', uid).get(),
  ]);
  const activeDriverTrips = await db.collection('travelTrips').where('driverId', '==', uid)
    .where('status', 'in', ['requested', 'assigned', 'accepted', 'in_progress']).limit(1).get();
  const guardianChildren = await db.collectionGroup('children').where('guardianIds', 'array-contains', uid).get();
  const activePassengerTrips = passengerTrips.docs.some((trip) =>
    ['requested', 'assigned', 'accepted', 'in_progress'].includes(String(trip.data().status))
  );
  if (!driverTrips.empty || !activeDriverTrips.empty || activePassengerTrips) {
    throw new HttpsError('failed-precondition', 'Finish or cancel active trips before deleting your account.');
  }

  // Remove this account's references from shared school resources while keeping
  // buses and other users' records intact.
  const busesById = new Map<string, QueryDocumentSnapshot>();
  for (const snapshot of [assignedBuses, parentBuses, attendantBuses]) {
    for (const bus of snapshot.docs) busesById.set(bus.id, bus);
  }
  const routes = await db.collection('routes').where('parentIds', 'array-contains', uid).get();
  const operations: Array<{ ref: FirebaseFirestore.DocumentReference; data?: Record<string, unknown> }> = [];
  for (const bus of busesById.values()) {
    const data = bus.data();
    const next: Record<string, unknown> = { updatedAt: Date.now() };
    if (data.driverId === uid) {
      next.driverId = null;
      next.driverName = null;
    }
    if (Array.isArray(data.assignedAttendants)) next.assignedAttendants = data.assignedAttendants.filter((id: unknown) => id !== uid);
    if (Array.isArray(data.parentIds)) next.parentIds = data.parentIds.filter((id: unknown) => id !== uid);
    operations.push({ ref: bus.ref, data: next });
  }
  for (const route of routes.docs) {
    const data = route.data();
    if (Array.isArray(data.parentIds)) {
      operations.push({ ref: route.ref, data: { parentIds: data.parentIds.filter((id: unknown) => id !== uid), updatedAt: Date.now() } });
    }
  }
  for (const child of guardianChildren.docs) {
    if (child.ref.parent.parent?.path === userRef.path) continue;
    const data = child.data();
    operations.push({ ref: child.ref, data: { guardianIds: data.guardianIds.filter((id: unknown) => id !== uid) } });
  }
  const completedSchoolTrips = await db.collection('trips').where('driverId', '==', uid).get();
  for (const trip of completedSchoolTrips.docs) {
    if (trip.data().status !== 'in_progress') {
      operations.push({ ref: trip.ref, data: { driverId: 'deleted-account' } });
    }
  }

  // Completed travel bookings are removed for a passenger. A driver's identity
  // is detached from completed bookings belonging to passengers who remain.
  for (const trip of passengerTrips.docs) operations.push({ ref: trip.ref });
  const driverTravelTrips = await db.collection('travelTrips').where('driverId', '==', uid).get();
  for (const trip of driverTravelTrips.docs) {
    operations.push({ ref: trip.ref, data: { driverId: 'deleted-account', updatedAt: Date.now() } });
  }

  const checkinsById = new Map<string, QueryDocumentSnapshot>();
  for (const snapshot of [passengerCheckins, staffCheckins]) {
    for (const checkin of snapshot.docs) checkinsById.set(checkin.id, checkin);
  }
  // Keep only the operational attendance event while removing account, child,
  // note, and coordinate references that identify the deleted account.
  for (const checkin of checkinsById.values()) {
    const data = checkin.data();
    const scrubbed: Record<string, unknown> = {};
    if (data.parentId === uid) {
      scrubbed.parentId = 'deleted-account';
      scrubbed.childId = 'deleted-account';
    }
    if (data.recordedBy === uid) scrubbed.recordedBy = 'deleted-account';
    if (data.parentId === uid || data.recordedBy === uid) {
      scrubbed.latitude = FieldValue.delete();
      scrubbed.longitude = FieldValue.delete();
      scrubbed.note = FieldValue.delete();
      operations.push({ ref: checkin.ref, data: scrubbed });
    }
  }

  const normalizedOperations = new Map<string, (typeof operations)[number]>();
  for (const operation of operations) {
    const previous = normalizedOperations.get(operation.ref.path);
    if (!previous) {
      normalizedOperations.set(operation.ref.path, operation);
    } else if (!previous.data || !operation.data) {
      normalizedOperations.set(operation.ref.path, { ref: operation.ref });
    } else {
      normalizedOperations.set(operation.ref.path, {
        ref: operation.ref,
        data: { ...previous.data, ...operation.data },
      });
    }
  }
  const uniqueOperations = [...normalizedOperations.values()];
  for (let offset = 0; offset < uniqueOperations.length; offset += 450) {
    const batch = db.batch();
    for (const operation of uniqueOperations.slice(offset, offset + 450)) {
      if (operation.data) batch.update(operation.ref, operation.data);
      else batch.delete(operation.ref);
    }
    await batch.commit();
  }

  for (const bus of busesById.values()) {
    await Promise.all([
      syncRealtimeBusAssignment(bus.id),
      ...(bus.data().driverId === uid ? [realtimeDb.ref(`liveLocations/${bus.id}`).remove()] : []),
      ...(bus.data().driverId === uid ? [realtimeDb.ref(`liveVehicleSpeeds/${bus.id}`).remove()] : []),
    ]);
  }

  await Promise.all([
    realtimeDb.ref(`userBusAccess/${uid}`).remove(),
    realtimeDb.ref(`activeTravelTrips/${uid}`).remove(),
    db.doc(`liveLocations/${uid}`).delete(),
    db.doc(`adminPromotionAttempts/${uid}`).delete(),
    publicDriverProfile.ref.delete(),
    driverProfile.ref.delete(),
  ]);
  // recursiveDelete also removes nested child and preference documents.
  await db.recursiveDelete(userRef);
  await getAuth().deleteUser(uid);
  return { success: true };
});

export const quoteTravelFare = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to get a fare quote.');
  const input = parseTravelBookingInput(request.data);
  return getTravelFare(input);
});

/** Return only the other participant's contact details for an accepted active trip. */
export const getTravelTripContact = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to contact a trip participant.');
  const tripId = request.data?.tripId;
  if (typeof tripId !== 'string' || !tripId.trim() || tripId.length > 128) {
    throw new HttpsError('invalid-argument', 'A valid trip ID is required.');
  }

  const tripSnapshot = await db.doc(`travelTrips/${tripId}`).get();
  if (!tripSnapshot.exists) throw new HttpsError('not-found', 'Trip not found.');
  const trip = tripSnapshot.data() ?? {};
  if (!['accepted', 'in_progress'].includes(String(trip.status)) || typeof trip.driverId !== 'string') {
    throw new HttpsError('failed-precondition', 'Contact details are available after a driver accepts the trip.');
  }

  const callerId = request.auth.uid;
  let contactId: string;
  if (callerId === trip.passengerId) contactId = trip.driverId;
  else if (callerId === trip.driverId) contactId = String(trip.passengerId ?? '');
  else throw new HttpsError('permission-denied', 'Only a trip participant can view contact details.');
  if (!contactId) throw new HttpsError('failed-precondition', 'The trip participant profile is incomplete.');

  const [userSnapshot, driverSnapshot] = await Promise.all([
    db.doc(`users/${contactId}`).get(),
    db.doc(`drivers/${contactId}`).get(),
  ]);
  const user = userSnapshot.data() ?? {};
  const driver = driverSnapshot.data() ?? {};
  const profile = contactId === trip.driverId ? driver : user;
  const firstName = typeof profile.firstName === 'string' ? profile.firstName.trim() : '';
  const lastName = typeof profile.lastName === 'string' ? profile.lastName.trim() : '';
  const displayName = [firstName, lastName].filter(Boolean).join(' ') ||
    (typeof user.displayName === 'string' ? user.displayName : 'Trip participant');
  const phoneNumber = typeof profile.phoneNumber === 'string' ? profile.phoneNumber.trim() : '';
  const email = typeof user.email === 'string' ? user.email.trim() : '';

  return {
    displayName,
    phoneNumber: phoneNumber || null,
    email: email || null,
  };
});

/** Creates a server-priced trip. Client-supplied fares are never trusted. */
export const createTravelBooking = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to book a trip.');
  requireTravelBookingEnabled();
  const userSnapshot = await db.doc(`users/${request.auth.uid}`).get();
  if (!isTravelPassengerProfile(userSnapshot.data())) {
    throw new HttpsError('permission-denied', 'A travel passenger profile is required to book a trip.');
  }

  const input = parseTravelBookingInput(request.data);
  const quote = await getTravelFare(input);
  const now = Date.now();
  const tripRef = db.collection('travelTrips').doc();
  await tripRef.create({
    tripType: 'chauffeur',
    passengerId: request.auth.uid,
    driverId: null,
    pickupLocation: input.pickupLocation,
    dropoffLocation: input.dropoffLocation,
    requestedTime: now,
    scheduledTime: input.scheduledTime,
    status: 'requested',
    paymentStatus: 'unpaid',
    vehicleModel: input.vehicleModel,
    ...(input.serviceClass ? { serviceClass: input.serviceClass } : {}),
    passengers: input.passengers,
    estimatedCost: quote.amountCents / 100,
    estimatedCostCents: quote.amountCents,
    currency: quote.currency,
    estimatedDistanceKm: quote.estimatedRoadKm,
    createdAt: now,
    updatedAt: now,
  });

  return { tripId: tripRef.id, ...quote };
});

export const createTravelPaymentIntent = onCall(
  { secrets: [stripeSecret] },
  async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in before paying.');
    requireTravelBookingEnabled();
    const tripId = request.data?.tripId;
    if (typeof tripId !== 'string' || tripId.length < 1 || tripId.length > 128) {
      throw new HttpsError('invalid-argument', 'A valid trip ID is required.');
    }
    const tripRef = db.doc(`travelTrips/${tripId}`);
    const tripSnapshot = await tripRef.get();
    if (!tripSnapshot.exists || tripSnapshot.data()?.passengerId !== request.auth.uid) {
      throw new HttpsError('not-found', 'Trip not found.');
    }
    const trip = tripSnapshot.data() ?? {};
    if (trip.paymentStatus === 'paid') throw new HttpsError('failed-precondition', 'This trip is already paid.');
    if (trip.status !== 'requested' || typeof trip.estimatedCostCents !== 'number' ||
        !Number.isInteger(trip.estimatedCostCents) || typeof trip.currency !== 'string') {
      throw new HttpsError('failed-precondition', 'This trip cannot be paid right now.');
    }

    const secret = stripeSecret.value();
    if (!secret.startsWith('sk_test_') && !secret.startsWith('sk_live_')) {
      throw new HttpsError('failed-precondition', 'Stripe is not configured. Set STRIPE_SECRET_KEY first.');
    }
    const stripe = new Stripe(secret);
    let intent: Stripe.PaymentIntent;
    if (typeof trip.paymentIntentId === 'string') {
      intent = await stripe.paymentIntents.retrieve(trip.paymentIntentId);
    } else {
      intent = await stripe.paymentIntents.create(
        {
          amount: trip.estimatedCostCents,
          currency: trip.currency,
          automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
          metadata: { tripId, passengerId: request.auth.uid },
        },
        { idempotencyKey: `travel-trip-${tripId}` }
      );
      await tripRef.update({ paymentIntentId: intent.id, updatedAt: Date.now() });
    }
    if (!intent.client_secret) throw new HttpsError('internal', 'Stripe did not return a payment secret.');
    return { clientSecret: intent.client_secret, paymentIntentId: intent.id };
  }
);

export const verifyTravelPayment = onCall(
  { secrets: [stripeSecret] },
  async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to verify payment.');
    const tripId = request.data?.tripId;
    if (typeof tripId !== 'string' || tripId.length < 1 || tripId.length > 128) {
      throw new HttpsError('invalid-argument', 'A valid trip ID is required.');
    }
    const tripRef = db.doc(`travelTrips/${tripId}`);
    const tripSnapshot = await tripRef.get();
    const trip = tripSnapshot.data();
    if (!tripSnapshot.exists || trip?.passengerId !== request.auth.uid) {
      throw new HttpsError('not-found', 'Trip not found.');
    }
    if (trip.paymentStatus === 'paid') return { paid: true };
    if (typeof trip.paymentIntentId !== 'string') return { paid: false };

    const secret = stripeSecret.value();
    if (!secret.startsWith('sk_test_') && !secret.startsWith('sk_live_')) {
      throw new HttpsError('failed-precondition', 'Stripe is not configured. Set STRIPE_SECRET_KEY first.');
    }
    const intent = await new Stripe(secret).paymentIntents.retrieve(trip.paymentIntentId);
    if (intent.metadata.tripId !== tripId || intent.metadata.passengerId !== request.auth.uid ||
        intent.amount !== trip.estimatedCostCents || intent.currency !== trip.currency) {
      throw new HttpsError('failed-precondition', 'Payment details do not match this trip.');
    }
    if (intent.status !== 'succeeded') return { paid: false, status: intent.status };

    await tripRef.update({ paymentStatus: 'paid', paidAt: Date.now(), updatedAt: Date.now() });
    return { paid: true };
  }
);

export const cancelTravelTrip = onCall(
  { secrets: [stripeSecret] },
  async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to cancel a trip.');
    const tripId = request.data?.tripId;
    if (typeof tripId !== 'string' || tripId.length < 1 || tripId.length > 128) {
      throw new HttpsError('invalid-argument', 'A valid trip ID is required.');
    }
    const reason = typeof request.data?.reason === 'string' ? request.data.reason.trim().slice(0, 300) : '';
    const tripRef = db.doc(`travelTrips/${tripId}`);
    const tripSnapshot = await tripRef.get();
    const trip = tripSnapshot.data();
    if (!tripSnapshot.exists || trip?.passengerId !== request.auth.uid) {
      throw new HttpsError('not-found', 'Trip not found.');
    }
    if (trip.status === 'cancelled') return { success: true, paymentStatus: trip.paymentStatus };
    if (!['requested', 'accepted'].includes(String(trip.status))) {
      throw new HttpsError('failed-precondition', 'This trip can no longer be cancelled.');
    }

    let paymentStatus = trip.paymentStatus ?? 'unpaid';
    if (typeof trip.paymentIntentId === 'string') {
      const secret = stripeSecret.value();
      if (!secret.startsWith('sk_test_') && !secret.startsWith('sk_live_')) {
        throw new HttpsError('failed-precondition', 'Stripe is not configured. Set STRIPE_SECRET_KEY first.');
      }
      const stripe = new Stripe(secret);
      const result = await resolveCancellationPayment(stripe, trip.paymentIntentId, tripId, request.auth.uid);
      if ('error' in result) {
        throw new HttpsError('failed-precondition', result.error);
      }
      paymentStatus = result.paymentStatus;
      if (result.refundId) {
        await tripRef.update({
          status: 'cancelled',
          paymentStatus,
          refundId: result.refundId,
          cancellationReason: reason || 'Cancelled by passenger',
          updatedAt: Date.now(),
        });
        return { success: true, paymentStatus };
      }
    } else if (paymentStatus === 'paid') {
      throw new HttpsError('failed-precondition', 'Payment record is incomplete; support must review this trip.');
    }
    await tripRef.update({
      status: 'cancelled',
      paymentStatus,
      cancellationReason: reason || 'Cancelled by passenger',
      updatedAt: Date.now(),
    });
    return { success: true, paymentStatus };
  }
);

function requireSchoolDriverProfile(profile: Record<string, unknown> | undefined): void {
  const schoolRole = profile?.schoolRole ?? profile?.role;
  if (!profile || profile.primaryService === 'travel' || schoolRole !== 'driver') {
    throw new HttpsError('permission-denied', 'A school driver account is required.');
  }
}

function isValidLocalTripDate(date: unknown): date is string {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsedDate = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === date;
}

/** Create or reuse the bus's single active school trip. */
export const startSchoolTrip = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in before starting a school trip.');
  const busId = request.data?.busId;
  const date = request.data?.date;
  const shift = request.data?.shift;
  if (typeof busId !== 'string' || !busId.trim() || busId.length > 128 ||
      !isValidLocalTripDate(date) || (shift !== 'AM' && shift !== 'PM')) {
    throw new HttpsError('invalid-argument', 'Bus, date, and shift are required to start a trip.');
  }
  const driverId = request.auth.uid;
  const normalizedBusId = busId.trim();
  const busRef = db.doc(`buses/${normalizedBusId}`);
  const userRef = db.doc(`users/${driverId}`);
  const lockRef = db.doc(`schoolBusTripLocks/${normalizedBusId}`);
  const tripRef = db.collection('trips').doc();
  const tripId = await db.runTransaction(async (transaction) => {
    const [busSnapshot, lockSnapshot, activeTrips, userSnapshot] = await Promise.all([
      transaction.get(busRef),
      transaction.get(lockRef),
      transaction.get(db.collection('trips')
        .where('busId', '==', normalizedBusId)
        .where('status', '==', 'in_progress')),
      transaction.get(userRef),
    ]);
    requireSchoolDriverProfile(userSnapshot.data());
    if (!busSnapshot.exists) throw new HttpsError('not-found', 'Bus not found.');
    const bus = busSnapshot.data() ?? {};
    if (getBusAssignment(bus).driverId !== driverId) {
      throw new HttpsError('permission-denied', 'You are not the assigned driver for this bus.');
    }
    if (typeof bus.routeId !== 'string' || !bus.routeId) {
      throw new HttpsError('failed-precondition', 'This bus does not have an assigned route.');
    }
    const routeSnapshot = await transaction.get(db.doc(`routes/${bus.routeId}`));
    if (!routeSnapshot.exists) throw new HttpsError('failed-precondition', 'The assigned route no longer exists.');

    if (lockSnapshot.exists && activeTrips.size === 1) {
      const activeTripId = lockSnapshot.get('tripId');
      if (typeof activeTripId === 'string') {
        const lockedTrip = activeTrips.docs.find((trip) => trip.id === activeTripId);
        if (lockedTrip && lockedTrip.data().driverId === driverId) return activeTripId;
      }
    }

    if (!activeTrips.empty) {
      if (activeTrips.size !== 1 || activeTrips.docs[0].data().driverId !== driverId) {
        throw new HttpsError('failed-precondition', 'An active trip already exists for this bus.');
      }
      const existingTripId = activeTrips.docs[0].id;
      transaction.set(lockRef, { tripId: existingTripId, driverId, updatedAt: Date.now() });
      return existingTripId;
    }

    const now = Date.now();
    transaction.create(tripRef, {
      busId: normalizedBusId,
      routeId: bus.routeId,
      driverId,
      date,
      shift,
      startTime: now,
      status: 'in_progress',
      createdAt: now,
      updatedAt: now,
    });
    transaction.set(lockRef, { tripId: tripRef.id, driverId, updatedAt: now });
    return tripRef.id;
  });
  return { tripId };
});

/** Complete a driver's active school trip and release the bus lock atomically. */
export const finishSchoolTrip = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in before ending a school trip.');
  const tripId = request.data?.tripId;
  if (typeof tripId !== 'string' || !tripId.trim() || tripId.length > 128) {
    throw new HttpsError('invalid-argument', 'A valid trip ID is required.');
  }
  const driverId = request.auth.uid;
  const tripRef = db.doc(`trips/${tripId}`);
  const userRef = db.doc(`users/${driverId}`);
  return db.runTransaction(async (transaction) => {
    const [tripSnapshot, userSnapshot] = await Promise.all([
      transaction.get(tripRef),
      transaction.get(userRef),
    ]);
    requireSchoolDriverProfile(userSnapshot.data());
    if (!tripSnapshot.exists) throw new HttpsError('not-found', 'Trip not found.');
    const trip = tripSnapshot.data() ?? {};
    if (trip.driverId !== driverId) {
      throw new HttpsError('permission-denied', 'You can only end your own school trip.');
    }
    if (typeof trip.busId !== 'string' || !trip.busId) {
      throw new HttpsError('failed-precondition', 'The trip has no valid bus assignment.');
    }
    const lockRef = db.doc(`schoolBusTripLocks/${trip.busId}`);
    const lockSnapshot = await transaction.get(lockRef);
    if (trip.status !== 'in_progress') {
      if (trip.status === 'completed') {
        if (lockSnapshot.exists && lockSnapshot.get('tripId') === tripId) transaction.delete(lockRef);
        return { success: true };
      }
      throw new HttpsError('failed-precondition', 'This trip is not active.');
    }

    const now = Date.now();
    transaction.update(tripRef, { status: 'completed', endTime: now, updatedAt: now });
    if (lockSnapshot.exists && lockSnapshot.get('tripId') === tripId) {
      transaction.delete(lockRef);
    }
    return { success: true };
  });
});

function getBusAssignment(data: Record<string, unknown> | undefined) {
  const bus = data ?? {};
  const attendants = Array.isArray(bus.assignedAttendants)
    ? bus.assignedAttendants.filter((uid): uid is string => typeof uid === 'string')
    : [];
  return {
    driverId: typeof bus.driverId === 'string'
      ? bus.driverId
      : (typeof bus.assignedDriver === 'string' ? bus.assignedDriver : null),
    attendantIds: attendants,
  };
}

export const assignSchoolBusFleet = onCall(async (request) => {
  if (!request.auth || !isAdminRequest(request)) {
    throw new HttpsError('permission-denied', 'Only an administrator can assign school fleet staff.');
  }
  const busId = request.data?.busId;
  const driverId = request.data?.driverId == null ? null : request.data.driverId;
  const routeId = request.data?.routeId == null ? null : request.data.routeId;
  const attendantIds = request.data?.attendantIds ?? [];
  if (typeof busId !== 'string' || !busId.trim() || busId.length > 128 ||
      (driverId !== null && (typeof driverId !== 'string' || driverId.length > 128)) ||
      (routeId !== null && (typeof routeId !== 'string' || routeId.length > 128)) ||
      !Array.isArray(attendantIds) || attendantIds.length > 10 ||
      attendantIds.some((uid: unknown) => typeof uid !== 'string' || uid.length > 128)) {
    throw new HttpsError('invalid-argument', 'Bus and staff assignments are invalid.');
  }
  const normalizedBusId = busId.trim();
  const normalizedDriverId = typeof driverId === 'string' ? driverId.trim() || null : null;
  const normalizedRouteId = typeof routeId === 'string' ? routeId.trim() || null : null;
  const normalizedAttendants = [...new Set((attendantIds as string[]).map((uid) => uid.trim()))];
  if (normalizedAttendants.some((uid) => !uid) ||
      (normalizedDriverId && normalizedAttendants.includes(normalizedDriverId))) {
    throw new HttpsError('invalid-argument', 'A staff member cannot be assigned twice to the same bus.');
  }

  const candidateIds = [...new Set([...(normalizedDriverId ? [normalizedDriverId] : []), ...normalizedAttendants])];
  const result = await db.runTransaction(async (transaction) => {
    const allBusesSnapshot = await transaction.get(db.collection('buses'));
    const candidateSnapshots = await Promise.all(candidateIds.map((uid) => transaction.get(db.doc(`users/${uid}`))));
    const activeTrips = await transaction.get(db.collection('trips')
      .where('busId', '==', normalizedBusId)
      .where('status', '==', 'in_progress'));
    const targetTripLock = await transaction.get(db.doc(`schoolBusTripLocks/${normalizedBusId}`));
    const routeSnapshot = normalizedRouteId ? await transaction.get(db.doc(`routes/${normalizedRouteId}`)) : null;
    const targetSnapshot = allBusesSnapshot.docs.find((bus) => bus.id === normalizedBusId);
    if (!targetSnapshot) throw new HttpsError('not-found', 'Bus not found.');
    if (normalizedRouteId && !routeSnapshot?.exists) throw new HttpsError('not-found', 'Route not found.');
    const targetData = targetSnapshot.data();
    const currentAttendants = Array.isArray(targetData.assignedAttendants)
      ? targetData.assignedAttendants.filter((uid: unknown): uid is string => typeof uid === 'string')
      : [];
    const assignmentsChanged = (targetData.driverId ?? null) !== normalizedDriverId ||
      (targetData.routeId ?? null) !== normalizedRouteId ||
      JSON.stringify([...currentAttendants].sort()) !== JSON.stringify([...normalizedAttendants].sort());
    if ((activeTrips.size || targetTripLock.exists) && assignmentsChanged) {
      throw new HttpsError('failed-precondition', 'End the active trip before changing this bus assignment.');
    }

    const candidateProfiles = new Map<string, Record<string, unknown>>();
    candidateIds.forEach((uid, index) => {
      const profile = candidateSnapshots[index].data();
      if (!candidateSnapshots[index].exists || !profile) {
        throw new HttpsError('not-found', `Staff profile ${uid} was not found.`);
      }
      const schoolRole = profile.schoolRole ?? profile.role;
      if (profile.primaryService === 'travel' ||
          (uid === normalizedDriverId ? schoolRole !== 'driver' : schoolRole !== 'attendant')) {
        throw new HttpsError('failed-precondition', `Staff profile ${uid} does not have the required school role.`);
      }
      candidateProfiles.set(uid, profile);
    });

    const nextBusData = new Map<string, Record<string, unknown>>();
    for (const busSnapshot of allBusesSnapshot.docs) {
      const busData = busSnapshot.data();
      const oldAttendants = Array.isArray(busData.assignedAttendants)
        ? busData.assignedAttendants.filter((uid: unknown): uid is string => typeof uid === 'string')
        : [];
      const isTarget = busSnapshot.id === normalizedBusId;
      const shouldRemoveStaff = (uid: string) => candidateIds.includes(uid) && !isTarget;
      const assignedAttendants = isTarget
        ? normalizedAttendants
        : oldAttendants.filter((uid) => !shouldRemoveStaff(uid));
      const nextDriverId = isTarget
        ? normalizedDriverId
        : (typeof busData.driverId === 'string' && candidateIds.includes(busData.driverId) ? null : busData.driverId ?? null);
      const nextDriverName = isTarget && normalizedDriverId
        ? String(candidateProfiles.get(normalizedDriverId)?.displayName ?? 'School Driver').slice(0, 120)
        : (isTarget ? null : (nextDriverId === null ? null : busData.driverName ?? null));
      if (isTarget || nextDriverId !== (busData.driverId ?? null) ||
          JSON.stringify(assignedAttendants) !== JSON.stringify(oldAttendants)) {
        nextBusData.set(busSnapshot.id, {
          ...busData,
          driverId: nextDriverId,
          driverName: nextDriverName,
          assignedAttendants,
          ...(isTarget ? { routeId: normalizedRouteId } : {}),
          updatedAt: Date.now(),
        });
      }
    }

    const changedSourceBuses = [...nextBusData.keys()].filter((id) => id !== normalizedBusId);
    const sourceActiveTrips = await Promise.all(changedSourceBuses.map((id) =>
      transaction.get(db.collection('trips').where('busId', '==', id).where('status', '==', 'in_progress'))
    ));
    const sourceTripLocks = await Promise.all(changedSourceBuses.map((id) =>
      transaction.get(db.doc(`schoolBusTripLocks/${id}`))
    ));
    if (sourceActiveTrips.some((trips) => !trips.empty) || sourceTripLocks.some((lock) => lock.exists)) {
      throw new HttpsError('failed-precondition', 'End the active trip before moving staff from another bus.');
    }

    const affectedStaffIds = new Set<string>(candidateIds);
    const oldTarget = targetSnapshot.data();
    if (typeof oldTarget.driverId === 'string') affectedStaffIds.add(oldTarget.driverId);
    if (Array.isArray(oldTarget.assignedAttendants)) {
      oldTarget.assignedAttendants.filter((uid: unknown): uid is string => typeof uid === 'string')
        .forEach((uid: string) => affectedStaffIds.add(uid));
    }
    const affectedProfiles = await Promise.all([...affectedStaffIds].map((uid) => transaction.get(db.doc(`users/${uid}`))));
    const assignedBusByUid = new Map<string, string>();
    for (const [affectedBusId, data] of nextBusData) {
      if (typeof data.driverId === 'string') assignedBusByUid.set(data.driverId, affectedBusId);
      if (Array.isArray(data.assignedAttendants)) {
        for (const uid of data.assignedAttendants) if (typeof uid === 'string') assignedBusByUid.set(uid, affectedBusId);
      }
    }

    for (const [changedBusId, data] of nextBusData) {
      const { driverId: nextDriverId, driverName: nextDriverName, assignedAttendants: nextAttendants, routeId: nextRouteId, updatedAt } = data;
      transaction.update(db.doc(`buses/${changedBusId}`), {
        driverId: nextDriverId,
        driverName: nextDriverName,
        assignedAttendants: nextAttendants,
        routeId: nextRouteId ?? null,
        updatedAt,
      });
    }
    [...affectedStaffIds].forEach((uid, index) => {
      if (affectedProfiles[index].exists) {
        transaction.update(db.doc(`users/${uid}`), {
          assignedBusId: assignedBusByUid.get(uid) ?? null,
          updatedAt: Date.now(),
        });
      }
    });
    return { busId: normalizedBusId, driverId: normalizedDriverId, attendantIds: normalizedAttendants, routeId: normalizedRouteId };
  });

  return { success: true, ...result };
});

async function syncSchoolStaffProfileAssignment(userId: string): Promise<void> {
  const userRef = db.doc(`users/${userId}`);
  await db.runTransaction(async (transaction) => {
    const user = await transaction.get(userRef);
    if (!user.exists) return;
    const userData = user.data() ?? {};
    const schoolRole = userData.schoolRole ?? userData.role;
    if (!['driver', 'attendant'].includes(String(schoolRole)) || userData.primaryService === 'travel') return;
    const [driverBuses, attendantBuses] = await Promise.all([
      transaction.get(db.collection('buses').where('driverId', '==', userId).limit(1)),
      transaction.get(db.collection('buses').where('assignedAttendants', 'array-contains', userId).limit(1)),
    ]);
    const busId = driverBuses.docs[0]?.id ?? attendantBuses.docs[0]?.id ?? null;
    if (userData.assignedBusId !== busId) {
      transaction.update(userRef, { assignedBusId: busId, updatedAt: Date.now() });
    }
  });
}

async function syncRealtimeBusAssignment(busId: string): Promise<Record<string, unknown> | undefined> {
  const assignmentRef = realtimeDb.ref(`busAssignments/${busId}`);
  const reservation = await assignmentRef.transaction((current) => ({
    revision: (typeof current?.revision === 'number' ? current.revision : 0) + 1,
  }));
  const revision = reservation.snapshot.val().revision as number;
  const bus = await db.doc(`buses/${busId}`).get();
  const busData = bus.data();
  const assignment = getBusAssignment(busData);
  // Returning the current value forces a server comparison even when the SDK's cache is empty.
  await assignmentRef.transaction((current) =>
    current?.revision === revision ? { ...assignment, revision } : current
  );
  return busData;
}

export const syncBusRealtimeAssignment = onDocumentWritten(
  { document: 'buses/{busId}', retry: true },
  async (event) => {
    const busId = event.params.busId;
    const beforeBus = event.data?.before.data();
    const afterBus = event.data?.after.data();
    const currentBus = await syncRealtimeBusAssignment(busId);
    const staffIds = new Set<string>();
    for (const bus of [beforeBus, afterBus, currentBus]) {
      const assignment = getBusAssignment(bus);
      if (assignment.driverId) staffIds.add(assignment.driverId);
      assignment.attendantIds.forEach((uid) => staffIds.add(uid));
    }
    await Promise.all([...staffIds].map(async (uid) => {
      await syncSchoolStaffProfileAssignment(uid);
      await syncParentBusAccess(uid);
    }));

    const parentIds = new Set<string>();
    const routeIds = new Set<string>();
    for (const bus of [beforeBus, afterBus, currentBus]) {
      if (Array.isArray(bus?.parentIds)) {
        bus.parentIds.filter((uid: unknown): uid is string => typeof uid === 'string')
          .forEach((uid: string) => parentIds.add(uid));
      }
      if (typeof bus?.routeId === 'string') routeIds.add(bus.routeId);
    }
    await Promise.all([...parentIds].map(syncParentBusAccess));
    await Promise.all([...routeIds].map(syncRouteParentIds));
  }
);

async function syncParentBusAccess(parentId: string): Promise<void> {
  const accessRef = realtimeDb.ref(`userBusAccess/${parentId}`);
  const reservation = await accessRef.transaction((current) => ({
    revision: (typeof current?.revision === 'number' ? current.revision : 0) + 1,
  }));
  const revision = reservation.snapshot.val().revision as number;
  const parentSnapshot = await db.doc(`users/${parentId}`).get();
  let buses: Record<string, boolean> = {};
  if (parentSnapshot.exists) {
    const [parentBuses, driverBuses, attendantBuses] = await Promise.all([
      db.collection('buses').where('parentIds', 'array-contains', parentId).get(),
      db.collection('buses').where('driverId', '==', parentId).get(),
      db.collection('buses').where('assignedAttendants', 'array-contains', parentId).get(),
    ]);
    buses = Object.fromEntries(
      [...parentBuses.docs, ...driverBuses.docs, ...attendantBuses.docs].map((bus) => [bus.id, true])
    );
  }
  await accessRef.transaction((current) =>
    current?.revision === revision ? { revision, buses } : current
  );
}

async function syncBusParentIds(busId: string): Promise<void> {
  const busRef = db.doc(`buses/${busId}`);
  const result = await db.runTransaction(async (transaction) => {
    const busSnapshot = await transaction.get(busRef);
    if (!busSnapshot.exists) return null;
    const routeId = busSnapshot.data()?.routeId;
    const oldParentIds = Array.isArray(busSnapshot.data()?.parentIds)
      ? busSnapshot.data()?.parentIds.filter((uid: unknown): uid is string => typeof uid === 'string')
      : [];
    const childQueries = await Promise.all(
      ['defaultBusId', 'assignedBusId', 'busId', 'assignedBus'].map((field) =>
        transaction.get(db.collectionGroup('children').where(field, '==', busId))
      )
    );
    const parentIds = new Set<string>();
    for (const querySnapshot of childQueries) {
      for (const child of querySnapshot.docs) {
        const ownerId = child.ref.parent.parent?.id;
        if (ownerId) parentIds.add(ownerId);
        const guardians = child.data().guardianIds;
        if (Array.isArray(guardians)) {
          guardians.filter((uid): uid is string => typeof uid === 'string').forEach((uid) => parentIds.add(uid));
        }
      }
    }
    const nextParentIds = [...parentIds].sort();
    if (JSON.stringify([...oldParentIds].sort()) !== JSON.stringify(nextParentIds)) {
      transaction.update(busRef, { parentIds: nextParentIds, updatedAt: Date.now() });
    }
    return { oldParentIds, nextParentIds, routeId };
  });
  if (!result) return;
  await Promise.all([...new Set([...result.oldParentIds, ...result.nextParentIds])].map(syncParentBusAccess));
  if (typeof result.routeId === 'string') await syncRouteParentIds(result.routeId);
}

async function syncRouteParentIds(routeId: string): Promise<void> {
  await db.runTransaction(async (transaction) => {
    const routeRef = db.collection('routes').doc(routeId);
    const route = await transaction.get(routeRef);
    if (!route.exists) return;
    const buses = await transaction.get(db.collection('buses').where('routeId', '==', routeId));
    const parentIds = new Set<string>();
    for (const bus of buses.docs) {
      const ids = bus.data().parentIds;
      if (Array.isArray(ids)) {
        ids.filter((uid): uid is string => typeof uid === 'string').forEach((uid) => parentIds.add(uid));
      }
    }
    const nextParentIds = [...parentIds].sort();
    const current = Array.isArray(route.data()?.parentIds)
      ? route.data()?.parentIds.filter((uid: unknown): uid is string => typeof uid === 'string')
      : [];
    if (JSON.stringify([...current].sort()) !== JSON.stringify(nextParentIds)) {
      transaction.update(routeRef, { parentIds: nextParentIds, updatedAt: Date.now() });
    }
  });
}

export const syncRouteParentAccess = onDocumentWritten({ document: 'routes/{routeId}', retry: true }, async (event) => {
  if (event.data?.after.exists) await syncRouteParentIds(event.params.routeId);
});

export const syncParentAccessFromProfile = onDocumentWritten({ document: 'users/{userId}', retry: true }, async (event) => {
  await syncParentBusAccess(event.params.userId);
});

export const syncParentAccessFromChild = onDocumentWritten(
  { document: 'users/{parentId}/children/{childId}', retry: true },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    const busIds = new Set<string>();
    for (const child of [before, after]) {
      if (!child) continue;
      for (const busId of [child.assignedBusId, child.defaultBusId, child.busId, child.assignedBus]) {
        if (typeof busId === 'string' && busId.length > 0) busIds.add(busId);
      }
    }
    await Promise.all([...busIds].map(syncBusParentIds));
    await syncParentBusAccess(event.params.parentId);
  }
);

/** Publish only non-sensitive driver fields for passenger discovery. */
async function writePublicDriverProfile(driverId: string, driver: Record<string, unknown>): Promise<void> {
  const publicRef = db.doc(`drivers_public/${driverId}`);
  const publicProfile: Record<string, unknown> = {
    id: driverId,
    firstName: driver.firstName ?? '',
    lastName: driver.lastName ?? '',
    verificationStatus: driver.verificationStatus ?? 'pending',
    isAvailable: driver.isAvailable === true,
    totalTrips: typeof driver.totalTrips === 'number' ? driver.totalTrips : 0,
    rating: typeof driver.rating === 'number' ? driver.rating : 0,
    updatedAt: Date.now(),
  };
  if (typeof driver.photoURL === 'string') publicProfile.photoURL = driver.photoURL;
  if (typeof driver.acceptanceRate === 'number') publicProfile.acceptanceRate = driver.acceptanceRate;
  if (typeof driver.lastActive === 'number') publicProfile.lastActive = driver.lastActive;
  await publicRef.set(publicProfile);
}

export const syncPublicDriverProfile = onDocumentWritten('drivers/{driverId}', async (event) => {
  const after = event.data?.after;
  if (!after?.exists) {
    await db.doc(`drivers_public/${event.params.driverId}`).delete();
    return;
  }
  await writePublicDriverProfile(event.params.driverId, after.data() ?? {});
});

/** Run once after deploying to populate RTDB assignment mirrors for existing records. */
export const rebuildRealtimeAccessMaps = onCall(async (request) => {
  if (!request.auth || !isAdminRequest(request)) {
    throw new HttpsError('permission-denied', 'Admin access is required.');
  }

  const buses = await db.collection('buses').get();
  await Promise.all(buses.docs.map(async (bus) => {
    await db.runTransaction(async (transaction) => {
      const current = await transaction.get(bus.ref);
      const data = current.data();
      if (data && typeof data.assignedDriver === 'string') {
        transaction.update(bus.ref, {
          driverId: typeof data.driverId === 'string' ? data.driverId : data.assignedDriver,
          assignedDriver: FieldValue.delete(),
        });
      }
    });
    await syncRealtimeBusAssignment(bus.id);
    await syncBusParentIds(bus.id);
  }));
  const drivers = await db.collection('drivers').get();
  await Promise.all(drivers.docs.map((driver) => writePublicDriverProfile(driver.id, driver.data())));
  const parents = await db.collection('users').where('role', '==', 'parent').get();
  const users = await db.collection('users').get();
  const schoolStaff = users.docs.filter((user) => {
    const data = user.data();
    return data.primaryService !== 'travel' && ['driver', 'attendant'].includes(String(data.schoolRole ?? data.role));
  });
  await Promise.all(schoolStaff.map(async (user) => {
    await syncSchoolStaffProfileAssignment(user.id);
  }));
  await Promise.all(users.docs.map((user) => syncParentBusAccess(user.id)));

  return { success: true, buses: buses.size, parents: parents.size, schoolStaff: schoolStaff.length, drivers: drivers.size };
});
