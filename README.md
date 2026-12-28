# VromonAI

Discover Bangladesh. Let AI Plan Your Journey.

This repository contains a working development release. It is **not cleared for production**. The browser UI, API and local storage run without credentials. See [release status](docs/STATUS.md) for scope and gaps.

## Run on Windows

Use Node 24, Python 3.14 and two terminals at the repository root. Defaults use a browser-specific guest token and a local SQLite file. No environment file is required for a demo.

```powershell
Set-Location backend
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
.venv/Scripts/python -m uvicorn app.main:app --no-access-log
```

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev -- --hostname 127.0.0.1
```

Open [VromonAI](http://localhost:3000) using localhost, the default CORS origin. [Swagger](http://127.0.0.1:8000/docs) and [OpenAPI JSON](http://127.0.0.1:8000/openapi.json) describe the running API. [Health](http://127.0.0.1:8000/api/v1/health) checks database connectivity and reports configured providers. Presence of keys does not establish provider health.

Try the student template on the homepage, select a destination or leave discovery open, and review travelers and dates. The last step discloses which engine will run. Successful generation saves a trip. Compare the three budgets, add a shared expense, and try a single-use invite in a separate browser profile.

For Docker development run `docker compose up --build` from the root. The Compose volume persists demo data. The frontend requires rebuilding for public variable changes. Compose uses COMPOSE_DATABASE_URL for PostgreSQL.

## Verification

From backend run `.venv/Scripts/python -m pytest -q` and `.venv/Scripts/ruff check app tests`. Tests use a separate in-memory database and turn off live providers. Run `python supabase/build_seed.py` from the repository root after editing backend/app/catalog.json and copy that catalog into frontend/catalog.json.

From frontend run `npm.cmd run build`. Run `npx.cmd playwright install chromium` and `npm.cmd test` with both local services running in demo mode and Gemini disabled. Set CHROME_PATH to an installed headless Chromium executable if required. The browser suite creates guest trips, so use an isolated development database.

The installable app registers its offline fallback only in production builds. Run `npm.cmd start` after the build with port 3000 free. Save a copy in a trip overview, reload once online, then disconnect and reload. Offline expenses are queued locally for explicit import in the corresponding online Expenses tab. Snapshots are readable by anyone using that browser profile. Remove them on the Offline copies page.

## Reference

- [Architecture and phased plan](docs/PLAN.md)
- [Provider setup, deployment and database](docs/DEPLOY.md)
- [Feature coverage and test boundaries](docs/STATUS.md)
- [Open Admin Data geography](https://github.com/open-admin-data/bangladesh-administrative-divisions) adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Retained English and Bangla names, identifiers, hierarchy and coordinates. The separate destination list contains manually curated approximate points.
- [Image credits](frontend/components/Pages.tsx) appear on the About page. Wikimedia Commons photographs are displayed cropped and compressed under their original CC BY-SA 4.0 license. Map tiles credit OpenStreetMap contributors.
