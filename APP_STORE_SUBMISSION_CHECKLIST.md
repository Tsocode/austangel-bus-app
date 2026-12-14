# Store release readiness checklist

This checklist was updated on December 10, 2026; it is not an exhaustive audit. Items are not marked complete based only on source files or successful compilation.

## Product verification

- [ ] Follow the [iPhone holistic test runbook](docs/IPHONE_HOLISTIC_TEST_RUNBOOK.md) with disposable role accounts; capture screenshots only at its evidence checkpoints and record each result as pass, fail, or blocked. The owner reports Travel sign-in, saved pickup selection, booking-form navigation, school-trip start/finish, and live tracking working on the current iPhone development app; these do not cover the full role, permission, offline, or signed-build matrix (see `docs/TEST_REPORT.md`).
- [ ] Run account creation, sign-in, role-specific navigation, and sign-out on iOS and Android builds.
- [ ] Verify school bus assignment, foreground GPS, live map updates, roster visibility, check-in writes, and speed visibility with separate parent/driver/attendant/admin accounts. School speed now uses a driver/admin-only Realtime Database path; verify parent and attendant screens do not show it after refreshing the app.
- [ ] Confirm how off-app travel booking, payment, and customer support will work; verify fare display and any supported driver tracking on physical devices. New in-app ride requests remain disabled.
- [ ] Confirm app behavior on denied/revoked location permission, unavailable GPS, offline network, and stale bus positions. The owner reports that the iPhone permission-denial path worked; re-enable/recovery and the other device/network cases remain to be checked.
- [ ] Resolve all release-blocking errors and document supported devices/OS versions.

## Firebase and credentials

- [ ] Confirm production Auth providers, Firestore rules/indexes, Realtime Database rules, Functions, IAM, and App Check configuration. Firestore indexes deployed successfully on December 2, 2026; the Firestore rules and Realtime Database rules were deployed earlier. Callable Functions are deployed, including `promoteToAdmin`, which previously had a missing Cloud Run service. The five Firestore event-trigger Functions in `us-east1` deployed successfully on December 2 after confirming the Eventarc service agent has the Eventarc Service Agent role. Run the access-map backfill and verify App Check and end-to-end production behavior.
- [ ] Review authorization with automated allow/deny cases and an independent rules/security review. Local Firestore emulator allow/deny cases cover parent ownership, assigned school staff, self-promotion denial, server-issued admin claim enforcement, passenger trip isolation, verified travel-driver visibility, and server-only booking creation. Local Realtime Database cases cover school speed access and embedded-speed rejection; broader RTDB coverage and an independent security review remain.
- [ ] Use production-only secrets in Secret Manager; verify no development credentials or test pricing are deployed.
- [ ] Restrict Google Maps API keys by application and API; verify Android map rendering and decide whether iOS should use Apple Maps or Google Maps.
- [ ] Set appropriate Firebase budgets, monitoring, backups, and incident response contacts.

## Privacy, legal, and payments

- [ ] Confirm the CAC certificate/extract matches AUSTANGEL NIGERIA LIMITED, RC 496600, and verifies the exact registered address. CAC Public Search showed the company as active; the owner provided House B4, Carlton Gate, Chevron Drive, Lekki, Lagos, Nigeria 106104, but the address and building-level postal code still need documentary/NIPOST confirmation. The owner confirmed a support mailbox receipt/reply test. Confirm actual storefront countries and publish only after child-data authority/consent, retention periods, international-transfer assessment, and legal review are settled. Do not use real student data until the operator and school establish the required safeguards.
- [ ] Verify in-app account deletion, including associated personal data and legally required retention; the owner reports the deletion flow worked on iPhone. `deleteMyAccount` includes password reauthentication, active-trip safeguards, profile/location deletion, assignment cleanup, and de-identification of retained check-in events. The custom-admin-claim guard is emulator-tested and deployed; retention/legal review and store-build verification remain. See Apple's
  [account deletion guidance](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion).
- [ ] Confirm and operate a secure process for deletion requests outside the app, monitor the support mailbox, confirm retention and backup timelines, and publish the draft `/delete-account` guidance. Local web export renders the guidance and public links, including while authentication loads or a profile fails to load. The page is not evidence that manual requests are being fulfilled or that Google Play's requirement is met.
- [ ] Define and implement data access/correction, child-data consent, retention, and backup deletion processes. De-identified attendance/trip retention and Firebase backup timelines still need owner/provider confirmation.
- [ ] Set and publish ride fares, cancellation/refund policy, taxes/fees, and customer support process; verify implementation matches the published terms.
- [ ] Complete platform privacy labels/data safety forms and applicable child/school privacy review.
- [ ] Review any historical Stripe payment or refund records before retiring the legacy payment flow. The owner says payments will be handled outside the app; in-app Stripe payment and webhook work is not a launch requirement under that direction.

