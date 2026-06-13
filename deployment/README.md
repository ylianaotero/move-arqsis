# Deployment

Topología de despliegue de la arquitectura *service based* (ver [ADR 002](../docs/adrs/002-service-based-architecture.md)):

| Servicio    | Contiene              | Puerto | Imagen / Dockerfile             |
| ----------- | --------------------- | ------ | ------------------------------- |
| `core`      | `CoreModule` (`bookings` + `catalog`) | 3000   | `deployment/Dockerfile.core`    |
| `transfers` | `transfers`           | 3100   | `deployment/Dockerfile.transfers` |

`core` levanta `modules/core/src/server.ts`, que compone los módulos de negocio `bookings` y `catalog` (carpetas dentro de `modules/core/`) como una sola unidad desplegable usando `createCoreModule()`, reutilizando la fachada HTTP `@move/api`. `core` y `transfers` corren en contenedores separados (aislamiento de fallos/carga a nivel de proceso, R7/R8) y comparten una misma base de datos relacional (`BD1`). `payments` y `telemetry` quedan fuera de esta rama.

## Correr en local (sin Docker)

Desde la raíz del repo:

```bash
npm install
npm run build

npm run core:dev        # servicio core en http://localhost:3000
npm run transfers:dev   # servicio transfers en http://localhost:3100
```

Health checks:

```bash
curl http://localhost:3000/health
curl http://localhost:3100/health
```

## Correr con Docker

```bash
docker compose -f deployment/docker-compose.yml up --build
```

## Comunicación entre servicios

La comunicación entre contenedores que necesite asincronía (por ejemplo auditoría o telemetría) se hará por **eventos**. El `EventBus` vive en `@move/shared` como puerto reutilizable, pero hoy no se usa para conectar `bookings` con `catalog`: ambos están dentro de `core` y se comunican in-process por puertos/adaptadores.

El `broker` y la base `BD1` están comentados en `docker-compose.yml` como paso siguiente. Ningún servicio debería leer las tablas internas de otro: cuando un dato cruce límites de servicio, tiene que hacerlo por evento o por un contrato explícito (propiedad de tablas por servicio, ADR 002).
