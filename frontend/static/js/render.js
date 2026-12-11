// Dibujo del almacén en canvas. Adaptado del renderizador de NestLink: mismo estilo de vehículos
// (triángulo con etiqueta), recorrido punteado y temas; el plano ahora es la rejilla del lab.

const ROBOT_COLORS = ['#3b6ff5', '#9055e8', '#14b8a6', '#f97316', '#ec4899', '#84cc16'];

const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');

// Estado compartido con main.js
const S = {
  world: null,          // { grid, origin, robots, orders, priorities, mode }
  proposal: null,       // propuesta mostrada
  route: null,          // { cells, legs, cost } del recorrido de la propuesta
  showGrid: false,
  speed: 4,             // celdas por segundo
  anim: null,           // { robot, cells, t } robot recorriendo un viaje aprobado
};

function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

function resize() {
  const r = cv.parentElement.getBoundingClientRect();
  cv.width = Math.max(1, r.width * devicePixelRatio);
  cv.height = Math.max(1, r.height * devicePixelRatio);
}
new ResizeObserver(resize).observe(cv.parentElement);
resize();

function layout() {
  const rows = S.world.grid;
  const W = rows[0].length, H = rows.length;
  const pad = 36;
  const cw = cv.width / devicePixelRatio, ch = cv.height / devicePixelRatio;
  const s = Math.min((cw - pad * 2) / W, (ch - pad * 2 - 40) / H);
  const ox = (cw - W * s) / 2, oy = pad + (ch - pad * 2 - 40 - H * s) / 2;
  return { W, H, s, ox, oy };
}

// Centro de la celda (x, y) en píxeles. En el lab la fila 0 es la de arriba.
function cellCenter(x, y, L) { return [L.ox + (x + 0.5) * L.s, L.oy + (y + 0.5) * L.s]; }

function robotColor(code) {
  const i = S.world.robots.findIndex(r => r.code === code);
  return ROBOT_COLORS[(i < 0 ? 0 : i) % ROBOT_COLORS.length];
}

function priorityOf(order) { return S.world.priorities[order.customer] ?? 1; }

function drawFloor(L) {
  const rows = S.world.grid;
  for (let y = 0; y < L.H; y++) {
    for (let x = 0; x < L.W; x++) {
      const c = rows[y][x];
      const px = L.ox + x * L.s, py = L.oy + y * L.s;
      ctx.fillStyle = c === '#' ? css('--rack') : c === ',' ? css('--cong') : css('--floor');
      ctx.fillRect(px, py, L.s, L.s);
      if (c === '#') {           // rayado de estantería, como los racks de NestLink
        ctx.save();
        ctx.beginPath(); ctx.rect(px, py, L.s, L.s); ctx.clip();
        ctx.strokeStyle = css('--border'); ctx.lineWidth = 1;
        for (let i = -L.s; i < L.s * 2; i += 6) {
          ctx.beginPath(); ctx.moveTo(px + i, py); ctx.lineTo(px + i + L.s, py + L.s); ctx.stroke();
        }
        ctx.restore();
      }
    }
  }
  ctx.strokeStyle = css('--gridline');
  ctx.lineWidth = 1;
  if (S.showGrid) {
    for (let x = 0; x <= L.W; x++) { ctx.beginPath(); ctx.moveTo(L.ox + x * L.s, L.oy); ctx.lineTo(L.ox + x * L.s, L.oy + L.H * L.s); ctx.stroke(); }
    for (let y = 0; y <= L.H; y++) { ctx.beginPath(); ctx.moveTo(L.ox, L.oy + y * L.s); ctx.lineTo(L.ox + L.W * L.s, L.oy + y * L.s); ctx.stroke(); }
    ctx.fillStyle = css('--text3');
    ctx.font = `10px ${css('--mono')}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    for (let x = 0; x < L.W; x++) ctx.fillText(x, L.ox + (x + 0.5) * L.s, L.oy - 4);
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (let y = 0; y < L.H; y++) ctx.fillText(y, L.ox - 6, L.oy + (y + 0.5) * L.s);
  }
  ctx.strokeStyle = css('--border');
  ctx.strokeRect(L.ox, L.oy, L.W * L.s, L.H * L.s);

  // Muelle / origen de todos los viajes
  const [dx, dy] = cellCenter(S.world.origin[0], S.world.origin[1], L);
  ctx.fillStyle = css('--accent');
  ctx.globalAlpha = 0.25;
  ctx.fillRect(dx - L.s / 2, dy - L.s / 2, L.s, L.s);
  ctx.globalAlpha = 1;
  ctx.fillStyle = css('--accent');
  ctx.font = `600 ${Math.max(9, L.s * 0.22)}px ${css('--mono')}`;
  // Etiqueta fuera del plano, para que los robots estacionados no la tapen.
  ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
  ctx.fillText('▼ MUELLE', dx - L.s / 2, L.oy - (S.showGrid ? 18 : 4));
}

function drawRoute(L) {
  if (!S.route) return;
  const cells = S.route.cells;
  ctx.beginPath();
  cells.forEach(([x, y], i) => { const [px, py] = cellCenter(x, y, L); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
  ctx.strokeStyle = S.proposal ? robotColor(S.proposal.robot) : css('--accent');
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = Math.max(2, L.s * 0.08);
  ctx.setLineDash([L.s * 0.18, L.s * 0.14]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

function drawOrders(L) {
  const inTrip = S.proposal ? S.proposal.order_codes : [];
  // Varios pedidos pueden compartir celda: se reparten alrededor del centro.
  const byCell = {};
  for (const o of S.world.orders) (byCell[`${o.x},${o.y}`] ||= []).push(o);
  for (const list of Object.values(byCell)) {
    list.forEach((o, k) => {
      let [px, py] = cellCenter(o.x, o.y, L);
      if (list.length > 1) { const a = (2 * Math.PI * k) / list.length; px += Math.cos(a) * L.s * 0.22; py += Math.sin(a) * L.s * 0.22; }
      const idx = inTrip.indexOf(o.code);
      const r = Math.max(6, L.s * (0.12 + 0.04 * priorityOf(o)));
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = idx >= 0 ? css('--accent') : css('--surface');
      ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = css('--accent'); ctx.stroke();
      ctx.fillStyle = idx >= 0 ? '#1a1f2b' : css('--accent');
      ctx.font = `700 ${Math.max(9, r)}px ${css('--mono')}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(idx >= 0 ? String(idx + 1) : '•', px, py + 0.5);
      ctx.fillStyle = css('--text2');
      ctx.font = `${Math.max(9, L.s * 0.16)}px ${css('--mono')}`;
      ctx.textBaseline = 'top';
      ctx.fillText(o.code.replace(/^LP-/, ''), px, py + r + 2);
    });
  }
}

