import React, { useCallback, useEffect, useState } from "react";
import { apiErrorMessage, apiFetch } from "../api";
import { SessionSummary } from "../types";

interface Props {
  activeSessionId: string | null;
  onSelectSession: (sessionId: string) => void;
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return "yesterday";
  return `${days}d ago`;
}

function SkeletonRow() {
  return (
    <div className="px-3 py-3 animate-pulse">
      <div className="h-2.5 bg-[#2D3748] rounded-full w-3/4 mb-2" />
      <div className="h-2 bg-[#1C2333] rounded-full w-1/2" />
    </div>
  );
}

export function Sidebar({ activeSessionId, onSelectSession }: Props) {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);

  const fetchSessions = useCallback(async () => {
    try {
      const res = await apiFetch("/sessions");
      if (res.ok) setSessions(await res.json());
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
    const id = setInterval(fetchSessions, 10000);
    return () => clearInterval(id);
  }, [fetchSessions]);

  const newSession = async () => {
    setCreating(true);
    setError("");
    try {
      const res = await apiFetch("/sessions", { method: "POST" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { detail?: string }).detail ?? `Failed to create session: ${res.status}`);
      }
      const data: SessionSummary = await res.json();
      onSelectSession(data.session_id);
      fetchSessions();
    } catch (e) {
      setError(apiErrorMessage(e, "Failed to create session"));
    } finally {
      setCreating(false);
    }
  };

  return (
    <aside className="w-72 shrink-0 flex flex-col h-full bg-[#0D1117] border-r border-[#2D3748]">
      {/* Logo */}
      <div className="px-6 py-6 border-b border-[#2D3748]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 32 32" fill="none" className="w-8 h-8">
              <path
                d="M16 2L29.856 9.5V24.5L16 32L2.144 24.5V9.5L16 2Z"
                fill="#6366F1"
              />
              <path
                d="M16 8L23.856 12.5V21.5L16 26L8.144 21.5V12.5L16 8Z"
                fill="#0D1117"
              />
              <circle cx="16" cy="17" r="3.5" fill="#6366F1" />
            </svg>
          </div>
          <div>
            <p className="text-[15px] font-bold text-[#F9FAFB] leading-none tracking-tight">
              SciSynth
            </p>
            <p className="text-[11px] text-[#4B5563] mt-0.5 font-medium tracking-wide">
              Research Intelligence
            </p>
          </div>
        </div>
      </div>

      {/* Sessions header */}
      <div className="px-5 pt-5 pb-3 flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-[#4B5563]">
          Sessions
        </span>
        <button
          onClick={newSession}
          disabled={creating}
          className="flex items-center gap-1.5 px-2.5 py-1 bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-lg transition-all duration-150"
        >
          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
          </svg>
          New
        </button>
      </div>

      {error && (
        <div className="mx-3 mb-2 px-3 py-2 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30">
          <p className="text-[11px] text-[#EF4444] leading-relaxed">{error}</p>
        </div>
      )}

      {/* Session list */}
      <div className="flex-1 overflow-y-auto px-3 pb-4">
        {loading && (
          <>
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </>
        )}

        {!loading && sessions.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
            <div className="w-10 h-10 rounded-full bg-[#1C2333] border border-[#2D3748] flex items-center justify-center mb-3">
              <svg className="w-5 h-5 text-[#4B5563]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <p className="text-xs font-medium text-[#4B5563]">No sessions yet</p>
            <p className="text-[11px] text-[#374151] mt-1 leading-relaxed">
              Upload a paper and ask a question to begin
            </p>
          </div>
        )}

        {sessions.map((s) => {
          const isActive = s.session_id === activeSessionId;
          return (
            <button
              key={s.session_id}
              onClick={() => onSelectSession(s.session_id)}
              className={`w-full text-left px-3 py-3 rounded-xl mb-1 transition-all duration-150 border ${
                isActive
                  ? "bg-[#1C2333] border-[#6366F1]/40 shadow-[0_0_0_1px_rgba(99,102,241,0.2)]"
                  : "border-transparent hover:bg-[#1C2333] hover:border-[#2D3748]"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors ${
                    isActive ? "bg-[#6366F1]" : "bg-[#374151]"
                  }`}
                />
                <span
                  className={`text-[12px] font-mono font-medium ${
                    isActive ? "text-[#A5B4FC]" : "text-[#6B7280]"
                  }`}
                >
                  {s.session_id.slice(0, 10)}…
                </span>
                <span
                  className={`ml-auto text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${
                    isActive
                      ? "bg-[#6366F1]/20 text-[#A5B4FC]"
                      : "bg-[#1C2333] text-[#4B5563]"
                  }`}
                >
                  {s.message_count}
                </span>
              </div>
              <p className="text-[11px] text-[#374151] mt-1 pl-4">
                {relativeTime(s.created_at)}
              </p>
            </button>
          );
        })}
      </div>

      {/* Footer */}
      <div className="px-5 py-4 border-t border-[#2D3748]">
        <p className="text-[11px] text-[#374151] text-center">
          Powered by Ollama + Qdrant
        </p>
      </div>
    </aside>
  );
}
