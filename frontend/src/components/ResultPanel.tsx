import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { apiFetch } from "../api";
import { AnalysisResult, Citation } from "../types";

interface Props {
  result: AnalysisResult;
  sessionId: string;
}

const CONFIDENCE = {
  high: {
    dot: "bg-[#10B981]",
    label: "High Confidence",
    classes: "bg-[#10B981]/10 text-[#10B981] border-[#10B981]/30",
  },
  medium: {
    dot: "bg-[#F59E0B]",
    label: "Medium Confidence",
    classes: "bg-[#F59E0B]/10 text-[#F59E0B] border-[#F59E0B]/30",
  },
  low: {
    dot: "bg-[#EF4444]",
    label: "Low Confidence",
    classes: "bg-[#EF4444]/10 text-[#EF4444] border-[#EF4444]/30",
  },
} as const;

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-semibold uppercase tracking-widest text-[#4B5563] mb-3">
      {children}
    </p>
  );
}

function CitationChip({ citation, index }: { citation: Citation; index: number }) {
  return (
    <div className="inline-flex items-center gap-2 px-3 py-2 bg-[#6366F1]/10 border border-[#6366F1]/20 rounded-lg text-xs transition-all duration-150 hover:bg-[#6366F1]/20 hover:border-[#6366F1]/40 cursor-default">
      <svg className="w-3 h-3 text-[#6366F1] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
      <span className="text-[#A5B4FC] font-medium max-w-[160px] truncate">
        {citation.document_title}
      </span>
      <span className="text-[#4B5563] shrink-0">· p.{citation.page_number}</span>
    </div>
  );
}

export function ResultPanel({ result, sessionId }: Props) {
  const [downloading, setDownloading] = useState(false);
  const [reportError, setReportError] = useState("");

  const downloadReport = async () => {
    setDownloading(true);
    setReportError("");
    try {
      const res = await apiFetch("/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { detail?: string }).detail ?? `Report failed: ${res.status}`);
      }
      const data = await res.json();
      window.open(data.pdf_download_url as string, "_blank");
    } catch (e) {
      setReportError(e instanceof Error ? e.message : "Failed to generate report");
    } finally {
      setDownloading(false);
    }
  };

  const conf = CONFIDENCE[result.confidence] ?? CONFIDENCE.medium;

  return (
    <div className="animate-fade-slide-up">
      {/* Metadata bar */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold ${conf.classes}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${conf.dot}`} />
          {conf.label}
        </span>

        {result.contradictions_found && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold bg-[#F97316]/10 text-[#FB923C] border-[#F97316]/30">
            <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd"
                d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                clipRule="evenodd"
              />
            </svg>
            Contradictions Detected
          </span>
        )}

        <div className="ml-auto flex items-center gap-1.5 text-[#4B5563] text-xs">
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Analyzed just now
        </div>
      </div>

      {/* Answer section */}
      <div className="mb-6">
        <SectionLabel>Synthesis</SectionLabel>
        <div className="bg-[#111827] rounded-xl p-6 border border-[#2D3748] shadow-[0_0_30px_rgba(99,102,241,0.08)]">
          <div className="prose prose-sm max-w-none
            [&_p]:text-[#D1D5DB] [&_p]:leading-7
            [&_strong]:text-white [&_strong]:font-semibold
            [&_h1]:text-white [&_h1]:font-bold [&_h1]:border-b [&_h1]:border-[#2D3748] [&_h1]:pb-2 [&_h1]:mb-4
            [&_h2]:text-white [&_h2]:font-bold [&_h2]:border-b [&_h2]:border-[#2D3748] [&_h2]:pb-2 [&_h2]:mb-4
            [&_h3]:text-white [&_h3]:font-semibold [&_h3]:mb-3
            [&_code]:bg-[#1C2333] [&_code]:text-[#A5B4FC] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-xs [&_code]:before:content-none [&_code]:after:content-none
            [&_pre]:bg-[#1C2333] [&_pre]:border [&_pre]:border-[#2D3748] [&_pre]:rounded-xl [&_pre]:p-4
            [&_blockquote]:border-l-[#6366F1] [&_blockquote]:border-l-2 [&_blockquote]:pl-4 [&_blockquote]:text-[#9CA3AF] [&_blockquote]:not-italic
            [&_ul]:text-[#D1D5DB] [&_ol]:text-[#D1D5DB]
            [&_li]:text-[#D1D5DB] [&_li]:leading-7
            [&_a]:text-[#818CF8] [&_a]:no-underline hover:[&_a]:underline
            [&_hr]:border-[#2D3748]
            [&_table]:text-[#D1D5DB] [&_th]:text-white [&_th]:font-semibold [&_th]:border-b [&_th]:border-[#2D3748] [&_td]:border-b [&_td]:border-[#1C2333]
          ">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{result.answer}</ReactMarkdown>
          </div>
        </div>
      </div>

      {/* Citations section */}
      {result.citations.length > 0 && (
        <div className="mb-6">
          <SectionLabel>Sources</SectionLabel>
          <div className="flex flex-wrap gap-2">
            {result.citations.map((c: Citation, i: number) => (
              <CitationChip key={i} citation={c} index={i} />
            ))}
          </div>
        </div>
      )}

      {/* Export section */}
      <div className="border-t border-[#2D3748] pt-6">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-[#9CA3AF]">Export Report</p>
          <div className="flex items-center gap-3">
            <button
              onClick={downloadReport}
              disabled={downloading}
              className={[
                "flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium",
                "bg-[#1C2333] border border-[#2D3748] text-[#F9FAFB]",
                "transition-all duration-150",
                downloading
                  ? "opacity-50 cursor-not-allowed"
                  : "hover:bg-[#252E3F] hover:border-[#4B5563]",
              ].join(" ")}
            >
              {downloading ? (
                <>
                  <svg className="animate-spin h-4 w-4 text-[#6366F1] shrink-0" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  Generating…
                </>
              ) : (
                <>
                  <svg className="h-4 w-4 text-[#6366F1] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                  </svg>
                  Download PDF
                </>
              )}
            </button>
          </div>
        </div>

        {reportError && (
          <p className="mt-3 text-xs text-[#EF4444]">{reportError}</p>
        )}
      </div>
    </div>
  );
}
