export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

/**
 * GET helper (pass `token` so the API can mark what you've upvoted) that separates the ways a request can fail, so pages can show
 * the right message instead of "not found" for everything.
 *
 * Resolves to { ok: true, data } on success, or
 * { ok: false, kind: 'not-found' | 'server' | 'network', status, message }.
 */
export async function apiGet(path, { signal, token } = {}) {
  let response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      signal,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    return { ok: false, kind: 'network', status: 0, message: 'Could not reach the server.' };
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    // Non-JSON body (e.g. a proxy error page); handled by the status below.
  }

  if (response.ok) return { ok: true, data };

  return {
    ok: false,
    kind: response.status === 404 ? 'not-found' : 'server',
    status: response.status,
    message: data?.message || `Request failed (${response.status}).`,
  };
}
