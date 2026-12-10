# CivicLens — AI-Powered Smart City Assistant

CivicLens is a portfolio project exploring how a city service can help residents report civic issues and help city teams review and resolve them.

## First release

- Submit a civic issue with a category, description, and location.
- Receive a reference number and private tracking code.
- Look up the report status.
- Give staff a path to review and update reports in a later milestone.

The current frontend is a visual, browser-session prototype. It does not contact a municipality or save reports to a server. Dashboard numbers and map locations are illustrative demo content.

## Planned architecture

- Frontend: React + TypeScript with Vite
- Backend: Python + FastAPI
- Database: PostgreSQL, with PostGIS for spatial queries when maps are introduced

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
