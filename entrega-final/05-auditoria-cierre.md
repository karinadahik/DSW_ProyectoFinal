# LOGISTPULSE — Auditoría independiente de cierre

10 de diciembre de 2026 · `main` en `b4fdca3a04ecaa3f85a10f2240c5d2732bbf21fe` · Línea base `3745f676a25835965ff7be3e21ed2a85fdd9cd10`

El SHA local y el remoto coinciden. La línea base es ancestro del cierre y el commit de incompatibilidad `2a10cc5` quedó fuera de su historial. Este documento amplía la [auditoría anterior](04-auditoria-pipeline.md) con el estado observado en `main`. Las correcciones siguientes se proponen para revisión.

## 1. Fallos confirmados y corrección mínima

| Hallazgo | Evidencia y causa | Clasificación y acción |
|---|---|---|
| CI Lab, construcción de imagen | En `b4fdca3` pasó `build-test`, incluidas las 48 pruebas y JaCoCo. El job de imagen recibió HTTP 429 de Maven Central a las 15:37:04 de Ecuador al resolver el padre Spring Boot 4.1.3 en `dependency:go-offline` dentro del build Docker. El escaneo de imagen no se ejecutó. En `3745f67` el job Java fallaba antes por el aislamiento de AMR-02 y omitía la imagen. | **Corregir ahora.** Repetir el job fallido del mismo SHA es la primera comprobación. El mismo contexto Docker (sin cambios en `base/lab`) ya construyó y pasó Trivy en `df21590`. Si la repetición aprueba, sirve como evidencia de recuperación puntual. Para entregas diarias conviene conservar una capa remota BuildKit con dependencias y acotar los reintentos de 429. |
| CI BD, inicialización PostgreSQL | En `b4fdca3` aprobaron las 14 unitarias. PostgreSQL falló en `base/lakehouse/sql/04_agent.sql:66` a las 15:35:21 de Ecuador con rol `lp_reader` inexistente y salida 3 de `psql`. La línea base presentó el mismo error. SQL y Compose del lakehouse se mantuvieron, y el diff de CI BD solo fijó referencias de acciones. | **Corregir ahora.** Aplicar los dos grants existentes al esquema `agent` una vez que `99_grants.sql` haya creado `lp_reader`. Probar inicialización limpia y cuentas con permisos mínimos. Para una instalación existente, preparar una migración idempotente verificada y proteger sus datos. |

Fuentes de CI Lab. [Base](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609852329) · [Pruebas actuales](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48641617716/job/149492415709) · [Imagen actual](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48641617716/job/149493133177) · [Imagen verde en df21590](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48639770983/job/149486609141)

Fuentes de CI BD. [Base](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609849858) · [Ejecución actual](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48641617674) · [Job PostgreSQL](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48641617674/job/149492416379)

