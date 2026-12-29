# ADR-0026: Split language support into 3 tiers and do not hide what is not judged

- Status: Accepted
- Date: 2026-12-22
- Supplements the ADR-0005 policy of syntax parsing for major languages and falling back for the rest

## Context

During value validation in #12, we analyzed real PRs in various languages.

- "No problems" and "not judged for this language" were displayed the same way. Even on a C# PR that deleted 25 HTTP endpoints, there were 0 deterministic cards, and the board looked like it had no problems.
- There was no definition of what can be judged for each language. Knowledge such as file extensions, test names, ways to disable tests, and dependency files is scattered as separate lists across multiple files in `src/core/analyze/`. Even when we think we have supported a language, it is easy to leave only some of the lists filled in.

## Decision

- **Split language support into 3 tiers by promised scope.**

  | Tier | What is promised |
  | --- | --- |
  | A Supported | Judge all 5 items: syntax parsing, test recognition, disabled tests, removed assertions, and new dependencies |
  | B Partial | Recognize tests. For the other items, output only those that can be judged and mark the rest as "Not judged" |
  | C Path only | Output only path-based detections, and mark the rest as "Not judged" |

- **Distinguish items that are not judged from "no detections" in `Facts` and on the board.** Do this before adding more supported languages.
- **Collect language knowledge into a single definition per language.** Derive the tier and the "Not judged" display from this definition.
- **Raise a language's tier one language at a time, after deciding which detections to keep** (ADR-0018). Decide which languages to raise and when in GitHub Issues.
- **Alternatives not taken**
  - Adding more languages we can detect first. Unsupported languages will always remain, so the problem of not being able to tell them apart from "no problems" does not go away.
  - Not creating boards for PRs in unsupported languages. Path-based detections and AI explanations are useful regardless of language.

## Consequences

- For languages with narrow support, the board lists "Not judged" items. It looks less reassuring, but readers can see where they should check for themselves.
- This will change the `Facts` schema and the board display. We will get approval for law changes when that work starts.
- There is no implementation yet. Track remaining work in #127.
