# Law Watch

Law Watch keeps the law registry current (blueprint Phase 4). It has two parts, and a person reviews and merges every
change:

1. **The watch** (`.github/workflows/watch.yml`, running `scripts/watch.ts`). Every Sunday at 06:23 UTC it fetches each
   official feed and page the registry watches and compares it with the last run. When something changed, it opens
   an issue for that jurisdiction, labelled `law-watch` and `law:<id>`, listing the new items. If that issue is
   already open, it comments on it instead. Sources that fail to load go in one `[watch] Source failing` issue,
   labelled `law-watch-failing`, so a failure is never silent; that issue closes itself once every source loads.
2. **The verify task**: a weekly task, run by an AI agent, that follows [`verify-prompt.md`](verify-prompt.md) and
   the brief in [`docs/runbook/weekly-verify.md`](../docs/runbook/weekly-verify.md). It works through
   the open watch issues, checks each possible change against the official sources, and prepares a pull request for
   any field that needs to change, or comments and labels the issue `no-change`.

## What it watches

Each entry lists its watched sources under `watch`. Each item gives a `url` on one of the entry's official domains, a
`type`, and the `language` of the page:

| `type` | What it reads | What counts as a change |
|---|---|---|
| `rss`, `atom` | A feed's items: title, link and date | A new or changed item |
| `html` | The part of the page that `selector` (a CSS selector) picks out | New links, or edited text, inside that part |
| `api` | A JSON response: a list of documents with titles and links (as the Federal Register's API returns), SPARQL results, or any other JSON | A new document, or any change to the response |

```yaml
watch:
  - url: https://www.legislation.gov.uk/changes/affected/ukpga/2018/12/data.feed
    type: atom
    language: en
  - url: https://cppa.ca.gov/regulations/
    type: html
    selector: main.main-primary > article
    language: en
```

Pick feeds where they exist, and point a selector at a stable list of news or changes, not the whole page, so a
changed banner or date doesn't raise a false alarm. A source two entries share is fetched once.

An office-wide news list (an attorney general's press releases, say) changes every week for reasons that have
nothing to do with the registry. Give it `keywords`: then only items whose title contains one of them, as whole
words in any case, count, and unrelated news changes nothing:

```yaml
  - url: https://news.delaware.gov/category/justice/feed/
    type: rss
    keywords: [privacy, data, children, social media, AI, robocall]
    language: en
```

## How it behaves

- **One request per source per run**, at most one per second to each site (or the site's `Crawl-delay`, up to a
  minute), with the user agent `Bansat-LawWatch/1.0 (+https://github.com/bewithkhan/bansat)`. It reads each site's
  `robots.txt` first, and a page that robots.txt disallows is reported as failing, not fetched. A site that refuses
  robots.txt itself (HTTP 401 or 403) is treated the same way, as Google treats it.
- **Some entries can't be watched.** When every official source for a jurisdiction asks robots not to crawl it, the
  entry has no `watch` block and the verify task re-checks it by hand as one of the stalest entries. Tennessee
  (`us-tn`) is one: the attorney general's site refuses robots.txt, and the legislature's disallows every robot.
- **Two retries, then failing.** A request that times out, hits a network error or gets HTTP 403, 408, 429 or 5xx is
  tried again 5 and 15 seconds later (or after the site's `Retry-After`, up to a minute). Some official sites sit
  behind load balancers that refuse a share of requests at random; a source only goes in the failing issue when all
  three tries fail. A 404 or an oversized page isn't retried.
- **State without commits.** Between runs the state lives in a workflow artifact (`law-watch-state`, kept 90 days),
  so the watch never commits to the repo. It holds a hash plus each item's title, link and date, never page text
  (BR-05). With no earlier state, a run sets a baseline and opens no change issues.
- **Least privilege.** The workflow can read the repo and its own artifacts, and write issues. It holds no secrets.

## Running it yourself

```sh
node scripts/watch.ts --state /tmp/watch-state.json --write-state /tmp/watch-state.json   # print what changed
node scripts/watch.ts --only uk,ie --state /tmp/watch-state.json                          # some entries only
node scripts/watch.test.ts                                                                # the tests, offline
```

Without `--issues`, it prints the report and opens nothing. The tests replay a known past change, the Data (Use and
Access) Act 2025 amending the Data Protection Act 2018, from fixtures.
