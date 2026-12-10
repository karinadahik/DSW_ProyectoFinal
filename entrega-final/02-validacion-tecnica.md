# LOGISTPULSE — Validación técnica de DSM

10 de diciembre de 2026 · Fase 2 · [Diagnóstico inicial](01-diagnostico.md) · [Simulaciones](03-simulaciones.md)

## Git y GitHub

`git ls-remote --symref` terminó con salida 0 y sin referencias. Se inicializó Git en `main`, se revisaron 325 rutas preparadas y se añadieron exclusiones para variantes locales de `.env`, entornos, dependencias y archivos de credenciales. Se conservaron las exclusiones de `target/`, cachés y logs. La búsqueda de patrones comunes de claves en el índice no encontró coincidencias. Las claves de aula declaradas en el proyecto son valores de desarrollo.

La línea base `3745f676a25835965ff7be3e21ed2a85fdd9cd10` se publicó con `git push -u origin main` y se verificó en `HEAD` y `refs/heads/main` del remoto. La corrección y los informes de Fase 2 quedaron en la rama de trabajo local `fase-2/validacion-tecnica`.

## Maven y JaCoCo

La prueba de Outbox y la de idempotencia usaban el mismo `AMR-02` en un contexto H2 compartido. La prueba de Outbox despachaba un viaje y dejaba el robot ocupado. Esto explica el error en el primer despacho de la prueba de idempotencia en Fase 1. QA aisló la base de integración y reinició el contexto Spring tras cada método. El cambio se limita a [TripServiceTest.java](../base/lab/src/test/java/com/logistpulse/lab/service/TripServiceTest.java) y conserva aserciones, reglas de negocio y umbral.

- `mvn -B verify` desde `base/lab`, con Java 21.0.8 y Maven 3.9.14. **45 aprobadas, 0 fallidas, 0 errores, 0 omitidas**. `TripServiceTest` pasó 7/7.
- **Salida global 1** por JaCoCo. Cobertura de líneas **56,55 %** (600/1061, 461 sin cubrir) frente al **60 %** mínimo. El log registró ratio `0.56` frente a `0.60`. Evidencia local en `base/lab/target/fase2-mvn-verify.log` y `base/lab/target/site/jacoco/jacoco.xml`. Alcanzar el umbral queda pendiente.

## Workflows y contratos

| Control | Puertas de ejecución |
|---|---|
| `ci-lab` | Maven verify con JaCoCo, construcción de imagen y Trivy para HIGH/CRITICAL corregibles. |
| `ci-deber-dsm` | Pytest en CI. El E2E se activa manualmente. |
| `ci-contratos` | Validador contra línea base y pytest. Spectral es informativo. |
| SAST/SCA | Bandit MEDIUM/HIGH, SpotBugs, Semgrep, pip-audit y Trivy de vulnerabilidades/secretos. Trivy de configuración es informativo. Revisión de dependencias de PR falla con HIGH. |
| DAST y CD | Humo y ZAP bloquean su trabajo por error. ZAP admite código 2 como advertencia. CD publica por etiqueta. La aprobación depende de los revisores del entorno; el despliegue y la reversa son pasos de ejemplo, y el health check depende de `STAGING_URL`. |

El validador devolvió `contratos OK` y salida 0. En una copia temporal de `contracts/`, se agregó el parámetro de consulta obligatorio `site` a `GET /api/robots` de `fleet-orders.v1.yaml`. Con la línea base intacta, el mismo validador que utiliza CI devolvió salida 1 y `ERROR compat: fleet-orders.v1.yaml GET /api/robots: parámetro nuevo REQUERIDO 'site'`. El experimento fue local. `python -m pytest contracts/tests -q -p no:cacheprovider --tb=short` aprobó **28/28** fuera del sandbox tras un primer intento con 6 errores de permisos de sockets locales.

