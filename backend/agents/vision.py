from __future__ import annotations

import base64
import json
import re
from typing import Any

import fitz
import httpx
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from backend.config import settings
from backend.db.models import Figure


class FigureAnalysis(BaseModel):
    figure_id: str
    chart_type: str | None
    axes: dict[str, Any] | None
    key_values: list[Any] | None
    finding: str | None


def _crop_figure_bytes(file_path: str, page_number: int, xref: int) -> bytes | None:
    try:
        doc = fitz.open(file_path)
        page = doc[page_number - 1]
        rects = page.get_image_rects(xref)
        if not rects:
            doc.close()
            return None
        rect = rects[0]
        clip = fitz.Rect(rect)
        pix = page.get_pixmap(clip=clip, dpi=150)
        img_bytes = pix.tobytes("png")
        doc.close()
        return img_bytes
    except Exception:
        return None


async def _call_llava(image_bytes: bytes) -> dict[str, Any]:
    b64 = base64.b64encode(image_bytes).decode("utf-8")
    prompt = (
        "Describe this scientific figure. Extract: chart type, axes labels, "
        "key values, main finding. Return JSON: "
        '{"chart_type": str, "axes": {"x": str, "y": str}, "key_values": [...], "finding": str}'
    )
    async with httpx.AsyncClient(timeout=120.0) as client:
        response = await client.post(
            f"{settings.OLLAMA_BASE_URL}/api/generate",
            json={
                "model": "llava",
                "prompt": prompt,
                "images": [b64],
                "stream": False,
            },
        )
        response.raise_for_status()
        raw: str = response.json()["response"]

    json_match = re.search(r"\{.*\}", raw, re.DOTALL)
    if json_match:
        try:
            return json.loads(json_match.group())
        except json.JSONDecodeError:
            pass
    return {"chart_type": None, "axes": None, "key_values": [], "finding": raw.strip()}


async def analyze_figures(figures: list[Figure], db: AsyncSession) -> list[FigureAnalysis]:
    results: list[FigureAnalysis] = []

    for figure in figures:
        doc_result = await db.get(
            __import__("backend.db.models", fromlist=["Document"]).Document,
            figure.document_id,
        )
        file_path: str | None = doc_result.file_path if doc_result else None

        img_bytes: bytes | None = None
        if file_path and figure.page_number:
            try:
                fitz_doc = fitz.open(file_path)
                page = fitz_doc[figure.page_number - 1]
                image_list = page.get_images(full=True)
                if image_list:
                    xref = image_list[0][0]
                    rects = page.get_image_rects(xref)
                    if rects:
                        pix = page.get_pixmap(clip=fitz.Rect(rects[0]), dpi=150)
                        img_bytes = pix.tobytes("png")
                fitz_doc.close()
            except Exception:
                img_bytes = None

        parsed: dict[str, Any] = {"chart_type": None, "axes": None, "key_values": [], "finding": None}
        if img_bytes:
            try:
                parsed = await _call_llava(img_bytes)
            except Exception:
                pass

        extracted_json = json.dumps(parsed)
        figure.extracted_text = extracted_json
        db.add(figure)

        results.append(
            FigureAnalysis(
                figure_id=str(figure.id),
                chart_type=parsed.get("chart_type"),
                axes=parsed.get("axes"),
                key_values=parsed.get("key_values"),
                finding=parsed.get("finding"),
            )
        )

    await db.commit()
    return results
