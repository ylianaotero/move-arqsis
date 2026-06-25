# ADR 006: Separación de `telemetry` y `transfers` e integración

La letra de MOVE mezcla dos mundos que comparten datos pero no tienen el mismo ritmo ni la misma criticidad. 
Por un lado tenemos el ciclo de vida del traslado, que incluye zonas, vehiculos, asignacion, incio y fin de traslado, y vista de traslados activos para el operador. Todo esto corresponde a los requerimientos funcionales F9 a 13 y F17 a F18.
Luego tenemos la ingesta de datos de GPS con alto volumen, verficacion de dispositivos, deteccion de situaciones relevantes y generacion de alertas. Todo esto corresponde a los requerimientos funcionales F14 a F16.

Ambos mundos necesitan información del otro (un GPS sin traslado activo no se enriquece, un listado de traslados activos conviene mostrar si hay alertas), pero acoplarlos en un mismo proceso y la misma base de datos haría difícil cumplir R7 (aislamiento entre el grupo F13–F15 y el resto) y R8 (puede ser necesario escalar la telemetría ya que recibe muchas llamadas de GPS, sin necesariamente escalar los componentes de reservas o traslados).


## Decisión

### 1. Dos servicios desplegables

`transfers` y `telemetry` corren en **contenedores distintos** (ADR 002). No compartimos proceso con `core` ni entre ellos.

| Servicio | Responsabilidad principal | Requerimientos funcionales |
| -------- | ------------------------- | ---------------------- |
| `transfers` | Dueño del traslado, vehiculos y zonas | F9, F10, F12–F13, F17–F18 |
| `telemetry` | Dueño de la traza GPS y las alertas | F14, F15, F16 |

La separación responde a los requerimientos no funcionales. Un pico de solicitudes GPS o un fallo en la ingesta de dichos datos no puede tumbar la gestion de los traslados ni viceversa, debido a R7. 

Ademas, en R8 nos dicen que el sistema deberá soportar incrementos de carga de hasta 50 veces en períodos de alta demanda, y que debemos definir la cantidad de solicitudes de baja y alta demanda. Como perfil nominal de ingesta GPS tomamos R2 (50 conductores transmitiendo en simultáneo) y F14 (una posición cada 10 segundos): 50 conductores enviando su posicion cada 10 segundos. Para el pico de alta demanda definimos 50× esa carga en telemetry, lo que equivale a hasta 2500 conductores al mismo ritmo. Es decir, en **alta demanda recibimos unas 250 solicitudes por segundo de parte del GPS, y en el perfil nominal serían 5 por segundo.**


### 2. Base de datos dedicada para telemetry

`transfers` persiste en `postgres` (schema `transfers`, compartida solo con `core`), y `telemetry` persiste en `postgres-telemetry` (schema `telemetry`), en una instancia aparte (ADR 005).

El volumen de escrituras en telemetry es muy distinto al de transfers, ya que por cada posición GPS (F14) se inserta en `gps_positions`, y cuando aplica F15–F16 también se actualiza `alerts`. En el perfil nominal del párrafo anterior son unas 5 escrituras por segundo, mientras que en pico de alta demanda pueden ser del orden de 250 por segundo, sin contar las lecturas que hace la detección de situaciones sobre ventanas recientes. Ese ritmo append-heavy no tiene equivalente en transfers, donde el tráfico es sobre todo CRUD transaccional de traslados, vehículos y zonas.

Separar instancias no es solo repartir carga (que buscamos por R8) sino que también disminuye el dominio de fallo a nivel de datos. Si cae o se satura `postgres-telemetry`, `transfers` sigue operando sobre su schema en su base de datos postgres — asignar vehículo, iniciar o finalizar traslado, consultar traslados activos (F12–F13, F17–F18). Lo que se degrada es la ingesta GPS y las alertas nuevas, que es el grupo F14–F16, no el núcleo operativo de traslados. Al revés, un problema en BD1 afecta a transfers (y a core), pero no tumba la traza GPS ya persistida ni el procesamiento en telemetry. Eso encaja con R7: un fallo en telemetría no debe arrastrar al grupo crítico de gestión de traslados.

Motivos específicos del corte:

| Aspecto | `transfers` (postgres) | `telemetry` (postgres-telemetry) |
| ------- | ----------------- | -------------------------------- |
| Volumen | Bajo/medio: CRUD de traslados, vehículos, zonas | Alto: escritura continua de `gps_positions` |
| Patrón de acceso | Transaccional, consultas operativas | Append-heavy + ventanas temporales (F15 parada prolongada) |
| Impacto de carga | Comparte pool con `core` en la misma instancia | Aislado: no compite con reservas ni listados F7 |

Las alertas (F16) viven en telemetry porque nacen del procesamiento GPS; transfers solo necesita un resumen para F18, no ser dueño del historial completo.

### 3. Propiedad de datos: nadie lee las tablas del otro

Para el manejo de datos, tenemos una regla transversal definida en el ADR 002, que basicamente dice que cada servicio es dueño de sus tablas, incluso si hay bases de datos compartidas. Ni `telemetry` hace `SELECT` sobre `transfers.zones`, ni `transfers` consulta `telemetry.alerts` en SQL.

Lo que cruza la frontera son **contratos** (eventos y, excepcionalmente, una llamada HTTP de bootstrap al momento de iniciar un contenedor), nunca se produce un acceso directo a la persistencia ajena.

### 4. Integración: eventos asíncronos y proyecciones locales (CQRS liviano)

