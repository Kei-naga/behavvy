# ADR-0012: Enforce the AI development harness with mechanisms, not requests

- Status: Accepted
- Date: 2026-12-14

## Context

Agents forget instructions written in documents during long sessions. They also sometimes loosen tests or configuration to reach an immediate goal. Agents follow reminders written in documents only "almost every time". They follow what hooks and checks enforce every time.

## Decision

- **Use `AGENTS.md` as the single entry point.**
  - Claude Code imports `@AGENTS.md` from `CLAUDE.md`.
  - Limit what you write there to pointers, commands, and prohibitions (ADR-0001).
- **Do not copy official skills.**
  - Keep pointers in `.agents/skills/` to the actual skills in `node_modules`.
  - For Claude Code, link to those pointers from `.claude/skills/`.
- **Automate verification with hooks.**
  - After an agent edits a file, lint and format it and return the result to the agent.
  - When the agent tries to finish, run `npm run check`. Do not let it finish while the check is failing. Use `stop_hook_active` to prevent infinite loops.
- **Protect quality standards with permissions.**
  - Require confirmation from a person every time before editing: `oracles/**`, harness configuration, test and lint configuration, and CI workflows.
  - The agent may run verification commands without confirmation.
- **Prevent mistakes with tests or mechanisms.**
  - When an agent makes a mistake, do not add a reminder to a document.
  - Use a test, lint rule, or hook to prevent it next time.
  - Move checks to the fastest layer possible (right after editing → before commit → CI).
- **Division of work between people and AI**: A person approves laws and merges PRs.

## Consequences

- The source of truth for hooks and permissions is `.claude/settings.json` and `.claude/hooks/`.
- Track harness hardening in Issues.