function drawRobot(code, px, py, heading, L, battery) {
  const size = Math.max(6, L.s * 0.17);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(heading);
  ctx.fillStyle = robotColor(code);
  ctx.beginPath();
  ctx.moveTo(size * 1.3, 0); ctx.lineTo(-size * 0.9, -size * 0.75); ctx.lineTo(-size * 0.9, size * 0.75);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();
  ctx.fillStyle = css('--text');
  ctx.font = `600 ${Math.max(9, L.s * 0.15)}px ${css('--mono')}`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
  ctx.fillText(`${code} ${battery}%`, px + size + 3, py - 2);
}

function drawRobots(L) {
  // Robots quietos agrupados por celda (en el fixture todos esperan en el muelle).
  const busy = S.anim ? S.anim.robot : null;
  const byCell = {};
  for (const r of S.world.robots) if (r.code !== busy) (byCell[`${r.x},${r.y}`] ||= []).push(r);
  for (const list of Object.values(byCell)) {
    // Se apilan hacia el lado libre de la celda con un paso mayor que el texto, para no encimar etiquetas.
    const step = Math.max(14, L.s * 0.24);
    const dir = r0 => (r0.y > L.H / 2 ? -1 : 1);
    list.forEach((r, k) => {
      const [cx, cy] = cellCenter(r.x, r.y, L);
      drawRobot(r.code, cx - L.s * 0.25, cy - L.s * 0.25 * dir(r) + dir(r) * k * step, 0, L, r.battery);
    });
  }
  if (S.anim) {
    const a = S.anim, cells = a.cells;
    const i = Math.min(Math.floor(a.t), cells.length - 1), j = Math.min(i + 1, cells.length - 1), f = a.t - i;
    const [x0, y0] = cellCenter(cells[i][0], cells[i][1], L);
    const [x1, y1] = cellCenter(cells[j][0], cells[j][1], L);
    const heading = (i === j) ? a.heading : Math.atan2(y1 - y0, x1 - x0);
    a.heading = heading;
    const r = S.world.robots.find(b => b.code === a.robot);
    drawRobot(a.robot, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, heading, L, r ? r.battery : 0);
  }
}

function render() {
  const dpr = devicePixelRatio;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cv.width / dpr, cv.height / dpr);
  if (!S.world) return;
  const L = layout();
  drawFloor(L);
  drawRoute(L);
  drawOrders(L);
  drawRobots(L);
}
