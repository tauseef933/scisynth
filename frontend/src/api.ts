const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "";

export function apiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE}${normalized}`;
}

export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  return fetch(apiUrl(path), init);
}

export function apiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof TypeError) {
    return "Cannot reach the API server. Make sure the backend is running and VITE_API_URL is set for production.";
  }
  if (error instanceof Error) return error.message;
  return fallback;
}
