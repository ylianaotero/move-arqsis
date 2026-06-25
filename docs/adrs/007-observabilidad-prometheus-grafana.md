# ADR 007: Observabilidad con métricas Prometheus y dashboard Grafana (R4)

El obligatorio exige registrar eventos, errores e interacciones con servicios externos, y permitir visualizar métricas mediante un dashboard o endpoint (R4). MOVE ya publica eventos de dominio relevantes vía RabbitMQ y expone APIs HTTP en varios servicios desplegables (ADR 002).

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

### 4. Logging estructurado

Los servicios usan `pino` (JSON a stdout) para logs de auditoría, eventos de dominio y fallos en integraciones externas. Los logs se consultan con `docker compose logs`.

## Justificación

El R4 pide registrar eventos, errores e interacciones con servicios externos, y permitir visualizar métricas mediante un dashboard o un endpoint (por ejemplo, cantidad de pedidos por categoría, requests por minuto de un endpoint concreto, u otras series que ayuden a verificar 
el estado del sistema). La solución adoptada cubre ambos puntos: el endpoint `/metrics` en cada servicio expone el estado actual en texto plano, de forma que se puede consultar con `curl` o dejar que otro componente lo lea periódicamente. Para la parte de dashboard elegimos 
Prometheus y Grafana: son herramientas de código abierto y gratuitas, ampliamente usadas, con imágenes oficiales para Docker y configuración mínima (un archivo de scrape y provisioning de datasource + dashboard) sin tener que desarrollar ni mantener una UI propia en cada servicio.

Registrar métricas por servicio desplegable y no solo en el gateway responde a la arquitectura service-based (ADR 002): ante carga o fallos parciales (R7/R8) se puede identificar qué contenedor degrada, mientras Prometheus scrapea únicamente los procesos alcanzables en la red `internal`. 
Por último, concentrar logger, middleware HTTP, registry y observadores de eventos en `packages/shared/infrastructure` (ADR 004) evita duplicar nombres de métricas y comportamiento transversal entre `api`, `core`, `transfers`, `telemetry` y `payments`, manteniendo un contrato único para 
logs estructurados, contadores de dominio y latencia de integraciones externas.

## Estado

Aceptado

## Consecuencias

**Positivas**

1. Historial de métricas sobrevive reinicios de los servicios mientras persista el volumen de Prometheus, y no necesitamos otra base de datos.
2. Dashboard listo para demo sin herramientas adicionales.
3. `subscribeAll` del EventBus y wrappers de publicación alimentan las mismas métricas de dominio.

**Negativas**

1. Labels con muchos valores distintos (`route`, `category_id`) pueden multiplicar series en Prometheus y consumir más memoria/disco. En MOVE mitigamos rutas con plantillas (`:id`), pero conviene no etiquetar con IDs de negocio sin límite.
2. Los logs quedan en stdout; no hay agregación centralizada (Loki).
3. Prometheus y Grafana se publican en `9090` y `3001` para la demo, con credenciales por defecto. En producción habría que restringir acceso o no exponer esos puertos al host.
