# Austangel

A React Native and Expo Router app for school transportation and travel ride estimates. Firebase provides authentication, Firestore, Realtime Database, and callable Cloud Functions. Stripe integration is present, but new travel bookings and payments are currently disabled.

## Current capabilities

- Parents manage child profiles and view bus locations for buses their children are assigned to.
- School drivers start and finish trips, share foreground GPS while a trip is active, and record student boarding and drop-off check-ins.
- Attendants view the assigned bus roster and record check-ins during an active trip.
- Admins manage school buses, routes, driver/attendant assignments, and student bus assignments.
- Travel users can plan pickup/drop-off locations and get fare estimates. New ride bookings and online payments are paused.

Live school GPS is sent while Driver Tools is open and a trip is active. Background tracking, push notifications, and automatic data-retention cleanup are not implemented. Self-service account deletion is available in Settings, but its deployed production flow still needs end-to-end verification. Travel fares use server-side pricing and an estimated straight-line distance factor; this is not a routing or dispatch optimization service.

## Development setup

1. Install the supported Node.js version and dependencies: `npm install`.
2. Create a local `.env` file from `.env.example` and fill in Firebase configuration. Installed builds use MapLibre with OpenFreeMap/OpenStreetMap by default. Expo Go previews use the bundled native map on iOS. To restore Google Maps later, set `EXPO_PUBLIC_MAPS_PROVIDER=google` and provide platform-restricted keys.
3. Follow [docs/SETUP.md](docs/SETUP.md) for Firebase Emulator Suite and device setup.
4. Start the app with `npm start`; use `npm run android`, `npm run ios` (macOS), or `npm run web` as needed.

## Documentation

- [Setup and local emulators](docs/SETUP.md)
- [Feature behavior and limits](docs/FEATURES.md)
- [Austangel User Guide](docs/USER_GUIDE.md)
- [Security configuration and known release work](docs/SECURITY.md)
- [Travel payment setup](docs/TRAVEL_PAYMENTS.md)
- [Privacy and data retention](PRIVACY_POLICY.md)
- [Terms of Service](TERMS_OF_SERVICE.md)

The privacy policy and terms are operational drafts, not legal approval. Verify the owner-provided legal name, confirm the support mailbox and launch jurisdictions, and obtain review for the regions and age groups where the service will operate before publishing.
