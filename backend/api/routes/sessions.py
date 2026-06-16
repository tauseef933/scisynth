from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.db.models import Session
from backend.db.session import get_db

router = APIRouter()


class SessionSummary(BaseModel):
    session_id: str
    created_at: datetime
    message_count: int


@router.get("/sessions", response_model=list[SessionSummary])
async def list_sessions(db: AsyncSession = Depends(get_db)) -> list[SessionSummary]:
    result = await db.execute(select(Session).order_by(Session.created_at.desc()).limit(100))
    rows = result.scalars().all()
    return [
        SessionSummary(
            session_id=str(row.id),
            created_at=row.created_at,
            message_count=len(row.messages) if row.messages else 0,
        )
        for row in rows
    ]


@router.post("/sessions", response_model=SessionSummary)
async def create_session(db: AsyncSession = Depends(get_db)) -> SessionSummary:
    session = Session(
        id=uuid.uuid4(),
        user_id=None,
        messages=[],
        created_at=datetime.now(timezone.utc),
    )
    db.add(session)
    await db.commit()
    await db.refresh(session)
    return SessionSummary(
        session_id=str(session.id),
        created_at=session.created_at,
        message_count=0,
    )
