# ADR-0036: Stage on npm automatically and approve publishing with npm two-factor authentication

- Status: Accepted
- Date: 2026-12-25
- Supersedes ADR-0035. It keeps starting from a tag and releasing the verified package as is

## Context

ADR-0035 waited for approval in a GitHub environment before running `npm publish`. In that setup, permission to publish stays entirely on GitHub. If a GitHub account or workflow is compromised, someone can publish without npm two-factor authentication.

npm recommends, as the safest setup, allowing a trusted publisher only to stage (`npm stage publish`) and having a maintainer approve on npm. A new trusted publisher allows only staging from the start.

ADR-0035 did not use staged publishing because the workflow would create the GitHub Release without knowing whether publishing had finished. Splitting the GitHub Release into a separate workflow avoids this. There are no users yet, so changing the process now has no impact.

## Decision

- **Stage on npm in GitHub Actions when a version tag (`v*`) is pushed.** Do not release locally. Stop if the tag and the version in `package.json` do not match.
- **Stage the verified package as is.** Build the package after the checks, install it into an empty project, and confirm that the MCP server starts with `npx`. Stage that same file; do not rebuild it.
- **A maintainer approves publishing on npm with two-factor authentication.** Do not allow the trusted publisher to run `npm publish`.
- **Use trusted publishing to authenticate with npm.** Do not store a token. Grant staging permission only to a dedicated job that does not install dependencies.
- **Keep the GitHub environment `npm` to restrict runs to `v*` tags.** Do not configure approvers. Approval happens on npm, so GitHub approvers would duplicate it.
- **Create the GitHub Release in a separate workflow that you run manually after approving on npm.** Confirm that the version is on npm, and stop if it is not.
- **Publish prerelease versions (versions containing `-`) under the npm `next` tag.** Use `latest` only for stable releases.
- **Alternatives not taken**
  - Allowing `npm publish` and keeping ADR-0035 as is. That takes fewer steps, but it still allows publishing solely from GitHub.
  - Waiting in the same workflow for the package to be published to npm and then creating the GitHub Release. You do not know when approval will happen, and waiting uses a runner the whole time.

## Consequences

- For each release, a maintainer performs two actions: approving on npm and running the GitHub Release workflow.
- A maintainer configures the trusted publisher permissions in the npm UI. Allowing `npm publish` removes the protection this decision provides.
- Because the install-and-start check downloads dependencies, we leave it out of `npm run check` (ADR-0010). A problem can go unnoticed on a PR and stop the workflow before staging. You can run `release` manually on a branch to verify installation and startup without staging.
