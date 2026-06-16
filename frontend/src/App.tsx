import React, { useState } from "react";
import { QueryBox } from "./components/QueryBox";
import { ResultPanel } from "./components/ResultPanel";
import { Sidebar } from "./components/Sidebar";
import { UploadZone } from "./components/UploadZone";
import { AnalysisResult } from "./types";

export default function App() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);

  const handleResult = (r: AnalysisResult, sid: string) => {
    setResult(r);
    setSessionId(sid);
  };

  return (
    <div className="flex h-screen overflow-hidden font-sans text-gray-900 bg-white">
      <Sidebar activeSessionId={sessionId} onSelectSession={setSessionId} />

      <main className="flex-1 overflow-y-auto p-8">
        <header className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900">SciSynth</h1>
          <p className="text-sm text-gray-500 mt-1">
            Multi-agent scientific literature analysis
          </p>
        </header>

        <section className="max-w-3xl">
          <h2 className="text-sm font-semibold text-gray-600 uppercase tracking-wide mb-3">
            Upload Paper
          </h2>
          <UploadZone onUploaded={() => {}} />

          <h2 className="text-sm font-semibold text-gray-600 uppercase tracking-wide mb-3">
            Ask a Question
          </h2>
          <QueryBox sessionId={sessionId} onResult={handleResult} />

          {result && sessionId && (
            <>
              <h2 className="text-sm font-semibold text-gray-600 uppercase tracking-wide mb-3">
                Analysis Result
              </h2>
              <ResultPanel result={result} sessionId={sessionId} />
            </>
          )}
        </section>
      </main>
    </div>
  );
}
