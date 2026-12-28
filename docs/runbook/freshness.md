# Brief: re-check the stalest entries

**When:** every Thursday. **Limit:** at most 16 entries a run, full entries first.

Every entry in Bansat's law registry (github.com/bewithkhan/bansat) carries the date it was last checked. A full
entry is fresh for 30 days and a basic one for 180. Your job is to re-check the entries checked longest ago.

1. Clone the repository and run `npm ci`. Read `AGENTS.md`, `laws/README.md` and `watch/verify-prompt.md`.
2. Read <https://bewithkhan.github.io/bansat/status.json>, or sort the files in `laws/` by `checked.date`, and take
   the oldest entries, full tier first. Skip an entry that has an open pull request.
3. For each entry, open every official source it cites and compare every field with what the source says today.
   Look also for a law the entry should list and doesn't: a replacement act, a major amendment, a new regulator.
4. **Nothing changed, and you re-checked every field:** set `checked.date` to today. Entries re-checked with no
   other change may share one branch (`freshness/<yyyy-mm-dd>`) and one pull request, which lists each entry and
   the sources you opened.
5. **Something changed:** that entry gets its own branch (`law-watch/<id>-<yyyy-mm-dd>`) and pull request, with a
   `history` item, as for the weekly task.
6. **A source wouldn't open:** leave `checked.date` alone and say which source, in the pull request and the summary.
7. Add a dated comment to the "Weekly summary" issue: the entries re-checked, those that changed, and those you
   couldn't finish.

**Never:** set `checked.date` on an entry you only partly re-checked; change `checked.status`; merge.