## Store assets and signing

- [ ] Confirm app name, identifiers, icon, screenshots, age/content ratings, support URL, and privacy-policy URL. Expo placeholder icons were replaced with Austangel pin/bus artwork; store screenshots and final listing details remain.
- [x] Configure EAS-managed Android signing and create a production AAB for `com.tsocode.austangel` (build version 7; EAS build `9cb3f588-7c53-44ff-a772-7851f30c79a0`). Install and test it on a physical Android device before treating Android release verification as complete.
- [ ] Enroll the Apple Developer account, configure iOS signing, and create an iOS release build for TestFlight.
- [ ] Create Google Play Console listing metadata, complete required declarations, and submit the Android AAB for review.
- [ ] Build and install release candidates from the exact production configuration, then complete store review submissions.

## Current known gaps

- The Expo Router web export compiles successfully to `dist`, which is now the
  Firebase Hosting public directory. Root TypeScript checking passes. The
  existing `austangels.web.app` live channel returned HTTP 404 for `/` and
  `/privacy` when checked on December 4, 2026. The newly built output has not
  been deployed; the privacy route is still a draft requiring verification and
  review, so it is not a release-ready public policy URL.
- Firestore indexes, Firestore rules, and RTDB rules are deployed. Callable
  Functions and all five Firestore event triggers are deployed. Run the
  access-map backfill from an admin account, then verify production behavior
  with separate role accounts.
- The app lint check passes with native-only dynamic-import warnings. Local
  Firestore emulator access tests pass for the cases listed above; the tests use
  synthetic accounts and do not replace production role-account testing. Local
  Realtime Database emulator checks also confirm school bus speed reads/writes
  are limited to the assigned driver and admin; parent and attendant access is
  denied. The school location record rejects embedded speed.
- Verify profile-load retry and missing-profile recovery on real devices; users
  with incomplete account setup currently need support.
- Online travel booking and payments remain paused. The owner says payments
  will be handled outside the app; the off-app booking workflow is not yet
  specified, and the legacy Stripe flow has not been removed or reconciled.
- The local travel monitor now hides old, invalid, or mismatched-trip vehicle
  locations and uses the GPS fix time rather than the write time. Test existing
  trips on real devices, including network loss and reconnection. These client
  safeguards do not prevent competing devices or previously queued writes
  from overwriting newer locations, and they are not yet in a release build.
  Jest and local Firebase rule-emulator checks cover the new GPS behavior and
  clearing outdated optional sensor fields.
- Expo account/project access is confirmed, but there are no iOS EAS builds or
  iOS signing credentials. TestFlight therefore has not been set up.
- The checked-in Android release configuration no longer explicitly uses the
  debug signing key. EAS-managed Android signing and a production AAB are now
  verified. Physical Android installation/testing and Google Play submission
  remain outstanding.
- Local verification on December 9 passes 30 Jest suites / 181 tests, root
  TypeScript, Functions compilation, and web export with 43 static routes.
  Lint has no errors (seven native dynamic-import warnings). Production
  dependency audits report zero known vulnerabilities for the root and
  Functions production trees. The full root development-tool audit still
  reports 20 moderate findings; the suggested automatic Jest fix would change
  major versions and has not been applied. These local results do not verify
  production or physical-device behavior.
- On December 6, standalone runtime validation completed a fresh root `npm ci`
  and passed all five assertions: TypeScript, 62/62 Jest tests, Functions build,
  web export, and the `/privacy` HTTP probe. The missing React Native Jest and
  Metro configuration peers are explicitly pinned to 0.88.1 and the lockfile
  was updated. One intervening validation attempt timed out during setup;
  subsequent clean setup and all assertions passed. Expo also exported Android
  and iOS JavaScript bundles. These checks do not replace signed `.aab`/`.ipa`
  builds, real-device testing, or store review.
- The current Functions production dependency audit reports zero known
  vulnerabilities. Re-run the full audit when updating Functions development
  dependencies; do not force incompatible Firebase SDK changes to silence
  development-tool advisories.
