# ADR-0030: Do not publish boards to GitHub Pages unless the repository is confirmed public or allowed in configuration

- Status: Accepted
- Date: 2026-12-23
- Decides how to judge and allow publishing for "Reject publishing from a private repository to GitHub Pages by default" in ADR-0028. This supersedes the point that ADR-0022 left to the user's judgment.

## Context

A GitHub Pages site can still be viewable by anyone even when the repository is private. The `board.json` placed alongside the board contains file names and descriptions of the changes. Once you push a board, it stays in the branch's history even if you delete it.

In most cases, an agent publishes the board. If a tool accepts permission as an argument, the agent can allow publishing on its own.

## Decision

- **Allow publishing only when the GitHub API confirms that the repository is public.** Reject private and internal repositories. Also reject when visibility cannot be confirmed, such as when the API is unreachable or permissions are missing.
- **Grant permission in the repository's configuration file.** Publish without checking visibility only when `.behavvy.yml` sets `publish.allow_private_pages: true`. Changes stay in the diff and can be reviewed in a PR.
- **Check before writing anything.** On rejection, write nothing to Pages or to a comment, and return the reason and how to allow publishing.
- **The MCP server's `publish_board` and the CLI's `publish --target github-pages --push` use the same judgment.**
- **Alternatives not taken**
  - Allowing it through a `publish_board` argument or a CLI option. The agent could pass it on its own, and no record of the permission would remain.
  - Publishing with only a warning when visibility cannot be confirmed. Because publishing cannot be undone, we choose to err on the side of stopping.
  - Checking the visibility of the Pages site itself. A site can be enabled after the first push and its visibility can be changed later, so we cannot rely on the answer at push time.

## Consequences

- Users of public repositories do not need to add any configuration. However, the CLI's `--push` will also require a GitHub token (from an environment variable or `gh`).
- An agent can also edit the configuration file. This prevents publishing without noticing, not intentional edits to the file. Because the MCP server reads the configuration at startup, edits do not take effect until it restarts.
- `--site-dir`, which only places files in a local directory, does not check visibility. The caller decides whether to publish them afterward.
- A board published while the repository is public remains even if the repository later becomes private.
