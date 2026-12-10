# CivicLens Backend Design — Review Draft

**Status:** Approved design; database foundation implemented
**Date:** 2026-12-04
**Scope:** First persistent complaint and tracking flow

## Current implementation progress

- The FastAPI health endpoints are implemented. PostgreSQL configuration, SQLAlchemy models, and the first Alembic migration are in place; revision `c5a31c13c901` has been applied to the local database.
- PostgreSQL 18 is installed locally and the `civiclens` database has been created. The API now has local settings, a SQLAlchemy engine/session factory, and a database connectivity endpoint. Complaint submission and private status tracking endpoints are implemented, and the citizen form is connected to them. Staff sign-in, queue, case detail, and status updates are implemented. Maps, AI, production rate limiting, deployment, and remaining hardening are still future work.

## Learning and technology choices

- Python 3 with FastAPI for HTTP endpoints and request validation.
- SQLAlchemy 2.0 for database mapping and transactions.
- Alembic for versioned database migrations.
- PostgreSQL for the first persistent database.
- PostgreSQL constraints and foreign keys enforce data rules even if application code changes. FastAPI's database guide notes that production systems generally need migrations rather than creating tables at application startup.
- Windows Python runs inside the project-local virtual environment. PostgreSQL 18 is installed as a local Windows service; pgAdmin is used for database administration. The application reads credentials from `backend/.env`, which must remain untracked.

## Data model

### complaints

One row for each civic issue.

| Field | Type | Purpose |
| --- | --- | --- |
| id | UUID, primary key | Internal identifier used by API and related records. |
| reference_code | text, unique, not null | Public case reference; not sufficient to view a report. |
| tracking_secret_hash | binary, not null | Hash of the one-time secret shown to the citizen at submission. |
| category | text, constrained | roads, water_drainage, waste_cleanliness, streetlights, or other. |
| title | varchar(90), not null | Short citizen-written summary. |
| description | varchar(1000), not null | Citizen's description; store Unicode as entered. |
| location_text | varchar(180), not null | Street, area, or nearby landmark. |
| status | text, constrained | Current status in the documented lifecycle. |
| created_at | timestamp with time zone | Creation time in UTC. |
| updated_at | timestamp with time zone | Most recent complaint change in UTC. |

Use explicit NOT NULL, length, unique, and status/category checks where applicable. Add indexes for admin status/category filtering and newest-first listings.

### complaint_contacts

An optional, separate one-to-one record for the follow-up contact supplied by a resident.

- Fields: complaint_id (primary and foreign key), contact_type (email or phone), contact_value, and created_at.
- Never include contact details in public tracking responses.
- Restrict contact access to authenticated staff who need it.
- Keep retention and production encryption requirements documented before deployment. Use only fake details during local development.

### status_events

Append-only history for each status change.

| Field | Type | Purpose |
| --- | --- | --- |
| id | UUID, primary key | Event identifier. |
| complaint_id | UUID, foreign key | Complaint whose status changed. |
| from_status | nullable text | Previous status; null for the initial submission event. |
| to_status | text | New status. |
| public_message | text | Update visible to the resident. |
| actor_type | constrained text | citizen, staff, or system. |
| actor_id | nullable UUID | Staff account identifier once admin accounts exist. |
| created_at | timestamp with time zone | Change time in UTC. |

Internal staff notes are deliberately excluded from the public event and response model.

## Status flow

submitted → under_review → in_progress → resolved → closed

A resolved report can return to in_progress when staff confirm the issue persists. Rejecting a report and private staff notes are outside the first status flow.

The API validates each transition and writes the complaint's current status and a status event in the same database transaction. This keeps the current status consistent with its audit history.

## Tracking secret and privacy

The browser prototype currently generates an 8-character sample code in memory. Do not reuse that as a production credential.

For the API implementation:

1. Generate a cryptographically random 24-byte secret on the server and encode it for copy/paste.
2. Return the secret exactly once after complaint creation.
3. Store only its SHA-256 hash in tracking_secret_hash.
4. Require both the public reference code and secret to track a report.
5. Submit lookup values in a POST body, never as URL parameters; return Cache-Control: no-store.
6. Apply rate limits and use the same generic response for missing references and incorrect secrets.
7. Return only citizen-visible fields and public status events.

The tracking secret is a bearer credential: anyone holding it can see the public status of that report. Do not log request bodies containing secrets.

## API contract

All routes use /api/v1.

### Public

- GET /health — deployment health response; no secret or database details.
- POST /complaints — validate and create a complaint; return the reference code and one-time tracking secret.
- POST /complaints/track — accept reference code and tracking secret in the body; return the public report projection and timeline.

### Staff-only

- GET /admin/complaints — filter and paginate the review queue.
- GET /admin/complaints/{id} — fetch the staff view, with contact access restricted.
- PATCH /admin/complaints/{id}/status — validate a status transition, require a public update, and append a status event.

Admin routes must require authentication and a staff role before deployment. Keep the public tracking response as a separate schema so staff-only data cannot leak by accident.

## Transaction and migration approach

- Use one short-lived SQLAlchemy session per request.
- Commit complaint creation and its initial status event atomically.
- Commit status updates and their audit event atomically.
- Use Alembic migrations; do not create production tables automatically at application startup.
- Keep credentials and encryption keys outside source control.

## First implementation slices

1. Prepare a project-local Python virtual environment and select a PostgreSQL development option.
2. Add FastAPI health endpoint and configuration.
3. Add database connection, SQLAlchemy models, and the first Alembic migration.
4. Implement complaint submission and one-time secret response.
5. Implement private status lookup with rate limiting.
6. Add authenticated staff routes and status history.

## References

- FastAPI SQL databases: https://fastapi.tiangolo.com/tutorial/sql-databases/
- SQLAlchemy session and transaction basics: https://docs.sqlalchemy.org/en/20/orm/session_basics.html
- Alembic tutorial: https://alembic.sqlalchemy.org/en/latest/tutorial.html
- PostgreSQL constraints: https://www.postgresql.org/docs/current/ddl-constraints.html


## Complaint photo attachments

Each complaint can have one optional image stored in PostgreSQL for this local prototype. Uploads use a 5 MB limit, accept JPEG/PNG/WebP signatures, cap decoded images at 25 megapixels, and re-encode pixels to strip EXIF/GPS metadata. Citizens must prove the private tracking code to upload or retrieve the image; staff must have an authenticated session. Responses use `no-store` and `X-Content-Type-Options: nosniff`. Before scaling beyond a portfolio deployment, move image bytes to private object storage and add upload rate limits and malware scanning.
