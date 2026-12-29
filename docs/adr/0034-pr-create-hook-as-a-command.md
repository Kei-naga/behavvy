# ADR-0034: Make the PR creation hook `behavvy hook pr-create`

- Status: Accepted
- Date: 2026-12-25
- Replaces the locations of `.claude/hooks/storyboard-on-pr-create.mjs` and `scripts/storyboard-mcp.mjs`, which ADR-0023 and ADR-0024 designated as "the source of truth for the steps". Does not change what the hook prompts or the conditions under which it outputs nothing

## Context

ADR-0028 decided to distribute the hook logic as a command in the package and to use the same command in this repository. Moving it to a command required deciding the following points (#138).

- The hook is called on every shell command. Measured on Windows, starting it with `npx` takes about 1 second even when it does nothing.
- The current hook triggers whenever `gh pr create` appears anywhere in the command string. It prompted for a board even when `gh pr create` was only written in an issue body.
- The MCP server saves the board in the directory where it started. When an agent moved into a worktree along the way, that location differed from where the hook looked, so the hook judged an existing board as "missing".

## Decision

- **Restrict hook startup to `gh pr create` using Claude Code's hook `if`.** Because `if` can name only one tool, we write two entries: one for Bash and one for PowerShell.
- **Also judge in the hook command itself whether `gh pr create` ran.** `if` does not filter commands it cannot read or commands that contain `$()`, so it still starts the hook for them. The command does not count text inside quotes, comments, or heredocs. It does not parse shell syntax, because even a mistake only causes one extra prompt or one fewer prompt.
- **Search for the board in the session's working directory, the directory where the session started, and every worktree of the same repository.** Because a board is identified by its PR number and head SHA, the hook does not confuse it with one from another PR.
- **Separate per-client input and output from the logic that inspects the PR and builds the instructions.** We place the former in `src/cli/hooks/claude-code.ts` and the latter in `src/cli/hooks/pr-create.ts`.
- **In this repository, the hook also builds from the working checkout on every startup.** `scripts/behavvy.mjs` builds the project and then runs the CLI with the arguments passed to it, and we also use it to start the MCP server.
- **Alternatives not taken**
  - Calling the built `dist/` directly. It is faster, but if `dist/` is missing or out of date, the hook fails or runs with outdated behavior.

## Consequences

- On older versions of Claude Code that do not support `if`, the hook starts on every shell command. The result is the same, but it is slower.
- If you change where the board is saved with `mcp --out`, the hook cannot find that board and prompts again.
