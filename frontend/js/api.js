/**
 * FutureMe – AI Powered Digital Time Capsule
 * RESTful API Client & JWT Session Token Manager
 */

window.FutureMeAPI = (() => {
  const TOKEN_KEY = 'futureme_jwt_token';

  function getToken() {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  }

  function setToken(token) {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  }

  async function request(path, options = {}) {
    const headers = new Headers(options.headers || {});
    const token = getToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);

    const isFormData = options.body instanceof FormData;
    if (!isFormData && options.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const resp = await fetch(path, { ...options, headers });
    const contentType = resp.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await resp.json() : { detail: await resp.text() };

    if (!resp.ok) {
      const msg = (data && (data.detail || data.message || data.error)) || `Request failed (${resp.status})`;
      const err = new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
      err.status = resp.status;
      throw err;
    }
    return data;
  }

  return { getToken, setToken, request };
})();
