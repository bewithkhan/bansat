# Brief: monthly review

**When:** the 10th of each month.

Write the month's review of Bansat (github.com/bewithkhan/bansat) for its owner. You gather facts and report them
plainly; you don't decide anything and you don't sign anything.

1. Clone the repository and run `npm ci`. Read `AGENTS.md`, and the last review in `docs/reviews/`.
2. Gather, for the period since the last review:
   - the watch: every scheduled run and its result; the issues it opened and how many were closed;
   - the review queue: open pull requests and issues, and the oldest of each; branches with no pull request;
   - freshness: entries past their window (30 days for full, 180 for basic), and the ten oldest;
   - the site: whether the last deploy from `main` succeeded;
   - the repository: stars, forks, releases;
   - any issue reporting a security problem, a privacy request or a factual error, and what happened to it;
   - laws the registry records as starting in the next 30 days;
   - what moved on the future-work list in `docs/BLUEPRINT.md` (Part 11).
3. Write `docs/reviews/<yyyy-mm-dd>-review.md`: a short summary first (what went well, what didn't, what needs the
   owner), then a section for each item above, with numbers and links. Say what you couldn't check.
4. Run `npm run check`, then open one pull request (`review/<yyyy-mm-dd>`).
5. Add a dated comment to the "Weekly summary" issue with the headline findings and the pull request's link.

**Never:** fill in a gate row or any approval; change a file outside `docs/reviews/`.
