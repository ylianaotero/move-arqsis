# Deployment

Topología de despliegue de la arquitectura *service based* (ver [ADR 002](../docs/adrs/002-service-based-architecture.md)):

| Servicio    | Contiene              | Puerto (host) | Red Compose | Imagen / Dockerfile             |
| ----------- | --------------------- | ------------- | ----------- | ------------------------------- |
| `api`       | Gateway HTTP (punto de entrada externo) | **8080** (único publicado) | `edge` + `internal` | `deployment/Dockerfile.api`     |
| `core`      | `CoreModule` (`bookings` + `catalog`) | — (solo interno) | `internal` | `deployment/Dockerfile.core`    |
| `transfers` | `transfers`           | — | `internal` | `deployment/Dockerfile.transfers` |
| `telemetry` | GPS + alertas (F14–F16) | — | `internal` | `deployment/Dockerfile.telemetry` |
| `postgres-telemetry` | PostgreSQL dedicado telemetry | — | `internal` | imagen oficial `postgres:16-alpine` |
| `postgres`  | PostgreSQL compartida (`core` + `transfers`) | — | `internal` | imagen oficial `postgres:16-alpine` |
| `rabbitmq`  | Broker de eventos entre servicios | — | `internal` | imagen oficial `rabbitmq:3-management-alpine` |
| `redis`     | Caché de catálogo y preregistros (R2/R1) | — | `internal` | imagen oficial `redis:7-alpine` |
| `migrate`   | Migraciones SQL `move` (one-shot) | — | `internal` | `deployment/Dockerfile.migrate` |
| `migrate-telemetry` | Migraciones SQL `move_telemetry` (one-shot) | — | `internal` | `deployment/Dockerfile.migrate-telemetry` |
| `gps-simulator` | Cliente simulado GPS (F14 demo) | — | `edge` (solo `api`) | `deployment/Dockerfile.gps-simulator` |
| `ollama` / `ollama-pull` | Modelo local para clasificación `llm` (R10); perfil Compose `llm` | — | `internal` | imagen oficial `ollama/ollama` |
| `prometheus` | Scrape y persistencia de métricas (R4) | **9090** | `edge` + `internal` | imagen oficial `prom/prometheus` |
| `grafana` | Dashboard MOVE Observability (R4) | **3001** | `edge` + `internal` | imagen oficial `grafana/grafana` |

Cada servicio de aplicación corre en **su propio contenedor/proceso** (R7/R8). La persistencia relacional usa **PostgreSQL** ([ADR 005](../docs/adrs/005-almacenamiento-y-motores.md)): `core` y `transfers` reciben `DATABASE_URL` y comparten la instancia `postgres` con **schemas separados por servicio desplegable** (`core` para `bookings`+`catalog`, `transfers` — las tablas se crean en el Paso 2 de migraciones).

Al levantar con Docker, **`migrate`** y **`migrate-telemetry`** son contenedores **efímeros** (una BD cada uno): corren una vez, aplican `.sql` pendientes, terminan con **exit 0** y **no se reinician** (`restart: "no"`). `core` y `transfers` esperan a `migrate`; `telemetry` espera a `migrate-telemetry` (`depends_on: service_completed_successfully`).

Migraciones SQL (orden lexicográfico):

| Archivo | Contenido |
| ------- | --------- |
| `001_schemas.sql` | Schemas `core` y `transfers` |
| `002_bookings.sql` | `core.bookings`, `core.booking_goods` + índices F7/F8 |
| `003_catalog.sql` | `core.categories`, `core.category_rules`, `core.pre_registered_goods` |
| `004_seed_categories.sql` | 248 categorías del CSV de la cátedra |
| `005_transfers.sql` | `transfers.transfers` |
| `006_bookings_status_index.sql` | Índice F19 `(status, created_at DESC)` en `core.bookings`(R2) |
| `006_vehicles.sql` | Tabla `transfers.vehicles` (F10) |
| `007_bookings_created_at_index.sql` | Índice listado global `(created_at DESC, id DESC)` en `core.bookings` (R2) |
| `007_transfer_assignment.sql` | Campos F12 en `transfers.transfers` (`vehicle_id`, `driver_id`, snapshot booking, índice de agenda por vehículo) |
| `008_transfer_started_at.sql` | Columna `started_at` (F13) |
| `009_driver_schedule_index.sql` | Índice de agenda por conductor (F12/F13) |
| `010_transfer_completed_at.sql` | Columna `completed_at` (F17) |
| `014_category_rules_vehicle.sql` | Reglas F8: `requires_refrigeration`, `allowed_vehicle_types` |
| `015_transfer_categories.sql` | Snapshot `categories` en transfers (desde `bookings.created`) |
| `016_booking_assigned_resources.sql` | Proyección F7 de `transfers.assigned` en `core.bookings` (`assigned_transfer_id`, `assigned_vehicle_id`, `assigned_driver_id`, `assigned_at`) |
| `017_booking_geo_and_cost.sql` | F5: coordenadas en `core.bookings` (`origin_*`, `destination_*`) y columna `cost` |
| `018_transfer_route_coordinates.sql` | Coordenadas de ruta en transfers |
| `019_user_owned_preregistration.sql` | F3: `pre_registered_goods.company_id` → `user_id`; rutas `/catalog/users/:userId/goods`; drop `bookings.company_id` |

