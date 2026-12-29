# ADR-0047: Keep one board per change, and point each PR to the latest board

- Status: Accepted
- Date: 2026-12-26
- Updates the storage location in ADR-0040, the Pages layout and comment link target in ADR-0022 and ADR-0023, and how the hook searches for a board in ADR-0034

## Context

Boards on GitHub Pages are placed under `pr-<number>/` and overwritten each time you publish. This caused three problems.

- The content behind a posted link changes to something else on the next publish.
- You cannot compare the boards from before and after a push.
- Someone who opens an older board cannot see that it is not the latest and move to the latest one (`docs/CONCEPT.md` §3.5).

The local storage location also changes shape depending on whether there is a PR, which conflicts with the principle that the core does not depend on PRs (ADR-0046). Also, the CLI's `publish` and `comment` do not check the PR's head, so they can replace a newer board with an older one.

## Decision

- **Keep one board per change (repository, base SHA, and head SHA).** If you recreate a board for the same change, overwrite it.
- **Use `<base SHA>..<head SHA>` as the local storage location whether or not there is a PR.**
- **Tell whether a board belongs to a PR by the PR information inside the board, not by its storage location.** This is because a board made before a PR is opened goes in the same place as a PR board.
  - Do not publish a board with no PR information, or a board for a different PR, to that PR. Recreating it overwrites the same location.
  - The PR creation hook looks for a board with a matching head SHA, and outputs nothing only when there is one for that PR.
- **On Pages, place the board itself in `changes/<base SHA>..<head SHA>/`.** Publishing a different change does not overwrite it.
- **Each PR has an entry point that points to the latest board.**
  - `pr-<number>/` takes you to the last board published for that PR. Links already posted continue to work.
  - Keep a single comment per PR (ADR-0002), and link it to the per-change URL.
  - Let readers move from a board published for a PR to the latest board through `pr-<number>/`. Add this link when publishing, and do not show it on local boards.
- **If the PR's head differs from the board's head, write nothing to GitHub.** Do this in both MCP and the CLI. This does not apply to the CLI's `--site-dir` and `actions-artifact`, because they do not write to GitHub.
- **Do not add a dedicated command to delete published boards.** Document in the README how to delete them by hand from the Pages branch. We do not yet know how often this will be needed.
- **Alternatives not taken**
  - Keying by PR number and head SHA. Changes without a PR would become an exception, and the same change would be stored in a different place depending on whether it has a PR.
  - Keeping only one board per PR as before. The three problems above would remain.
  - Only warning about an older board in the CLI. Warnings in CI logs are easy to miss, and they do not prevent the replacement.

## Consequences

- A published board cannot show on its own that it has become outdated. It is a static file that makes no external requests (ADR-0002), and we do not rewrite it later. We stop at showing its target SHA and a link to the latest board, so readers can check whether it is the latest.
- Boards in the previous storage location are no longer used. You need to recreate them.
- If two PRs share the same base and head, they share one board, and the one published later overwrites it. If their PR descriptions differ, the way the purpose is written can also change. This is rare, so we accept it.
- Published boards stay on Pages until you delete them. Later publishes do not remove them, and even if you delete the files, they remain in the Git history.
- If someone pushes after you publish, the PR's entry point points to the older board until you publish again.
- Publishing and commenting remain available only for boards that have a PR. That is the scope of the current integrations, not a constraint of the board (ADR-0046).
