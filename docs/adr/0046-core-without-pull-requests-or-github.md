# ADR-0046: Keep the core independent of PRs and GitHub

- Status: Accepted
- Date: 2026-12-26
- Splits Core from ADR-0004 into the core and integrations. Extends "a board's subject is a change" from ADR-0040 into a principle for the whole design

## Context

ADR-0040 made a board's subject a change between two commits, not a PR. However, it did not state as a design principle that we do not assume a PR. As a result, designs organized around the PR number remained, such as branching the storage location and where files go within a publish target, and we nearly repeated them in new designs.

If we assume a PR, we always have to treat changes made before opening a PR (#169) and changes managed outside GitHub as exceptions.

## Decision

- **Make the core work without knowing about PRs or GitHub.** The core covers change data and schemas, analysis, narrative verification, rendering, and saving boards.
- **The unit the core operates on is a change identified by repository, base SHA, and head SHA.** Do not use the PR number as an identifier, as a storage location, or to branch processing.
- **Put everything specific to PRs and GitHub in integrations.** This includes collecting from PRs, the GitHub API, GitHub Pages, PR comments, and checking a PR's head.
- **Keep dependencies one-way, from integrations to the core.** The core must not import integrations.
- **Pass PR information through the core only as optional information that a change may have (ADR-0040).** This is so we can pass the title and body to the AI and display them on the board. All core processing works without it.
- **Alternatives not taken**
  - Building with the assumption of a PR and adding changes without a PR later. Changing storage locations or URL shapes after publishing breaks users' links and data.
  - Splitting integrations into a separate package right now. We do not need to distribute them separately yet (ADR-0004). What we want to keep is the direction of dependencies, and we can keep that inside the same package.

## Consequences

- The entry points and publish targets available in v0.1 remain GitHub PRs only (ADR-0028). This is the scope of the integrations we provide, not a constraint of the core.
- A new entry point or publish target only needs a new integration; we can build it without changing the core.
- Parts of the current code still do not match this decision. We will change the storage-location branching to the form decided in ADR-0047, and handle the rest in Issues.
