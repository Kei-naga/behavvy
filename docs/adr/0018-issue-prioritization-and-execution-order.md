# ADR-0018: Issue prioritization and execution order (vertical slice, dogfooding, and subtraction)

- Status: Accepted
- Date: 2026-12-17

## Context

After the decisions in ADR-0002 (checking behavior against purpose) and ADR-0016 (mapping behavior to verification), the number of open issues reached 32. They mix implementation, documentation, evaluation, per-language analysis, the team server, and harness improvements. If we proceed without criteria for deciding the order of work, we risk adding heavy infrastructure or heuristics with many false positives before value validation.

Also, as ADR-0001 states, unimplemented features, remaining work, and schedules themselves go in GitHub Issues, and we do not keep planning tables that go stale in the repository. We keep only the design decision for prioritization and its reasons in the repository.

## Decision

We add priority labels (`P0` / `P1` / `P2` / `P3` / `frozen`) to GitHub Issues and proceed along the following critical path.

1. **Make P0 (completing the vertical slice for the new concept) the top priority**
   - Connect introducing `schemaVersion 2`, deterministic detection of verification weakening, specification and constraint classification, refreshing the prompts, and UI display end to end. Reach a state where we can actually generate boards for the new concept (ADR-0002 / ADR-0016) as quickly as possible.
2. **Put P1 (dogfooding, subtraction, and value validation) ahead of the team server**
   - Do not wait for the team server (ADR-0007). Adopt minimal automated delivery using GitHub Actions Artifacts or the like on this repository's own PRs, and use daily dogfooding to identify noise and gaps.
   - Complete "subtraction" to reduce false positives in deterministic analysis and verify accepting unchanged tests as evidence, then run value validation on real PRs and finalize the specification.
3. **Start P2 (full automated delivery and team rollout) after value validation**
   - Start work on the team server, sticky comments/uploads, the GitHub Action, splitting huge PRs, measuring success metrics, and the product name after the specification is finalized.
4. **Make P3 (per-language and individual heuristic improvements) conditional on a scope review**
   - Gate per-language analysis accuracy improvements and configuration extensions behind the P1 decision to subtract heuristics with many false positives, and select and implement only those that meet the criteria for keeping (only parts directly tied to reducing false positives, such as excluding noise and exposing `analysisDepth`, may go ahead early).
5. **Freeze (`frozen`) harness hardening and future extensions**
   - Because the current harness foundation (ADR-0012 through ADR-0017) already ensures quality well enough, prioritize development speed until value validation is complete. Do not touch the harness, stricter linting, automated browser tests, observability, or future extensions (remote MCP, other companies' official Actions, GitLab, and the like).

## Consequences

- We created the 5 labels (`P0` / `P1` / `P2` / `P3` / `frozen`) in the GitHub repository and applied them to all 32 open issues.
- We manage updates to individual issue statuses and execution order on GitHub Issues; this ADR holds only the decision criteria and policy.
