# LOGISTPULSE — Simulaciones de cadena y autonomía

10 de diciembre de 2026 · Fase 2 · Continuación del [diagnóstico](01-diagnostico.md).

## Reproducción

Desde la raíz en PowerShell, con Python 3.12.14 (intérprete incluido con Codex en esta sesión). Se ejecutó el equivalente de las dos recetas de Make.

```powershell
$lpPython = 'C:/Users/Karina/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe'
$env:PYTHONPATH = 'base/agent;base/decision_lab'
$env:PYTHONUTF8 = '1'
$env:PYTHONDONTWRITEBYTECODE = '1'
& $lpPython -m decision_lab.run --cadena
& $lpPython -m decision_lab.run --autonomia
```

Ambos procesos devolvieron código 0. Cada corrida usó 20 días simulados, semilla 1 y cuatro escenarios. La proyección mensual usa 22 días laborables. Los resultados son simulados y el ahorro es bruto. Faltan costos de implantación, capacitación y mantenimiento, además de calibración con datos operativos. [Archivo de supuestos](../base/decision_lab/decision_lab/assumptions.json).

## Cadena completa

Las etapas son acumulativas: manual, reposición por punto de pedido, packing optimizado y despacho optimizado. Las series muestran los cuatro valores observados en ese orden.

| Escenario | Fallidos totales (%) | SLA a tiempo (%) | Horas-persona/día | Costo diario (USD) | Ahorro mensual final frente al manual (USD) |
|---|---|---|---|---|---:|
| Normal | 31,0 → 25,2 → 24,7 → 1,7 | 84,8 → 96,0 → 96,3 → 99,7 | 5,0 → 5,7 → 3,8 → 2,3 | 166 → 156 → 145 → 83 | 1.811 |
| Pico | 37,8 → 32,1 → 27,9 → 1,2 | 78,1 → 85,2 → 88,2 → 99,6 | 10,1 → 11,3 → 7,5 → 4,0 | 359 → 343 → 302 → 137 | 4.894 |
| Flota reducida | 31,5 → 22,5 → 19,7 → 1,7 | 80,0 → 90,5 → 92,8 → 98,7 | 5,0 → 5,7 → 3,8 → 2,2 | 171 → 156 → 139 → 83 | 1.926 |
| Manual sin errores de despacho | 14,3 → 3,2 → 1,2 → 1,7 | 87,0 → 98,2 → 99,2 → 99,7 | 5,0 → 5,7 → 3,8 → 2,3 | 131 → 111 → 97 → 83 | 1.045 |

- En normal, la reposición reduce faltantes de 12,0 % a 0,2 % y aumenta la cobertura de 2,5 a 3,7 días. El modelo supone revisión manual cada cinco días, sesgo de pronóstico de −25 % y plazo de reposición de dos días.
- El packing reduce los errores observados en normal de 3,0 % a 1,0 % y cambia de 1,65 a 1,64 cajas por pedido. La configuración supone una tasa de error del 3 % manual y 0,5 % optimizada, además de menores tiempos por pedido y caja.
- El despacho optimizado reduce los fallidos de despacho de 23,5 % a 0,5 % en normal al comparar las dos últimas etapas. En el escenario manual sin errores, los fallidos totales suben de 1,2 % a 1,7 % al incorporar ese despacho. El modelo conserva un error residual configurado de 0,5 % en el sistema. Para validar el efecto, medir errores y retrabajo de despacho, faltantes, plazos de reposición y minutos reales de empaque.

## Autonomía

Nivel 1 aprueba todo viaje. Nivel 2 omite aprobación solo en viajes de hasta tres paradas, sin pedidos corporativos y con al menos 10 puntos de batería por encima de la reserva mínima tras el recorrido. El modelo asigna 20 minutos de espera y 3 minutos-persona a cada aprobación, que detecta el 50 % de los errores simulados.

| Escenario | Fallidos de despacho (%) | SLA a tiempo (%) | SLA corporativo (%) | Aprobaciones/día | Viajes sin aprobar en nivel 2 (%) | Horas-persona/día | Costo diario (USD) | Ahorro mensual adicional del nivel 2 (USD) |
|---|---|---|---|---|---:|---|---|---:|
| Normal | 0,33 → 0,50 | 99,7 → 99,7 | 98,6 → 98,6 | 13,6 → 7,7 | 43 | 1,13 → 0,84 | 30 → 28 | 46 |
| Pico | 0,25 → 0,25 | 98,2 → 98,6 | 93,1 → 93,8 | 16,0 → 12,4 | 23 | 1,33 → 1,16 | 44 → 42 | 48 |
| Flota reducida | 0,33 → 0,50 | 97,7 → 97,3 | 91,5 → 89,4 | 11,7 → 7,1 | 42 | 0,97 → 0,76 | 29 → 29 | 11 |
| Manual sin errores de despacho | 0,33 → 0,50 | 99,7 → 99,7 | 98,6 → 98,6 | 13,6 → 7,7 | 43 | 1,13 → 0,84 | 30 → 28 | 46 |

Las flechas comparan nivel 1 → nivel 2 con el mismo escenario y política de despacho. El ahorro adicional sale de restar el ahorro mensual de ambos niveles frente al manual. Los costos diarios aparecen redondeados en la salida. En normal, el sistema con nivel 1 ya reduce los fallidos de despacho de 19,17 % manual a 0,33 %. El nivel 2 aporta 0,29 horas-persona diarias y 46 USD brutos adicionales al mes en ese escenario. Con flota reducida baja 2,1 puntos el SLA corporativo. Para la reflexión del Deber 3, estas cifras respaldan conservar nivel 1 mientras se mide espera real de aprobación, detección humana de errores y SLA por segmento.
