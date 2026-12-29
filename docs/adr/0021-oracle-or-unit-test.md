# ADR-0021: Separate promises that belong in oracles from those that belong in unit tests

- Status: Accepted
- Date: 2026-12-19

## Context

ADR-0010 decided to verify core invariants, state transitions, and verification logic (analyze, validate, publish, and server) with oracles. As the number of oracles grew, `oracle-gaps` slowed down and began exceeding 17 to 25 minutes in CI (#95).

When we measured it, individual oracle run times were not what determined the total time.

- Every oracle file finishes within 2 seconds on its own.
- Each time `oracle-gaps` creates a mutation, it runs the oracles that own that code. The total time is roughly determined by "number of mutations × number of owning oracles".
- Handwritten mutants (`oracles/mutants/*.json`) reload and run each owning oracle file in full. Auto-generated mutations take a median of 0.2 seconds each, while handwritten mutants take 3 to 30 seconds each. As of #95, 132 handwritten mutants accounted for about 44% of all time spent on mutations.
- Even promises that do not warrant an independent model, such as test fakes, mapping tables, and pattern lists, had oracles and handwritten mutants attached to them.

## Decision

- **Put in oracles only promises worth checking for gaps with random inputs and an independent model.**
  - Examples: untrusted external inputs, set or graph computations, and combinations of multiple rules.
- **Put all other promises in Vitest unit tests.** Write them as table-driven tests, and use fast-check directly where needed.
  - Examples: test fakes, mapping tables and boolean checks, standalone pure functions, and pattern lists (which forms to count and which not to).
  - Protect pattern lists by listing lines that should be counted and lines that should not for each regular expression alternative. Do not protect them with handwritten mutants.
- **Limit handwritten mutants to defects that auto-generated mutations cannot produce and that a law should catch.**
- **When moving an oracle down to a unit test, meet the following requirements.**
  - Removing a law from the lock file is a change to a law, so get approval from a person (ADR-0011, ADR-0017).
  - The replacement unit tests must fail on all handwritten mutants from the removed oracle and on all representative mutations to that code. Apply them one by one to verify, and write the results in the PR.
  - Keep `oracle-gaps` at 0 unresolved gaps. If moving an oracle down would leave a call from code owned by another oracle unchecked by any oracle, keep that law as a lightweight oracle without changing its wording. Example: we kept `schema-definition-files` in a form that calls only `analyzePr`.
- **Adopt changes meant to reduce run time only after measuring their effect.**
  - Do not use the `oracle-gaps` cache (`evidence.sqlite` in `%TEMP%`) when measuring. With the cache, false `unreached` results can appear right after the number of mutations changes.
  - Collect per-phase timings with `ORACLE_GAPS_PROFILE`.
  - Do not adopt a change that weakens any protection when its effect falls within run-to-run noise.
- **Alternatives not taken**
  - Changing the `module-dependency` oracle to call `detectNewModuleDependencies` directly. This saves about 12 seconds and requires rewriting the law's limits.
  - Narrowing the code owned by `risk-file-roles` to individual functions. No oracle would remain to observe the calls from `analyzePr` to each decision function. The time saved also fell within run-to-run noise.

## Consequences

- This ADR supplements the line ADR-0010 draws between "Oracles" and "Plain Vitest" with the criteria above. Even within analyze and validate, parts that fall under unit tests by the criteria above belong in unit tests. No other decisions in ADR-0010 change.
- Using these criteria, we moved the `fixed-clock`, `constraint-signals`, and `render-safety` oracles to unit tests (#105). We moved the 111 handwritten mutants for `verification-changes` to `src/core/analyze/verification-changes.test.ts` (#106).
- Because there are fewer oracles, specification changes become harder to see from the law lock-file diff alone. Read unit test table diffs during review as well.
