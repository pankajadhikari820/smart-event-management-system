import { auth } from './firebase';

export async function apiGet<T>(url: string): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required before calling protected API routes.');
  }

  const idToken = await user.getIdToken();
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `Request failed (${response.status})`);
  }

  return (await response.json()) as T;
}
