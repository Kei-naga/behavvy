# ADR-0040: Make a board about a change between two commits, not a PR

- Status: Accepted
- Date: 2026-12-26
- Updates the parts of ADR-0004, ADR-0016, and ADR-0018 that mention the value of `schemaVersion`

## Context

Collected data, Facts, and boards all required a PR number, title, and body. Because of this, they cannot represent local changes made before a PR exists. The storage location also depends on the PR number.

Changing the stored shape makes previously saved data unreadable. Changing it after there are more users has a bigger impact, so we decide only the shape first, before adding more input sources.

## Decision

- **A board's subject is a change identified by repository, base SHA, and head SHA.** Store the PR as information that a change may have (`pullRequest`).
  - A change without a PR has no title. The board heading shows the two short SHAs.
- **Save under `<number>-<head SHA>` when there is a PR, and under `<base SHA>..<head SHA>` when there is not.** SHAs do not allow `.`, so the two forms do not overlap.
- **Allow publishing and commenting only for boards that have a PR.** The PR number determines both where a board is published and where the comment is posted.
- **Set `schemaVersion` to 3 for collected data, Facts, and boards. Do not convert older versions; return an error telling the user to recreate them.** All of them can be recreated from the PR.
- **Version the Narrative separately and keep it at 2.** The shape the AI writes has not changed. If Narrative shared that version, every change to the stored shape would also change the instructions to the AI.
- **Alternatives not taken**
  - Making only the PR number optional. The title and body would remain, leaving callers to decide what to put in them when there is no PR.
  - Using separate types for PR changes and local changes. Both analysis and rendering are the same, so that would only add branches.

## Consequences

- The appearance, storage location, and publish target of PR boards do not change.
- Boards saved in earlier versions cannot be published or commented on. You need to recreate them.
- There is still no way to collect changes from anything other than a PR. When we add one, we will not need to change this shape.
