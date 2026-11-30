# Simplified Project & Resource Planner (v0.2)

A lightweight, locally hosted web application for high-level project planning, team capacity allocation, Finish-to-Start dependency cascade previews, and What-if scheduling alongside Jira.

## Quick Start

### Production / Single-Server Mode (`http://127.0.0.1:8000`)

Builds the frontend once and serves both the SPA and SQLite REST API from FastAPI:

```sh
make start
```

### Development Mode (Hot Reload)

Run the FastAPI server (`:8000`) and Vite dev server (`:5173`) in two terminals:

```sh
make dev-backend
make dev-frontend
```

### Running Tests

```sh
make test
```

## Data Storage & Stakeholder Exports

- Live database: `data/planner.db` (SQLite WAL mode, auto-saved on every edit)
- Snapshots: `data/backups/*.db`
- **TBD Demand Slots & "Who fits?"**: Add unassigned `TBD` roles on projects or phases and rank team members by real free capacity.
- **Presentation Mode & Stakeholder Snapshots**: Toggle **Present** for a clean read-only view, or click **Snapshot** to export high-DPI PNGs, copy to clipboard, or print a 1-page Landscape PDF.
- Lossless JSON & Excel CSV exports available via **Data** in the top bar.

## Persistence & API behavior

- SQLite schema upgrades run as ordered migrations at application startup.
- `GET /api/plan` returns an `ETag`; `PUT /api/plan` requires that value in `If-Match`. Stale writes return `412` instead of overwriting newer changes.
- Restoring a database backup first creates an automatic snapshot of the current database.


.\.venv\Scripts\Activate.ps1 

.\backend\.venv\Scripts\uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000