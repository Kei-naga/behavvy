# ADR-0049: Write documents in English and keep Japanese translations in docs/ja

- Status: Accepted
- Date: 2026-12-29
- Makes a one-time exception to the rule in ADR-0001 that the body of an Accepted ADR is not rewritten, and moves the Japanese README of ADR-0037

## Context

Behavvy is open source, and its README, code, tests, and commit messages are in English. The concept document and the ADRs were in Japanese. A contributor who does not read Japanese could not learn why the design is the way it is, although `CONTRIBUTING.md` and the oracles point to those documents as their authority.

## Decision

- **Every document in the repository is in English.** The only exception is `docs/ja/`.
- **`docs/ja/` holds Japanese translations of the documents that explain the product:** `docs/ja/README.md` (formerly `README.ja.md`) and `docs/ja/CONCEPT.md`. The English version is the source of truth. A change to the English version updates the translation in the same pull request.
- **ADR-0001 through ADR-0048 are translated into English in place.**
  - This is a one-time exception to ADR-0001. It changes the language, not the decisions, and the status and date of each ADR stay as they were.
  - The Japanese originals stay in the Git history. If a translation and its original disagree, the original decides, and the translation may be corrected.
  - From here on, the rule of ADR-0001 applies to the English text.
- **The labels Behavvy shows in Japanese are not affected.** `language: ja` is a feature of the product.
- **Alternatives not taken**
  - Keeping the Japanese ADRs next to the English ones. Two copies of 48 documents drift apart, and nobody would know which one to trust.
  - Writing only new ADRs in English. Most of the decisions a contributor needs are in the existing ones.

## Consequences

- `tests/acceptance/harness/doc-references.test.ts` fails when a document outside `docs/ja/` contains Japanese.
- The ADR header fields are now `Status` and `Date`.
- No test notices when the prose of a translation in `docs/ja/` falls behind the English version.
