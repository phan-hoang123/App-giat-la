import { getSecureToken } from "./services/apiClient";

export async function authFetch(url: string, options: RequestInit = {}) {
  const token = await getSecureToken();
  const headers: Record<string, string> = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...((options.headers as Record<string, string>) || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  return fetch(url, { ...options, headers });
}