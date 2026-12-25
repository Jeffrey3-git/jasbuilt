export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

/** Shown when a request gets no answer: they may be offline, or the server may be starting up. */
export const NO_ANSWER = "We couldn't connect. Check your internet connection, give it a moment and try again.";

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
    return { ok: false, kind: 'network', status: 0, message: NO_ANSWER };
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
    message: data?.message || 'Something went wrong. Please try again.',
  };
}

/** The API's readable error text, whichever field it used. */
export const errorText = (data, fallback) =>
  data?.message || (typeof data?.error === 'string' ? data.error : null) || fallback;

/** Authenticated write; `body` is an object (sent as JSON) or FormData. Returns the response data or throws an Error with a readable message. */
export async function apiSend(method, path, { token, body } = {}) {
  const isForm = body instanceof FormData;
  let response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        // The browser sets the type itself for forms, with the boundary it needs.
        ...(!isForm && { 'Content-Type': 'application/json' }),
        Authorization: `Bearer ${token}`,
      },
      body: isForm || !body ? body : JSON.stringify(body),
    });
  } catch {
    throw new Error(NO_ANSWER);
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(errorText(data, 'Something went wrong. Please try again.'));
  return data;
}
