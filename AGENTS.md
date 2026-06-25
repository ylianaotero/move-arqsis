# Guía para agentes — proyecto MOVE

Este archivo cumple un doble rol: orientar a los **asistentes de código** que usa el equipo (**Cursor**, **Gemini**, u otros) y documentar ante la letra del obligatorio los **mecanismos usados para instruir agentes** (§ 1.7 — uso de agentes de desarrollo).

### Cursor y Gemini

- **Cursor**: además de este archivo, aplica la regla persistente [`.cursor/rules/move-project.mdc`](.cursor/rules/move-project.mdc) (`alwaysApply`).
- **Gemini** (IDE, CLI o web): incluir **`AGENTS.md`** y, cuando el cambio sea arquitectónico, los **ADR** pertinentes en el contexto (@ archivo, adjuntos o instrucciones equivalentes), porque Gemini no lee `.cursor/rules/` solo por estar en el repo.

## Qué es el proyecto

Sistema **MOVE** para el obligatorio de la materia Arquitectura de Software en ORT: clientes empresa/particular, reservas, cotización, pagos, traslados, telemetría GPS y roles operador/administrador.

## Stack y comandos

| Acción | Comando |
|--------|---------|
| Compilar todos los workspaces | `npm run build` |
| Typecheck | `npm run typecheck` |

- Monorepo **npm workspaces** (`package.json` raíz).

## Principios de gobierno (constitución del proyecto)

### I. Decisiones arquitectónicas explícitas

Toda decisión que afecte límites entre módulos, estilos arquitectónicos, tácticas relevantes para RNFs o alternativas descartadas debe quedar registrada en un **ADR** bajo `docs/adrs/`, alineada con el marco de referencia del curso (**SAP 4e**, *Software Architecture in Practice*) cuando corresponda. Los ADRs los define el equipo, no la IAG. La IAG debe **consultar siempre los ADRs existentes** al sugerir algo, para no ir en contra de los acuerdos y decisiones que el equipo tomó.

### II. Organización service-based

El código se organiza según la **arquitectura orientada a servicios** acordada en los ADRs (p. ej. `api`, `bookings`, `catalog`, `transfers`, `telemetry`, `payments` como unidades lógicas). Los paquetes compartidos viven en `packages/` (p. ej. `@move/filters`). No se introduce granularidad tipo microservicio.

### III. Requisitos no funcionales conscientes

Los requisitos no funcionales de la letra (tiempos de respuesta, disponibilidad, etc.) que el equipo considere fundamentales para el diseño (*architecturally significant requirements*) deben quedar plasmados en **ADRs u otra documentación del equipo**. La IAG **no** puede decidir sola qué atributo de calidad o RNF es más relevante ni priorizar por ejemplo la performance por iniciativa propia: esas son decisiones del equipo según su criterio y lo aprendido en el curso.

### IV. Simplicidad y evolución

No se agregan implementaciones complejas “porque sí”. Si una solución simple es buena solución, no se suman patrones complejos sin justificación.

### V. Calidad de código y revisionabilidad

El código debe estar en **TypeScript** y seguir buenas prácticas de **Node.js**.

## Arquitectura y referencias

- **ADRs**: [`docs/adrs/`](docs/adrs/) — fuente de verdad para decisiones significativas.
- **Referencia teórica**: **SAP 4e** (*Software Architecture in Practice*).

## Uso de IAG y agentes de desarrollo

- El contenido generado por IA debe ser **revisado y aprobado** por el equipo.
- Los artefactos que instruyen agentes son este **`AGENTS.md`** (válido para **todo el equipo**, cualquier herramienta) y las reglas bajo **`.cursor/rules/`** (solo Cursor). Deben mantenerse **coherentes con los ADRs** y citarse en la documentación de entrega según la letra.
- Las capacidades mayores pueden documentarse donde acuerde el equipo (**ADRs**, `docs/`, etc.).

**Contexto de uso de IAG** (pautas generales del obligatorio): borrador de código, exploración de diseño, refactor asistido, revisión de consistencia con ADRs; siempre con **revisión humana** antes de considerar entregable. Lo que llegue a la rama principal de trabajo debe haber sido desarrollado por el equipo o, si hubo ayuda de IAG, **revisado y aprobado** por el equipo.

## Gobierno de este documento

- Estos principios predominan sobre prácticas no escritas.
- En conflicto entre código y un **ADR vigente**, se corrige el código **o** se actualiza el ADR con justificación. En el historial de Git de `docs/adrs/` queda la evolución de esas decisiones.

## Reglas operativas para el agente

1. **No inventar requisitos**: atarse a la letra del obligatorio, a los ADRs y a la documentación existente en el repo.
2. **Cambios mínimos**: evitar refactors masivos no pedidos.
3. **Coherencia**: naming y estructura alineados al código existente.
4. **Seguridad**: no commitear secretos; respetar `.gitignore` para `.env`.
5. **Language**: All source code, configurations, and code comments MUST be written exclusively in English.

## Herramientas del equipo (referencia § 1.7)

| Herramienta | Rol típico |
|-------------|------------|
| Cursor | IDE + agente; usa `AGENTS.md` + `.cursor/rules/move-project.mdc`; creación de todos los tests unitarios. |
| Gemini | Asistente en IDE, CLI o web; usar `AGENTS.md` (+ ADRs en contexto manualmente) |

Actualizar la tabla si incorporan otro proveedor.

## Referencia obligatorio — § 1.7

El repositorio debe incluir los artefactos utilizados para instruir agentes y deben estar **referenciados en la documentación de entrega**. Índice principal compartido: **`AGENTS.md`**. Quienes usen **Cursor** también cuentan con **`.cursor/rules/`**. Quienes usen **Gemini** deben **añadir explícitamente** este archivo (y los ADRs que apliquen) al contexto de cada sesión relevante.
