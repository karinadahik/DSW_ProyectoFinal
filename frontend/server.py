"""Consola web de LOGISTPULSE (frontend adaptado de NestLink). Solo stdlib.

Sirve la interfaz y, en el MISMO origen (sin CORS), expone:
  GET  /api/world                      plano, robots, pedidos y prioridades (fixture o lab vivo)
  POST /api/path   {"points":[[x,y]..]} recorrido celda a celda (Dijkstra con las reglas del lab)
  GET|POST /agent/...                  proxy hacia el agente (solo /health, /plan, /proposals...)

La consola NO decide ni ejecuta nada por su cuenta: pide propuestas al agente y reenvía la decisión
de una persona (cabecera X-Approver). Las garantías siguen estando en el agente.

Variables: PORT (8070) · LP_BIND (127.0.0.1) · AGENT_URL (http://127.0.0.1:8090)
           LP_MODE (fixture | lab) · LAB_URL · LAB_API_KEY (basta una clave de solo lectura)
"""
from __future__ import annotations

import heapq
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from lpagent.baseline import FixtureData
from lpagent.grid import DEFAULT_LAYOUT, cell_cost, walkable
from lpagent.labclient import LabClient, LabError

STATIC = Path(__file__).resolve().parent / "static"
CTYPES = {".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml"}
# Rutas del agente que la consola puede usar. Cualquier otra se rechaza.
AGENT_ROUTES = [
    ("GET", re.compile(r"/health")),
    ("GET", re.compile(r"/proposals")),
    ("GET", re.compile(r"/proposals/\w+")),
    ("POST", re.compile(r"/plan")),
    ("POST", re.compile(r"/proposals/\w+/(approve|reject)")),
]
MAX_BODY = 64 * 1024


def _load_assets() -> dict[str, tuple[bytes, str]]:
    """Lista blanca de la interfaz: '/ruta' -> (contenido, tipo). Se lee una vez desde static/."""
    return {"/" + f.relative_to(STATIC).as_posix(): (f.read_bytes(), CTYPES[f.suffix])
            for f in STATIC.rglob("*") if f.is_file() and f.suffix in CTYPES}


ASSETS = _load_assets()
MAX_POINTS = 64


# --------------------------------------------------------------------------- mundo
def load_world(mode: str | None = None, client: LabClient | None = None) -> dict:
    """Foto del almacén para dibujar. Misma fuente que usa el agente en cada modo."""
    mode = mode or os.getenv("LP_MODE", "fixture")
    if mode == "lab":
        c = client or LabClient()
        page = c.get("/api/orders?status=CREATED&page=0&size=100")
        robots = c.get("/api/robots")
        rows = c.get("/api/routes/grid")["rows"]
        orders = [{"code": o["code"], "customer": o.get("customer", ""), "x": o["destX"], "y": o["destY"]}
                  for o in page["content"]]
        bots = [{"code": r["code"], "x": r["x"], "y": r["y"], "battery": r["battery"], "status": r["status"]}
                for r in robots]
        return {"mode": "lab", "grid": rows, "origin": [0, 0], "robots": bots, "orders": orders, "priorities": {}}
    raw = FixtureData()._raw
    orders = [{"code": o["code"], "customer": o.get("customer", ""), "x": o["destX"], "y": o["destY"]}
              for o in raw["orders"]]
    bots = [{"code": r["code"], "x": r["x"], "y": r["y"], "battery": r["battery"], "status": r.get("status", "IDLE")}
            for r in raw["robots"]]
    return {"mode": "fixture", "grid": raw.get("grid", DEFAULT_LAYOUT), "origin": list(raw.get("origin", (0, 0))),
            "robots": bots, "orders": orders, "priorities": raw.get("priorities", {})}


# --------------------------------------------------------------------------- recorridos
def shortest_path(rows: list[str], src: tuple[int, int], dst: tuple[int, int]) -> tuple[list[tuple[int, int]], int]:
    """Camino de costo mínimo (mismas reglas que grid.py / WarehouseGrid.java). ValueError si no hay camino."""
    if not walkable(rows, *src) or not walkable(rows, *dst):
        raise ValueError(f"celda no transitable: {src if not walkable(rows, *src) else dst}")
    dist, prev, heap = {src: 0}, {}, [(0, src)]
    while heap:
        d, cur = heapq.heappop(heap)
        if cur == dst:
            break
        if d != dist[cur]:
            continue
        x, y = cur
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if walkable(rows, nx, ny):
                nd = d + cell_cost(rows, nx, ny)
                if nd < dist.get((nx, ny), 10**9):
                    dist[(nx, ny)], prev[(nx, ny)] = nd, cur
                    heapq.heappush(heap, (nd, (nx, ny)))
    if dst not in dist:
        raise ValueError(f"destino inalcanzable: {dst}")
    path = [dst]
    while path[-1] != src:
        path.append(prev[path[-1]])
    return path[::-1], dist[dst]


