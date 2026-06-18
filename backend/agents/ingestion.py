from __future__ import annotations

import json
import uuid
from pathlib import Path
from typing import Any

import fitz  # PyMuPDF
import pytesseract
from PIL import Image
from io import BytesIO
from qdrant_client import AsyncQdrantClient
from qdrant_client.models import Distance, PointStruct, VectorParams
from sqlalchemy.ext.asyncio import AsyncSession

from backend.config import settings
from backend.db.models import Chunk, Document, Figure
from backend.services.bm25_index import bm25_index
from backend.services.chunker import chunk_document
from backend.services.embedder import embedder

QDRANT_COLLECTION = "scisynth_chunks"
VECTOR_SIZE = 1024


def _extract_text_and_pages(doc: fitz.Document) -> list[dict[str, Any]]:
    pages = []
    for page_num, page in enumerate(doc, start=1):
        text = page.get_text("text")
        pages.append({"page_number": page_num, "text": text})
    return pages


def _ocr_page(page: fitz.Page) -> str:
    pix = page.get_pixmap(dpi=300)
    img = Image.open(BytesIO(pix.tobytes("png")))
    return pytesseract.image_to_string(img)


def _extract_tables(file_path: str) -> list[dict[str, Any]]:
    tables: list[dict[str, Any]] = []
    try:
        import camelot

        result = camelot.read_pdf(file_path, flavor="lattice", pages="all")
        if result.n == 0:
            result = camelot.read_pdf(file_path, flavor="stream", pages="all")
        for i, table in enumerate(result):
            tables.append({"index": i, "data": table.df.to_dict(orient="records")})
    except Exception:
        pass
    return tables


def _extract_figures(doc: fitz.Document) -> list[dict[str, Any]]:
    figures = []
    for page_num, page in enumerate(doc, start=1):
        image_list = page.get_images(full=True)
        for img_index, img in enumerate(image_list):
            rects = page.get_image_rects(img[0])
            bbox = rects[0] if rects else None
            figures.append(
                {
                    "page_number": page_num,
                    "xref": img[0],
                    "bbox": list(bbox) if bbox else None,
                    "figure_index": img_index,
                }
            )
    return figures


async def _ensure_qdrant_collection(client: AsyncQdrantClient) -> None:
    existing = await client.get_collections()
    names = [c.name for c in existing.collections]
    if QDRANT_COLLECTION not in names:
        await client.create_collection(
            collection_name=QDRANT_COLLECTION,
            vectors_config=VectorParams(size=VECTOR_SIZE, distance=Distance.COSINE),
        )


async def ingest_document(file_path: str, db: AsyncSession) -> Document:
    fitz_doc = fitz.open(file_path)

    pages = _extract_text_and_pages(fitz_doc)
    for page_data in pages:
        if len(page_data["text"]) < 100:
            page_data["text"] = _ocr_page(fitz_doc[page_data["page_number"] - 1])

    full_text = "\n\n".join(p["text"] for p in pages)
    tables = _extract_tables(file_path)
    figure_meta = _extract_figures(fitz_doc)

    title = Path(file_path).stem
    metadata_base: dict[str, Any] = {
        "file_path": file_path,
        "tables": tables,
    }

    raw_chunks = chunk_document(full_text, metadata_base)

    chunk_texts = [c["text"] for c in raw_chunks]
    embeddings = embedder.embed(chunk_texts)

    qdrant_client = AsyncQdrantClient(host=settings.QDRANT_HOST, port=settings.QDRANT_PORT)
    await _ensure_qdrant_collection(qdrant_client)

    document = Document(
        title=title,
        file_path=file_path,
        authors=[],
        abstract=None,
        doi=None,
    )
    db.add(document)
    await db.flush()

    chunk_orm_list: list[Chunk] = []
    qdrant_points: list[PointStruct] = []

    for i, (raw_chunk, embedding) in enumerate(zip(raw_chunks, embeddings)):
        embedding_id = str(uuid.uuid4())

        page_num: int | None = None
        for p in pages:
            if raw_chunk["text"][:50] in p["text"]:
                page_num = p["page_number"]
                break

        chunk_orm = Chunk(
            document_id=document.id,
            text=raw_chunk["text"],
            page_number=page_num,
            section=raw_chunk["metadata"].get("section"),
            embedding_id=embedding_id,
        )
        db.add(chunk_orm)
        chunk_orm_list.append(chunk_orm)

        qdrant_points.append(
            PointStruct(
                id=embedding_id,
                vector=embedding,
                payload={
                    "document_id": str(document.id),
                    "chunk_index": i,
                    "page_number": page_num,
                    "section": raw_chunk["metadata"].get("section"),
                    "text": raw_chunk["text"],
                },
            )
        )

    if qdrant_points:
        await qdrant_client.upsert(collection_name=QDRANT_COLLECTION, points=qdrant_points)

    bm25_index.build([c["text"] for c in raw_chunks])

    for fig in figure_meta:
        figure_orm = Figure(
            document_id=document.id,
            caption=None,
            figure_type="image",
            extracted_text=None,
            page_number=fig["page_number"],
            chunk_id=None,
        )
        db.add(figure_orm)

    await db.commit()
    await db.refresh(document)

    fitz_doc.close()
    return document
