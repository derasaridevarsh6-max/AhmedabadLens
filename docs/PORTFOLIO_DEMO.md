# CivicLens — portfolio demo guide

## Five-minute walkthrough

1. Open the homepage and switch English, ગુજરાતી, and हिन्दी.
2. Open **City services**, fill in a sample road or drainage issue, and try the pre-submit category/duplicate check. The hosted AI checkbox is off by default; leave it off for the local rules demonstration.
3. Optionally add a small JPEG/PNG/WebP image and an approximate map pin. Submit and explain the one-time tracking code.
4. Open **Track a report**, enter both credentials, and show the private timeline and submitted photo.
5. Open **Staff**, sign in, review the report and photo, post a public status update, and review live metrics and the interactive Ahmedabad map.
6. Open the city guide. Demonstrate its local FAQ in each language; if an API key is configured, explicitly opt in and show a model-backed answer.

Use fictional descriptions, contact details, and locations in recorded demos. Never show `.env` values, private tracking codes, real citizen data, or API credentials. The consent control discloses exactly which text the model receives.

## Architecture

- React + TypeScript + Vite single-page web app; Leaflet map with visible OpenStreetMap attribution.
- FastAPI application with SQLAlchemy and Alembic migrations.
- PostgreSQL stores reports, staff accounts, audit events, and small sanitized prototype images.
- Signed HTTP-only staff session cookies protect review, analytics, and photo routes. Resident tracking requires both a reference number and private code.
- Optional OpenAI Responses API integration is behind backend-only secrets and per-action consent; local FAQ and rules remain usable without a key.
- Nginx serves the production build and proxies API paths; Docker Compose keeps PostgreSQL private. GitHub Actions runs PostgreSQL-backed tests and the frontend production build.

## Current boundaries to describe honestly

- This is a student portfolio prototype, not an official city service or emergency channel.
- AI categories and assistant replies are advisory. Similar-report matching is a local text/location heuristic, not an embedding-based model.
- English, Hindi, and Gujarati cover the main citizen report, tracking, assistant, and staff dashboard flows. Validation details, API-generated errors, and some map/provider text may still appear in English.
- OSM standard tiles are a development default. A real public deployment should use a tile provider whose terms and capacity fit the expected traffic.
- Photos are stored in PostgreSQL for the prototype; use private object storage before scaling.
- Deployment files are prepared. This checkout has no GitHub remote, Docker is not installed, and the backend OpenAI key is not configured. Publishing and model-backed answers remain inactive until those external setup items are supplied.

## Suggested portfolio evidence

Before sharing on GitHub, capture your own screenshots of the localized report flow, staff analytics map, photo review, and CI passing. Use fictional records and remove all local secrets from screenshots.
