# ADR-0043: Store signals as values per kind and build text when displaying

- Status: Accepted
- Date: 2026-12-26
- Includes this change in `schemaVersion: 3` (unreleased), the version introduced in ADR-0040

## Context

`facts.risks` held an English `title` and `detail`. We built Japanese boards by replacing that English text with regular expressions.

- Even a small change to the English text breaks the replacement, so the text stays in English. PR comments stayed in English even in Japanese.
- Each new language adds another set of regular expressions tailored to the English text.
- Readers of `board.json` have to extract counts and package names from the text.

## Decision

- **Store signals as values with a fixed type for each kind (such as files, counts, and package names), and store no text.** Do not change when they are raised or their severity.
- **Build the text for each language from the kind and values when making a board or PR comment.** Require every kind in each language's table, so adding a kind without writing its text fails type checking.
- **Merge signals with the same kind and target into one entry.** Use the file path as the target. For kinds that can appear multiple times in the same file, also include the abstraction name or which setting it is. For dependencies between modules, use both ends as the target. Determine the sort order from this same kind and target.
- **Pass only the values to the AI in MCP responses as well.** The AI writes in its own words, so adding English text would duplicate the same fact.
- **Alternatives not taken**
  - Building and storing text in every language during analysis. Adding a language would change the shape of `board.json`, and you could not extract values either.
  - Keeping `title` and adding values separately. When the text and the values disagree, there is no way to tell which one is right.

## Consequences

- Signals in `board.json` no longer have `title` and `detail`. Boards saved in earlier versions cannot be read.
- Finding multiple suspected secrets of the same kind in one file still produces one entry, as before.
- Signals are grouped by kind. Previously, they were ordered by their English text.
