# Deployment

Topología de despliegue de la arquitectura *service based* (ver [ADR 002](../docs/adrs/002-service-based-architecture.md)):

| Servicio    | Contiene              | Puerto | Imagen / Dockerfile             |
| ----------- | --------------------- | ------ | ------------------------------- |
| `core`      | `CoreModule` (`bookings` + `catalog`) | 3000   | `deployment/Dockerfile.core`    |
| `transfers` | `transfers`           | 3100   | `deployment/Dockerfile.transfers` |

`core` levanta `modules/core/src/server.ts`, que compone internamente `bookings` y `catalog` como una sola unidad desplegable usando `createCoreModule()`. La fachada HTTP sigue viviendo en `modules/api`, pero el proceso desplegable ya no arranca desde ahí. `core` y `transfers` corren en contenedores separados (aislamiento de fallos/carga a nivel de proceso, R7/R8) y comparten una misma base de datos relacional (`BD1`). `payments` y `telemetry` quedan fuera de esta rama.

## Correr en local (sin Docker)

Desde la raíz del repo:

```bash
npm install
npm run build

npm run core:dev        # servicio core en http://localhost:3000
npm run transfers:dev   # servicio transfers en http://localhost:3100
```

Health checks:

```bash
curl http://localhost:3000/health
curl http://localhost:3100/health
```

## Correr con Docker

```bash
docker compose -f deployment/docker-compose.yml up --build
```

## Comunicación entre servicios

La comunicación entre contenedores es por **eventos** (el `EventBus` vive en `@move/shared`). Hoy el adapter es **in-memory**, así que la entrega de eventos entre procesos todavía no está cableada: el `broker` y la base `BD1` están comentados en `docker-compose.yml` como paso siguiente. Cuando se habiliten:

- `core` publica `bookings.created` en el broker.
- `transfers` lo consume (`createTransfersModule({ eventSubscriber })`) y abre el traslado correspondiente.

Ningún servicio lee las tablas del otro: lo que necesita llega por evento (propiedad de tablas por servicio, ADR 002).
