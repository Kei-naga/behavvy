# ADR-0029: Name the product Behavvy

- Status: Accepted
- Date: 2026-12-23
- Replaces the configuration file name `.pr-storyboard.yml` and the local board location `.storyboard/` from the decision in ADR-0028. The location keeps the same role.

## Context

The name PR-Storyboard does not describe what this tool checks (behavior), and it makes the scope look limited to PRs. Because the package name, command name, and configuration file name go into users' repositories, renaming them after publishing breaks compatibility (ADR-0028). We needed to decide before the first release (#57).

## Decision

- **Name the product Behavvy.** It is a coined word combining "behavior" and "savvy" (well-informed), meaning "knowledgeable about behavior".
- **Align all user-facing names and configuration names.**

  | Target | Name |
  | --- | --- |
  | npm package, command, and MCP server | `behavvy` |
  | Configuration file | `.behavvy.yml` |
  | Local board location | `.behavvy/` |
  | MCP prompt | `board` |

- **Keep no compatibility with the old names.** The product is not published yet, and this repository is the only user.
- **Do not change the `Storyboard` identifier in the code or the body of Accepted ADRs.** Neither is visible to users.
- **Alternatives not taken**
  - Upshot, Sowhat, and Nowwhat. They are clear as colloquial words, but they are already taken on npm.
  - Netnet. It is short and colloquial, but it looks like a networking tool.
  - Asisto. It is hard for people to notice the As-Is / To-Be reference, and many products share the same name.
  - Publishing under the name PR-Storyboard. As noted in Context above, the later we change it, the higher the cost.

## Consequences

- Boards created locally before the rename (`.storyboard/`) are no longer read and are no longer ignored by git. Delete them if you do not need them.
- The marker in PR comments also changes. If you publish again on a PR that already had a comment before the rename, it ends up with 2 comments.
- We will also rename the GitHub repository to `behavvy`. Because the GitHub Pages URL also changes, links to boards in past PR comments will break. We accept this because we have not published yet and have no users.
- We will claim the name on npm when we first publish (#141). We confirmed that the name is available, but we have not checked trademarks or npm's review at publish time.
