# ADR-0027: Show export changes outside the public surface as file facts, not risks

- Status: Accepted
- Date: 2026-12-22
- Replaces the part of ADR-0025's decision that classifies export changes outside the public surface as `export-change` (low) and the note shown when no public surface is configured. The part that classifies public surface files as `public-api` (high) stays unchanged

## Context

ADR-0025 decided to emit an `export-change` (low) risk signal when an export changes outside the public surface. When we tried it on real PRs, it was not useful to readers (#84).

- Most ordinary PRs change exports, so a card appears for each file. Readers have no action they can take from those cards, and the risks they should look at get buried.
- That PR's type checking and CI catch whether callers inside the repository broke.
- At the same time, knowing which exports were removed, changed, or added gives clues to both a person reading the diff and the AI writing the board text. We do not want to discard the information itself.

## Decision

- **Treat export changes as facts on changed files, not as risk signals.** Give `facts.files[]` an `exportChanges` field with lists of `removed`, `changed`, and `added` names.
  - Attach it only to analyzed files that are neither tests nor documentation and whose exports changed. This does not depend on the public surface configuration.
  - What counts as an export change stays as defined in ADR-0025.
- **Remove the `export-change` kind.** Changes to public surface files remain `public-api` (high, hard to reverse), as before.
- **On the board, list the names as facts on each row of the changed files list.** Do not mark them as risks or include them in risk filtering.
- **Do not show the "no public surface is configured" note per file.** Whether to show it once for the whole board is handled in #127.

## Alternatives not taken

- Combining `export-change` into a single item for the whole PR. This lowers the count, but there is still no action to take.
- Leaving export changes out completely. Repositories without a configured public surface would lose the clue that an export was removed.
- Raising a risk only when an export is removed. That fires even when a function is just moved to another file. It has the same problem as the option ADR-0025 rejected: deciding severity by how something changed.

## Consequences

- Only changes to files declared as the public surface remain in the risk list.
- Boards that contain `export-change` and were saved with earlier versions no longer match the schema. They must be re-rendered before publishing.
- The source of truth for the judgment is `src/core/analyze/public-api.ts`, rendering is in `src/core/render/export-changes.ts`, and the contract is the laws in `oracles/analyze/export-changes.oracle.test.ts`, `oracles/render/export-changes.oracle.test.ts`, and `oracles/analyze/code-risks.oracle.test.ts`.
