# CivicLens First Release — Draft Specification

**Status:** Draft for review  
**Last updated:** 2026-12-04

## Goal

Deliver one complete, understandable civic-service flow:

1. A resident submits a civic issue.
2. CivicLens gives them a private way to look up its progress.
3. An administrator reviews the report and updates its status.
4. The resident sees a dated public status timeline.

The first release should work well on mobile and desktop. It should use realistic sample content during interface work, then move to persisted data in the backend milestone.

## Citizen report form

### Required

- **Issue category:** Road and pothole, waste, water supply, drainage, streetlight, or other.
- **Short title:** A plain-language summary.
- **Description:** What happened and any useful context.
- **Location text:** Area, street, or nearby landmark.

### Optional

- **Map pin:** Latitude and longitude, added by the resident when they choose. Do not request device location automatically.
- **Contact method:** Email or phone only if the resident wants follow-up.

### Submission result

- Show a public-facing complaint reference number.
- Also create a hard-to-guess private tracking code. Show it once with a clear instruction to save it. Require both values to view a complaint so the reference number alone cannot expose a resident's report.
- Do not put a resident's name, email, or phone in the public complaint page or URL.
- Explain that contact information is optional and used only for follow-up.

### Excluded from the first form

- Photo and file uploads
- Automatic GPS location
- Resident account creation
- Emergency requests: provide a clear notice that the service is not for emergencies.

## Status lifecycle

| Status | Meaning |
| --- | --- |
| Submitted | The report was received. |
| Under review | Staff are checking the details and routing it. |
| In progress | A team has started work. |
| Resolved | Staff report that the issue has been addressed. |
| Closed | Staff have completed the case record. |

A staff member may return a resolved report to In progress if the issue persists. Every status change records its time, the staff actor, and a resident-visible update. Private staff notes, if added later, must remain separate from the public timeline.

## Administrator workflow

- Review a queue of submitted reports.
- Open a report and view its category, description, location, and status history.
- Correct its category when needed.
- Change status and add a short public update.
- Keep any later internal notes separate from citizen-visible updates.

Administrator access must be protected before deployment. For the first local interface prototype, use clearly labeled sample data and do not present it as a live city service.

## Language and AI scope

- Design the interface to support English, Hindi, and Gujarati.
- Residents may enter descriptions in any of these languages; preserve Unicode text.
- Add chatbot answers, AI category suggestions, and duplicate suggestions in later milestones.
- AI suggestions must be reviewable by staff and must not automatically reject, hide, or close a report.

## Not in the first release

- Live city integrations or claims that a municipality operates this service
- AI chatbot and AI classification
- Automated duplicate merging
- Interactive map analytics
- Push notifications
- File uploads
- Public browsing of all complaint details

## Open decisions before implementation

- Which city or area should the demo dataset represent?
- Should residents confirm a resolution before staff can close a case?
- Should tracking use a one-time private code, or should resident accounts be part of the first release?
- Which categories and status labels should appear in Gujarati and Hindi?

## Acceptance checklist

- [ ] A resident can submit a report with the required fields.
- [ ] The form validates missing or overly long input and explains corrections accessibly.
- [ ] A successful submission shows the reference number and private tracking code clearly.
- [ ] A resident can look up a report with both values and see only public details.
- [ ] An administrator can review a report, update its status, and add a public update.
- [ ] The timeline shows status changes in order with timestamps.
- [ ] The layout works on narrow mobile screens and with keyboard navigation.
- [ ] Sample data is clearly identified as a demo.
