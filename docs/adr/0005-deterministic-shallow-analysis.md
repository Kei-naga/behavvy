# ADR-0005: Deterministic analysis is language-agnostic and shallow

- Status: Accepted
- Date: 2026-12-14

## Context

The facts part of a board must be identical on every run, for repositories in any language. However, maintaining a deep analyzer for each language is heavy.

## Decision

- **Syntax extraction**
  - Use web-tree-sitter (WASM) and queries for major languages.
  - Fall back to regular expressions for languages without queries.
  - Do not throw exceptions on malformed or empty input.
- **Dependency graph**
  - Build it per directory (module).
  - Limit its scope to changed modules and their adjacent modules one hop away.
  - Draw the board's change map at the same granularity.
- **Items handled deterministically**
  - manifest / lockfile diffs
  - Noise classification (`linguist-generated` / `linguist-vendored` in `.gitattributes`, generation markers, and lockfile, snapshot, fixture, and mock paths)
  - Path rules (migrations, CI, IaC, configuration, authentication)
- **Risk and side-effect signals**
  - Detect them deterministically whenever possible.
  - Distinguish them from AI-inferred signals by type and label.
  - Exclude test files and documentation from signals that assume production code.
- **User configuration**
  - Users can add and override rules in `.pr-storyboard.yml`.
  - Both automatic and manual generation read the same configuration.
- **Determinism**
  - Analysis results do not depend on the order of input files.
  - Sort in UTF-16 code unit order so results are not affected by ICU differences.
- **Change size limit**
  - When the number of changed lines in target files exceeds the limit, treat the change as truncated (see ADR-0003 for the degraded version).

## Consequences

- This ADR sets policy only. Record the types of signals to detect and the conditions for judging them in the authority of each law in `oracles/analyze/` as maintainer decisions (decision-maker, date, and rule). The behavior of `src/core/analyze/` is evidence, not authority.
- Track accuracy improvements and additional language support in Issues.
