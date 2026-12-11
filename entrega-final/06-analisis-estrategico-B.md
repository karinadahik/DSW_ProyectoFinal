# Análisis estratégico · Escenario B: velocidad frente a seguridad

**Desarrollo de Software Moderno · Proyecto final LOGISTPULSE** · Equipo: ______ · Integrantes: ______ · Corte de evidencia: `main` en `b4fdca3` más las correcciones de CI de los PR #25 y #26.

**Pregunta del escenario.** La dirección pide desplegar a diario. ¿Qué puertas se conservan, cuáles se automatizan y cuáles cuestan demasiado?

## 1. La decisión

Reforzar el pipeline propio y preparar una **ventana diaria de promoción**. Cada cambio elegible puede llegar a staging sin espera manual, con un digest inmutable y evidencia de las puertas pertinentes. Producción requiere una decisión registrada por ventana, vinculada al cambio y al artefacto, y puede omitir la ventana si no hay cambios aptos. Mantener el agente en **autonomía nivel 1**. La persona que aprueba un despacho y la que autoriza una liberación cumplen funciones distintas.

El flujo actual protege el código con pruebas, cobertura, contratos y análisis de seguridad. La imagen del SHA de cierre y Trivy aprobaron al repetir el job. CI BD quedó en verde en el PR #26: inicialización de PostgreSQL, scripts del deber, **11/11** controles del Data Trust Gate y E2E del agente con mínimo privilegio. Falta fusionarlo en `main`. La revisión de dependencias del PR sigue roja porque el repositorio no tiene activado el grafo de dependencias, un ajuste que solo puede hacer su administradora. Antes de iniciar el piloto: `main` en verde, revisión de dependencias activa y aprobación, identidad y reversa demostradas en un entorno controlado. La frecuencia efectiva se medirá con eventos de producción. [Auditoría de cierre y DORA](05-auditoria-cierre.md)

## 2. Alternativas

| Alternativa | Costo y tiempo de entrega | Seguridad y riesgo | Mantenimiento y dependencia tecnológica |
|---|---|---|---|
| **A. Mantener el pipeline actual** | Sin costo incremental de implantación. Las esperas y los reintentos manuales limitan la previsibilidad diaria. | Conserva los análisis existentes. Mantiene la exposición a fallos de resolución, bootstrap y evidencia de reversa incompleta. | Operación por el equipo actual. Dependencia de runners, Maven Central y registros OCI, con archivos de definición accesibles en el repositorio. |
| **B. Reforzar el pipeline propio** | Inversión acotada en reproducibilidad, caché, automatización y ensayo. Menos coordinación por cambio si el piloto valida la hipótesis. | Mantiene las puertas, liga evidencia y aprobación a un digest y permite detener una promoción con una señal degradada. El equipo asume la configuración y respuesta a incidentes. | Mayor responsabilidad interna. Se pueden exportar pruebas, informes y el flujo de reversa. Sigue la dependencia del proveedor de runners; la caché reduce la exposición a fallos transitorios del registro. |
| **C. Contratar una plataforma externa** | Costos de evaluación, integración, migración, salida y tarifa por verificar. La entrega podría acelerarse tras integrar identidad, repositorios y registros. | Exigir pruebas equivalentes, logs exportables, evidencia por digest, residencia de datos, SLA y ensayo de reversa. Riesgos en accesos delegados, caída del proveedor y pérdida de portabilidad. | Menor carga de herramientas gestionadas, con responsabilidad interna sobre políticas y aplicaciones. Dependencia contractual, técnica y operativa mayor. |

Criterios de decisión para el piloto: costo mensual total, tiempo transcurrido y activo de una promoción, cobertura y trazabilidad de controles, horas de mantenimiento, fallos y su impacto, y portabilidad de evidencias y rollback. Exigir paridad de seguridad y reversibilidad antes de comparar precio o velocidad.

## 3. Costos, beneficios y supuestos

