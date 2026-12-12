// Panel lateral, controles y bucle de animación (estructura de main.js de NestLink).
// Flujo de autonomía nivel 1: el agente PROPONE, una persona APRUEBA o RECHAZA, y luego se ejecuta.

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STATUS_ES = { PENDING_APPROVAL: 'PENDIENTE', APPROVED: 'APROBADA', EXECUTED: 'EJECUTADA', REJECTED: 'RECHAZADA', FAILED: 'FALLÓ' };

let proposals = [];
let busy = false;

function toast(msg, isErr) {
  const t = $('toast');
  t.textContent = msg;
  t.className = 'toast show' + (isErr ? ' err' : '');
  clearTimeout(toast._h);
  toast._h = setTimeout(() => { t.className = 'toast' + (isErr ? ' err' : ''); }, 4000);
}

// ── Datos ─────────────────────────────────────────────────────
async function loadWorld() {
  try {
    S.world = await API.world();
    $('mode').textContent = S.world.mode;
    renderLists();
  } catch (e) {
    toast(`No se pudo leer el almacén: ${e.message}`, true);
  }
}

async function checkHealth() {
  const el = $('agent-health');
  try {
    await API.health();
    el.textContent = 'en línea'; el.className = 'pill up';
    $('btn-plan').disabled = busy;
  } catch (e) {
    el.textContent = 'sin conexión'; el.className = 'pill down';
    $('btn-plan').disabled = true;
  }
}

async function loadProposals() {
  try { proposals = await API.proposals(); } catch (_) { return; }
  renderHistory();
  $('n-pending').textContent = proposals.filter(p => p.status === 'PENDING_APPROVAL').length;
}

async function showProposal(p) {
  S.proposal = p;
  S.route = null;
  renderProposal();
  renderLists();
  if (!p || !S.world) return;
  const pts = p.order_codes.map(code => S.world.orders.find(o => o.code === code)).filter(Boolean).map(o => [o.x, o.y]);
  if (pts.length !== p.order_codes.length) return;   // el pedido ya no está en el mundo (lab vivo)
  try {
    S.route = await API.path([S.world.origin, ...pts, S.world.origin]);
  } catch (e) {
    toast(`No se pudo trazar el recorrido: ${e.message}`, true);
  }
}

// ── Acciones ──────────────────────────────────────────────────
async function plan() {
  setBusy(true);
  try {
    const p = await API.plan();
    await showProposal(p);
    toast(`Propuesta ${p.proposal_id}: ${p.robot} con ${p.order_codes.length} pedidos (costo ${p.cost} de ${p.budget}).`);
  } catch (e) {
    toast(e.status === 409 ? `El agente no propuso viaje: ${e.message}` : e.message, true);
  } finally {
    setBusy(false);
    loadProposals();
  }
}

async function decide(approve) {
  const p = S.proposal;
  const approver = $('approver').value.trim();
  if (!approver) { toast('Escribe tu nombre en «Aprueba»: el agente exige identificar a quien decide.', true); $('approver').focus(); return; }
  localStorage.setItem('lp.approver', approver);
  setBusy(true);
  try {
    const updated = await API.decide(p.proposal_id, approve, approver);
    S.proposal = updated;
    renderProposal();
    if (updated.status === 'EXECUTED' && S.route) {
      S.anim = { robot: updated.robot, cells: S.route.cells, t: 0, heading: 0 };
    }
    toast(approve ? `Aprobada por ${approver} → ${STATUS_ES[updated.status]}` : `Rechazada por ${approver}`);
    if (S.world.mode === 'lab') loadWorld();
  } catch (e) {
    toast(e.message, true);
  } finally {
    setBusy(false);
    loadProposals();
  }
}

function setBusy(b) {
  busy = b;
  $('btn-plan').disabled = b;
  document.querySelectorAll('#proposal button').forEach(btn => { btn.disabled = b; });
}

