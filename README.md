# LOGISTPULSE · Proyecto final

Un **sistema de decisión logística** cuyo objetivo es **reducir despachos fallidos, mejorar el SLA y bajar costo y horas-persona** (con un **agente de IA que sugiere**; una persona aprueba), integrado con el **lakehouse** (Bases de Datos), el **lab de la API** (Desarrollo de SW) y el **simulador P/NP** (Teoría de la Computación). El agente arma viajes multi-parada para los robots AMR; el orden de paradas es un problema **tipo NP** (TSP en versión de decisión) resuelto por algoritmos y **verificado** con un certificado antes de proponerse.

## Entrega final del equipo (Desarrollo de Software Moderno · Escenario B)

| Qué | Dónde |
|---|---|
| Informe estratégico (3 páginas) y reflexión sobre el Deber 3 | [`entrega-final/06-analisis-estrategico-B.md`](entrega-final/06-analisis-estrategico-B.md) · [`08-reflexion-deber-3.md`](entrega-final/08-reflexion-deber-3.md) |
| Nota de auditoría de la entrega (1 página) | [`entrega-final/07-nota-auditoria.md`](entrega-final/07-nota-auditoria.md) |
| Evidencia: diagnóstico, validación técnica, simulaciones, auditoría del pipeline y de cierre | [`entrega-final/01`](entrega-final/01-diagnostico.md) a [`05`](entrega-final/05-auditoria-cierre.md) |
| Consola web de despacho (el agente propone, una persona aprueba) | [`frontend/`](frontend/README.md) |
| Guion de la exposición | [`entrega-final/GUION_EXPOSICION.md`](entrega-final/GUION_EXPOSICION.md) |
| Diapositivas y video de la demostración | Se entregan en D2L |

**Estado verificado de esta rama (11-12-2026),** con los mismos pasos que corre el CI:

