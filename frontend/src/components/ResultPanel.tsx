import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AnalysisResult, Citation } from "../types";

interface Props {
  result: AnalysisResult;
  sessionId: string;
}

const CONFIDENCE_STYLES: Record<string, string> = {
  high: "bg-green-100 text-green-800 border-green-300",
  medium: "bg-yellow-100 text-yellow-800 border-yellow-300",
  low: "bg-red-100 text-red-800 border-red-300",
};

function CitationChip({ citation }: { citation: Citation }) {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 border border-blue-200 rounded text-xs text-blue-800">
      {citation.document_title} — p.{citation.page_number}
    </span>
  );
}

export function ResultPanel({ result, sessionId }: Props) {
  const [downloading, setDownloading] = useState(false);
  const [reportError, setReportError] = useState("");

  const downloadReport = async () => {
    setDownloading(true);
    setReportError("");
    try {
      const res = await fetch("/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail ?? `Report generation failed: ${res.status}`);
      }
      const data = await res.json();
      window.open(data.pdf_download_url, "_blank");
    } catch (e) {
      setReportError(e instanceof Error ? e.message : "Failed to generate report");
    } finally {
      setDownloading(false);
    }
  };

  const confidenceStyle =
    CONFIDENCE_STYLES[result.confidence] ?? CONFIDENCE_STYLES["medium"];

  return (
    <div className="border border-gray-200 rounded-lg p-5 bg-white">
      <div className="flex items-center gap-3 mb-4">
        <span
          className={`text-xs font-semibold px-2 py-1 rounded border ${confidenceStyle}`}
        >
          Confidence: {result.confidence}
        </span>
        {result.contradictions_found && (
          <span className="text-xs font-semibold px-2 py-1 rounded border bg-orange-100 text-orange-800 border-orange-300">
            ⚠ Contradictions detected
          </span>
        )}
      </div>

      <div className="prose prose-sm max-w-none mb-5">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{result.answer}</ReactMarkdown>
      </div>

      {result.citations.length > 0 && (
        <div className="mb-5">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
            Citations
          </p>
          <div className="flex flex-wrap gap-2">
            {result.citations.map((c: Citation, i: number) => (
              <CitationChip key={i} citation={c} />
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-3">
        <button
          onClick={downloadReport}
          disabled={downloading}
          className="px-4 py-2 bg-gray-800 text-white text-sm rounded-lg hover:bg-gray-900 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {downloading ? "Generating…" : "Download PDF Report"}
        </button>
        {reportError && (
          <span className="text-red-600 text-xs">{reportError}</span>
        )}
      </div>
    </div>
  );
}
