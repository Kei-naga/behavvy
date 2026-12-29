# ADR-0009: LLM usage and compliance with terms

- Status: Accepted
- Date: 2026-12-14

## Context

We want AI to run on a contract the team already has (`docs/CONCEPT.md` §3.6). However, each provider's terms change over short periods.

This ADR organizes public information as of 2026-09 and is not legal advice. The two main sources are:

- [Claude Code Docs: Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance)
- [Claude Code Docs: GitHub Actions](https://code.claude.com/docs/en/github-actions)

## Decision

- **The product does not touch users' AI credentials.** It does not read, store, or relay them.
- **Automatic generation (teams) uses an API key.**
  - Pass it to the official Action.
  - We recommend an API key for secrets shared across multiple repositories.
- **Automatic generation (personal repositories) can also use a subscription token.**
  - This is an officially supported use of the official Action.
  - However, we do not recommend using one person's subscription to process all of a team's PRs.
- **Manual generation uses the model in the user's AI client.**
- **The team server does not call an LLM.**
- **Do not use "Claude" or "Anthropic" in the product name or logo.** Writing "works with Claude Code" in prose is allowed.

## Consequences

- We keep a setup that can switch quickly to an API key if the terms change.
- Re-check the terms before public release. Track that work in Issues.