La API de GitHub confirmó estas ejecuciones de la línea base. `main` informó `protected=false`, por lo que los fallos de jobs y los requisitos de fusión deben evaluarse por separado.

- **CI DSM y contratos** en verde. E2E de DSM omitido por el disparador usado. [DSM](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609849670) · [Contratos](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609849763)
- **CI Lab** falló en «Compilar y probar» y omitió la imagen. **CodeQL** falló en autobuild de Java y canceló Python. [CI Lab](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609852329) · [CodeQL](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609850620)
- **SAST** falló en SpotBugs y Semgrep y en la preparación de ambos jobs Trivy. Bandit y pip-audit pasaron. El detalle y la decisión de auditoría quedan pendientes. El push a main no dispara DAST según el workflow. [SAST](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609849810)

## Runtime local

Docker Engine 29.8.1 operativo. `docker compose -p logistpulse-fase2 --profile gateway --profile agent up -d --build gateway agent` terminó con salida 0. Kong quedó saludable en 8000 y el lab en 8080 respondió `UP` en `/actuator/health`. Ambos puertos se usaron para comparar el gateway con el servicio directo.

| Comprobación | Resultado observado |
|---|---|
| `python -m pytest deberes/desarrollo-software/tests -q -rs` con `LAB_URL=http://127.0.0.1:8080` y clave de aula | **24 aprobadas**, incluidas las 5 HTTP antes omitidas. |
| Idempotencia en `POST /api/v1/trips` con el mismo cuerpo y clave | **201 → 200**, mismo viaje ID 1. AMR-02 pasó de 90 a 84 y se mantuvo en 84. Costo 6. La consulta a Postgres confirmó un viaje y un evento Outbox para el pedido 5. |
| Atomicidad en `POST /api/v1/trips` con pedidos 6 y 7 | **409** por batería insuficiente (costo 12, batería 15 %, reserva 20 %). AMR-05 conservó sus datos y 15 % de batería. Ambos pedidos quedaron `CREATED` con cero eventos Outbox. No hubo viaje para AMR-05. |
| `python contracts/tools/security_smoke.py --gateway http://127.0.0.1:8000 --service http://127.0.0.1:8080` | **25/26**, salida 1. 401 sin clave o con clave falsa, 403 de escritura con `viewer` y 429 al superar la ráfaga en ambos destinos. Servicio 39/60 con 429, gateway 50/60. Se verificó `Retry-After` y recuperación a 200 en ambos. |

El único fallo de humo fue que Kong devolvió el `X-Request-Id` inválido literalmente (`mal id con espacios!`). El servicio directo sí lo sustituyó. El stack quedó activo con datos de prueba para repetir la demostración. Pendientes técnicos: cobertura JaCoCo, normalización del identificador en Kong, análisis de los fallos de Actions y dictamen de la deriva de eventos documentada en Fase 1.

Agentes utilizados: QA (aislamiento y Maven), DevSecOps (reglas de CI, contratos e incompatibilidad) y Analista (cadena y autonomía).

## Fase 3 — Verificación adicional

El humo defensivo se repitió contra el mismo stack de Docker. Resultado **25/26, salida 1**. Se confirmaron 401, 403 y 429 en ambos destinos. Hubo 40/60 respuestas 429 en el servicio y 50/60 en Kong. Persistió el eco literal de `X-Request-Id` inválido en Kong. El servicio directo sí lo reemplazó. Véase la [auditoría del pipeline](04-auditoria-pipeline.md) para el dictamen y el experimento de CI.

### Maven y cobertura

`mvn -B verify` desde `base/lab` terminó con **BUILD SUCCESS, salida 0 y 48 pruebas aprobadas**. JaCoCo cubrió **726 de 1061 líneas (68,43 %)** frente al umbral de **60 %**. El resultado de Fase 2 (56,55 %) se conserva arriba. Evidencia local en `base/lab/target/fase3-mvn-verify.log` y `base/lab/target/site/jacoco/jacoco.xml`.

