// Acceso a la API (mismo origen): /api/* lo resuelve el servidor de la consola y /agent/* va al agente.

async function call(method, url, body, headers) {
  const res = await fetch(url, {
    method,
    headers: { 'Accept': 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(headers || {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch (_) { /* sin cuerpo JSON */ }
  if (!res.ok) {
    const err = new Error((data && data.error) || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

const API = {
  world: () => call('GET', '/api/world'),
  path: (points) => call('POST', '/api/path', { points }),
  health: () => call('GET', '/agent/health'),
  proposals: () => call('GET', '/agent/proposals'),
  plan: () => call('POST', '/agent/plan'),
  decide: (id, approve, approver) =>
    call('POST', `/agent/proposals/${encodeURIComponent(id)}/${approve ? 'approve' : 'reject'}`, null,
         { 'X-Approver': approver }),
};