- The Firebase account-deletion callable now has local emulator coverage for
  recent reauthentication, admin protection, active-trip blocking, Auth/profile
  removal, cleanup of shared parent references, deletion of completed passenger
  bookings, and de-identification of retained attendance events. Production
  end-to-end behavior still needs testing with a disposable account.
- Personal trip sharing and SOS alerts are unavailable; they must not be
  advertised until recipients, delivery, and failure handling are implemented
  and verified. Existing location records from older app versions remain.
- School GPS is foreground-only and has no offline queue or automatic expiry.
- The Track screen no longer labels location data with missing, invalid, old, or
  far-future timestamps as live. Fare estimates reject invalid numeric inputs
  and pricing; these changes still require deployment and device verification.
- School location listener failures and timeouts now show an unavailable state,
  and refresh retries the listener. Verify denied access, offline behavior, and
  recovery on physical devices before treating this as complete.
- Driver GPS status now waits for location and speed writes to succeed before
  reporting active and also waits for the GPS watch to start. Trip startup
  rejects stale or invalid fixes; stalled permission, location, and watch
  requests time out with a retry. A stopped GPS watch or expired fix no longer
  remains marked active. Check-ins use only recent coordinates from the current
  trip. Invalid headings are omitted and speeds outside the database's
  0-300 km/h range are cleared instead of blocking valid position updates.
  Delayed older fixes are ignored while the current fix remains fresh; this
  does not prevent competing writes from different devices.
  If no recent GPS write is confirmed for 15 seconds while fixes continue,
  a warning appears and clears after the current write is confirmed.
  Timed-out writes cannot be cancelled by this client and may still be queued
  by Firebase; this does not implement offline queue management.
  Verify these behaviors during real network loss and recovery.
- Driver trip controls and both staff check-in screens suppress repeated taps
  while a write is pending. A server-side school-trip lock is implemented in
  source and its callables have since been deployed; production still needs a
  compatible app release and the matching Firestore rules rollout.
- Driver and attendant screens now pause trip actions, check-ins, and driver
  GPS if more than one active trip is returned for the bus, and recover when
  the conflict is resolved. This does not automatically repair conflicting
  records or protect older app releases; administrators must resolve them.
- Driver and attendant screens report school roster, trip, and check-in listener
  failures or initial-snapshot timeouts and provide a retry; assignment reads
  also time out rather than loading indefinitely. Actions remain disabled until
  the relevant snapshots arrive. Firestore snapshots can be cached and are not
  proof of current server state. Retrying reloads the feeds and pauses driver
  GPS until trip status is available again; verify this on real devices.
- School speed now uses a separately permissioned Realtime Database path. The production rules are deployed; source needs a fresh app session and role-by-role iPhone verification. Driver app startup removes any legacy embedded speed field from the shared location record.
- The owner reports the in-app deletion flow succeeded on iPhone. Automated
  emulator tests also cover reauthentication, deletion, and cleanup. The new
  custom-admin-claim guard is emulator-tested and deployed; release-build
  verification remains outstanding. Automatic data-retention cleanup remains
  unconfigured.
- The privacy/terms drafts and in-app notice still require service-owner and legal review. CAC Public Search shows AUSTANGEL NIGERIA LIMITED (RC 496600) as active. The owner provided House B4, Carlton Gate, Chevron Drive, Lekki, Lagos, Nigeria 106104; verify the exact address against the CAC certificate/extract and confirm the building-level postal code with NIPOST. The owner confirmed a support mailbox receipt/reply test. No support phone is configured. Child-data authority/consent capture, transfer assessment, and automated retention cleanup are not implemented; store disclosure forms and a public policy URL remain incomplete. Do not use real student data until the operator and school have established the required safeguards.
- Real-device testing and production deployment verification are outstanding.

## Local verification update — December 7, 2026

- Root TypeScript check passed (`npx.cmd tsc --noEmit`).
- Jest passed: 28 suites and 153 tests, including public legal-route navigation checks.
- Functions TypeScript build passed (`npm.cmd --prefix functions run build`).
- Expo web static export passed and generated 42 routes, including `/privacy` and `/terms`. This only verifies local export; it does not publish the site or make draft legal text suitable for publication.
- The public web landing page now links to both draft disclosures and shows the configured support email with a reminder to verify monitoring. `/privacy` and `/terms` remain reachable for signed-out and signed-in users; protected app routes still require service selection/sign-in. The live site has not been deployed and the known live 404 remains until publication is approved.
- Lint passed with no errors and seven existing `require()` import warnings.
- Firebase Firestore and Realtime Database emulator rule checks passed for the service-switching role cases, preservation of role fields, owner-only preference writes, parent/staff access, server-issued admin claims, travel-trip isolation, and driver/admin-only school speed access. These emulator checks do not verify production IAM, deployed configuration, or live user accounts.

