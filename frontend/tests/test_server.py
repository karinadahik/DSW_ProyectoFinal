"""Pruebas de la consola web: recorridos, mundo, estáticos y proxy contra un agente REAL (modo fixture)."""
from __future__ import annotations

import json
import sys
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "frontend"), str(ROOT / "base" / "agent")]

import server  # noqa: E402
from lpagent import server as agent_server  # noqa: E402
from lpagent.audit import Audit  # noqa: E402
from lpagent.grid import DEFAULT_LAYOUT, dijkstra  # noqa: E402


# --------------------------------------------------------------------------- recorridos
def test_shortest_path_coincide_con_el_costo_del_agente():
    for dst in [(11, 7), (5, 3), (10, 5), (2, 2)]:
        cells, cost = server.shortest_path(DEFAULT_LAYOUT, (0, 0), dst)
        assert cost == dijkstra(DEFAULT_LAYOUT, (0, 0))[dst]
        assert cells[0] == (0, 0) and cells[-1] == dst
        for (x0, y0), (x1, y1) in zip(cells, cells[1:]):
            assert abs(x0 - x1) + abs(y0 - y1) == 1          # pasos de una celda
            assert DEFAULT_LAYOUT[y1][x1] != "#"              # nunca atraviesa estanterías


def test_tour_path_cierra_el_ciclo_y_suma_tramos():
    t = server.tour_path(DEFAULT_LAYOUT, [(0, 0), (5, 3), (2, 2), (0, 0)])
    assert t["cells"][0] == [0, 0] and t["cells"][-1] == [0, 0]
    assert t["cost"] == sum(t["legs"]) and len(t["legs"]) == 3


def test_celda_bloqueada_es_error():
    with pytest.raises(ValueError):
        server.shortest_path(DEFAULT_LAYOUT, (0, 0), (1, 1))  # '#'


def test_world_fixture():
    w = server.load_world("fixture")
    assert w["mode"] == "fixture" and w["grid"] == DEFAULT_LAYOUT
    assert {r["code"] for r in w["robots"]} >= {"AMR-01", "AMR-02"}
    assert all({"code", "customer", "x", "y"} <= o.keys() for o in w["orders"])


def test_world_lab_usa_las_rutas_del_lab():
    class FakeLab:
        def get(self, path):
            return {
                "/api/orders?status=CREATED&page=0&size=100": {"content": [
                    {"id": 1, "code": "LP-1", "customer": "C", "destX": 3, "destY": 2}]},
                "/api/robots": [{"id": 1, "code": "AMR-01", "x": 0, "y": 0, "battery": 80, "status": "IDLE"}],
                "/api/routes/grid": {"rows": ["....", "...."]},
            }[path]
    w = server.load_world("lab", FakeLab())
    assert w["orders"] == [{"code": "LP-1", "customer": "C", "x": 3, "y": 2}]
    assert w["grid"] == ["....", "...."] and w["robots"][0]["battery"] == 80


# --------------------------------------------------------------------------- HTTP de punta a punta
@pytest.fixture(scope="module")
def urls(tmp_path_factory, monkeypatch_module):
    monkeypatch_module.setenv("LP_MODE", "fixture")
    monkeypatch_module.setenv("LP_AUDIT_FILE", str(tmp_path_factory.mktemp("audit") / "audit.jsonl"))
    agent_server.Handler.agent = agent_server.build_agent()
    agent_server.Handler.agent.audit = Audit()   # sin escribir a disco en pruebas
    agent = ThreadingHTTPServer(("127.0.0.1", 0), agent_server.Handler)
    server.Handler.agent_url = f"http://127.0.0.1:{agent.server_port}"
    front = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
    for s in (agent, front):
        threading.Thread(target=s.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{front.server_port}"
    for s in (agent, front):
        s.shutdown()


@pytest.fixture(scope="module")
def monkeypatch_module():
    mp = pytest.MonkeyPatch()
    yield mp
    mp.undo()


def req(base, method, path, body=None, headers=None):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(base + path, data=data, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(r, timeout=10) as resp:
            raw = resp.read()
            return resp.status, resp.headers, raw
    except urllib.error.HTTPError as e:
        return e.code, e.headers, e.read()


def test_sirve_la_consola_con_csp(urls):
    code, headers, raw = req(urls, "GET", "/")
    assert code == 200 and b"LOGISTPULSE" in raw
    assert "script-src 'self'" in headers["Content-Security-Policy"]
    for asset in ("/js/api.js", "/js/render.js", "/js/main.js", "/css/style.css"):
        assert req(urls, "GET", asset)[0] == 200


@pytest.mark.parametrize("path", ["/../server.py", "/%2e%2e/server.py", "/../../README.md", "/js/../../server.py"])
def test_no_sale_de_static(urls, path):
    assert req(urls, "GET", path)[0] == 404


def test_api_world_y_path(urls):
    code, _, raw = req(urls, "GET", "/api/world")
    assert code == 200 and json.loads(raw)["mode"] == "fixture"
    code, _, raw = req(urls, "POST", "/api/path", {"points": [[0, 0], [11, 7], [0, 0]]})
    assert code == 200 and json.loads(raw)["cells"][-1] == [0, 0]
    assert req(urls, "POST", "/api/path", {"points": [[0, 0]]})[0] == 400
    assert req(urls, "POST", "/api/path", {"points": [[0, 0], ["x", 1]]})[0] == 400


def test_proxy_solo_permite_rutas_del_agente(urls):
    assert req(urls, "GET", "/agent/health")[0] == 200
    assert req(urls, "GET", "/agent/metrics")[0] == 404     # no expuesta por la consola
    assert req(urls, "POST", "/agent/health")[0] == 404


def test_flujo_proponer_aprobar_por_la_consola(urls):
    code, _, raw = req(urls, "POST", "/agent/plan")
    assert code == 201
    p = json.loads(raw)
    assert p["status"] == "PENDING_APPROVAL"
    # el recorrido que dibuja la consola cuesta lo mismo que la propuesta del solver
    world = json.loads(req(urls, "GET", "/api/world")[2])
    stops = [next([o["x"], o["y"]] for o in world["orders"] if o["code"] == c) for c in p["order_codes"]]
    route = json.loads(req(urls, "POST", "/api/path", {"points": [world["origin"], *stops, world["origin"]]})[2])
    assert route["cost"] == p["cost"]
    # sin X-Approver el agente lo rechaza y la consola propaga el 401
    assert req(urls, "POST", f"/agent/proposals/{p['proposal_id']}/approve")[0] == 401
    code, _, raw = req(urls, "POST", f"/agent/proposals/{p['proposal_id']}/approve", headers={"X-Approver": "ana.qa"})
    done = json.loads(raw)
    assert code == 200 and done["status"] == "EXECUTED" and done["decided_by"] == "ana.qa"
    assert done["detail"]["mode"] == "dry-run"
    # una aprobación es de un solo uso
    assert req(urls, "POST", f"/agent/proposals/{p['proposal_id']}/approve", headers={"X-Approver": "ana.qa"})[0] == 409


def test_agente_caido_da_502():
    front = ThreadingHTTPServer(("127.0.0.1", 0), type("H", (server.Handler,), {"agent_url": "http://127.0.0.1:9"}))
    threading.Thread(target=front.serve_forever, daemon=True).start()
    try:
        assert req(f"http://127.0.0.1:{front.server_port}", "GET", "/agent/health")[0] == 502
    finally:
        front.shutdown()
