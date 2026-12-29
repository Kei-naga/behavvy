# ADR-0008: Use an MCP server for manual generation and have the user's AI client write the board

- Status: Accepted
- Date: 2026-12-14

## Context

Automatic generation is the default way to make a board. However, we also want to be able to make boards for PRs in repositories without automatic generation, and for local working branches (`docs/CONCEPT.md` §7). We also do not want to depend on any specific AI (§5.7).

## Decision

- **MCP server**
  - As an MCP server, Behavvy provides Core as tools.
  - Locally, it starts over stdio.
  - Automatic generation (ADR-0006) also uses the same server.
- **Tool roles**
  - Fetch facts.
  - Return the schema and writing instructions.
  - Verify and render. Return verification violations as errors and have the AI rewrite its output.
  - Publish (optional). This is the only tool that writes externally, and it runs only when the user approves it.
- **Displaying the board**
  - In clients that support MCP Apps, display the board as a UI inside the conversation.
  - In clients that do not support MCP Apps, return the path to a local HTML file or a viewer URL.
- **Handling the repository**
  - When reading a PR's head, check it out into a disposable, read-only worktree.
  - Do not touch the user's working tree.
- **GitHub authentication**
  - Use `gh` authentication or `GITHUB_TOKEN`.
- **Claude Code plugin**
  - Keep it as a thin wrapper that bundles the MCP server and slash commands.

## Consequences

- The quality of the board depends on the user's AI model and how closely it follows the steps.
- Core's verification guarantees the floor on board quality (ADR-0003).
- `src/mcp/` is the source of truth for the exact tool names and arguments.
