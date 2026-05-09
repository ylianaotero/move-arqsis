# MOVE — Obligatorio Arquitectura de Software

Monorepo del sistema MOVE (curso ORT). workspaces npm: `packages/*`, `modules/*`.

## Comandos

```bash
npm install
npm run build
npm run typecheck
```

## Documentación de arquitectura

- **ADRs**: [`docs/adrs/`](docs/adrs/)
- **Guía para agentes de IA / Cursor**: [`AGENTS.md`](AGENTS.md) (inventario de artefactos § 1.7 del obligatorio)
- **Constitución Spec Kit**: [`.specify/memory/constitution.md`](.specify/memory/constitution.md)
- **Especificaciones de features**: [`specs/`](specs/) (se poblará con el flujo `/speckit-*`)

## Spec Kit (Specify)

El proyecto usa [GitHub Spec Kit](https://github.com/github/spec-kit): skills en `.cursor/skills/speckit-*` (invocación tipo `/speckit-specify`, `/speckit-plan`, …). Detalle en [`AGENTS.md`](AGENTS.md).

## Referencias obligatorio

- Enunciado y RNFs: material oficial del curso (**Obligatorio MOVE**).
- Uso de IAG y agentes: revisar § 1.7 y políticas de IAG del obligatorio; los artefactos para instruir agentes están listados en [`AGENTS.md`](AGENTS.md).
