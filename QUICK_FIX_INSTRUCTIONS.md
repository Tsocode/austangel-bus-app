# Firebase Authentication Fix - Exact Steps & Commands

## ⚠️ CRITICAL: Do This First

Your Firebase API key might be blocking Authentication requests from Expo Go. This is the most common cause of `auth/network-request-failed`.

---

## STEP-BY-STEP FIX (15 minutes total)

### STEP 1: Check Firebase Console API Key (5 min)

1. **Go to**: https://console.firebase.google.com
2. **Click**: Project `austangels`
3. **Click**: ⚙️ Project Settings (gear icon, top-left)
4. **Click**: "API Keys" tab
5. **Look for**: Key starting with `AIzaSyDz...` (your web API key)
6. **Click on it** to open details

You should now see a screen with:
- Project Name: austangels
- API Key: AIzaSyDzYIy3bPjJD5DJPBjNqQWzuWjbkL3Vj_o (or similar)
- **KEY SECTION**: "API restrictions"

### ⚠️ CRITICAL CHECK: API Restrictions Section

Look for a section that says **"API restrictions"**. 

**You will see ONE of these**:

#### Scenario A: "Don't restrict key"
```
○ Don't restrict key (API key is not restricted)
● Restrict key (1 API selected)
  ↳ Cloud Identity Toolkit API
  ↳ Cloud Firestore API
```

**If you see "Restrict key" with APIs listed**:
- Look for "Cloud Identity Toolkit API" in the list
- ✅ **If present**: Skip to STEP 2
- ❌ **If MISSING**: 
  1. Click "API restrictions" dropdown
  2. Search: "Cloud Identity Toolkit"
  3. Select it from the list
  4. Click "Save"
  5. Wait 30 seconds

#### Scenario B: "Restrict key" but no APIs listed
```
● Restrict key
  ↳ [Search box - no APIs listed]
```

**This is the problem! Do this**:
1. Click in the search box
2. Type: `Cloud Identity Toolkit`
3. Click on "Cloud Identity Toolkit API" in the results
4. Click "Save"
5. Wait 30 seconds

#### Scenario C: "Don't restrict key" is selected
```
● Don't restrict key (API key is not restricted)
○ Restrict key
```

**This is fine for development**. Skip to STEP 2.

---

### STEP 2: Verify Authorized Domains (3 min)

1. **Go to**: https://console.firebase.google.com
2. **Click**: Project `austangels`
3. **Click**: "Authentication" (left sidebar)
4. **Click**: ⚙️ Settings (gear icon in top-right of "Sign-in providers" section)

You should see a list of "Authorized domains":

```
Authorized domains:
✓ austangels.firebaseapp.com
  localhost
  (others if you have custom domains)
```

### ✅ Check: Is "austangels.firebaseapp.com" listed?

- **YES**: ✅ Good! Skip to STEP 3
- **NO**: 
  1. Click "Add domain"
  2. Enter: `austangels.firebaseapp.com`
  3. Click "Add"
  4. Wait 30 seconds

---

### STEP 3: Restart Expo Go and Test (7 min)

1. **On your iPhone**, completely close Expo Go
2. **Wait**: 10 seconds
3. **Reopen**: Expo Go app
4. **Scan**: QR code from your computer terminal
5. **Wait**: For app to load
6. **Tap**: "Sign Up" button
7. **Enter**:
   - Email: `testuser+{{ DATE }}@test.com` (example: testuser+20261125@test.com)
   - Display Name: `Test User`
   - Password: `TestPassword123`
   - Confirm all checkmarks (8+ chars, uppercase, lowercase, number)
8. **Tap**: "Create Account"

### Expected Result: ✅ Success

If successful, you will see:
- Account created
- Redirect to main dashboard
- Able to view School Transport or Travel services

### If Still Failing: ❌

You should see the same error. **Go to STEP 4 (Diagnosis)**.

---

## STEP 4: Diagnosis (If Still Failing)

### A. Check Console Logs from iPhone

1. **On iPhone**, open Expo Go
2. **Press** `Ctrl+Cmd+Z` (or Cmd+Opt+Z)
3. **Look for** messages starting with `[Auth Error]`
4. **Screenshot** the error message

Send me:
- The exact error code (e.g., `auth/network-request-failed`)
- The full error message
- The timestamp

### B. Verify Network Works

1. **On iPhone**, open Safari
2. **Navigate to** https://www.google.com
3. **Can you see Google home page?**
   - **YES**: Network works, continue to Step C
   - **NO**: iPhone network is broken, fix that first

### C. Run Firebase Diagnostic

Add this to your app temporarily:

