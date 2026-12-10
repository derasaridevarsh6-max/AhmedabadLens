# CivicLens — AI-Powered Smart City Assistant

CivicLens is a portfolio project exploring how a city service can help residents report civic issues and help city teams review and resolve them.

## Current capabilities

- Citizen reports are saved in PostgreSQL with a one-time private tracking code.
- Residents may attach one JPEG, PNG, or WebP issue photo (up to 5 MB); images are re-encoded to remove EXIF location metadata, and report photos require the private tracking code or staff sign-in to view.
- Residents can check a report timeline using both the reference and private code.
- Staff can sign in, review reports, and post public status updates.
- Staff analytics show live report counts and opt-in map coordinates. Exact map points are staff-only; citizen tracking responses omit them.
- Residents can optionally share the browser's approximate location when filing a report.
- The interface includes English, Hindi, and Gujarati navigation plus a local FAQ guide.
- A pre-submit check suggests a category and warns of a similar nearby report without exposing that report’s details.

This is a portfolio prototype, not an official municipal service. The map is a schematic plot of shared coordinates. The multilingual guide uses local FAQ matching; it is not connected to a generative AI model. A trained or generative AI model, broader multilingual coverage, a street-level basemap, and public deployment remain planned work.

## Planned architecture

- Frontend: React + TypeScript with Vite
- Backend: Python + FastAPI
- Database: PostgreSQL; optional coordinates are stored for staff map views

See docs/MVP_SPEC.md, docs/BACKEND_DESIGN.md, and docs/DEVELOPMENT_LOG.md for scope and decisions.

## Run the frontend

From the repository root:

    cd frontend
    npm install
    npm run dev

## Run the backend

From the repository root:

    cd backend
    Copy-Item .env.example .env

Open `backend/.env` in VS Code and replace `DB_PASSWORD` with the password you created for PostgreSQL. Keep that file private; it is ignored by Git. Do not paste the password into chat or commit it.

Then run:

    .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload

The API health endpoint is available at http://127.0.0.1:8000/health. After configuring the database, check http://127.0.0.1:8000/health/database. Staff review APIs are under `/api/v1/admin`; sign-in uses a local staff account and an HTTP-only signed session cookie. Interactive API documentation is available at http://127.0.0.1:8000/docs during development.

## Learning approach

CivicLens is built in small milestones. Each feature should be understood, explained, and reviewed before moving on.

## License

License to be decided before public release.

## Staff workspace and local account

Set `ADMIN_SESSION_SECRET` in `backend/.env` to a random value of at least 32 characters. For a fresh setup, generate one locally with `py -c "import secrets; print(secrets.token_urlsafe(48))"` and paste it only into the local file. Then create the first staff login from the backend folder:

    .\.venv\Scripts\python.exe -m app.cli create-admin

The command prompts for the staff email and a password without displaying the password as you type. There is no public staff registration route.

## Run backend checks

From the repository root:

    cd backend
    .\.venv\Scripts\python.exe -m unittest discover -s tests -v

The database workflow checks use outer transactions and roll back their records after each test.
