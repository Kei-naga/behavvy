# ADR-0013: Require an ADR with a Stop hook for changes with design decisions

- Status: Accepted
- Date: 2026-12-15

## Context

Design decisions and their reasons go in `docs/adr/` (ADR-0001). Previously, we had checks for ADR format and references and lint rules that protect existing decisions. However, we had no mechanism to detect when a change that should have an ADR is missing one. As ADR-0012 decides, we need to enforce this with mechanisms, not with a request written as a reminder.

## Decision

- **Criteria for changes that require an ADR**: Relative to the merge-base of `origin/main` (or `main` if `origin/main` does not exist) and `HEAD`, including the working tree and untracked files, require an ADR when any of the following applies:
  1. A new package is added to `dependencies` in `package.json` (excluding `devDependencies` and version changes to existing packages).
  2. A new area directory is added directly under `src/` and contains files (the package boundaries in ADR-0004).
  3. Agent harness configuration or hooks (`.claude/settings.json`, `.claude/hooks/`, `.agents/hooks.json`, or `.agents/hooks/`) are changed (including deletions; ADR-0012).
- **Stop with a Stop hook, not CI**: Detect missing ADRs when the agent finishes its work and alert it on the spot (the "move checks to the fastest layer possible" policy in ADR-0012). CI does not judge this. For PRs from a person, a checklist item in `.github/pull_request_template.md` prompts them to check.
- **How to satisfy the check and the escape hatch**: The check passes if a `.md` file is added or changed under `docs/adr/`. When you confirm with a person that the change contains no design decisions, it also passes if a commit message in `merge-base..HEAD` includes an `ADR-Not-Needed: <reason>` trailer with a non-empty value (following ADR-0001's principle for separating what goes where, which puts Why in the commit log).
- **Do not change ADR statuses**: Do not introduce temporary statuses such as `Proposed`. Keep `Accepted` and `Superseded by ADR-NNNN` from ADR-0001. Treat a proposal in a PR and a merge by a person as acceptance.

## Consequences

- The source of truth for the Stop hook is `.claude/hooks/adr-on-stop.mjs` and `.agents/hooks/check-on-stop.mjs`. The check for its behavior is `tests/acceptance/harness/adr-on-stop.test.ts`.
- `AGENTS.md` and `.github/pull_request_template.md` reference this ADR.
