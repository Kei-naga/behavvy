# ADR-0022: Expand board publishing methods gradually with publish adapters, starting with GitHub Pages

- Status: Accepted
- Date: 2026-12-19

## Context

A board is only useful once it reaches a place where people viewing a PR can open it in a browser (`docs/CONCEPT.md` §3.5, §3.7). Boards are interactive (same document, §6): JavaScript in `CLIENT_SCRIPT` handles tab switching, search/filtering, the SVG inspector, and similar features. In an environment where JavaScript does not run, progressive enhancement can keep the content visible, but the core of the experience is lost.

The main publishing target is the team server (ADR-0007), which ADR-0018 moved until after value validation (P2). Before then, dogfooding (#83) and publishing samples (#82) need a publishing target that works without a server.

As a candidate, we investigated GitHub's Pull request artifacts (#87), which entered Public preview on 2026-12-15. You can attach Markdown (`generic`) or self-contained HTML (`embedded_html`) to a PR's `Artifacts` tab, and post it from the REST API (`PUT /repos/{owner}/{repo}/pulls/{pull_number}/artifacts/{name}`, `pull-requests: write`), `gh pr-artifact`, GitHub Actions, or GitHub MCP Server (v2.3.0 and later, `--features=pull_request_artifacts`). Each artifact is tied to a commit and automatically becomes `Outdated` on a new push. However, as of our investigation, it has the following limitations:

- Each viewer must opt in to the Feature preview individually.
- Even in public repositories, people who are not signed in cannot view it (401).
- HTML is displayed as source code at first.
- Inside the sandbox, `<script>` does not execute, and external network requests are blocked.
- The size limit and retention period are not officially documented.

## Decision

### Shared artifacts and publish adapters

- Regardless of the publishing method, there are two artifacts: `board.json` and a self-contained HTML file. The HTML makes no external network requests.
- Implement `publish` (#49) as one adapter per publishing target. Build `github-pages` and `actions-artifact` first, so that `static-storage` / `gist` / `pr-artifact` / `team-server` can be added later behind the same boundary.

### Publishing method roadmap and priorities

| Priority | Publishing method | Primary target | Reason for adopting |
| --- | --- | --- | --- |
| 1 (P1, fastest dogfooding) | GitHub Pages (`pr-<number>/index.html` on `gh-pages`, linked from the PR comment) | OSS / Public (this repository itself) | Free for public repositories, works with only `GITHUB_TOKEN`, and needs no PAT. Does not depend on an external preview feature, and all JavaScript runs. Can be used directly for #83 and #82 |
| 2 (P1, minimal setup for private repos) | Actions Artifact + `open` CLI to open locally | Small teams with private repositories | Needs no infrastructure, and viewing permissions follow GitHub permissions directly. Because you open it locally, all JavaScript runs |
| 3 (P2, lightweight team rollout) | Static storage (S3 / R2 / GCS) + auth proxy (Cloudflare Access / IAP / VPC, etc.) | Small to medium teams with private repositories | Opens in a browser in one click without running containers. Serves as a stepping stone to the team server |
| 4 (P3, optional) | GitHub Gist (+ preview URL) | Temporary manual sharing in OSS | A lightweight option for passing a temporary URL during manual generation (CLI / MCP, ADR-0008). Rejected by default for private repositories |
| 5 (Watch, on hold) | Pull request artifacts (#87) | General | Not adopted while in Public preview. Once GA settles org-level enablement, default preview display, JavaScript restrictions, and size limits, re-evaluate it as a secondary path to the board |
| End state | Self-hosted web server (team server, ADR-0007, #50) | Team operations, medium to long term | Aims to be a review hub that accumulates `board.json` files and shows a list of boards, cross-board search and triage, and a history of post-merge behavior changes (see "Position of the team server" below) |

- Build 1 and 2 first. Both deliver boards without a server and with all JavaScript running, for public and private repositories respectively.
- 1 and 2 make concrete the "minimal automated delivery" that does not wait for the team server, which ADR-0018 placed in P1 (#83). Uploading to the team server stays in P2, as in ADR-0018.
- Start 3 and later only after completing the value validation from ADR-0018.

### Do not adopt Pull request artifacts (#87) for now

- It cannot be the publishing target for the board itself. JavaScript, which is central to the interactive board, does not run, and people who are not signed in or have not opted in cannot view it.
- Because it is in Public preview, its specification may change. Re-evaluate it after GA using the criteria in item 5 above.

### Do not treat the Markdown sticky comment as the board itself

- A Markdown-only comment cannot represent an interactive board (`docs/CONCEPT.md` §6).
- Do not use the sticky comment to replace the board itself; use it as a path to the board. As stated in ADR-0002, include the summary, signals worth attention, and a link to the board, and accompany the link with the target commit SHA.
- For a publishing target that does not place the board at an external URL (item 2, Actions Artifact), the link points to the Artifact and instructions for opening it.

### Position of the team server

- As the end state of the publishing methods, the team server aims to be a review hub that shows a list of accumulated boards, cross-board search, and history, rather than just a place to host HTML files.
- However, this ADR does not supersede ADR-0007. We will make the decision to expand its role beyond "storing and viewing" in a new ADR that supersedes ADR-0007 when we start #50. Until then, ADR-0007 remains in effect.
- Starting work on it remains in P2 or later.

## Consequences

- Implement #83 with GitHub Pages (`pr-<number>/index.html`) and saving to Actions Artifacts, and run it in this repository's daily development.
- Design #49 so it can accommodate the adapters above, not only the sticky comment and uploading to the team server.
- Record this decision on #87 and put it on hold. The GA announcement will trigger a re-evaluation.
- Anyone can view boards published to GitHub Pages for a public repository. Users decide whether to use GitHub Pages on a private repository (depending on whether Enterprise access restrictions are available).
- The adapter implementations and workflow definitions are the source of truth for the exact steps and configuration of each publishing method.
