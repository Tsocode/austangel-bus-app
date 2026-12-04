# Store release readiness checklist

This checklist was updated on December 4, 2026; it is not an exhaustive audit. Items are not marked complete based only on source files or successful compilation.

## Product verification

- [ ] Follow the [iPhone holistic test runbook](docs/IPHONE_HOLISTIC_TEST_RUNBOOK.md) with disposable role accounts; capture screenshots only at its evidence checkpoints and record each result as pass, fail, or blocked.
- [ ] Run account creation, sign-in, role-specific navigation, and sign-out on iOS and Android builds.
- [ ] Verify school bus assignment, foreground GPS, live map updates, roster visibility, check-in writes, and speed visibility with separate parent/driver/attendant/admin accounts. School speed now uses a driver/admin-only Realtime Database path; verify parent and attendant screens do not show it after refreshing the app.
- [ ] Verify travel booking, fare display, Stripe test payment, cancellation/refund behavior, and driver tracking on physical devices.
- [ ] Confirm app behavior on denied/revoked location permission, unavailable GPS, offline network, and stale bus positions.
- [ ] Resolve all release-blocking errors and document supported devices/OS versions.

## Firebase and credentials

- [ ] Confirm production Auth providers, Firestore rules/indexes, Realtime Database rules, Functions, IAM, and App Check configuration. Firestore indexes deployed successfully on December 2, 2026; the Firestore rules and Realtime Database rules were deployed earlier. Callable Functions are deployed, including `promoteToAdmin`, which previously had a missing Cloud Run service. The five Firestore event-trigger Functions in `us-east1` deployed successfully on December 2 after confirming the Eventarc service agent has the Eventarc Service Agent role. Run the access-map backfill and verify App Check and end-to-end production behavior.
- [ ] Review authorization with automated allow/deny cases and an independent rules/security review. Local Firestore emulator allow/deny cases now cover parent ownership, assigned school staff, self-promotion denial, server-issued admin claim enforcement, passenger trip isolation, verified travel-driver visibility, and server-only booking creation. Realtime Database rule tests and an independent security review remain.
- [ ] Use production-only secrets in Secret Manager; verify no development credentials or test pricing are deployed.
- [ ] Restrict Google Maps API keys by application and API; verify Android map rendering and decide whether iOS should use Apple Maps or Google Maps.
- [ ] Set appropriate Firebase budgets, monitoring, backups, and incident response contacts.

## Privacy, legal, and payments

- [ ] Replace placeholder operator/contact information and publish the reviewed privacy notice and terms. On December 2, 2026, the draft documents and in-app notice were clarified to describe child photos/notes, supplied driver-license details, external phone/SMS/WhatsApp/email contact (no in-app chat), and the absence of automatic data expiry. They remain drafts: the service owner must supply legal identity and monitored contacts, confirm jurisdictions, establish child-data consent/authorization, choose retention periods, and obtain legal review before publication or use with real student data.
- [ ] Verify in-app account deletion, including associated personal data and legally required retention; `deleteMyAccount` is deployed and the source includes password reauthentication, active-trip safeguards, profile/location deletion, assignment cleanup, and de-identification of retained check-in events. Test the deployed flow using a dedicated test account before store submission; see Apple's
  [account deletion guidance](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion).
- [ ] Define and implement data access/correction, child-data consent, retention, and backup deletion processes. De-identified attendance/trip retention and Firebase backup timelines still need owner/provider confirmation.
- [ ] Set and publish ride fares, cancellation/refund policy, taxes/fees, and customer support process; verify implementation matches the published terms.
- [ ] Complete platform privacy labels/data safety forms and applicable child/school privacy review.
- [ ] Add a Stripe webhook/reconciliation process for asynchronous payment and refund outcomes before live payments.

## Store assets and signing

- [ ] Confirm app name, identifiers, icon, screenshots, age/content ratings, support URL, and privacy-policy URL. Expo placeholder icons were replaced with Austangel pin/bus artwork; store screenshots and final listing details remain.
- [ ] Configure Apple/Google signing, release builds, version/build numbers, and store listing metadata.
- [ ] Build and install release candidates from the exact production configuration, then complete store review submissions.

## Current known gaps

- The Expo Router web export compiles successfully to `dist`, which is now the
  Firebase Hosting public directory. Root TypeScript checking passes. The
  existing `austangels.web.app` live channel returned HTTP 404 for `/` and
  `/privacy` when checked on December 4, 2026. The newly built output has not
  been deployed; the privacy route is still a draft with owner details missing,
  so it is not a release-ready public policy URL.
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
- Online travel booking and payments remain paused; real Stripe test-mode and
  asynchronous reconciliation checks have not been completed.
- Expo account/project access is confirmed, but there are no iOS EAS builds or
  iOS signing credentials. TestFlight therefore has not been set up.
- The full Jest suite passes (23 suites, 55 tests), root TypeScript checking
  passes, Functions compile, and web export produces 41 static routes. Lint has
  no errors (7 native dynamic-import warnings). A non-breaking npm audit fix
  removed the critical Windows `cross-spawn` finding, but the production
  dependency audit still reports high-severity `@grpc/grpc-js` advisories in
  Firebase 11.10.0's dependency tree. Do not force a Firebase major downgrade;
  schedule a compatible Firebase SDK upgrade and re-run the release checks.
- Functions dependency audit updates removed the reported high-severity
  `websocket-driver` issue. Seven moderate findings remain in their production
  dependency tree, including `uuid` below 11.1.1; the suggested automatic fix
  requires a breaking Firebase Admin SDK upgrade.
- Personal trip sharing and SOS alerts are unavailable; they must not be
  advertised until recipients, delivery, and failure handling are implemented
  and verified. Existing location records from older app versions remain.
- School GPS is foreground-only and has no offline queue or automatic expiry.
- School speed now uses a separately permissioned Realtime Database path. The production rules are deployed; source needs a fresh app session and role-by-role iPhone verification. Driver app startup removes any legacy embedded speed field from the shared location record.
- Self-service deletion is deployed but not yet verified end-to-end in production; automatic data-retention cleanup remains unconfigured.
- The privacy/terms drafts and in-app notice were clarified on December 2, 2026, but require service-owner and legal review. Operator identity and privacy/support contact are not configured; child-data consent/authorization capture and automated retention cleanup are not implemented; store disclosure forms and a public policy URL remain incomplete. Do not use real student data until the operator and school have established the required safeguards.
- Real-device testing and production deployment verification are outstanding.
