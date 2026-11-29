import { auth } from './firebase';

async function getBearerHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required before calling protected API routes.');
  }
  const idToken = await user.getIdToken();
  return {
    Authorization: `Bearer ${idToken}`,
    ...(extra || {}),
  };
}

export async function apiGet<T>(url: string): Promise<T> {
  const headers = await getBearerHeaders();
  const response = await fetch(url, { method: 'GET', headers });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `Request failed (${response.status})`);
  }
  return (await response.json()) as T;
}

export async function apiPost<T>(url: string, payload: unknown): Promise<T> {
  const headers = await getBearerHeaders({ 'Content-Type': 'application/json' });
  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) {
    throw new Error(body.error || `Request failed (${response.status})`);
  }
  return body as T;
}
