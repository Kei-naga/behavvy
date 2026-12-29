# ADR-0028: Distribute a local MCP server on npm for the first release

- Status: Accepted
- Date: 2026-12-22
- Decides what to ship in the first release from "Distribution" in ADR-0004 and "Claude Code plugin" in ADR-0008

## Context

In this repository, the flow already works: the agent that created the PR writes the board with the MCP server, publishes it to GitHub Pages, and links to it from a PR comment (ADR-0023, ADR-0024). However, it cannot be used in other repositories because the server is built from the checkout and the trigger hook lives in this repository's `.claude/`.

ADR-0004 decided to distribute the product in 4 forms: an npm package, a GitHub Action, a Docker image for the team server, and a Claude Code plugin. It had not decided which one to release first, what the agent's entry point should be, or how much setup to ask of users.

Users are engineers. They value being able to read in the repository what runs, review it, and stop it by deleting it.

## Decision

- **Include in the first release what we use daily in this repository.**
  - Cover creating a board from Claude Code and publishing it to GitHub Pages and a PR comment in a public repository.
  - Also include the trigger that automatically starts creating a board when a PR is created (the hook from ADR-0023).
  - Do not include automatic generation in CI (ADR-0006) or the team server (ADR-0007). We are not running them yet, and value validation is not finished (ADR-0018).
  - Claude Code is the only client we commit to supporting. We do not block other MCP clients, but we state clearly that they are untested.
  - Limiting this to Claude Code is the scope of our commitment for the first release, not an assumption of the product. We keep the principle of staying independent of any specific AI (`docs/CONCEPT.md` §5.7) and will expand the supported clients later. For that reason, do not put code that works only with Claude Code into Core or the MCP server. The only thing that differs per client is the hook's input and output.
- **Make MCP the only entry point for agents.** Use the CLI as the entry point for people, CI, and hooks, and for starting the MCP server.
- **Distribute a single npm package and run it with `npx`.** Users pin the version in `.mcp.json`. This lets teams use the same version and review updates in PRs.
- **Make automation optional, and have users write the hook configuration in their own repository.**
  - Distribute the hook logic as a command in the package, so users write only the configuration that calls it. Updates to the logic arrive through package updates.
  - Switch this repository's hook to the same command so it uses what we distribute as is.
- **Users add configuration as they use more of the product.**

  | Usage | Required setup |
  | --- | --- |
  | View locally | Register the MCP server |
  | Publish to a PR | All of the above, plus enable GitHub Pages |
  | Create automatically when a PR is created | All of the above, plus configure the hook |

  `.pr-storyboard.yml` remains an optional file that you add only when you want to change the defaults.
- **Reject publishing from a private repository to GitHub Pages by default.** Pages for a private repository can still be viewable by anyone. The `board.json` placed alongside the HTML contains file names and descriptions of the changes. We revise the point that ADR-0022 left to the user's judgment so that the user must explicitly allow it.
- **Keep where the source of truth for boards lives unchanged.** Store them in `.storyboard/` locally and as `board.json` on the branch they are published to, with no storage for listing or search in the first release.
- **Alternatives not taken**
  - Distributing with Docker. The server uses the local repository, `gh` authentication, and git push credentials, and returns the path to the generated HTML file. In a container, all of those require pass-through setup, which also weakens the benefit of isolation. We keep the Docker image for the long-running, shared team server.
  - Distributing as a CLI and a skill. That avoids registering an MCP server and makes it easier to feed long diffs to the agent. However, it splits managing the writing instructions and verifying behavior across 2 paths. Automatic generation in CI does not allow the agent to use a shell (ADR-0006), so MCP is needed either way. We will revisit this if there is demand.
  - Distributing as a Claude Code plugin. It can install the MCP server and the hook together, but it runs on every PR even in repositories that do not use it. Toggling it based on whether a configuration file exists would force users to learn a custom convention. We will revisit this if there is demand for shorter setup.
  - Distributing only the MCP server and having users write the hook script. Updates to the logic would not reach users.

## Consequences

- Users can get started without an AI API key, CI setup, or a server. They do need Node.js and GitHub authentication.
- Boards are created automatically only in repositories that configure the hook, and only for PRs that an agent creates with `gh pr create`. They are not attached to PRs created by a person, and they are not regenerated on later pushes (ADR-0023). The first release meets `docs/CONCEPT.md` §3.5 only in part.
- Because the package name and command name go into users' configuration, renaming them after publishing breaks compatibility.
- Running with `npx`, the hook command, and rejecting private repositories are not implemented yet. We track the remaining work in GitHub Issues.
