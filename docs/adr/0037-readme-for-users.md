# ADR-0037: Add a README for users and check copied content with tests

- Status: Accepted
- Date: 2026-12-25
- Adds `README.md` and `README.ja.md` to the "documents in the repository" listed in ADR-0001

## Context

ADR-0001 limits which documents may live in the repository. It does not list a README. Once we distribute the package on npm (ADR-0028), the README is the first thing users read.

Users need to understand setup steps and configuration options without reading the code. However, writing them down creates a copy of the code, which goes stale in the way ADR-0001 tries to avoid.

## Decision

- **Make the English README the source of truth and include a Japanese version** (decided in #82).
- **Include in the README only what users need to decide whether to use it and get started.** Do not even link to developer information (design decisions, the contributor guide, or individual Issues).
- **List only major items for future plans in the README.** This is an exception to ADR-0001's rule against writing plans in the repository, because they help users decide whether to use it. Do not include timelines, and track individual work in Issues.
- **Check copied parts against the source of truth with tests.**
  - The example configuration can be parsed as a real configuration and includes every field in the schema.
  - The supported languages table matches the categories determined by the definitions in `src/core/analyze/languages.ts`.
  - The pinned version matches `package.json`.
  - Links to files in the repository are not broken.
- **Alternatives not taken**
  - Explaining configuration options by linking to the schema. That eliminates the copy, but forces users to read TypeScript.
  - Generating descriptions of the configuration options from the schema. There are fewer than 10 options, so the generation mechanism would be heavier than the descriptions themselves.

## Consequences

- In a PR that bumps the version, update the version in the README as well. If you forget, the tests fail.
- When a planned item is implemented or dropped, remove it from the README too. Tests do not catch this.
- Tests do not catch whether the descriptions mean the right thing, or drift between the English and Japanese text.
