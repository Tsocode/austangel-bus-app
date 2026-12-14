# Austangel privacy operations proposal — owner/legal approval required

**Internal working proposal only. This is not the published privacy policy, a
legal opinion, or an approved retention schedule.** Do not collect real
student data until Austangel and each participating school approve the
arrangements below and the required app/backend controls are implemented.

## Operator verification

CAC Public Search shows **AUSTANGEL NIGERIA LIMITED**, RC **496600**, status
**ACTIVE**. The owner confirmed the registered address against the company
certificate/extract as **House B4, Carlton Gate, Chevron Drive, Lekki, Lagos,
Nigeria**. Confirm the six-digit postcode for this premises with NIPOST. The
planned storefronts are Nigeria and the United States. Before publishing that
information:

1. Compare the CAC Public Search result with the company's CAC certificate or
   certified extract. Copy the registered name, punctuation, company number,
   and registered address exactly. The owner has confirmed the address against
   the company certificate/extract. Do not use third-party directory results as
   proof.
2. The owner confirmed that a harmless test message to
   `austangelapp@gmail.com` was received and replied to. Establish who checks the
   inbox and how privacy requests are tracked and handled; never include
   student data in tests.
3. Add the confirmed details and a real privacy-request handling process to
   the policy and store listings.

## Proposed child-data authorization process

- Accounts are for adults; children do not register or sign in independently.
- Before a parent/guardian adds a child, show a concise notice of what will be
  entered and why. Require the adult to affirm that they are the parent,
  guardian, or otherwise authorized by the participating school to provide
  those details. Record the adult account ID, timestamp, notice/policy version,
  school/service, and the affirmation. Do not label this as verified identity
  or verified parental consent unless a real verification method is added.
- A participating school must approve the use in writing, name its responsible
  contact, identify the permitted staff, and document who handles access,
  correction, deletion, and retention requests. Use a school agreement/data
  processing addendum where required.
- Collect only fields needed for safe transport. Make child photos and notes
  optional or remove them if the transport operation does not need them.
- For a US school deployment, have counsel assess COPPA and FERPA for the
  actual audience, school relationship, and data flows before activation. For
  Nigeria, have counsel assess the lawful basis and child safeguards under the
  Nigeria Data Protection Act, including whether parent/guardian consent is
  relied on and what verification is appropriate.
- Store the authorization record separately from a role field. It must never
  grant a parent, driver, attendant, or administrator role or expand access.

## Proposed retention approach

These are privacy-minimizing recommendations for the owner and each school to
approve. They are not legal retention periods and are not implemented by the
current application.

| Data | Proposed rule | Decision/control still needed |
|---|---|---|
| Current school-bus GPS and speed | Keep only for the active trip; clear when the trip finishes. Add a 24-hour stale-data cleanup as a fallback for trips that fail to finish cleanly. | The current finish callable does not itself clear the Realtime Database location/speed nodes; client cleanup exists for speed. A server-side cleanup and failure test are needed before promising this behavior. |
| Child roster/profile and route assignment | Retain only while the child is enrolled in the transport service; remove within 30 days after withdrawal or service end unless the school documents a lawful hold. | Each school must confirm its recordkeeping needs, and the owner/counsel must approve the 30-day proposal. |
| Attendance/check-in and trip records | Retain for the minimum period the school documents as necessary for transport operations, safety incidents, and applicable recordkeeping; then delete or irreversibly de-identify. | Each school must provide an exact period and a process for holds. The present source retains some de-identified check-ins and trip records, with no scheduled expiry. |
| Saved pickup and account preferences | Keep while the account is active; delete on account deletion or earlier user request where feasible. | Confirm behavior across Firebase backups and provider recovery windows. |
| Account and support records | Delete when no longer needed for account/security support, subject to documented legal or dispute holds. | Define an exact support-ticket and security-log period before launch. |
| Backups and provider copies | State the actual Firebase/Google/provider backup expiry and any delayed deletion before publication. | Inspect the configured products/regions and provider terms; the app cannot promise a timeline from source code alone. |

Do not claim all data is stored in Nigeria. Confirm Firebase/Google Cloud,
mapping, messaging, and any enabled payment provider regions and subprocessors;
document the lawful basis and safeguards for any transfer from Nigeria. The
United States storefront plan also requires the final data practices to be
assessed for applicable US users and school deployments.

## Approval gate before implementation

The owner and each participating school should approve in writing:

1. The exact CAC company identity/address and monitored privacy contact.
2. Whether the proposed adult authorization record is adequate for the actual
   child-data collection and the additional verification required, if any.
3. Exact retention periods for roster, GPS/speed, check-in, trip, account, and
   backup data, including exceptions for safety incidents and legal holds.
4. The countries/regions and providers that may receive data, and the request
   path for access, correction, deletion, and complaints.

After approval, implement and test the consent/authorization capture and
retention controls, revise the public and in-app notices to match them, and
obtain qualified legal review. Until then, keep these materials as drafts and
use synthetic student data only.

## Official references for review

- [Nigeria Data Protection Act, 2023 — NDPC-hosted copy](https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf)
- [Corporate Affairs Commission public search](https://icrp.cac.gov.ng/public-search/)
- [FTC COPPA guidance](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions)
- [US Department of Education FERPA overview](https://studentprivacy.ed.gov/ferpa)
