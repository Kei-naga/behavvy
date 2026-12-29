# ADR-0010: Test strategy

- Status: Accepted
- Date: 2026-12-14

## Context

As AI writes more code, having a person read and check it stops working. We therefore need to verify behavior promises mechanically, quickly, and deterministically (ADR-0002).

## Decision

- **Separate layers by the kind of verification.**
  - TanStack Oracles: Verify core invariants, state transitions, and verification logic (analyze, validate, publish, and server state and authorization) with laws, independent models, generated histories, and calibration.
  - Plain Vitest: Verify the other layers. This covers entry-to-exit acceptance, component unit tests, boundary contracts (schemas, MCP inputs and outputs, and recorded GitHub responses), and board HTML snapshots.
  - Do not use Gherkin.
- **Standardize the tools.**
  - Use Vitest as the single test runner.
  - Use `@tanstack/eslint-plugin-oracles` for oracle-specific linting. Use Biome for all other linting and formatting.
- **Routine checks do not connect to external services (GitHub, AI, or the network).**
  - Keep them fast and deterministic.
  - Use fixed timestamps, IDs, and generator seeds.
  - Make results independent of input order.
- **Connect to external systems through ports.**
  - Core accesses external systems through ports. Tests swap in fakes.
  - Verify adapters with contract tests against recorded responses.
  - Limit E2E tests against real services to scheduled and manual runs.
- **Do not use free-form AI output to decide whether a test passes or fails.**
  - In tests, use recorded narratives, intentionally broken narratives, and deterministic data produced by generators.
  - Measure generation quality separately as a score on a set of evaluation PRs.
- **Standardize the entry point.**
  - Make `npm run check` the shared entry point and a required CI check.
  - Keep `oracle-gaps` separate from `npm run check` because it takes time. Run it when you change oracles or owned code, in CI, and on a schedule, and require 0 unresolved gaps.
- **Fixtures** are limited to data from public repositories or data we create ourselves.

## Consequences

- `oracles/` and `tests/` are the source of truth for behavior promises.
- `package.json` is the source of truth for commands, and `.github/workflows/` is the source of truth for CI.
