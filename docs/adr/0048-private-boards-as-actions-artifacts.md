# ADR-0048: Publish private repository boards as Actions Artifacts that open directly from a link

- Status: Accepted
- Date: 2026-12-27
- Updates "Publishing method roadmap and priorities" in ADR-0022, the priority of the team server in ADR-0018, how ADR-0023 uses `actions-artifact`, and the scope of the first release in ADR-0028. Keeps ADR-0030's judgment not to publish repositories that cannot be confirmed public to Pages, and replaces how permission is written from `allow_private_pages` to `target: github-pages`

## Context

By default, Behavvy only rejects publishing boards for private repositories to Pages (ADR-0030), leaving no alternative publishing target. We want v0.1 to work in private repositories too.

For private repositories, ADR-0022 had planned an approach where you download the Artifact and open it with the `open` CLI. With that approach, a viewer cannot open the board in one click from a link.

We later learned that `archive: false` in `actions/upload-artifact` v7 can upload a single file without zipping it. We uploaded a published board in a private test repository and confirmed the following:

- A URL that can be posted on the PR displays the board directly in a browser. The response has no header that blocks scripts.
- People who are not signed in get a 404.
- The workflow runs as long as it is on the pushed branch, even if it is not on `main`.
- On a 1-core `ubuntu-slim` runner, it finishes in about 9 seconds from start.

A local agent creates the board (ADR-0023). Only a job inside Actions can upload to an Artifact, so we need a way to pass the board from the local machine to Actions.

## Decision

### Order of publishing targets

