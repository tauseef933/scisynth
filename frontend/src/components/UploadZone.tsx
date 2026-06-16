import React, { useCallback, useRef, useState } from "react";

type UploadStatus = "idle" | "uploading" | "processing" | "done" | "error";

interface Props {
  onUploaded: (documentId: string) => void;
}

export function UploadZone({ onUploaded }: Props) {
  const [status, setStatus] = useState<UploadStatus>("idle");
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const dropRef = useRef<HTMLDivElement>(null);

  const uploadFile = useCallback(
    async (file: File) => {
      if (!file.name.endsWith(".pdf")) {
        setErrorMsg("Only PDF files are accepted.");
        setStatus("error");
        return;
      }
      setStatus("uploading");
      setProgress(10);
      setErrorMsg("");

      const form = new FormData();
      form.append("file", file);

      try {
        const res = await fetch("/upload", { method: "POST", body: form });
        if (!res.ok) throw new Error(`Upload failed: ${res.status}`);
        const data = await res.json();
        const docId: string = data.document_id;

        setProgress(40);
        setStatus("processing");

        let elapsed = 0;
        const interval = setInterval(() => {
          elapsed += 1;
          setProgress(Math.min(40 + elapsed * 3, 95));
          if (elapsed >= 20) {
            clearInterval(interval);
            setProgress(100);
            setStatus("done");
            onUploaded(docId);
          }
        }, 500);
      } catch (e) {
        setErrorMsg(e instanceof Error ? e.message : "Unknown error");
        setStatus("error");
      }
    },
    [onUploaded]
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (file) uploadFile(file);
    },
    [uploadFile]
  );

  const onFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) uploadFile(file);
    },
    [uploadFile]
  );

  return (
    <div className="mb-6">
      <div
        ref={dropRef}
        onDrop={onDrop}
        onDragOver={(e) => e.preventDefault()}
        className="border-2 border-dashed border-gray-400 rounded-lg p-8 text-center cursor-pointer hover:border-blue-500 transition-colors"
        onClick={() => document.getElementById("file-input")?.click()}
      >
        <input
          id="file-input"
          type="file"
          accept=".pdf"
          className="hidden"
          onChange={onFileChange}
        />
        {status === "idle" && (
          <p className="text-gray-500">Drag &amp; drop a PDF here, or click to select</p>
        )}
        {status === "uploading" && <p className="text-blue-600">Uploading…</p>}
        {status === "processing" && (
          <p className="text-yellow-600">Processing document (ingesting, embedding…)</p>
        )}
        {status === "done" && (
          <p className="text-green-600">Document ingested successfully.</p>
        )}
        {status === "error" && (
          <p className="text-red-600">{errorMsg || "Upload failed."}</p>
        )}
      </div>

      {(status === "uploading" || status === "processing") && (
        <div className="mt-2 w-full bg-gray-200 rounded-full h-2">
          <div
            className="bg-blue-500 h-2 rounded-full transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </div>
  );
}
