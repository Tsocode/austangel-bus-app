# Features and current limits

## School transportation

- **Parent:** manages child profiles and sees buses connected to assigned children.
- **Admin:** creates school buses and routes, assigns drivers and attendants through a callable Cloud Function, and assigns children to buses.
- **Driver:** starts and finishes a trip for the assigned bus; while the trip is active and Driver Tools is open, foreground GPS updates are written to Realtime Database at `liveLocations/{busId}`.
- **Attendant:** views the assigned bus's student roster and records boarding/drop-off events in Firestore `checkIns` during an active trip.
- **Parent map:** the native Track screen displays the current bus position when available. Expo Go on iOS uses its bundled native map; installed builds use the configured OpenStreetMap-based MapLibre map by default. The web Track screen provides a searchable place map, but does not currently show live school bus tracking.
- **Route preview:** native Track can geocode addresses with Photon and request a driving route from the public OSRM demo service. A preview route and its generated intermediate points are not administrator-created school stops or a dispatched trip.
- **Notification preferences:** Settings stores trip update, delay alert, and weekly summary preferences locally per user. Push alerts and delivered weekly summaries are not implemented.

School GPS is not a background service. If the driver closes Driver Tools, the app is suspended, location permission is denied, or connectivity is lost, updates may stop or be delayed. There is no offline upload queue or location-history playback. The latest RTDB location is not automatically expired when a trip ends.

## Travel rides

- Passengers can obtain a fare quote. New online bookings and payments are paused in the current app until the payment and refund flow is reviewed and tested.
- The server calculates fares using the admin-configured `travelPricing/current` document and estimates distance from coordinates; no turn-by-turn route or traffic calculation is included.
- Travel driver and payment flows are present in the code, but new bookings and payments are currently disabled in both the app and backend. Do not describe paid trips as available to users.
- Payment and refund state is handled by Cloud Functions and Stripe when enabled. Configure Stripe secrets and verify test payments, cancellation, refunds, and reconciliation on a development build before enabling the flow.

The app-side pause is controlled by `TRAVEL_BOOKING_ENABLED` in `constants/travelBooking.ts`. A separate backend pause in `functions/src/index.ts` blocks new bookings and payment intents after those Functions are deployed; fare quotes, payment verification, and cancellation remain available. Neither pause cancels payment intents already issued by Stripe. Review in-flight payments and do not enable live payments until cancellation and payment reconciliation issues are resolved and verified.

Dispatch does not currently provide geographic matching, availability scheduling, or automatic timeout/reassignment. Stripe asynchronous outcomes need webhook reconciliation before production use.

## Roles and data

Roles include parent, driver, attendant, admin, travel rider, and travel driver. The available screens and access are governed by Firebase Auth, Firestore rules, and server-side Functions. Do not manually edit role fields in Firestore to grant access.

The app stores profile and child records, buses, routes, trips, check-ins, travel booking/payment metadata, and current driver/bus location as needed by these flows. There is no configured automatic retention/deletion schedule. See [the Privacy Policy](../PRIVACY_POLICY.md) for details.

## Not implemented / release work

- Background school GPS collection or an offline location/check-in queue.
- Push notifications and an in-app parent/driver messaging service.
- A production data-retention job; the self-service account-deletion flow exists but still needs end-to-end verification against the deployed project.
- Production legal/privacy review, completed support/contact details, and platform store disclosures.
- End-to-end device verification of all role, GPS, maps, check-in, and Stripe flows.
