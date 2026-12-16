import {isPages} from './deployment.js';

export async function postApi(path, payload, {signal} = {}) {
  if (isPages) {
    const {pagesPractice} = await import('./pagesPractice.js');
    signal?.throwIfAborted();
    return pagesPractice[path](payload);
  }
  const response = await fetch('/api/' + path, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
    signal,
  });
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event('medverse:session-ended'));
    const messages = {
      401: 'Sign in to MedVerse to use this service.',
      404: 'The API endpoint or requested case was not found.',
      422: 'Check the question length and try again.',
      429: 'The service is busy. Try again shortly.',
    };
    const body = response.status === 503 ? await response.json().catch(() => null) : null;
    const detail = typeof body?.detail === 'string' ? body.detail : null;
    const error = new Error(messages[response.status] || detail || 'The backend is unavailable.');
    error.status = response.status;
    throw error;
  }

  const result = await response.json();
  if (typeof result.answer !== 'string' || !result.answer.trim()) {
    throw new Error('The backend returned no answer.');
  }
  return result;
}
