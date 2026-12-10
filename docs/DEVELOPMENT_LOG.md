# CivicLens — Master Development Log

## Project purpose

Build a realistic portfolio project that helps residents report and track civic issues and helps city staff review and manage them.

## Builder profile

- B.Tech Computer Engineering, 5th semester completed
- Intermediate programming experience
- Windows 11 and VS Code
- Main goal: internship and placement portfolio
- Learning preference: guided steps with code explanations

## Project principles

- Quality over speed
- Build in small, reviewable milestones
- Keep the architecture understandable
- Treat AI output as assistance that people can review
- Record decisions and useful Git milestones
- Keep synced project reference files unchanged

## Target capabilities

- Responsive citizen-facing website
- English, Hindi, and Gujarati interface and chatbot
- Complaint registration and status tracking
- AI-assisted complaint categorization and duplicate suggestions
- Interactive map and analytics
- Admin dashboard
- Security, testing, deployment, and clear documentation

## Proposed architecture

- Frontend: React + TypeScript with Vite
- Backend: Python + FastAPI
- Database: PostgreSQL; add PostGIS for spatial queries
- ORM: SQLAlchemy 2.0
- Schema migrations: Alembic

## Milestones

- [x] 1. Confirm first-release scope and establish repository
- [x] 2. Build responsive visual prototype with sample data
- [ ] 3. Add database-backed complaint creation and tracking
- [ ] 4. Add admin workflow and permissions
- [ ] 5. Add map and analytics
- [ ] 6. Add multilingual chat and AI-assisted classification
- [ ] 7. Add duplicate suggestions and evaluate AI behavior
- [ ] 8. Complete security review, automated checks, and deployment
- [ ] 9. Finish README, screenshots, architecture diagram, and demo

## Current status

The React + TypeScript interface is a responsive visual prototype. Submissions and tracking data exist only in the current browser session. The backend has FastAPI health endpoints, PostgreSQL configuration, SQLAlchemy complaint models, and an applied Alembic migration. Complaint API routes and real authentication are still pending.

## Decisions

- 2026-12-03: Named 3 December Civic Day and set it as the project start.
- 2026-12-03: Prioritize quality over speed.
- 2026-12-04: Use a guided, milestone-based approach and maintain this log.
- 2026-12-04: Approved the first-release scope in docs/MVP_SPEC.md.
- 2026-12-04: Use React + TypeScript with Vite for the separate frontend and FastAPI service approach.
- 2026-12-04: Require both a public reference number and private code for sample status lookup.
- 2026-12-04: Use SQLAlchemy 2.0 and Alembic for the database layer and migrations.

## Session 1 — 2026-12-04

- Goal: Establish the project repository and plan.
- Completed: Initialized Git; added README, development log, and .gitignore.
- Concept learned: Git initialization creates the hidden .git directory used to track history.
- Commit: df20f49 — docs: establish CivicLens project plan.

## Session 2 — 2026-12-04

- Goal: Define and begin the first release.
- Completed: Approved first-release scope; created React + TypeScript frontend; built the home, report form, and session-only status lookup; labeled sample data clearly.
- Concepts learned: React state connects user actions to changing interface; components organize the screen; CSS media queries adapt layouts to smaller screens.
- Privacy choice: Removed remote font loading; follow-up contact is optional and is not sent or stored in this prototype.
- Verification: npm run build completed successfully. The report submission and tracking flow was reviewed in the local browser using sample data.
- Limit: The browser prototype is not connected to an API or database.
- Commit: c9671fb — feat: build CivicLens interface prototype.

## Session 3 — 2026-12-04

- Goal: Design and begin the backend.
- Completed: Approved the backend data model and API design; created a project-local Python virtual environment; installed FastAPI, Uvicorn, SQLAlchemy, Alembic, psycopg, and pydantic-settings; added GET /health.
- Concepts learned: A virtual environment keeps Python packages isolated; a FastAPI route maps an HTTP method and path to a function.
- Local setup note: Use the Windows py launcher and the project-local virtual environment. PostgreSQL 18 was installed locally for development.
- Verification: Started Uvicorn locally and requested GET /health; it returned status=ok and service=civiclens-api.
- Next step: Configure the backend connection, then create the first Alembic migration.

## Development log entry template

- Date:
- Goal:
- What was completed:
- Concepts learned:
- Decisions made:
- Problems and resolutions:
- Next small step:
- Git commit, if applicable:

## Repository expectations

- Never commit credentials or local secret files.
- Use small commits that describe completed milestones.
- Document environment variables with a safe example file.
- Include screenshots and a concise demo path before portfolio sharing.


## Session 4 — 2026-12-04

- Goal: Prepare PostgreSQL for the backend.
- Completed: Installed PostgreSQL 18; connected pgAdmin to the local server; created the `civiclens` database owned by `postgres`; added settings, a SQLAlchemy engine/session factory, an example environment file, a database health endpoint, three complaint-related models, and the first Alembic migration.
- Concepts learned: Keep credentials in a local environment file; SQLAlchemy `URL.create` safely handles punctuation in passwords; a health probe can check connectivity without revealing connection details.
- Security note: The actual PostgreSQL password was entered by the user in pgAdmin and was not read or saved by the assistant. The local `.env` was created from the safe example and is excluded from Git.
- Next small step: Implement complaint submission with an initial status event, then connect the existing frontend form to the API.
- Verification: `/health/database` returned connected; Alembic applied revision `c5a31c13c901` and reports it as head.
- Git commit: feat: add PostgreSQL complaint schema.



