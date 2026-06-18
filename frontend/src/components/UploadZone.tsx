import React, { useCallback, useRef, useState } from "react";
import { apiErrorMessage, apiFetch } from "../api";

function isPdfFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return file.type === "application/pdf" || name.endsWith(".pdf");
}

type UploadStatus = "idle" | "uploading" | "processing" | "done" | "error";

interface StepState {
  label: string;
  status: "done" | "active" | "pending";
}

interface Props {
  onUploaded: (documentId: string) => void;
}

const STEPS: string[] = ["Extracting text", "Chunking & embedding", "Indexing vectors"];

export function UploadZone({ onUploaded }: Props) {
  const [status, setStatus] = useState<UploadStatus>("idle");
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState("");
  const [activeStep, setActiveStep] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const dragCountRef = useRef(0);

  const uploadFile = useCallback(
    async (file: File) => {
      if (!isPdfFile(file)) {
        setErrorMsg("Only PDF files are accepted.");
        setStatus("error");
        return;
      }
      setFileName(file.name);
      setStatus("uploading");
      setProgress(8);
      setErrorMsg("");
      setActiveStep(0);

      const form = new FormData();
      form.append("file", file);

      try {
        const res = await apiFetch("/upload", { method: "POST", body: form });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error((body as { detail?: string }).detail ?? `Upload failed: ${res.status}`);
        }
        const data = await res.json();
        const docId: string = data.document_id;

        setProgress(20);
        setStatus("processing");
        setActiveStep(0);

        let tick = 0;
        intervalRef.current = setInterval(() => {
          tick += 1;
          const p = Math.min(20 + tick * 3.8, 95);
          setProgress(p);

          if (p < 45) setActiveStep(0);
          else if (p < 75) setActiveStep(1);
          else setActiveStep(2);

          if (tick >= 20) {
            if (intervalRef.current) clearInterval(intervalRef.current);
            setProgress(100);
            setStatus("done");
            onUploaded(docId);
          }
        }, 500);
      } catch (e) {
        if (intervalRef.current) clearInterval(intervalRef.current);
        setErrorMsg(apiErrorMessage(e, "Unknown error"));
        setStatus("error");
      }
    },
    [onUploaded]
  );

  const onDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      dragCountRef.current = 0;
      setIsDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (!file) {
        setErrorMsg("No file detected. Try again or use the file picker.");
        setStatus("error");
        return;
      }
      uploadFile(file);
    },
    [uploadFile]
  );

  const onFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) uploadFile(file);
      e.target.value = "";
    },
    [uploadFile]
  );

  const reset = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setStatus("idle");
    setProgress(0);
    setErrorMsg("");
    setFileName("");
    setActiveStep(0);
  }, []);

  const isClickable = status === "idle" || status === "error" || status === "done";

  const steps: StepState[] = STEPS.map((label, i) => ({
    label,
    status:
      status === "done"
        ? "done"
        : i < activeStep
        ? "done"
        : i === activeStep
        ? "active"
        : "pending",
  }));

  return (
    <div className="mb-8">
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={onFileChange}
      />

      <div
        onDrop={onDrop}
        onDragEnter={(e) => {
          e.preventDefault();
          e.stopPropagation();
          dragCountRef.current += 1;
          setIsDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = "copy";
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          dragCountRef.current = Math.max(0, dragCountRef.current - 1);
          if (dragCountRef.current === 0) setIsDragging(false);
        }}
        onClick={() => isClickable && inputRef.current?.click()}
        className={[
          "relative rounded-2xl border-2 border-dashed p-12 text-center transition-all duration-200",
          isClickable ? "cursor-pointer" : "cursor-default",
          isDragging
            ? "border-[#6366F1] bg-[rgba(99,102,241,0.08)] scale-[1.01]"
            : status === "done"
            ? "border-[#10B981]/50 bg-[#10B981]/5"
            : status === "error"
            ? "border-[#EF4444]/50 bg-[#EF4444]/5"
            : "border-[#2D3748] bg-[radial-gradient(ellipse_at_center,_#1C2333_0%,_transparent_70%)] hover:border-[#4B5563]",
        ].join(" ")}
      >
        {/* IDLE */}
        {status === "idle" && (
          <div className="flex flex-col items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#1C2333] border border-[#2D3748] flex items-center justify-center">
              <svg className="w-7 h-7 text-[#6366F1]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
              </svg>
            </div>
            <div>
              <p className="text-[#F9FAFB] text-lg font-semibold tracking-tight">
                Drop your research paper here
              </p>
              <p className="text-[#4B5563] text-sm mt-1">
                or click to browse&nbsp;&nbsp;·&nbsp;&nbsp;PDF only
              </p>
            </div>
          </div>
        )}

        {/* UPLOADING */}
        {status === "uploading" && (
          <div className="flex flex-col items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#1C2333] border border-[#2D3748] flex items-center justify-center">
              <svg className="animate-spin w-7 h-7 text-[#6366F1]" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
            </div>
            <div>
              <p className="text-[#F9FAFB] font-semibold">Uploading…</p>
              <p className="text-[#4B5563] text-sm mt-1 font-mono">{fileName}</p>
            </div>
          </div>
        )}

        {/* PROCESSING */}
        {status === "processing" && (
          <div className="flex flex-col items-center gap-6">
            <div className="w-full max-w-xs flex flex-col gap-3">
              {steps.map((step, i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="w-6 h-6 shrink-0 flex items-center justify-center">
                    {step.status === "done" && (
                      <div className="w-5 h-5 rounded-full bg-[#10B981]/20 border border-[#10B981]/40 flex items-center justify-center">
                        <svg className="w-3 h-3 text-[#10B981]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                        </svg>
                      </div>
                    )}
                    {step.status === "active" && (
                      <svg className="animate-spin w-5 h-5 text-[#6366F1]" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                      </svg>
                    )}
                    {step.status === "pending" && (
                      <div className="w-5 h-5 rounded-full border border-[#2D3748]" />
                    )}
                  </div>
                  <span
                    className={`text-sm font-medium ${
                      step.status === "done"
                        ? "text-[#10B981]"
                        : step.status === "active"
                        ? "text-[#F9FAFB]"
                        : "text-[#4B5563]"
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* DONE */}
        {status === "done" && (
          <div className="flex flex-col items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#10B981]/10 border border-[#10B981]/30 flex items-center justify-center">
              <svg className="w-7 h-7 text-[#10B981]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <div>
              <p className="text-[#10B981] font-semibold">Paper ingested successfully</p>
              <p className="text-[#4B5563] text-sm mt-1 font-mono">{fileName}</p>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                reset();
              }}
              className="text-xs text-[#6366F1] hover:text-[#818CF8] transition-colors underline"
            >
              Upload another
            </button>
          </div>
        )}

        {/* ERROR */}
        {status === "error" && (
          <div className="flex flex-col items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#EF4444]/10 border border-[#EF4444]/30 flex items-center justify-center">
              <svg className="w-7 h-7 text-[#EF4444]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
              </svg>
            </div>
            <div>
              <p className="text-[#EF4444] font-semibold">Upload failed</p>
              <p className="text-[#9CA3AF] text-sm mt-1">{errorMsg}</p>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                reset();
              }}
              className="text-xs text-[#6366F1] hover:text-[#818CF8] transition-colors underline"
            >
              Try again
            </button>
          </div>
        )}
      </div>

      {(status === "uploading" || status === "processing") && (
        <div className="mt-3 w-full bg-[#1C2333] rounded-full h-1.5 overflow-hidden border border-[#2D3748]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] transition-all duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </div>
  );
}
