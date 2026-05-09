# Guía para agentes de código — proyecto MOVE

Este archivo cumple un doble rol: orientar a **Cursor (y herramientas similares)** y documentar ante la letra del obligatorio los **mecanismos usados para instruir agentes** (§ 1.7 — uso de agentes de desarrollo).

## Qué es el proyecto

Sistema **MOVE** para el obligatorio de la materia Arquitectura de Software en ORT: clientes empresa/particular, reservas, cotización, pagos, traslados, telemetría GPS y roles operador/administrador.

## Stack y comandos

| Acción | Comando |
|--------|---------|
| Compilar todos los workspaces | `npm run build` |
| Typecheck | `npm run typecheck` |

- Monorepo **npm workspaces** (`package.json` raíz).

## Arquitectura y decisiones

- **ADRs** en [`docs/adrs/`](docs/adrs/): fuente de verdad para decisiones significativas. Antes de cambiar límites entre módulos o patrones globales, leer el ADR relevante.
- Referencia teórica del curso: **SAP 4e** (*Software Architecture in Practice*).
- **Constitución Spec Kit** (principios de gobierno del proceso spec-driven): [`.specify/memory/constitution.md`](.specify/memory/constitution.md).

## GitHub Spec Kit (Specify)

El repo está inicializado con **Spec Kit** y la integración **Cursor**:

| Artefacto | Ubicación |
|-----------|-----------|
| Constitución | `.specify/memory/constitution.md` |
| Plantillas (spec / plan / tasks) | `.specify/templates/` |
| Scripts bash (features, prereqs, etc.) | `.specify/scripts/bash/` |
| Skills Cursor (`/speckit-*`) | `.cursor/skills/speckit-*/SKILL.md` |
| Reglas Cursor (contexto Spec Kit) | `.cursor/rules/specify-rules.mdc` |

Flujo habitual para una feature nueva: **`/speckit-constitution`** (si hay que ajustar principios) → **`/speckit-specify`** → **`/speckit-plan`** → **`/speckit-tasks`** → **`/speckit-implement`**. Opcionales: **`/speckit-clarify`**, **`/speckit-analyze`**, **`/speckit-checklist`**.

Las especificaciones por feature suelen vivir bajo `specs/<número>-<nombre>/` una vez creadas con los scripts o skills (no commitear borradores incompletos como si fueran definitivos sin revisión humana).

### CLI `specify` (opcional)

Para re-inicializar o actualizar scaffolding en otro entorno, usar la guía oficial: [github/spec-kit](https://github.com/github/spec-kit). Ejemplo con entorno virtual:

```bash
python3 -m venv .venv-specify
source .venv-specify/bin/activate
pip install git+https://github.com/github/spec-kit.git
specify init --here --integration cursor-agent --force --no-git
```

(No versionar `.venv-specify` ni clones temporales del repo spec-kit.)

## Reglas para el agente

1. **No inventar requisitos**: atarse a ADRs y specs del repo.
2. **Cambios mínimos**: evitar refactors masivos no pedidos.
3. **Coherencia**: naming y estructura alineados al código existente.
4. **Seguridad**: no commitear secretos; respetar `.gitignore` para `.env`.

## Agentes y herramientas (referencia para documentación de curso)

Actualizar esta lista si el equipo incorpora más herramientas:

| Herramienta | Uso típico |
|-------------|------------|
| Cursor Agent | Implementación, refactors, documentación |
| GitHub Spec Kit | Especificación dirigida por specs (`/speckit-*`) |

**Contexto de uso de IAG** (según pautas generales del obligatorio): borrador de código, exploración de diseño, refactor asistido, revisión de consistencia con ADRs; siempre con **revisión humana** antes de considerar entregable. Todo lo que llegue a develop debe haber sido desarrollado completamente por el equipo o, si fue hecho con ayuda de la IAG, debe haber sido revisado y aprobado.

## Referencia rápida obligatorio — § 1.7

El repositorio debe incluir los artefactos para instruir agentes y deben estar **referenciados en la documentación**. Este `AGENTS.md` es el índice principal; además: `.cursor/rules/specify-rules.mdc`, skills bajo `.cursor/skills/`, y `.specify/` para Spec Kit.