Para regenerar el seed tras cambiar el CSV: `npm run generate:categories-seed`.

- `core` (módulos de negocio `bookings` y `catalog`, carpetas dentro de `modules/core/`) se compone en `@move/core` (`createCoreModule()`) y **sirve su propio HTTP** (`modules/core/src/server.ts`). No depende de `api`.
- `transfers` se levanta solo de la misma forma (`modules/transfers/src/server.ts`).
- `api` es el **único punto de entrada externo** de MOVE: un gateway HTTP que **consume a los demás servicios por red** (reenvía `/bookings` y `/catalog` a `core`, `/transfers` a `transfers`). No importa ningún servicio en tiempo de compilación.

### Redes Docker (seguridad)

Compose define dos redes:

| Red | `internal` | Quién vive ahí |
| --- | ---------- | -------------- |
| **`edge`** | no | `api` (cara pública), `gps-simulator` (cliente simulado) |
| **`internal`** | sí | `core`, `transfers`, `telemetry`, Postgres, Redis, RabbitMQ, Ollama |

Solo **`api` publica el puerto `8080`** al host. Los demás servicios no son alcanzables desde la máquina host ni desde internet; `api` los consume por DNS interno (`http://core:3000`, etc.). `gps-simulator` está en `edge` (no en `internal`): modela un cliente externo y solo llama a `http://api:8080` — no accede directo a `core`/`transfers`/`telemetry`.

Para depurar Postgres/RabbitMQ desde el host: `docker compose exec postgres psql -U move -d move` (o el contenedor correspondiente).

### Observabilidad (R4)

Cada servicio expone métricas Prometheus en `GET /metrics` (implementación en `@move/shared/infrastructure/observability`). Las métricas en RAM del proceso son volátiles; **Prometheus** las scrapea cada 15 s y las persiste en el volumen `prometheus-data`.

| URL (host) | Uso |
| ---------- | --- |
| http://localhost:8080/metrics | Métricas del gateway (único servicio de app publicado además de payments) |
| http://localhost:9090 | UI de Prometheus (targets, consultas PromQL) |
| http://localhost:3001 | Grafana — usuario `move` / contraseña `move`. Tras login abre el dashboard **MOVE Observability (R4)** (o menú **Dashboards → MOVE**). |

**Si Prometheus o Grafana “se ven vacíos”**

- **Prometheus (`9090`)** no muestra gráficos en la portada. Ir a **Status → Targets** (los 5 servicios deben estar **UP**) o a la pestaña **Graph**, escribir `up` o `http_requests_total` y pulsar **Execute**.
- **Grafana (`3001`)** la home por defecto no es el dashboard. Ir a **Dashboards → MOVE → MOVE Observability (R4)**. El primer panel debe mostrar 5 targets **UP**; los de `rate(...)` solo tienen curva si hubo tráfico HTTP reciente (healthchecks de Docker ya generan algo en “HTTP requests acumulados”).
- Para generar datos de negocio: `npm run test:postman`, `npm run demo:reserva` o `npm run demo:gps` contra `localhost:8080`.

Archivos de configuración:

- `deployment/observability/prometheus.yml` — targets `api`, `core`, `transfers`, `telemetry`, `payments`
- `deployment/observability/grafana/` — provisioning de datasource y dashboard

Ver [ADR 007](../docs/adrs/007-observabilidad-prometheus-grafana.md).

