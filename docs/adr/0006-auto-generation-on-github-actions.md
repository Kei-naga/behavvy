# ADR-0006: Use an official agent Action on GitHub Actions for automatic generation

- Status: Accepted
- Date: 2026-12-14

## Context

Boards need to arrive without anyone taking action when a PR is created or pushed to (`docs/CONCEPT.md` §3.5). At the same time, we do not want to operate a generation server or hold users' AI credentials (§5.5, §5.6).

## Decision

- **Generation flow**
  - Generate the board inside GitHub Actions, triggered by PR creation and pushes.
  - Do not maintain a dedicated generation server.
  - Delegate running the AI to an official agent Action (starting with Claude Code Action). Behavvy only passes the MCP server and the prompt.
- **Tools allowed for the AI**
  - Allow only Behavvy's MCP tools and read access (Read / Grep / Glob).
  - Do not allow Bash or write access.
  - A deterministic publish step performs publishing (ADR-0003).
- **How to pass MCP configuration**
  - Pass MCP configuration from the Action.
  - Do not depend on `.mcp.json` or `CLAUDE.md`, which a PR can modify.
- **PRs from forks**
  - Do not run on PRs from forks (because secrets are unavailable).
  - Do not check out untrusted code with `pull_request_target`.
  - Handle PRs from forks with manual generation.
- **Saving runs**
  - Skip draft PRs.
  - Cancel older runs on consecutive pushes.
  - Allow skipping documentation-only changes.

## Consequences

- The time and cost of generation fall on the user's Actions and AI plans. We keep costs down with degraded versions and by saving runs.
- We will check details such as the official Action's input names against the official documentation during implementation. The workflow and Action definitions are the source of truth.
