# ADR-0019: 5 principles for designing agent context

- Status: Accepted
- Date: 2026-12-19

## Context

ADR-0001 (where information lives) and ADR-0012 (a harness that enforces rules with mechanisms) build on widely known best practices for designing agent context. However, they do not state which principles they follow or where they intentionally depart from them. When that foundation is not visible, you cannot judge what to protect when changing the harness, and even changes that depart from the principles pass as "not violating an ADR".

## Decision

Design the context given to agents around the following 5 principles. Judge changes to the harness or how documents are organized against these 5.

1. **Make the entry point a map, not an encyclopedia.**
   - Limit `AGENTS.md` (which `CLAUDE.md` only imports) to pointers, commands, and prohibitions. Keep our own content to about 50 lines, and do not exceed 300 lines even with the template included.
   - Split detailed decisions into `docs/adr/`, intent into `docs/CONCEPT.md`, and procedures into skills (`.agents/skills/` and `.claude/skills/`), so agents read them only when needed.
   - Put rules that apply only to specific paths in mechanisms that act on those paths (path-scoped rules, lint target file patterns, and permissions), not in the always-read entry point.
   - Think of preventive measures as mechanisms first (hooks, lint rules, and review prompts). Add something to the entry point only when a mechanism cannot express it and an agent would make a mistake without it.
2. **Do not write down what you can learn by reading the code.**
   - Ask of each line, "Would an agent make a mistake if you deleted this line?" If no, delete it (ADR-0001).
   - Keep only decisions and their reasons, hidden traps, custom commands, and repeated mistakes. Do not copy the directory structure or the list of scripts from `package.json`.
3. **Make the repository and GitHub the sole record.**
   - Knowledge that exists only in chat, personal notes, or a person's head does not exist for an agent. Put design decisions in `docs/adr/` and current behavior in code and tests.
   - **Intentional departure**: Put execution plans, remaining work, and technical debt in GitHub Issues, not in "a file in the repository" as best practices recommend (ADR-0001, ADR-0018). Plan files go stale faster than code, and the harm of agents reading a stale plan as truth outweighs the harm of splitting where information lives. Agents can also read Issues with `gh`, so they do not fall outside the record.
   - Keep only that person's preferences in an agent's personal memory (under the user's home directory). When you notice project knowledge has ended up there, move it to an ADR, code, or an Issue.
4. **Prevent documents from going stale by writing only what does not easily go stale.**
   - Check document cross-references and ADR format every time with the structural test (`tests/acceptance/harness/doc-references.test.ts`) inside `npm run check`.
   - **Intentional departure**: Do not maintain a mechanism that periodically scans for and fixes drift between documents and actual code. An ADR records a decision and its reason at the time it was made; it is expected to drift from the implementation and is not something to keep aligned. Other documents (`docs/CONCEPT.md` and `AGENTS.md`) hold only intent, pointers, and prohibitions that do not easily go stale, so a mechanism to keep them aligned is not worth its cost.
5. **Turn error messages into living documentation.**
   - Do not write invariants in documents; encode them in lint rules, structural tests, and hooks (ADR-0012).
   - Build violation messages we write ourselves from "problem", "`Fix:` how to fix it", and "`See:` the ADR giving the reason". Agents learn the rule they need only at the moment they violate it. Current examples: `eslint.oracle.config.mjs`, `.claude/hooks/safety-gate.mjs`, `.claude/hooks/adr-on-stop.mjs`, and `scripts/oracle-laws.mjs`.
   - We do not require existing structural tests or default messages from lint tools to follow this format.
   - When a mechanism detects only part of a rule, do not copy its detection criteria into the entry point, PR template, or messages as if they were the rule itself. Point to the ADR that is the source of truth for the rule. In one case, the 3 conditions in ADR-0013 were read as "all changes that require an ADR", and what ADR-0001 calls a design decision was not recorded in an ADR (#98).

## Consequences

- We do not rewrite the bodies of ADR-0001 or ADR-0012; this ADR makes their foundation explicit.
- The line counts in principle 1 are guidelines and are not checked mechanically.
- This ADR does not carry out additional harness hardening based on these principles. Track hardening identified against these principles in Issues (such as #98).
