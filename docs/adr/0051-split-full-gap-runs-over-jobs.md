# ADR-0051: Split full oracle-gaps runs over parallel jobs

- Status: Accepted
- Date: 2026-12-30
- Decides how the full runs of ADR-0031 are carried out. When they run stays as ADR-0031 and ADR-0050 decide. Takes up the split that ADR-0050 left for later

## Context

A full `oracle-gaps` run in CI takes 16 to 27 minutes. Running more mutants at a time on the one runner did not shorten it, and neither did making the slowest oracle lighter. The time is spread over 1,560 mutants in 15 owned files.

About a third of the work on mutants belongs to `analyze-pr.ts`. The gap check takes whole files, so no split can finish before that file does.

## Decision

- **A full run is split into three jobs, each checking some of the owned files.** By our measurements, a fourth job would not shorten the longest one.
- **Each job works out the split by itself from the `owns` declarations and the file sizes.** The size stands in for the cost. A new owned file joins a job without anyone listing it.
- **A split that could leave something unchecked fails.** This covers a job without files, and an authored mutant of a file that no oracle owns.
- **The failure report shows the log of every failed job.** One failing job does not stop the others.
- **Alternatives not taken**
  - Listing the files of each job in the workflow. A forgotten file would silently go unchecked (ADR-0031).
  - Splitting by measured time. The times would have to be stored and kept up to date.

## Consequences

- Each job repeats the setup and the unmutated run of its oracles, so the total machine time grows.
- The longest job is the one with `analyze-pr.ts`. Splitting that file is the next step if the runs are still too slow.
