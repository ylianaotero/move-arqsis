# ADR 005: Almacenamiento y motores de persistencia

El obligatorio mezcla datos muy distintos: reservas y catálogo con reglas e integridad, pagos
con trazabilidad, usuarios, y telemetría GPS de alto volumen. Un solo motor para todo
no encaja bien con la forma de cada dato ni con R7/R8.

## Decisión

Cada servicio desplegable tiene el motor de almacenamiento que le corresponde y es dueño de sus
datos. No es una base de datos por servicio como en el caso de los microservicios puros, `core` y `transfers`
comparten una instancia PostgreSQL con schemas separados (`core`, `transfers`). Los módulos
acceden solo por puertos de repositorio, y los adapters concretos (`Postgres*`, `Mongo*`,
`InMemory*` en tests) viven en infraestructura. No usamos ORM.

Dentro de `core`, los módulos `bookings` y `catalog` comparten el schema **`core`** porque corren
en el mismo proceso y no necesitan aislamiento a nivel de base de datos; la separación queda en el
código (módulos + puertos).

### Motores por servicio

| Servicio desplegable | Módulos | Motor | Almacenamiento |
| -------------------- | ------- | ----- | -------------- |
| `core` | `bookings`, `catalog` | PostgreSQL | Instancia relacional **compartida** con `transfers`; schema **`core`** |
| `transfers` | `transfers` | PostgreSQL | Misma instancia que `core`; schema **`transfers`** |
| `payments` | `payments` | PostgreSQL | **Instancia propia** (pagos y auditoría, F6) |
| `api` | usuarios, sesiones | PostgreSQL | **Instancia propia** (autenticación del gateway) |
| `telemetry` | GPS (F14–F16) | MongoDB | **Instancia propia** |

Las migraciones del núcleo relacional compartido (`core`, `transfers`) se versionan en SQL
(`deployment/migrations/`) y se aplican al levantar Docker mediante un servicio `migrate` 
(ver `deployment/README.md`).

### Vista de almacenamientos

```mermaid
flowchart TB
    subgraph postgresRelational [PostgreSQL relacional]
        subgraph sharedInstance [Instancia compartida nucleus]
            schemaCore["schema core"]
            schemaTransfers["schema transfers"]
        end
        pgPayments["Instancia payments"]
        pgApi["Instancia api usuarios"]
    end

    mongoTelemetry["MongoDB telemetry"]

    coreService["core"] --> schemaCore
    transfersService["transfers"] --> schemaTransfers
    paymentsService["payments"] --> pgPayments
    apiGateway["api"] --> pgApi
    telemetryService["telemetry"] --> mongoTelemetry
```

## Por qué PostgreSQL para lo relacional

Reservas, catálogo, traslados, pagos y usuarios son datos **estructurados y transaccionales**:
estados que cambian con reglas (F4–F8), consultas con filtros (F7), pagos que exigen consistencia
(F6) y trazabilidad (R6). Eso pide un motor **relacional con ACID**.

Elegimos **PostgreSQL** porque permite tener transacciones, integridad y consultas sobre tablas relacionadas. Asimismo permite schemas separados en una misma instancia cuando `core` y `transfers` comparten motor pero cada servicio sigue siendo dueño de sus tablas (ADR 002). Ademas se integra de forma directa con Node (`pg`) detrás de los adapters, sin necesidad de usar unORM.

Consideramos que MySQL u otro motor relacional OLTP sería correcto también, pero como no hay un requisito de la letra que imponga uno u otro, PostgreSQL es nuestra elección por el encaje con schemas y el stack.

## Por qué MongoDB para telemetría

F14–F16 generan muchas escrituras de GPS (posición, timestamp, metadatos del vehículo), con
volumen y ritmo distintos al núcleo de reservas (R8). Esos datos son semi-estructurados y se
consultan por ventanas de tiempo más que por joins transaccionales. Un document store como
**MongoDB** encaja mejor que tablas normalizadas para ese módulo, en una instancia separada que
pueda escalar sin arrastrar la base transaccional.

## Consecuencias

**Positivas:**

- Cada servicio desplegable dueño de sus datos; sin leer tablas ajenas ni joins cross-servicio.
- Los almacenamientos para telemetría y pagos aislados del núcleo operativo.
- Adapters intercambiables sin tocar dominio ni casos de uso.

**Negativas:**

- Varias instancias que operar (relacional compartida + payments + api + Mongo).
- La instancia relacional compartida por `core` y `transfers` sigue siendo un dominio de fallo
  común para esos dos servicios; lo mitigamos con schemas y pools separados (ADR 002).

## Estado

Aceptado
