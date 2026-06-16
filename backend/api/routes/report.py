from __future__ import annotations

import json
from pathlib import Path

import redis
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from backend.agents.analysis import AnalysisResult
from backend.agents.report import generate_report
from backend.config import settings

router = APIRouter()

_REPORT_DIR = Path("/tmp/scisynth_reports")


def _redis_client() -> redis.Redis:
    return redis.Redis.from_url(settings.REDIS_URL, decode_responses=True)


def _result_key(session_id: str) -> str:
    return f"session:{session_id}:result"


class ReportRequest(BaseModel):
    session_id: str


class ReportResponse(BaseModel):
    markdown: str
    bibtex: str
    pdf_download_url: str


@router.post("/report", response_model=ReportResponse)
async def create_report(body: ReportRequest) -> ReportResponse:
    client = _redis_client()
    raw = client.get(_result_key(body.session_id))
    if raw is None:
        raise HTTPException(
            status_code=404,
            detail=f"No analysis result found for session '{body.session_id}'. Run /query first.",
        )

    result = AnalysisResult.model_validate(json.loads(raw))
    output = generate_report(result, body.session_id)

    return ReportResponse(
        markdown=output.markdown_text,
        bibtex=output.bibtex,
        pdf_download_url=f"/report/{body.session_id}/pdf",
    )


@router.get("/report/{session_id}/pdf")
async def download_pdf(session_id: str) -> FileResponse:
    pdf_path = _REPORT_DIR / f"{session_id}.pdf"
    if not pdf_path.exists():
        raise HTTPException(status_code=404, detail="PDF not found. Call POST /report first.")
    return FileResponse(
        path=str(pdf_path),
        media_type="application/pdf",
        filename=f"scisynth_report_{session_id}.pdf",
    )
