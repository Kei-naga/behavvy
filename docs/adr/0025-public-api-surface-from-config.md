# ADR-0025: Decide public API severity only from the public surface declared in configuration

- Status: Accepted
- Date: 2026-12-20
- Supplements how public API changes are handled under "Risk and side-effect signals" in ADR-0005

## Context

Previously, the public-api signal marked any change in an export's signature string as a "Breaking change" (high, hard to reverse) (#112).

- Even compatible changes were rated high. Examples include adding an optional property to an interface, adding a comment inside an interface, reordering members, adding an optional parameter, and simply adding a single `export *` line. Every `export *` line was compared under the same name, `*`.
- At the same time, genuinely breaking changes such as removing a method from a class, removing an exported Go const, or removing a Python module variable produced no signal at all. What goes into the signature string differs by language and declaration kind.
- In the first place, only the entry points of a published package can break external users. That PR's type checking and CI catch breakage to callers inside the repository. A `private` app has no external contract.

Judging compatibility accurately requires a type system for each language. Maintaining that ourselves increases maintenance cost with every language and leads to an endless list of exceptions.

We considered the following levels:

| Level | Question | Cost per language |
| --- | --- | --- |
| 1. Public surface | Which files form the external contract? | Zero if declared in configuration |
| 2. Visibility | Which names are exported? | Small and stable, since it is part of the language specification |
| 3. Signature string comparison | Did something change? | Formatting and comment handling differ by language and kind |
| 4. Compatibility judgment | Does it break? | It is the type system itself, with no limit |

## Decision

- **Limit per-language deterministic analysis to level 2.**
  - Compare added, removed, and modified (kind or signature change) exported names per file.
  - Compare `export * from X` as a separate export for each re-export source `X`.
  - Use signature comparison (level 3) only as a marker that something "changed", and do not use it as grounds for severity.
  - Do not perform compatibility judgment (level 4).
- **Decide severity only from the public surface declared by the user (level 1).**
  - Users declare the public surface with `risk.public_api_paths` (an array of globs) in `.pr-storyboard.yml`. It is unset by default, and we do not infer the public surface.
  - Any export change in a public surface file is `public-api` (high, hard to reverse, specification and constraint changes), regardless of how it changed. This includes additions, because once an API is published it is hard to remove. Use the title "Public API change", not "Breaking change".
  - Treat a renamed file as a public surface file if either its new path or its old path matches the public surface. Because users import modules by path, renaming a public surface file alone triggers `public-api` (high), with the old path written at the start of the details. Renaming a file outside the public surface triggers nothing on its own.
  - Classify export changes outside the public surface as a new kind, `export-change` (low). Do not count them as specification and constraint changes.
  - While `risk.public_api_paths` is unset, append "Not treated as public API because no public surface is configured." to the details of `export-change`. Repositories without a public surface can clear this note by explicitly setting `public_api_paths: []`.
- **Leave explaining compatibility to the AI that writes the board and to the user's CI.**
  - The AI reads the diff and explains in the board text whether the change is compatible.
  - Libraries that need strict judgment run ecosystem-specific tools (such as api-extractor, Go's apidiff, cargo-semver-checks, and griffe) in their own CI. Instead of running those tools ourselves, we will provide a separate way to ingest CI results (separate issue).
- **Alternatives not taken**
  - Parsing each language to distinguish additions of optional properties or parameters. This grows TS-specific code and leads to endless exceptions for reordering, comments, type widening, and similar changes. Missed class methods would also remain.
  - Rating only removals and kind changes as high. Non-breaking changes would stay high, such as moving a function to another file and re-exporting it, rewriting a `const` function as `function`, or moving a Python `def` to another module and importing it. Eliminating any of those false positives requires adding per-language exceptions.
  - Inferring the public surface from `exports`, `main`, and similar fields in package.json. We would have to maintain per-ecosystem inference rules, and this does not work outside JS.
  - Running ecosystem-specific tools inside our pipeline. This requires a toolchain for each language, and building base and head would execute code from the PR (ADR-0003, ADR-0006).

## Consequences

- In repositories that do not declare a public surface, export changes no longer trigger high or "hard to reverse". Published libraries do not get high even for breaking the public API until they configure `risk.public_api_paths`.
- The source of truth for the judgment is `src/core/analyze/public-api.ts`, and the contract is the laws in `oracles/analyze/code-risks.oracle.test.ts` and `oracles/analyze/risk-file-roles.oracle.test.ts`.
