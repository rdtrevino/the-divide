# Operating rules for agents

Owner decision, 2026-12-03: agents ship. The Release Manager runs this repository's checks and the owner-lane guard
on a pull request, reviews it, and merges it when all three pass. A merge to `main` deploys.
This file wins over any older line in this repository that says the owner merges or signs off.
The full rules every agent follows are in `rdtrevino/studio-team`, `RULES.md`, section 1.

## The three lanes

| Lane | What | How |
| --- | --- | --- |
| Ship alone | Any change that passes the checks | Open a pull request; the Release Manager merges it on a pass |
| Ship and flag | Sign-in, data access rules, migrations that only add, security headers, public URLs and API shapes, CI | Label the pull request `high-stakes`; the Release Manager gives it a security pass; the brief lists it |
| The owner's yes | Money, accounts and agreements, anything public in the owner's name, a new product, the paths in `.github/owner-paths.txt`, and migration SQL that drops or deletes data | File an issue titled `Decision: ...` labelled `needs-owner`, then stop |

Rule and card changes stay the owner's creative call, as `CLAUDE.md` says (brainstorm, test with strong bots,
report with tables, then build what the owner approves): `rules/`, `cards/changes/` and `design/vision.md` are
owner paths. Work on the online game, the simulators and the tools ships alone.

## How a pull request merges

The Release Manager is the only one that merges, and only when all three pass at the pull request's head commit. No
GitHub Actions minutes are used: the checks run on the studio PC, in the Release Manager's own copy of the repository.

- **The guard** refuses a pull request that touches a path in `.github/owner-paths.txt` or adds migration SQL that
  drops or deletes data, unless it carries `owner-ok`. The guard is `tools/guard.py` in `rdtrevino/studio-team`. Only the Release
  Manager adds that label, and only on the owner's yes. Never add it yourself.
- **The gate**, which the Release Manager runs itself: `scripts/check.sh`, which runs `npm ci`, `npm run typecheck`, `npm test`
  and `npm run build` in `game/`: the steps `.github/workflows/deploy-site.yml` runs, plus the typecheck.
- **The review** against the issue, `AGENTS.md` and, for a visible change, `DESIGN.md`. Its verdict comment holds
  all three results.

A pull request that changes after a pass waits for a new verdict. GitHub Free cannot enforce this on a private
repository, so nobody else merges: that is the rule.

A `fix` verdict sends the pull request back to its builder, on the same branch, at most twice. A third `fix`
becomes a decision for the owner.

## Labels

| Label | Meaning |
| --- | --- |
| `goal` | The pinned issue that holds the owner's current goal for this product, copied from the vault |
| `ready` | An issue Engineer may take now (Engineer checks every two hours) |
| `high-stakes` | A pull request that needs the Release Manager's security pass and a line in the brief |
| `needs-owner` | A decision only the owner can make |
| `owner-ok` | The owner's yes on a pull request in the owner's lane; the Release Manager adds it only on the owner's yes |
| `fix` | The Release Manager sent the pull request back to Engineer |
| `revert` | A pull request that undoes a release that broke the live site |

## Deploys and rollback

`.github/workflows/deploy-site.yml` publishes the online game from `main` to https://thedivide.pages.dev. The Release Manager checks the live site after each merge. If it broke, Engineer opens a revert pull request,
which the Release Manager checks and merges like any other. A revert is always in the first lane.
