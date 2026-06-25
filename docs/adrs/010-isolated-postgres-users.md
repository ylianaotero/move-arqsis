# ADR 008: Aislamiento físico de la base de datos de identidades (postgres-users)

## Contexto

El API Gateway necesita mapear el `email` contenido en el JWT (validado por Auth0) contra un identificador interno opaco (`id`) y un `rol` dentro de nuestro dominio. Tradicionalmente, esta tabla de `users` reside en la base de datos transaccional central junto al resto de entidades del sistema (reservas, pagos, traslados).

## Decisión

Se optó por desplegar un contenedor PostgreSQL físicamente separado (llamado `postgres-users` en la topología de `docker-compose.yml`) dedicado única y exclusivamente a almacenar las identidades, credenciales de semilla y mapeos del API Gateway.

Además, se implementó un patrón de arranque en el API Gateway de tipo **"Fail-Fast"**: durante su inicialización, el Gateway verifica activamente la conexión a esta base de datos antes de levantar su servidor HTTP; si la conexión a `postgres-users` falla o expira tras repetidos intentos limitados por un pool estricto (patrón Bulkhead), el Gateway colapsa con un código de error y no arranca en absoluto.

Durante la operación en caliente, si la base de datos sufre una caída temporal o timeout, el middleware de autenticación fue programado para operar bajo un esquema **"Fail-Closed"**, rechazando proactivamente todas las peticiones entrantes con un error de servidor interno (`500 Internal Server Error`) en lugar de evadir la verificación de seguridad.

## Justificación

Esta decisión materializa la táctica de **"Fault Isolation"** o Prevención de Propagación de Fallos (SAP 4e, Availability). Aislar físicamente la base de datos de identidades de la base transaccional (`postgres` de negocio) asegura que un pico masivo de carga o un bloqueo (deadlock) que sature las conexiones de las tablas operacionales (ej: múltiples transacciones pesadas F2 o telemetría F14) **no ahogue** el pool de conexiones del API Gateway. El Gateway siempre tendrá recursos de base de datos libres para seguir autenticando a los usuarios, manteniendo operativas otras áreas del sistema.

El patrón de arranque "Fail-Fast" previene un estado latente de tipo "Zombie". Si el Gateway arrancara sin la base de usuarios disponible, aceptaría conexiones HTTP pero denegaría el acceso a todo el tráfico porque no podría leer los roles, confundiendo a los balanceadores de carga o clientes. Al forzar un colapso rápido de arranque, el orquestador (como Docker Compose o Kubernetes) puede detectar la falla inmediatamente en los "healthchecks" y reiniciar el servicio o alertar al operador F21.

El patrón "Fail-Closed" prioriza la Integridad y Confidencialidad por encima de la Disponibilidad. Ante la imposibilidad técnica de comprobar si un usuario es administrador o chofer (por caída de base temporal), la posición más segura por defecto es cerrar todas las puertas.

## Estado

Aceptado

## Consecuencias

**Positivas:**
1. **Separación arquitectónica de responsabilidades:** el API Gateway es dueño absoluto y aislado de sus datos de identidad, sin compartir clúster con la lógica Core.
2. **Resiliencia extrema:** una caída o saturación de la base de datos transaccional de negocio no afecta los recursos del proceso de autorización perimetral.
3. El patrón "Fail-Fast" acorta los tiempos de detección de fallos de infraestructura a nivel de orquestación.

**Negativas:**
1. **Penalidad de recursos:** mayor consumo de memoria RAM y almacenamiento en disco en el host al tener que ejecutar y mantener una instancia de PostgreSQL 16 adicional completa (procesos postmaster, WAL, shared buffers).
2. **Duplicación de esfuerzos de despliegue:** se vuelve necesario mantener configuraciones adicionales de migraciones aisladas (el contenedor one-shot `migrate-api`) y scripts dedicados a esa base en particular (`001_users_schema.sql`).
