# Deployment

Topología de despliegue de la arquitectura *service based* (ver [ADR 002](../docs/adrs/002-service-based-architecture.md)):

| Servicio    | Contiene              | Puerto | Imagen / Dockerfile             |
| ----------- | --------------------- | ------ | ------------------------------- |
| `api`       | Gateway HTTP (punto de entrada externo) | 8080   | `deployment/Dockerfile.api`     |
| `core`      | `CoreModule` (`bookings` + `catalog`) | 3000   | `deployment/Dockerfile.core`    |
| `transfers` | `transfers`           | 3100   | `deployment/Dockerfile.transfers` |

Cada servicio corre en **su propio contenedor/proceso independiente** (aislamiento de fallos/carga, R7/R8):

- `core` (módulos de negocio `bookings` y `catalog`, carpetas dentro de `modules/core/`) se compone en `@move/core` (`createCoreModule()`) y **sirve su propio HTTP** (`modules/core/src/server.ts`). No depende de `api`.
- `transfers` se levanta solo de la misma forma (`modules/transfers/src/server.ts`).
- `api` es el **único punto de entrada externo** de MOVE: un gateway HTTP que **consume a los demás servicios por red** (reenvía `/bookings` y `/catalog` a `core`, `/transfers` a `transfers`, configurados por `CORE_URL` / `TRANSFERS_URL`). No importa ningún servicio en tiempo de compilación; los llama por URL. `payments` y `telemetry` se sumarán al gateway a medida que se implementen.

`core` y `transfers` comparten una misma base de datos relacional (`BD1`). `payments` y `telemetry` quedan fuera de esta rama.

## Correr en local (sin Docker)

Desde la raíz del repo:

```bash
npm install
npm run build

npm run core:dev        # servicio core en http://localhost:3000
npm run transfers:dev   # servicio transfers en http://localhost:3100
npm run api:dev         # gateway api en http://localhost:8080 (consume core y transfers)
```

Health checks:

```bash
curl http://localhost:8080/health   # gateway
curl http://localhost:3000/health   # core
curl http://localhost:3100/health   # transfers
```

A través del gateway (reenvía a `core` / `transfers`):

```bash
curl "http://localhost:8080/catalog/categories"
curl "http://localhost:8080/transfers"
```

## Correr con Docker

```bash
docker compose -f deployment/docker-compose.yml up --build
```

## Comunicación entre servicios

La comunicación entre contenedores que necesite asincronía (por ejemplo auditoría o telemetría) se hará por **eventos**. El `EventBus` vive en `@move/shared` como puerto reutilizable, pero hoy no se usa para conectar `bookings` con `catalog`: ambos están dentro de `core` y se comunican in-process por puertos/adaptadores.

El `broker` y la base `BD1` están comentados en `docker-compose.yml` como paso siguiente. Ningún servicio debería leer las tablas internas de otro: cuando un dato cruce límites de servicio, tiene que hacerlo por evento o por un contrato explícito (propiedad de tablas por servicio, ADR 002).
