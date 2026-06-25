# ADR 008: Ranking de clientes empresa frecuentes y caché diferencial (R1)

El requerimiento no funcional R1 pide diferenciar el rendimiento entre los 20 clientes empresa más frecuentes (por volumen semanal de reservas) y el resto de clientes empresa, con umbrales de latencia distintos para la creación de reservas (F4.2): p95 &lt; 600 ms para frecuentes y p95 &lt; 1000 ms para no frecuentes.

En nuestra implementacion de MOVE, F4.2 ya evita el pipeline de clasificación por texto (solo F4.1 implica clasificación automatizada), ya que decidimos que para las reservas de los clientes empresa, cada bien es un `goodId` preregistrado y la categoría se resuelve desde el catálogo. Eso hace que el camino de empresa 
sea inherentemente más rápido que el de particulares. Nos pareció adecuado implementar una diferenciación sin duplicar los flujos ni agregar retardos intencionales para los clientes particulares o los clientes empresa no frecuentes. Cómo medimos y mostramos eso (Prometheus, Grafana, k6) lo documentamos en el [ADR 007](007-observabilidad-prometheus-grafana.md).

## Decisión

### 1. Un solo flujo F4.2 diferenciaciado por tiers

Todos los clientes empresa usan el mismo caso de uso `CreateCompanyBooking` que hace la resolución de bienes vía `PreRegisteredGoodsProvider`, persistencia y cotización. No introducimos un segundo flujo ni clasificación por descripción para clientes “infrecuentes”.

La diferenciación R1 la logramos con:

1. Ranking semanal de clientes empresa con bienes preregistrados.
2. Caché diferencial: precalentamiento del catálogo preregistrado solo para el top-N.

La medición por tier (`top_frequent` vs `standard`) en Prometheus y k6 quedó en el ADR 007.

Así cumplimos con brindar una mejor experiencia para los más activos sin romper F4.2 ni mezclar responsabilidades con F4.1.

### 2. Puerto `FrequentCustomerRanking` en `bookings`

El módulo `bookings` expone el puerto de aplicación `FrequentCustomerRanking`:

| Método | Uso |
| ------ | --- |
| `isTopFrequent(customerId)` | Consulta O(1) si el cliente está en el tier actual |
| `getTopFrequentCustomerIds()` | Lista ordenada del top-N (mayor volumen primero) |
| `recordCompanyBooking(customerId, createdAt)` | Incrementa contadores tras cada F4.2 persistido |
| `refresh()` | Recalcula el top-N desde Postgres |

Implementaciones:

- **`FrequentCustomerRankingService`** (docker): Postgres + `Set` en memoria del proceso + Redis opcional.
- **`InMemoryFrequentCustomerRanking`** (tests / `core` sin `DATABASE_URL`).

Wiring en `core`: `createFrequentCustomerRankingWiring` (`modules/core/src/bootstrap/frequentCustomerRanking.ts`).

### 3. Criterio de ranking

Consulta sobre `core.bookings` en una ventana deslizante de 7 días (`MOVE_RANKING_WINDOW_DAYS`, default `7`):

- Solo clientes con al menos un bien en `core.pre_registered_goods` (reservas empresa reales).
- Orden: `COUNT(*)` descendente, el desempate se hace por `customer_id` ascendente.
- Límite: **20** clientes (`MOVE_TOP_FREQUENT_CUSTOMERS_LIMIT`).

Mediante variables de entorno se puede modificar el tamaño del ranking (en un futuro se podría cambiar a top 10 por ejemplo), y los días
que cuentan para el ranking.

Se creo un indice nuevo en `020_bookings_ranking_index.sql` — `(created_at DESC, customer_id)` en `core.bookings`.

### 4. Estrategia de actualización del ranking

Tres mecanismos complementarios evitan recalcular en cada request y mantienen el tier razonablemente fresco:

| Mecanismo | Intervalo | Rol |
| --------- | --------- | --- |
| `refresh()` al arrancar `core` | Una vez | Tier inicial desde histórico |
| Refresh periódico | 5 min (`MOVE_RANKING_REFRESH_INTERVAL_MS`, default `300000`) | Corrección por reservas externas al proceso |
| Refresh con debounce | 5 s (`DEFAULT_RANKING_REFRESH_DEBOUNCE_MS`) tras cada `recordCompanyBooking` | Propaga cambios de volumen sin saturar Postgres |

