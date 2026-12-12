# Consola web de despacho (frontend)

Interfaz para operar el agente con **autonomía nivel 1**: el agente propone un viaje multi-parada y una persona lo aprueba o lo rechaza. Se adaptó del simulador **NestLink** (Hackathon InnoLabs Loja, reto Nestlé). Del original se reutilizaron el estilo, el canvas, el dibujo de vehículos y recorridos, los temas claro/oscuro y la estructura del panel y del bucle de animación. Los datos ya no son fijos: salen del lab o del fixture y del agente.

```
frontend/
├─ server.py          servidor stdlib: estáticos + /api/world + /api/path + proxy /agent/*
├─ static/            index.html · css/style.css · js/{api,render,main}.js
└─ tests/             pruebas con un agente REAL en modo fixture (make test-frontend)
```

## Uso

```bash
make agent-local      # terminal 1: agente en :8090 con datos de ejemplo
make frontend         # terminal 2: consola en http://localhost:8070
```

Con el stack de Docker (`make up` y `make up-agent`), la consola lee el lab vivo:

```bash
LP_MODE=lab LAB_URL=http://localhost:8080 LAB_API_KEY=lab-dev-viewer-key make frontend
```

La consola solo **lee** el lab, así que le basta la clave `viewer`. La clave con permiso de escritura la tiene el agente.

## Qué muestra
- El plano del lab: pasillo con costo 1, congestión con costo 5 y estanterías. También el muelle de origen, los pedidos (el tamaño indica la prioridad del cliente) y los robots con su batería.
- La propuesta del agente: robot, orden de paradas, costo frente a presupuesto de batería, algoritmo (óptimo o heurístico) y justificación. El recorrido se dibuja celda a celda con las mismas reglas de costo del solver; las pruebas comprueban que **el costo dibujado coincide con el de la propuesta**.
- Botones **Aprobar** y **Rechazar**. Exigen escribir un nombre, que se envía como `X-Approver`. Al ejecutarse, el robot recorre el viaje en el plano.
- El historial de decisiones. Al hacer clic en una fila se vuelve a dibujar esa propuesta.

## Decisiones de diseño
- **Mismo origen y sin CORS:** el navegador solo habla con `server.py`. Así no hay que tocar el agente ni el lab Java.
- **Proxy con lista blanca:** solo pasan `/health`, `/proposals`, `/plan` y `approve`/`reject`. `/metrics` y cualquier otra ruta reciben 404. La consola no puede ejecutar nada por su cuenta: aprobar sigue pasando por el agente, que valida la identidad y que cada aprobación se use una sola vez.
- **Estáticos en lista blanca:** al arrancar, el servidor lee `static/` una sola vez y solo sirve esos archivos, así la URL nunca arma una ruta del disco (CodeQL `py/path-injection`). Si cambias algo en `static/`, reinicia `make frontend`.
- Escucha solo en `127.0.0.1` (salvo que se defina `LP_BIND`). Envía CSP `script-src 'self'` y escapa todo el texto que viene de la API antes de insertarlo en el DOM.

## Limitaciones
- En modo fixture el actuador es *dry-run*: aprobar no cambia los datos, así que el agente vuelve a proponer el mismo viaje.
- En modo lab se probó contra el stack de Docker con el agente (`LP_EXECUTE=1`): proponer, aprobar y ver el recorrido. Para que se ejecute el viaje aprobado use `LP_ACTUATOR_PLUGIN=lp_dsm.actuator:build`; el actuador por defecto (`/dispatch`) deja que el lab elija el robot y puede no respetar la propuesta.
