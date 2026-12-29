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

See docs/MVP_SPEC.md, docs/BACKEND_DESIGN.md, docs/DEVELOPMENT_LOG.md, and docs/PORTFOLIO_DEMO.md for scope, decisions, and a demo path.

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


## Production-style deployment package

The repository includes Docker Compose, a private PostgreSQL network/volume, an Nginx static frontend/API proxy, database migrations at API startup, and GitHub Actions CI. The Compose web port binds to localhost only so a TLS reverse proxy can terminate HTTPS in front of it.

1. Install Docker Desktop on Windows and start it.
2. Copy `.env.production.example` to `.env.production`; generate strong, unique values for the database password and admin signing secret. Add an OpenAI API key only if you want the hosted AI option. Never put secrets in the Vite environment or Git.
3. Run `docker compose --env-file .env.production up --build -d` and open `http://localhost:8080`. For internet access, point a domain and HTTPS reverse proxy at `127.0.0.1:8080`; do not expose PostgreSQL or the API container directly.
4. Create the initial staff user inside the API container: `docker compose --env-file .env.production exec api python -m app.cli create-admin`.

For production, use managed secret storage, automated database backups, a hosted tile provider with an SLA or self-hosted tiles, private object storage for photos, and shared rate limiting. The default OpenStreetMap tile service is best-effort and has its own usage limits; attribution is visible on CivicLens maps. Check the [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/).

## Optional model-backed AI

Add `OPENAI_API_KEY` to the **backend** environment only. A citizen must separately opt in in the chatbot or category-check control before text is sent to OpenAI. Chat sends only that question; category checking sends only title and description, never location, contact data, or a photo. The Responses API call sets `store=false`; local FAQ and rules remain available when no key is configured. Model use may incur provider charges. See the [OpenAI Responses API reference](https://developers.openai.com/api/reference/python/resources/responses/methods/create).

## GitHub portfolio setup

A CI workflow runs the PostgreSQL-backed API suite and frontend production build on pushes and pull requests. This checkout currently has no Git remote configured, so publishing needs a GitHub repository and remote URL before `git push` can run.
