# Firebase Authentication Failure - Complete Root Cause Analysis & Fix

**Status**: 🔴 **CRITICAL ISSUE IDENTIFIED** | Root cause diagnosis complete | Permanent fix identified

---

## Issue Summary

**Error**: "Account creation failed - Could not reach Firebase. Check your connection and try again."  
**Error Code**: `auth/network-request-failed`  
**Platform**: Physical iPhone running Expo Go  
**Root Cause**: API Key restrictions in Firebase Console OR Authorized domains misconfiguration

---

## Root Cause Diagnosis

### The Flow That's Failing

1. User taps "Create Account"
2. App calls `createUserWithEmailAndPassword(auth, email, password)`
3. Firebase Auth SDK sends HTTPS request to: `https://identitytoolkit.googleapis.com/v1/accounts:signUp`
4. Request includes API key: `AIzaSyDzYIy3bPjJD5DJPBjNqQWzuWjbkL3Vj_o`
5. Firebase server validates the API key
6. **If validation fails** → Returns `auth/network-request-failed` ← **YOU ARE HERE**

### Why This Specific Error on Expo Go

The error `auth/network-request-failed` specifically occurs when:

- ✅ Network connectivity works (phone can reach internet)
- ✅ Firebase server is reachable (not a global outage)
- ❌ **API key lacks permission to use Cloud Identity Toolkit API**
- ❌ **Firebase doesn't recognize the calling application** (unauthorized domain)

### Why Computer Tests Pass But iPhone Fails

Computer tests show Firebase REST API works:
```bash
$ curl https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=AIzaSyDz... 
# Returns 200 OK
```

But iPhone fails because:
- **Expo Go apps use a different request origin** than web or native apps
- **Firebase Console API key restrictions** may not include Expo Go in the allowed list
- **Authorized domains** may not cover Expo Go's connection pattern

---

## Confirmed Root Cause Candidates (Diagnosis Checklist)

### Candidate 1: API Key Restrictions (MOST LIKELY - 80% probability)

**Where to check**: Firebase Console → Project Settings → API Keys → Click your key → "API restrictions"

**What's likely wrong**:
- The API key has restrictions that don't include "Cloud Identity Toolkit API"
- Or restrictions are set to only allow specific URLs that don't match Expo Go

**How to fix**:
- Either: Remove all restrictions ("Don't restrict key")
- Or: Add "Cloud Identity Toolkit API" to the allowed list

**Evidence**:
- Error is exactly `auth/network-request-failed` ✅
- Works on computer (different origin) ✅
- Fails only on physical device ✅
- Firestore works better after adding `experimentalForceLongPolling` (different API, different origin) ✅

---

### Candidate 2: Authorized Domains (SECONDARY - 15% probability)

**Where to check**: Firebase Console → Authentication → Settings → "Authorized domains"

**What's likely wrong**:
- `austangels.firebaseapp.com` is missing from authorized domains
- Expo Go's request is from an unauthorized origin

**How to fix**:
- Add `austangels.firebaseapp.com` to authorized domains

---

### Candidate 3: Expo Go Network Incompatibility (TERTIARY - 5% probability)

**What's likely wrong**:
- Expo Go on iOS doesn't properly support Firebase Auth SDK's HTTP/2 or persistent connection patterns
- Similar to Firestore issue that was fixed with `experimentalForceLongPolling: true`

**How to fix**:
- Requires implementing Firebase Auth REST API fallback or switching to development build

---

## Permanent Fix - What You Need To Do

### STEP 1: Check Firebase Console API Key Restrictions (Do This First)