[InventoryServiceTest.java](../base/lab/src/test/java/com/logistpulse/lab/service/InventoryServiceTest.java) cubre aprobación y recepción única de compras, idempotencia del empaque y rollback de inventario, movimientos y Outbox ante una pieza no empacable. Conserva el aislamiento anterior de `TripServiceTest`. El diff de QA se limita a archivos de pruebas, con reglas, aserciones anteriores y umbral intactos.

La rama `fase-3/qa`, commit `7b5d63d`, se publicó en el [PR borrador #20](https://github.com/karinadahik/DSW_ProyectoFinal/pull/20) para comprobar CI sobre una copia limpia.

En GitHub, el job `build-test` repitió **48/48**, confirmó JaCoCo y terminó `BUILD SUCCESS`. El workflow completo quedó rojo por un fallo independiente de resolución de `aquasecurity/trivy-action@0.28.0` en el job de imagen. [Build y pruebas](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48615045788/job/149397465415) · [Job de imagen](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48615045788/job/149398251727)

## Correcciones finales de DevSecOps

- **Kong (`f1048a2`).** Un normalizador global previo a los controles conserva los IDs seguros y limpia los inválidos para que `correlation-id` genere el UUID. La configuración pasó `kong config parse`. El humo pasó **26/26** y la prueba dirigida comprobó 30 combinaciones en ambas familias de rutas para 200/401/403, más 33 respuestas 429 con UUID válido.
- **JDBC (`3a08027`).** Maven resolvió `org.postgresql:postgresql:42.7.12` en runtime. Es la primera versión corregida para CVE-2026-54291. Se reconstruyó la API y se validó su arranque con el Postgres local. [Aviso de seguridad](https://github.com/advisories/GHSA-j92g-9f8w-j867)
- **Pruebas de configuración.** Se analizaron 11 YAML de workflows, 60 referencias de acciones fijadas por SHA y siete definiciones de Dependabot. Pasaron las 12 pruebas de estructura de pipeline y las 12 del gateway.
- **ZAP pasivo.** Plan de Automation Framework con tres GET explícitos contra flota y agente, espera de análisis pasivo y reporte JSON. Salida 0. Señaló dos observaciones de una alerta baja de versión en la cabecera `Server`. Evidencia local en `zap-out/fase-final-zap-pasivo.json`. El escaneo activo ZAP queda pendiente. [Documentación del plan pasivo](https://www.zaproxy.org/docs/automate/automation-framework/)

Con la imagen reconstruida, la batería HTTP conjunta (DSM y gateway) aprobó **36/36** y el humo final **26/26**, salidas 0. Volvieron a pasar autenticación, permisos, correlación y recuperación; 429 en 40/60 solicitudes directas y 52/60 por Kong. Maven verify completo con todos los cambios aprobó **48/48** y conservó la puerta JaCoCo. Sus logs se guardaron en `base/lab/target/fase-final-verify.log` y `base/lab/target/fase-final-maven.log`.

En Actions, el build y JaCoCo aprobaron y CodeQL terminó en verde. Los fallos de Trivy en imágenes y el hallazgo Actuator de Semgrep quedan detallados junto con sus enlaces en la [auditoría](04-auditoria-pipeline.md).

## Última iteración técnica

- Maven aprobó las 48 pruebas y la comprobación JaCoCo tras la actualización de Spring Boot. Las imágenes parcheadas arrancaron localmente.
- DSM y gateway aprobaron **36/36** y seguridad-smoke **26/26**, incluidos 401, 403 y 429. ZAP pasivo completó su plan de tres peticiones y registró una alerta baja por la cabecera `Server`.
- Actuator respondió 404 para métricas, info y Prometheus en el puerto principal. `/readyz` respondió UP y Prometheus confirmó `up=1` en `api:8081` con 14 series de LOGISTPULSE. Véase la [auditoría del pipeline](04-auditoria-pipeline.md).
