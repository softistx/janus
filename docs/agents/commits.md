# Commits and merges

## Commits and merges

**A commit's subject follows Conventional Commits**, as `~/.claude/CLAUDE.md`
"Commits" sets it: `type(scope)!: description`, the description starting with a
lowercase letter. What is this repository's own:

- **The scope is the package's directory name**, without `@nxgt/`:
  `fix(janus-webhooks): …`, or `docs(janus, janus-telemetry): …` for two. It
  names the package whose changelog the change belongs to. The early
  `feat(permissions)` commits named a module, not a package; that is not
  repeated.
- **No scope** for a change to the repository rather than to one package:
  `ci:` for the workflows and the setup action, `chore:` for the skeleton, the
  changeset scripts and a package made publishable, `docs:` for this file and
  for documentation across packages. `build` is build configuration:
  tsconfig, bundler, packaging.
- **A `!` after the scope** marks a breaking change:
  `feat(janus-drizzle)!: unprefixed tables, …`.
- **An identifier keeps its case** at the start of the description:
  `fix(janus-hono): bindJanus binds what permission() takes`. The description
  has no final period.
- **The body says why, and what was measured.**
- **History before 2026-10-23 used capitalised summaries**
  (`fix(janus): Name the subject's type, …`); a review does not flag those
  commits.

**A pull request is merged with a merge commit** (`Merge pull request #N from
…`), never squashed or rebased, and a branch behind `develop` is brought up to
date by merging `develop` into it. Each commit then reaches `develop` with its
own subject, so its own scope, and the merge commit records which pull request
carried it.
