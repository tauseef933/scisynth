from __future__ import annotations

import re

import httpx
from pydantic import BaseModel

from backend.agents.retrieval import RetrievedChunk
from backend.agents.vision import FigureAnalysis
from backend.config import settings

_CHARS_PER_TOKEN = 4
_MAX_CONTEXT_CHARS = 8000 * _CHARS_PER_TOKEN

_SYSTEM_PROMPT = (
    "You are a scientific research assistant. Answer using ONLY the provided context. "
    "Cite every claim with [DOC_TITLE, p.PAGE]. If context is insufficient, say so. "
    "Flag contradictions between sources. Rate confidence: high/medium/low."
)

_CITATION_RE = re.compile(r"\[(.+?),\s*p\.(\d+)\]")


class Citation(BaseModel):
    document_title: str
    page_number: int


class AnalysisResult(BaseModel):
    answer: str
    citations: list[Citation]
    confidence: str
    contradictions_found: bool


def _build_context(chunks: list[RetrievedChunk], figures: list[FigureAnalysis]) -> str:
    sorted_chunks = sorted(chunks, key=lambda c: c.score, reverse=True)
    parts: list[str] = []
    total = 0

    for chunk in sorted_chunks:
        snippet = (
            f"[{chunk.document_title}, p.{chunk.page_number}]\n{chunk.text}"
        )
        if total + len(snippet) > _MAX_CONTEXT_CHARS:
            break
        parts.append(snippet)
        total += len(snippet)

    for fig in figures:
        if fig.finding:
            snippet = f"[Figure {fig.figure_id[:8]}] {fig.finding}"
            if total + len(snippet) <= _MAX_CONTEXT_CHARS:
                parts.append(snippet)
                total += len(snippet)

    return "\n\n---\n\n".join(parts)


def _extract_confidence(text: str) -> str:
    lowered = text.lower()
    for level in ("high", "medium", "low"):
        if level in lowered:
            return level
    return "medium"


def _has_contradictions(text: str) -> bool:
    markers = ("contradict", "however", "in contrast", "disagree", "conflict", "inconsistent")
    lowered = text.lower()
    return any(m in lowered for m in markers)


def _validate_citations(
    raw_citations: list[Citation], chunks: list[RetrievedChunk]
) -> list[Citation]:
    valid_keys = {
        (c.document_title.strip().lower(), c.page_number)
        for c in chunks
        if c.page_number is not None
    }
    validated: list[Citation] = []
    for cite in raw_citations:
        key = (cite.document_title.strip().lower(), cite.page_number)
        if key in valid_keys:
            validated.append(cite)
    return validated


async def analyze(
    query: str,
    chunks: list[RetrievedChunk],
    figures: list[FigureAnalysis],
) -> AnalysisResult:
    context = _build_context(chunks, figures)
    full_prompt = (
        f"Context:\n{context}\n\n"
        f"Question: {query}\n\n"
        "Answer (cite every claim, flag contradictions, state confidence level):"
    )

    async with httpx.AsyncClient(timeout=180.0) as client:
        response = await client.post(
            f"{settings.OLLAMA_BASE_URL}/api/generate",
            json={
                "model": "mistral",
                "system": _SYSTEM_PROMPT,
                "prompt": full_prompt,
                "stream": False,
            },
        )
        response.raise_for_status()
        answer: str = response.json()["response"]

    raw_citations = [
        Citation(document_title=m.group(1).strip(), page_number=int(m.group(2)))
        for m in _CITATION_RE.finditer(answer)
    ]
    validated_citations = _validate_citations(raw_citations, chunks)
    confidence = _extract_confidence(answer)
    contradictions = _has_contradictions(answer)

    return AnalysisResult(
        answer=answer,
        citations=validated_citations,
        confidence=confidence,
        contradictions_found=contradictions,
    )
