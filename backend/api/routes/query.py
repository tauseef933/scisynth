from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from backend.agents.analysis import AnalysisResult
from backend.agents.orchestrator import run_pipeline
from backend.db.models import Session
from backend.db.session import get_db

router = APIRouter()


class QueryRequest(BaseModel):
    query: str
    session_id: str | None = None
    top_k: int = 10


async def _upsert_session(
    db: AsyncSession,
    session_id: str | None,
    query: str,
    result: AnalysisResult,
) -> str:
    if session_id:
        row = await db.get(Session, uuid.UUID(session_id))
        if row is None:
            row = Session(
                id=uuid.UUID(session_id),
                messages=[],
                created_at=datetime.now(timezone.utc),
            )
            db.add(row)
    else:
        row = Session(
            id=uuid.uuid4(),
            messages=[],
            created_at=datetime.now(timezone.utc),
        )
        db.add(row)
        session_id = str(row.id)

    messages = list(row.messages or [])
    messages.append({"role": "user", "content": query})
    messages.append({"role": "assistant", "content": result.answer})
    row.messages = messages
    await db.commit()
    return session_id


@router.post("/query", response_model=AnalysisResult)
async def query_documents(
    body: QueryRequest,
    db: AsyncSession = Depends(get_db),
) -> AnalysisResult:
    result = await run_pipeline(body.query, body.session_id, body.top_k, db)
    await _upsert_session(db, body.session_id, body.query, result)
    return result