El conjunto top-N vive en un **`Set` en memoria** del proceso `core` para que `isTopFrequent` no consulte la BD en el hot path.

Redis (cuando `REDIS_URL` está definida) guarda:

- `move:ranking:top-frequent` — snapshot JSON del top-N (TTL ~mitad de la ventana).
- `move:ranking:weekly:{customerId}` — contador auxiliar por cliente (opcional; la fuente de verdad del ranking sigue siendo Postgres).

### 5. Caché diferencial de catálogo (warm-up del top-N)

El catálogo ya usa **`CachedCatalogReader`** (cache-aside Redis → Postgres) para categorías, reglas F8 y listados de preregistro por `userId`.

Tras cada `refresh()` exitoso del ranking, `onRefresh` en el wiring:

1. Actualiza el gauge `move_top_frequent_customers_count`.
2. Llama a `catalogReader.listPreRegistration(customerId)` para **cada** id del top-N.

Eso precalienta en Redis los bienes preregistrados de los clientes más activos. Los clientes fuera del top-N siguen el mismo camino F4.2, pero sus lecturas de catálogo pueden ser cache miss o TTL norma. 
Por eso decimos que implementamos un caché diferencial, es el mismo código, pero hay distinta probabilidad de hit según tier.

`CreateCompanyBooking` resuelve el tier antes de cargar bienes (`isTopFrequent`) para alimentar las métricas del ADR 007; el warm-up no cambia la semántica del caso de uso.

### 6. Integración en F4.2

En `CreateCompanyBooking.execute`:

1. Se determina `tier`: `top_frequent` | `standard`.
2. Se ejecuta el flujo F4.2 habitual.
3. Tras `save`, se llama `recordCompanyBooking` (alimenta ranking).

El `CompanyBookingObserver`, las métricas Prometheus, los paneles de Grafana y la tabla de umbrales en k6 están descritos en el ADR 007.

### 7. Datos de prueba para el ranking

Con `npm run seed` (`deployment/scripts/seed.mjs`) cargamos `loadtest-top-01`…`20` con volumen semanal alto e histórico para ranking estable, y `loadtest-company-infrequent` para el otro bucket. El script k6 `loadtest.js` (perfiles `r1` o `all`) usa esos ids; los umbrales de latencia y fail rate están en el ADR 007.

## Alternativas consideradas

| Alternativa | Por qué no |
| ----------- | ---------- |
| Segundo flujo F4.2 “lento” para no frecuentes (p. ej. reclasificar por texto) | Viola F4.2; mezcla F4.1 y F4.2; no es el requisito de negocio |
| Ranking solo en Redis sin Postgres | Pérdida de consistencia tras flush; difícil auditar el top-N real |
| Consultar Postgres en cada `isTopFrequent` | Hot path acoplado a agregación costosa bajo carga |
| Warm-up de catálogo para **todos** los clientes empresa | Costo O(clientes) en cada refresh; no escala con miles de empresas |
| Métricas por `customer_id` en Prometheus | Alta cardinalidad; ver ADR 007 |

## Justificación

R1 exige medir y optimizar el mismo flujo para dos tipos de usuario distintos, no dos productos distintos. Mantener un único `CreateCompanyBooking` reduce complejidad y errores (R7). El ranking semanal sobre datos ya persistidos reutiliza Postgres (ADR 005) sin nuevo motor. El warm-up selectivo del top-20 aprovecha Redis y `CachedCatalogReader` existentes (R2) con costo acotado (20 listados por refresh). El debounce + refresh periódico equilibra frescura del tier y carga en BD.

## Estado

Aceptado

## Consecuencias

**Positivas**

1. F4.2 permanece simple y alineado con F3; R1 se resuelve en infraestructura transversal (ranking + caché).
2. `isTopFrequent` es O(1) en memoria; la agregación pesada corre en background.
3. Top-20 con catálogo precalentado mejora latencia de `findById` / listados preregistrados sin lógica condicional en el dominio.

**Negativas**

1. El tier puede estar hasta ~5 minutos desactualizado si no hubo reservas que disparen el debounce (mitigable con `restart core` o bajar `MOVE_RANKING_REFRESH_INTERVAL_MS` en benchmarks).
2. Tras un seed directo en Postgres, Redis puede servir preregistros viejos hasta TTL o flush; conviene restart de `core` o `FLUSHALL` en demos.
3. El warm-up en cada refresh hace 20 lecturas de catálogo; aceptable para N=20, habría que revisar si el límite crece mucho.
