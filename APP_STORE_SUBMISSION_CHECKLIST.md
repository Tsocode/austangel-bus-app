# Store release readiness checklist

This checklist was updated on December 6, 2026; it is not an exhaustive audit. Items are not marked complete based only on source files or successful compilation.

## Product verification

- [ ] Follow the [iPhone holistic test runbook](docs/IPHONE_HOLISTIC_TEST_RUNBOOK.md) with disposable role accounts; capture screenshots only at its evidence checkpoints and record each result as pass, fail, or blocked.
- [ ] Run account creation, sign-in, role-specific navigation, and sign-out on iOS and Android builds.
- [ ] Verify school bus assignment, foreground GPS, live map updates, roster visibility, check-in writes, and speed visibility with separate parent/driver/attendant/admin accounts. School speed now uses a driver/admin-only Realtime Database path; verify parent and attendant screens do not show it after refreshing the app.
- [ ] Confirm how off-app travel booking, payment, and customer support will work; verify fare display and any supported driver tracking on physical devices. New in-app ride requests remain disabled.
- [ ] Confirm app behavior on denied/revoked location permission, unavailable GPS, offline network, and stale bus positions.
- [ ] Resolve all release-blocking errors and document supported devices/OS versions.

## Firebase and credentials

- [ ] Confirm production Auth providers, Firestore rules/indexes, Realtime Database rules, Functions, IAM, and App Check configuration. Firestore indexes deployed successfully on December 2, 2026; the Firestore rules and Realtime Database rules were deployed earlier. Callable Functions are deployed, including `promoteToAdmin`, which previously had a missing Cloud Run service. The five Firestore event-trigger Functions in `us-east1` deployed successfully on December 2 after confirming the Eventarc service agent has the Eventarc Service Agent role. Run the access-map backfill and verify App Check and end-to-end production behavior.
- [ ] Review authorization with automated allow/deny cases and an independent rules/security review. Local Firestore emulator allow/deny cases cover parent ownership, assigned school staff, self-promotion denial, server-issued admin claim enforcement, passenger trip isolation, verified travel-driver visibility, and server-only booking creation. Local Realtime Database cases cover school speed access and embedded-speed rejection; broader RTDB coverage and an independent security review remain.
- [ ] Use production-only secrets in Secret Manager; verify no development credentials or test pricing are deployed.
- [ ] Restrict Google Maps API keys by application and API; verify Android map rendering and decide whether iOS should use Apple Maps or Google Maps.
- [ ] Set appropriate Firebase budgets, monitoring, backups, and incident response contacts.

## Privacy, legal, and payments

- [ ] Verify the owner-provided operator name against CAC records, confirm the privacy/support mailbox is monitored, confirm launch jurisdictions, and publish the reviewed privacy notice and terms. The owner has identified Nigeria, the United States, and the United Kingdom as provisional markets; wider distribution is not yet confirmed. The documents remain drafts: child-data consent/authorization, retention periods, and legal review are outstanding. Do not use real student data until the operator and school establish the required safeguards.
- [ ] Verify in-app account deletion, including associated personal data and legally required retention; `deleteMyAccount` is deployed and the source includes password reauthentication, active-trip safeguards, profile/location deletion, assignment cleanup, and de-identification of retained check-in events. Test the deployed flow using a dedicated test account before store submission; see Apple's
  [account deletion guidance](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion).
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
- Expo account/project access is confirmed, but there are no iOS EAS builds or
  iOS signing credentials. TestFlight therefore has not been set up.
- The checked-in Android release configuration no longer explicitly uses the
  debug signing key. EAS-managed Android signing and a production AAB are now
  verified. Physical Android installation/testing and Google Play submission
  remain outstanding.
- The latest full Jest suite passes (28 suites, 153 tests), root TypeScript
  checking passes, Functions compile, and web export produces 42 static routes.
  Expo Doctor passes 19/20 checks; its remaining warning concerns checked-in
  native folders and app-config sync. Lint has
  no errors (7 native dynamic-import warnings). A non-breaking npm audit fix
  removed the critical Windows `cross-spawn` finding, but the production
  dependency audit run on December 5, 2026 reports eight findings (four high,
  four moderate), including high-severity `@grpc/grpc-js` advisories in Firebase's
  dependency tree. Do not force a breaking downgrade; schedule compatible
  dependency upgrades and re-run the release checks.
- On December 6, standalone runtime validation completed a fresh root `npm ci`
  and passed all five assertions: TypeScript, 62/62 Jest tests, Functions build,
  web export, and the `/privacy` HTTP probe. The missing React Native Jest and
  Metro configuration peers are explicitly pinned to 0.88.1 and the lockfile
  was updated. One intervening validation attempt timed out during setup;
  subsequent clean setup and all assertions passed. Expo also exported Android
  and iOS JavaScript bundles. These checks do not replace signed `.aab`/`.ipa`
  builds, real-device testing, or store review.
- Functions dependency audit updates removed the reported high-severity
  `websocket-driver` issue. The December 5, 2026 production audit reports seven
  moderate findings in the Functions dependency tree, including `uuid` below
  11.1.1; the suggested automatic fix requires a breaking Firebase Admin SDK
  upgrade.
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
  trip. Verify these behaviors during real network loss and recovery.
- Driver trip controls and both staff check-in screens suppress repeated taps
  while a write is pending. This is not a server-side uniqueness guarantee:
  simultaneous starts from different devices or a stale trip snapshot can
  still create duplicate trips and need a server-enforced solution.
- Driver and attendant screens report school roster, trip, and check-in listener
  failures or initial-snapshot timeouts and provide a retry; assignment reads
  also time out rather than loading indefinitely. Actions remain disabled until
  the relevant snapshots arrive. Firestore snapshots can be cached and are not
  proof of current server state. Retrying reloads the feeds and pauses driver
  GPS until trip status is available again; verify this on real devices.
- School speed now uses a separately permissioned Realtime Database path. The production rules are deployed; source needs a fresh app session and role-by-role iPhone verification. Driver app startup removes any legacy embedded speed field from the shared location record.
- Self-service deletion is deployed but not yet verified end-to-end in production.
  The current client reports successful deletion separately from any subsequent
  local cleanup failure; this change still needs a release build and device test.
  Automatic data-retention cleanup remains unconfigured.
- The privacy/terms drafts and in-app notice still require service-owner and legal review. The owner supplied an operator name and privacy/support email; verify the exact CAC name and mailbox monitoring. No support phone is configured. Child-data consent/authorization capture and automated retention cleanup are not implemented; store disclosure forms and a public policy URL remain incomplete. Do not use real student data until the operator and school have established the required safeguards.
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