// ── Panel lateral ─────────────────────────────────────────────
function renderProposal() {
  const box = $('proposal');
  const p = S.proposal;
  if (!p) return;
  const pending = p.status === 'PENDING_APPROVAL';
  box.className = 'card' + (pending ? ' pending' : '');
  const stops = p.order_codes.map(code => {
    const o = S.world && S.world.orders.find(x => x.code === code);
    return `<li>${esc(code)}${o ? ` <span class="order-cust">· ${esc(o.customer)} (${o.x},${o.y})</span>` : ''}</li>`;
  }).join('');
  const detail = p.detail && Object.keys(p.detail).length
    ? `<div class="why">Resultado: <code>${esc(JSON.stringify(p.detail))}</code></div>` : '';
  box.innerHTML = `
    <div><b>${esc(p.robot)}</b> · <span class="badge st-${esc(p.status)}">${esc(STATUS_ES[p.status] || p.status)}</span>
      <span class="badge ${p.exact ? 'exact' : 'heur'}">${p.exact ? 'ÓPTIMO' : 'HEURÍSTICO'}</span></div>
    <div class="kv">
      <span>Costo / presupuesto</span><span>${esc(p.cost)} / ${esc(p.budget)}</span>
      <span>Batería antes</span><span>${esc(p.battery_before)} %</span>
      <span>Algoritmo</span><span>${esc(p.algorithm)}</span>
      <span>Origen</span><span>${esc(p.source)}</span>
      ${p.decided_by ? `<span>Decidió</span><span>${esc(p.decided_by)}</span>` : ''}
    </div>
    <ol class="stops">${stops}</ol>
    <div class="why">${esc(p.rationale)}</div>
    ${detail}
    ${pending ? `<div class="actions">
      <button class="approve" id="btn-approve">Aprobar</button>
      <button class="reject" id="btn-reject">Rechazar</button></div>` : ''}`;
  if (pending) {
    $('btn-approve').addEventListener('click', () => decide(true));
    $('btn-reject').addEventListener('click', () => decide(false));
  }
}

function renderLists() {
  if (!S.world) return;
  const w = S.world;
  $('n-robots').textContent = w.robots.length;
  $('n-orders').textContent = w.orders.length;

  $('robot-list').innerHTML = w.robots.map(r => {
    const col = r.battery < 20 ? 'var(--red)' : r.battery < 50 ? 'var(--amber)' : 'var(--green)';
    const sel = S.proposal && S.proposal.robot === r.code ? ' selected' : '';
    return `<div class="veh-row${sel}">
      <div class="veh-dot" style="background:${robotColor(r.code)}"></div>
      <div class="veh-name">${esc(r.code)}</div>
      <div class="battery" title="Batería ${r.battery} %"><div style="width:${Math.max(0, Math.min(100, r.battery))}%;background:${col}"></div></div>
      <div class="veh-status">${esc(r.status)}</div></div>`;
  }).join('') || '<div class="empty">Sin robots.</div>';

  const inTrip = S.proposal ? S.proposal.order_codes : [];
  $('order-list').innerHTML = w.orders.map(o => `
    <div class="order-row${inTrip.includes(o.code) ? ' in-trip' : ''}">
      <span class="order-code">${esc(o.code)}</span>
      <span class="order-cust" title="${esc(o.customer)}">${esc(o.customer)} · (${o.x},${o.y})</span>
      <span class="prio" title="Prioridad del cliente">×${esc(w.priorities[o.customer] ?? 1)}</span>
    </div>`).join('') || '<div class="empty">No hay pedidos por despachar.</div>';
}

function renderHistory() {
  const rows = [...proposals].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  $('history').innerHTML = rows.map(p => `
    <div class="hist-row" data-id="${esc(p.proposal_id)}" style="cursor:pointer" title="Ver en el plano">
      <span>${esc(p.proposal_id)} · ${esc(p.robot)}</span>
      <span class="badge st-${esc(p.status)}">${esc(STATUS_ES[p.status] || p.status)}</span>
    </div>`).join('') || '<div class="empty">Aún no hay propuestas.</div>';
  document.querySelectorAll('.hist-row').forEach(el =>
    el.addEventListener('click', () => showProposal(proposals.find(p => p.proposal_id === el.dataset.id))));
}

// ── Controles ─────────────────────────────────────────────────
$('approver').value = localStorage.getItem('lp.approver') || '';
$('btn-plan').addEventListener('click', plan);
$('btn-refresh').addEventListener('click', async () => { await loadWorld(); await loadProposals(); checkHealth(); });
$('btn-grid').addEventListener('click', function () { S.showGrid = !S.showGrid; this.classList.toggle('active', S.showGrid); });
$('btn-theme').addEventListener('click', () => {
  const root = document.documentElement;
  const next = root.dataset.theme === 'light' ? 'dark' : 'light';
  root.dataset.theme = next;
  localStorage.setItem('lp.theme', next);
});
document.documentElement.dataset.theme = localStorage.getItem('lp.theme') || 'dark';
$('speed').addEventListener('input', (e) => { S.speed = +e.target.value; $('speed-val').textContent = `${S.speed}x`; });

// ── Bucle principal ───────────────────────────────────────────
let last = null;
function frame(ts) {
  const dt = last === null ? 0 : (ts - last) / 1000;
  last = ts;
  if (S.anim) {
    S.anim.t += dt * S.speed;
    if (S.anim.t >= S.anim.cells.length - 1) S.anim = null;   // volvió al muelle
  }
  render();
  requestAnimationFrame(frame);
}

(async function init() {
  await loadWorld();
  await checkHealth();
  await loadProposals();
  const pending = proposals.find(p => p.status === 'PENDING_APPROVAL');
  if (pending) showProposal(pending);
  setInterval(checkHealth, 5000);
  requestAnimationFrame(frame);
})();
