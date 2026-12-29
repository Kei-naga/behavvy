# ADR-0007: The team server only handles storing and viewing boards

- Status: Accepted
- Date: 2026-12-14

## Context

Everyone on the team needs to be able to see the same board for the same PR (`docs/CONCEPT.md` §3.7). However, we will not become an operator that holds summaries of private code (same document, §5.6).

## Decision

- **Role and assumptions**
  - The team server is a single container that the user's team deploys itself.
  - Its only role is storing and viewing boards, and it does not call an LLM.
- **Uploads**
  - It authenticates uploads with a GitHub Actions OIDC token and checks them against the repository in the token.
  - It does not distribute shared secrets.
- **Viewing**
  - Only people who sign in with GitHub OAuth and have read permission for the repository can view a board.
  - Depending on the environment, teams can also choose hard-to-guess signed URLs or no authentication (limited to inside a VPN).
- **State storage**
  - The server keeps state only in files and does not use a database.
  - It stores boards at `{repo}/{pr}/{sha}/board.json`.
  - It puts storage behind an adapter so teams can swap in an S3-compatible store.
- **Freshness**
  - If the same PR has a board for a newer SHA, older boards show "not the latest" and link to the latest board.
- **Remote MCP**
  - In the future, it will also serve as the entry point for a shared remote MCP for manual generation.

## Consequences

- Users must decide where to deploy it (on an internal network, or exposing only the upload API) and how to manage the retention period. We track open questions in Issues.
