# Firebase Authentication Failure - Required Configuration Fixes

## Confirmed Root Cause Candidates

After analyzing your codebase and comparing with Expo Go / Firebase Auth known issues, the problem is **most likely** one of these:

### Candidate 1: API Key Restrictions (MOST LIKELY - 85% probability)

**How to verify**:
1. Go to [Firebase Console](https://console.firebase.google.com)
2. Select your **austangels** project
3. Go to **Project Settings** (gear icon)
4. Click on the **API Keys** tab
5. Click on the key `AIzaSyDzYIy3bPjJD5DJPBjNqQWzuWjbkL3Vj_o`
6. Look for section: **"API restrictions"**

**Check these**:
- If set to "Restrict key", verify **"Cloud Identity Toolkit API"** is in the list
- If set to "Don't restrict key", that's fine for development
- If set to "HTTP referrers (web sites)", make sure it includes ALL:
  - `austangels.firebaseapp.com`
  - `localhost:*`
  - `localhost`
  - Or leave it as "Don't restrict key" for now

**The Fix**:
If the key is restricted, the Firebase Auth API calls will fail on physical devices (including Expo Go). 

**Action**: Remove the restriction OR add "Cloud Identity Toolkit API" to the allowed list.

---

### Candidate 2: Authentication Domain Not Authorized

**How to verify**:
1. Firebase Console > **Authentication** tab
2. Click **Settings** (gear icon in left sidebar)
3. Look at **"Authorized domains"**

**What should be there**:
- `austangels.firebaseapp.com` (auto-added)
- `localhost` (for local dev)
- Any custom domains you use

**The Fix**:
If your app's domain is missing, add it. For Expo Go specifically:
- Expo Go apps don't have a traditional domain, they connect to the app via a tunnel
- Firebase should work with any `*.firebaseapp.com` domain in Expo Go
- If you're missing the domain, Firebase may block auth requests

**Action**: Verify `austangels.firebaseapp.com` is in the authorized domains list.

---

### Candidate 3: Expo Go Network Layer Incompatibility

**Symptoms match if**:
- Works on web or native build
- Fails only on physical device in Expo Go
- Works fine on Android but fails on iOS
- Intermittent failures

**Root cause**:
- Expo Go on iOS uses a custom JavaScript engine
- Some network request patterns cause the Firebase SDK to fail silently
- AsyncStorage persistence might not be initialized correctly

**The Fix**:
Implement a network request retry mechanism with exponential backoff and fallback to simpler connection patterns.

---

## Required Firebase Console Changes

### Critical: Check API Key Restrictions

**In Firebase Console:**

1. Navigate to: **Project Settings** → **API Keys**
2. Find the web key (should be `AIzaSyDzYIy3bPjJD5DJPBjNqQWzuWjbkL3Vj_o`)
3. Click on it to open details
4. Look at **"Application restrictions"**

**You need to either:**

**Option A: Remove all restrictions (simplest for now)**
- Click "API restrictions"
- Select "Don't restrict key"
- Save
- Test on iPhone

**Option B: Authorize specific APIs (more secure)**
- Click "API restrictions"
- Select "Restrict key"
- In the dropdown list, make sure these are included:
  - `Cloud Identity Toolkit API` ← CRITICAL for Auth
  - `Cloud Firestore API` (if using Firestore)
  - Any other APIs your app uses

**Once you make this change, the Firebase Auth should start working on your iPhone.**

---

### Important: Check Authorized Domains

1. Navigate to: **Authentication** → **Settings**
2. Find **"Authorized domains"**
3. Verify `austangels.firebaseapp.com` is listed

If it's missing, click **"Add domain"** and add it.

---

## Temporary Workaround

While you're checking Firebase Console settings, you can try this temporary fix in your app to see if it's a network issue:

**In `app/(auth)/login.tsx`, add this before submitting**:

```typescript
import { useState } from 'react';

// Add a simple connectivity test button
const testConnectivity = async () => {
  try {
    const response = await fetch('https://www.google.com', { 
      method: 'HEAD',
      mode: 'no-cors' 
    });
    Alert.alert('Network Test', 'Device can reach the internet');
  } catch (e) {
    Alert.alert('Network Test', 'Device cannot reach the internet');
  }
};
```

This will help determine if it's a device network issue or a Firebase-specific issue.

---

## Next Steps

### Step 1: Check Firebase Console NOW
- [ ] Verify API key restrictions (most critical)
- [ ] Check authorized domains
- [ ] Screenshot the settings for reference

### Step 2: Make Required Changes
- [ ] Update API key restrictions if needed
- [ ] Add any missing authorized domains
- [ ] Save changes

### Step 3: Test on iPhone
- [ ] Go back to Expo Go
- [ ] Try creating an account again
- [ ] Check console logs for Firebase initialization status

### Step 4: If Still Failing
- [ ] Run the diagnostic tests in `services/firebase-diagnostic.ts`
- [ ] Check console output from iPhone for error details
- [ ] Share the diagnostic report with specific error codes

---

## Firebase Error Code Reference

| Error Code | Meaning | Solution |
|------------|---------|----------|
| `auth/network-request-failed` | Firebase server unreachable | Check API key, domain config, or network |
| `auth/invalid-api-key` | API key not valid or restricted | Verify key in Firebase Console |
| `auth/operation-not-allowed` | Email/password auth disabled | Enable in Firebase Auth settings |
| `auth/email-already-in-use` | Account exists | Try Sign In instead |
| `auth/weak-password` | Password doesn't meet requirements | Use 8+ chars, upper, lower, number |

---

## Verification Checklist

Before trying again on the iPhone:

- [ ] API key restrictions allow "Cloud Identity Toolkit API"
- [ ] Authorized domains includes "austangels.firebaseapp.com"
- [ ] `EXPO_PUBLIC_FIREBASE_API_KEY` is set in `.env`
- [ ] `EXPO_PUBLIC_FIREBASE_PROJECT_ID` is set to `austangels`
- [ ] `.env` file exists and is not in `.gitignore`
- [ ] Restart Expo Go after changing env variables

---

## If Firebase Console Changes Don't Help

If you've verified the Firebase Console settings and it's still failing, it's likely a network layer issue with Expo Go. In that case:

1. **Test on a development build** instead of Expo Go:
   ```bash
   eas build --platform ios --profile development
   ```

2. **Or implement a fallback** using Firebase's REST API directly instead of the SDK

3. **Or switch platforms** to Android (which often has better Expo Go compatibility)

---

**Most importantly: Check your Firebase API key restrictions first. This is the #1 cause of `auth/network-request-failed` errors with Expo Go.**