## Session 5 — 2026-12-04

- Goal: Add the first persistent complaint submission API.
- Completed: Added request/response validation and `POST /api/v1/complaints`; the route generates a public reference and 24-byte random tracking secret, stores only its SHA-256 hash, optionally stores follow-up contact separately, and writes the initial public status event in the same transaction. Marked the one-time-secret response `Cache-Control: no-store`.
- Concepts learned: FastAPI dependencies provide a per-request database session; SQLAlchemy commits the complaint and first timeline event atomically; cryptographic random secrets should be hashed before storage.
- Verification: Python compilation succeeded; OpenAPI lists the new route; `/health/database` returned connected. No request body or tracking secret was logged.
- Next small step: Connect the report form to this endpoint and show the reference and one-time tracking code after submission.
- Git commit: feat: add complaint submission API.


## Session 6 — 2026-12-04

- Goal: Connect citizen report submission and status lookup to PostgreSQL.
- Completed: Added private POST tracking with a generic not-found response, constant-time hash comparison, public-only response fields, and no-store headers. Restricted browser CORS to the local frontend origins. Connected the React form to submission and tracking; the one-time code is shown with save guidance and cleared when leaving the confirmation view.
- Concepts learned: CORS controls which browser origins may call an API; private credentials belong in POST bodies rather than URLs; constant-time comparison and generic lookup errors reduce information leaks.
- Verification: Frontend production build succeeded; backend modules compiled; OpenAPI lists submit and track routes; database health remained connected. A rollback-only database check verified creation, hash-only secret storage, the initial status event, successful private lookup, rejection of an incorrect code, no-store headers, and local CORS. No test record was left in the database.
- Limitation: There is not yet an automated regression test suite, request rate limiting, staff authentication, or admin status-update flow.
- Next small step: Add admin review and status transitions, with authentication and an append-only public timeline.
- Git commit: feat: connect citizen submission and tracking flow.

## Session 7 — 2026-12-10

- Goal: Build the staff review workspace and protect status updates.
- Completed: Added staff accounts with salted scrypt password hashes; a private CLI account-creation command; rate-limited sign-in; signed, HTTP-only, SameSite=Strict sessions; a filtered staff queue; private case detail; and validated status transitions with actor-attributed public timeline events. Staff contact details are excluded from citizen tracking responses. Status-event deletion no longer cascades with complaint deletion.
- Concepts learned: A password hash is not reversible; signed sessions detect tampering; cookie flags reduce browser exposure; database foreign keys and atomic commits protect the audit trail.
- Local setup: Generated a private session-signing key in the ignored `backend/.env` without displaying the file contents. The first staff account still needs to be created with `python -m app.cli create-admin`; enter its password only in the hidden terminal prompt.
- Verification: Alembic applied revision `1b51b9c1ae0a`; `alembic check` reported no schema drift; six unit/integration tests passed using rollback-only database transactions; frontend production build passed; API route and database health checks passed.
- Remaining before public deployment: Put the API behind HTTPS, set `ADMIN_COOKIE_SECURE=true`, use shared rate limiting, add CSRF/origin review and authorization audit, and complete security review. Maps, AI, localization, and deployment are still outstanding.
- Next small step: Create the local staff account, sign in, and review the dashboard in the browser; then move to map/analytics and multilingual AI slices.
- Git commit: feat: add staff review dashboard and authentication.


## Session 8 — 2026-12-10

- Goal: Add multilingual citizen assistance and useful staff map analytics.
- Completed: Added optional browser geolocation to report submission, database coordinate columns, a staff-only analytics endpoint with counts by status/category, resolution rate, and an interactive schematic map of opted-in coordinates. Added English/Hindi/Gujarati interface language selection and a local FAQ guide with matching answers in all three languages. Added an explainable local report check that suggests a category and flags possible duplicates without revealing other reports to anonymous users. Citizens may attach one JPEG/PNG/WebP photo (5 MB limit); uploads are decoded and re-encoded to strip EXIF/GPS metadata, and photo retrieval requires citizen tracking credentials or staff sign-in.
- Privacy: Coordinates are optional, exact pins are returned only by the authenticated staff analytics API, and citizen tracking responses do not include coordinates.
- Verification: Applied migrations `3a20e10d2d84` and `4f8f52dd1c09`; `alembic check` reported no schema drift; frontend production build passed; all 11 backend tests passed, covering photo sanitization/access, coordinates, triage, and staff workflows; anonymous analytics returned 401.
- Limits: This FAQ uses local intent matching rather than a hosted language model; the triage classifier is transparent keyword scoring rather than a trained or generative model. The map is a schematic coordinate plot without street tiles. Production hosting and security hardening remain.
- Next: Add explainable complaint category suggestions and duplicate alerts, then replace the schematic with an interactive basemap.
- Git commit: feat: add multilingual civic guide and privacy-safe analytics.
