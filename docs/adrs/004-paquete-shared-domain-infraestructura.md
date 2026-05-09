# ADR 004: Paquete `shared`: separación entre dominio e infraestructura

El obligatorio exige un backend coherente con Node/TypeScript, integraciones (bases de datos, pasarelas, GPS simulado, OAuth), y **documentación de decisiones** acorde a Views & Beyond. Varias partes del sistema compartirán conceptos estables (identificadores de reserva/traslado, eventos de dominio, errores comunes) sin arrastrar dependencias de frameworks hacia el núcleo semántico. Sin reglas claras, la carpeta `packages/shared` puede degenerar en un acoplamiento global difícil de mantener.

## Decisión

Reservamos **`packages/shared/domain`** para tipos y reglas **sin dependencias de infraestructura** (sin imports de drivers HTTP, ORM, SDK de pagos o Redis): modelos y contratos que otros paquetes pueden usar desde casos de uso o dominio. Reservamos **`packages/shared/infrastructure`** para utilidades transversales de **infraestructura** (logging, métricas, serialización común, helpers de configuración) que sí pueden depender de librerías técnicas, siempre que no introduzcan reglas de negocio del dominio MOVE. Los módulos bajo `modules/` siguen la separación interna dominio / aplicación / infraestructura / interfaces cuando implementen Clean Architecture; `shared` solo centraliza lo genuinamente **reutilizable** y estable.

## Justificación

- **SAP 4e**, cap. 8 (*Modifiability*): tácticas como *restrict dependencies* y *intermediaries* se apoyan en que el dominio no dependa de detalles de implementación; una partición `domain` vs `infrastructure` en shared refuerza esa táctica a escala de monorepo.
- **SAP 4e**, cap. 22: los ADRs y las vistas de módulo deben poder apuntar a un lugar único de contratos compartidos sin mezclar policy con detalle técnico.
- **Letra:** múltiples RFs comparten conceptos (reserva, traslado, categoría MOVE); centralizar tipos en **domain** reduce divergencia; R6/R4 (seguridad y observabilidad) suelen materializarse en **infrastructure** transversal.
- **Alternativas rechazadas:**
  - **Un solo `shared` plano:** invita a importar Prisma/Express desde cualquier sitio y erosiona límites.
  - **Sin shared (copiar tipos):** duplicación y riesgo de inconsistencia entre módulos para el mismo concepto de la letra.

## Estado

Aceptado

## Consecuencias

**Positivas:** importaciones predecibles (`@move/shared/domain` vs infra); revisión de PRs más simple (“¿esto es policy o cable?”).

**Negativas:** hay que vigilar que `domain` no crezca con “utilidades” que en realidad son de presentación o persistencia; revisar periódicamente si un tipo debe vivir en un módulo acotado en lugar de shared.
