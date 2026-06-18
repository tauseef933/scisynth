from __future__ import annotations

import uuid
from typing import Any

import httpx
from pydantic import BaseModel
from qdrant_client import AsyncQdrantClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.agents.ingestion import QDRANT_COLLECTION
from backend.config import settings
from backend.db.models import Chunk, Document
from backend.services.bm25_index import bm25_index
from backend.services.embedder import embedder


class RetrievedChunk(BaseModel):
    chunk_id: str
    document_id: str
    text: str
    score: float
    document_title: str
    doi: str | None
    page_number: int | None
    section: str | None


async def _hyde_embed(query: str) -> list[float]:
    prompt = f"Write a 3-sentence scientific answer to: {query}"
    async with httpx.AsyncClient(timeout=60.0) as client:
        response = await client.post(
            f"{settings.OLLAMA_BASE_URL}/api/generate",
            json={"model": "mistral", "prompt": prompt, "stream": False},
        )
        response.raise_for_status()
        hypothetical_answer: str = response.json()["response"]

    embeddings = embedder.embed([hypothetical_answer])
    return embeddings[0]


async def _dense_retrieve(
    hyde_vector: list[float], top_k: int
) -> list[dict[str, Any]]:
    client = AsyncQdrantClient(host=settings.QDRANT_HOST, port=settings.QDRANT_PORT)
    results = await client.search(
        collection_name=QDRANT_COLLECTION,
        query_vector=hyde_vector,
        limit=top_k,
        with_payload=True,
    )
    return [
        {
            "embedding_id": str(hit.id),
            "score": hit.score,
            "payload": hit.payload or {},
        }
        for hit in results
    ]


async def _sparse_retrieve(
    query: str, top_k: int, db: AsyncSession
) -> list[dict[str, Any]]:
    rows = (await db.execute(select(Chunk.embedding_id, Chunk.text))).all()
    if not rows:
        return []

    texts = [row.text for row in rows]
    embedding_ids = [row.embedding_id for row in rows]

    bm25_hits = bm25_index.search(query, top_k)
    results: list[dict[str, Any]] = []
    for idx, score in bm25_hits:
        if idx < len(embedding_ids):
            results.append(
                {
                    "embedding_id": embedding_ids[idx],
                    "score": score,
                    "payload": {"text": texts[idx]},
                }
            )
    return results


def _merge_candidates(
    dense: list[dict[str, Any]], sparse: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    seen: dict[str, dict[str, Any]] = {}
    for item in dense:
        eid = item["embedding_id"]
        if eid not in seen:
            seen[eid] = item
    for item in sparse:
        eid = item["embedding_id"]
        if eid not in seen:
            seen[eid] = item
    return list(seen.values())


def _rerank(query: str, candidates: list[dict[str, Any]], top_k: int) -> list[dict[str, Any]]:
    from sentence_transformers import CrossEncoder

    model = CrossEncoder(settings.RERANKER_MODEL)
    pairs = [(query, c["payload"].get("text", "")) for c in candidates]
    scores: list[float] = model.predict(pairs).tolist()

    for candidate, score in zip(candidates, scores):
        candidate["rerank_score"] = score

    candidates.sort(key=lambda x: x["rerank_score"], reverse=True)
    return candidates[:top_k]


async def retrieve(query: str, top_k: int, db: AsyncSession) -> list[RetrievedChunk]:
    hyde_vector = await _hyde_embed(query)

    dense_results = await _dense_retrieve(hyde_vector, top_k * 2)
    sparse_results = await _sparse_retrieve(query, top_k * 2, db)

    candidates = _merge_candidates(dense_results, sparse_results)
    ranked = _rerank(query, candidates, top_k)

    embedding_ids = [c["embedding_id"] for c in ranked if c.get("embedding_id")]
    chunk_rows: list[Chunk] = []
    if embedding_ids:
        result = await db.execute(
            select(Chunk).where(Chunk.embedding_id.in_(embedding_ids))
        )
        chunk_rows = list(result.scalars().all())

    chunk_by_eid: dict[str, Chunk] = {c.embedding_id: c for c in chunk_rows if c.embedding_id}

    doc_ids = {c.document_id for c in chunk_rows}
    doc_rows: list[Document] = []
    if doc_ids:
        result = await db.execute(
            select(Document).where(Document.id.in_(doc_ids))
        )
        doc_rows = list(result.scalars().all())

    doc_by_id: dict[uuid.UUID, Document] = {d.id: d for d in doc_rows}

    retrieved: list[RetrievedChunk] = []
    for candidate in ranked:
        eid = candidate.get("embedding_id")
        chunk = chunk_by_eid.get(eid) if eid else None
        if chunk is None:
            continue
        doc = doc_by_id.get(chunk.document_id)
        retrieved.append(
            RetrievedChunk(
                chunk_id=str(chunk.id),
                document_id=str(chunk.document_id),
                text=chunk.text,
                score=candidate["rerank_score"],
                document_title=doc.title if doc else "",
                doi=doc.doi if doc else None,
                page_number=chunk.page_number,
                section=chunk.section,
            )
        )

    return retrieved