def tour_path(rows: list[str], points: list[tuple[int, int]]) -> dict:
    """Une los tramos punto a punto. El costo coincide con el del solver (costo de ENTRAR a cada celda)."""
    cells, legs = [points[0]], []
    for a, b in zip(points, points[1:]):
        seg, cost = shortest_path(rows, a, b)
        cells.extend(seg[1:])
        legs.append(cost)
    return {"cells": [list(c) for c in cells], "legs": legs, "cost": sum(legs)}


# --------------------------------------------------------------------------- HTTP
class Handler(BaseHTTPRequestHandler):
    agent_url = "http://127.0.0.1:8090"

    def log_message(self, *a):
        pass

    def _send(self, code: int, body, ctype: str = "application/json", extra: dict | None = None):
        raw = body if isinstance(body, bytes) else (
            body.encode() if isinstance(body, str) else json.dumps(body, ensure_ascii=False).encode())
        self.send_response(code)
        self.send_header("Content-Type", ctype + "; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(raw)

    def _body(self) -> bytes:
        n = int(self.headers.get("Content-Length") or 0)
        if n > MAX_BODY:
            raise ValueError("cuerpo demasiado grande")
        return self.rfile.read(n) if n else b""

    # ---- estáticos
    def _static(self, path: str):
        # Solo se sirven archivos de ASSETS, que se arma al arrancar: la URL nunca construye una ruta de disco.
        asset = ASSETS.get("/index.html" if path in ("", "/") else path)
        if asset is None:
            return self._send(404, {"error": "no encontrado"})
        body, ctype = asset
        # style 'unsafe-inline': el panel pinta barras de batería y colores con atributos style; los scripts siguen solo de 'self'.
        csp = ("default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; "
               "connect-src 'self'; frame-ancestors 'none'")
        self._send(200, body, ctype, {"Content-Security-Policy": csp})

    # ---- proxy al agente
    def _agent(self, method: str, path: str):
        if not any(m == method and rx.fullmatch(path) for m, rx in AGENT_ROUTES):
            return self._send(404, {"error": "ruta del agente no permitida"})
        headers = {"Accept": "application/json"}
        approver = self.headers.get("X-Approver")
        if approver is not None:
            headers["X-Approver"] = approver[:80]
        data = self._body() if method == "POST" else None
        req = urllib.request.Request(self.agent_url + path, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=30) as r:  # nosec B310 - AGENT_URL validado en main()
                return self._send(r.status, r.read())
        except urllib.error.HTTPError as e:
            return self._send(e.code, e.read() or json.dumps({"error": e.reason}))
        except urllib.error.URLError as e:
            return self._send(502, {"error": f"agente no disponible en {self.agent_url}: {e.reason}"})

    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path
        if path.startswith("/agent/"):
            return self._agent("GET", path[len("/agent"):])
        if path == "/api/world":
            try:
                return self._send(200, load_world())
            except LabError as e:
                return self._send(502, {"error": str(e)})
        return self._static(path)

    def do_POST(self):
        path = urllib.parse.urlsplit(self.path).path
        if path.startswith("/agent/"):
            return self._agent("POST", path[len("/agent"):])
        if path == "/api/path":
            try:
                pts = json.loads(self._body() or b"{}").get("points", [])
                if not (2 <= len(pts) <= MAX_POINTS) or not all(
                        isinstance(p, list) and len(p) == 2 and all(isinstance(v, int) for v in p) for p in pts):
                    raise ValueError("points debe ser una lista de 2 a 64 pares [x, y] enteros")
                return self._send(200, tour_path(load_world()["grid"], [tuple(p) for p in pts]))
            except (ValueError, json.JSONDecodeError) as e:
                return self._send(400, {"error": str(e)})
            except LabError as e:
                return self._send(502, {"error": str(e)})
        self._send(404, {"error": "no encontrado"})


def main():
    agent = os.getenv("AGENT_URL", "http://127.0.0.1:8090").rstrip("/")
    if urllib.parse.urlparse(agent).scheme not in ("http", "https"):
        raise SystemExit("AGENT_URL debe ser http:// o https://")
    Handler.agent_url = agent
    host, port = os.getenv("LP_BIND", "127.0.0.1"), int(os.getenv("PORT", "8070"))
    print(f"Consola LOGISTPULSE en http://{host}:{port} (modo={os.getenv('LP_MODE', 'fixture')}, agente={agent})")
    ThreadingHTTPServer((host, port), Handler).serve_forever()


if __name__ == "__main__":
    main()
