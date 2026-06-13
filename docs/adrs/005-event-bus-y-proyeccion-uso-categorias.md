# ADR 005: Registro de uso de categorias para F8 y EventBus reutilizable

## Contexto

F8 permite que el administrador gestione categorias MOVE y reglas asociadas en runtime. Para mantener integridad, una categoria o regla no deberia eliminarse si ya fue usada por una reserva historica.

Una alternativa simple era que `catalog` consultara directamente el repositorio de `bookings`. Eso resolvia el caso pero introducia una dependencia: `catalog` pasaria a conocer detalles de reservas, y `bookings` ya usa datos de `catalog` para los bienes preregistrados de empresas (F4.2). Esa relacion bidireccional nos parece poco ideal porque aumenta el acoplamiento entre modulos. Ademas, al momento de desarrollar los requerimientos iniciales (justamente como el flujo de reservas y manejo de categorias), nosotros usamos repositorios in-memory, y esta dependencia bidireccional dificultaría reemplazar los repositorios in-memory por una base de datos real.

Como `bookings` y `catalog` forman parte del mismo servicio `core` y corren en el mismo proceso, no necesitamos una cola o pub/sub entre ellos.

## Decisión

Para F8, `bookings` define el puerto `UsedCategoryMarker`. Al crear una reserva, marca los `categoryIds` resueltos de sus bienes a traves de ese puerto.

`catalog` expone una implementacion de ese puerto desde el bootstrap, respaldada por su proyeccion local `CategoryUsage`. Los casos de uso de F8 (`ManageCategories` y `ManageCategoryRules`) consultan esa proyeccion a traves del puerto `RuleUsageChecker` para rechazar borrados que romperian la integridad historica.

Mantenemos además un `EventBus` en `packages/shared/application` y una implementacion `InMemoryEventBus` en `packages/shared/infrastructure`, pero no lo usamos para comunicar `bookings` con `catalog`. Queda disponible para futuros flujos asincronos como auditoria, telemetria o integraciones entre contenedores.

El modulo de observabilidad (audit log y metricas) aún no tiene su ADR, pero hemos conversado utilizar un bus de eventos para dicha funcionalidad. El bus queda preparado para reutilizarse en ese futuro trabajo, pero F8 no depende de ningun consumidor de observabilidad ni de una cola.

## Justificación

El puerto `UsedCategoryMarker` deja el acoplamiento en el borde de integracion:

1. `bookings` no importa `catalog`, solo conoce un puerto de salida.
2. `catalog` no consulta repositorios internos de `bookings` sino mantiene su propio modelo de datos `CategoryUsage`.
3. `core` cablea los modulos y conecta el puerto con el adaptador concreto.

Esto conserva la independencia de los modulos y facilita cambiar la persistencia in-memory por una base de datos real. Cuando exista una base de datos, `CategoryUsage` puede persistirse como tabla sin cambiar los casos de uso de F8. Evitamos introducir una cola dentro de una misma unidad ejecutable.

## Estado

Aceptado

## Consecuencias

**Positivas:**

1. Evita dependencias directas entre `catalog` y la persistencia de `bookings`.
2. Permite que F8 tenga un guard de integridad real, basado en reservas creadas.
3. Evita usar cola/pub-sub entre módulos que corren en el mismo proceso.
4. La proyeccion local puede migrar a una tabla real sin cambiar el contrato del caso de uso.
5. Mantiene el EventBus compartido disponible para auditoria/telemetria futura.

**Negativas:**

1. `bookings` queda acoplado a un puerto adicional (`UsedCategoryMarker`).
2. Si en el futuro `bookings` y `catalog` se separan en contenedores distintos, habrá que reemplazar ese adaptador directo por un contrato remoto o un broker.
