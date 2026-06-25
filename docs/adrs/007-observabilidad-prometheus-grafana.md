# ADR 007: Observabilidad con métricas Prometheus, Grafana y benchmarks (R4, R1, R2)

El obligatorio exige registrar eventos, errores e interacciones con servicios externos, y permitir visualizar métricas mediante un dashboard o endpoint (R4). MOVE ya publica eventos de dominio relevantes vía RabbitMQ y expone APIs HTTP en varios servicios desplegables (ADR 002).

Con el tiempo también necesitamos demostrar los umbrales de R1 y R2: R1 pide latencias distintas al crear reservas de empresa (F4.2) según si el cliente está en el top-20 semanal (p95 menor a 600 ms) o no (p95 menor a 1000 ms); R2 fija otros límites en lecturas (listados y cola del operador menor a 500 ms, detalle menor a 300 ms). En lugar de armar otra stack de observabilidad, extendimos lo mismo que ya teníamos para R4. Quién entra en el top-20 y el warm-up de caché están en el [ADR 008](008-ranking-clientes-frecuentes-y-cache-diferencial-r1.md).

## Decisión

### 1. Métricas en cada servicio (`prom-client`)

Cada proceso de aplicación (`api`, `core`, `transfers`, `telemetry`, `payments`) expone `GET /metrics` con un registry Prometheus propio, implementado en `@move/shared/infrastructure/observability`. 
De esta forma, se exponen metricas de contadores e histogramas HTTP (`http_requests_total`, `http_request_duration_seconds`), de eventos de dominio (`move_domain_events_total`, `move_bookings_by_category_total`, `move_alerts_total`)
y de llamadas externas (`move_external_call_duration_seconds` para Auth0, Stripe, Ollama, RabbitMQ)

Las métricas viven en memoria del proceso, no se escriben en Postgres.

### 2. Persistencia histórica con Prometheus

Un contenedor Prometheus en el docker-compose hace scrape cada 15 s de los cinco servicios por DNS interno (`api:8080`, `core:3000`, etc.) y persiste series temporales en el volumen `prometheus-data`.
La configuración de Prometheus vive en el archivo `deployment/observability/prometheus.yml`.

### 3. Visualización con Grafana

Un contenedor Grafana (puerto host `3001`) se provisiona automáticamente con el datasource de Prometheus (`deployment/observability/grafana/provisioning/datasources/`) y el dashboard 
MOVE Observability (`deployment/observability/grafana/dashboards/move-r4.json`). Las credenciales por defecto estan definidas en el docker-compose y son usuario `move` y contraseña `move`.

Además de los paneles base (targets UP, requests por servicio, eventos de dominio, etc.), el dashboard incluye paneles para seguir R1 y R2 mientras hay tráfico: tamaño del top-N de clientes frecuentes, reservas empresa por segundo según tier, p95 de F4.2 contra las líneas de 600 ms y 1000 ms, y p95 HTTP de rutas `/bookings` contra 500 ms y 300 ms. 

### 4. Logging estructurado

Los servicios usan `pino` (JSON a stdout) para logs de auditoría, eventos de dominio y fallos en integraciones externas. Los logs se consultan con `docker compose logs`.

### 5. Métricas de dominio para R1 (en `core`)

Las métricas HTTP por ruta nos sirven para R2, pero en R1 mezclaban clientes frecuentes e infrecuentes en la misma serie. Extendimos el registry compartido con tres instrumentos más, expuestos desde `core`:

- `move_company_bookings_total{tier}` — reservas F4.2 por `top_frequent` o `standard`.
- `move_company_booking_duration_seconds{tier}` — latencia del caso de uso `CreateCompanyBooking` completo.
- `move_top_frequent_customers_count` — cuántos clientes hay en el tier frecuente (se actualiza al refrescar el ranking del ADR 008).

El histograma tiene buckets en 0,6 s y 1 s para alinear el p95 en Prometheus con los SLAs de R1. No usamos label `customer_id`: el top-20 cambia y la cardinalidad en Prometheus se nos iría de las manos.

