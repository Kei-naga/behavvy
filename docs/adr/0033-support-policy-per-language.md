# ADR-0033: Set a support policy per language and distinguish it from temporary limits

- Status: Accepted
- Date: 2026-12-25
- Applies the 3 tiers from ADR-0026 to each language

## Context

ADR-0026 only decided how to split the tiers. Which languages we intend to support at each tier is written only in #127.

The definitions in `src/core/analyze/languages.ts` show what can be judged for each language. However, they do not show whether an item that cannot be judged is intended scope or a temporary state we plan to fill in later.

## Decision

- **The policy for each language is as follows** (decided in #127 on 2026-12-22).

  | Language | Tier | Position |
  | --- | --- | --- |
  | TypeScript / JavaScript, Python, Go | A | Keep judging all 5 items |
  | Rust, C#, Dart | B | Temporary. Candidates to raise to A |
  | C / C++, Java | B | Temporary. Next candidates after the 3 above |
  | Kotlin, Ruby, PHP, Swift, Scala, Elixir | B | Not included as candidates to raise to A. Show items that cannot be judged as "Not judged" |
  | Languages without a definition | C | Output only path-based detections |

- **Treat items that cannot be judged for tier B languages as "Not judged", not as bugs.** On the other hand, failing to recognize tests or generated files leads to false positives, so we fix that regardless of tier. The current ones are Rust inline tests, Django's `tests.py`, and Dart generated files.
- **Do not include import resolution for the dependency graph in the 5 items.** We defer support for multiple languages (#37).
- `languages.ts` is the source of truth for what can be judged for each language. We do not copy it here. We decide the order and timing of starting work in GitHub Issues.

## Consequences

- When you find an item missing from `languages.ts`, you can check the intent in this table.
- When we change the candidates or raise a language's tier, we replace this ADR with a new one.
- Groovy and Haskell are defined in `languages.ts`, but they do not appear in the #127 decision. Their policy is undecided.
