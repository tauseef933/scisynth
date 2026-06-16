from __future__ import annotations

import re
import textwrap
from pathlib import Path

import markdown as md
from pydantic import BaseModel
from weasyprint import HTML

from backend.agents.analysis import AnalysisResult, Citation

_REPORT_DIR = Path("/tmp/scisynth_reports")
_CITATION_RE = re.compile(r"\[(.+?),\s*p\.(\d+)\]")


class ReportOutput(BaseModel):
    markdown_text: str
    bibtex: str
    pdf_path: str


def _render_markdown(result: AnalysisResult) -> str:
    lines: list[str] = ["# SciSynth Analysis Report", "", result.answer, ""]

    if result.contradictions_found:
        lines += [
            "## Contradictions Detected",
            "",
            "| Paper | Claim | Confidence |",
            "|-------|-------|------------|",
        ]
        for cite in result.citations:
            lines.append(
                f"| {cite.document_title} | See p.{cite.page_number} | {result.confidence} |"
            )
        lines.append("")

    lines += ["## References", ""]
    seen: dict[str, int] = {}
    ref_num = 1
    for cite in result.citations:
        key = cite.document_title.lower()
        if key not in seen:
            seen[key] = ref_num
            lines.append(
                f"[{ref_num}] {cite.document_title}. p. {cite.page_number}."
            )
            ref_num += 1
    lines.append("")

    return "\n".join(lines)


def _render_bibtex(citations: list[Citation]) -> str:
    entries: list[str] = []
    seen: set[str] = set()

    for cite in citations:
        slug = re.sub(r"\W+", "_", cite.document_title.lower())[:40]
        if slug in seen:
            continue
        seen.add(slug)

        entry = textwrap.dedent(
            f"""\
            @article{{{slug},
              title  = {{{cite.document_title}}},
              note   = {{p. {cite.page_number}}},
            }}"""
        )
        entries.append(entry)

    return "\n\n".join(entries)


def _markdown_to_pdf(markdown_text: str, output_path: Path) -> None:
    html_body = md.markdown(markdown_text, extensions=["tables"])
    full_html = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<style>
  body {{ font-family: Georgia, serif; margin: 2cm; font-size: 11pt; }}
  h1 {{ font-size: 18pt; border-bottom: 1px solid #333; padding-bottom: 4px; }}
  h2 {{ font-size: 14pt; margin-top: 1.5em; }}
  table {{ border-collapse: collapse; width: 100%; margin: 1em 0; }}
  th, td {{ border: 1px solid #aaa; padding: 6px 10px; text-align: left; }}
  th {{ background: #f0f0f0; }}
  p {{ line-height: 1.6; }}
</style>
</head>
<body>{html_body}</body>
</html>"""
    HTML(string=full_html).write_pdf(str(output_path))


def generate_report(result: AnalysisResult, session_id: str) -> ReportOutput:
    _REPORT_DIR.mkdir(parents=True, exist_ok=True)

    markdown_text = _render_markdown(result)
    bibtex = _render_bibtex(result.citations)

    pdf_path = _REPORT_DIR / f"{session_id}.pdf"
    _markdown_to_pdf(markdown_text, pdf_path)

    return ReportOutput(
        markdown_text=markdown_text,
        bibtex=bibtex,
        pdf_path=str(pdf_path),
    )
