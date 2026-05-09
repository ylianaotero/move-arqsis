# Constitución del proyecto MOVE (Obligatorio Arquitectura de Software)

## Principios núcleo

### I. Decisiones arquitectónicas explícitas

Toda decisión que afecte límites entre módulos, estilos arquitectónicos, tácticas relevantes para RNFs o alternativas descartadas debe quedar registrada en un **ADR** bajo `docs/adrs/`, alineada con el marco de referencia del curso (**SAP 4e**, *Software Architecture in Practice*) cuando corresponda.

### II. Organización service-based

El código se organiza según la **arquitectura orientada a servicios** acordada en los ADRs (p. ej. `api`, `bookings`, `catalog`, `transfers`, `telemetry`, `payments` como unidades lógicas). Los paquetes compartidos viven en `packages/` (p. ej. `@move/filters`). No se introduce granularidad tipo microservicio sin justificación en ADR.

### III. Requisitos no funcionales conscientes

Los **RNFs de la letra** (p. ej. R1–R10) que actúan como *architecturally significant requirements* deben estar **trazados** en especificación, plan o ADRs. Optimizar sin medir o sin vínculo a un RNF explícito se considera deuda técnica hasta documentarse.

### IV. Simplicidad y evolución

Se prioriza **YAGNI** y cambios localizados. Los patrones (p. ej. Pipes & Filters, Strategy) se aplican donde la letra o los RNFs lo justifican, no de adorno.

### V. Calidad de código y revisionabilidad

TypeScript en modo estricto; convenciones de estilo acordadas con el curso (p. ej. guía npm si aplica). Cualquier integrante debe poder **explicar y defender** el código en la defensa.

## Obligatorio ORT

- El alcance funcional y los RNFs son los del **Obligatorio MOVE** (versión entregada en el curso).
- Gestión de código en **Git** según el flujo indicado por la materia (p. ej. GitFlow en la organización del curso).

## Uso de IAG y agentes de desarrollo

- El contenido generado por **inteligencia artificial** debe ser **revisado** por el equipo; la responsabilidad final es humana.
- Este repositorio incluye **artefactos que instruyen agentes** (véase `AGENTS.md` en la raíz, `.cursor/rules/specify-rules.mdc`, skills bajo `.cursor/skills/speckit-*`, y el material Spec Kit bajo `.specify/`). Deben mantenerse coherentes con los ADRs y citarse en la documentación de entrega según la letra (**§ 1.7**).

## Workflow Spec-Driven Development

Para nuevas capacidades mayores, el flujo recomendado es el de **GitHub Spec Kit**: principios en esta constitución → especificación (`/speckit-specify`) → plan técnico (`/speckit-plan`) → tareas (`/speckit-tasks`) → implementación (`/speckit-implement`), con clarificación (`/speckit-clarify`) cuando haya ambigüedad.

## Gobierno

- Esta constitución **predomina** sobre prácticas ad hoc no escritas.
- En conflicto entre código y un ADR vigente, se corrige el código **o** se actualiza el ADR con justificación explícita.
- Enmiendas: consenso del equipo + fecha en el pie de esta constitución.

**Versión**: 1.0.0 | **Ratificada**: 2026-05-09 | **Última enmienda**: 2026-05-09