**Arranque y RabbitMQ:** `core`, `transfers` y `telemetry` esperan `rabbitmq` healthy (puerto AMQP 5672 escuchando) y reconectan con backoff (`RABBITMQ_CONNECT_RETRIES` / `RABBITMQ_CONNECT_DELAY_MS`). `api` arranca cuando los tres servicios reportan `/health` OK. Si corrés Newman justo después de `up`, el stack puede tardar ~1–2 min en quedar listo.

Los repositorios usan **Postgres** cuando `DATABASE_URL` está definida (`coreModule` / `transfersModule`); si no, **InMemory** (tests locales sin Docker).

### Pool de conexiones (bulkhead R2)

Cada servicio que usa `BD1` crea su propio pool vía `createPgPool` (`@move/shared/infrastructure`). Variables opcionales:

| Variable | Default | Descripción |
| -------- | ------- | ----------- |
| `PG_POOL_MAX` | `10` | Máximo de conexiones simultáneas del proceso |
| `PG_POOL_IDLE_TIMEOUT_MS` | `30000` | Cierra conexiones idle |
| `PG_POOL_CONNECTION_TIMEOUT_MS` | `5000` | Timeout al obtener conexión del pool |

En Docker Compose: `core` usa `PG_POOL_MAX=10`, `transfers` usa `5` — así un pico en un servicio no agota todas las conexiones de Postgres para el otro (ADR 002 / ADR 005).

### Caché Redis (catálogo / preregistros)

Cuando `REDIS_URL` está definida, `core` usa `CachedCatalogReader` en lecturas calientes de catálogo (Redis → Postgres). Las escrituras van directo a Postgres; tras mutar, el reader invalida las keys afectadas.

| Dato cacheado | Quién lee | Invalidación |
| ------------- | --------- | ------------ |
| Categorías MOVE | `ManageCategories`, validaciones, router | create/update/delete categoría |
| Reglas F8 | `ManageCategoryRules` | upsert/delete regla |
| Preregistros por `userId` | F3 listado, F4.2 `findPreRegisteredGood` | CRUD preregistro |

**No se cachean:** vehículos (F10), listados de reservas, traslados.

| Variable | Default | Descripción |
| -------- | ------- | ----------- |
| `REDIS_URL` | — | Si no está, sin caché (Postgres directo) |
| `REDIS_CACHE_TTL_SECONDS` | `3600` | TTL de entradas en segundos |

Los listados de **reservas** no se cachean (invalidación costosa; paginación + índices cubren R2).

### Clasificación F4.1 / R10 (estrategias en Docker)

`core` usa `Dockerfile.core` sobre **Debian bookworm** (glibc) para que `@xenova/transformers` funcione con la estrategia `semantic`. La estrategia se elige con `MOVE_INDIVIDUAL_CLASSIFICATION_STRATEGY` (`keyword` | `semantic` | `llm`). Si no se define en Compose, aplica el default del código: **`semantic`**.

| Estrategia | `COMPOSE_PROFILES` | Cómo levantar | Notas |
| ---------- | ------------------ | ------------- | ----- |
| `keyword` | (vacío) | `docker compose -f deployment/docker-compose.yml up --build` | Sin ML ni Ollama; arranque más liviano |
| `semantic` | (vacío) | Igual; opcional `MOVE_INDIVIDUAL_CLASSIFICATION_STRATEGY=semantic` | Primera clasificación descarga el modelo ONNX (~cientos de MB) |
| `llm` | `llm` | `COMPOSE_PROFILES=llm MOVE_INDIVIDUAL_CLASSIFICATION_STRATEGY=llm docker compose -f deployment/docker-compose.yml up --build` | Levanta `ollama` + `ollama-pull` (modelo `llama3.2:1b`); `core` usa `OLLAMA_BASE_URL=http://ollama:11434` |

Variables opcionales en el servicio `core`:

| Variable | Default en Docker / código | Descripción |
| -------- | -------------------------- | ----------- |
| `MOVE_INDIVIDUAL_CLASSIFICATION_STRATEGY` | `keyword` en `deployment/.env` | Estrategia del pipeline F4.1 (elegida por benchmark R10) |
| `OLLAMA_BASE_URL` | `http://ollama:11434` | Solo aplica con estrategia `llm` |
| `OLLAMA_MODEL` | `llama3.2:1b` | Modelo servido por Ollama |

