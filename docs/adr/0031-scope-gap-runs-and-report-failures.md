# ADR-0031: Run oracle-gaps on PRs only when the result can change, and report nightly failures as an issue

- Status: Accepted
- Date: 2026-12-24
- This ADR decides the scope of CI and scheduled runs and how to handle failures for ADR-0010's "when you change oracles or owned code, in CI, and on a schedule".

## Context

`oracle-gaps` takes about 9 to 15 minutes per run in CI. On PRs, changing anything under `src/**` triggered a full run, even though oracles own only some files in `src/`. Even changes limited to unowned code still tried all the same mutations.

The nightly full run had no mechanism to catch failures. We relied only on GitHub's default notifications, and failures did not remain as open work.

## Decision

- **On PRs, do a full run only when an oracle, owned code, or the gap check configuration changes.** Read the list of owned code from the oracles' `owns` declarations each time. If changes cannot be judged, fail instead of skipping.
- **Do a full run on main every night.** This finds any gaps missed when judging PRs.
- **If a full run on main fails, create one issue.** If one is already open, add a comment to it. Close the issue the next time a run succeeds. The issue includes the run URL, the target commit, the diff since the last successful full run, and the remaining gaps.
- **Locally, run only the relevant owned code with `--source`.** Leave full runs to CI.
- **Alternatives not taken**
  - Increasing the frequency of scheduled runs. If main has not changed, it only repeats the same result, and the problem of missing failures remains.
  - Doing a full run on every merge to main. We will revisit this if nightly runs prove too slow.
  - Listing owned code in the workflow's `paths`. That would require maintaining the list in two places alongside `owns`, and forgetting to add a file would silently skip it.

## Consequences

- A change to unowned code can create a gap in owned code that uses it. In that case, we will not notice it until the next night. The oracles on every `npm run check` stop the promise-breaking change itself.
- The `oracle-gaps` job starts on every PR, but if nothing is in scope, it ends after judging.
- Only a dedicated job that installs no dependencies gets permission to write issues.
