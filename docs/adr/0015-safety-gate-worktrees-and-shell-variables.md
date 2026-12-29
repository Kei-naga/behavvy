# ADR-0015: Safety Gate judges relative to the checkout containing the write target and expands shell variables

- Status: Accepted
- Date: 2026-12-16

## Context

Safety Gate (ADR-0012) converted each write target to a path relative to `CLAUDE_PROJECT_DIR` and checked it against `permissions.ask` in `.claude/settings.json`.

- The Claude Code desktop app sometimes runs a session in a worktree under `.claude/worktrees/<name>/`. Even then, the `CLAUDE_PROJECT_DIR` passed to hooks is still the root of the main checkout, so every write inside the worktree matched `Edit(/.claude/**)` and asked for approval (#76).
- Safety Gate did not expand shell variables (such as `"$D/x"`) in shell command write targets and judged them as literal paths. As a result, it asked for approval for writes to the scratchpad, while writes to protected targets such as `P=.claude/settings.json; echo x > "$P"` slipped through (#77).

## Decision

- **Judge relative to the root of the checkout containing the write target.**
  - Walk up parent directories from the write target to `CLAUDE_PROJECT_DIR` and use the first directory containing `.git` as the root. If none is found, use `CLAUDE_PROJECT_DIR` as the root.
  - Even inside a worktree, Safety Gate still asks for approval for paths such as that worktree's own `.claude/**`, `oracles/**`, and `scripts/**`. The same applies to files in the main checkout and to the worktree directory itself as seen from the main checkout (`.claude/worktrees/<name>`).
  - Read the list of protected targets from the main checkout's `.claude/settings.json`, because that is the configuration running the hook.
  - For recursive deletion, block the worktree where the session is running and its `.git` in addition to the main checkout.
  - Do not special-case the `.claude/worktrees/<name>/` location. The same rule can judge worktrees even when different tools place them in different locations.
- **Expand shell variables the same way the shell does.**
  - Expand variables assigned in the same command (`D=...;`, `export D=...`, `D+=...`, and PowerShell's `$d = '...'`) and environment variables received by the hook. Do not expand `$` inside single quotes or escapes. Do not let assignments that apply only to one command, such as `P=x cmd`, affect expansion in later commands.
  - Do not judge paths containing expansions with unknown values (command substitution, unset variables, and special variables such as `$_`). The only exception is credential file names, which are still blocked.
  - Do not ask for approval on unknown paths. That would add confirmations for common patterns such as `D=$(mktemp -d); rm -rf "$D"`. Safety Gate prevents accidentally loosening quality standards, not deliberate evasion. The Stop hook and CI sit behind it.

## Consequences

- The sources of truth are `.claude/hooks/safety-gate.mjs` and `.agents/hooks/safety-gate.mjs`, which applies the same rules to Antigravity-specific protected targets. The behavior checks are `tests/acceptance/harness/safety-gate.test.ts` and `tests/acceptance/harness/antigravity-hooks.test.ts`.
- As before, Safety Gate does not judge worktrees outside `CLAUDE_PROJECT_DIR`.
