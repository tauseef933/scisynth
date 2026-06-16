import React, { useCallback, useEffect, useState } from "react";
import { SessionSummary } from "../types";

interface Props {
  activeSessionId: string | null;
  onSelectSession: (sessionId: string) => void;
}

export function Sidebar({ activeSessionId, onSelectSession }: Props) {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/sessions");
      if (res.ok) {
        const data: SessionSummary[] = await res.json();
        setSessions(data);
      }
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
    try {
      const res = await fetch("/sessions", { method: "POST" });
      if (res.ok) {
        const data: SessionSummary = await res.json();
        onSelectSession(data.session_id);
        await fetchSessions();
      }
    } catch {
      // silently fail
    }
  };

  return (
    <aside className="w-64 shrink-0 border-r border-gray-200 bg-gray-50 flex flex-col h-full">
      <div className="p-4 border-b border-gray-200 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-gray-700">Sessions</h2>
        <button
          onClick={newSession}
          className="text-xs px-2 py-1 bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          + New
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading && sessions.length === 0 && (
          <p className="text-xs text-gray-400 p-4">Loading…</p>
        )}
        {!loading && sessions.length === 0 && (
          <p className="text-xs text-gray-400 p-4">No sessions yet.</p>
        )}
        {sessions.map((s) => (
          <button
            key={s.session_id}
            onClick={() => onSelectSession(s.session_id)}
            className={`w-full text-left px-4 py-3 border-b border-gray-100 hover:bg-gray-100 transition-colors ${
              s.session_id === activeSessionId
                ? "bg-blue-50 border-l-4 border-l-blue-500"
                : ""
            }`}
          >
            <p className="text-xs font-mono text-gray-600 truncate">
              {s.session_id.slice(0, 8)}…
            </p>
            <p className="text-xs text-gray-400 mt-0.5">
              {s.message_count} msg
              {s.message_count !== 1 ? "s" : ""} ·{" "}
              {new Date(s.created_at).toLocaleDateString()}
            </p>
          </button>
        ))}
      </div>
    </aside>
  );
}