| Order | Publishing target | Intended for | Timing |
| --- | --- | --- | --- |
| 1 | GitHub Pages | Public | Supported |
| 2 | Actions Artifact | Private and internal | v0.1 |
| 3 | Team server (ADR-0007) | Teams that want to keep boards without expiration, or need listing, search, and history | After v0.1 |
| 4 | Cloudflare Pages + Access | Teams that want to keep boards without expiration without running a server, or show them to people without a GitHub account | After the team server |
| 5 | Static storage such as S3 / GCS + auth proxy | Organizations that need to store boards in their own cloud | Once requested |
| On hold | Pull request artifacts (#87) | General | Re-evaluate after GA (ADR-0022) |

- Treat Artifacts as a publishing target that works right away without setting up an external service, and do not add features to it. For long-term operations, we will provide the team server.
- **Target the team server right after v0.1.** ADR-0018 placed the team server in P2, and ADR-0022 placed it after static storage; we raise it to P1 and build it first. Because value validation (#12) is part of v0.1, the order of starting after value validation does not change. We will decide whether to expand its role beyond storing and viewing when we start work on it (ADR-0022).
- Remove Gist from the candidates. Anyone with the URL can view it.

### Choosing a publishing target

- **The user specifies the publishing target.** Behavvy either publishes to the specified target or stops; it does not switch to another target.
  - Set `publish.target` in `.behavvy.yml` to `github-pages` or `actions-artifact`. As in ADR-0042, Behavvy reads it from the local file.
  - If it is omitted, public repositories still publish to Pages as before. If the repository cannot be confirmed public, Behavvy stops and explains how to set `target`.
  - The CLI's `publish` continues to require `--target`.
- **Publish a repository that cannot be confirmed public to Pages only when the configuration sets `target: github-pages`.** Writing that line serves as the permission required by ADR-0030. The CLI's `--target github-pages` alone does not count as permission, because an agent could add it on its own and leave no record.
- Remove `allow_private_pages`. It duplicates `target` and makes users write the same thing twice. If it is present, treat it as a configuration error and explain how to set `target`.
- When stopping, the guidance lists both publishing targets and notes that who can view Pages on a private repository depends on the GitHub plan. It is unavailable on Free, viewable by anyone on Pro and Team, and depends on the site's setting on Enterprise Cloud. Behavvy does not use the plan in its judgment.
- When the user specifies Artifact, Behavvy does not check repository visibility. Only people who can read the repository can view it, so publishing does not widen access.

### Passing boards to the Artifact

- **Push boards to a dedicated `behavvy-boards` branch on `origin`.** Keep it as an orphan branch with no source code, and do not modify `main`. Check the push target the same way as in ADR-0038.
- **Behavvy also places the workflow on this branch.** It runs only on pushes to this branch and uploads one board as an Artifact.
  - Limit its permissions to `contents: read`, and pin actions by commit SHA.
  - Do not use shell commands, so the workflow does not depend on the runner's OS.
- **A local process writes the PR comment after the Artifact is created.** This avoids giving the workflow write permission on PRs.
  - Check the PR's head again before writing the comment (ADR-0047).
  - If the Artifact is not ready after waiting for a set time, leave the comment unchanged and return possible reasons along with a link to the workflow run.
- If the same board is already at the tip of the branch and its run is still in progress or its Artifact still exists, reuse that run without pushing. Retrying a publish that timed out does not start extra runs.
- The link from an Artifact board to the latest board points to the PR.
- Set the retention period to 30 days. If the repository's maximum is shorter, that limit applies. Publish again once it expires.

### Confirmation before adding the workflow

- **If the workflow is missing or differs from what should be there, publishing stops without writing anything and shows the contents to add and the runner.**
- **Make adding the workflow a separate MCP tool and CLI command from publishing.** Even users who auto-approve `publish_board` (ADR-0024) will see a separate permission prompt from their client. Never write contents that differ from what was shown.
- If the workflow on the branch already has the same contents, skip confirmation. Only the first person on a team needs to confirm.

### Runner

- **Default to `ubuntu-slim`, and allow changing it with `publish.runner` in `.behavvy.yml`.** Support this from the start for repositories that use self-hosted runners. The value is either a single label or a list of labels. Treat empty values and labels containing `${{ }}` as configuration errors. Do not support specifying runner groups.
- **Read `publish.runner` from the configuration on the default branch, not from the local file.** This is an exception to ADR-0042, which reads `publish` locally. Because there is only one workflow per repository, reading it locally would let someone on an older branch revert the workflow's contents. It would also let an unreviewed PR change which runner is used.

### Alternatives not taken

- **Choosing the publishing target automatically from repository visibility.** Where boards get published would change without the user asking.
- **Placing boards on a dedicated branch and opening them with a local `open` command.** This is the lightest design, but viewers cannot open a board in one click from a link.
- **Building Cloudflare support first.** The design is straightforward, but trying it requires setting up an account, Access, and tokens, plus approval to host boards outside the company. A misconfiguration would also make boards viewable by anyone.
- **Hosting on Vercel.** Viewers would also need Vercel permissions.
- **Having users add the workflow to `main`.** This adds setup effort.
- **Adding the workflow without confirmation.** That would silently add something that runs in the user's CI.
- **Accepting approval as an argument to `publish_board`.** If `publish_board` is auto-approved, the workflow could be added without confirmation.
- **Requiring approval in the configuration file (like ADR-0030).** Unlike Pages, this does not let anyone beyond repository readers view boards, and users can stop it by deleting the branch. It does not warrant requiring a configuration setting.

## Consequences

- In addition to push permission, the person publishing needs credentials that can push workflows. With `gh` authentication over HTTPS, that means the `workflow` scope.
- This does not work in repositories that disable Actions or do not allow both `actions/checkout` and `actions/upload-artifact`.
- Users who also auto-approve the tool that adds the workflow will not see a confirmation prompt.
- A PR that changes `publish.runner` does not take effect until it is merged.
- GitHub runner minutes and Artifact storage share the same quota as the repository's other CI. Self-hosted runners still use storage.
- We have not yet verified how this behaves on self-hosted runners. We will verify it on a real runner during implementation.
- The URL that opening an Artifact takes you to stays accessible without signing in for about 10 minutes. On the PR, we post the Artifact URL, which requires signing in.
- Even after an Artifact expires, the board remains in the dedicated branch's history. Only people who can read the repository can read it. If the repository is made public, anyone can view the boards remaining on that branch too.
- If no runner matches the labels, the job stays queued.
- GitHub Enterprise Server is out of scope.