Al estar en procesos y bases distintas, no podemos resolver la integración con una llamada HTTP del otro servicio en cada operación frecuente. En cada `POST /telemetry/gps` telemetry no puede consultar transfers para saber el traslado activo, ni transfers puede llamar a telemetry en cada `GET /transfers?active=true` para saber si hay alertas. Eso acoplaría latencia y disponibilidad entre ambos. Lo resolvimos de esta manera:

1. Eventos de dominio vía RabbitMQ (`@move/shared/domain`, exchange `move.domain.events`).
2. Proyecciones mínimas (`projected_*`) en cada lado: read models locales derivados de los eventos del otro servicio.

No es una implementación de CQRS completa, porque por ejemplo no tiene sin event store ni replay global, pero las tablas de dominio de cada servicio siguen siendo la fuente de verdad de sus escrituras. Las proyecciones son copias resumidas que contienen solo lo que el otro necesita leer, sin necesidad de llamarlo.

**`transfers` → `telemetry`** — telemetry necesita contexto para F14–F16:

| Evento | Para qué |
| ------ | -------- |
| `transfers.vehicle.upserted` | Saber qué `gpsDeviceId` están registrados |
| `transfers.started` / `transfers.completed` | Traslado activo por dispositivo, `generatesAlerts` |
| `transfers.zone.upserted` / `transfers.zone.deleted` | Polígonos para detección de zona roja (F15) |

Se materializa en `projected_gps_devices`, `projected_active_transfers`, `projected_zones` (schema `telemetry`).

**`telemetry` → `transfers`** — transfers necesita enriquecer F18:

| Evento | Para qué |
| ------ | -------- |
| `telemetry.alert.triggered` / `telemetry.alert.resolved` | `hasActiveAlerts` y `activeAlerts` en listados |
| `transfers.completed` (local) | Limpiar proyección al cerrar el traslado |

Se materializa en `projected_active_alerts` (schema `transfers`).

**Bootstrap al arrancar telemetry:** un único llamado HTTP contra la API de transfers (vehículos, zonas, traslados `in_progress`) si telemetry levanta tarde o el broker estuvo caído. Después se comunican solo mediante eventos.

**Detección y alertas (F15–F16, R3)** corren en el mismo request de ingesta GPS: persistir posición → evaluar situaciones → guardar alerta → publicar evento. Eso cumple R3 sin esperar a que transfers procese la proyección.


## Justificación

**¿Por qué no un solo módulo `transfers` con GPS adentro?**  
Simplifica el código pero mezcla un hot path de escrituras masivas (GPS) con la lógica transaccional de traslados. Ante R8 habría que escalar todo el contenedor aunque solo haga falta más capacidad de ingesta.

**¿Por qué no la misma BD con schemas distintos?**  
Schemas en la BD1 ya separan `core` y `transfers`, pero comparten instancia y dominio de fallo. Lo toleramos porque ninguno de los dos genera el volumen de escrituras de telemetry. Si telemetry viviera en esa misma instancia, cada posición GPS sería un INSERT más compitiendo con las consultas de traslados y reservas en el mismo servidor. En pico (R8) eso podría degradar F12–F18 aunque el schema sea distinto. Por eso telemetry usa postgres-telemetry, ya que asi tiene otra instancia, otro dominio de fallo y de carga (ADR 005).

**¿Por qué no HTTP entre servicios en cada operación?**  
Descartamos `transfers` llamando a `/telemetry/alerts` en cada `GET /transfers?active=true` y `telemetry` llamando a `transfers` en cada `POST /telemetry/gps` porque generaria latencia acumulada, dependencia circular de disponibilidad y fragilidad ante R2/R8. Los eventos y proyecciones locales evitan eso.

**¿Por qué algo estilo CQRS y no solo cachear en Redis?**  
En `core` sí usamos Redis pero para resolver el cache-aside de catálogo (categorías, reglas F8, preregistros) sobre Postgres, con TTL e invalidación al escribir. Entre `telemetry` y `transfers` el cruce se basa en estado derivado de eventos del otro servicio, que tiene que sobrevivir reinicios, alimentarse por el broker y consultarse en los hot paths (enriquecer GPS, `hasActiveAlerts` en F18). Una tabla `projected_*` en la Postgres del receptor encaja mejor que Redis porque es durable, se reconstruye con bootstrap + eventos, y no depende de acertar TTLs ni invalidar keys a mano.

## Consecuencias

**Positivas:**

- Frontera clara alineada con la letra y con R7/R8.
- Cada equipo puede evolucionar su módulo con contratos de eventos estables.
- Hot paths locales: ingesta GPS y listado F18 sin round-trip entre servicios.
- Testabilidad: proyecciones e handlers sustituibles (`InMemory*` / `Postgres*`).

**Negativas:**

- Consistencia **eventual** entre alerta en telemetry y `hasActiveAlerts` en transfers
  (aceptable frente a R3, en la práctica suele ser del orden de la latencia del broker).
- Más piezas que mantener: handlers, migraciones de proyección, bootstrap.
- Duplicación acotada de zonas y alertas activas; asumimos que el subconjunto es pequeño
  frente a duplicar dominios enteros.

## Relación con otros ADR

- **ADR 002:** topología service-based y regla de no leer tablas ajenas.
- **ADR 005:** motivo del motor e instancia dedicada para telemetry.
- **ADR 004:** eventos y puertos compartidos en `@move/shared`.

## Estado

Aceptado
