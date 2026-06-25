# Diagrama de la solución MOVE

Vista general de la arquitectura actual del sistema. Los diagramas están en
[Mermaid](https://mermaid.js.org/) (se renderizan en GitHub y en el preview de Markdown de VS Code).

Decisiones de fondo en `[docs/adrs/](../adrs)`.

---

## 0. Diagrama de componentes (despliegue)

Vista al estilo del diagrama de componentes de la cátedra: **actor → API → módulos → datos**.
Refleja lo **implementado hoy** (Docker Compose) y lo **planificado** (auth, payments).

```mermaid
flowchart TB
    actor(("Actor"))

    subgraph apiBox["API"]
        direction TB
        apiGw["Gateway HTTP<br/>(reverse proxy)"]
        apiAuth["<Capa de auth>"]
        apiGw --- apiAuth
    end

    actor --> apiGw
    apiAuth -.-> bdUsers[("BD Usuarios")]

    subgraph coreBox["core · un contenedor / proceso"]
        direction LR
        modBookings["bookings<br/>F4–F7 · F19"]
        modCatalog["catalog<br/>F3 · F8"]
        modBookings <-->|"in-process"| modCatalog
    end

    modTransfers["transfers<br/>F9–F10 · F12–F17 · F18"]
    modPayments["payments<br/>F6 · fase 2"]
    modTelemetry["telemetry<br/>F14–F16"]

    apiGw -->|"HTTP /bookings · /catalog"| coreBox
    apiGw -->|"HTTP /transfers"| modTransfers
    apiGw -.->|"HTTP · fase 2"| modPayments
    apiGw -->|"HTTP /telemetry"| modTelemetry

    modBookings -->|"schema core"| bd1[("PostgreSQL · BD1")]
    modCatalog -.->|"schema core"| bd1
    modTransfers -->|"schema transfers"| bd1

    modBookings -.->|"bookings.created"| rabbit[("RabbitMQ")]
    rabbit -.-> modTransfers
    modTransfers -.->|"transfers.started · completed · zone/vehicle"| rabbit
    rabbit --> modTelemetry

    modPayments -.-> bd2[("BD2 · fase 2")]
    modTelemetry --> pgTelemetry[("PostgreSQL telemetry")]
    modTelemetry -->|"telemetry.alert.*"| rabbit
    rabbit -->|"F18 proyección alertas"| modTransfers
```


### Leyenda

| Símbolo | Significado |
| -------- | ----------- |
| Flecha **continua** | Comunicación síncrona implementada (HTTP o persistencia propia) |
| Flecha **punteada** | Planificado, evento asíncrono o acceso acotado al mismo motor |
| **core** | Servicio desplegable que agrupa los módulos `bookings` y `catalog` (ADR 002) |
| **BD1** | Una instancia PostgreSQL; esquemas separados `core` y `transfers`. Tablas en `transfers`: traslados, vehículos (F10), zonas (F9), proyección F18 `projected_active_alerts` |
| **postgres-telemetry** | Instancia PostgreSQL dedicada; schema `telemetry`: `gps_positions`, `alerts`, proyección mínima `projected_*` (F14–F16) |
| **RabbitMQ** | Eventos cross-container: `bookings.created` (core→transfers); `transfers.started`, `transfers.completed`, `transfers.zone.*`, `transfers.vehicle.upserted` (transfers→telemetry); `telemetry.alert.triggered` / `telemetry.alert.resolved` (telemetry→transfers, proyección F18). Bootstrap: catch-up HTTP único al arrancar telemetry; luego solo eventos. Ver [ADR 006](../adrs/006-telemetry-y-transfers.md). |

### Diferencias respecto al diagrama viejo


| Antes                                                         | Ahora                                                                                       |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `bookings` y `catalog` como cajas independientes desplegables | Agrupados en **core** (misma JVM/proceso); la API sigue exponiendo `/bookings` y `/catalog` |
| Sin broker | **RabbitMQ** entre `core` y `transfers` para `bookings.created` |
| BD1 genérica | **PostgreSQL** con schemas `core` / `transfers` |
| `payments` en fase 2 | **telemetry** desplegado (gateway + servicio + postgres-telemetry). **payments** y auth siguen planificados |
| Capa de auth + BD Usuarios | Previstos en **API**; no implementados aún (línea punteada) |

---

## 1. Vista de servicios y módulos internos

El repo es un monorepo. Cada servicio desplegable corre en **su propio contenedor/proceso** y sirve
su propio HTTP: `core` (compone los módulos de negocio `bookings` y `catalog`, carpetas dentro de
`modules/core/`), `transfers`, `telemetry`, y a futuro `payments`. `api` es el **único punto de
entrada externo**: un gateway que vive en otro contenedor y **consume a los demás servicios por red**
(HTTP), reenviando cada prefijo al servicio dueño. Por eso `api` **no depende en tiempo de
compilación** de `core`/`transfers`; los llama por URL (`CORE_URL`, `TRANSFERS_URL`). `core` por su
parte **no depende de `api`**. Las flechas punteadas son llamadas HTTP en runtime; las llenas son
dependencias de compilación. Las librerías compartidas (`shared`, `filters`) no dependen de nadie hacia afuera.

```mermaid
graph TD
    subgraph gateway["Gateway (modules/api · contenedor propio)"]
        API["@move/api<br/>punto de entrada externo · reverse proxy"]
    end

    subgraph services["Servicios desplegables (cada uno su contenedor/HTTP)"]
        CORE["@move/core<br/>core service · composición bookings+catalog"]
        TRANSFERS["@move/transfers<br/>transfers service"]
    end

    subgraph coreInternals["Módulos de negocio internos de modules/core/"]
        BK["@move/bookings<br/>Reservas (F4.1 / F4.2 / F19)"]
        CAT["@move/catalog<br/>Preregistro (F3)<br/>Categorias y reglas (F8)"]
    end

    subgraph libs["Librerías compartidas"]
        FIL["@move/filters<br/>Pipes & Filters + estrategias de clasificación"]
        SH["@move/shared<br/>domain · application · infrastructure<br/>EventBus + eventos"]
    end

    API -. "HTTP /bookings,/catalog" .-> CORE
    API -. "HTTP /transfers" .-> TRANSFERS
    CORE --> BK
    CORE --> CAT
    CORE --> FIL
    CORE --> SH
    BK --> FIL
    BK --> SH
    CAT --> SH
    TRANSFERS --> SH
```



---

## 1b. Eventos entre servicios (`bookings.created`)

Cuando una reserva queda `READY_FOR_PAYMENT`, `core` publica `bookings.created` en RabbitMQ.
`transfers` lo consume y abre el traslado sin leer tablas de `core`. El payload incluye `categories[]`:
snapshot F8 por categoría (`requiresRefrigeration`, `allowedVehicleTypes`, `generatesAlerts`) usado en F12
sin consultar catalog desde transfers. `generatesAlerts` del transfer se deriva en transfers (OR).
F12 también aplica umbrales de carga total (`LOAD_TYPE_THRESHOLDS`: ≤10 sin extra, ≥11 van, ≥41 truck)
además de capacidad numérica (`totalGoodsLoad` vs `vehicle.capacity`).

```mermaid
sequenceDiagram
    participant Client
    participant Core
    participant Rabbit as RabbitMQ
    participant Transfers

    Client->>Core: POST /bookings
    Core->>Core: classify + save READY_FOR_PAYMENT
    Core->>Rabbit: publish bookings.created
    Rabbit->>Transfers: move.transfers queue
    Transfers->>Transfers: RegisterTransferForBooking
    Client->>Transfers: PATCH /transfers/:id
    Transfers->>Rabbit: publish transfers.assigned
    Rabbit->>Core: move.core queue
    Client->>Transfers: PATCH /transfers/:id
    Client->>Transfers: PATCH /transfers/:id
    Client->>Core: GET /bookings/:id
```

Al consumir `transfers.assigned`, **core** persiste `transferId`, `vehicleId`, `driverId` y `assignedAt` en columnas nullable de `core.bookings` (migración `016`). F7 lee ese snapshot en `assignedResources`; la fecha programada del traslado sigue en `booking.date`.

### F5 — cotización por distancia y reglas F8

Al pasar a `READY_FOR_PAYMENT`, **core** cotiza con distancia en línea recta (`geolib`, haversine) entre `origin` y `destination` (lat/long en el body de creación), multiplicada por `PRICE_PER_METER` (constante en código) y el **máximo** `costSurchargePercent` de las reglas F8 de las categorías de los bienes. El resultado se persiste en `core.bookings.cost` (migración `017`) y se expone en F7. **Transfers** persiste label y coordenadas de la ruta (migración `018`) desde `bookings.created` y las expone en `GET /transfers` como `{ label, latitude?, longitude? }` para que el simulador GPS avance origen → destino.



### Disponibilidad del vehículo (`available`)

- **F12 (asignar):** Al asignar vehículo y conductor, el vehículo pasa a `available: false`. El `driverId` debe existir en `api.users` (BD `postgres-users`, consulta read-only desde `transfers`), tener rol `Driver` y estar activo (`is_active`); además se verifican conflictos de agenda del conductor.
- **F17 (finalizar):** Al completar el traslado (`in_progress` → `completed`), el vehículo vuelve a `available: true`.

La disponibilidad refleja si el vehículo puede recibir una nueva asignación (F12). Los conflictos de agenda por horario se verifican aparte (`findScheduleConflicts`).

**Limitación actual:** No existe cancelación de traslado. Si un transfer queda en `assigned` o `in_progress` sin llegar a F17, el vehículo sigue `available: false` y no podrá asignarse a otro traslado hasta completar con F17 o corrección manual del operador vía F10 (`PUT /transfers/vehicles/:id`). La cancelacion de traslado queda como evolución futura.

### F17 — vehículo inexistente al finalizar

Al completar un traslado, el sistema intenta marcar `available: true` en el vehículo referenciado por el transfer. Si ese vehículo ya no existe, el traslado se completa igual (`status: completed`, `completedAt` persistido). No se bloquea F17 por un recurso que ya no está en BD por ejemplo.

Eventos **locales** (no salen del proceso `core`): `bookings.requires_classification` → inbox
operador; `bookings.rejected` → notificación al cliente.

Las reservas en `REQUIRES_MANUAL_CLASSIFICATION` publican `bookings.created` solo después
de que el operador clasifique (F19).

---

## 2. Arquitectura hexagonal del módulo `bookings`

El núcleo de negocio (casos de uso + dominio) define **puertos** (interfaces) y no conoce
ninguna tecnología concreta. Los **adaptadores** implementan esos puertos. El servicio `core` los
cablea en el arranque (inyección de dependencias).

```mermaid
graph LR
    subgraph core["Núcleo (application + domain)"]
        UC1["CreateIndividualBooking (F4.1)"]
        UC2["CreateCompanyBooking (F4.2)"]
        DOM["Booking · Good · errors"]
        UC1 --> DOM
        UC2 --> DOM
    end

    subgraph ports["Puertos (interfaces)"]
        P1["BookingRepository"]
        P2["GoodsClassifier"]
        P3["OperatorNotifier"]
        P4["PreRegisteredGoodsProvider"]
        P5["EventPublisher"]
    end

    subgraph adapters["Adaptadores (infraestructura)"]
        A1["InMemoryBookingRepository"]
        A2["PipelineGoodsClassifier<br/>(usa @move/filters)"]
        A3["EventBusOperatorNotifier"]
        A4["preRegisteredGoodsProvider<br/>(lee del repo de @move/catalog)"]
        A5["RabbitMqEventPublisher<br/>(bookings.created)"]
        A6["InMemoryEventBus<br/>(operador + rechazo)"]
    end

    UC1 --> P1 & P2 & P3 & P5
    UC2 --> P1 & P2 & P3 & P4 & P5

    P1 -.implementa.-> A1
    P2 -.implementa.-> A2
    P3 -.implementa.-> A3
    P4 -.implementa.-> A4
    P3 -.publica en.-> A6
    P5 -.bookings.created.-> A5
    P5 -.bookings.rejected.-> A6
    A3 -.publica en.-> A6
```



> `PreRegisteredGoodsProvider` es la frontera entre módulos: `bookings` lee los bienes
> preregistrados de `catalog` **a través de un puerto**, sin depender directamente de `catalog`.
> El adaptador concreto vive en `modules/core/src/bootstrap/preRegisteredGoodsProvider.ts`.
>
> `EventPublisher` se cablea en dos vías en `createCoreModule`: Rabbit solo para
> `bookings.created`; bus local para operador y rechazo.

---

## 3. Wiring HTTP y arranque (`createCoreServer`)

El servicio `core` se levanta solo (`modules/core/src/server.ts` → `createCoreServer`) y expone su
propio HTTP. El gateway `api` reenvía hacia este servicio por red; el diagrama muestra lo que pasa
dentro del proceso `core` al recibir una request.

```mermaid
graph TD
    REQ["Cliente HTTP / gateway @move/api"] --> CORE["@move/core<br/>createCoreServer (HTTP propio)"]
    CORE --> APP["Express app (createCoreApp)"]
    APP --> JSON["express.json (límite 1mb)"]
    JSON --> RT["Router raíz (createRouter)"]

    RT --> H["GET /health"]
    RT --> CR["/catalog → catalogRouter"]
    RT --> BR["/bookings → bookingsRouter"]

    CR --> CM["CatalogModule<br/>ManageCompanyPreRegistration<br/>ManageCategories<br/>ManageCategoryRules"]
    BR --> BM["BookingsModule<br/>Create*Booking"]

    APP --> NF["404 Not found"]
    APP --> EH["errorHandler (mapea errores de dominio → HTTP)"]

    subgraph boot["CoreModule (inyección de dependencias)"]
        CM2["createCatalogModule()"] --> CM
        BM2["createBookingsModule()"] --> BM
        CM2 -. catalogReader .-> PRGP["createPreRegisteredGoodsProvider"]
        PRGP --> BM2
        BM2 -. repository compartido .-> RUC["createBookingRuleUsageChecker<br/>(consulta bookings)"]
        RUC --> CM2
        CM2 -. ¿categoría usada? .-> BM2
    end
```



El `catalogModule` se crea primero; su `catalogReader` alimenta al `PreRegisteredGoodsProvider`
que recibe `bookingsModule`, de modo que ambos módulos comparten la misma fuente de bienes
preregistrados. Para el guard de F8, `core` crea un repositorio de reservas compartido y arma un
`RuleUsageChecker` (`createBookingRuleUsageChecker`) que consulta directamente a `bookings`
(`hasBookingUsingCategory`); ese checker se inyecta en `catalogModule`. Como `bookings` y `catalog`
viven dentro del mismo servicio `core` y comparten BD, no hay proyección duplicada: `catalog`
pregunta a `bookings` al borrar una categoría.

---

## 4. Pipeline de clasificación (Pipes & Filters + Strategy)

`PipelineGoodsClassifier` (adaptador en `bookings`) corre el pipeline de `@move/filters`:
`normalize → tokenize → classify`. El filtro `classify` delega en una **estrategia**
intercambiable (`keyword` | `semantic` | `llm`), elegida **por caso de uso** porque su balance
latencia/precisión difiere (R1/R10):

- **Reserva de cliente particular (F4.1)** → `MOVE_INDIVIDUAL_CLASSIFICATION_STRATEGY`
(default `keyword`, elegida tras benchmark R10): heurística rápida sobre keywords del CSV; `semantic` y `llm` disponibles vía env para comparar precisión/latencia (R1 acepta 5–10 s en F4.1).
- **Reserva de cliente empresa (F4.2)** → no usa el pipeline: cada bien es un `goodId` preregistrado
(F3); la categoría viene del catálogo.

`createBookingsModule` construye el clasificador solo para `CreateIndividualBooking` (F4.1).

```mermaid
graph LR
    IN["descripción del bien"] --> N["normalize"]
    N --> T["tokenize"]
    T --> C["classify (Strategy)"]
    C --> OUT["categoryId | null + strategyId"]

    C -.usa.-> S{"Estrategia activa"}
    S --> K["KeywordHeuristicStrategy<br/>(keywords del CSV)"]
    S --> SEM["SemanticSearchStrategy<br/>(embeddings · Transformers)"]
    S --> LLM["LocalLlmClassificationStrategy<br/>(Ollama)"]
```



La estrategia `keyword` es la opción por defecto; `semantic` y `llm` quedan disponibles para
experimentar sin tocar el núcleo (R10).

---

## 5. Flujo de una reserva individual (F4.1)

```mermaid
sequenceDiagram
    participant C as Cliente
    participant R as bookingsRouter
    participant UC as CreateIndividualBooking
    participant CL as GoodsClassifier (pipeline)
    participant DB as BookingRepository
    participant OP as OperatorNotifier

    C->>R: POST /bookings
    R->>UC: execute(input)
    UC->>DB: save (PendingClassification)
    loop por cada bien
        UC->>CL: classify(description)
        CL-->>UC: categoryId | null
    end
    alt todos clasificados
        UC->>DB: save (ReadyForPayment)
    else alguno sin clasificar
        UC->>DB: save (RequiresManualClassification)
        UC->>OP: notifyUnclassifiedBooking (F19)
    end
    UC-->>C: 201 Booking
```



La reserva de empresa (**F4.2**) exige que cada bien referencie un producto preregistrado (F3)
mediante `goodId`. La categoría y demás datos se resuelven desde el catálogo; no hay
clasificación por descripción libre (eso es F4.1).

```mermaid
sequenceDiagram
    participant C as Cliente empresa
    participant R as bookingsRouter
    participant UC as CreateCompanyBooking
    participant PR as PreRegisteredGoodsProvider
    participant DB as BookingRepository

    C->>R: POST /bookings (companyId + goods: good ids)
    R->>UC: execute(input)
    loop por cada goodId
        UC->>PR: findById(companyId, goodId)
        PR-->>UC: descripción + categoría MOVE
    end
    UC->>DB: save (ReadyForPayment)
    UC-->>C: 201 Booking
```



## 6. Reglas de negocio de F8 (configurar categorías y reglas)

El enunciado define varias reglas para F8 que viven en los casos de uso de `catalog`
(`ManageCategories` / `ManageCategoryRules`), no en la capa HTTP:

- Las categorías del CSV (`source: 'csv'`) son **read-only**: no se pueden editar ni eliminar.
El administrador puede crear nuevas categorías (`source: 'admin'`) en cualquier momento.
- Se pueden definir reglas para **un máximo de 5 categorías** a la vez
(`MAX_CATEGORIES_WITH_RULES`). Llegado el límite, se puede seguir **editando** las 5 reglas
existentes, pero no crear una sexta (devuelve `400`).
- Las reglas son **editables en runtime** sin tocar código (es el objetivo de F8).
- **No se permite eliminar** una categoría ni su regla si la categoría ya fue usada en una
reserva (devuelve `409`). La verificación la hace `catalog` consultando directamente a `bookings`
(`hasBookingUsingCategory`) mediante un `RuleUsageChecker` que le cablea `core`, sin proyección
duplicada (ver [ADR 002](../adrs/002-service-based-architecture.md)).

---

## 7. Endpoints expuestos hoy


| Método   | Ruta                                          | Descripción                                                                                                                                                                                                                                                                                                                                          | Requisito   |
| -------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| GET      | `/health`                                     | Healthcheck                                                                                                                                                                                                                                                                                                                                          | —           |
| GET      | `/catalog/categories`                         | Lista categorías MOVE (`id`, `nameEs`, `nameEn`, `description`, `source`). Con `?includeRules=true` incluye `rule`                                                                                                                                                                                                                                   | F8          |
| POST     | `/catalog/categories`                         | Crea una categoría cargada por administrador (`source: admin`)                                                                                                                                                                                                                                                                                       | F8          |
| GET      | `/catalog/categories/:categoryId`             | Obtiene una categoría. Con `?includeRules=true` incluye `rule`                                                                                                                                                                                                                                                                                       | F8          |
| PUT      | `/catalog/categories/:categoryId`             | Actualiza una categoría admin (las CSV son read-only)                                                                                                                                                                                                                                                                                                | F8          |
| DELETE   | `/catalog/categories/:categoryId`             | Elimina una categoría admin; se rechaza si ya fue usada en reservas                                                                                                                                                                                                                                                                                  | F8          |
| GET      | `/catalog/categories/:categoryId/rules`       | Obtiene la regla asociada a una categoría                                                                                                                                                                                                                                                                                                            | F8          |
| PUT      | `/catalog/categories/:categoryId/rules`       | Crea o actualiza la regla asociada a una categoría                                                                                                                                                                                                                                                                                                   | F8          |
| DELETE   | `/catalog/categories/:categoryId/rules`       | Elimina la regla; se rechaza si la categoría ya fue usada en reservas                                                                                                                                                                                                                                                                                | F8          |
| GET      | `/catalog/companies/:companyId/goods`         | Lista bienes preregistrados                                                                                                                                                                                                                                                                                                                          | F3          |
| POST     | `/catalog/companies/:companyId/goods`         | Preregistra un bien                                                                                                                                                                                                                                                                                                                                  | F3          |
| GET      | `/catalog/companies/:companyId/goods/:goodId` | Detalle de un bien                                                                                                                                                                                                                                                                                                                                   | F3          |
| PUT      | `/catalog/companies/:companyId/goods/:goodId` | Actualiza un bien                                                                                                                                                                                                                                                                                                                                    | F3          |
| DELETE   | `/catalog/companies/:companyId/goods/:goodId` | Elimina un bien                                                                                                                                                                                                                                                                                                                                      | F3          |
| POST     | `/bookings`                                   | Crea una reserva. Si el body trae `companyId` → reserva de empresa (F4.2); si no → reserva individual (F4.1)                                                                                                                                                                                                                                         | F4.1 / F4.2 |
| GET      | `/bookings`                                   | Listado paginado (`page`, `pageSize`; respuesta `{ items, page, pageSize, totalItems, totalPages }`). Items incluyen `goodsCount` **sin** array `goods`. Con `customerId` → F7 cliente. Con `status=REQUIRES_MANUAL_CLASSIFICATION` sin `customerId` → cola F19. Filtros opcionales: `dateFrom`/`dateTo`, `createdFrom`/`createdTo`. Auth en gateway | F7 / F19    |
| GET      | `/bookings/:bookingId`                        | Detalle completo de una reserva (incluye `goods`; `origin`/`destination` como `{ label?, latitude, longitude }`; `cost` cotizado F5; `flight` como `null`; `assignedResources` persistido desde `transfers.assigned`)                                                               | F7 / F5          |
| POST     | `/bookings/:bookingId/classify`               | Operador asigna categorías MOVE a bienes no reconocidos                                                                                                                                                                                  | F19         |
| POST     | `/bookings/:bookingId/reject`                 | Operador rechaza la reserva; publica `bookings.rejected`                                                                                                                                                                                 | F19         |
| GET      | `/transfers`                                  | Lista traslados. Con `?active=true` → traslados activos paginados (`assigned` + `in_progress`) con vehículo/conductor, `hasActiveAlerts` y `activeAlerts` (proyección local vía eventos `telemetry.alert.*`) | F18         |
| GET      | `/transfers/:transferId`                      | Detalle de un traslado                                                                                                                                                                                                                   | F12 / F18   |
| PATCH    | `/transfers/:transferId`                      | Asignar vehículo y conductor (`{ vehicleId, driverId }`) al traslado que cumple la reserva; valida conductor en `api.users` (rol `Driver`, activo) y reglas/capacidad del vehículo                                                                                                                                                | F12         |
| PATCH    | `/transfers/:transferId`                      | Iniciar traslado (`{ status: "in_progress", driverId, vehicleId }`); valida que conductor y vehículo coincidan con la asignación                                                                                                        | F13         |
| PATCH    | `/transfers/:transferId`                      | Finalizar traslado (`{ status: "completed", driverId, vehicleId }`); libera el vehículo (`available: true`)                                                                                                                              | F17         |
| GET/POST | `/transfers/vehicles`                         | CRUD vehículos (F10)                                                                                                                                                                                                                     | F10         |
| GET/PUT/DELETE | `/transfers/vehicles/:vehicleId`          | Detalle, actualización y baja de vehículo                                                                                                                                                                                                | F10         |
| GET/POST | `/transfers/zones`                            | CRUD zonas geográficas. **GET** devuelve representación dual: `boundaryVertices` (`{ longitude, latitude }[]`) y `polygon` (GeoJSON). **POST/PUT** reciben solo `boundaryVertices`. | F9          |
| GET/PUT/DELETE | `/transfers/zones/:zoneId`                | Detalle, actualización y baja de zona                                                                                                                                                                                                    | F9          |
| POST     | `/telemetry/gps`                              | Ingesta posición GPS (`deviceId`, `latitude`, `longitude`, `recordedAt`); enriquecida server-side con `transferId`                                                                                                                    | F14         |
| GET      | `/telemetry/alerts`                           | Consulta alertas (`transferId`, `status` opcionales)                                                                                                                                                                                   | F16         |

### Endpoints planificados (fase 2)

Auth en gateway y módulo `payments` (F6) — ver diagrama de componentes §0.

### Rendimiento R2 (listados)

Medición con `npm run seed` (~50k reservas; cliente `loadtest-top-01` con miles de reservas para listado F7):


| Escenario                      | SQL (EXPLAIN)                               | k6 p95 (carga letra)                           | Objetivo |
| ------------------------------ | ------------------------------------------- | ---------------------------------------------- | -------- |
| Listado cliente (`customerId`) | ~0.5 ms, `idx_bookings_customer_created_at` | **~15 ms** (gateway, perfil letra + GPS) | < 500 ms |
| Cola clasificación operador    | ~1 ms, `idx_bookings_status_created_at`     | **~13 ms** (gateway, perfil letra + GPS) | < 500 ms |
| Detalle por id                 | PK + goods                                  | **~11 ms** (gateway, perfil letra + GPS) | < 300 ms |


Perfil k6 (`npm run bench:k6`): **100 reservas/min** de fondo + **50 VUs** conductores + lectores + R1 empresa. Perfiles: `PROFILE=r1|r3|r8`. Stress: `npm run bench:k6:stress`.

| RNF | Script k6 | Objetivo | Medición local (gateway + Docker) |
| --- | --------- | -------- | --------------------------------- |
| **R1** (F4.2 empresa) | `npm run bench:k6:r1` | frecuente p95 &lt; 600 ms; infrecuente p95 &lt; 1000 ms | (correr tras seed) |
| **R3** (alertas &lt; 5 s) | `npm run bench:k6:r3` | `alert_e2e_ms` p95 &lt; 5000 ms | **p95 ~32 ms** (10 VUs × 5 iter) |
| **R8** (pico 50× GPS) | `npm run bench:k6:r8` | 250 req/s; bookings p95 &lt; 500 ms; GPS p95 &lt; 3 s | GPS **p95 ~6 ms**; bookings **p95 ~7 ms** (1 min) |

Script único: `deployment/k6/loadtest.js`; ver `deployment/README.md`.

**Decisión:** fase 1 (proyección ligera `goodsCount` + índices 006/007 + pool bulkhead) cumple objetivos; **vista materializada / CQRS fase 2 diferida** hasta que el volumen o la latencia lo exijan.

**Caché Redis (fase 3):** `CachedCatalogReader` — lecturas cache-aside de categorías, reglas F8 y preregistros. Vehículos (F10) y traslados van directo a Postgres en `transfers`.

Colección Postman lista para probar: `[docs/postman/MOVE API.postman_collection.json](../postman)`.