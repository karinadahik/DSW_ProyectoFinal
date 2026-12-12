# Análisis estratégico · Escenario B: velocidad frente a seguridad

**Desarrollo de Software Moderno · Proyecto final LOGISTPULSE** · Integrantes: Alexander Kholodov, Karina Dahik, Maria Emilia Granda

**Pregunta del escenario.** La dirección pide desplegar a diario. ¿Qué puertas se conservan, cuáles se automatizan y cuáles cuestan demasiado?

## 1. Decisión

Reforzar el **pipeline propio** con una **ventana diaria de promoción** y mantener el agente en **autonomía nivel 1**. Cada cambio llega a staging sin espera manual, como un digest inmutable con la evidencia de sus puertas. Producción exige una aprobación registrada por ventana, de una persona autenticada distinta de quien aprueba despachos; la ventana se omite si no hay cambios aptos. Antes de iniciar el piloto faltan dos condiciones: aprobación con identidad autenticada y reversa ensayada en staging.

## 2. Qué construimos y comprobamos

| Pieza | Qué se hizo | Evidencia (ejecución real; cifras del video del 11 dic.) |
|---|---|---|
| Viajes del lab (Spring Boot, PostgreSQL, RabbitMQ) | `POST /api/trips` atómico e idempotente; evento en Outbox en la misma transacción | **201 → 200** con la misma `Idempotency-Key`, mismo viaje y batería descontada una vez (AMR-02 90 % → 70 %); **409** sin efectos parciales (AMR-05 sigue en 15 %, pedidos en `CREATED`) |
| Gateway Kong | Clave por cliente, permiso de lectura o escritura, límite de tasa, `X-Request-Id` | **401** sin clave, **403** con clave de lectura, **429** en ráfaga; humo de seguridad **26/26** |
| Contratos | OpenAPI, AsyncAPI y JSON Schema con línea base y validador de compatibilidad en CI | El PR #19 (parámetro obligatorio `site`) quedó **bloqueado** por `ci-contratos` |
| Pipeline | JaCoCo ≥ 60 %, SpotBugs, Semgrep, CodeQL, Bandit, pip-audit, Trivy, ZAP pasivo; acciones fijadas por SHA | `mvn verify` **49/49**, **73,29 %** de líneas; SAST, SCA y DAST en verde; 17 actualizaciones de Dependabot integradas y probadas con el sistema levantado |
| Base de datos | Orden de scripts y permisos corregidos (PR #26) | **11/11** controles del Data Trust Gate y E2E del agente con mínimo privilegio |
| Agente y consola web | El agente propone y una persona aprueba (`X-Approver` de un solo uso). La consola (`frontend/`) muestra plano, robots, propuesta y recorrido, y aprueba o rechaza | Propuesta AMR-01 con 2 pedidos, costo 36 de 80; al aprobar, **un** `POST /api/trips` con `Idempotency-Key` = id de la propuesta (actuador de viajes); 21 pruebas del agente y 14 de la consola en `ci-agent` |
| Simulaciones | Cadena completa y autonomía (`make cadena`, `make autonomia`) | Fallidos **31,0 % → 1,7 %** y SLA **84,8 % → 99,7 %** (datos simulados) |

## 3. Alternativas

| Alternativa | Costo y velocidad | Seguridad y riesgo | Dependencia |
|---|---|---|---|
| **A. Mantener el pipeline actual** | Sin inversión; esperas y reintentos manuales impiden un ritmo diario previsible | Conserva los análisis, pero no liga aprobación ni reversa a un artefacto | Equipo actual, runners y registros públicos |
| **B. Reforzar el pipeline propio** (elegida) | Inversión acotada en reproducibilidad, caché y ensayo; menos coordinación por cambio | Mantiene todas las puertas, liga evidencia y aprobación al digest y permite detener una promoción | Más responsabilidad interna; evidencias y reversa exportables |
| **C. Plataforma externa** | Tarifa `F`, integración y salida por cotizar; podría acelerar tras integrarse | Exigir controles equivalentes, logs exportables, SLA y reversa; riesgo de accesos delegados | Dependencia contractual y pérdida de portabilidad |

Se exige paridad de seguridad y reversibilidad antes de comparar precio o velocidad.

## 4. Costos y supuestos

Modelo ilustrativo en unidades monetarias (UM). **SUPUESTOS**, no datos observados: 20 cambios candidatos al mes, 40 UM por hora, 500 UM por incidente de liberación, probabilidad de incidente por cambio de 10 % en A y 4 % en B y C.

`Costo mensual = 20 × horas por cambio × 40 + horas de mantenimiento × 40 + implantación amortizada + CI incremental + tarifa + 20 × probabilidad × 500`

| Componente mensual (SUPUESTO) | A | B | C |
|---|---:|---:|---:|
| Coordinación por cambio (h) · mantenimiento (h) | 0,75 · 5 | 0,35 · 9 | 0,25 · 7 |
| Implantación amortizada + CI incremental (UM) | 0 | 240 | 100 + F |
| Impacto esperado de incidentes (UM) | 1.000 | 400 | 400 |
| **Costo total · beneficio frente a A (UM)** | **1.800 · 0** | **1.280 · 520** | **980 + F · 820 − F** |

B cuesta 80 UM más que A antes de incidentes: necesita bajar la probabilidad de incidente **0,8 puntos** para empatar; si no la baja, cuesta 1.880 UM y pierde. C supera a B solo si `F < 300 UM` con riesgo equivalente. Los ahorros logísticos simulados (**1.811 USD/mes** normal, **4.894** en pico) vienen de inventario, packing y despacho y **no** se suman al pipeline.

## 5. Puertas: qué se conserva, qué se automatiza, qué cuesta demasiado

| Puerta | Decisión |
|---|---|
| Revisión del dueño, pruebas, JaCoCo 60 %, compatibilidad de contratos, E2E de BD | **Se conserva y bloquea** en cada PR; se ejecuta sola y publica logs por SHA |
| Build reproducible, Trivy (imagen, dependencias, secretos), SAST/CodeQL, humo de seguridad | **Se conserva y bloquea** la promoción; un escaneo omitido deja la evidencia incompleta |
| Spectral, Trivy de IaC, tendencias de latencia y duración del CI | **Informativa**: no bloquea; una regresión sostenida se vuelve tarea con plazo |
| ZAP activo, reescaneo de imágenes, ensayo de reversa y de Redis | **Cuesta demasiado por cambio**: se programa fuera del flujo y bloquea la siguiente promoción si encuentra algo |
| Aprobación de producción y aceptación de riesgos | **Humana**, con identidad autenticada y registro de digest, verificaciones y responsable |

**Redis degradado.** Kong cambió a su límite local en **60,09 s**, no en los 15 s configurados. Política propuesta: lecturas autenticadas con límite local conservador; escrituras con efectos y nuevos despachos en pausa hasta que Redis se recupere.

## 6. Riesgos y lo que no se verificó

| Riesgo · prioridad | Control actual | Qué no se verificó · condición para producción |
|---|---|---|
| Doble despacho · alta | `Idempotency-Key` + `UNIQUE` en `trips`; viaje atómico | Deduplicación en consumidores de `order.dispatched`; solo se probó el endpoint HTTP |
| Ejecución distinta de lo aprobado · alta | Actuador de viajes por defecto (`lp_dsm.actuator`): un `POST /api/trips` con el robot aprobado | Corregido: el actuador anterior (`/dispatch`) dejaba elegir el robot al lab, y LP-DEMO03 salió con AMR-03 aunque se aprobó AMR-01 |
| Contrato o evento incompatible · alta | Validador en CI, AsyncAPI versionado | Consumidores reales; el mensaje real en RabbitMQ solo lleva el ID |
| Identidad de quien aprueba · alta | `X-Approver` obligatorio y de un solo uso | Es texto sin autenticar: el gateway autentica clientes, no personas |
| Reversa y observabilidad · alta | Paso de ejemplo en `cd.yml` | Ningún despliegue ni reversa real; DORA sin medir |

## 7. Recomendación y datos reales que faltan

Se conserva el nivel 1: el nivel 2 ahorra solo **46 USD/mes** y **0,29 horas-persona/día**, sube los fallidos de despacho de **0,33 % a 0,50 %** y baja **2,1 puntos** el SLA con flota reducida (simulación). Es coherente con el Deber 3, que recomendaba un asistente que propone, validación determinista, aprobación identificada y auditoría (reflexión en la página anexa).

**Datos reales que confirmarían o invertirían la decisión:** (1) incidentes de liberación por cambio, antes y después del piloto; (2) horas reales de coordinación y mantenimiento; (3) cotización completa de la plataforma externa (migración, soporte, salida); (4) frecuencia, lead time y recuperación medidos en producción; (5) tiempo de aprobación humana, errores detectados y SLA por segmento en el despacho real.

**Próximos 30 días.** Operación ensaya reversa por digest y caída de Redis en staging; Despacho mide aprobaciones y SLA; el equipo registra cada promoción y contrasta costo y riesgo con el modelo. El nivel 2 se evalúa solo si un piloto acotado demuestra valor, deduplicación y SLA dentro del umbral.

## Declaración de uso de IA

Usamos Codex y Claude para ejecutar y auditar pruebas, CI y simulaciones, corregir fallos, construir la consola web y redactar borradores. Verificamos las cifras contra `make cadena` y `make autonomia`, las respuestas HTTP contra la API y Postgres, y el CI en Actions. No verificamos el adaptador del modelo de lenguaje contra la API real, el escaneo activo de ZAP, un despliegue o reversa reales, ni los valores marcados como SUPUESTO. Cada integrante puede explicar y defender lo entregado.
