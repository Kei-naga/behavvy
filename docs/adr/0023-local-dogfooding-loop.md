# ADR-0023: During dogfooding, the working agent writes the board and publishes it from the local machine

- Status: Accepted
- Date: 2026-12-20

## Context

ADR-0022 decided to build the minimal automated delivery for #83 with GitHub Pages and Actions Artifact. At that point, the plan was to also have the official agent Action (ADR-0006) write the narrative inside GitHub Actions.

However, the AI inside an Action knows only the PR's diff and description. The agent that created the PR holds why it made the change, what it tried, and what it dropped in its conversation context. Reading the PR again in a separate later run loses that context. Because checking behavior against purpose is central to a board (ADR-0002), losing the context behind the purpose is costly.

Running an AI in an Action also requires registering secrets and incurs a cost per run.

## Decision

- **The local agent that created the PR writes the narrative using manual generation via MCP (ADR-0008).** #83 does not call an AI in CI. Automatic generation from ADR-0006 remains as #51.
- **Publishing also happens locally.** We do not add a CI workflow.
  - `pr-storyboard publish --target github-pages --push` checks out the Pages branch (`gh-pages` by default) into a disposable worktree, puts the board in `pr-<number>/`, commits it, and pushes it. If the branch does not exist, it starts it as an orphan branch with no source code. If the push conflicts, it retries from the new tip.
  - `pr-storyboard comment` creates or overwrites the PR's sticky comment (ADR-0002's summary, signals worth attention, link, and target SHA).
  - Publishing re-renders the HTML from the verified `board.json`.
  - Authentication uses the user's git and `gh` credentials. A deterministic CLI performs external writes, and each time the agent runs it, it passes through the permission check in the user's client (the manual-generation exception in ADR-0003).
- **A Claude Code PostToolUse hook triggers it.**
  - When `gh pr create` succeeds, the branch has an open PR, and `.storyboard/` does not yet have a board for that head SHA, the hook passes the generation and publishing steps to the agent via `additionalContext`.
  - It does not prompt on every push. For now, we run with the single board created when the PR is opened, and we will decide whether to regenerate on each push after using it.
  - The hook itself neither calls an AI nor publishes anything. It outputs nothing if there is no PR, the PR is closed, a board already exists, or `gh` is unavailable.
- **Register the MCP server in `.mcp.json` and build it from the working checkout on every startup.** Making boards with the code on the working branch is itself dogfooding.
- Build the `actions-artifact` adapter up to the point where it lays out the files to put in the Artifact. We will use it for delivery from CI for private repositories (item 2 in ADR-0022).

## Consequences

- ADR-0022's "Publishing method roadmap and priorities" does not change. For #83, the only changes are where the narrative is written and where publishing to Pages happens (locally, rather than in Actions).
- Boards are attached only to PRs created by an agent. They are not attached to PRs created by a person, and they are not regenerated on pushes after the PR is created. If we later want boards on those as well, we will add CI delivery of a facts-only version as a separate decision.
- Enabling Pages (serving from the `gh-pages` branch) is a one-time step in the repository settings.
- `.claude/hooks/storyboard-on-pr-create.mjs`, `scripts/storyboard-mcp.mjs`, and `src/core/publish/` are the source of truth for the steps.
