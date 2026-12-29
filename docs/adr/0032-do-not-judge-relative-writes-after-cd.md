# ADR-0032: Safety Gate does not judge relative paths after `cd`

- Status: Accepted
- Date: 2026-12-24

## Context

Safety Gate (ADR-0012, ADR-0015) did not look at `cd` inside a command and resolved relative paths from the session's working directory. As a result, it asked for approval just for moving to a temporary directory with `cd "$d"` and creating `package.json`.

## Decision

- When a command changes directory with `cd` or similar, treat any write to a relative path later in the same command as an "unknown path" (ADR-0015) and do not ask for approval.
- Do not change how Safety Gate judges destructive commands, credential file names, or writes to absolute paths.
- Do not track the destination directory. Handling cases such as subshells, `||`, and `popd` never ends, which is not worth it for a mechanism that only prevents accidental mistakes.

## Consequences

- Writes such as `cd oracles && echo x > laws.lock.json` pass without approval. We knowingly loosen this.
- Safety Gate looks for the word `cd` without checking whether it is in command position. Even when it appears only as an argument, as in `grep cd file && echo x > biome.json`, it does not judge relative paths that follow. Writes inside `$(...)` do not inherit the directory change. Both are deliberate compromises to avoid adding more cases.
