# ADR-0003: Behavvy does not call an LLM and does not trust AI output

- Status: Accepted
- Date: 2026-12-14

## Context

An AI writes the summary (narrative). AI output can fail to follow the format and can include claims without evidence. A PR's contents can contain prompt injection. Because a board is opened as HTML, embedding the output directly is dangerous.

## Decision

- **Behavvy itself does not call an LLM.** An external AI writes the narrative.
  - Automatic generation: the official agent Action
  - Manual generation: the user's AI client
- **Always verify the narrative.**
  - Validate it against a schema.
  - Confirm that the evidence exists. Each evidence file must be included in facts. If line numbers are specified, they must overlap a changed line range.
  - Deterministic analysis computes the changed line ranges for each hunk of the unified diff.
  - Reject it on any violation.
- **Always escape strings embedded in HTML and SVG.** Limit URLs to safe schemes.
- **Do not have the AI write a diagram DSL (such as Mermaid).** Core deterministically draws SVG from structured data validated with Zod.
- **The board's client-side script only manipulates DOM attributes.** It does not insert HTML dynamically via `innerHTML` or similar means.
- **Explicitly delimit text from the PR as untrusted data when passing it to the AI.**
- **Only deterministic code performs external writes (PR comments and uploads).** The publish tool for manual generation is an exception; it runs only when the user approves it in their client.
- **When a change exceeds the size limit, output a degraded version (facts only) without a narrative.**

## Consequences

- Core's verification, not the AI, guarantees the floor on board quality.
- The board records the generation method and model name so users can judge differences in quality.
