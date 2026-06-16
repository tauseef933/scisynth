from __future__ import annotations

from langchain_text_splitters import RecursiveCharacterTextSplitter

from backend.config import settings


def _is_section_boundary(line: str) -> bool:
    stripped = line.strip()
    if not stripped:
        return False
    return stripped.isupper() or stripped.endswith(":")


def chunk_document(text: str, metadata: dict) -> list[dict]:
    splitter = RecursiveCharacterTextSplitter(
        separators=["\n\n", "\n", ". ", " "],
        chunk_size=settings.CHUNK_SIZE,
        chunk_overlap=settings.CHUNK_OVERLAP,
        length_function=len,
        is_separator_regex=False,
    )

    lines = text.split("\n")
    segments: list[str] = []
    current_lines: list[str] = []

    for line in lines:
        if _is_section_boundary(line) and current_lines:
            segments.append("\n".join(current_lines))
            current_lines = [line]
        else:
            current_lines.append(line)

    if current_lines:
        segments.append("\n".join(current_lines))

    chunks: list[dict] = []
    current_section: str | None = None

    for segment in segments:
        first_line = segment.split("\n")[0].strip()
        if _is_section_boundary(first_line):
            current_section = first_line

        sub_chunks = splitter.split_text(segment)
        for sub_chunk in sub_chunks:
            chunk_meta = {**metadata, "section": current_section}
            chunks.append({"text": sub_chunk, "metadata": chunk_meta})

    return chunks
