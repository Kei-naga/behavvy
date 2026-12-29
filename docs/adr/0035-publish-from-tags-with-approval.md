# ADR-0035: Publish to npm from tags with a person's approval

- Status: Superseded by ADR-0036
- Date: 2026-12-25
- Decides how to publish the npm package chosen in ADR-0028

## Context

Once you publish a version to npm, you cannot republish it under the same number. Users pin the version in `.mcp.json` (ADR-0028), so if you publish a broken or unintended version, that number stays taken.

In this repository, agents work with git daily. We need to separate the ability to push a tag from the permission to publish.

## Decision

- **Publish in GitHub Actions when a version tag (`v*`) is pushed.** Do not publish locally. Stop if the tag and the version in `package.json` do not match.
- **Publish the verified package as is.** Build the package after the checks, install it into an empty project, and confirm that the MCP server starts with `npx`. Publish that same file; do not rebuild it.
- **Wait for a maintainer's approval right before publishing.** Pause at the GitHub environment `npm`.
- **Use trusted publishing to authenticate with npm.** Do not store a publishing token. Grant publish permission only to a dedicated job that does not install dependencies.
- **Publish prerelease versions (versions containing `-`) under the npm `next` tag.** Use `latest` only for stable releases.
- **Alternatives not taken**
  - Publishing automatically all the way through from a tag alone. Anyone who can push a tag could publish without a person's confirmation.
  - Using npm's staged publishing to approve with npm two-factor authentication. Approval would be stronger, but the workflow would create the GitHub Release without knowing whether publishing has finished.

## Consequences

- A maintainer configures the npm trusted publisher and the GitHub environment in the UI. If no approver is configured on the environment, publishing runs without approval.
- Because the install-and-start check downloads dependencies, we leave it out of `npm run check` (ADR-0010). A problem can go unnoticed on a PR and stop the workflow before publishing. You can run the workflow manually on a branch to verify it without publishing.
