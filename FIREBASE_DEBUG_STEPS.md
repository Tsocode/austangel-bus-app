# Firebase Authentication Failure - Root Cause Investigation

**Error**: `auth/network-request-failed` on physical iPhone using Expo Go  
**Message**: "Could not reach Firebase. Check your connection and try again."

## Critical Information

- **Platform**: Physical iPhone running Expo Go (SDK 58)
- **Firebase SDK**: 11.10.0
- **React Native**: 0.88.1
- **Error Code**: `auth/network-request-failed`
- **Operation**: `createUserWithEmailAndPassword()`

## Known Expo Go / Firebase Auth Limitations

### 1. Expo Go Network Issues

Expo Go on physical iOS devices has known issues with:
- Persistent WebSocket connections (streaming)
- Custom network configurations
- TLS/SSL certificate validation
- Network request proxying through React Native

### 2. Firebase Auth SDK and Expo Go

The Firebase Auth SDK (`firebase/auth`) uses HTTP/2 and potentially persistent connections which can be problematic in Expo Go's network environment.

**Symptoms that match your issue**:
- Auth requests fail with `network-request-failed`
- Firestore works better after adding `experimentalForceLongPolling: true`
- Error occurs only on physical device, not in development

## Investigation Steps

### Step 1: Verify Firebase Configuration on iPhone

The env variables must be available in the app bundle on the iPhone.

```bash
# 1a. Confirm .env file has correct values
cat .env

# 1b. Confirm app.config.js exposes Firebase keys correctly
cat app.config.js | grep -A 20 "extra:"
```

**Expected**: All `EXPO_PUBLIC_FIREBASE_*` variables should be populated.

### Step 2: Test Firebase Auth with Diagnostic Module

Add temporary diagnostic code to the login screen to test:

```typescript
import { testAuthenticationRestApi, testFirebaseAuthSignup, formatDiagnosticReport } from '@/services/firebase-diagnostic';

// In your test button or useEffect:
const results = await testAuthenticationRestApi();
console.log(formatDiagnosticReport());
```

**What this tests**:
- REST API direct HTTP connectivity (bypasses SDK)
- Firebase Auth SDK initialization
- Actual `createUserWithEmailAndPassword()` call

### Step 3: Check Firebase Console API Key Restrictions

**In Firebase Console**:
1. Go to Project Settings > API Keys
2. Click on the "AIzaSyDzYIy3bPjJD5DJPBjNqQWzuWjbkL3Vj_o" key
3. Check "API restrictions"
4. Verify **Cloud Identity Toolkit API** is NOT restricted
5. Verify there are NO application restrictions (or iPhone app is listed)

**Common issue**: API key has restrictive application restrictions that don't match Expo Go's bundle ID.

### Step 4: Check Firebase Authentication Settings

**In Firebase Console > Authentication > Settings**:
1. Verify "Sign-in Method" shows Email/Password as ENABLED
2. Check "Authorized domains" includes:
   - `austangels.firebaseapp.com`
   - `localhost` (if testing locally)
   - Your custom domain (if applicable)

### Step 5: Test Network Connectivity from iPhone

On the physical iPhone, while running your app:

1. Open Settings > WiFi and confirm connected
2. Open any website to verify internet works
3. Run a simple HTTP test in your app

```typescript
fetch('https://www.google.com')
  .then(() => console.log('Network OK'))
  .catch(e => console.log('Network FAILED:', e))
```

### Step 6: Enable Firebase Debug Logging

Add this to your Firebase initialization (temporary):

```typescript
import { enableLogging } from 'firebase/app';
enableLogging(true); // Enable verbose SDK logging
```

Then watch the console output on the iPhone Expo Go app to see **exact** error messages.

### Step 7: Test with Long Polling for Auth (like Firestore)

The fix for Firestore used `experimentalForceLongPolling: true`. There might be a similar issue with Auth that requires a workaround.

**Try this**:

```typescript
// In firebase.ts, after auth initialization:
(auth as any)._requestShorter = true; // Force auth to use shorter request patterns
```

This is experimental and may not work, but worth testing.

### Step 8: Verify AsyncStorage Integration

Auth persistence in Expo Go requires AsyncStorage:

```typescript
// Check that this is initialized correctly:
import { initializeAuth, getReactNativePersistence } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';

auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage),
});

// Verify AsyncStorage is accessible:
AsyncStorage.getItem('test-key').then(val => console.log('AsyncStorage OK', val));
```

## Hypothesis: Expo Go Network Incompatibility with Firebase Auth

Based on the symptoms and the previous Firestore fix, the issue is likely:

**Firebase Auth SDK in Expo Go on iOS is unable to establish HTTP/2 connections or persistent connections needed for the authentication protocol.**

The solution may require:
1. **Forcing HTTP/1.1** instead of HTTP/2
2. **Disabling WebSocket/persistent connections** in the Auth SDK
3. **Using REST API directly** instead of the Firebase SDK
4. **Building a custom development build** instead of using Expo Go

## Permanent Fix Options

### Option 1: Force Auth to Use Shorter Request Patterns (Low risk, Expo Go only)

Modify `firebase.ts` to configure Auth for Expo Go environments.

### Option 2: Implement Custom Auth Service (Medium risk)

Replace the Firebase Auth SDK with direct REST API calls:
- `https://identitytoolkit.googleapis.com/v1/accounts:signUp` for registration
- `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword` for login
- `https://securetoken.googleapis.com/v1/token` for token refresh

Pros: Full control, guaranteed compatibility  
Cons: More code to maintain, potential security issues if not done carefully

### Option 3: Switch to Development Build (Best long-term solution)

Create a development build using Expo Development Client instead of Expo Go:

```bash
eas build --platform ios --profile=development
```

Pros: Full native module support, better compatibility with Firebase  
Cons: Slower to build, more infrastructure needed

## Next Steps

1. Run diagnostic steps 1-6 above
2. Share the console output and diagnostic report
3. Check Firebase Console settings per steps 3-4
4. If API key restrictions are the issue, update them
5. If network connectivity is the issue, test Option 2 (REST API fallback)
6. If underlying Expo Go incompatibility, escalate to Option 3 (development build)
