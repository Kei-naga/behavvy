# ADR-0039: Make all text embedded in the sticky comment inert under the same rules and protect it with unit tests

- Status: Accepted
- Date: 2026-12-26
- Applies ADR-0003's "does not trust AI output" to the sticky comment (ADR-0002)

## Context

The sticky comment contains the AI-written summary and signal titles that include PR file paths. We had not decided how strictly to make that text inert or how to protect it (#113).

When we rendered text with the GitHub Markdown API (`POST /markdown`) to check, we found syntax that backslash escaping alone does not stop. This happens because GitHub also creates links from text after rendering Markdown.

- `GH-111`, commit SHAs, `GHSA-…`, and `CVE-…` become links. `GH-111` is the same reference as `#111`.
- `$x$` becomes a math expression, and `[ ]` at the start of a list item becomes a checkbox.

## Decision

- **Display embedded text only as plain text.** Never let it become a link, image, mention, reference, math expression, checkbox, or formatting. Because the comment is posted under a user's or a bot's name, do not let text written by someone else create links or notifications.
- **Treat text the same regardless of its source.** Pass both AI-written text and titles produced by deterministic analysis through the same function (`escapeMarkdownText`). Titles also include PR file paths.
- **Use a zero-width space to break syntax that symbol escaping does not stop.** Insert it only inside syntax that GitHub reacts to, not in ordinary text or file paths.
- **Protect it with a table-driven unit test.** It is a standalone pure function, so it falls under unit tests by the criteria in ADR-0021.
- **When adding a syntax pattern, render it with the GitHub Markdown API to verify it and add the example to the table.** Routine checks do not call the API (ADR-0010).
- **Alternatives not taken**
  - Adding an oracle modeled on a GFM renderer. Every gap found this time comes from GitHub's own post-processing, so a general renderer would not find it. It would only add a dependency.
  - Omitting the summary and titles and posting only counts and a link. Readers would no longer be able to grasp the key points from the comment alone, which goes against ADR-0002.
  - Wrapping the text in code spans. Long summaries would become hard to read.

## Consequences

- Copying a split SHA or reference from the comment includes zero-width spaces. The target commit SHA appears on a separate line, so you can copy it from there.
- We break any run of 7 or more hexadecimal characters, even if it is not a commit SHA. Long numbers and file names containing such runs will also not match the original string when copied. Only the renderer can tell whether a string is a real commit.
- If GitHub starts reacting to new syntax, we will not notice automatically.
- We do not stop custom autolinks configured by repository administrators (for example, `TICKET-123`). Their targets are limited to what the administrators chose.