| Verificación | Resultado |
|---|---|
| `mvn -B verify` (lab Java) | 49/49 pruebas; JaCoCo 73,29 % de líneas (mínimo 60 %) |
| Pruebas Python (`make test`) | 323: agente 21 · decisión 27 · consola 14 · Teoría 185 · BD 14 · DSM 24 · Diseño 14 · contratos 28 |
| `ci-bd` contra PostgreSQL 16 | Inicialización, scripts del deber, 11/11 controles del Data Trust Gate y E2E del agente con mínimo privilegio |
| Contratos | `validate_contracts.py` OK; Spectral sin errores; el PR #19 demuestra que el CI bloquea un cambio incompatible |
| Stack vivo (Docker + Kong) | Humo del lab OK; 5/5 pruebas de contrato contra el lab; humo de seguridad 26/26 (401, 403, 429, `X-Request-Id`) |
| SAST y SCA | SpotBugs, Semgrep (0 hallazgos), Bandit, pip-audit y Trivy sin hallazgos bloqueantes; CodeQL en verde en GitHub |
| Dependencias (12-12-2026) | Los 17 PR de Dependabot integrados (Spring Boot 4.2, Python 3.13, pandas 3…) y probados con el sistema y el lakehouse levantados; cuatro fallas corregidas ([`05`](entrega-final/05-auditoria-cierre.md#actualización-12-de-diciembre-dependencias-al-día)) |

**Fuera del alcance del laboratorio** (exigen un entorno de producción real, que el curso no tiene): despliegue y
reversa reales (CD tiene pasos de ejemplo), indicadores DORA, escaneo activo de ZAP, identidad autenticada de quien
aprueba (`X-Approver` es texto) y el adaptador del modelo de lenguaje contra la API real. Con `LP_EXECUTE=1`, el agente
ejecuta con el actuador de viajes (`lp_dsm.actuator`): un `POST /api/trips` con el robot aprobado.

---

> **Material base del curso.** Lo que sigue describe el sistema base y los deberes tal como los entregó el curso; el
> estado verificado es el de la sección anterior.

> Lectura previa del material base: [`docs/ANALISIS_INTEGRACION.md`](docs/ANALISIS_INTEGRACION.md).

```
logistpulse-proyecto-final/
├─ base/                       ← sistema base del curso
│  ├─ lakehouse/               Postgres (ODS·DW·marts) + MinIO + Redpanda + Grafana  (+ sql/04_agent.sql: esquema del agente)
│  ├─ lab/                     API Jersey/Spring + A* + viajes multi-parada (idempotencia + Outbox) + Redis + RabbitMQ + Prometheus + Grafana
│  ├─ decision_lab/            Laboratorio de decisión: manual vs sistema → fallidos, SLA, costo, horas-persona (simulación)
│  └─ agent/                   lpagent: agente de despacho (puertos, validador, respaldo, API de aprobación, auditoría)
├─ deberes/                    ← UNA carpeta por materia: exposición + análisis estratégico, independientes entre sí
│  ├─ teoria-computacion/      np_lab: Held-Karp, 2-opt, DPLL, 2-aproximación, benchmark + simulador HTML
│  ├─ bases-de-datos/          SQL (1FN, mart de KPIs, ingesta, privilegios) + 11 controles de calidad (incluye inventario, reposición y packing) + panel Grafana
│  ├─ desarrollo-software/     contrato /api/trips, actuador, pipeline CI/CD (JaCoCo, Trivy, CodeQL, Dependabot; CD de ejemplo sin staging real)
│  └─ diseno-sistemas/         lp_patterns: Command, Strategy, Observer, Template Method, Decorator, Adapter
├─ frontend/                   consola web (adaptada de NestLink): plano, propuestas del agente y aprobación humana
├─ .github/workflows/          CI por área y CD por etiqueta vX.Y.Z
├─ contracts/                  API-first: OpenAPI (fleet-orders, dispatch-decision) · AsyncAPI (eventos) · JSON Schema · catálogo · línea base · validador
├─ docs/                       ANALISIS_INTEGRACION.md · GUIA_EXPOSICION_Y_ANALISIS.md · ARQUITECTURA_MICROSERVICIOS_API_FIRST.md (ADR-001) · API_PRODUCT_CANVAS.md
├─ docker-compose.yml          stack integrado (include de lab + lakehouse, perfil "agent")
└─ Makefile · .env.example · .devcontainer/
```

## Qué hace el equipo de estudiantes
**No programa el sistema: lo pone a funcionar, lo expone y decide con criterio estratégico.** Cada materia entrega demostración en vivo (4 min) + exposición (12 min) + análisis estratégico (≤ 4 págs) + declaración de uso de IA, con defensa individual. Detalles y rúbrica en [`docs/GUIA_EXPOSICION_Y_ANALISIS.md`](docs/GUIA_EXPOSICION_Y_ANALISIS.md).

## Quién mira qué
| Materia | Carpeta | Aporta al agente | Pregunta estratégica central |
|---|---|---|---|
| Teoría | `deberes/teoria-computacion/` | solver NP (`LP_SOLVER_PLUGIN=np_lab.plugin:build`) | ¿Qué garantía puede prometer el negocio: óptimo, heurística o servicio externo? |
| Bases de Datos | `deberes/bases-de-datos/` | prioridades y auditoría (`LP_DATA_PLUGIN`, `LP_AUDIT_PLUGIN`) | ¿Qué calidad de dato se exige antes de que el agente proponga? |
| Desarrollo de SW | `deberes/desarrollo-software/` (+ `base/lab`, `.github`) | actuador (`LP_ACTUATOR_PLUGIN=lp_dsm.actuator:build`) | ¿Qué mínimo de entrega segura antes de dejar actuar a un agente? ¿Cómo se gobiernan contratos y versiones sin romper a los consumidores? |
| Diseño de Sistemas | `deberes/diseno-sistemas/` | composición con patrones (`lp_patterns.compose`) | ¿Qué patrones valen su complejidad y cuáles son sobre-ingeniería? ¿Monolito modular o microservicios (ADR-001)? |

Cada deber usa solo `base/` y su carpeta: puede entregarse aunque los demás no lo hagan.

## Arranque rápido
```bash
make test                      # 323 pruebas (solo Python; sin Docker; incluye contratos, gateway, consola web y humo de seguridad)
make contratos                 # valida contratos y compatibilidad contra contracts/baseline
make lab-teoria                # JupyterLab con el notebook de Teoría sobre el lakehouse
make contraste OLIST=... FAVORITA=...   # contrasta supuestos con datos públicos (Kaggle, tras descargarlos)
make decision-lab              # KPIs de negocio: despachos fallidos, SLA, costo y horas-persona (simulación)
make cadena                    # cadena completa: inventario → pedidos → reposición → packing → despacho, una etapa a la vez
make autonomia                 # ¿aprobar cada viaje (nivel 1) o solo los riesgosos (nivel 2)? KPIs de cada uno
make agent-local               # agente en :8090 con datos de ejemplo, sin Docker (escucha solo en 127.0.0.1)
make frontend                  # consola web en :8070 sobre el agente: ver el plano, proponer y aprobar viajes
make sast                      # SAST/SCA local de Python (Bandit + pip-audit); en GitHub corre ci-seguridad-sast.yml
curl -s -X POST localhost:8090/plan                                  # propone un viaje (no ejecuta nada)
curl -s -X POST -H 'X-Approver: tu.nombre' localhost:8090/proposals/<id>/approve   # una persona aprueba

make up                        # lab + lakehouse con Docker (≈ 8 GB RAM; en Codespaces usa 4 núcleos)
make lakehouse-data            # seed + ETL + ML
make up-agent LP_MODE=lab      # agente leyendo el lab vivo (añade LP_EXECUTE=1 para que ejecute lo aprobado)
make up-gateway                # + gateway Kong :8000 (clave X-Api-Key, permisos, rate limit, /api/v1)
make seguridad-smoke           # comprueba 401/403/429 y X-Request-Id contra el stack vivo; `make dast` lanza OWASP ZAP
```
| Servicio | URL |
|---|---|
| API + consola del lab | http://localhost:8080 (en modo docker exige `X-Api-Key`; claves de desarrollo en `docs/SEGURIDAD_CICD.md` y `base/lab/README.md`) |
| Gateway / API manager (perfil `gateway`) | http://localhost:8000 → `/api/v1/**`, `/decision/v1/**` |
| Agente (`/plan`, `/proposals`, `/metrics`) | http://localhost:8090 |
| Consola web (`make frontend`) | http://localhost:8070 |
| Grafana lab / lakehouse | http://localhost:3001 / http://localhost:3000 (admin/admin) |
| Prometheus · RabbitMQ · MinIO · Jupyter | :9090 · :15672 (guest/guest) · :9001 · :8888 |

## Garantías de diseño del agente (autonomía nivel 1 de 4)
- **Planificar no actúa:** `/plan` nunca llama al actuador; solo crea una propuesta `PENDING_APPROVAL`.
- **Aprobar exige identidad** (`X-Approver`) y es de un solo uso.
- **El modelo elige pedidos, no recorridos:** el orden lo calcula el solver y lo verifica un validador determinista (certificado + batería + robot libre). Si el modelo inventa códigos o pide algo inviable, se usa el planificador de respaldo.
- **Sin modelo no hay problema:** por defecto el planificador es por reglas; `LP_PLANNER=llm` usa un modelo (requiere `ANTHROPIC_API_KEY` y `LP_LLM_MODEL`; adaptador **no probado** contra la API real).
- Todo queda en un registro de auditoría (JSONL; Postgres con el deber de BD).

## Limitaciones conocidas
El material base se preparó sin Maven, Docker ni GitHub Actions; el equipo lo verificó después (ver «Estado verificado»
al inicio). Sigue sin verificar: despliegue real y reversa (el environment `staging` no existe), el escaneo activo de
ZAP y el adaptador de LLM (`llm_anthropic.py`) contra la API real.
