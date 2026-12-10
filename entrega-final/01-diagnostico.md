# LOGISTPULSE — Diagnóstico inicial de DSM

10 de diciembre de 2026 · Fase 1

## Requisitos y evaluación

Fuentes leídas: [guía común](../docs/GUIA_EXPOSICION_Y_ANALISIS.md), [README raíz](../README.md), [Makefile](../Makefile), [README de DSM](../deberes/desarrollo-software/README.md), [hoja de acciones](../deberes/desarrollo-software/HOJA_DE_ACCIONES.md) y [plantilla](../deberes/desarrollo-software/informe/PLANTILLA_ANALISIS.md).

- La actualización comunicada sustituye la exposición de 12 minutos por un **video de 5 minutos**. La guía base también prevé demostración técnica y defensa individual con factor 0–1. El tratamiento de la defensa bajo el formato actualizado queda por confirmar.
- Para demostrar dominio técnico, la rúbrica pide predecir y comprobar el efecto de cambiar un parámetro. En DSM, mostrar viaje atómico, repetición con la misma clave (201 → 200 y un solo descuento de batería), rechazo 409 sin efectos parciales y bloqueo de un cambio incompatible de contrato. Revisar Maven, CI, Outbox y deduplicación, puertas de calidad, seguridad, aprobación de despliegue y reversa.
- Análisis estratégico de hasta 4 páginas. Elegir un escenario DSM y formular una decisión con KPI, comparar al menos tres alternativas (incluidas continuidad y servicio externo), estimar costo/beneficio neto y DORA, etiquetar supuestos, asignar dueños y controles a los riesgos y vincular la autonomía con el Deber 3. Añadir declaración de uso de IA con verificación manual y límites.
- Nota de auditoría de entrega de hasta 1 página, con hallazgos de CI y decisión justificada de corregir, aceptar o excluir. La hoja pide defender las puertas obligatorias, la política ante caída de Redis y las condiciones para pasar de nivel 1 a 2.
- Rúbrica de 30 puntos: dominio técnico 7,5 · análisis estratégico 9 · riesgos y gobernanza 4,5 · conexión con Deber 3 3 · exposición 3 · preguntas 3.

## Entorno

| Comprobación | Evidencia observada |
|---|---|
| `git --version`, `git status --short --branch` | Git 2.56.1.windows.2. La copia extraída carece de metadatos Git y `git status` devuelve `not a git repository`. Sin evidencia local de Actions ni historial. |
| Java y Maven | El ejecutable directo del JDK confirmó Oracle Java 21.0.8. Con `JAVA_HOME` apuntando a ese JDK, `mvn -version` informó 3.9.14 y Java 21.0.8, precedido por `Access is denied` en el sandbox. La ejecución autorizada fuera del sandbox compiló y descargó dependencias de Maven Central. |
| Python | Los alias `python` y `python3` de WindowsApps no se pudieron ejecutar. El Python incluido con Codex funciona (3.12.14). Se instalaron pytest 9.2.0, PyYAML 6.0.4 y jsonschema 4.26.0 en el directorio temporal de usuario `logistpulse-dsm-20261210`, añadido a `PYTHONPATH` para los comandos. |
| Docker y Compose | Docker CLI 29.8.1 y Compose v5.5.1. `docker compose config --quiet` terminó correctamente. `docker info --format '{{.ServerVersion}}'` falló porque no existe el canal `dockerDesktopLinuxEngine`. |
| GNU Make | `make` no se reconoce en PowerShell. Se ejecutaron directamente las recetas equivalentes. |

## Pruebas y evidencias

