# Escenario B — Entrega diaria con controles de liberación

Documento de trabajo para el análisis estratégico de DSM. Corte de auditoría de LOGISTPULSE en `main`, commit `b4fdca3`. [Guía común](../docs/GUIA_EXPOSICION_Y_ANALISIS.md) · [Hoja de acciones DSM](../deberes/desarrollo-software/HOJA_DE_ACCIONES.md) · [Plantilla](../deberes/desarrollo-software/informe/PLANTILLA_ANALISIS.md)

## 1. La decisión

Reforzar el pipeline propio y preparar una **ventana diaria de promoción**. Cada cambio elegible puede llegar a staging sin espera manual, con un digest inmutable y evidencia de las puertas pertinentes. Producción requiere una decisión registrada por ventana, vinculada al cambio y al artefacto, y puede omitir la ventana si no hay cambios aptos. Mantener el agente en **autonomía nivel 1**. La persona que aprueba un despacho y la que autoriza una liberación cumplen funciones distintas.

El flujo actual protege el código con pruebas, cobertura, contratos y análisis de seguridad. La imagen del SHA de cierre y Trivy aprobaron al repetir el job. El bootstrap de PostgreSQL quedó verificado con el ajuste de grants en fix/cierre-ci. CI BD sigue bloqueado en la ejecución de scripts y el Data Trust Gate solo quedó aprobado localmente con el orden de diagnóstico. Antes de iniciar el piloto, recuperar el E2E de CI BD y la revisión de dependencias del PR, y demostrar aprobación, identidad y reversa en un entorno controlado. La frecuencia efectiva se medirá con eventos de producción. [Auditoría de cierre y DORA](05-auditoria-cierre.md)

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

| Riesgo y prioridad operativa | Responsable | Condición de liberación o mitigación |
|---|---|---|
| Cadena de suministro y bootstrap incompleto · alta | DevSecOps y DBA | Recuperar las puertas y conservar evidencia de una imagen escaneada y de inicialización con roles mínimos. |
| Inventario, despacho duplicado o deriva de eventos · alta | Dueños de flota/mensajería y DBA | Contrato productor–consumidor verificado, deduplicación persistente y reconciliación. Conservar rollback y compatibilidad de esquemas. La idempotencia HTTP del laboratorio cubre un alcance más estrecho. |
| Identidad de quien aprueba · alta | Seguridad de identidad y Operaciones | Vincular aprobador a un principal autenticado con permiso, guardar el registro y validar la segregación. `X-Approver` por sí solo no establece identidad productiva. |
| Redis degradado y saturación · alta | Operación de plataforma | Ensayar la política con más de una réplica y medir latencia, capacidad y reintentos. |
| Reversa y observabilidad insuficientes · alta | Responsable de liberación y Operaciones | Ensayar en staging la restauración del digest anterior y compatibilidad hacia atrás de datos. Medir salud, errores, latencia, métricas operativas y tiempo efectivo de recuperación. |
| Información de versión en cabecera · baja en laboratorio | Seguridad | Aceptación temporal en laboratorio aislado. Reevaluar antes de exponerlo y verificar el alcance del análisis dinámico. |

**Flujo de promoción propuesto.** Construir una vez, anotar SHA y digest, verificar procedencia y controles, promover el mismo artefacto a staging y ejecutar pruebas y ensayo de reversa. Un aprobador independiente autoriza producción con los riesgos y evidencia vigentes. Tras promover de forma gradual, vigilar salud, errores, latencia y fallidos de despacho. Ante regresión relevante, detener la promoción y restaurar el último digest estable conforme al procedimiento ensayado. Verificar salud técnica y operativa y reconciliar efectos persistentes antes de declarar recuperación. Una reversión de software no deshace un despacho ya ejecutado.

## 5. Recomendación y conexión con el Deber 3

El escenario normal de cadena simulada baja fallidos totales de **31,0 % a 1,7 %** y eleva el SLA a tiempo de **84,8 % a 99,7 %**. Reposición y packing ya aportan mejoras antes de cambiar despacho. En el escenario manual sin fallos de despacho, la última etapa sube fallidos de **1,2 % a 1,7 %**, coherente con el error residual de 0,5 % supuesto en el modelo. Validar el impacto con datos de operación, escenarios de carga y comparación frente a reglas deterministas. [Resultados de cadena](03-simulaciones.md#cadena-completa)

El nivel 2 ahorra **46 USD brutos mensuales** y **0,29 horas-persona diarias** adicionales en normal, con fallidos de despacho de **0,33 % a 0,50 %**. En flota reducida baja **2,1 puntos** el SLA corporativo. El ahorro incremental no justifica cambiar a nivel 2 con la evidencia actual. El Deber 3 ya recomendaba un único asistente de solo lectura, aprobación identificada, validación determinista, respaldo y auditoría. Se conserva el nivel 1 y se añade evidencia propia de despacho sobre atomicidad, idempotencia y comportamiento del pipeline. El objetivo de 35 % de reducción del tiempo manual del Deber 3 corresponde al piloto de reposición y requiere medición específica antes de trasladarse al despacho. [Simulación de autonomía](03-simulaciones.md#autonomía) · [Extracción del Deber 3](01-diagnostico.md#deber-3--hallazgos-para-la-reflexión) (págs. 5–6, 10, 13–17 del documento fuente)

**Siguientes 30 días, propuesta.** DevSecOps y DBA cierran la ejecución de scripts y el orden de las pruebas de privilegios en CI BD, y verifican disponibilidad de Dependency Review. El equipo registra recurrencia del 429 antes de invertir en caché y reintentos automáticos. Operación ensaya Redis y rollback por digest en staging. Despacho mide tiempo de aprobación, detección humana de errores y SLA por segmento. El equipo registra candidatos, tiempos y decisiones de promoción, y contrasta costo y riesgo frente al modelo. Evaluar nivel 2 únicamente si un piloto acotado con riesgos predefinidos demuestra valor incremental, trazabilidad, deduplicación y SLA corporativo dentro del umbral aprobado.

## Evidencia reutilizada y uso de IA

La demostración técnica de idempotencia y atomicidad está registrada en la validación del laboratorio. El cambio incompatible del contrato y los ensayos de seguridad se conservan en la auditoría previa. Este borrador reutilizó esas pruebas, las salidas de simulación y la extracción documentada del Deber 3 con asistencia de IA. Se cotejaron los números con las evidencias enlazadas. Las estimaciones financieras son ilustrativas y los indicadores productivos requieren datos operativos. [Validación técnica](02-validacion-tecnica.md) · [Auditoría del pipeline](04-auditoria-pipeline.md)