**Caché y reintento.** El caché Maven de `setup-java` de `build-test` y el repositorio Maven dentro del contenedor de construcción viven en entornos distintos. Para el build, reutilizar la capa de resolución con caché remoto BuildKit (`type=gha`, exportación de capas intermedias) y conservar caché fría como caso válido. Reintentar solo fallos transitorios identificados, hasta dos veces después del intento inicial, con espera creciente y `Retry-After` cuando exista. Un error de compilación, un artefacto inválido o un escaneo crítico debe seguir fallando. Mantener la construcción y el escaneo del digest resultante como puertas. [Caché de BuildKit en GitHub Actions](https://docs.docker.com/build/ci/github-actions/cache/)

**PostgreSQL.** El contenedor original `postgres:16-alpine` monta `sql/` en `docker-entrypoint-initdb.d`. En un PGDATA nuevo, los scripts se ejecutan en orden léxico. El runner usa `postgres:16` y aplica los SQL por orden con `ON_ERROR_STOP`. Los dos caminos llegan a `04_agent.sql` antes de `99_grants.sql`, donde se crea el lector. Por eso también hay riesgo en Docker desde cero. Los volúmenes reutilizados siguen otra ruta y no demuestran que la inicialización limpia funcione. Mantener la creación del rol en el script de roles y mover únicamente `GRANT USAGE ON SCHEMA agent` y `GRANT SELECT ON ALL TABLES IN SCHEMA agent` a continuación de esa creación. El fallo corta el bootstrap antes de seeds, controles Data Trust Gate y E2E de `lp_agent`; esos pasos no tienen evidencia de aprobación. Confirmar que `lp_reader` lee y carece de escritura, y que `lp_agent` conserva solamente sus permisos previstos. [Compose original](../base/lakehouse/docker-compose.yml) · [Workflow](../.github/workflows/ci-bd.yml)

### Contraste de controles con la línea base

- **Pruebas y cobertura.** Se conservó el mínimo JaCoCo de 60 %. `build-test` ejecutó 48 pruebas sin fallos, errores ni omisiones en el cierre. Se aisló H2 por método y se agregaron tres pruebas de inventario. `-DskipTests` sigue acotado al empaquetado Docker posterior al job de pruebas y a la captura de código para CodeQL. En DSM, el contrato HTTP E2E sigue siendo manual y se añadió un control explícito de scrape.
- **Análisis y dependencias.** Trivy conserva HIGH/CRITICAL corregibles, `ignore-unfixed` y salida bloqueante; el análisis de IaC y Spectral conservan su carácter informativo. Las acciones quedaron fijadas por SHA. SpotBugs conserva una excepción individual para `UNSAFE_HASH_EQUALS` en `ApiKeyRegistry.parse(String)`, donde se comparan los scopes públicos `read/write`. La autenticación compara hashes con `MessageDigest.isEqual`. La evidencia de rama previa confirma imagen y Trivy en verde, y el cierre de main mantiene pendiente su propio escaneo.
- **Runtime y liberación.** Kong mantiene autenticación, ACL y límites; la normalización corrige la correlación. El puerto de Actuator permanece interno y el E2E verifica el scrape sin publicar métricas en el puerto de la API. El contrato, la UI, el SQL del lakehouse y la lógica Python del agente no cambiaron en el rango. La API de GitHub informó `main` sin protección ni reglas efectivas y `staging` sin entorno accesible (404). Un job bloqueante puede marcar el workflow en rojo aunque no esté exigido al fusionar. Para producción también queda pendiente un rollback real, pues CD solo contiene un paso de ejemplo.

## 2. Indicadores de CI para dos pushes a main

Muestra reproducible mediante la API de Actions con `head_sha` exacto, `branch=main`, `event=push`. Incluye los nueve workflows completados por SHA, todos con intento 1. Excluye PR, Dependabot, ejecuciones manuales y programadas. DAST y CD quedan fuera de esta muestra por sus disparadores. Tiempo de pared aproximado desde `run_started_at` hasta `updated_at` de la ejecución completada. Los trabajos pueden correr en paralelo y la suma de tiempos no equivale a minutos de runner.

| Workflow | Base, estado y duración | Cierre, estado y duración |
|---|---:|---:|
| ci-agent | [Aprobó, 38 s](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609849564) | [Aprobó, 43 s](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48641618170) |
| ci-bd | [Falló, 21 s](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609849858) | [Falló, 25 s](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48641617674) |
| ci-contratos | [Aprobó, 42 s](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609849763) | [Aprobó, 28 s](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48641617653) |
| ci-deber-diseno | [Aprobó, 24 s](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609849816) | [Aprobó, 17 s](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48641617696) |
| ci-deber-dsm | [Aprobó, 12 s](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609849670) | [Aprobó, 27 s](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48641617615) |
| ci-deber-teoria | [Aprobó, 27 s](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609849710) | [Aprobó, 40 s](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48641617658) |
| ci-lab | [Falló, 47 s](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609852329) | [Falló, 130 s](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48641617716) |
| ci-seguridad-sast | [Falló, 59 s](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609849810) | [Aprobó, 68 s](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48641617649) |
| codeql | [Falló, 44 s](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609850620) | [Aprobó, 118 s](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48641617691) |

La proporción aprobada pasó de **5/9 (55,6 %)** a **7/9 (77,8 %)** y la fallida de **4/9 (44,4 %)** a **2/9 (22,2 %)**. La mediana subió de **38 a 40 s**. En conjunto, los pushes tardaron **59 y 130 s** entre el primer inicio y la última actualización. La base cortaba Lab y CodeQL antes de completar todo el trabajo, por lo que esos tiempos cortos tienen alcance distinto.

| Hito verificable | Detección y confirmación (Ecuador, UTC−05) | Tiempo observado |
|---|---|---|
| Aislamiento AMR-02 | Job base terminó fallido 12:55:26. Job de QA terminó verde 13:21:40 en `7b5d63d`, con 48 pruebas y JaCoCo. | 26 min 14 s entre fin de ambos jobs. Ese intervalo se refiere al bloque de pruebas. [QA](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48615045788/job/149397465415) |
| CodeQL Java | Java base terminó fallido 12:55:19 por autobuild. Java manual terminó verde 13:49:31 en `7b165e3`. Python también aprobó en esa ejecución. | 54 min 12 s entre fin de los jobs Java. [CodeQL corregido](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48620456428) |
| SAST | Workflow base concluyó fallido 12:55:37. Se observó SpotBugs verde en `7b165e3`, Trivy funcional pero con hallazgos en `1ec9efd`, y los jobs aplicables de SAST verdes a las 15:28:15 en `36f63e6`. | 2 h 32 min 38 s hasta el último job aplicable confirmado, en las corridas examinadas. [SAST reparado](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48640125837) |
| HTTP 429 actual | Ejecución iniciada 15:35:00; log de error 15:37:04; job finalizado 15:37:10. | 2 min 04 s hasta el error registrado. Sin confirmación de recuperación en el SHA auditado. |
| Rol faltante actual | Ejecución iniciada 15:35:00; log de error 15:35:21. La misma causa ya se registraba en la base a las 12:54:57. | 21 s hasta detectar el error en el flujo actual. Sin resolución en la muestra. |

Los tiempos de corrección son intervalos entre evidencias de CI, incluyen esperas y cambios intermedios y no representan esfuerzo activo ni recuperación de producción.

## 3. DORA y captura requerida

Se contrastaron los registros de despliegue de GitHub (`/deployments`, producción y staging devolvieron listas vacías) y el workflow CD (0 ejecuciones). El despliegue y la reversa siguen con pasos de ejemplo. No hay evidencia verificable de producción. Los cinco indicadores quedan **no medidos**. Registrar por servicio un ID de despliegue, entorno, digest y commits incluidos, marcas de inicio y disponibilidad real, incidente asociado, restauración y clasificación planificado/urgente. Esta distinción sigue las definiciones de DORA. [DORA](https://dora.dev/guides/dora-metrics/)

| Métrica | Fórmula y dato necesario | Meta piloto propuesta, no observada |
|---|---|---|
| Deployment Frequency | Despliegues efectivos en producción / periodo. Requiere el evento de llegada a producción y deduplicación por ID, con el resultado de salud registrado por separado. | Capacidad para al menos un despliegue por día hábil con cambio elegible, durante 30 días. |
| Change Lead Time | Mediana por cambio de `producción disponible − fecha de commit`. Requiere asociar cambios con la primera versión que los ejecuta en producción. | Mediana ≤ 1 día hábil en cambios elegibles. |
| Change Failure Rate | Despliegues que causaron degradación y exigieron intervención inmediata / total de despliegues productivos. Requiere inmovilizar la ventana y vincular incidentes, reversas y hotfixes. | ≤ 10 % tras formar una muestra suficiente. |
| Failed Deployment Recovery Time | Mediana de `servicio restaurado − inicio de la degradación atribuible al despliegue`. Requiere inicio, recuperación de SLO y vínculo al despliegue. | Mediana ≤ 60 min. Reportar el ensayo de staging por separado. |
| Deployment Rework Rate, complementario | Despliegues no planificados por incidentes de producción / total de despliegues productivos. Requiere clasificar el motivo y asociar el cambio a un incidente. | ≤ 10 %; informar numerador, denominador y periodo. |

## 4. Dictamen de cierre

- **Corregir ahora:** ordenar los grants de BD y obtener build más Trivy en el mismo SHA de cierre. Hacer un reintento diagnóstico y preparar endurecimiento acotado de dependencias si la cadencia diaria se aprueba.
- **Aceptar justificadamente para el laboratorio:** aviso bajo de versión en cabecera `Server` del ZAP pasivo, acotado al entorno de aula. La prueba pasiva y las comprobaciones HTTP respaldan ese alcance. El escaneo activo no forma parte de esa evidencia.
- **Condición pendiente para producción:** CI verificable en la versión candidata, protección de rama, aprobador individual autenticado, deduplicación y compatibilidad de eventos, modo degradado Redis ensayado y reversa comprobada en staging. Mantener estas condiciones junto con la [propuesta de velocidad y seguridad](06-analisis-estrategico-B.md).

El corte de auditoría anterior se limitó a ejecuciones ya realizadas. El seguimiento autorizado se documenta a continuación.

## Seguimiento en fix/cierre-ci

**CI Lab recuperado en el mismo SHA.** Se relanzó solo el job de imagen de `b4fdca3`. El segundo intento aprobó la construcción Docker y Trivy. El job duró **107 s** (16:21:29 a 16:23:16 de Ecuador), con recuperación confirmada **46 min 12 s** después del 429 registrado. La medición de primer intento queda intacta. Si se toma la conclusión más reciente de cada workflow de esa misma muestra, `main` queda en **8/9**. El reintento único recuperó la corrida, por lo que no se incorporaron cambios al Dockerfile ni al workflow de Lab. Caché y reintentos automáticos quedan como opción si el límite se repite. [Imagen y Trivy, intento 2](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48641617716/job/149523953002)

**CI BD.** El commit `d64c47b` mueve únicamente el comentario y los dos `GRANT` de `agent` a `99_grants.sql`, después de crear `lp_reader`. Docker PostgreSQL 16 con datos nuevos y el runner del PR completaron la inicialización. El PR aprobó unitarias y seed mínimo, pero el job PostgreSQL quedó rojo en `db_apply.sh`: el runner intenta ejecutarlo directamente y Git lo registra con modo `100644` (salida 126). `db_check.sh` también está en modo `100644`. [PR borrador](https://github.com/karinadahik/DSW_ProyectoFinal/pull/25) · [Job PostgreSQL](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48650838638/job/149525481876)

**Verificación local diferenciada.** Se invocó `db_apply.sh` con Bash y quedó expuesto un segundo bloqueo: `13_privilege_tests.sql` consulta `inv.stock_level` antes de que lo cree `14_inventory_chain.sql`. Solo en el contenedor de diagnóstico, se ejecutó `14 → 13 → 15` tras los scripts `10–12`. Pasaron **11/11** controles del Data Trust Gate, la comprobación de lectura sin escritura ni creación de objetos de `lp_reader`, los permisos acotados de `lp_agent` y `e2e_pg.py`. El Data Trust Gate y el E2E siguen omitidos en Actions. Para cerrar CI BD, queda por autorizar la invocación explícita con Bash o el modo ejecutable, y ordenar el test de privilegios después de crear sus tablas, conservando los controles.

El PR también expuso el fallo de Dependency Review porque el repositorio no tiene disponible el grafo de dependencias. Los demás jobs de SAST y CodeQL aprobaron. Habilitar o verificar Dependency Graph queda fuera de estas dos correcciones. [SAST del PR](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48650838595) · [CodeQL](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48650838650)

## Actualización 11 de diciembre

**CI BD cerrado.** El PR #26 hizo ejecutables `db_apply.sh` y `db_check.sh` y renombró las pruebas de privilegio a `16_privilege_tests.sql`, después de crear `inv`. En la rama de entrega, PostgreSQL 16 completa la inicialización, los scripts del deber, **11/11** controles del Data Trust Gate y el E2E del agente con mínimo privilegio. **Dependency Review** aprueba en los PR recientes (PR #29). La cobertura JaCoCo con el código final es **68,27 %** (725 de 1062 líneas); el 68,43 % citado arriba corresponde al commit auditado.

## Actualización 12 de diciembre: dependencias al día

Integramos los 17 PR de Dependabot en `entrega-final` y los probamos con el sistema levantado: Spring Boot 4.2.0,
JaCoCo 0.8.16, SpotBugs 4.10.5.0, Find Security Bugs 1.14.0, Python 3.13 en el agente y el lakehouse, pandas 3,
duckdb 2, scikit-learn 1.9, pyarrow 26, matplotlib 3.11 y las acciones `checkout` 7, `upload-artifact` 7,
`dependency-review` 5 y `docker/login` 4. Las pruebas encontraron cuatro fallas, corregidas en su origen:

| Falla | Causa | Corrección |
|---|---|---|
| El lab no compila con Spring Boot 4.2 | `spring-boot-starter-amqp` ya no trae `spring-rabbit` | `spring-boot-starter-rabbitmq` en `base/lab/pom.xml` |
| Prometheus no lee las métricas del lab (HTTP 500) | Prometheus 3.0 repite `escaping=allow-utf-8` en `Accept` y Spring 7.1 rechaza esa cabecera | `scrape_protocols` en `base/lab/infra/prometheus/prometheus.yml` |
| El lakehouse no arranca en una máquina nueva | MinIO retiró `minio/minio` y `minio/mc` de Docker Hub y Quay | `cgr.dev/chainguard/minio` (la misma versión comunitaria, con `mc`) |
| Trivy marca la imagen del agente (Python 3.13): `msgpack`, `setuptools` y `urllib3` vulnerables | Son copias empaquetadas dentro de `pip` | `base/agent/Dockerfile` desinstala `pip` tras instalar el agente; Trivy queda en 0 |

Las imágenes del lab usan Java 25 LTS para compilar y ejecutar; Dependabot proponía JDK 27 y Java 24, que no son LTS
(Java 24 ya no recibe parches). El CI sigue compilando y probando con Java 21, y ese bytecode corre en 25.

Resultado con todo integrado: `mvn verify` 49/49 y 73,29 % (con la prueba de métricas HTTP); SpotBugs sin hallazgos; agente 21, decisión 27 y consola 14
con Python 3.13; DSM 24 (5 en vivo); contratos 28; humo de seguridad 26/26; humo del lab OK; Prometheus lee el lab y
el agente; el lakehouse completa la carga (4.000 pedidos), el ETL (3.870 filas en el DW) y el ML (AUC 0,673).
**También corregido:** el panel «HTTP: peticiones/s por estado» de Grafana estaba vacío, porque Spring Boot solo mide
Spring MVC y la API usa Jersey. `HttpMetricsConfig` registra el `ServerHttpObservationFilter` de Spring sobre `/api/*`
(incluye los 401, 403 y 429) y `HttpMetricsConfigTest` lo comprueba. El agente usa por defecto el actuador de viajes
(`lp_dsm.actuator`), que ejecuta el robot aprobado; el anterior (`/dispatch`) dejaba elegir al lab.
