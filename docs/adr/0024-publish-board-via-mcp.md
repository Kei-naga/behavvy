# ADR-0024: Publish locally with the MCP `publish_board` tool

- Status: Accepted
- Date: 2026-12-20
- Replaces the publishing method and the hook instructions in ADR-0023's "Publishing also happens locally" and "A Claude Code PostToolUse hook triggers it"

## Context

In ADR-0023, local publishing used the CLI (`pr-storyboard publish --target github-pages --push` and `pr-storyboard comment`), and the hook told the agent to run that CLI.

However, ADR-0008 states that local publishing uses an MCP tool that "runs only when the user approves it". Telling the agent to run the CLI also had the following problems:

- The agent has to pass the `boardPath` returned by `render_board` to the CLI.
- It assumes the project is already built in `dist/`.
- The hook told the agent to "follow the `storyboard` prompt", but a user invokes an MCP prompt with a slash command, and the agent cannot load it on its own.

## Decision

- **Add `publish_board(pr, repo?, language?)` to the MCP server.**
  - It looks up the saved board for the PR's current head SHA, verifies it with `verifyPublishableBoard`, re-renders the HTML, places it on Pages with `pushToGitHubPages`, creates or overwrites the sticky comment with `upsertStickyComment`, and returns the URL. It shares its implementation in `src/core/publish/` with the CLI.
  - If there is no saved board, it writes nothing and tells the caller to call `render_board` first.
  - If the saved board belongs to a different PR or a different SHA, it writes nothing (ADR-0003: do not trust a local `board.json` either).
  - If the push targets of `origin` in the clone used for publishing (all `pushurl` entries if any are set, otherwise `url`) do not point solely to the PR's repository, it writes nothing. This prevents placing the board on Pages for a fork or a different repository.
  - Because this tool writes externally, it declares `readOnlyHint: false` and `openWorldHint: true`. It gets the user's approval through the client's permission check for running the tool.
  - By default, it asks for approval every time it publishes. Users can choose to always approve it in their own settings (in Claude Code, by adding `mcp__pr-storyboard__publish_board` to `permissions.allow`). Do not allow it in settings committed to the repository.
  - Only a server given a way to publish (a git clone and a target for posting comments) exposes this tool. The CLI's `mcp` command always provides one. The server resolves GitHub authentication the first time it publishes.
- **The hook only tells the agent to "make and publish the board with the `pr-storyboard` MCP tools".** It has the agent call `get_pr_facts`, `get_board_schema`, `render_board`, and `publish_board` in order. It removes passing `boardPath`, the assumption that `dist/` is already built, and any reference to the prompt.
- Keep the CLI's `publish` / `comment` commands for delivery from CI (for private repositories in ADR-0022).

## Consequences

- The publishing steps live inside the MCP server, so the agent does not have to deal with paths or build artifacts.
- The permission check for publishing appears to the user as running an MCP tool instead of running the CLI (Bash).
- `.claude/hooks/storyboard-on-pr-create.mjs`, `src/mcp/server.ts`, and `src/core/publish/` are the source of truth for the steps.
