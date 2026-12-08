# Development setup

## Requirements

- Node.js and npm (use the version configured for the project/Expo SDK).
- Android Studio for Android emulator/device work.
- macOS and Xcode for local iOS simulator builds. EAS can build iOS remotely.
- Java 21 for the Firebase Firestore Emulator on Windows if Java is not already on PATH.

## Install and configure

```bash
git clone <repo-url>
cd austangel-bus-app
npm install
cp .env.example .env
```

Edit `.env` and set the Firebase `EXPO_PUBLIC_FIREBASE_*` values. Maps use OpenFreeMap with OpenStreetMap data by default and do not need a Google API key. To switch back to Google Maps later, set `EXPO_PUBLIC_MAPS_PROVIDER=google` and configure separate Google Maps keys for each client:

- `EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY`: restrict to the Android package and Maps SDK for Android.
- `EXPO_PUBLIC_GOOGLE_MAPS_IOS_API_KEY`: restrict to the iOS bundle ID and Maps SDK for iOS.
- `EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY`: restrict to the web app's HTTP referrers and the Maps Embed API.
- `EXPO_PUBLIC_GOOGLE_PLACES_API_KEY`: enable Places API (New) and apply suitable client restrictions.

Google Maps keys remain in `.env` but are inactive unless `EXPO_PUBLIC_MAPS_PROVIDER=google`. Installed iOS and Android builds render with MapLibre and OpenFreeMap; web uses OpenStreetMap. On iOS, Expo Go uses the Apple Maps renderer bundled into Expo Go so you can preview the app without an EAS build. Custom builds use MapLibre. Restart Expo after changing `.env`; changing the native provider requires a new native build.

Free place search uses Photon, and route planning uses the public OSRM routing endpoint. These community services need no app API key and have fair-use/availability limits; use a hosted provider or self-host if app traffic grows beyond reasonable public-service usage.

Do not commit `.env`, `.env.local`, Stripe secret keys, or Firebase service-account credentials. The repository's `.env.local` files are ignored by Git.

## Start local Firebase emulators

The app connects Auth, Firestore, Realtime Database and Functions to emulators when `EXPO_PUBLIC_USE_FIREBASE_EMULATORS=true` is set. Expo loads `.env.local` before `.env`, so check both files when troubleshooting. Set the flag to `false` or remove it to use the live Firebase project, and restart Expo after changing it. Emulator accounts and data are separate from live accounts and data.

For Android Emulator, set `EXPO_PUBLIC_FIREBASE_EMULATOR_HOST=10.0.2.2`; for a physical device, use the development computer's LAN IPv4 address; for iOS Simulator or a local web browser, use `127.0.0.1`. Start all four emulators before opening the app; otherwise Firebase requests can time out.

In terminal 1, from the project root:

```bash
npx firebase-tools emulators:start --only auth,firestore,database,functions
```

In terminal 2:

```bash
npm start
```

Use `npm run android`, `npm run ios` (macOS only), or `npm run web` to launch a target. Emulator data is separate from production data. Do not use production credentials while testing writes.

## Native maps and location

Expo Go on iOS uses its bundled Apple Maps component for preview; installed development and store builds use MapLibre/OpenFreeMap. Driver GPS uses foreground location only and runs while Driver Tools is open during an active school trip. Grant location permission on the driver device and enable device location services.

## Android release signing

The checked-in Android release build no longer uses the debug signing key. An
ordinary local release build is unsigned unless release signing is configured.
EAS Build injects its selected Android signing credentials during its build
process; configure those credentials privately and verify the resulting signed
bundle before submission. Never commit keystores or `credentials.json`.

## Prepare a school-flow test

Create test accounts through the app's sign-up screen while connected to the Auth Emulator. Configure the server-side admin secret as described in [Admin promotion setup](../ADMIN_CODE_FIX_GUIDE.md), then promote the test admin through Settings. In the Admin tab, create a route and bus, assign a driver and attendant, then assign a child profile to that bus. Sign in on the driver and attendant sessions to exercise GPS and check-in writes. The app does not seed these records automatically.

## Travel booking and payments

The owner intends to handle payments outside the app. New in-app travel booking
and payment are disabled; the off-app booking process is not yet specified.
See [TRAVEL_PAYMENTS.md](TRAVEL_PAYMENTS.md) for the legacy Stripe integration
and its reconciliation limits.

## Useful checks

```bash
npx tsc --noEmit
npm --prefix functions run build
npx expo export --platform android
```

These checks do not replace testing sign-in, permissions, maps, GPS, and rules on target devices. See [FEATURES.md](FEATURES.md) for current limitations.