| Comando y directorio | Resultado observado |
|---|---|
| `make test-dsm` desde raíz | Bloqueado por ausencia de Make. Alternativa desde `deberes/desarrollo-software`: `python -m pytest -q -rs` con el intérprete y dependencias indicados. Salida 0, **19 aprobadas, 5 omitidas** por `LAB_URL no definido`, 0 fallidas. |
| `make contratos` desde raíz | Bloqueado por ausencia de Make. Alternativa desde raíz: `python contracts/tools/validate_contracts.py`. Salida 0 y **`contratos OK`**. Valida archivos y compatibilidad con la línea base. |
| `mvn -B verify` desde `base/lab` | Salida 1, **BUILD FAILURE**. Compilaron 83 fuentes y 8 fuentes de prueba. Surefire ejecutó **45 pruebas, 44 aprobadas, 1 error, 0 omitidas**. No se alcanzó el control JaCoCo de 60 % de líneas. |
| `mvn -B "-Dtest=TripServiceTest#sameIdempotencyKeyReturnsTheSameTripWithoutNewEffects" test` desde `base/lab` | Salida 0, **1 aprobada** en aislamiento. Esta corrida sobrescribió el reporte individual de la clase en `target/surefire-reports`. El resultado completo anterior quedó registrado en la salida de Maven y en este diagnóstico. |

En la suite completa, `TripServiceTest.sameIdempotencyKeyReturnsTheSameTripWithoutNewEffects` falló en el **primer** despacho (línea 69) con `ApiException: Robot AMR-02 no está libre` en `TripTx.create:77`. La misma clase usa `AMR-02` en otra prueba (línea 129). El éxito aislado es consistente con interferencia de estado entre pruebas. Falta confirmar el mecanismo antes de corregirlo.

La revisión de código confirma que `DispatchEventPublisher.java:39` envía solo el ID a `orders.dispatched`, mientras AsyncAPI versiona el formato de los eventos e incluye `trip.created`. El resultado del validador corresponde a los archivos de contrato. Quedan pendientes observar el mensaje real en RabbitMQ e identificar consumidores efectivos. También quedan pendientes la prueba HTTP en vivo, la demostración en gateway y los informes de CI/DevSecOps. Las cifras de error residual y ahorros del laboratorio son supuestos de simulación.

## Deber 3 — Hallazgos para la reflexión

Fuente primaria: `Smart_Inventory_Deber_3_Karina_Dahik.pdf`, 19 páginas. Se leyó en Descargas, fuera de la copia extraída. La variante `(1)` tiene el mismo SHA-256. El Word con nombre parecido contiene la consigna.

- **Autonomía nivel 1.** Recomendar reposiciones con un único asistente, herramientas de solo lectura y propuesta estructurada. La persona autorizada conserva la decisión y aprueba con su propia identidad después de revalidar. El validador determinista comprueba restricciones, el respaldo opera solo con datos válidos y suficientes, y los demás casos se derivan a revisión. Auditoría de insumos, versiones y decisiones, con límites de ejecución. Aplicar esta separación de permisos al planificador y al actuador de despacho. (Págs. 5–6, 10, 13 y 17).
- **Arquitectura y selección de modelo.** Preferir código propio para el piloto por control y reutilización contextual de Java/Spring Boot. Mantener una regla determinista como referencia. GPT-5.4 mini fue una selección provisional por salidas estructuradas, herramientas y versión identificable. La elección queda condicionada a medir calidad, seguridad, latencia y costo total por análisis válido. (Págs. 7–8 y 17).
- **Adopción condicionada.** Autorizar solo un piloto acotado con fuentes validadas, presupuesto, pruebas y auditoría. Mantener a los analistas y medir tiempo liberado. Exigir al menos 35 % menos tiempo manual y valor incremental frente a la automatización determinista, priorizándola si ofrece valor comparable con menor costo. Si se incumplen umbrales o fallan controles críticos, ajustar o detener. El Deber 3 no ejecutó el agente y sus costos y umbrales son estimaciones de inventario. (Págs. 14–17).
- **Qué contrastar en LOGISTPULSE.** El cambio de reposición a despacho exige medir fallidos, SLA, costo y horas-persona con datos del dominio. La posible aprobación selectiva de nivel 2 requiere evidencia de atomicidad, idempotencia, trazabilidad y controles verificables antes de ampliar autonomía. Evaluar el valor incremental frente al planificador por reglas y documentar qué condiciones del piloto se sostienen con evidencia.

## Siguiente acción

Confirmar el aislamiento de `TripServiceTest`, corregir con autorización y repetir `mvn -B verify` completo conservando JaCoCo. Luego validar gateway y contrato HTTP con Docker disponible y recuperar los artefactos de Actions para la auditoría. En esta fase los cambios del proyecto se limitaron a este diagnóstico. Maven y pytest generaron sus artefactos locales.