Para no acoplar `bookings` a Prometheus, definimos el puerto `CompanyBookingObserver` (`recordCompanyBooking(durationMs, tier)`). `CreateCompanyBooking` mide con `performance.now()` y, si `core` tiene observability configurada, el adapter `createPrometheusCompanyBookingObserver` vuelca eso al registry. En tests el observer simplemente no se cablea.

### 6. Tabla de umbrales en k6

El script `deployment/k6/loadtest.js` define umbrales por escenario según R1, R2, R3 y R8. Al terminar, `deployment/k6/lib/summary.js` imprime una tabla con p50, p95, el umbral y PASS/FAIL.

k6 mide latencia HTTP (red incluida), y Prometheus mide el caso de uso dentro de `core`. No van a dar el mismo número, pero cada uno tiene su uso: k6 es la prueba que repetimos contra el obligatorio, y las métricas de dominio nos ayudan a ver si el problema está en la lógica o más afuera.

## Justificación

El R4 pide registrar eventos, errores e interacciones con servicios externos, y permitir visualizar métricas mediante un dashboard o un endpoint (por ejemplo, cantidad de pedidos por categoría, requests por minuto de un endpoint concreto, u otras series que ayuden a verificar 
el estado del sistema). La solución adoptada cubre ambos puntos: el endpoint `/metrics` en cada servicio expone el estado actual en texto plano, de forma que se puede consultar con `curl` o dejar que otro componente lo lea periódicamente. Para la parte de dashboard elegimos 
Prometheus y Grafana: son herramientas de código abierto y gratuitas, ampliamente usadas, con imágenes oficiales para Docker y configuración mínima (un archivo de scrape y provisioning de datasource + dashboard) sin tener que desarrollar ni mantener una UI propia en cada servicio.

Registrar métricas por servicio desplegable y no solo en el gateway responde a la arquitectura service-based (ADR 002): ante carga o fallos parciales (R7/R8) se puede identificar qué contenedor degrada, mientras Prometheus scrapea únicamente los procesos alcanzables en la red `internal`. 
Por último, concentrar logger, middleware HTTP, registry y observadores de eventos en `packages/shared/infrastructure` (ADR 004) evita duplicar nombres de métricas y comportamiento transversal entre `api`, `core`, `transfers`, `telemetry` y `payments`, manteniendo un contrato único para 
logs estructurados, contadores de dominio y latencia de integraciones externas.

No nos quedamos solo con `http_request_duration_seconds` para R1 porque R1 distingue dos tipos de cliente empresa. Sin el label `tier` no separamos series ni ponemos líneas de SLA claras en Grafana.
Tampoco medimos R1/R2 solo con k6 porque k6 corre cuando lo lanzamos manualmente, R4 igual pide visualizar el sistema en funcionamiento. Reutilizar Prometheus y Grafana nos costó poco y deja ver las curvas durante la demo.

## Consecuencias

**Positivas**

1. Historial de métricas sobrevive reinicios de los servicios mientras persista el volumen de Prometheus, y no necesitamos otra base de datos.
2. Dashboard listo para demo sin herramientas adicionales, incluyendo paneles de R1/R2.
3. `subscribeAll` del EventBus y wrappers de publicación alimentan las mismas métricas de dominio.
4. La tabla de k6 al cerrar cada corrida resume PASS/FAIL sin abrir Grafana.

**Negativas**

1. Labels con muchos valores distintos (`route`, `category_id`) pueden multiplicar series en Prometheus y consumir más memoria/disco. En MOVE mitigamos rutas con plantillas (`:id`), pero conviene no etiquetar con IDs de negocio sin límite.
2. Los logs quedan en stdout; no hay agregación centralizada (Loki).
3. Prometheus y Grafana se publican en `9090` y `3001` para la demo, con credenciales por defecto. En producción habría que restringir acceso o no exponer esos puertos al host.
4. Hay dos latencias “válidas” para F4.2 (k6 vs Prometheus); hay que saber cuál citamos en cada informe.
5. La tabla k6 marca PASS/FAIL sobre todo en latencia; el fail rate sigue en la salida estándar de k6.

## Estado

Aceptado
