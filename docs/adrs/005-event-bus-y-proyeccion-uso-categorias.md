# ADR 005: Event Bus y proyeccion de uso de categorias para F8

## Contexto

F8 permite que el administrador gestione categorias MOVE y reglas asociadas en runtime. Para mantener integridad, una categoria o regla no deberia eliminarse si ya fue usada por una reserva historica.

Una alternativa simple era que `catalog` consultara directamente el repositorio de `bookings`. Eso resolvia el caso pero introducia una dependencia: `catalog` pasaria a conocer detalles de reservas, y `bookings` ya usa datos de `catalog` para los bienes preregistrados de empresas (F4.2). Esa relacion bidireccional nos parece poco ideal porque aumenta el acoplamiento entre modulos. Ademas, al momento de desarrollar los requerimientos inciales (justamente como el flujo de reservas y manejo de categorias), nosotros usamos repositorios in-memory, y esta dependencia bidireccional dificultaría reemplazar los repositorios in-memory por una base de datos real.

## Decisión

Introducimos un `EventBus` en `packages/shared/application` y una implementacion `InMemoryEventBus` en `packages/shared/infrastructure`.

`bookings` publica el evento `bookings.created` cuando crea una reserva. El payload incluye los `categoryIds` resueltos de los bienes de la reserva.

`catalog` se suscribe a ese evento desde el bootstrap de API y actualiza una proyeccion local, `CategoryUsage`, que registra que categorias ya fueron usadas. Los casos de uso de F8 (`ManageCategories` y `ManageCategoryRules`) consultan esa proyeccion a traves del puerto `RuleUsageChecker` para rechazar borrados que romperian la integridad historica.

El modulo de observabilidad (audit log y metricas) aún no tiene su ADR, pero hemos conversado utilizar un bus de eventos para dicha funcionalidad, por lo que introducir esto ahora también sería útil para el futuro cuando desarrollemos este componente. El bus queda preparado para reutilizarse en ese futuro trabajo, pero F8 no depende de ningun consumidor de observabilidad.

## Justificación

El Event Bus deja el acoplamiento en el borde de integracion:

1. `bookings` no importa `catalog` sino que solo publica un evento de dominio compartido.
2. `catalog` no consulta repositorios internos de `bookings` sino mantiene su propio modelo de datos `CategoryUsage`.
3. `api` cablea los modulos, el bus y las suscripciones.

Esto conserva la independencia de los modulos y facilita cambiar la persistencia in-memory por una base de datos real. Cuando exista una base de datos, `CategoryUsage` puede persistirse como tabla sin cambiar los casos de uso de F8.

## Estado

Aceptado

## Consecuencias

**Positivas:**

1. Evita dependencias directas entre `catalog` y la persistencia de `bookings`.
2. Permite que F8 tenga un guard de integridad real, basado en reservas creadas.
3. Deja una base reutilizable para futuros consumidores de eventos.
4. La proyeccion local puede migrar a una tabla real sin cambiar el contrato del caso de uso.

**Negativas:**

1. Agrega una pieza de infraestructura (bus + suscripcion) que debe estar correctamente cableada.
2. La consistencia del read model depende de que los eventos se publiquen y procesen.
