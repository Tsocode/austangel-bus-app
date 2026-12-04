# Austangel iPhone Holistic Test Runbook

Use this runbook to verify the current iPhone app with synthetic test data. Complete one checkpoint at a time and record the result before moving on. This is a pre-release test guide, not evidence that the app is ready for store submission.

## Safety and test-data rules

- Use only test accounts and fictional names. Do not enter real children's names, photos, guardian IDs, school records, or notes.
- Keep passwords, admin codes, one-time codes, and private account details out of screenshots and messages. Store test passwords in a password manager; do not add them to this file or source control.
- Do not delete the existing admin account. Test account deletion only with a disposable QA account after the other checks are complete.
- Test GPS while parked or with a passenger operating the phone. A driver must not handle or read the phone while driving.
- The app collects driver location in the foreground during an active trip; keep the app open and location permission enabled for the GPS checkpoint.
- A single iPhone can test roles one after another, but cannot show a live driver view and passenger/parent view at the same time. Use a second signed-in device for simultaneous live tracking.
- Online travel booking and payments are currently paused. Do not treat an unavailable payment flow as a successful payment test.

## Test account plan

There are no pre-created production QA accounts. Create these using **Sign Up** in the app. The addresses below are patterns, not existing credentials. If using Gmail, replace `youraddress` with a Gmail inbox you control; Gmail plus-addresses such as `youraddress+qa-parent@gmail.com` normally deliver to that inbox while giving Firebase Auth a distinct address. If your mail provider does not support plus-addresses, use separate test inboxes you control.

| Test identity | Service during sign-up | Role | Email pattern |
|---|---|---|---|
| QA parent | School Transport | Parent | `youraddress+qa-parent@gmail.com` |
| QA school driver | School Transport | Driver | `youraddress+qa-school-driver@gmail.com` |
| QA attendant | School Transport | Attendant | `youraddress+qa-attendant@gmail.com` |
| QA passenger | Travel & Rides | Passenger | `youraddress+qa-passenger@gmail.com` |
| QA travel driver | Travel & Rides | Driver | `youraddress+qa-travel-driver@gmail.com` |
| Existing administrator | School Transport | Admin | Use the administrator account already signed in on the iPhone. Do not share its password or admin code. |

Create each account with a fictional display name and a separate, randomly generated password stored privately. For role accounts, choose the matching service **before** sign-up. The account and profile are created at registration; assignments and admin access are separate.

## Checkpoints

### 1. Admin setup for synthetic school data

1. Keep the existing administrator session signed in.
2. In **Admin**, create a fictional route named `QA Route` and bus named `QA Bus`.
3. Create or assign a fictional child named `QA Student` to the QA bus and the QA parent account.
4. Sign in to the QA school-driver and QA attendant accounts and assign them to the QA bus/route from Admin.

**Expected:** Admin can see and manage the QA route, bus, and assignments. The parent, driver, and attendant cannot access admin controls.

**Evidence to capture:** Screenshot of the admin QA bus/route assignment summary. Hide email addresses and any non-test records.

### 2. Sign-up, sign-in, and role boundaries

For each QA account, sign out, choose the matching service, create the account, confirm the expected role-specific screen, sign out, then sign back in with the same address. Do not promote any test account to admin for this basic check.

**Expected:** Each account signs up and signs in; the School Transport roles and Travel & Rides roles show their corresponding navigation. A user cannot gain a different role by changing the service selector.

**Evidence to capture:** One screenshot per role showing its navigation or role label. Do not include credentials, OTPs, or private user information.

### 3. School driver GPS and parent map

1. On the QA school-driver account, open Driver Tools, start the QA trip, and grant **While Using the App** location permission.
2. Keep the app open while parked and wait for a fresh location update.
3. Sign in as QA parent on a second device and open Track. If only one iPhone is available, check the driver's active-trip/GPS status first, then sign out and check the parent map; note that this is not a simultaneous end-to-end observation.
4. Check that the parent sees only the assigned QA bus and that the location timestamp/status updates.

**Expected:** Driver can publish foreground location during an active trip. The assigned parent sees the QA bus; an unassigned parent does not. Location permission denial or network loss should not be represented as a fresh live location.

**Evidence to capture:** Driver trip/GPS status and parent map with the QA bus. Redact precise home addresses and unrelated map pins.

### 4. School attendant check-in and speed access

1. While the QA bus trip is active, sign in as the QA attendant and record a check-in for `QA Student`.
2. Verify the record appears in the expected roster/trip view.
3. Check school speed visibility using driver/admin accounts, then parent/attendant accounts.

**Expected:** Assigned attendant can record the check-in. School speed is available only to the assigned driver and admin; parent and attendant views do not show it. No speed should be embedded in the shared school location record.

**Evidence to capture:** Successful QA check-in and the relevant speed-visibility result. Do not capture real student data.

### 5. Travel pickup, vehicle choice, trip monitoring, and contacts

1. Sign in as QA passenger and open Book.
2. Search or pin a fictional pickup and drop-off location; check both fields remain visible and the selected coordinates/addresses are correct.
3. Check that the available vehicle choices are the configured Toyota Prado (2015) and Toyota Land Cruiser (2019), with no generic ride tiers presented as fleet options.
4. Try Monitor a Trip and the driver/support contact actions where available. Confirm contact actions open the selected phone, SMS, WhatsApp, or email app rather than implying in-app chat.
5. If booking or payment is unavailable, record it as **blocked/not available**, not pass.

**Expected:** Pickup/drop-off and vehicle preference can be entered and reviewed. No charge should be made during this test. Travel speed should be visible to the assigned passenger and driver for an active travel trip, and to admin where supported; it is not a school attendant/student feature.

**Evidence to capture:** Booking form with fictional addresses and vehicle options; contact-app chooser/action; any clear unavailable-state message. Do not include phone numbers or real addresses.

### 6. Permissions, offline state, and recovery

Using QA accounts, check route search with location permission denied, the driver GPS state with location permission denied, loss/restoration of network, app restart, and sign-out/sign-in.

**Expected:** Search and map pin selection remain usable without device location permission. The app does not claim GPS is live when permission, network, or a fresh location is missing. The user can recover after restoring permission/network and reopening the relevant screen.

**Evidence to capture:** Only if a check fails or displays a confusing message; include the visible status/error and app screen, with private details hidden.

### 7. Disposable-account deletion

Use a separate QA account that has no admin role, no active trip, and no data needed for other checkpoints. Reauthenticate and use **Settings → Account → Delete account**. Verify sign-in is rejected afterward and the profile is removed/de-identified according to the app's documented behavior.

**Expected:** The QA account is deleted and cannot sign in again. Do not delete the existing administrator or any real user's account.

**Evidence to capture:** Confirmation screen and post-deletion sign-in result. Never capture the password.

## Result log

Record each item as **Pass**, **Fail**, or **Blocked**, plus date, app version/build if visible, account role, and a short note. Attach a screenshot only when requested for that checkpoint or when a failure/unclear result needs diagnosis. Do not mark a whole area pass based on a screenshot of only its landing page.

| Checkpoint | Result | Notes / screenshot reference |
|---|---|---|
| Admin QA route, bus, and assignments | Not run | |
| Sign-up/sign-in and role navigation | Not run | |
| School driver foreground GPS and parent map | Not run | |
| Attendant check-in and school speed access | Not run | |
| Travel pickup/drop-off, vehicles, monitor, contacts | Not run | |
| Permission, offline, and recovery behavior | Not run | |
| Disposable-account deletion | Not run | |