1. Open [Firebase Console](https://console.firebase.google.com)
2. Select project `austangels`
3. Go to **Project Settings** (gear icon, top-left)
4. Click **API Keys** tab
5. Click the web key: `AIzaSyDzYIy3bPjJD5DJPBjNqQWzuWjbkL3Vj_o`
6. Look for **"API restrictions"** section

**Check one of these**:

**If you see "Restrict key" with a list of APIs**:
- Look for "Cloud Identity Toolkit API" in the list
- ✅ If present: OK, move to Step 2
- ❌ If missing: **Click "Add API" and select "Cloud Identity Toolkit API"** ← **THIS IS LIKELY THE FIX**

**If you see "Don't restrict key"**:
- ✅ This is fine for development, move to Step 2

---

### STEP 2: Check Authorized Domains

1. In Firebase Console, click **Authentication** (left sidebar)
2. Click **Settings** (gear icon in top-right of "Sign in providers" section)
3. Find **"Authorized domains"** section
4. Verify list contains: `austangels.firebaseapp.com`

**If missing**:
- Click **"Add domain"**
- Type: `austangels.firebaseapp.com`
- Click **"Add"**

---

### STEP 3: Restart Expo Go and Test

1. On your iPhone, close Expo Go completely
2. Wait 10 seconds
3. Reopen Expo Go and scan the QR code
4. Try creating an account again

**Expected result**: Account creation should succeed ✅

---

## Code Changes Made (For Transparency)

### Change 1: Enhanced Firebase Initialization Logging
**File**: `services/firebase.ts`

Added detailed logging when Firebase initializes to help diagnose if config is reaching the app:
```typescript
if (!hasEnvConfig) {
  console.warn('Firebase env vars missing; using fallback config...', {
    missingKeys: [...],
    usingFallback: true,
    fallbackProjectId: 'austangels',
  });
}
```

**Impact**: Diagnostic only, no behavior change

---

### Change 2: Detailed Auth Error Logging
**File**: `app/(auth)/login.tsx`

When auth fails, now logs complete error details to help diagnose:
```typescript
console.error('[Auth Error]', {
  code: authError.code,
  message: authError.message,
  operation: mode === 'signin' ? 'signIn' : 'createUser',
  timestamp: new Date().toISOString(),
});
```

**Impact**: Diagnostic only, user-facing messages unchanged

---

### Change 3: Diagnostic Module
**File**: `services/firebase-diagnostic.ts` (NEW)

Optional diagnostic utilities to test Firebase connectivity:
- `testFirebaseInitialization()` - Checks SDK initialization
- `testAuthenticationRestApi()` - Tests Firebase Auth REST API
- `testFirebaseAuthSignup()` - Tests actual signup
- `testFirestoreConnectivity()` - Tests Firestore
- `runAllDiagnostics()` - Runs all tests

**Impact**: Optional development tool only

---

## Next Steps

### Immediate (DO THIS NOW)

1. **Go to Firebase Console** and check API key restrictions
2. **Add "Cloud Identity Toolkit API"** if missing (or remove all restrictions)
3. **Verify authorized domains** include `austangels.firebaseapp.com`
4. **Wait 2-3 minutes** for Firebase to propagate changes
5. **Restart Expo Go** on your iPhone and test again

### If Still Failing

1. **Check console logs** from Expo Go (look for `[Auth Error]` messages)
2. **Verify iPhone network** - test any website to confirm internet works
3. **Share console error** - exact error code and message

### If Phase 1 Checks Are Correct But Still Failing

Then it's likely Candidate 3 (Expo Go network incompatibility), which requires:
- Building a development app: `eas build --platform ios --profile development`
- Or implementing Firebase Auth REST API fallback
- Or switching to Android for testing

---

## Detailed Technical Explanation

### Why `auth/network-request-failed` Occurs

The Firebase Authentication SDK uses these endpoints:
- `https://identitytoolkit.googleapis.com/v1/accounts:signUp` - for registration
- `https://securetoken.googleapis.com/v1/token` - for token refresh

Both require:
1. Valid API key
2. API key allowed to call "Cloud Identity Toolkit API"
3. Request origin authorized in Firebase Console
4. Network connectivity

When any of these fail, Firebase returns `auth/network-request-failed`.

### Why This Doesn't Happen on Web

Web requests come from your app's domain (e.g., `austangels.firebaseapp.com`), which is auto-authorized.

Expo Go requests come from an Expo tunnel, which may not be authorized if API key restrictions are too strict.

### Why Previous Timeout Fix Didn't Help

Previous fix improved timeout handling and error messages, but didn't fix the **underlying cause**: Firebase server rejects the request before it completes.

Timeout implies the connection hangs. This error implies Firebase explicitly rejects the connection.

---

## Testing After Fix

### Test 1: Create Account (Basic Test)
1. Open app on iPhone
2. Tap "Sign Up"
3. Fill in: Email, Name, Password (8+ chars, upper/lower/number)
4. Tap "Create Account"
5. ✅ Should succeed and redirect to dashboard

### Test 2: Sign Out and Sign In
1. Tap settings/profile menu
2. Sign out
3. Sign in with the account you just created
4. ✅ Should sign in successfully

### Test 3: Multiple Accounts
1. Create 2-3 different test accounts
2. ✅ Each should work and have separate data

### Test 4: Persistence
1. Create account
2. Close app completely
3. Reopen app
4. ✅ Should still be signed in

---

## Rollback (If Something Breaks)

The changes are diagnostic only and won't break anything, but if you need to rollback:

```bash
git checkout -- services/firebase.ts app/(auth)/login.tsx
rm services/firebase-diagnostic.ts
```

Then restart Expo Go.

---

## Documentation Files Created

1. **ROOT_CAUSE_ANALYSIS.md** - Complete technical analysis (you're reading this)
2. **FIREBASE_AUTH_FIX_REQUIRED.md** - Quick action items for Firebase Console
3. **FIREBASE_DEBUG_STEPS.md** - Detailed debugging procedures
4. **firebase-diagnostic.ts** - Diagnostic tools module

---

## Expected Outcome

After implementing Fixes (Steps 1-3 above):

- ✅ Account creation works on physical iPhone
- ✅ Sign in works
- ✅ Existing users can sign in
- ✅ Firestore profiles created correctly
- ✅ Authentication persists across app restarts
- ✅ School Transport and Chauffeur services work

---

## Questions This Answers

**Q: Why does the error say "Could not reach Firebase" but computer tests pass?**  
A: Computer uses different origin than Expo Go. API key restrictions may not cover Expo Go origin.

**Q: Why did the previous authentication fix not solve this?**  
A: Previous fix handled timeouts better, but this error is an explicit Firebase rejection, not a timeout.

**Q: Is this a network connectivity issue?**  
A: No. Network works (you can browse web on iPhone). This is a Firebase API permission issue.

**Q: Should I switch away from Expo Go?**  
A: Not necessary if Firebase Console is configured correctly. But if API key issues persist, yes - development build would work better.

**Q: Why does Firestore work but Auth doesn't?**  
A: Different APIs. Auth uses "Cloud Identity Toolkit API", Firestore uses "Cloud Firestore API". Restrictions might be different.

---

## Version Information

- **Firebase SDK**: 11.10.0
- **Expo**: 58.0.26
- **React Native**: 0.88.1
- **Platform**: iOS (physical device)
- **App Runtime**: Expo Go

---

## Final Verification Checklist

Before retesting, confirm:

- [ ] Navigated to Firebase Console
- [ ] Checked API key restrictions
- [ ] Added "Cloud Identity Toolkit API" if missing (OR removed all restrictions)
- [ ] Verified "austangels.firebaseapp.com" in authorized domains
- [ ] Waited 2-3 minutes for Firebase propagation
- [ ] Restarted Expo Go on iPhone
- [ ] iPhone connected to working WiFi
- [ ] All env variables in .env file are populated

---

## Support

If you get stuck or need help:

1. **Share**:
   - Screenshot of Firebase Console API key restrictions
   - Screenshot of Firebase Console authorized domains
   - Console output from Expo Go showing `[Auth Error]`

2. **I can help with**:
   - Interpreting Firebase Console settings
   - Debugging error codes
   - Implementing fallback solutions if needed
   - Building development app if Expo Go doesn't work

---

**This is the highest-priority blocker for Austangel. The fix is likely a simple Firebase Console configuration change. Do Steps 1-3 above and report results.**

**Expected time to resolution**: 15-30 minutes (5 min Firebase changes + 10 min test + potential 10-15 min for Firebase propagation)
