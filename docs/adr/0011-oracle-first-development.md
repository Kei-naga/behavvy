# ADR-0011: Develop oracle-first, and have a person approve laws

- Status: Accepted
- Date: 2026-12-14

## Context

A person owns the promise of behavior (What). We can leave the implementation (How) to AI. To do that, we need to pin down the promise in words and verification first, and keep the implementation free within that scope.

## Decision

- **Define behavior as a law first.**
  - Write each law as a single "For every ..." sentence, and attach its authority and limits.
  - Start implementation only after a person approves the law.
  - Before approval, do not turn the working tree red with failing tests.
- **Follow the official `@tanstack/oracles` skill for the workflow.**
  1. explore
  2. design
  3. review
  4. evaluate-review
- **Distinguish between strengthening and changing a law.**
  - You may strengthen an approved law (reinforcing history, observation, or comparison) without approval.
  - When changing a promise, scope, premise, or limits, show the before-and-after diff and get approval from a person.
- **For bug fixes, record RED first.** Write a test that reproduces the bug against the code before the change, record the failure, and then fix it.
- **Keep improving owned code while keeping the oracles green.**
- **PR scope and merging**
  - Keep each PR to one feature or one group of laws.
  - Open PRs from short-lived branches and integrate them with merge commits.
  - Put the definition of done in the PR template.
- **Review order**
  - First read the diffs in `oracles/` and `tests/acceptance/` (What) and agree on the behavior.
  - Then read the implementation.

## Consequences

- A person's review focuses on the laws (specifications and constraints) and changes to them.
- The oracles, `oracle-gaps`, and `npm run check` handle checking the implementation.
