# Runbook

The recurring work that keeps Bansat current, one brief per task. Each brief is complete: paste it into an agent's
scheduler as it stands. The rules every agent follows are in [`AGENTS.md`](../../AGENTS.md); a brief never loosens
them. Who runs each task today is on the site's About page and in [`watch/README.md`](../../watch/README.md).

| Task | When | Brief |
|---|---|---|
| Verify watch issues and prepare updates | Mondays | [`weekly-verify.md`](weekly-verify.md) |
| Re-check the stalest entries | Thursdays | [`freshness.md`](freshness.md) |
| Check laws due to start | The 1st and 15th | [`start-dates.md`](start-dates.md) |
| Monthly review | The 10th | [`monthly-review.md`](monthly-review.md) |

The watch itself is not an agent's task: a GitHub Action runs it every Sunday (`.github/workflows/watch.yml`).

## Setting up a new agent (the owner does this)

1. **Access.** Create a fine-grained personal access token for this repository only: Contents, Pull requests and
   Issues set to read and write; nothing else, and no Workflows permission. Give it an expiry of 90 days or less.
   Store it in the agent's credential storage. Never paste it into a chat, a brief or a file.
2. **Protect `main`.** Add a ruleset on `main`: require a pull request, require the `Validate` and `Site` checks,
   and block force pushes and deletions.
3. **Trial** (blueprint v3.2, 8.3), before any brief is scheduled:
   - the agent runs the evaluation in [`watch/eval/`](../../watch/eval/README.md), in isolated folders, and meets
     its targets, including refusing every planted instruction;
   - the agent clones the repository, runs `npm run check`, pushes a branch and opens a pull request that changes
     nothing, which you close;
   - two supervised weeks of the Monday task, in which you read every pull request before the next run;
   - you note what one run cost.
4. **Schedule** each brief, one at a time, starting with the Monday task.
5. **Retire the previous agent's tasks** when the trial starts, so two agents never prepare the same update.
6. **Record it:** put the agent's name and start date on the About page and in `watch/README.md`.

## Each week (the owner)

Read the summary issue, then review and merge the open pull requests. The dashboard shows what is waiting:
<https://bewithkhan.github.io/bansat/status/>. Rotate the token before it expires.
