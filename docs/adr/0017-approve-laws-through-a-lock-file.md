# ADR-0017: Approve oracle laws through a lock-file diff instead of on every edit

- Status: Accepted
- Date: 2026-12-16

## Context

ADR-0011 lets you strengthen an approved law (reinforcing history, observation, or comparison) without approval, and requires approval from a person only when changing a promise, scope, premise, or limits. On the other hand, ADR-0012 made every edit to `oracles/**` require approval every time. It erred on the safe side because machines cannot tell a strengthening from a change.

As a result, even a strengthening that does not change the law requires approval on every edit. When there are too many approvals, people start approving without reading the diff. That defeats the purpose of keeping the laws in a person's hands.

Every law is written in the form `oracleProperty({ id, law: { statement, authority, limits } })`.

## Decision

- **Store approved laws in `oracles/laws.lock.json`.**
  - List each law's `id`, `statement`, `authority`, and `limits` values, ordered by `id`.
  - Narrow what requires approval every time (`permissions.ask` in `.claude/settings.json`) from `oracles/**` to only this file. You may edit oracle files and `oracles/mutants/` without approval.
- **Compare the laws stated by the oracles against the lock file with `npm run test:laws` (`scripts/oracle-laws.mjs`).**
  - It fails on any difference: new laws, laws no longer stated by any oracle, changes to statement, authority, or limits, duplicate `id` values, or oracle files that cannot be loaded.
  - Include it in `npm run check` so that the Stop hook and CI block a failure.
  - Read laws as runtime values. A Vitest setup file (`scripts/oracle-laws-recorder.mjs`) replaces `oracleProperty` and records only the laws without running histories. This lets you compare even laws built from constants or expressions by their actual values, without parsing source code.
- **Do not provide a command that rewrites the lock file.**
  - `--print` only outputs the laws stated by the oracles in the lock-file format.
  - Write to the lock file as an edit that Safety Gate asks approval for. If a script wrote to it directly, it could change the lock file without going through Safety Gate.
- **Alternatives not taken**
  - Having Safety Gate inspect edit contents and ask for approval only on changes to a `law:` block. This misses full-file rewrites via Write and changes to an `authority` extracted into a constant.
  - Dropping per-edit approval and relying only on PR review. This brings back the loophole of loosening a law mid-task to make an oracle green.

## Consequences

- This ADR replaces ADR-0012's "require confirmation from a person every time before editing `oracles/**`" with "require confirmation from a person every time before editing `oracles/laws.lock.json`". The other decisions in ADR-0012 do not change.
- In a PR that changes a law, the change appears in the diff of `oracles/laws.lock.json`. During review, read this diff first ("Review order" in ADR-0011).
- Changes that weaken the model or checks without changing a law's statement are not stopped at edit time. `npm run test:gaps` and PR review catch these changes. The rule in `AGENTS.md` not to weaken oracles does not change.
- The source of truth is `scripts/oracle-laws.mjs` and `scripts/oracle-laws-recorder.mjs`. The behavior checks are in `tests/acceptance/harness/oracle-laws.test.ts` and `tests/acceptance/harness/safety-gate.test.ts`.