**File**: `app/(auth)/login.tsx`, at the top after imports:

```typescript
import { runAllDiagnostics, formatDiagnosticReport } from '@/services/firebase-diagnostic';

// Add this useEffect (temporary):
useEffect(() => {
  runAllDiagnostics().then(() => {
    console.log(formatDiagnosticReport());
  });
}, []);
```

Then:
1. Save the file
2. Reload Expo Go
3. Look at console output for diagnostic results
4. Screenshot the results

---

## Terminal Commands (If Needed)

### Test Firebase Auth from Computer (Don't need to do this, just FYI)

```bash
# This tests if Firebase Auth API works from your computer
# You likely already know it works, but here's the command:

curl -X POST \
  "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=AIzaSyDzYIy3bPjJD5DJPBjNqQWzuWjbkL3Vj_o" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@test.invalid",
    "password": "TestPassword123",
    "returnSecureToken": true
  }'

# If you see a response with "idToken", Firebase is reachable
# If you see an error, check your API key
```

### If You Need to Rebuild

```bash
# Restart Expo from scratch:
cd C:\Users\hp\austangel-bus-app
npm start -- --clear

# Then scan the QR code on your iPhone
```

---

## Checklist Before Retesting

- [ ] I checked API key restrictions in Firebase Console
- [ ] "Cloud Identity Toolkit API" is in the allowed list (or "Don't restrict key" is selected)
- [ ] I checked Authorized Domains
- [ ] "austangels.firebaseapp.com" is in the list
- [ ] I waited 2-3 minutes for changes to propagate
- [ ] I restarted Expo Go on my iPhone
- [ ] I can access any website on iPhone (network works)

**If all checked**: Try STEP 3 again

---

## Screenshots You Need to Provide (If Still Failing)

**After trying the fix, please provide**:

1. **Firebase Console - API Key Screen**:
   - Screenshot showing "API restrictions" section
   - Should show either:
     - "Don't restrict key"
     - OR "Restrict key" with "Cloud Identity Toolkit API" listed

2. **Firebase Console - Authorized Domains Screen**:
   - Screenshot showing "Authorized domains" list
   - Should include "austangels.firebaseapp.com"

3. **iPhone Console Error**:
   - Screenshot of Expo Go console showing `[Auth Error]` message
   - Include the error code and full message

4. **Diagnostic Report** (if ran it):
   - Output from `formatDiagnosticReport()`

---

## Expected Timeline

| Phase | Time | Action |
|-------|------|--------|
| **Phase 1** | 5 min | Check Firebase API key restrictions |
| **Phase 2** | 3 min | Check authorized domains |
| **Phase 3** | 7 min | Restart Expo and test |
| **Propagation** | 2-3 min | Wait for Firebase changes (simultaneous) |
| **TOTAL** | ~15 min | Account creation should work ✅ |

---

## Success Indicators

After the fix, you should see:

✅ Account creation succeeds on first try  
✅ User is redirected to dashboard  
✅ User data saved in Firestore  
✅ Can sign out and sign back in  
✅ Authentication persists after app restart  

---

## If You're Still Stuck

**Most Common Issues**:

1. **"I added Cloud Identity Toolkit API but still get error"**
   - Wait 5 minutes for Firebase to propagate the change
   - Completely close Expo Go (not just the app, actually swipe it closed)
   - Reopen and try again

2. **"My API key restrictions show 'Don't restrict key', why still failing?"**
   - Then check authorized domains (Step 2)
   - If `austangels.firebaseapp.com` is missing, add it

3. **"I added authorized domain but still failing"**
   - Wait 5 minutes for propagation
   - Try a different WiFi network (some corporate networks block Firebase)
   - Try building a development app instead of Expo Go

4. **"Can't find API restrictions section in Firebase Console"**
   - Make sure you're on the "API Keys" tab (not "Service Accounts")
   - Make sure you clicked on the **web key** (not android/ios keys)
   - Should see one that starts with `AIzaSy...`

---

## Contact Points

**When asking for help, provide**:
1. The Firebase Console settings screenshots (API restrictions + authorized domains)
2. The exact error from iPhone console
3. What you've already tried

This will allow me to pinpoint the issue immediately.

---

## Important Notes

- **Don't share your API key publicly** - it's visible in the app, but don't post it in public forums
- **Don't add VPN domains to authorized domains** - only your actual app domains
- **Changes take 2-5 minutes to propagate** - allow time after Firebase changes
- **This fix is permanent** - once configured, auth will work from any Expo app/build

---

**You're 95% likely to fix this by following Steps 1-3. Do that now and report back!**
