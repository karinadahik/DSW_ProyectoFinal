# Reflexión: coherencia con el Deber 3

**Fuente:** *Smart Inventory, Deber 3*: recomendación para un piloto de reposición asistida (págs. 5–8, 10, 13–17). Extracción en el [diagnóstico](01-diagnostico.md#deber-3--hallazgos-para-la-reflexión).

## Qué se mantuvo y por qué

| Recomendación del Deber 3 | En LOGISTPULSE | Por qué se mantiene |
|---|---|---|
| **Autonomía nivel 1:** el asistente propone y una persona autorizada decide con su propia identidad | El agente de despacho queda en nivel 1; `/plan` no ejecuta y aprobar exige `X-Approver` de un solo uso | Con `make autonomia`, el nivel 2 ahorra apenas **46 USD/mes** y **0,29 horas-persona/día**, sube los fallidos de despacho de **0,33 % a 0,50 %** y baja **2,1 puntos** el SLA corporativo con flota reducida (simulación) |
| **Validador determinista** antes de que una propuesta llegue a la persona | El solver ordena las paradas y un validador comprueba certificado, batería y robot libre | Los errores raros y graves no están modelados; el validador es la defensa que no depende del modelo |
| **Respaldo por reglas** y comparación contra automatización determinista | El planificador por reglas es el modo por defecto; el modelo de lenguaje es opcional | El Deber 3 pedía priorizar la regla si daba valor comparable con menor costo |
| **Auditoría** de insumos, versiones y decisiones | Registro JSONL o Postgres de cada propuesta y decisión | La trazabilidad es condición para ampliar autonomía |
| **Adopción condicionada a un piloto acotado** | Plan de 30 días con métricas antes de evaluar el nivel 2 | Ninguna cifra de ahorro es real: todas vienen de simulación |

## Qué cambió y por qué

1. **De reposición a despacho.** El Deber 3 se centró en la reposición de inventario. Aquí la decisión es sobre despacho y entrega. Los indicadores pasan a ser despachos fallidos, SLA, costo y horas-persona, medidos en la cadena completa: al mejorar la reposición, los fallidos del despacho manual suben de **16,7 % a 22,0 %**, así que una etapa no se puede evaluar sola.
2. **La meta de 35 % menos tiempo manual no se traslada.** Era una estimación para reposición. Para despacho se medirá de nuevo en el piloto.
3. **De la literatura a la evidencia propia.** El Deber 3 sostenía sus controles con la revisión de literatura, sin ejecutar el agente. Aquí los controles están probados en el sistema: idempotencia **201 → 200** con la batería descontada una vez, **409** sin efectos parciales, **401/403/429** en el gateway y el CI rechazando un contrato incompatible. [POR CONFIRMAR CON EL PDF DEL DEBER 3: nombrar las fuentes de la revisión de literatura que sostenían el nivel 1 y señalar cuál de sus afirmaciones se confirma o se matiza con esta evidencia.]
4. **Selección del modelo.** El Deber 3 eligió provisionalmente un modelo de lenguaje por salidas estructuradas y versión identificable. En LOGISTPULSE la decisión no depende del modelo: el planificador por reglas cumple los indicadores simulados y el adaptador del modelo no está probado contra la API real.
5. **Nueva dimensión: la entrega segura.** La extracción del Deber 3 no trata el pipeline. Aquí es condición previa: no se deja actuar a un agente sobre un artefacto sin pruebas, escaneo, contrato verificado, aprobación de liberación y reversa ensayada.

## Condiciones para pasar al nivel 2

Evaluarlo solo con un piloto acotado que demuestre, con datos reales: valor incremental frente al planificador por reglas, SLA corporativo dentro del umbral aprobado, deduplicación en los consumidores de eventos, aprobador autenticado y trazabilidad completa de cada viaje sin aprobación humana.
