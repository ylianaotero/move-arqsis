# Deployment

Topología de despliegue de la arquitectura *service based* (ver [ADR 002](../docs/adrs/002-service-based-architecture.md)):

| Servicio    | Contiene              | Puerto | Imagen / Dockerfile             |
| ----------- | --------------------- | ------ | ------------------------------- |
| `api`       | Gateway HTTP (punto de entrada externo) | 8080   | `deployment/Dockerfile.api`     |
| `core`      | `CoreModule` (`bookings` + `catalog`) | 3000   | `deployment/Dockerfile.core`    |
| `transfers` | `transfers`           | 3100   | `deployment/Dockerfile.transfers` |
| `postgres`  | PostgreSQL compartida (`core` + `transfers`) | 5432   | imagen oficial `postgres:16-alpine` |
| `rabbitmq`  | Broker de eventos entre servicios | 5672 / 15672 (UI) | imagen oficial `rabbitmq:3-management-alpine` |
| `migrate`   | Migraciones SQL (one-shot) | —      | `deployment/Dockerfile.migrate` |

Cada servicio de aplicación corre en **su propio contenedor/proceso** (R7/R8). La persistencia relacional usa **PostgreSQL** ([ADR 005](../docs/adrs/005-almacenamiento-y-motores.md)): `core` y `transfers` reciben `DATABASE_URL` y comparten la instancia `postgres` con **schemas separados por servicio desplegable** (`core` para `bookings`+`catalog`, `transfers` — las tablas se crean en el Paso 2 de migraciones).

Al levantar con Docker, el servicio `migrate` corre **una vez**, aplica los `.sql` pendientes en `deployment/migrations/` y termina; `core` y `transfers` arrancan solo después (`depends_on: service_completed_successfully`).

Migraciones SQL (orden lexicográfico):

| Archivo | Contenido |
| ------- | --------- |
| `001_schemas.sql` | Schemas `core` y `transfers` |
| `002_bookings.sql` | `core.bookings`, `core.booking_goods` + índices F7/F8 |
| `003_catalog.sql` | `core.categories`, `core.category_rules`, `core.pre_registered_goods` |
| `004_seed_categories.sql` | 248 categorías del CSV de la cátedra |
| `005_transfers.sql` | `transfers.transfers` |

Para regenerar el seed tras cambiar el CSV: `npm run generate:categories-seed`.

- `core` (módulos de negocio `bookings` y `catalog`, carpetas dentro de `modules/core/`) se compone en `@move/core` (`createCoreModule()`) y **sirve su propio HTTP** (`modules/core/src/server.ts`). No depende de `api`.
- `transfers` se levanta solo de la misma forma (`modules/transfers/src/server.ts`).
- `api` es el **único punto de entrada externo** de MOVE: un gateway HTTP que **consume a los demás servicios por red** (reenvía `/bookings` y `/catalog` a `core`, `/transfers` a `transfers`). No importa ningún servicio en tiempo de compilación.

Los repositorios usan **Postgres** cuando `DATABASE_URL` está definida (`coreModule` / `transfersModule`); si no, **InMemory** (tests locales sin Docker).

**Tests de integración** — levantan un Postgres efímero en Docker (puerto **5433**, distinto del dev en 5432), corren migraciones y smoke tests contra los repos Postgres. Al terminar bajan el contenedor. Solo hace falta tener Docker corriendo:

```bash
npm run test:integration
npm run test   # unitarios (InMemory, sin Docker)
```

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

Postgres queda en `localhost:5432` (`move` / `move` / base `move`). Para correr migraciones en local (con Postgres levantado):

```bash
export DATABASE_URL=postgres://move:move@localhost:5432/move
npm run migrate:build && npm run migrate
```

## Comunicación entre servicios

El `EventBus` in-process en `core` notifica al operador en F4.1 (`bookings.requires_classification`, solo bus local) y maneja rechazos locales. Los eventos de dominio cruzan contenedores por **RabbitMQ** (`move.domain.events`, routing key = topic) cuando `RABBITMQ_URL` está definida; `transfers` consume `bookings.created`. La cola F19 se consulta con `GET /bookings?status=REQUIRES_MANUAL_CLASSIFICATION` (Postgres, no memoria).

Ningún servicio debería leer las tablas internas de otro: propiedad de schema por servicio desplegable (`core` vs `transfers`; ver ADR 002 y ADR 005).
