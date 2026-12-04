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
    py -m venv .venv
    .\.venv\Scripts\python.exe -m pip install -r requirements.txt
    .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload

The health endpoint is available at http://127.0.0.1:8000/health. Interactive API documentation is available at http://127.0.0.1:8000/docs during development.

## Learning approach

CivicLens is built in small milestones. Each feature should be understood, explained, and reviewed before moving on.

## License

License to be decided before public release.