Modelo de comparación ilustrativo en **unidades monetarias (UM)**. **SUPUESTOS**, sin salarios, tarifas o probabilidades observadas: 20 cambios candidatos por mes, 40 UM por hora interna, 500 UM de impacto por incidente de liberación y probabilidades ilustrativas por candidato de 10 % para A y 4 % para B/C. El costo de incidente excluye las horas de coordinación ya contabilizadas y los beneficios simulados de operación logística. `F` es la cotización mensual pendiente de una plataforma con controles equivalentes. Los costos amortizados incluyen configuración y capacitación en B e integración y reserva de salida en C. Si hay cargos de CI externos, deben entrar en `F` o añadirse explícitamente.

`Costo mensual = 20 × horas activas por cambio × 40 + horas mensuales de mantenimiento × 40 + implantación amortizada + CI incremental + tarifa + 20 × probabilidad de incidente × 500`.

| Componente mensual (SUPUESTO) | A actual | B reforzado | C externa |
|---|---:|---:|---:|
| Coordinación por cambio (horas) | 0,75 | 0,35 | 0,25 |
| Mantenimiento (horas) | 5 | 9 | 7 |
| Implantación amortizada (UM) | 0 | 200 | 100 |
| CI incremental (UM) | 0 | 40 | Incluido en F |
| Impacto esperado de incidentes (UM) | 1.000 | 400 | 400 |
| **Costo total (UM)** | **1.800** | **1.280** | **980 + F** |
| **Beneficio neto frente a A (UM)** | **0** | **520** | **820 − F** |

B cuesta 80 UM más que A antes de incidentes. Con estos supuestos, exige reducir su probabilidad por candidato en **0,8 puntos porcentuales** para llegar al equilibrio. Si no reduce incidentes, su costo total sube a 1.880 UM y pierde frente a A. C gana frente a B solo con `F < 300 UM` y paridad de riesgo y seguridad en este ejemplo. El dato que podría invertir la decisión es la reducción observada de incidentes, seguida de las horas reales de operación y una cotización que incluya migración, soporte y salida. Medir los costos comunes de CI e infraestructura por separado, incluidos minutos de runner y almacenamiento, e incorporarlos si difieren entre opciones.

**Logística simulada.** Los **1.811 USD/mes** del escenario normal, y **4.894 USD/mes** en pico, son ahorros operativos brutos simulados al combinar cambios de inventario, packing y despacho. No se suman al beneficio del pipeline. El valor incremental atribuible al pipeline se estima con lead time, horas de coordinación/retrabajo y costo de incidentes de liberación bajo políticas logísticas comparables. Los indicadores CI de la auditoría sirven como señales de ingeniería. Su relación con producción se medirá mediante eventos de despliegue y recuperación. [Simulaciones](03-simulaciones.md) · [Auditoría DORA](05-auditoria-cierre.md)

## 4. Controles, gobernanza y riesgos

| Tipo | Control | Automatización e intervención |
|---|---|---|
| **Obligatorio en PR y para promocionar** | Revisión por dueño, ramas protegidas y pruebas unitarias e integración aplicables. JaCoCo **60 %** de líneas en Java, compatibilidad de contratos, inicialización y pruebas E2E de BD para rutas afectadas. | Ejecutar automáticamente y publicar logs por SHA. Una falla o configuración inválida impide promoción. La clasificación de un fallo ambiental habilita un reintento auditado, sin borrar el intento previo. |
| **Obligatorio para el artefacto** | Construcción reproducible, Trivy de imagen, dependencias y secretos, SAST/CodeQL y E2E de seguridad y compatibilidad aplicables en staging. Mantener la política vigente de HIGH/CRITICAL corregibles y distinguir fallos de herramienta de hallazgos. | Automático. Un escaneo omitido o fallido deja la evidencia incompleta. Un falso positivo requiere validación individual, evidencia y revisión de Seguridad. |
| **Informativo** | Tendencias de latencia, duración de CI y variación de cobertura por encima de la puerta, con Spectral y el análisis de IaC de Trivy como señales informativas conforme a la política vigente. | Recopilación automática. El dueño revisa tendencias y eleva regresiones sostenidas a tareas con plazo. |
| **Programado** | Reescaneo de artefactos publicados y dependencias, prueba dinámica autorizada y ensayo de reversa; ejercicio de Redis, auditoría de roles y revisión de excepciones. | Programar jobs y alertas. Seguridad y Operaciones analizan los resultados. Un hallazgo que incumpla la política de promoción o comporte un incidente bloquea la siguiente promoción hasta resolverlo. |
| **Humano** | Aprobación de producción por responsable autorizado e independiente, aceptación de riesgos acotada y decisión de emergencia. | Identidad individual autenticada, separación de permisos y registro de cambio, digest, resultado de verificaciones y responsable. Las tareas repetibles se automatizan; el riesgo operativo se decide de forma explícita. |

