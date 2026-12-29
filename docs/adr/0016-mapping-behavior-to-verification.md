# ADR-0016: Separate deterministic facts from evidence-backed AI inference when mapping behavior to verification

- Status: Accepted
- Date: 2026-12-16

## Context

For each changed behavior, the board shows whether automated verification protects it (ADR-0002). To do that, we need to decide how to map behavior changes to verification (tests, oracles, types, and contracts) (#43).

- Behavvy does not call an LLM. Core accepts an AI claim only after confirming that its evidence exists (ADR-0003).
- Deterministic analysis is language-agnostic and shallow (ADR-0005). It can map files by name (`fileSubject`), but it cannot reach the level of individual behaviors.
- Keep adoption cost low (`docs/CONCEPT.md` §3.6).

We considered four options:

- A. AI inference only: Maps at the behavior level, but cannot guarantee that the check actually protects the behavior.
- B. Deterministic clues only: Reproducible and presentable as fact, but cannot reach the behavior level.
- C. Coverage: Can measure whether code ran, but requires CI artifacts and makes adoption heavy. Running code is separate from checking expectations.
- D. A combination of A through C.

## Decision

- **Combine B and A, and visually separate fact from inference. Do not adopt C for now.**
- **What is shown as fact (deterministic analysis)**
  - Verification files added, changed, or deleted in the PR.
  - Mappings between verification and implementation that can be found deterministically (such as mappings by `fileSubject`).
  - Verification-weakening signals (see the definition of "weakened" below).
- **What is shown as inference (AI)**
  - For each behavior change, the AI lists the checks that protect it. Whenever it lists one, it must cite a verification file as evidence.
  - Core confirms that the evidence exists and rejects any narrative that cites nonexistent evidence (ADR-0003).
  - Treat any behavior change without cited evidence as "not backed". Claiming "backed" requires evidence; claiming "not backed" does not.
- **Accept existing verification unchanged in the PR as backing evidence.**
  - A file qualifies if it exists at head and file-role classification (`src/core/analyze/file-roles.ts`) treats it as a verification file. Production code and documentation do not count as evidence. Types and contracts that this classification does not treat as verification do not currently count as existing verification that can be cited as evidence.
  - Core confirms only this condition. It does not confirm whether that check actually protects the behavior.
  - Because an unchanged verification file has no diff hunks, evidence for it contains only the file path and must not include line numbers. ADR-0003's line-range rule applies only to files changed in the PR.
  - On the board, label it "Existing test (unchanged in PR, inferred)" to distinguish it from checks changed in the PR.
  - We did not choose to disallow them. Doing so would mark even changes protected by existing checks as "not backed", burying the places where a person needs to judge.
- **"Backing weakened" is limited to weakening that can be detected deterministically.**
  - It covers the following changes to a cited check: deleting a verification file, disabling (adding `skip` / `only` / `test.fails` or the equivalent in each language), removing assertions, bulk-updating snapshots, and adding suppression comments.
  - Rewriting expected values is not marked "weakened"; it is shown separately as "a change of promise". Intended specification changes take the same form, so a person judges whether it is weakening.
  - Core deterministically adds "weakened" when a weakening signal in facts overlaps with a check the AI cited as evidence. The narrative does not contain "weakened".
  - We did not choose to have the AI judge weakening, so that what can be reported as fact is not mixed into inference.
- **Decide on coverage later if needed, as an optional extension that does not increase adoption cost.**

## Consequences

- The narrative schema must include, for each behavior change, the AI's claim ("backed" with backing checks cited, or "not backed") and the cited checks (#45, schemaVersion 2). Core adds "weakened" from facts when assembling the board.
- Verifying the narrative reads only facts (ADR-0003). Therefore, the facts schema must include a list of verification files at head; files changed in the PR alone are not enough.
- Detecting weakening signals is tracked in #46, and displaying them on the board is tracked in #48. Record the conditions for judging them in the laws under `oracles/analyze/` (ADR-0005).
- Value validation (#12) will measure the accuracy of this mapping.
