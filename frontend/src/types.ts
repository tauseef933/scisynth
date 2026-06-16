export interface Citation {
  document_title: string;
  page_number: number;
}

export interface AnalysisResult {
  answer: string;
  citations: Citation[];
  confidence: "high" | "medium" | "low";
  contradictions_found: boolean;
}

export interface SessionSummary {
  session_id: string;
  created_at: string;
  message_count: number;
}

export interface ReportResponse {
  markdown: string;
  bibtex: string;
  pdf_download_url: string;
}
