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

## Standalone plan visualiser

The standalone visualiser is a single HTML file for sharing a read-only plan with
someone who does not run the planner. Export JSON using **Data → Export JSON**
in the planner, then send the recipient both the export and
`visualiser/visualiser.html`. They can open the HTML file directly in a modern
browser and choose **Open plan JSON**. No server, SQLite database, installation
or internet connection is required. The selected data remains in memory in the
browser and the visualiser does not modify the JSON file.

The overview, project and people timelines, capacity and project table reuse the
planner's presentation views. **Plan Details** includes archived and unscheduled
projects, tasks, assignments, people, unavailability and dependencies. If an
export contains checkpoints, use the plan selector to view a checkpoint instead
of the current plan. The visualiser supports current version 2 exports and
version 1 or bare plan documents; malformed or unsupported files show an error.
Click a week in **Resource Capacity** for its read-only allocation and leave
breakdown. In the project timeline, click a project or phase; in the people
timeline, click an assignment or TBD bar to see its allocation and dates.
The project timeline also shows unscheduled backlog items and their estimated
durations above the timeline.

To rebuild the distributable after changing the frontend, run from `frontend`:

```sh
npm run build:visualiser
```

The output is `visualiser/visualiser.html`; share that file alone, not the
development HTML in `frontend`. Building requires the frontend dependencies,
but opening the resulting file does not.

## Persistence & API behavior

- SQLite schema upgrades run as ordered migrations at application startup.
- `GET /api/plan` returns an `ETag`; `PUT /api/plan` requires that value in `If-Match`. Stale writes return `412` instead of overwriting newer changes.
- Restoring a database backup first creates an automatic snapshot of the current database.


.\.venv\Scripts\Activate.ps1 

.\backend\.venv\Scripts\uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000