## Release build verification update - December 8, 2026

- EAS production environment is configured with the Firebase client settings for
  `austangels` and the OpenStreetMap provider. No admin promotion secret was
  uploaded. The production profile explicitly selects the production EAS
  environment.
- Android production AAB build succeeded for `com.tsocode.austangel`, version
  `1.0.0` / build version `7`, using EAS-managed Android signing. Build record:
  `9cb3f588-7c53-44ff-a772-7851f30c79a0`. This is an artifact build only: it has
  not been installed on a physical Android device or submitted to Google Play.
- EAS upload excludes local agent/editor tooling and local environment files.
- `@stripe/stripe-react-native` is pinned to `0.82.0` to include the upstream
  Android release-build fix for the unavailable private TapAndPay dependency.
  Expo Doctor's SDK catalog still lists `0.81.0`; the Android production build
  verifies the selected version compiles in this project.
- Verification passed: root TypeScript, 28 Jest suites / 153 tests, Functions
  TypeScript build, web static export (42 routes including `/privacy` and
  `/terms`), and npm 10 clean-install dry run. The web export is local and the
  public site remains undeployed.
- Expo Doctor reports 18/20 checks. Remaining findings are the known checked-in
  native folders plus app-config sync warning and the intentional Stripe
  0.82.0 catalog mismatch described above.
- iOS signing, TestFlight, public legal review/publication, Android device
  installation/testing, Google Play listing/submission, and final Firebase
  production-role testing remain open.
- The paused travel booking page now presents the configured support contact
  actions beside its unavailable notice, so customers can reach Austangel
  without leaving the booking flow. Verify that the support mailbox is monitored
  before launch; the off-app booking process and final support policy remain
  owner decisions.

## Engineering verification update - December 8, 2026

- Clean installs from the root and Functions lockfiles passed. The local
  workstation is running Node 26; Cloud Functions target Node 24, and the new
  GitHub Actions workflow pins Node 24 for repeatable verification.
- Firebase Admin was upgraded to 14.5.1. The unused `firebase-functions-test`
  package was removed because this repository had no tests importing it and its
  declared Admin SDK peer range excluded v14. A clean Functions production
  dependency audit reports zero vulnerabilities. This source dependency change
  affects deployed Functions only after a separately approved deployment.
- Root dependency overrides select patched `@grpc/grpc-js` 1.14.7 and
  `minimatch` 11.0.11 only under Expo's fingerprint tool. Clean root production
  dependency audit reports zero vulnerabilities. Development tooling still has
  moderate audit findings; npm's forced fix proposes incompatible Expo/Jest
  downgrades and was not used.
- The travel fare validation module no longer imports Firebase Functions at
  runtime. It throws typed domain errors, which callable handlers convert to
  Firebase `HttpsError`s. This preserves client-facing error codes while
  allowing its logic to run in Jest without pulling in Functions/Admin ESM
  dependencies.
- A read-only GitHub Actions workflow now runs production dependency audits,
  Jest, TypeScript, lint, Functions compilation, web export, iOS JavaScript
  bundling, and Firestore/Realtime Database emulator rules tests. It does not
  deploy. The workflow has been YAML-parsed and its commands passed locally;
  GitHub has not run it yet.
- Final local checks passed: 28 Jest suites / 153 tests, TypeScript, Functions
  build, web static export (42 routes), iOS JavaScript bundle export (6.6 MB),
  and Firebase emulator authorization tests. Lint has zero errors and seven
  existing dynamic `require()` warnings. Expo Doctor remains 19/20 due to the
  existing checked-in Android native project and app-config sync warning.
- Web and iOS exports are local artifacts only. No production deploy, iOS
  signed build, TestFlight upload, or physical iPhone regression run was done.

## School trip integrity update - December 8, 2026

- School trip start/end now use authenticated callable Functions. Starting a
  trip checks the assigned driver and route, serializes concurrent starts with
  a per-bus Firestore lock, and reuses the active trip on a retry by that
  driver. Ending the trip completes it and releases the lock transactionally.
