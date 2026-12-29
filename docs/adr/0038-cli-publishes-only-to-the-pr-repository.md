# ADR-0038: The CLI's `publish --push` also pushes only to the PR's repository

- Status: Accepted
- Date: 2026-12-26
- Extends the push target check for `publish_board` in ADR-0024 to the CLI

## Context

`publish_board` writes nothing if the push targets of `origin` do not point solely to the PR's repository (ADR-0024). The CLI's `publish --target github-pages --push` lacked this check, so running it in a clone of another repository pushed the board to that repository's `gh-pages`. The visibility check (ADR-0030) runs against the PR's repository, so it cannot stop this.

## Decision

- **The CLI's `--push` writes nothing and exits with code 1 if the push targets of the remote chosen with `--remote` (default: `origin`) do not point solely to the PR's repository.** It uses the same check as MCP.
- **Do not allow `--push` to another repository.** This applies even if `publish.allow_private_pages` is set.
- **Alternatives not taken**
  - Allowing pushes to another repository through an option or configuration. No user needs this yet. The visibility check would also have to change to run against the destination repository.

## Consequences

- When a user wants to put a board in another repository, they place it in a local checkout with `--site-dir` and push it themselves.
- The remote URL must use GitHub's standard HTTPS or SSH form. URLs with embedded tokens and SSH host aliases are rejected even if they point to the PR's repository.
