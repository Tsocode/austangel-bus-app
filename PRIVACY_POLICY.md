# Austangel Privacy Notice — Draft for owner and legal review

**Status: Draft; do not publish yet.** The owner supplied the operator name **AUSTANGEL NIG.LTD** and privacy/support email **austangel2004@gmail.com**; verify the exact legal name against CAC records and confirm the mailbox is monitored. The owner identified Nigeria, the United States, and the United Kingdom as launch markets, with broader availability still to be decided. Child-data consent/authorization and the retention schedule still need owner, school, and legal review. The app does not currently capture a verifiable parental-consent record or automatically expire live-location and attendance data. Do not enter real student data until the operator and participating school have approved the required notices, authority, and retention arrangements.

This notice describes the current Austangel app source and configured service. It must be checked against the exact release build and the operator's contracts before publication.

## Who this service is for

Austangel provides school transportation coordination and a separate travel area. Accounts are intended for adults, including parents or guardians, drivers, attendants, and administrators. A child must not create an account. An adult may enter a child's roster information for an authorized transportation purpose. A school must authorize the use of the service and determine who may access student information. The service operator remains responsible for its own legal obligations; a school agreement does not by itself establish every required consent or privacy safeguard.

## Information processed

Depending on account role and features used, Austangel may process:

- **Account and profile data:** email address, display name, first and last name, selected service and role, phone number or profile photo if supplied, account timestamps, and driver license number when supplied for driver verification. Firebase Authentication handles passwords; Austangel does not store the password in the user profile.
- **Child and school data:** child name, guardian relationship/IDs, optional photo and notes, bus assignment, bus and route records, staff assignments, trip status and times, and attendance/check-in type and time. A check-in can include an optional note and coordinates when available.
- **Location and speed:** foreground GPS coordinates and GPS-derived speed from a driver device during an active trip; a device location when a user explicitly chooses a current-location control; saved pickup coordinates; and searched or pinned pickup, drop-off, route, or destination places. School bus speed is intended for the assigned driver and administrators. Travel speed is intended for the passenger and driver on that trip.
- **Travel and payment data:** pickup and drop-off place details, scheduled time, passenger count, chosen vehicle model, trip status, fare and payment status, and payment-provider identifiers. Online travel booking and payments are currently paused. Older travel records may remain. When payment is enabled, Stripe processes card details; Austangel is designed to retain trip/payment status and provider identifiers, not card numbers or security codes.
- **Technical and map data:** Firebase may process authentication, database, network, and service-operation information. Depending on the app build, map display, place search, and routing may send map viewports, search text, or route coordinates to OpenStreetMap/OpenFreeMap, Photon, OSRM, or Google Maps.

The current app source does not include an advertising, analytics, or crash-reporting SDK. The app does not sell personal information. Store privacy declarations must still account for the app and all configured third-party SDKs in the submitted build.

## How information is used and shared

Information is used to sign users in, apply role and bus access, manage authorized school rosters and trips, record attendance, show authorized current driver/bus locations, plan routes, support accounts, and—when re-enabled—coordinate travel bookings and payments.

School and trip information is made available according to the account's role, bus/route assignments, trip participation, and deployed access rules. Firebase Authentication, Firestore, Realtime Database, and Cloud Functions are provided by Google Firebase/Google Cloud. Map, place-search, and routing requests go to the providers enabled in the installed build. Stripe processes payment data only when payment features are enabled. These providers process information under their own terms and privacy documentation. Information may also be disclosed when required by law or to protect users and the service.

**There is no in-app chat.** Where the app displays an available support or trip-participant contact, a user can choose to open their device's phone, SMS, WhatsApp, or email app. The selected outside provider then handles that communication under its own terms. The app does not send a message through an Austangel chat service.

## Location controls and limitations

School driver GPS is foreground-only: the driver must start a trip, keep the app active, allow location access, and have network connectivity. Travel tracking also requires an active trip and foreground tracking. Background tracking and offline GPS upload are not implemented. Updates can be delayed, inaccurate, or unavailable. Searching for or pinning a place does not require device location permission.

The app currently has **no automatic expiry/cleanup schedule** for live-location, speed, check-in, or trip records. A latest location can remain in Firebase until it is overwritten or deleted. Do not rely on the app as an emergency service or as a guaranteed real-time source.

## Children and school records

Children must not create accounts. The current app does not verify a parent's identity or record a specific parental-consent event before child information is entered. A parent/guardian must only provide information they are authorized to provide; a school must approve any school use and restrict access to staff with a legitimate transportation purpose. Until the operator and school document an appropriate notice, consent/authorization, access, correction, and retention process, use synthetic data for testing and do not enter real student data.

If the service is used in the United States, the operator and school must assess applicable children's privacy and education-record requirements, including COPPA and FERPA, based on the actual deployment and relationship. The FTC explains limited circumstances in which a school can provide COPPA consent for a service used for the school's benefit and educational purpose; FERPA's school-official exception has conditions including school control and a legitimate educational interest. These are not automatically satisfied by using this app. See the official guidance linked below and obtain qualified legal review.

## Retention and account deletion

There is not yet a fixed retention period for live location, speed, attendance, trip, or de-identified records. Firebase backup/provider deletion timelines have also not been confirmed. The operator and school customer must agree on specific periods and configure deletion before real school data is used.

The app provides **Settings → Account → Delete account**. Deletion requires recent password verification and is blocked during an active trip; an administrator must transfer admin access first. When the deployed deletion function completes, it deletes the Firebase sign-in account, profile and nested child/preferences records, saved pickup, driver profiles, current driver location, and completed passenger booking records. It removes the account from bus/route assignments and removes identifying fields, coordinates, and notes from affected check-in records while retaining a de-identified attendance event. Completed school trip records and another passenger's travel record may remain with the deleted driver's identity detached. Payment providers may retain their own records under their policies and legal obligations. These actions do not establish automatic expiration of other records or immediate removal from provider backups.

Users may request access to or correction of account information and may ask about deletion using the privacy contact below. School education-record requests may need to be handled with the school that controls those records.

## Security

The app uses Firebase Authentication, Firestore and Realtime Database rules, and authenticated Cloud Functions to restrict access. Protection depends on deployed configuration, account assignments, and staff practices. No internet service can guarantee absolute security.

## Operator and contact

**Legal service operator:** AUSTANGEL NIG.LTD (owner-provided; verify exact registered name and status)<br>
**Privacy contact:** [austangel2004@gmail.com](mailto:austangel2004@gmail.com) (owner-provided; confirm monitoring)<br>
**Support contact:** [austangel2004@gmail.com](mailto:austangel2004@gmail.com) (email only; no support phone configured)<br>
**Mailing address, if legally required:** [Owner must provide]<br>
**Provisional launch markets:** Nigeria, United States, and United Kingdom; confirm exact availability and applicable jurisdictions with counsel before publication. Broader worldwide distribution is not yet confirmed.<br>
**Effective date:** [Set after approval and publication]

Do not publish until the operator identity is verified, any required mailing address is supplied, launch jurisdictions are confirmed, and counsel approves the notice. Reconcile it with the iOS App Privacy details, Google Play Data safety form, the final app build, and any school/customer agreement.

## Official and provider references

- [FTC COPPA guidance for businesses and schools](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions)
- [U.S. Department of Education FERPA overview](https://studentprivacy.ed.gov/ferpa)
- [Firebase privacy and security](https://firebase.google.com/support/privacy)
- [Google Maps Platform terms](https://cloud.google.com/maps-platform/terms)
- [Stripe privacy policy](https://stripe.com/privacy)
- [Apple account deletion guidance](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion)
- [Google Play account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111)
