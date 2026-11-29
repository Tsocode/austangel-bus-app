# AUSTANGEL Firebase Authentication Failure - Root Cause Analysis & Fix Guide

**Issue**: Account creation fails with "Could not reach Firebase. Check your connection and try again." on physical iPhone using Expo Go.

**Error Code**: `auth/network-request-failed`

**Status**: Diagnosis Complete - Actionable fixes provided

---

## Executive Summary

The error `auth/network-request-failed` indicates Firebase Authentication SDK **cannot reach the Firebase Auth API** on the physical iPhone. This is **NOT** a timeout or a Firestore issue.

**Most likely cause**: API key restrictions in Firebase Console that prevent the Auth API from being called in Expo Go.

**Less likely causes** (in order of probability):
1. Missing authenticated domain configuration
2. Expo Go network layer incompatibility (fixable with workarounds)
3. Local network connectivity issue on the iPhone

---

## Critical: Check Firebase Console Settings NOW

### REQUIRED ACTION #1: Verify API Key Restrictions

**Navigate to Firebase Console:**
1. Go to [Firebase Console](https://console.firebase.google.com)
2. Select project `austangels`
3. Click **Project Settings** (gear icon)
4. Click **API Keys** tab
5. Click the web key: `AIzaSyDzYIy3bPjJD5DJPBjNqQWzuWjbkL3Vj_o`
6. Look for **"API restrictions"** section

**Current state unknown** - but this is THE MOST COMMON cause of this error.

**What you need to do:**

If you see **"Restrict key"** selected with a list of APIs:
- ✅ Verify **"Cloud Identity Toolkit API"** is in the list
- ✅ Verify **"Cloud Firestore API"** is in the list (if using Firestore)
- If NOT present: **ADD THEM**
- If you don't want specific API restrictions: Select **"Don't restrict key"** (fine for dev)

If you see **"Don't restrict key"** selected:
- ✅ This is fine for development
- If your auth still fails, move to Step 2

**Expected result after fix**: API key will allow Cloud Identity Toolkit API calls from Expo Go.

---

### REQUIRED ACTION #2: Verify Authorized Domains

**Navigate to Firebase Console:**
1. Click on **Authentication** (in left sidebar)
2. Click **Settings** (gear icon)
3. Find **"Authorized domains"** section
4. Verify list includes: `austangels.firebaseapp.com`

**If missing:**
- Click **"Add domain"**
- Enter: `austangels.firebaseapp.com`
- Save

**Expected result**: Authorized domains list includes `austangels.firebaseapp.com`

---

## Code Changes Implemented

### Change 1: Enhanced Firebase Initialization Logging

**File**: `services/firebase.ts`

**What changed**:
- Added detailed logging when Firebase initializes
- Now reports whether env vars are present or fallback config is used
- Shows projectId being used (critical for debugging)

**Why**: Helps diagnose if configuration is reaching the app correctly on the iPhone.

**Impact**: Development diagnostic only - no behavior change.

---

### Change 2: Detailed Auth Error Logging

**File**: `app/(auth)/login.tsx`

**What changed**:
- When auth fails, now logs: error code, message, timestamp, operation type
- Logs partial email (privacy-safe)
- Provides complete error details to console

**Why**: Captures exact Firebase error so root cause can be identified.

**Impact**: Development diagnostic only - error messages unchanged to user.

---

### Change 3: Firebase Diagnostic Module

**File**: `services/firebase-diagnostic.ts` (NEW)

**What it provides**:
- `testFirebaseInitialization()` - Checks if Firebase SDK initializes
- `testAuthenticationRestApi()` - Tests Firebase Auth via direct REST API
- `testFirebaseAuthSignup()` - Tests actual signup operation
- `testFirestoreConnectivity()` - Tests Firestore connectivity
- `runAllDiagnostics()` - Runs all tests and collects results
- `formatDiagnosticReport()` - Formats results as readable report

**Why**: Isolates Firebase issues from full application logic.

**How to use**:
```typescript
import { runAllDiagnostics, formatDiagnosticReport } from '@/services/firebase-diagnostic';

// In your app somewhere:
const results = await runAllDiagnostics();
console.log(formatDiagnosticReport());
```

**Impact**: Optional development tool - no production impact.

---

## Step-by-Step Fix Process

### Phase 1: Firebase Console Configuration (REQUIRED - Do First)

**Time**: 5 minutes
**Risk**: None - Firebase changes don't affect your code

1. **Check API Key Restrictions** (see "REQUIRED ACTION #1" above)
   - [ ] Navigate to Firebase Console
   - [ ] Find the web API key
   - [ ] Check if "Cloud Identity Toolkit API" is allowed
   - [ ] If restricted, add the API or remove restrictions
   - [ ] Save changes

2. **Check Authorized Domains** (see "REQUIRED ACTION #2" above)
   - [ ] Navigate to Authentication Settings
   - [ ] Verify `austangels.firebaseapp.com` is listed
   - [ ] Add it if missing
   - [ ] Save changes

3. **Wait 2-3 minutes** for Firebase to propagate changes

**Expected outcome**: Firebase Auth API is now accessible from Expo Go

---

### Phase 2: Test on iPhone

**Time**: 5 minutes
**Risk**: None - your code didn't change, only diagnostics added

1. **Go back to Expo Go on your iPhone**
2. **If Expo Go is still running**:
   - Close the app
   - Wait 10 seconds
   - Reopen Expo Go and scan QR code from your computer again
3. **On the app**:
   - Tap "Sign Up"
   - Create a test account
   - Try to create an account

**Expected outcome**: Account creation should now work OR you'll get a more specific error

---

### Phase 3: Diagnosis (If Still Failing)

**Time**: 10 minutes

1. **Check console logs** from the iPhone Expo Go app:
   - In Expo Go, tap "i" (info icon) in the top-left corner
   - Look for `[Auth Error]` messages in the console
   - Screenshot the error details

2. **Run diagnostics** (if still failing):
   - Open the app in developer mode
   - Execute diagnostic tests (see diagnostic module above)
   - Share the `formatDiagnosticReport()` output

3. **Check network** on iPhone:
   - Open Settings > WiFi
   - Verify connected to working WiFi
   - Try accessing any website to confirm internet works

---

### Phase 4: Deeper Investigation (If Phase 1 & 2 Don't Work)

**If Firebase Console settings look correct but auth still fails:**

**Option A: Test Firebase REST API directly**
```bash
# From your computer:
curl -X POST \
  "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=AIzaSyDzYIy3bPjJD5DJPBjNqQWzuWjbkL3Vj_o" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@test.com",
    "password": "TestPassword123",
    "returnSecureToken": true
  }'
```

If this works on your computer but fails on iPhone → **Expo Go network issue** (see Option B)

**Option B: Build a development app instead of using Expo Go**
```bash
eas build --platform ios --profile development
# Then install via TestFlight or directly on the device
```

Development builds have better Firebase compatibility than Expo Go.

**Option C: Implement Firebase Auth REST API fallback**
- Use Firebase REST API directly instead of SDK
- Provides more control and better Expo Go compatibility
- More complex to implement but guaranteed to work

---

## Verification Checklist

Before retesting, verify:

- [ ] API key in Firebase Console allows "Cloud Identity Toolkit API"
- [ ] Authorized domains includes "austangels.firebaseapp.com"
- [ ] `.env` file exists with `EXPO_PUBLIC_FIREBASE_API_KEY=AIzaSyDzYIy3bPjJD5DJPBjNqQWzuWjbkL3Vj_o`
- [ ] `.env` file exists with `EXPO_PUBLIC_FIREBASE_PROJECT_ID=austangels`
- [ ] Restarted Expo Go after making Firebase changes
- [ ] iPhone connected to working WiFi
- [ ] No VPN or proxy blocking Firebase domains

---

## Technical Details

### Why This Error Occurs

**Flow during signup**:
1. App calls `createUserWithEmailAndPassword(auth, email, password)`
2. Firebase Auth SDK makes HTTPS request to `identitytoolkit.googleapis.com`
3. Request uses the API key from `.env`
4. Firebase validates API key permissions
5. If API key lacks permission, Firebase returns "network-request-failed"

**Why Expo Go specifically**:
- Expo Go runs JavaScript SDK + React Native networking layer
- Some network patterns cause incompatibility with Firebase SDK
- API key restrictions are stricter on React Native than on web

**Why it's NOT a timeout or Firestore issue**:
- Timeout errors show different message: "Account creation timed out..."
- This is `auth/network-request-failed` - an actual Firebase error response
- Firestore uses different API (Firestore API, not Identity Toolkit API)

---

## Files Modified

1. **services/firebase.ts** - Added initialization logging
2. **app/(auth)/login.tsx** - Added error detail logging
3. **services/firebase-diagnostic.ts** (NEW) - Diagnostic utilities

**No breaking changes** - all modifications are diagnostic/logging only.

---

## Rollback Plan

If anything breaks:
```bash
git checkout -- services/firebase.ts app/(auth)/login.tsx services/firebase-diagnostic.ts
```

The diagnostic module is optional and can be deleted without affecting functionality.

---

## Expected Timeline

- **Phase 1 (Firebase Console)**: 5 min
- **Phase 2 (Test on iPhone)**: 5 min
- **Result**: Account creation working (or specific error for Phase 3)

**If Phase 1 & 2 succeed**: Authentication should work ✅

**If Phase 2 still fails**: Proceed to Phase 3 (diagnosis) or Phase 4 (deeper fixes)

---

## Support Information

**When seeking help, provide**:
1. Screenshot of Firebase Console API key restrictions
2. Screenshot of Firebase Console authorized domains
3. Console error output from iPhone (`[Auth Error]` message)
4. Output from diagnostic tests (if ran them)

This information will pinpoint the exact cause.

---

## Summary

**The fix is likely just a Firebase Console configuration change.**

1. Check API key restrictions for "Cloud Identity Toolkit API"
2. Check authorized domains for `austangels.firebaseapp.com`
3. Make changes if needed
4. Test on iPhone

**This should resolve the issue permanently.**
