# ADR 004: Paquete `shared`: separación entre dominio, aplicación e infraestructura

Es muy probable que varias partes del sistema compartan conceptos como modelos de dominio, modelos de logging, eventos, errores, etc. El paquete `shared` se creo para centralizar esos recursos en un mismo lugar, hacerlos fáciles de encontrar (y documentar), y evitar la repetición de código. 

Sin embargo, no queremos que los módulos queden atados de forma rígida a muchos paquetes internos (o a un único paquete gigante que importa todo), porque eso multiplica el impacto de cada cambio y ensucia las dependencias. Se busca evitar un acoplamiento fuerte con packages, porque un cambio en un paquete mal acoplado obliga a retocar a los modulos que lo consumen, y vuelve complejo mantener el codigo.


## Decisión

Reservamos **`packages/shared/domain`** para tipos y reglas reutilizables entre paquetes, pero sin dependencias de infraestructura. Aqui deben ir modelos que otros paquetes pueden usar desde casos de uso o dominio. Está fuertemente ligado al dominio del obligatorio, el sistema MOVE (por ejemplo, `MoveCategory`).

Reservamos **`packages/shared/application`** para **puertos/contratos técnicos** que los casos de uso de varios módulos necesitan, pero que no son conceptos del dominio MOVE. Son abstracciones que mantienen los casos de uso desacoplados de detalles concretos y fáciles de testear (por ejemplo `Clock` e `IdGenerator`, que evitan acoplar la lógica a `new Date()` o `crypto.randomUUID()`). No representan entidades del negocio, por eso no van en `domain`; tampoco son implementaciones, por eso no van en `infrastructure`.

Reservamos **`packages/shared/infrastructure`** para utilidades reutilizables de **infraestructura** (logging, métricas, serialización común, etc.) que sí pueden depender de librerías técnicas, siempre que no introduzcan reglas de negocio del dominio MOVE. Aquí viven las implementaciones concretas de los puertos de `application` (por ejemplo `SystemClock` y `UuidGenerator`). 

Los módulos bajo `modules/` pueden tener dentro sus propias carpetas para dominio, infraestructura y código. La idea de `shared` no es sustituir esas carpetas sino centralizar lo que realmente sea reutilizable entre modulos.


## Justificación

Muchos requerimientos funcionales comparten conceptos, como reserva, traslado y categorias. Centralizar estos tipos en el paquete compartido `domains` permite a los modulos acceder a ese mismo modelo unificado, reduciendo duplicación de código y posibilidad de haber inconsistencias enter como distintos modulos tratan estas entidades del dominio.

Por otro lado, algunos requerimientos dan la pauta de que hay conceptos de infraestructura compartida (por ejemplo logging, configuración de clientes HTTP o de colas, manejo de errores, etc.) que conviene centralizar sin meterlos en el dominio.

Al separar `shared` entre dominio, aplicación e infraestructura, podemos favorecer que el dominio no dependa de detalles de la implementación. La capa `application` actúa como nivel intermedio: define puertos (interfaces) que el dominio y los casos de uso consumen, mientras que las implementaciones concretas quedan en `infrastructure`. La infraestructura necesariamente nos acopla a la implementación, porque genera dependencias al recurso que estemos utilizando (Redis, Rabbit, etc.). Por modificabilidad, es útil no mezclar dominio, contrato e implementación.

## Estado

Aceptado

## Consecuencias

**Positivas:** 
1. Importaciones predecibles (`@move/shared/domain`, `@move/shared/application` y `@move/shared/infrastructure`).
2. Es mas claro saber si cambios en el código impactan solo lógica de negocio, dominio o implementacion mediante infraestructura.
3. Se reduce el código duplicado y las inconsistencias.

**Negativas:** 
1. Si no se tiene cuidado con qué cosas poner en `shared`, sobretodo en `shared/domain`, el paquete puede terminar con cosas que realmente no son reutilizadas, generando que los modulos importen funcionalidades o modelos que no necesitan al importar el paquete.