Comparación de métricas R10: `npm run bench:r10:classify` (~30 casos etiquetados en `scripts/classification-benchmark-cases.ts`; `--verbose` lista todos; requiere Ollama en `11434` para estrategia `llm`).

Ver [ADR 003](../docs/adrs/003-pipes-filters-strategy-clasificacion.md).

**Tests de integración** — levantan Postgres efímero en Docker:
- **5434** → `move_test` (schemas `core` + `transfers`)
- **5435** → `move_telemetry_test` (schema `telemetry`)

Corren migraciones BD1 + telemetry, smoke tests Postgres de bookings, catalog, transfers y telemetry, y bajan los contenedores. Requiere Docker:

```bash
npm run test:integration
```

Variables opcionales: `TEST_DATABASE_URL`, `TEST_TELEMETRY_DATABASE_URL`.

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
docker compose -f deployment/docker-compose.yml up --build -d
```

Desde el host solo queda expuesto el gateway en **`http://localhost:8080`**. Postgres, Redis, RabbitMQ y los servicios de aplicación viven en la red `internal` (sin puertos publicados). Acceso a BD/broker: `docker compose exec <servicio> ...`.

### Simulador GPS

Sube con el stack (`gps-simulator`, red `edge`). Descubre traslados `in_progress` vía gateway (`GET /transfers`, JWT operador con `MOVE_AUTH_PASSWORD` de `modules/api/.env`) y publica posiciones cada 10 s con `POST /telemetry/gps` (sin auth, F14). Con `MOVEMENT_MODE=route` (default) avanza origen → destino usando las coordenadas expuestas por `GET /transfers` (~500 m cada tick). Si el traslado no tiene coords, cae a drift aleatorio en Montevideo. Sin traslados activos, los logs muestran `idle`.

Ocasionalmente (~4 % por tick, configurable) el simulador **se queda quieto ~6 min** en el mismo punto para disparar la alerta F15 de detención prolongada (`TELEMETRY_STOP_MINUTES` en telemetry es 5 por defecto). Variables opcionales: `GPS_PROLONGED_STOP_PROBABILITY`, `GPS_PROLONGED_STOP_MINUTES`, `GPS_PROLONGED_STOP_COOLDOWN_TICKS` (ver logs `prolonged stop started`).

```bash
docker compose -f deployment/docker-compose.yml up --build -d
docker compose -f deployment/docker-compose.yml logs -f gps-simulator
```

Alternativa en el host: `npm run demo:gps` (misma lógica, `BASE_URL=http://localhost:8080`, `MOVE_AUTH_PASSWORD` en el entorno).

**Flujo manual (Postman):** carpeta **Telemetry** en `docs/postman/MOVE API.postman_collection.json`. Guion: zona (F9) → vehículo con `gpsDeviceId` → reserva → F12 assign → F13 start → ver GPS/alertas (o esperar el simulador del compose).

Para correr migraciones en local (con Postgres levantado):

```bash
export DATABASE_URL=postgres://move:move@localhost:5432/move
npm run migrate:build && npm run migrate
```

### Verificar RabbitMQ (smoke E2E)

Con el stack levantado, una reserva auto-clasificada debe generar un traslado en `transfers` vía el evento `bookings.created`:

```bash
curl -X POST http://localhost:8080/bookings \
  -H 'Content-Type: application/json' \
  -d '{
    "customerId": "smoke-1",
    "origin": "Centro",
    "destination": "Pocitos",
    "date": "2027-06-01T12:00:00.000Z",
    "goods": [{ "description": "un monitor" }]
  }'

curl http://localhost:8080/transfers
```

Respuesta esperada en `/transfers`: un objeto con `transfers` conteniendo al menos un registro con `status: "REQUESTED"` y el `bookingId` de la reserva creada.

En la UI de Rabbit podés inspeccionar el exchange `move.domain.events` y la cola `move.transfers` (acceso vía `docker compose exec rabbitmq` o publicando `15672` en un override local).

## Comunicación entre servicios

**HTTP síncrono:** el gateway `api` reenvía requests del cliente a `core`, `transfers` o `telemetry` (`/telemetry/gps`, `/telemetry/alerts`).

**Eventos F18:** cuando telemetry detecta una alerta (F15), publica `telemetry.alert.triggered`; transfers actualiza su proyección local `projected_active_alerts` y enriquece `GET /transfers?active=true` sin llamar a telemetry por HTTP.

