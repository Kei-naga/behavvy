# ADR-0050: Skip oracle-gaps for releases and test helpers

- Status: Accepted
- Date: 2026-12-29
- Narrows what ADR-0031 counts as a change that can alter the result of `oracle-gaps` on a PR. The rest of ADR-0031 stays as it is

## Context

A full `oracle-gaps` run in CI has grown to 17 to 27 minutes. Among the latest 100 runs, 34 PR runs took more than about 7 minutes, and at least 17 of them could not have found anything:

- 13 were started only by files in `tests/support/`. No oracle imports that directory anymore.
- 4 were started only by the version number that a release writes to `package.json` and `package-lock.json`.

## Decision

- **A change under `tests/` starts a full run only while an oracle imports from `tests/`.** The imports are read each time, so an oracle that starts to use a test helper brings the directory back into scope by itself.
- **A change to `package.json` or `package-lock.json` starts a full run unless only the version of Behavvy itself changed.** If the files cannot be compared, the job fails instead of skipping.
- **Alternatives not taken**
  - Keeping the evidence of earlier runs in the CI cache. Stale evidence has reported false gaps (issue #126).
  - Running four mutants at a time instead of two on the four-core runner. The one run we measured took 20 minutes, while two runs with the default within a day of it took 16 and 17. Runs of the same code vary by several minutes, so this does not show that it is slower, but it shows no gain.
  - Splitting the owned files over several jobs. The nightly failure report reads the log of one job and would have to merge several. We will revisit this if the runs stay too slow.

## Consequences

- Release PRs, and PRs that change only test helpers, finish the `oracle-gaps` job after judging the scope.
- The scope check finds imports by their text. An oracle that reached a test helper through a computed path, or through a file outside `oracles/`, would not bring `tests/` back into scope. The nightly run still covers it.
