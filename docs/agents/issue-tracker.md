# GitHub Issues

Track tickets and specs in [barnabyg/theCabin Issues](https://github.com/barnabyg/theCabin/issues). Use the connected GitHub app for supported operations. When using `gh`, pass `--repo barnabyg/theCabin` to target this repository explicitly.

## Working with tickets

- Publish a spec or ticket as an issue. With the CLI, use `gh issue create --title "..." --body-file <path>` for a multiline description.
- Fetch a ticket with `gh issue view <number> --json number,title,body,labels,comments,state`. Find open tickets with `gh issue list --state open` and add `--label <label>` to filter.
- Link implementation tickets to their spec as GitHub sub-issues. If sub-issues are unavailable, record `Part of #<parent>` at the top of each child and list the children in the parent.
- Record blockers with GitHub issue dependencies. If unavailable, add `Blocked by: #<number>` to the blocked issue. Work can start when all blockers are closed.
- Apply or remove the [configured triage labels](triage-labels.md) with `gh issue edit <number> --add-label <label>` or `--remove-label <label>`.
- To close a ticket, post the resolution with `gh issue comment <number> --body-file <path>`, then run `gh issue close <number>`. A separate comment also records the resolution on an already closed issue.

## Pull requests

**PRs as a request surface: no.**