**Eventos asíncronos (cross-container)** cuando `RABBITMQ_URL` está definida. Detalle de la separación telemetry ↔ transfers e integración: [ADR 006](../docs/adrs/006-telemetry-y-transfers.md).

| Evento | Productor | Consumidor | Uso |
| -------- | --------- | ---------- | --- |
| `bookings.created` | `core` | `transfers` | Crear traslado (F12) |
| `transfers.started`, `transfers.completed`, `transfers.zone.*`, `transfers.vehicle.upserted` | `transfers` | `telemetry` | Proyección F14–F16 |
| `telemetry.alert.triggered`, `telemetry.alert.resolved` | `telemetry` | `transfers` | Proyección F18 (`projected_active_alerts`) |
| `transfers.completed` | `transfers` | `transfers` | Limpiar alertas proyectadas al finalizar traslado |

| Elemento | Valor |
| -------- | ----- |
| Exchange | `move.domain.events` (topic, durable) |
| Routing key | topic del evento (ej. `bookings.created`) |
| Colas | `move.transfers`, `move.telemetry` (cada servicio suscribe los topics que necesita) |

`core` y `transfers`/`telemetry` publican con `RabbitMqEventPublisher`; los consumidores usan `RabbitMqEventSubscriber`.

**Eventos locales (solo in-process en `core`):** `bookings.requires_classification` (notificación al operador en F4.1) y `bookings.rejected` (correo al cliente) usan `InMemoryEventBus` y **no** salen por Rabbit — así un fallo del broker no bloquea F4.1 ni F19 (R7).

La cola F19 se consulta con `GET /bookings?status=REQUIRES_MANUAL_CLASSIFICATION` (Postgres, no memoria). Las reservas en ese estado **no** emiten `bookings.created` hasta que el operador clasifique.

Ningún servicio debería leer las tablas internas de otro: propiedad de schema por servicio desplegable (`core` vs `transfers`; ver ADR 002 y ADR 005).

## Seed de volumen (pruebas R2 + flota GPS)

Script para cargar datos sintéticos: **reservas** (listados F7/F19), **vehículos**, **traslados `in_progress`** y **proyección telemetry** alineada con k6 (`k6-gps-vu-1` … `k6-gps-vu-N`). Los ids usan el prefijo `loadtest` por defecto.

Requisitos: Postgres accesible. Con el stack Docker por defecto las BDs **no** publican puertos al host; para `npm run seed:volume` desde la máquina local usá servicios en `npm run *:dev`, un `docker-compose.override.yml` que exponga `5432`/`5433`, o `docker compose exec postgres psql ...` para inspección.

```bash
# Prueba rápida (~10k reservas + 50 conductores GPS) — URLs válidas si Postgres está en localhost (dev u override)
DATABASE_URL=postgres://move:move@localhost:5432/move \
TELEMETRY_DATABASE_URL=postgres://move:move@localhost:5433/move_telemetry \
  npm run seed:volume -- --bookings 10000 --customers 500

# Volumen serio para R2 (~50k, default) + flota GPS (50 VUs k6)
DATABASE_URL=postgres://move:move@localhost:5432/move \
TELEMETRY_DATABASE_URL=postgres://move:move@localhost:5433/move_telemetry \
  npm run seed:volume

# Solo reservas (sin flota GPS)
npm run seed:volume -- --gps-drivers 0

# Ver parámetros sin escribir
npm run seed:volume -- --dry-run

# Borrar datos de carga (reservas, transfers, vehicles, proyección telemetry)
DATABASE_URL=postgres://move:move@localhost:5432/move \
TELEMETRY_DATABASE_URL=postgres://move:move@localhost:5433/move_telemetry \
  npm run seed:volume -- --clean --bookings 1
```

Opciones: `--bookings`, `--customers`, `--gps-drivers` (default 50, alineado con `DRIVER_GPS_VUS` en k6), `--goods-min`, `--goods-max`, `--f19-percent`, `--batch`, `--prefix`.

Ids útiles tras el seed:

| Uso | Valor |
| --- | ----- |
| Cliente con muchas reservas (F7 listado) | `loadtest-customer-heavy` |
| Ejemplo de reserva por id | `loadtest-booking-00000000` |
| Cola F19 | `GET /bookings?status=REQUIRES_MANUAL_CLASSIFICATION` |

