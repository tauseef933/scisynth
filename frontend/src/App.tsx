import React, { useState } from "react";
import { QueryBox } from "./components/QueryBox";
import { ResultPanel } from "./components/ResultPanel";
import { Sidebar } from "./components/Sidebar";
import { UploadZone } from "./components/UploadZone";
import { AnalysisResult } from "./types";

type Tab = "analyze" | "upload";

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="w-16 h-16 rounded-2xl bg-[#111827] border border-[#2D3748] flex items-center justify-center mb-4">
        <svg className="w-8 h-8 text-[#2D3748]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
        </svg>
      </div>
      <p className="text-sm font-medium text-[#4B5563]">No analysis yet</p>
      <p className="text-xs text-[#374151] mt-1 max-w-xs leading-relaxed">
        Upload a research paper, then ask a question above to see your synthesis here.
      </p>
    </div>
  );
}

export default function App() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("analyze");

  const handleResult = (r: AnalysisResult, sid: string) => {
    setResult(r);
    setSessionId(sid);
  };

  const handleUploaded = (_docId: string) => {
    setTimeout(() => setActiveTab("analyze"), 1200);
  };

  const pageTitle =
    activeTab === "upload"
      ? "Upload Paper"
      : result
      ? "Analysis Complete"
      : "Upload & Analyze";

  return (
    <div className="flex h-screen overflow-hidden bg-[#0A0F1E]">
      <Sidebar activeSessionId={sessionId} onSelectSession={setSessionId} />

      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Sticky header */}
        <header className="sticky top-0 z-10 bg-[#0A0F1E]/80 backdrop-blur-md border-b border-[#2D3748] px-10 flex items-center justify-between h-14 shrink-0">
          <div className="flex items-center gap-8">
            <h1 className="text-sm font-semibold text-[#F9FAFB] tracking-tight">
              {pageTitle}
            </h1>
            <nav className="flex items-center gap-0">
              {(["analyze", "upload"] as Tab[]).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={[
                    "px-4 py-1.5 text-xs font-semibold rounded-lg transition-all duration-150",
                    activeTab === tab
                      ? "bg-[#1C2333] text-[#F9FAFB] border border-[#2D3748]"
                      : "text-[#4B5563] hover:text-[#9CA3AF]",
                  ].join(" ")}
                >
                  {tab === "analyze" ? "Analyze" : "Upload"}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {sessionId && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1C2333] border border-[#2D3748]">
                <div className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse-slow" />
                <span className="text-[11px] font-mono text-[#4B5563]">
                  {sessionId.slice(0, 8)}
                </span>
              </div>
            )}
          </div>
        </header>

        {/* Main scroll area */}
        <main className="flex-1 overflow-y-auto">
          <div className="px-10 py-10 max-w-3xl">
            {activeTab === "upload" && (
              <div className="animate-fade-slide-up">
                <div className="mb-8">
                  <h2 className="text-xl font-bold text-[#F9FAFB] tracking-tight">
                    Upload Research Paper
                  </h2>
                  <p className="text-sm text-[#9CA3AF] mt-2 leading-relaxed">
                    Drop a PDF to ingest it into the knowledge base. The system will
                    extract text, tables, and figures — then chunk, embed, and index everything.
                  </p>
                </div>
                <UploadZone onUploaded={handleUploaded} />
              </div>
            )}

            {activeTab === "analyze" && (
              <div>
                <div className="mb-8">
                  <h2 className="text-xl font-bold text-[#F9FAFB] tracking-tight">
                    Research Query
                  </h2>
                  <p className="text-sm text-[#9CA3AF] mt-2 leading-relaxed">
                    Ask any question about your indexed papers. The system retrieves
                    relevant passages, analyzes figures, and synthesizes a cited answer.
                  </p>
                </div>

                <QueryBox sessionId={sessionId} onResult={handleResult} />

                {result && sessionId ? (
                  <>
                    <div className="flex items-center gap-4 mb-8">
                      <div className="h-px flex-1 bg-[#2D3748]" />
                      <span className="text-[10px] font-semibold uppercase tracking-widest text-[#4B5563]">
                        Result
                      </span>
                      <div className="h-px flex-1 bg-[#2D3748]" />
                    </div>
                    <ResultPanel result={result} sessionId={sessionId} />
                  </>
                ) : (
                  <EmptyState />
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
