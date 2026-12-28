# Brief: laws due to start

**When:** the 1st and the 15th of each month.

Bansat's law registry (github.com/bewithkhan/bansat) records laws that are enacted but not yet in force, with the
date they are due to start. Start dates move: Chile's 2026 law was postponed nine days before it was due. Your job
is to check each one near its date.

1. Clone the repository and run `npm ci`. Read `AGENTS.md`, `laws/README.md` and `watch/verify-prompt.md`.
2. Read <https://bewithkhan.github.io/bansat/status.json>. Take every law under `overdue` (recorded as not yet in
   force, with a start date that has passed) and every law under `upcoming` that starts within 21 days.
3. For each, find in an official source whether it has started, will start on that date, or was postponed or
   amended. Look for an amending law as well as the law itself.
4. **Started:** set `status` to `in-force` and keep `in_force_from`, with a `history` item citing the source.
   **Postponed or amended:** keep `enacted`, change the date, list the amending law, add a `history` item.
   **Not confirmed either way:** change nothing, and say so.
   Never mark a law in force before its start date.
5. One branch and pull request per jurisdiction (`law-watch/<id>-<yyyy-mm-dd>`).
6. Add a dated comment to the "Weekly summary" issue: each law checked, what the official source shows, and each
   pull request.