Ejemplo `EXPLAIN ANALYZE` tras el seed:

```bash
docker exec deployment-postgres-1 psql -U move -d move -c "
SET search_path TO core;
EXPLAIN (ANALYZE, BUFFERS)
SELECT id FROM bookings
WHERE customer_id = 'loadtest-customer-heavy'
ORDER BY created_at DESC
LIMIT 50;
"
```

Cola F19 (debe usar `Index Scan` en `idx_bookings_status_created_at`, no `Seq Scan`):

```bash
docker exec deployment-postgres-1 psql -U move -d move -c "
SET search_path TO core;
EXPLAIN (ANALYZE, BUFFERS)
SELECT id FROM bookings
WHERE status = 'REQUIRES_MANUAL_CLASSIFICATION'
ORDER BY created_at DESC
LIMIT 50;
"
```

### k6 (R2 — perfil letra)

Requiere [k6](https://k6.io/docs/get-started/installation/) instalado localmente.

Perfil según letra: **100 reservas/min** de fondo + **50 conductores** concurrentes (`POST /telemetry/gps` cada 10 s vía gateway) mientras se miden listados y detalle.

Requiere **telemetry** levantado (Docker Compose o `npm run telemetry:dev` + gateway). Tras `npm run seed:volume` con `TELEMETRY_DATABASE_URL`, los VUs 1–50 reciben **201** en GPS; sin seed, **403** (dispositivo no registrado).

```bash
# Requiere seed previo (~50k reservas)
npm run seed:volume

# Core directo para lecturas; GPS vía gateway :8080 (default GPS_BASE_URL)
npm run bench:r2:k6

# Todo vía gateway (recomendado con Docker)
npm run bench:r2:k6:gateway

# Stress (5 min, más VUs lectores)
npm run bench:r2:k6:stress

# Escenarios individuales
k6 run deployment/k6/r2-list.js
k6 run deployment/k6/r2-read.js
k6 run deployment/k6/r2-mixed.js
```

Variables: `BASE_URL`, `GPS_BASE_URL` (default `http://localhost:8080` si `BASE_URL` no es gateway), `CUSTOMER_ID`, `BOOKING_ID`, `DURATION`, `BOOKINGS_PER_MINUTE` (default 100), `DRIVER_GPS_VUS` (default 50), `GPS_INTERVAL_SECONDS` (default 10), `CUSTOMER_LIST_VUS`, `OPERATOR_QUEUE_VUS`, `BOOKING_DETAIL_VUS`.

Objetivos R2: listados (cliente y cola operador) p95 &lt; 500 ms, detalle por id p95 &lt; 300 ms.

### k6 (R3 — alertas F15/F16 en &lt; 5 s)

Mide el tiempo **POST `/telemetry/gps` dentro de zona roja → GET `/telemetry/alerts` con `red_zone_entry` activa**. Umbral k6: **p95 &lt; 5000 ms**.

Requiere flota GPS + zona roja de benchmark (el seed las crea cuando `--gps-drivers` &gt; 0):

```bash
TELEMETRY_DATABASE_URL=postgres://move:move@localhost:5433/move_telemetry \
  npm run seed:volume -- --bookings 100 --gps-drivers 20 --clean

npm run bench:r3:k6:gateway
```

Variables: `GPS_BASE_URL`, `SEED_PREFIX` (default `loadtest`), `R3_VUS`, `R3_ITERATIONS`.

### k6 (R8 — pico GPS 50×)

Simula **50×** el throughput nominal de GPS (50 conductores / 10 s ≈ 5 req/s → **250 req/s**) reutilizando los mismos `k6-gps-vu-*` del seed. Comprueba que telemetry ingiere y que listados de bookings siguen bajo SLA R2.

```bash
TELEMETRY_DATABASE_URL=postgres://move:move@localhost:5433/move_telemetry \
  npm run seed:volume -- --bookings 5000 --gps-drivers 50 --clean

npm run bench:r8:k6:gateway

# Prueba rápida local (×5, 30 s)
npm run bench:r8:k6:smoke
```

Variables: `LOAD_MULTIPLIER` (default 50), `BASE_DRIVERS`, `BASE_INTERVAL_SECONDS`, `DURATION`, `R8_GPS_P95_MS` (default 3000), `R8_GPS_FAIL_RATE` (default 0.02), `BOOKING_HEALTH_VUS`.
