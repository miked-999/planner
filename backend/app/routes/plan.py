"""Core plan read, atomic sync, seed, and clear routes."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Header, HTTPException, Response
from pydantic import ValidationError

from ..db import (
    PlanVersionConflict,
    create_checkpoint_db,
    get_plan_version,
    is_db_non_empty,
    read_plan,
    write_plan,
)
from ..schemas import PlanDocument
from ..seed import build_sample_baseline_plan, build_sample_plan
from .backups import create_snapshot

router = APIRouter(prefix="/api/plan", tags=["plan"])


@router.get("", response_model=PlanDocument)
def get_plan(response: Response) -> PlanDocument:
    plan = read_plan()
    response.headers["ETag"] = f'"{get_plan_version()}"'
    return plan


@router.put("", response_model=PlanDocument)
def put_plan(
    plan: PlanDocument,
    response: Response,
    if_match: str | None = Header(default=None),
) -> PlanDocument:
    if if_match is None:
        raise HTTPException(
            status_code=428,
            detail="If-Match header is required; fetch the current plan before saving",
        )
    try:
        expected_version = int(if_match.strip().strip('"'))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid If-Match plan version") from exc
    try:
        saved = write_plan(plan, expected_version=expected_version)
    except PlanVersionConflict as exc:
        response.headers["ETag"] = f'"{exc.current_version}"'
        raise HTTPException(status_code=412, detail=str(exc)) from exc
    except (ValueError, ValidationError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    response.headers["ETag"] = f'"{get_plan_version()}"'
    return saved


@router.post("/seed", response_model=PlanDocument)
def seed_sample_plan(response: Response) -> PlanDocument:
    if is_db_non_empty():
        create_snapshot("Auto pre-seed")
    sample = build_sample_plan()
    saved = write_plan(sample)
    # Seed a sample historical baseline checkpoint from 2 weeks ago so Compare Mode works out-of-the-box
    baseline = build_sample_baseline_plan()
    two_weeks_ago = (datetime.now(timezone.utc) - timedelta(days=14)).isoformat()
    create_checkpoint_db(
        label="Q4 Kickoff Baseline",
        note="Initial Q4 roadmap agreed at steering committee before Alpha scope expansion and Beta slip.",
        kind="manual",
        created_by="Local User",
        plan_override=baseline,
        created_at_override=two_weeks_ago,
    )
    response.headers["ETag"] = f'"{get_plan_version()}"'
    return saved


@router.post("/clear", response_model=PlanDocument)
def clear_plan(response: Response) -> PlanDocument:
    if is_db_non_empty():
        create_snapshot("Auto pre-clear")
    cleared = write_plan(PlanDocument())
    response.headers["ETag"] = f'"{get_plan_version()}"'
    return cleared
