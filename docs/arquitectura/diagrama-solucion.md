# Diagrama de la solución MOVE

Vista general de la arquitectura actual del sistema. Los diagramas están en
[Mermaid](https://mermaid.js.org/) (se renderizan en GitHub y en el preview de Markdown de VS Code).

Decisiones de fondo en `[docs/adrs/](../adrs)`.

---

## 1. Vista de servicios y módulos internos

El repo es un monorepo. Cada servicio desplegable corre en **su propio contenedor/proceso** y sirve
su propio HTTP: `core` (compone los módulos de negocio `bookings` y `catalog`, carpetas dentro de
`modules/core/`), `transfers`, y a futuro `payments`/`telemetry`. `api` es el **único punto de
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
`transfers` lo consume y abre el traslado sin leer tablas de `core`.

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

### Disponibilidad del vehículo (`available`)

- **F12 (asignar):** Al asignar vehículo y conductor, el vehículo pasa a `available: false`.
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
        CM2 -. companyPreRegistrationRepository .-> PRGP["createPreRegisteredGoodsProvider"]
        PRGP --> BM2
        BM2 -. repository compartido .-> RUC["createBookingRuleUsageChecker<br/>(consulta bookings)"]
        RUC --> CM2
        CM2 -. ¿categoría usada? .-> BM2
    end
```



El `catalogModule` se crea primero; su `companyPreRegistrationRepository` alimenta al `PreRegisteredGoodsProvider`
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
(default `semantic`): clasifica por descripción con presupuesto holgado (R1: 5–10 s), prioriza
precisión.
- **Reserva de cliente empresa (F4.2)** → `MOVE_COMPANY_CLASSIFICATION_STRATEGY`
(default `keyword`): normalmente la categoría viene del preregistro; cuando clasifica texto el
presupuesto es estricto (R1: < 600 ms / 700–1000 ms), prioriza latencia.

`createBookingsModule` construye un clasificador por caso de uso (reutilizando el mismo si ambas
estrategias coinciden) e inyecta el correspondiente en `CreateIndividualBooking` y
`CreateCompanyBooking`.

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



La reserva de empresa (**F4.2**) sigue el mismo flujo, con un paso previo: los bienes con
`goodId` se resuelven desde el catálogo (ya traen categoría y **saltan** la clasificación);
los bienes "tipeados" (solo descripción) pasan por el mismo pipeline. Si alguno no se puede
clasificar, la reserva se escala al operador igual que en F4.1.

---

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


| Método   | Ruta                                          | Descripción                                                                                                                                                        | Requisito   |
| -------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| GET      | `/health`                                     | Healthcheck                                                                                                                                                        | —           |
| GET      | `/catalog/categories`                         | Lista categorías MOVE (`id`, `nameEs`, `nameEn`, `description`, `source`). Con `?includeRules=true` incluye `rule`                                                 | F8          |
| POST     | `/catalog/categories`                         | Crea una categoría cargada por administrador (`source: admin`)                                                                                                     | F8          |
| GET      | `/catalog/categories/:categoryId`             | Obtiene una categoría. Con `?includeRules=true` incluye `rule`                                                                                                     | F8          |
| PUT      | `/catalog/categories/:categoryId`             | Actualiza una categoría admin (las CSV son read-only)                                                                                                              | F8          |
| DELETE   | `/catalog/categories/:categoryId`             | Elimina una categoría admin; se rechaza si ya fue usada en reservas                                                                                                | F8          |
| GET      | `/catalog/categories/:categoryId/rules`       | Obtiene la regla asociada a una categoría                                                                                                                          | F8          |
| PUT      | `/catalog/categories/:categoryId/rules`       | Crea o actualiza la regla asociada a una categoría                                                                                                                 | F8          |
| DELETE   | `/catalog/categories/:categoryId/rules`       | Elimina la regla; se rechaza si la categoría ya fue usada en reservas                                                                                              | F8          |
| GET      | `/catalog/companies/:companyId/goods`         | Lista bienes preregistrados                                                                                                                                        | F3          |
| POST     | `/catalog/companies/:companyId/goods`         | Preregistra un bien                                                                                                                                                | F3          |
| GET      | `/catalog/companies/:companyId/goods/:goodId` | Detalle de un bien                                                                                                                                                 | F3          |
| PUT      | `/catalog/companies/:companyId/goods/:goodId` | Actualiza un bien                                                                                                                                                  | F3          |
| DELETE   | `/catalog/companies/:companyId/goods/:goodId` | Elimina un bien                                                                                                                                                    | F3          |
| POST     | `/bookings`                                   | Crea una reserva. Si el body trae `companyId` → reserva de empresa (F4.2); si no → reserva individual (F4.1)                                                       | F4.1 / F4.2 |
| GET      | `/bookings`                                   | Lista las reservas de un cliente. Filtros: `customerId` (requerido), `status`, rango de traslado `dateFrom`/`dateTo` y rango de creación `createdFrom`/`createdTo` | F7          |
| GET      | `/bookings/:bookingId`                        | Detalle completo de una reserva (`assignedResources` se proyecta desde `transfers.assigned`)                                                                       | F7          |
| GET      | `/transfers`                                  | Lista traslados                                                                                                                                                    | —           |
| GET      | `/transfers/:transferId`                      | Detalle de un traslado                                                                                                                                             | F12 / F18   |
| PATCH    | `/transfers/:transferId`                      | Asignar vehículo y conductor (`{ vehicleId, driverId }`) al traslado que cumple la reserva                                                                         | F12         |
| PATCH    | `/transfers/:transferId`                      | Iniciar traslado (`{ status: "in_progress", driverId, vehicleId }`); valida que conductor y vehículo coincidan con la asignación                                   | F13         |
| PATCH    | `/transfers/:transferId`                      | Finalizar traslado (`{ status: "completed", driverId, vehicleId }`); libera el vehículo (`available: true`)                                                          | F17         |
| GET/POST | `/transfers/vehicles`                         | CRUD vehículos (F10)                                                                                                                                               | F10         |


Colección Postman lista para probar: `[docs/postman/MOVE API.postman_collection.json](../postman)`.