# ADR-0004: Centralize deterministic processing in Core and share it across entry points

- Status: Accepted
- Date: 2026-12-14

## Context

There are 3 entry points for creating a board:

- Automatic generation (GitHub Actions)
- Manual generation (MCP)
- Team server

If each entry point implements analysis, verification, and rendering separately, the results drift.

## Decision

- **Centralize deterministic processing, schemas, and rendering in Core (a library and CLI).** The MCP server, GitHub Action, and team server share Core.
- **Pipeline**:
  1. collect: fetch the PR
  2. analyze: create facts with deterministic analysis
  3. narrative: an external AI writes it
  4. validate: verify the narrative
  5. render: create the board
  6. publish: publish the board
- **Start with a single package.**
  - Keep module boundaries between `core`, `cli`, `mcp`, and `server`.
  - Split it into a monorepo when separate distribution becomes necessary.
- **Use Zod as the source of truth for schemas** (facts, narrative, and board).
  - Generate runtime checks, types, and JSON Schema from Zod.
  - Include `schemaVersion` in stored data.
- **Support only GitHub as the SCM for now.** Access external services through ports (interfaces) so you can swap adapters.
- **Tech stack**: TypeScript / Node.js, npm, and Biome. Build the team server with Hono without a UI framework.
- **Distribution**: Distribute as OSS in the following 4 forms:
  - npm package
  - GitHub Action
  - Docker image for the team server
  - Claude Code plugin

## Consequences

- The same PR and SHA produce the same facts and verification results regardless of the entry point.
- `package.json` is the source of truth for dependencies and versions, and `src/` is the source of truth for module structure.
