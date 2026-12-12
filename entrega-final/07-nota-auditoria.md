# Nota de auditoría de la entrega

**LOGISTPULSE · Desarrollo de Software Moderno** · Integrantes: Alexander Kholodov, Karina Dahik, Maria Emilia Granda. Detalle en la [auditoría del pipeline](04-auditoria-pipeline.md) y la [auditoría de cierre](05-auditoria-cierre.md).

## Qué mostraron los informes

| Puerta | Resultado |
|---|---|
| Pruebas Java y cobertura (`mvn -B verify`, `ci-lab`) | **49/49**, JaCoCo **73,29 %** frente al mínimo de 60 %. La imagen aprobó, con Trivy, al repetir un HTTP 429 de Maven Central |
| Pruebas Python y contratos | `test-dsm` en verde; contratos OK; el PR #19 demuestra que el CI rechaza un cambio incompatible |
| SAST (SpotBugs, Semgrep, Bandit, CodeQL) | En verde tras fijar acciones por SHA, aislar Actuator y documentar una excepción |
| SCA (Trivy, pip-audit) | Trivy bloqueó la imagen del lab (4 HIGH de Ubuntu; 16 HIGH y 6 CRITICAL de bibliotecas) y la del agente (9 HIGH de Debian). Tras los parches, ambas aprobaron |
| DAST (humo y ZAP pasivo) | Humo **26/26** (401, 403, 429 y correlación). ZAP pasivo: una alerta baja por la cabecera `Server` |
| CI BD | Bootstrap de PostgreSQL, **11/11** controles de calidad y E2E del agente con mínimo privilegio |

## Decisión por hallazgo

| Hallazgo | Decisión | Razón |
|---|---|---|
| Orden de grants y de scripts en CI BD | **Arreglado** | Bloqueaba el bootstrap y omitía los controles de calidad y el E2E |
| HTTP 429 de Maven Central al construir la imagen | **Aceptado con razón escrita** | Fallo transitorio de un tercero; la repetición aprobó. Caché y reintentos si se repite |
| SpotBugs `UNSAFE_HASH_EQUALS` en `ApiKeyRegistry` | **Excluido con justificación** | Falso positivo: compara hashes SHA-256 con `MessageDigest.isEqual` |
| HIGH/CRITICAL en las imágenes (Trivy) | **Arreglado** | Parches compatibles en las imágenes y JDBC 42.7.12 (CVE-2026-54291); se mantiene la puerta bloqueante |
| Semgrep: acciones con referencias mutables | **Arreglado** | Acciones fijadas por SHA y mantenidas con Dependabot |
| Actuator expuesto en el puerto de la API | **Arreglado** | Puerto de administración interno; el scrape se verifica en CI |
| Eco del `X-Request-Id` inválido en Kong | **Arreglado** | Normalizador previo a la correlación; humo 26/26 |
| Versión en la cabecera `Server` (ZAP) | **Aceptado solo en laboratorio** | Bajo riesgo en un entorno aislado; se reevalúa antes de exponerlo |
| Actuador por defecto (`/dispatch`): el lab elige el robot | **Arreglado** | Se aprobó AMR-01 y un pedido salió con AMR-03; ahora el agente usa por defecto `lp_dsm.actuator`, un `POST /api/trips` con el robot aprobado |

## Decisión: ¿se despliega?

**Apto para staging (todas las puertas en verde), aunque ese entorno aún no existe. A producción, todavía no.** Faltan aprobador autenticado (`X-Approver` es texto), reversa ensayada, protección de `main`, deduplicación en los consumidores de eventos y Redis degradado probado con varias réplicas. El agente sigue en nivel 1.
