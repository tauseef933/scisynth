from __future__ import annotations

import uuid
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from backend.agents.ingestion import ingest_document
from backend.db.session import get_db

router = APIRouter()

UPLOAD_DIR = Path("/tmp/scisynth_uploads")


async def _run_ingestion(file_path: str, db: AsyncSession) -> None:
    await ingest_document(file_path, db)


@router.post("/upload")
async def upload_document(
    file: UploadFile,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

    document_id = str(uuid.uuid4())
    dest = UPLOAD_DIR / f"{document_id}.pdf"

    contents = await file.read()
    dest.write_bytes(contents)

    background_tasks.add_task(_run_ingestion, str(dest), db)

    return {"document_id": document_id, "status": "processing"}
