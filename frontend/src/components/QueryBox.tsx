import React, { useState, useRef } from "react";
import { apiFetch } from "../api";
import { AnalysisResult, SessionSummary } from "../types";

interface Props {
  sessionId: string | null;
  onResult: (result: AnalysisResult, sessionId: string) => void;
}

async function ensureSession(existingId: string | null): Promise<string> {
  if (existingId) return existingId;
  const res = await apiFetch("/sessions", { method: "POST" });
  if (!res.ok) throw new Error("Failed to create session");
  const data: SessionSummary = await res.json();
  return data.session_id;
}

export function QueryBox({ sessionId, onResult }: Props) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [focused, setFocused] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const charCount = query.length;
  const MAX_CHARS = 2000;
  const isOverLimit = charCount > MAX_CHARS;
  const canSubmit = !loading && query.trim().length > 0 && !isOverLimit;

  const submit = async () => {
    if (!canSubmit) return;
    setLoading(true);
    setError("");

    try {
      const sid = await ensureSession(sessionId);
      const res = await apiFetch("/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: query.trim(), session_id: sid, top_k: 10 }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { detail?: string }).detail ?? `Query failed: ${res.status}`);
      }
      const data: AnalysisResult = await res.json();
      onResult(data, sid);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="mb-8">
      <div
        ref={wrapperRef}
        onClick={() => wrapperRef.current?.querySelector("textarea")?.focus()}
        className={[
          "rounded-2xl border bg-[#111827] transition-all duration-150 cursor-text",
          focused
            ? "border-[#6366F1] ring-1 ring-[#6366F1]/30"
            : "border-[#2D3748] hover:border-[#4B5563]",
        ].join(" ")}
      >
        <textarea
          className="w-full bg-transparent border-none outline-none p-4 text-[#F9FAFB] placeholder-[#4B5563] text-sm leading-relaxed resize-none min-h-[100px]"
          placeholder="Ask a question about your uploaded papers…&#10;e.g. What are the main findings on CRISPR efficiency?"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          disabled={loading}
          rows={4}
        />

        <div className="flex items-center justify-between px-4 pb-3">
          <span className="text-xs text-[#4B5563]">Ctrl+Enter to submit</span>

          <div className="flex items-center gap-3">
            <span
              className={`text-xs tabular-nums ${
                isOverLimit ? "text-[#EF4444]" : "text-[#4B5563]"
              }`}
            >
              {charCount}/{MAX_CHARS}
            </span>

            <button
              onClick={(e) => {
                e.stopPropagation();
                submit();
              }}
              disabled={!canSubmit}
              className={[
                "flex items-center gap-2 px-6 py-2 rounded-xl text-sm font-semibold text-white",
                "transition-all duration-150",
                canSubmit
                  ? "bg-[#6366F1] hover:bg-[#4F46E5] hover:shadow-[0_0_20px_rgba(99,102,241,0.4)]"
                  : "bg-[#6366F1]/30 cursor-not-allowed",
              ].join(" ")}
            >
              {loading ? (
                <>
                  <svg className="animate-spin h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  Analyzing…
                </>
              ) : (
                <>
                  <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                  </svg>
                  Analyze
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 mt-3 px-1">
          <svg className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
              clipRule="evenodd"
            />
          </svg>
          <p className="text-xs text-[#EF4444] leading-relaxed">{error}</p>
        </div>
      )}
    </div>
  );
}
