# Diagrama de la solución MOVE

Vista general de la arquitectura actual del sistema. Los diagramas están en
[Mermaid](https://mermaid.js.org/) (se renderizan en GitHub y en el preview de Markdown de VS Code).

Decisiones de fondo en [`docs/adrs/`](../adrs).

---

## 1. Vista de módulos (monorepo npm workspaces)

El repo es un monorepo con 5 paquetes. La regla de dependencias va siempre "hacia adentro":
`api` (composición) → módulos de negocio (`bookings`, `catalog`) → librerías compartidas
(`shared`, `filters`). `shared` no depende de nadie.

```mermaid
graph TD
    subgraph apps["Composición / entrada"]
        API["@move/api<br/>HTTP + bootstrap + wiring"]
    end

    subgraph dominios["Módulos de negocio"]
        BK["@move/bookings<br/>Reservas (F4.1 / F4.2 / F19)"]
        CAT["@move/catalog<br/>Preregistro de empresas (F3)"]
    end

    subgraph libs["Librerías compartidas"]
        FIL["@move/filters<br/>Pipes & Filters + estrategias de clasificación"]
        SH["@move/shared<br/>domain · application · infrastructure"]
    end

    API --> BK
    API --> CAT
    API --> FIL
    API --> SH
    BK --> FIL
    BK --> SH
    CAT --> SH
```

---

## 2. Arquitectura hexagonal del módulo `bookings`

El núcleo de negocio (casos de uso + dominio) define **puertos** (interfaces) y no conoce
ninguna tecnología concreta. Los **adaptadores** implementan esos puertos. El `api` los cablea
en el arranque (inyección de dependencias).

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
    end

    subgraph adapters["Adaptadores (infraestructura)"]
        A1["InMemoryBookingRepository"]
        A2["PipelineGoodsClassifier<br/>(usa @move/filters)"]
        A3["InMemoryOperatorNotifier"]
        A4["preRegisteredGoodsProvider<br/>(lee del repo de @move/catalog)"]
    end

    UC1 --> P1 & P2 & P3
    UC2 --> P1 & P2 & P3 & P4

    P1 -.implementa.-> A1
    P2 -.implementa.-> A2
    P3 -.implementa.-> A3
    P4 -.implementa.-> A4
```

> `PreRegisteredGoodsProvider` es la frontera entre módulos: `bookings` lee los bienes
> preregistrados de `catalog` **a través de un puerto**, sin depender directamente de `catalog`.
> El adaptador concreto vive en `api/bootstrap/preRegisteredGoodsProvider.ts`.

---

## 3. Wiring HTTP y arranque (`createApiServer`)

```mermaid
graph TD
    REQ["Cliente HTTP / Postman"] --> APP["Express app (createApiApp)"]
    APP --> JSON["express.json (límite 1mb)"]
    JSON --> RT["Router raíz (createRouter)"]

    RT --> H["GET /health"]
    RT --> CR["/catalog → catalogRouter"]
    RT --> BR["/bookings → bookingsRouter"]

    CR --> CM["CatalogModule<br/>ManageCompanyPreRegistration"]
    BR --> BM["BookingsModule<br/>Create*Booking"]

    APP --> NF["404 Not found"]
    APP --> EH["errorHandler (mapea errores de dominio → HTTP)"]

    subgraph boot["Bootstrap (inyección de dependencias)"]
        CM2["createCatalogModule()"] --> CM
        BM2["createBookingsModule()"] --> BM
        CM2 -. repository .-> PRGP["createPreRegisteredGoodsProvider"]
        PRGP --> BM2
    end
```

El `catalogModule` se crea primero; su `repository` alimenta al `PreRegisteredGoodsProvider`
que recibe `bookingsModule`, de modo que ambos módulos comparten la misma fuente de bienes
preregistrados.

---

## 4. Pipeline de clasificación (Pipes & Filters + Strategy)

`PipelineGoodsClassifier` (adaptador en `bookings`) corre el pipeline de `@move/filters`:
`normalize → tokenize → classify`. El filtro `classify` delega en una **estrategia**
intercambiable, elegida por la variable de entorno `MOVE_CLASSIFICATION_STRATEGY`
(`keyword` por defecto | `semantic` | `llm`).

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

## 6. Endpoints expuestos hoy

| Método | Ruta | Descripción | Requisito |
|--------|------|-------------|-----------|
| GET | `/health` | Healthcheck | — |
| GET | `/catalog/categories` | Lista categorías MOVE (`id`, `nameEs`, `nameEn`, `description`, `source`) | — |
| GET | `/catalog/companies/:companyId/goods` | Lista bienes preregistrados | F3 |
| POST | `/catalog/companies/:companyId/goods` | Preregistra un bien | F3 |
| GET | `/catalog/companies/:companyId/goods/:goodId` | Detalle de un bien | F3 |
| PUT | `/catalog/companies/:companyId/goods/:goodId` | Actualiza un bien | F3 |
| DELETE | `/catalog/companies/:companyId/goods/:goodId` | Elimina un bien | F3 |
| POST | `/bookings` | Crea una reserva. Si el body trae `companyId` → reserva de empresa (F4.2); si no → reserva individual (F4.1) | F4.1 / F4.2 |

Colección Postman lista para probar: [`docs/postman/MOVE API.postman_collection.json`](../postman).