**Política propuesta ante Redis degradado.** Declarar degradación cuando expire la dependencia o fallen sus sondas. Acotar el tiempo de Redis por debajo del presupuesto de Kong y alertar a Operación. Permitir lecturas autenticadas bajo un límite local conservador por réplica y capacidad agregada explícita. Mantener autorización y auditoría. Bloquear escrituras automáticas con efectos, pausar nuevos despachos y devolver un error de indisponibilidad y orientación de reintento. Las excepciones operativas pasan por un canal humano autorizado que revalida capacidad, datos e idempotencia. Retomar escrituras después de comprobar recuperación sostenida de Redis, capacidad y reconciliación de operaciones pendientes. El experimento local observó fallback en **60,09 s**, por encima de los **15 s** configurados en Kong. El comportamiento de múltiples réplicas y la política propuesta deben probarse antes de producción. [Evidencia de Redis](04-auditoria-pipeline.md#caída-controlada-de-redis)

| Riesgo · prioridad | Dueño | Control existente | Condición de liberación | Qué NO se verificó |
|---|---|---|---|---|
| Doble despacho por reintento · alta | Dueños de flota y DBA | `Idempotency-Key` y `UNIQUE` en `trips`; viaje atómico | Deduplicación persistente también en consumidores de eventos y reconciliación | La idempotencia de los consumidores de `order.dispatched`; solo se probó la del endpoint HTTP |
| Contrato incompatible rompe a un consumidor · alta | Dueño de contratos | `validate_contracts.py`, `ci-contratos` y línea base (el PR #19 lo bloqueó) | Versión nueva (`v2`) para todo cambio incompatible | Consumidores reales; la línea base es una copia local |
| Deriva de eventos frente al contrato · alta | Dueños de mensajería | AsyncAPI y JSON Schema versionados | Prueba productor–consumidor del mensaje real | `DispatchEventPublisher` envía solo el ID; el mensaje nunca se observó en RabbitMQ |
| Cadena de suministro · alta | DevSecOps | Trivy, SpotBugs, Semgrep, CodeQL, acciones fijadas por SHA | `main` verde y evidencia del digest escaneado | Dependency Review sin activar; escaneo activo de ZAP no ejecutado |
| Identidad de quien aprueba · alta | Seguridad y Operaciones | `X-Approver` obligatorio y de un solo uso | Aprobador vinculado a un principal autenticado con permiso | `X-Approver` es texto sin autenticar: el gateway autentica clientes, no personas |
| Redis degradado y saturación · alta | Operación de plataforma | Límite en memoria como respaldo | Política ensayada con más de una réplica | Comportamiento con varias réplicas; el fallback tardó 60,09 s frente a 15 s configurados |
| Reversa y observabilidad · alta | Responsable de liberación | Paso de ejemplo en `cd.yml` | Restaurar el digest anterior en staging y medir recuperación | Ningún despliegue ni reversa real; los DORA no están medidos |
| Versión en cabecera `Server` · baja | Seguridad | ZAP pasivo | Aceptada solo en el laboratorio aislado | Alcance del análisis dinámico activo |

**Flujo de promoción propuesto.** Construir una vez, anotar SHA y digest, verificar procedencia y controles, promover el mismo artefacto a staging y ejecutar pruebas y ensayo de reversa. Un aprobador independiente autoriza producción con los riesgos y evidencia vigentes. Tras promover de forma gradual, vigilar salud, errores, latencia y fallidos de despacho. Ante regresión relevante, detener la promoción y restaurar el último digest estable conforme al procedimiento ensayado. Verificar salud técnica y operativa y reconciliar efectos persistentes antes de declarar recuperación. Una reversión de software no deshace un despacho ya ejecutado.

## 5. Recomendación y conexión con el Deber 3

El escenario normal de cadena simulada baja fallidos totales de **31,0 % a 1,7 %** y eleva el SLA a tiempo de **84,8 % a 99,7 %**. Reposición y packing ya aportan mejoras antes de cambiar despacho. En el escenario manual sin fallos de despacho, la última etapa sube fallidos de **1,2 % a 1,7 %**, coherente con el error residual de 0,5 % supuesto en el modelo. Validar el impacto con datos de operación, escenarios de carga y comparación frente a reglas deterministas. [Resultados de cadena](03-simulaciones.md#cadena-completa)

El nivel 2 ahorra **46 USD brutos mensuales** y **0,29 horas-persona diarias** adicionales en normal, con fallidos de despacho de **0,33 % a 0,50 %**. En flota reducida baja **2,1 puntos** el SLA corporativo. El ahorro incremental no justifica cambiar a nivel 2 con la evidencia actual. El Deber 3 ya recomendaba un único asistente de solo lectura, aprobación identificada, validación determinista, respaldo y auditoría. Se conserva el nivel 1 y se añade evidencia propia de despacho sobre atomicidad, idempotencia y comportamiento del pipeline. El objetivo de 35 % de reducción del tiempo manual del Deber 3 corresponde al piloto de reposición y requiere medición específica antes de trasladarse al despacho. [Simulación de autonomía](03-simulaciones.md#autonomía) · [Extracción del Deber 3](01-diagnostico.md#deber-3--hallazgos-para-la-reflexión) (págs. 5–6, 10, 13–17 del documento fuente)

**Siguientes 30 días, propuesta.** Se fusionan los PR #25 y #26 para dejar `main` en verde, y la administradora del repositorio activa el grafo de dependencias para la revisión de dependencias. El equipo registra recurrencia del 429 antes de invertir en caché y reintentos automáticos. Operación ensaya Redis y rollback por digest en staging. Despacho mide tiempo de aprobación, detección humana de errores y SLA por segmento. El equipo registra candidatos, tiempos y decisiones de promoción, y contrasta costo y riesgo frente al modelo. Evaluar nivel 2 únicamente si un piloto acotado con riesgos predefinidos demuestra valor incremental, trazabilidad, deduplicación y SLA corporativo dentro del umbral aprobado.

Reflexión completa sobre el Deber 3 en la página anexa. [Reflexión](08-reflexion-deber-3.md)

## Evidencia de la demostración

Grabada en video contra el stack local (lab, Kong y Postgres en Docker), desde datos limpios. La [validación técnica](02-validacion-tecnica.md) del 10 de diciembre obtuvo el mismo comportamiento con otros pedidos y costos.

| Prueba | Predicho | Observado |
|---|---|---|
| `POST /api/v1/trips` dos veces con la misma `Idempotency-Key` | 201 y luego 200; batería descontada una vez | **201 → 200**, mismo viaje (ID 1); AMR-02 de 90 % a 70 % una sola vez (costo 20); un viaje con la clave y un evento Outbox |
| Viaje sin batería suficiente (AMR-05, dos pedidos) | 409 sin efectos parciales | **409** (costo 36 con 15 % y reserva 20 %); AMR-05 conservó 15 %; pedidos en `CREATED`; ningún viaje ni evento Outbox nuevo |
| `security_smoke.py` contra Kong y el servicio | 401, 403, 429 y `X-Request-Id` válido | 401 sin clave, 403 con clave de lectura, 429 en ráfaga; humo **26/26** |
| Cambio incompatible de OpenAPI (PR #19) | CI lo rechaza | Check `contratos` en rojo |
| `mvn -B verify` | Verde con JaCoCo ≥ 60 % | **48/48**, cobertura de líneas **68,43 %** |

## Declaración de uso de IA

Usamos Codex y Claude para ejecutar y auditar las pruebas, el CI y las simulaciones, corregir los fallos de CI y redactar borradores de este informe, la nota de auditoría y las diapositivas. Verificamos a mano las cifras contra las salidas de `make cadena` y `make autonomia`, los resultados HTTP contra la API y Postgres, y el estado del CI en la pestaña Actions. No verificamos el adaptador del modelo de lenguaje contra la API real, el escaneo activo de ZAP, un despliegue o una reversa reales, ni los costos y probabilidades marcados como SUPUESTO. Cada integrante puede explicar y defender lo entregado.
