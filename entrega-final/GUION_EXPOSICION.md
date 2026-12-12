# Guion de la exposición · LOGISTPULSE, Escenario B

Parte 1

LOGISTPULSE despacha pedidos con robots de almacén, y la dirección quiere desplegar todos los días. Primero protegimos el despacho. El contrato de la API se define antes que el código, y el CI rechaza cualquier cambio que rompa a quien ya la usa: lo probamos agregando un parámetro obligatorio y el pipeline lo bloqueó. Un viaje es todo o nada: si el robot no tiene batería, el sistema responde 409 y no cambia nada. Y la misma clave nunca despacha dos veces: si el cliente reintenta, recibe el mismo viaje y la batería se descuenta una sola vez. El evento del viaje se guarda en la misma transacción, así nunca se pierde, aunque puede llegar repetido; por eso quien lo recibe debe descartar duplicados, y eso todavía falta.

Parte 2

Todo esto se ve funcionando en el video. La primera petición crea el viaje y la segunda, con la misma clave, devuelve el mismo, sin gastar más batería. El viaje sin batería suficiente responde 409 y deja todo igual. En la consola web, el agente propone un viaje con su recorrido y su costo, y no pasa nada hasta que una persona lo aprueba con su nombre; al aprobar, se crea un solo viaje y el robot hace el recorrido. El gateway responde 401 sin clave, 403 sin permiso y 429 cuando hay demasiadas peticiones. Y en GitHub, el CI pone en rojo el contrato incompatible y en verde los análisis de seguridad.

Parte 3

Para desplegar a diario construimos y auditamos el pipeline. Cada cambio pasa 48 pruebas con 68 % de cobertura, el validador de contratos y seis análisis de seguridad: SpotBugs, Semgrep, CodeQL, Bandit, pip-audit y Trivy, además de OWASP ZAP sobre el sistema levantado. Lo que encontraron lo corregimos: una vulnerabilidad alta en el driver de PostgreSQL, el identificador de petición de Kong, 61 acciones de GitHub sin versión fija y el CI de base de datos, que ahora pasa sus 11 controles.

Con eso comparamos tres opciones para desplegar a diario. Mantener el pipeline cuesta unas 1.800 unidades al mes, reforzarlo 1.280 y una plataforma externa 980 más su tarifa. Nuestra decisión: reforzar nuestro pipeline, con una ventana diaria en la que una persona aprueba pasar a producción, y dejar el agente en nivel 1, porque despachar solo le ahorra apenas 46 dólares al mes y sube los despachos fallidos.

El informe de tres páginas, las diapositivas, el video y el repositorio en GitHub con todas las auditorías, en la carpeta entrega-final, tienen el detalle. Gracias.

Parte 4

Ahora, lo que esto significa para el negocio. Medimos cuatro KPIs: despachos fallidos, cumplimiento del SLA, costo y horas-persona. El laboratorio de decisión simula veinte días de operación y mejora una etapa de la cadena a la vez. Con todo manual, fallan 31 de cada 100 pedidos y el SLA se cumple en 84,8 por ciento. Con reposición y packing, los fallidos bajan a 24,7 por ciento; al optimizar el despacho llegan a 1,7, con 99,7 por ciento de SLA, 83 dólares al día en lugar de 166 y 2,3 horas-persona en lugar de 5. Son simulaciones con supuestos explícitos; los registros reales de operación las confirmarían. Además, el sistema no depende de una sola máquina: la API, el agente, Postgres, Redis, RabbitMQ, Kong, Prometheus y Grafana se levantan con un solo comando en cualquier equipo con Docker, y el CI lo levanta dentro de GitHub para atacarlo con ZAP. Cada cliente tiene su propia clave con sus permisos, y las pruebas de contrato comprueban que las claves, los permisos y los límites de Kong coinciden con los del lab. Y en Grafana se ven en vivo los robots libres y en misión, los viajes, las repeticiones idempotentes y las propuestas del agente. Gracias.
