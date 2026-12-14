# Austangel Privacy Notice — Draft for owner and legal review

**Status: Draft; do not publish yet.** CAC Public Search shows **AUSTANGEL NIGERIA LIMITED**, RC **496600**, status **ACTIVE**. The owner confirmed the registered address against the company certificate/extract as **House B4, Carlton Gate, Chevron Drive, Lekki, Lagos, Nigeria**. The six-digit postcode 106104 is an area code and still needs confirmation for this premises. The owner plans Nigeria and United States storefront availability. The support/privacy mailbox **austangelapp@gmail.com** has been test-messaged and a reply was confirmed. Child-data authority/consent, the retention schedule, and the Nigeria-to-other-countries data-transfer basis still need owner, school, and legal review. The app does not currently capture a verifiable parental-consent record or automatically expire live-location and attendance data. Do not enter real student data until the operator and participating school have approved the required notices, authority, and retention arrangements.

This notice describes the current Austangel app source and configured service. It must be checked against the exact release build, Firebase/provider configuration, school contracts, and actual storefront country selections before publication. Store availability in Nigeria and the United States does not by itself establish compliance with every law applying to a user or school.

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

For Nigeria, the operator and school must identify the lawful basis for each child-data use and determine whether consent is relied on. Where consent is the basis for processing a child's data, the Nigeria Data Protection Act addresses parent/guardian consent and appropriate age/consent verification, with limited statutory exceptions. The app does not currently record a specific parent/guardian authorization or verification event. The operator and participating school must establish and document their roles, notices, authority/consent process, and retention before using real student data.

For United States availability, the operator and school must assess applicable children's privacy and education-record requirements, including COPPA and FERPA, based on the actual audience, knowledge, school relationship, and deployment. COPPA generally concerns information collected online from children under 13; the FTC says information an adult enters about a child on a general-audience service is not by itself covered in the same way. That does not resolve other child privacy or school-record duties. FERPA's school-official exception also has conditions, including school control and legitimate educational interest. These requirements are not automatically satisfied by using this app. Obtain qualified U.S. legal review before collecting real student data.

## Nigeria operations and international processing

AUSTANGEL NIGERIA LIMITED (RC 496600) is based in Nigeria. The app uses Firebase/Google Cloud and may use map, place-search, routing, and payment providers depending on the installed build. Before launch, confirm the actual data-region settings and subprocessors, assess any transfer of personal data from Nigeria to another country, document the applicable transfer basis and safeguards, and disclose the confirmed information here. This draft does not claim that app data is stored only in Nigeria. The Nigeria Data Protection Act requires notice information such as controller identity/contact, purposes and lawful basis, recipients, rights, retention period, and complaint rights; final bases, recipients/transfer details, retention periods, and operational request process still need confirmation.

## Retention and account deletion

There is not yet a fixed retention period for live location, speed, attendance, trip, or de-identified records. Firebase backup/provider deletion timelines have also not been confirmed. The operator and school customer must agree on specific periods and configure deletion before real school data is used.

The app provides **Settings → Account → Delete account**. Deletion requires recent password verification and is blocked during an active trip; an administrator must transfer admin access first. When the deployed deletion function completes, it deletes the Firebase sign-in account, profile and nested child/preferences records, saved pickup, driver profiles, current driver location, and completed passenger booking records. It removes the account from bus/route assignments and removes identifying fields, coordinates, and notes from affected check-in records while retaining a de-identified attendance event. Completed school trip records and another passenger's travel record may remain with the deleted driver's identity detached. Payment providers may retain their own records under their policies and legal obligations. These actions do not establish automatic expiration of other records or immediate removal from provider backups.

Users may request access to or correction of account information and may ask about deletion using the privacy contact below. School education-record requests may need to be handled with the school that controls those records.

## Security

The app uses Firebase Authentication, Firestore and Realtime Database rules, and authenticated Cloud Functions to restrict access. Protection depends on deployed configuration, account assignments, and staff practices. No internet service can guarantee absolute security.

## Operator and contact

**Legal service operator:** AUSTANGEL NIGERIA LIMITED (RC 496600; CAC Public Search shows ACTIVE)<br>
**Privacy contact:** [austangelapp@gmail.com](mailto:austangelapp@gmail.com) (mailbox receipt and reply test confirmed by owner)<br>
**Support contact:** [austangelapp@gmail.com](mailto:austangelapp@gmail.com) (mailbox receipt and reply test confirmed by owner; no support phone configured)<br>
**Mailing address, if legally required:** House B4, Carlton Gate, Chevron Drive, Lekki, Lagos, Nigeria (registered address confirmed by owner against company certificate/extract; confirm postcode for this premises with NIPOST)<br>
**Planned storefronts:** Nigeria and United States (confirm actual country availability in App Store Connect and Google Play Console before publication)<br>
**Registered business address:** House B4, Carlton Gate, Chevron Drive, Lekki, Lagos, Nigeria (confirmed by owner against company certificate/extract; confirm postcode for this premises with NIPOST)<br>
**Nigeria data-protection complaint contact/process:** [Confirm current NDPC complaint information and the operator's process]<br>
**Effective date:** [Set after approval and publication]

Do not publish until the registered operator/address and monitored contact are verified, child-data authority/consent and retention are defined, cross-border processing is assessed, storefront countries are set, and qualified counsel approves the notice. Reconcile it with the iOS App Privacy details, Google Play Data safety form, the final app build, and each school/customer agreement.

## Official and provider references

- [FTC COPPA guidance for businesses and schools](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions)
- [Nigeria Data Protection Act, 2023 (NDPC-hosted copy)](https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf)
- [U.S. Department of Education FERPA overview](https://studentprivacy.ed.gov/ferpa)
- [Firebase privacy and security](https://firebase.google.com/support/privacy)
- [Google Maps Platform terms](https://cloud.google.com/maps-platform/terms)
- [Stripe privacy policy](https://stripe.com/privacy)
- [Apple account deletion guidance](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion)
- [Google Play account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111)
