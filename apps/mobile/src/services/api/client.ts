export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');

export async function apiRequest<T>(path: string, getToken: () => Promise<string | null>, init?: RequestInit): Promise<T> {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL in apps/mobile/.env.');
  const token = await getToken();
  if (!token) throw new Error('Your session has expired. Please sign in again.');
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: { Accept: 'application/json', ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers, Authorization: `Bearer ${token}` },
  });
  // Proxies and crashed servers can answer with HTML or an empty body; don't surface a JSON parse error.
  const body = (await response.json().catch(() => null)) as { data?: T; error?: { message?: string } } | null;
  if (!response.ok) throw new Error(body?.error?.message ?? `Unable to complete the request (${response.status}).`);
  if (!body) throw new Error('The server returned an unexpected response.');
  return body.data as T;
}
