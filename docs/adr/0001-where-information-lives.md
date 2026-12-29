# ADR-0001: Where information lives and how to maintain ADRs

- Status: Accepted
- Date: 2026-12-14

## Context

AI agents treat all text in the repository as sources of equal weight. They do not distinguish old notes from current facts. Documents that describe the current structure or plans fall behind code changes and quietly go stale. Then that stale content gets used as truth.

## Decision

- **The source of truth for current behavior is what can be executed.** That means code, types, schemas, oracles/tests, configuration, and CI. Do not keep documents that re-explain them in prose.
- Limit documents in the repository to the following:
  - `docs/CONCEPT.md`: What we want to achieve and our principles (intent that rarely changes)
  - `docs/adr/`: Design decisions and their reasons
  - `AGENTS.md` / `CLAUDE.md`: Pointers, commands, and prohibitions for agents
  - `CONTRIBUTING.md`: A guide for external contributors
- **Put unimplemented features, remaining work, open items, schedules, and evaluation results in GitHub Issues.** Do not write plans in the repository.
- **Do not rewrite the body of an ADR after marking it Accepted.**
  - When changing a decision, write a new ADR.
  - On the old ADR, change only the Status line to `Superseded by ADR-NNNN`.
  - Number file names sequentially as `NNNN-kebab-case.md`.
- **Do not copy content. Reference it by path.** If the target disappears, you can detect it as a broken pointer. Copies quietly go stale.
- Keep `AGENTS.md` to about 50 lines, excluding the `@tanstack/oracles` template block. Before adding a line, ask, "Would an agent make a mistake without this line?"
- Principle for separating what goes where:

  | Location | What to write |
  |---|---|
  | Code | How |
  | Tests and oracles | What |
  | Commit log | Why |
  | Code comments | Why not |

## Consequences

- We retired `docs/DEVELOPMENT.md`, `docs/PROCESS.md`, and `docs/HARNESS.md`.
  - We moved the decisions to ADR-0002 through ADR-0012.
  - We moved unimplemented work and open items to Issues.
- Oracle authority points to ADRs instead of the retired documents.
- When you want to add a document, first consider whether you can express it as a test, type, or lint rule.
