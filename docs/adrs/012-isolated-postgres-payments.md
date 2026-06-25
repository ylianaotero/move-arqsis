# ADR 010: Aislamiento físico de la base de datos de pagos (postgres-payments)

## Contexto

El sistema `MOVE` sigue una arquitectura orientada a servicios y requiere manejar un módulo específico de Pagos (`payments`). Esta unidad lógica almacena un historial y registro auditable de transacciones, intenciones de pago, tokens del proveedor externo (Stripe) y la conciliación financiera de las reservas. Al tratarse de un dominio transaccional sumamente sensible, altamente auditable y de requerimientos regulatorios, se debatió si estos datos debían convivir en el esquema de la base central (`postgres` core) junto a catálogos, transferencias y telemetría, o si debían aislarse.

## Decisión

En concordancia con los principios de gobierno establecidos (ADR 002: Organización Service-based) y de manera análoga al aislamiento de datos ya implementado para el API Gateway y Auth0 (ADR 008: postgres-users), se decide desplegar un contenedor PostgreSQL físicamente separado dedicado única y exclusivamente al módulo de pagos (llamado `postgres-payments` en la infraestructura de contenedores).

El módulo `payments` gestionará su propio pool de conexiones y su propio esquema relacional (vía Prisma u otro ORM local al módulo). Sus tablas de negocio (ej. `Payment`) no tendrán relaciones de llave foránea (`Foreign Keys`) duras con las tablas del módulo central (`Bookings`).

La comunicación entre el `core` y el módulo de `payments` se realizará estrictamente de forma asíncrona mediante el Event Bus perimetral (publicación de eventos de dominio como `payment.updated`) y mediante llamadas HTTP locales (API REST interna entre microservicios) para crear el pago inicial.

## Justificación

Esta decisión promueve primariamente tácticas de **Modificabilidad y Mantenibilidad** (SAP 4e):
- **"Encapsulamiento y separar responsabilidades":** Asegura que el esquema de base de datos de pagos evolucione independientemente de la estructura del negocio central. Obliga a los desarrolladores a no realizar acoplamientos técnicos ocultos (ej: no pueden hacer un `JOIN` mágico en SQL entre Pagos y Reservas), forzando una separación limpia y el respeto absoluto a las interfaces de comunicación publicadas por el servicio.

Adicionalmente, apoya de forma crítica las tácticas de **Disponibilidad**:
- **"Aislamiento de fallos":** Si una avalancha de registros GPS o un cuello de botella de I/O satura o bloquea por completo la base de datos central (`core`), el módulo de pagos seguirá intacto e independiente. Será capaz de seguir recibiendo las notificaciones asíncronas externas de Stripe (Webhooks de pagos completados) de manera ininterrumpida y encolará internamente la conciliación, previniendo así pérdidas económicas por desincronización de eventos de terceros.

Por último, facilita la operación de **Seguridad y Auditoría**: al residir en una instancia separada, se le pueden aplicar al clúster de pagos políticas de retención, acceso a red (Firewall interno) y copias de seguridad (Backups) mucho más frecuentes y restrictivas que las aplicadas a la telemetría común, reduciendo la exposición al riesgo.

## Estado

Aceptado

## Consecuencias

**Positivas:**
1. Fuerte barrera arquitectónica (Fault Isolation), previniendo caídas en cascada ante bloqueos de base de datos.
2. Facilita la adopción de políticas de auditoría, cifrado at rest y respaldo especializado para datos transaccionales financieros.
3. Garantiza la fidelidad arquitectónica del diseño Service-Based pactado.

**Negativas:**
1. **Consumo de Recursos:** Penalización por mayor uso de memoria RAM, CPU y almacenamiento al tener que levantar y mantener otra instancia completa del motor PostgreSQL (`postmaster`, `wal`, buffers).
2. **Consistencia Eventual:** Invalida la posibilidad de usar transacciones locales de base de datos (`BEGIN...COMMIT`) que involucren reservas y pagos simultáneamente de forma ACID estricta. Obliga a resolver la consistencia distribuida de manera eventual (escuchando el evento `payment.updated` en el core y recién ahí actualizando el estado de la reserva).
