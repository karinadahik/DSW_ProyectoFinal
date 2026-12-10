# LOGISTPULSE — Auditoría del pipeline

10 de diciembre de 2026 · Fase 3 · [Validación técnica](02-validacion-tecnica.md)

## Dictamen de alcance

Se auditó la línea base publicada y se reservaron ramas separadas para la corrección de pruebas y el experimento de contrato. Los hallazgos de la línea base conservan su validez histórica. La decisión de despliegue queda pendiente de resolver o aceptar expresamente los controles aplicables.

## Validación dinámica

Se ejecutó la prueba defensiva de comportamiento `security_smoke.py` contra el lab y Kong locales. El resultado reproducido fue **25/26**. Se verificaron autenticación, permisos, límite de tasa y recuperación. El único fallo observado fue el eco del identificador de correlación inválido en Kong. La fase de escaneo activo ZAP queda fuera de la evidencia de esta corrida.

Los DAST históricos de dos PR de Dependabot llegaron al stack saludable y fallaron en la fase 1 con el mismo **25/26 y código 1**. Los logs indican que se omitió ZAP y no se creó `zap-out`. Se conserva el comportamiento bloqueante del workflow. [DAST checkout](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48610082790/job/149379719979) · [DAST upload-artifact](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48610047882/job/149379595569)

## Ejecuciones reales sobre la línea base

| Ejecución | Clasificación y acción propuesta |
|---|---|
| [CI Lab](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609852329) | Fallo de aislamiento de pruebas confirmado por Surefire en `AMR-02`: 1 error en 45 casos. Se omitió la imagen y la ejecución no llegó a JaCoCo. Véase la nueva verificación de QA. |
| [CodeQL](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609850620) | Java autobuild no encontró un comando de compilación en la estructura actual; Python se canceló en la matriz. Configurar Java con build manual y `mvn -B -f base/lab/pom.xml -DskipTests compile` para extraer código, conservando `verify` como control separado. Python puede usar build-mode none y la matriz puede usar `fail-fast: false` para conservar resultados independientes. Esta ejecución no permite concluir sobre vulnerabilidades. |
| [SpotBugs, Semgrep y Trivy](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48609849810) | Ambos trabajos Trivy fallaron al resolver la referencia `aquasecurity/trivy-action@0.28.0` antes de escanear. Usar una referencia publicada y verificada, fijada por SHA, manteniendo los criterios de severidad y salida. Hallazgos SpotBugs y Semgrep detallados abajo. |

El endpoint autenticado de `staging` devolvió HTTP 404. No hay evidencia de revisores habilitados en ese entorno. No se lanzó CD.

## Experimento de incompatibilidad en GitHub

