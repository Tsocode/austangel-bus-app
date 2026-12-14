# Security configuration and release work

## Current controls in the repository

- Firebase Authentication identifies app users.
- Firestore rules restrict profiles, child records, buses, school trips, check-ins, travel bookings, and driver locations by role and assignment.
- The Realtime Database rules restrict bus location writes to the assigned driver or an admin and reads to authorized accounts.
- Admin promotion and school fleet assignment are handled through authenticated Cloud Functions; admin privileges are represented by server-issued custom claims. The promotion secret belongs in Firebase Functions secret configuration, never in app code or a public document.
- Cloud Functions use the modular Firebase Admin SDK APIs. The Functions dependency tree uses Firebase Admin 14.5.1; its production dependency audit reports no known advisories as of December 8, 2026.
- The root dependency tree pins `@grpc/grpc-js` to 1.14.7 because the Firebase Firestore package currently requests the older `~1.9.0` line. This includes upstream gRPC fixes; re-check and remove the override once Firebase updates its declared range.
- Expo's fingerprint tool currently requests a vulnerable minimatch 10.x range. A scoped override pins only that tool's minimatch to 11.0.11; this release requires Node 20 or later. Re-test Expo tooling when changing the override.
- GitHub Actions runs tests, type checks, lint, the Functions build, web export, and local Firestore/Realtime Database emulator rules checks. The workflow has read-only repository permissions and does not deploy.
- Stripe secret credentials are used only in Cloud Functions. The Stripe publishable key may be provided to the client build.

These statements describe intended code/configuration behavior and are not a certification or substitute for reviewing the deployed Firebase project. Check the active Firebase project, rules, indexes, claims, Functions secrets, IAM, and API-key restrictions before release.

## Required before public release

- Review Firestore and Realtime Database rules with representative role and assignment cases, including denied access. The current rules were validated by loading them in the local emulator, but complete authorization tests and independent review remain outstanding.
- The default MapLibre/OpenFreeMap build does not use or embed Google Maps keys. iOS Expo Go previews use the bundled Apple Maps renderer. If `EXPO_PUBLIC_MAPS_PROVIDER=google` is enabled later, restrict each Google Maps key by its application/web origin and allowed Maps APIs; never embed server-side Google credentials in the app.
- Use separate development and production Firebase projects. Do not run local app tests against production data.
- Configure App Check and monitor Firebase Auth/Functions access as appropriate for the deployment.
- Verify the self-service account-deletion flow against the deployed project, and define data retention, backup expiration, incident handling, and access-request workflows.
- Review child-data consent, privacy notice, terms, payment/refund policy, and store disclosures with the service owner and qualified counsel.
- Verify all native permissions, maps, location behavior, rules, payment and refund handling on actual iOS and Android builds.

## Known limits

- School driver location is foreground-only; no background GPS task is configured.
- There is no scheduled cleanup for location records, check-ins, school trips, or user data.
- Self-service account deletion is implemented in Settings and a callable Function; production end-to-end verification and automatic data-retention cleanup remain outstanding.
- Automated Firestore and Realtime Database emulator tests cover the documented role and assignment cases; broader authorization coverage and production-account verification remain outstanding. Audit logging for every admin action, crash reporting, and an incident response process are not established by this repository.

Never commit Firebase service-account files, `.env` files, Stripe secret keys, or the admin promotion secret. Rotate any secret that has been exposed.
