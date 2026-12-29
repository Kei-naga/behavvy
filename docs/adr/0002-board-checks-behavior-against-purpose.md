# ADR-0002: The board checks behavior against purpose and shows verification backing

- Status: Accepted
- Date: 2026-12-14

## Context

Summarizing a diff to make it easier to read does not guarantee quality. Defects hide in the details that the summary cut. It is more reliable to guarantee the correctness of code through mechanical verification. What a person should judge is whether the behavior matches the purpose and whether the verification expresses the intent (`docs/CONCEPT.md` §2, §5).

## Decision

- **Center the board on how behavior changes (As-Is → To-Be) map to the purpose.**
  - Show, as drift, behavior changes that neither the purpose nor the PR description explains.
  - Also show, as drift, changes that the description mentions but that are not implemented.
- **Behavior first, code as evidence (Behavior-First, Code-as-Evidence).** Make changes to externally observable behavior, inputs and outputs, state transitions, and the experience of users and callers the subject. Link files and line ranges as evidence and drill-down destinations.
- **Show verification backing.**
  - For each changed behavior, show whether automated verification (types, tests, oracles, or contract tests) protects it.
  - Show changes to verification itself (additions, removals, expected-value changes, and disabling).
  - Show, as places where a person needs to judge, behavior changes that are not backed.
- **Show specification and constraint changes separately from code changes.** This covers public APIs, data structures, configuration, permissions, dependencies, CI/deployment, and architecture boundaries. Highlight changes that are hard to reverse (migrations and public contracts).
- **Separate fact from inference.** Visually distinguish facts produced by deterministic analysis from AI inferences. Always attach evidence to every claim.
- **Make each board a single, self-contained HTML file.**
  - It opens offline and has no external dependencies.
  - You can grasp the material for judgment from the overview alone and drill down in purpose-specific views.
  - Every section remains readable when JS is disabled or when printed.
- **What the board will not do**: Treat a diff summary as a substitute for checking the code. Make approval or merge decisions.
- **Post only one comment per PR, and update it by overwriting.** Include only the summary, signals worth attention, and a link to the board.

## Consequences

- The narrative, facts, and board schemas and rendering must be able to represent verification backing and specification and constraint changes. Track the remaining implementation work in Issues.
- Treat "Key changed files" not as an instruction on reading order, but as the files to follow first as evidence for behavior.