- Bus reassignment checks the same locks, including buses staff are being moved
  from. Firestore client rules now restrict trip create/update to admins so
  clients cannot bypass the callable lock. Emulator tests cover driver-write
  denial and continued admin access.
- Local verification after this change passed: 28 Jest suites / 153 tests,
  root TypeScript, Functions compilation, and Firestore/Realtime Database
  emulator rules checks. `git diff --check` also passed.
- The standalone validation tool timed out during its clean-install setup and
  recorded no assertions; do not report that attempt as a clean-install pass.
- These were initially source changes only. The previously built Android AAB
  predates the callable client changes and has not been submitted. Old app
  versions would lose direct trip writes when the stricter rules take effect.
  Coordinate the Functions deployment, a compatible app release, and the rules
  rollout; rebuild the store AAB from the final source.
- A Firestore emulator check now exercises the callable handlers directly:
  concurrent starts return the same trip ID, retries and trip completion work,
  and unauthorized starts and finishes are denied. The callable response now
  matches the app's expected `{ tripId }` shape.
- Auth, Functions, Firestore, and Realtime Database emulators also verify the
  callable HTTP transport with synthetic sign-ins: unauthenticated and
  unassigned users are denied; an assigned driver can start and end a trip.
  CI is configured to run this check on Node 24. Emulator coverage does not
  replace production and physical-device verification.

## Engineering verification update - December 9, 2026

- Current local verification passed on Node 24: 30 Jest suites / 181 tests,
  TypeScript, Functions compilation, lint (zero errors; seven dynamic-import
  warnings), web static export (43 routes), and iOS JavaScript export (6.6 MB).
- Expo SDK package versions now match the SDK's recommended versions. Expo
  Doctor reports 19/20 checks; its remaining warning is that the checked-in
  Android native project may not receive all dynamic app-config changes during
  EAS builds. iOS has no checked-in native project and is generated by EAS.
- Firestore and Realtime Database emulator checks passed, including service
  preference updates without role changes, access boundaries, and school speed
  visibility. The Auth/Functions/Firestore/Realtime Database emulator test
  passed authenticated callable transport, assigned-driver authorization,
  concurrent trip starts, idempotent retries, and trip completion/lock release.
- Public account-deletion guidance and links were checked in the generated web
  export. A live HEAD check on December 9 returned 404 for `/`, `/privacy`, and
  `/delete-account` on `austangels.web.app`; hosting has not been deployed.
  Root and Functions production dependency audits each reported zero
  vulnerabilities. Development dependency advisories still need review.
- These are local checks on the current uncommitted source. No production web
  publication, signed iOS build, TestFlight upload, or remote GitHub Actions
  run was performed. The owner confirmed the iPhone school trip and live
  tracking flow before the production rules rollout; repeat the trip check once
  under the deployed rules. Deployment status is recorded below.

## School-trip production rollout - December 9, 2026

- Deployed `startSchoolTrip` and `finishSchoolTrip` to Firebase project
  `austangels`, region `us-central1`, using the current Node 24 Functions
  source. `firebase functions:list` confirmed both callable Functions are
  present after deployment.
- The owner confirmed the updated iPhone app can start/finish a school trip and
  receive live tracking before the rules cutover. These tests used the deployed
  callables. The owner repeated the start/finish test after the rules cutover
  and confirmed it still works.

## Firestore rules rollout - December 10, 2026

- Deployed only `firestore:rules` to `austangels` with
  `firebase.cmd deploy --only firestore:rules --project austangels`.
- Firestore compiled and released the rules successfully. School trip document
  create/update is now admin-only; assigned drivers use the deployed
  `startSchoolTrip` and `finishSchoolTrip` callables.
- The deploy emitted five non-blocking warnings for unused helpers and an
  invalid variable name in an unused helper. Those unused helpers were removed
  in a follow-up rules update, whose dry run and deployment compiled cleanly.
- Post-cutover iPhone start/finish test passed with an assigned QA driver and
  bus, as reported by the owner. Continue using synthetic data for testing.

## Incident assignment hardening - December 10, 2026

- Incident creation now requires the driver or attendant to be assigned to the
  referenced bus. Emulator cases pass for assigned and unassigned staff, wrong
  bus, parent, and unauthenticated callers.
- Deployed the tested Firestore rules update to `austangels`; no Functions,
  indexes, or Hosting resources were included.