La rama `fase-3/contrato-incompatible` partió de `main`. El commit `2a10cc5` añadió el parámetro obligatorio `site` a `GET /api/robots` y conservó la línea base de contratos. El [PR borrador #19](https://github.com/karinadahik/DSW_ProyectoFinal/pull/19) activó CI. El paso de validación terminó con salida 1 y registró `ERROR compat: fleet-orders.v1.yaml GET /api/robots: parámetro nuevo REQUERIDO 'site'`. El lint informativo pasó. [Job de contratos](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48613553413/job/149392144187)

## Decisiones de seguridad

| Hallazgo verificado | Clasificación y decisión propuesta |
|---|---|
| SpotBugs `UNSAFE_HASH_EQUALS`, `ApiKeyRegistry:73` | Falso positivo justificado. Se comparan hashes SHA-256 de 32 bytes con `MessageDigest.isEqual` y se recorre el registro completo sin salida anticipada. Conservar la regla y registrar la justificación individual. |
| SpotBugs `CT_CONSTRUCTOR_THROW`, `InMemoryRateLimiter:21/27` | Advertencia por lanzar desde constructores de clase extensible. Confirmar uso de subclases y considerar declarar la clase final si no forma parte de una API extensible. Conservar las validaciones del constructor. |
| Semgrep, 61 acciones con referencias mutables | Riesgo de cadena de suministro. Fijar los SHA verificados de las acciones y conservar Dependabot para mantenerlos. |
| Semgrep, 7 avisos sobre cooldown | Endurecimiento de la política de dependencias. Definir ventanas por ecosistema y preservar el tratamiento prioritario de parches de seguridad. |
| Semgrep, exposición Actuator | `application.properties` expone métricas, información y detalle de salud. Mantener la observabilidad en red de administración y restringir el puerto directo en perfiles externos. Los endpoints sensibles `env` y `heapdump` quedan fuera de los endpoints expuestos por esta configuración. |
| CodeQL Python, `py/http-response-splitting` | La alerta corresponde al servidor HTTP falso en loopback de `contracts/tests/test_security_smoke.py:48`. Falso positivo para el alcance del runtime. Endurecer el fixture si se necesita resolver la alerta y conservar la regla global. |

Semgrep bloqueó el job con 69 resultados, analizados en el [SARIF publicado](https://github.com/karinadahik/DSW_ProyectoFinal/security/code-scanning/analyses/2367973141). Para Trivy, la referencia `v0.28.0` sí resolvió a `915b19bbe73b92a6cf82a1bc12b087c9a19a5fe2`. El cambio propuesto mantiene el análisis activo.

El [DAST del PR experimental](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48613553476) volvió a quedar en 25/26 por el mismo identificador. Mostró 41/60 respuestas 429 directas y 51/60 por Kong. La puerta de humo impidió avanzar a ZAP.

## Mensajería y gobernanza

- **Deriva confirmada.** En RabbitMQ local, `list_bindings` mostró la cola `orders.dispatched` con el exchange por defecto. `list_queues` mostró un consumidor activo, que coincide con el `FleetListener` que deserializa el ID numérico y lleva el pedido a `IN_TRANSIT`. El contrato versionado describe otros mensajes y canales, incluido `trip.created`. Una migración requiere conservar el consumidor actual y probar publicación, esquema y compatibilidad antes de retirar la cola anterior.
- **Outbox y duplicados.** El viaje y sus filas Outbox se guardan juntos. Publicación y marcado son operaciones distintas, de modo que un reintento puede duplicar la entrega. El envío no muestra confirmaciones del broker y varias réplicas pueden seleccionar las mismas filas. El listener no tiene clave de consumo y un duplicado sobre `IN_TRANSIT` genera una transición inválida. El despacho antiguo de un pedido publica tras el commit sin Outbox. Proponer confirmaciones, ID estable por evento y deduplicación transaccional por consumidor antes de usar eventos para cobros, KPI o acciones externas.
- **Protección y reversa.** `main` informó cero reglas efectivas. Proponer exigir revisión, comprobaciones bloqueantes y restricción de bypass. Staging carece de evidencia de revisores y el rollback actual es un mensaje de ejemplo. Para una futura liberación, exigir reversa ensayada al digest anterior, con health check y decisión humana. Nada de esto se desplegó en esta fase.

### Caída controlada de Redis

En el proyecto Compose local `logistpulse-fase2` se detuvo Redis y se restauró al final de cada prueba. El humo contra el servicio directo expiró al primer intento con el timeout de cliente de 10 s. Con una ventana de 70 s, el lab directo devolvió **200 en 60,09 s** con clave. El log confirmó `Redis command timed out` y activación del limitador local. Kong rechazó una petición sin clave con **401 en 0,06 s**. Redis volvió a responder `PONG`.

El respaldo local conserva disponibilidad eventual, con una latencia superior a los 15 s de lectura configurados para Kong. La ráfaga agregada podría multiplicarse por el número de réplicas, y esta prueba solo usó una. Proponer timeout de Redis acotado por el presupuesto de latencia, métricas de degradación y un límite conservador por réplica. La política para escrituras durante degradación requiere decisión operativa.

## Dependencia PostgreSQL confirmada

Trivy sí completó el análisis de la imagen en el [PR Dependabot #7](https://github.com/karinadahik/DSW_ProyectoFinal/pull/7), cuyo cambio de referencia permitió arrancar el escáner y cuyo POM coincide con la línea base. Encontró **CVE-2026-54291 (HIGH)** en `org.postgresql:postgresql 42.7.11`, resuelto por el BOM de Spring Boot 4.1.0. La corrección está disponible desde 42.7.12. Es una dependencia afectada confirmada. Su impacto depende de la configuración TLS y de autenticación, y no se probó explotación. Proponer actualizar JDBC y volver a ejecutar Maven y Trivy con su puerta original. [Aviso GHSA](https://github.com/advisories/GHSA-j92g-9f8w-j867) · [Análisis Trivy](https://api.github.com/repos/karinadahik/DSW_ProyectoFinal/code-scanning/analyses/2367826245)

En el fixture señalado por CodeQL, el identificador enviado a la respuesta ya se restringe por `fullmatch` a caracteres seguros y longitud acotada, o se sustituye por un UUID. Esto justifica la clasificación individual del aviso, además del aislamiento del fixture en loopback.


## Correlación en Kong

El código del plugin `correlation-id` en el contenedor Kong 3.8 solo genera un UUID si falta la cabecera o llega vacía. Con `echo_downstream: true`, el filtro de respuesta vuelve a escribir el valor capturado, incluso cuando el lab ya lo sustituyó. Una consulta local con la cabecera inválida confirmó HTTP 200 y el valor original. Es un fallo real de integridad de correlación, con impacto en la trazabilidad entre gateway y servicio.

Proponer un único normalizador global de Kong que se ejecute antes de autenticación y rate limiting. Validar con el mismo patrón y longitud que Jersey, conservar un valor válido y generar un UUID para valores inválidos o ausentes. Usar ese mismo valor para el upstream y para la respuesta del gateway, incluidos rechazos locales. Sustituir el eco actual para evitar dos dueños de la cabecera. Verificar 200, 401, 403 y 429, así como las dos familias de rutas. La corrección requiere aprobación y se evaluará en una rama aparte.

## Revalidación de la rama QA

El PR #20 confirmó en GitHub las 48 pruebas y JaCoCo. El job siguiente de imagen falló en preparación por la misma etiqueta Trivy inexistente. DSM aprobó; CodeQL y SAST volvieron a fallar. Se conserva el CI Lab completo en rojo aunque el job de pruebas esté en verde. [CI Lab](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48615045788) · [DSM](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48615045726) · [CodeQL](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48615045740) · [SAST](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48615045665)

El [DAST de QA](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48615045760/job/149397465532) también falló en la fase 1 y omitió la fase 2. Los dos PR quedaron en borrador. El remoto confirmó que `main` sigue en `3745f67`.

## Decisiones para aprobación

1. Aprobar la normalización de correlación en Kong antes del próximo ensayo y exigir resultados consistentes para IDs válidos, faltantes e inválidos.
2. Aprobar en una rama separada el parche JDBC, las correcciones de configuración y supply chain, y la repetición de los controles. Mantener bloqueada la liberación hasta disponer de cobertura, análisis y humo válidos.
3. Nombrar responsables para la política de Redis degradado y la migración de eventos. Conservar compatibilidad de la cola legacy y exigir deduplicación antes de activar efectos externos.
4. Definir revisores y comprobaciones obligatorias de `main` y `staging`. Aprobar por separado un ensayo de reversa por digest y criterios de salud, antes de cualquier despliegue.

## Condiciones de liberación

| Riesgo | Condición de liberación | Responsable propuesto |
|---|---|---|
| Redis degradado | Presupuesto de latencia coherente entre cliente, gateway y Redis. Probar una caída con varias réplicas y aprobar la política de escrituras durante la degradación. | Operación de plataforma |
| Deriva de eventos | Validar envelope, tipo, versión y ruta real ante el consumidor. Mantener la compatibilidad de `orders.dispatched` durante una migración. | Dueños de la API y de Flota |
| Duplicados y Outbox | Confirmar entrega y reintento, deduplicar de forma persistente por consumidor e ID de evento y probar que una segunda entrega no repite el efecto. | Dueños de mensajería y consumidores |
| Identidad del aprobador | Actualmente `X-Approver` es un texto aportado por el cliente, se exige que no esté vacío y se guarda como `decided_by`. La credencial de gateway controla acceso a la ruta pero el código no vincula el encabezado a un principal individual. Antes de autorizar operaciones reales, derivar la identidad de una credencial individual autenticada, comprobar permisos de aprobación y conservar la trazabilidad de la decisión. | Seguridad de identidad y responsable de despacho |
| Reversa | Demostrar restauración a un digest anterior en staging, incluidas compatibilidad de datos, comprobación de salud, autorizaciones y tiempo de recuperación. | Responsable de liberación |

## Tratamiento de la iteración final

| Bloque | Corrección aplicada y evidencia |
|---|---|
| Trivy y acciones | `d101f49` fijó Trivy v0.28.0 al SHA verificado `915b19bbe73b92a6cf82a1bc12b087c9a19a5fe2` y fijó las referencias restantes de Actions, conservando las puertas. [Referencia oficial de Trivy](https://api.github.com/repos/aquasecurity/trivy-action/commits/v0.28.0) |
| CodeQL | `d101f49` usa CodeQL v4 por SHA, build manual Java desde `base/lab/pom.xml`, Python sin build y matriz sin cancelación cruzada. Lab, SAST y CodeQL corren también al publicar la rama común. |
| SpotBugs | `7b165e3` declaró final el limitador en memoria, eliminando ambos avisos `CT_CONSTRUCTOR_THROW`. El primer reintento confirmó que `UNSAFE_HASH_EQUALS` apuntaba al método `parse`, a la comparación de scopes públicos, y todavía bloqueó la compilación. La exclusión se acotó al patrón, clase y método exactos. La comprobación posterior pasó y la regla sigue activa globalmente. |
| Semgrep | `d101f49` fijó referencias y configuró siete cooldowns de Dependabot de siete días para actualizaciones ordinarias. `7b165e3` ocultó detalles de salud sin retirar métricas. La exposición de métricas administrativas sigue siendo una condición de red para liberar fuera del laboratorio. |
| Correlación | `f1048a2` resolvió el eco inválido preservando autorización, permisos y límite de tasa. El humo volvió a comprobar 401, 403, 429 y correlación. |
| JDBC | `3a08027` fija 42.7.12. Maven verificó la versión efectiva y las pruebas. |

La primera verificación en GitHub del bloque Java (`7b165e3`) aprobó [Maven](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48620456621/job/149416969553), [CodeQL Java y Python](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48620456428) y SpotBugs. [SAST](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48620456447) redujo Semgrep de 69 hallazgos bloqueantes a uno. El SHA inicial de Trivy resolvió la acción principal, pero sus tres trabajos de Trivy fallaron antes de escanear por la dependencia transitiva `setup-trivy@v0.2.1`.

`1ec9efd` cambió solo las cuatro referencias de Trivy a la versión firmada e inmutable v0.36.0, SHA `ed142fd0673e97e23eac54620cfb913e5ce36c25`. Se verificaron en los repositorios de origen las firmas de la acción, `setup-trivy` y `actions/cache` que esta invoca por SHA. Las pruebas del pipeline volvieron a pasar 12/12. [Release oficial de Trivy](https://github.com/aquasecurity/trivy-action/releases/tag/v0.36.0)

### Resultado en Actions del código final

- [Lab, Maven y JaCoCo](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48621227508/job/149419738499) aprobaron. [Trivy de imagen Lab](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48621227508/job/149420171638) sí escaneó y bloqueó por 4 hallazgos HIGH de Ubuntu y 22 de bibliotecas (16 HIGH, 6 CRITICAL). CVE-2026-54291 ya no apareció en ese log.
- [CodeQL](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48621227368) aprobó Java y Python. [SAST](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48621227467) aprobó SpotBugs, Bandit, pip-audit y Trivy del repositorio. La imagen del agente quedó bloqueada por 9 hallazgos HIGH de Debian.
- El único hallazgo Semgrep restante es la exposición Actuator de `info,metrics,prometheus` en `application.properties:25`, confirmado por SARIF. Mantener la observabilidad interna tiene justificación operativa. Para liberar, aislar la interfaz de administración y volver a verificar el control. La regla permanece bloqueante. [Job Semgrep](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48621227467/job/149419739025) · [SARIF](https://api.github.com/repos/karinadahik/DSW_ProyectoFinal/code-scanning/analyses/2368313885)

Los hallazgos de imágenes y la fase activa de ZAP permanecen pendientes. Esta iteración no actualizó indiscriminadamente imágenes o dependencias ajenas a JDBC. Se recomienda conservar detenida la liberación hasta tratar hallazgos críticos y cumplir las condiciones de la tabla. La rama `main` conserva la línea base.

## Última iteración técnica

| Causa raíz en Trivy | Evidencia anterior | Corrección aplicada |
|---|---|---|
| Paquetes Ubuntu en la imagen Java | 4 HIGH de glibc | Se actualizaron los paquetes instalados desde los repositorios de la misma distribución. En el contenedor, `libc-bin` quedó en `2.43-2ubuntu2.8`. |
| Bibliotecas Java gestionadas por el BOM | 22 hallazgos (16 HIGH y 6 CRITICAL) en Jackson 2/3, RabbitMQ AMQP, Netty y Tomcat | Spring Boot 4.1.3 conserva la línea 4.1 y resuelve Jackson 2.21.8/3.1.8, AMQP 5.37.1, Netty 4.2.20.Final y Tomcat 11.0.27. Se conservó JDBC 42.7.12. [BOM de Maven Central](https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.1.3/spring-boot-dependencies-4.1.3.pom) |
| Paquetes Debian en la imagen del agente | 9 HIGH, asociados a glibc, OpenSSL y zstd | Conserva Python 3.12. Se comprobaron `libc-bin` 2.41-12+deb13u6, OpenSSL 3.5.10-1~deb13u1 y `libzstd1` 1.5.7+dfsg-1+deb13u1 en ejecución. |

**Actuator.** En Compose solo se exponen `health,prometheus` dentro de la red compartida en el puerto de gestión 8081, sin publicación al host. `/readyz` conserva la comprobación de disponibilidad, base de datos y disco en el puerto principal. Los puertos host de Prometheus y Grafana escuchan en loopback. Se verificaron 404 para métricas, info y Prometheus en el puerto 8080, `up=1` para `api:8081` y 14 series `logistpulse_*`. El código de la consola se mantuvo. En Compose, los enlaces directos a Actuator quedan fuera del acceso público y las métricas se consultan en Prometheus o Grafana desde localhost.

El SARIF de la primera revisión de este bloque confirmó que desapareció el hallazgo Actuator. Mostró un aviso por canalizar curl a Python para leer JSON en el E2E. Se cambió a archivo temporal y se conservó la aserción de scrape. [SARIF del primer intento](https://api.github.com/repos/karinadahik/DSW_ProyectoFinal/code-scanning/analyses/2369153536)

**Aceptación acotada al laboratorio.** ZAP pasivo volvió a señalar una alerta baja por información de versión en la cabecera `Server` (dos respuestas). Se conserva como riesgo conocido de la demostración y debe reevaluarse antes de exponer el entorno. ZAP activo sigue sin ejecución. El informe pasivo se guardó localmente en `zap-out/ultima-zap-pasivo.json`.

Se comprobó por ascendencia que la rama común incluye `7b5d63d` (QA) y `b4dd771` (DevSecOps y evidencias), y excluye `2a10cc5` (contrato incompatible). Las condiciones previas de liberación para Redis, deriva, deduplicación, identidad del aprobador y reversa siguen aplicando.

### Resultado de CI y dictamen

- Trivy de ambas imágenes aprobó con los filtros HIGH/CRITICAL y las puertas originales. Maven repitió 48/48 y JaCoCo aprobó en el runner. [CI Lab](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48639770983) · [Trivy del agente](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48640125837/job/149487086896)
- Semgrep informó **0 hallazgos**. SpotBugs, Bandit, pip-audit y Trivy del repositorio también aprobaron. La revisión de dependencias se activa por PR. [SAST](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48640125837)
- CodeQL aprobó ambos lenguajes. [CodeQL](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48640125834)

El [E2E de DSM](https://github.com/karinadahik/DSW_ProyectoFinal/actions/runs/48640124991) aprobó el arranque, el scrape interno, el smoke y el contrato HTTP. La recomendación es someter la rama a revisión humana para integración en main. La liberación sigue sujeta a las condiciones operativas documentadas y a completar ZAP activo.
