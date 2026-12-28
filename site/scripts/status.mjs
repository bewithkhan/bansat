// The dashboard (blueprint v3.2, FR-23 and FR-24): one page that shows how current the registry is, and the same
// facts as status.json. Everything is computed when the site is built (ADR-B10): the registry's own files give most
// of it, and the GitHub API gives the review queue and the watch's last run. If the API can't be reached, those
// blocks say so and the rest still shows. Nothing is fetched in the visitor's browser.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { FRESHNESS_DAYS, loadLaws, longDate, regionOf } from './laws.mjs';

const REPO_URL = 'https://github.com/bewithkhan/bansat';
const API = 'https://api.github.com/repos/bewithkhan/bansat';
const DAY = 86_400_000;
const UPCOMING_DAYS = 60;
const RECENT_DAYS = 30;

const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const daysBetween = (fromIso, toMs) => Math.floor((toMs - Date.parse(`${fromIso}T00:00:00Z`)) / DAY);
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/[<>]/g, (c) => (c === '<' ? '&lt;' : '&gt;')).replace(/\s+/g, ' ').trim();

// Links to official sources, counted as scripts/validate-laws.ts counts them: `secondary` leads are not official.
function countUrls(value) {
  if (typeof value === 'string') return /^https?:\/\//.test(value) ? 1 : 0;
  if (Array.isArray(value)) return value.reduce((n, v) => n + countUrls(v), 0);
  if (value && typeof value === 'object') return Object.entries(value).reduce((n, [k, v]) => n + (k === 'secondary' ? 0 : countUrls(v)), 0);
  return 0;
}

// What the GitHub API knows that the files don't. Any failure gives { available: false }: the build never fails on it.
export async function githubFacts({ token = process.env.GITHUB_TOKEN, fetchImpl = globalThis.fetch } = {}) {
  if (process.env.BANSAT_STATUS_OFFLINE === '1') return { available: false };
  const base = { accept: 'application/vnd.github+json', 'user-agent': 'bansat-site-build' };
  // Everything asked for is public, so a token that is refused (a local build, say) falls back to no token.
  const get = async (path) => {
    let res = await fetchImpl(`${API}${path}`, { headers: token ? { ...base, authorization: `Bearer ${token}` } : base, signal: AbortSignal.timeout(15_000) });
    if (token && (res.status === 401 || res.status === 403)) res = await fetchImpl(`${API}${path}`, { headers: base, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    return res.json();
  };
  try {
    const [issues, pulls, branches, runs] = await Promise.all([
      get('/issues?state=open&per_page=100'),
      get('/pulls?state=open&per_page=100'),
      get('/branches?per_page=100'),
      get('/actions/workflows/watch.yml/runs?per_page=1&status=completed'),
    ]);
    const labelled = (name) => issues.filter((i) => !i.pull_request && i.labels.some((l) => l.name === name));
    const watchIssues = labelled('law-watch');
    const failing = labelled('law-watch-failing')[0];
    // The failing-sources issue lists one table row per source, starting with the entry's id in backticks.
    const failingEntries = failing ? [...new Set([...String(failing.body ?? '').matchAll(/^\|\s*`([a-z]{2}(?:-[a-z]{2,8})?)`\s*\|/gm)].map((m) => m[1]))] : [];
    const failingSources = failing ? [...String(failing.body ?? '').matchAll(/^\|\s*`[a-z]{2}(?:-[a-z]{2,8})?`\s*\|/gm)].length : 0;
    const proposed = new Set(pulls.map((p) => p.head.ref));
    const run = runs.workflow_runs?.[0];
    return {
      available: true,
      open_pull_requests: pulls.length,
      open_watch_issues: watchIssues.length,
      oldest_watch_issue: watchIssues.length ? watchIssues.map((i) => i.created_at.slice(0, 10)).sort()[0] : null,
      updates_not_proposed: branches.filter((b) => b.name.startsWith('law-watch/') && !proposed.has(b.name)).length,
      failing_sources: failingSources,
      failing_entries: failingEntries,
      failing_issue: failing ? failing.number : null,
      last_run: run ? { date: run.created_at.slice(0, 10), result: run.conclusion } : null,
    };
  } catch (error) {
    console.warn(`status: the GitHub API wasn't available (${error.message}); the dashboard shows the repository's own figures only.`);
    return { available: false };
  }
}

export function computeStatus({ entries, github, now }) {
  const tiers = {};
  for (const tier of ['full', 'basic']) {
    const list = entries.filter((e) => e.tier === tier);
    const stale = list.filter((e) => daysBetween(e.checked.date, now) > FRESHNESS_DAYS[tier]);
    tiers[tier] = {
      entries: list.length,
      fresh: list.length - stale.length,
      stale: stale.length,
      window_days: FRESHNESS_DAYS[tier],
      oldest_checked: list.length ? list.map((e) => e.checked.date).sort()[0] : null,
    };
  }
  const history = entries
    .flatMap((e) => e.history.map((h) => ({ id: e.id, name: e.display, date: h.date, summary: h.summary })))
    .sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name, 'en'));
  const recent = history.filter((h) => daysBetween(h.date, now) <= RECENT_DAYS);
  const upcoming = entries
    .flatMap((e) => (e.laws ?? []).map((l) => ({ id: e.id, name: e.display, law: l.name, status: l.status, date: l.in_force_from })))
    .filter((l) => l.date && l.status !== 'in-force' && daysBetween(l.date, now) < 0 && daysBetween(l.date, now) >= -UPCOMING_DAYS)
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, 'en'));
  // A law recorded as not yet in force whose start date has passed: someone needs to check whether it started.
  const overdue = entries
    .flatMap((e) => (e.laws ?? []).map((l) => ({ id: e.id, name: e.display, law: l.name, status: l.status, date: l.in_force_from })))
    .filter((l) => l.date && l.status === 'enacted' && daysBetween(l.date, now) >= 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, 'en'));
  const regions = {};
  for (const e of entries) {
    const r = (regions[regionOf(e.id)] ??= { full: 0, basic: 0 });
    r[e.tier] += 1;
  }
  const watched = entries.filter((e) => Array.isArray(e.watch) && e.watch.length);
  return {
    version: 1,
    generated_at: new Date(now).toISOString(),
    registry: { entries: entries.length, full: tiers.full.entries, basic: tiers.basic.entries, urls: entries.reduce((n, e) => n + countUrls(e), 0) },
    freshness: tiers,
    changes: { entries_changed_last_30_days: new Set(recent.map((h) => h.id)).size, latest: history.slice(0, 10) },
    watch: {
      sources_watched: watched.reduce((n, e) => n + e.watch.length, 0),
      entries_watched: watched.length,
      last_run: github.available ? github.last_run : null,
      sources_failing: github.available ? github.failing_sources : null,
      entries_failing: github.available ? github.failing_entries : null,
    },
    queue: github.available
      ? {
          available: true,
          open_pull_requests: github.open_pull_requests,
          open_watch_issues: github.open_watch_issues,
          oldest_watch_issue: github.oldest_watch_issue,
          updates_not_proposed: github.updates_not_proposed,
        }
      : { available: false },
    upcoming,
    overdue,
    coverage: regions,
  };
}

const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
const tile = (value, label) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
const NOT_AVAILABLE = "Not available when this page was built: GitHub's API didn't answer.";

export function statusPage(s, base, extra = {}) {
  const built = longDate(s.generated_at.slice(0, 10));
  const now = Date.parse(s.generated_at);
  const freshRow = (label, t) =>
    `| ${label} | ${t.entries} | ${t.fresh} | ${t.stale} | ${t.window_days} days | ${t.oldest_checked ? longDate(t.oldest_checked) : 'n/a'} |`;
  const out = [
    `How current the registry is, computed from the repository on **${built}**. Nothing here is typed by hand, and the same figures are published as [status.json](${base}status.json).`,
    '',
    '<dl class="bansat-stats">',
    tile(s.registry.entries.toLocaleString('en-GB'), 'jurisdictions'),
    tile(s.registry.urls.toLocaleString('en-GB'), 'links to official sources'),
    tile(s.watch.sources_watched.toLocaleString('en-GB'), 'sources watched every week'),
    tile(s.changes.entries_changed_last_30_days.toLocaleString('en-GB'), 'entries changed in the last 30 days'),
    '</dl>',
    '',
    '## Freshness',
    '',
    `An entry is fresh for ${FRESHNESS_DAYS.full} days after its last check if it is a full entry, and ${FRESHNESS_DAYS.basic} days if it is a basic one. After that its page says it is stale.`,
    '',
  ];
  for (const [label, t] of [['Full entries', s.freshness.full], ['Basic entries', s.freshness.basic]]) {
    if (!t.entries) continue;
    out.push(
      `<p class="bansat-meter"><label for="fresh-${label.slice(0, 4).toLowerCase()}">${label}: ${t.fresh} of ${t.entries} fresh</label> <progress id="fresh-${label.slice(0, 4).toLowerCase()}" max="${t.entries}" value="${t.fresh}">${t.fresh} of ${t.entries}</progress></p>`,
      '',
    );
  }
  out.push('| Tier | Entries | Fresh | Stale | Fresh for | Oldest check |', '|---|---|---|---|---|---|', freshRow('Full', s.freshness.full), freshRow('Basic', s.freshness.basic), '');
  if (extra.oldest?.length) {
    out.push('The entries checked longest ago:', '', ...extra.oldest.map((e) => `- [${cell(e.name)}](${base}laws/${e.id}/), checked ${longDate(e.checked)}`), '');
  }

  out.push('## Latest changes', '');
  if (s.changes.latest.length) {
    out.push('| Date | Jurisdiction | Change |', '|---|---|---|', ...s.changes.latest.map((c) => `| ${longDate(c.date)} | [${cell(c.name)}](${base}laws/${c.id}/) | ${cell(c.summary)} |`), '', `[Every change](${base}laws/changes/), with an Atom feed.`, '');
  } else out.push('No changes recorded yet.', '');

  out.push('## Law Watch', '');
  out.push(`A scheduled job checks ${plural(s.watch.sources_watched, 'official source')} for ${plural(s.watch.entries_watched, 'entry', 'entries')} every week and opens an issue when one changes.`, '');
  if (s.watch.last_run) {
    const age = daysBetween(s.watch.last_run.date, now);
    out.push(`- **Last run:** ${longDate(s.watch.last_run.date)} (${s.watch.last_run.result === 'success' ? 'succeeded' : `ended with "${cell(s.watch.last_run.result ?? 'unknown')}"`})${age > 8 ? `. That is ${age} days ago: the schedule may have stopped.` : ''}`);
    out.push(
      s.watch.sources_failing
        ? `- **Sources that won't load:** ${s.watch.sources_failing}, for ${s.watch.entries_failing.map((id) => `\`${id}\``).join(', ')}. They are checked by hand until they load again ([the issue](${REPO_URL}/issues/${extra.failingIssue})).`
        : '- **Sources that won\'t load:** none.',
      '',
    );
  } else out.push(NOT_AVAILABLE, '');

  out.push('## Review queue', '', 'A person reviews and merges every change. This is what is waiting.', '');
  if (s.queue.available) {
    out.push(
      `- **Updates proposed, waiting for review:** ${s.queue.open_pull_requests} ([pull requests](${REPO_URL}/pulls))`,
      `- **Updates prepared but not yet proposed:** ${s.queue.updates_not_proposed}`,
      `- **Possible changes still to check:** ${s.queue.open_watch_issues}${s.queue.oldest_watch_issue ? `, the oldest from ${longDate(s.queue.oldest_watch_issue)}` : ''} ([issues](${REPO_URL}/issues?q=is%3Aissue+is%3Aopen+label%3Alaw-watch))`,
      '',
    );
    if (!s.queue.open_pull_requests && !s.queue.updates_not_proposed && !s.queue.open_watch_issues) out.push('Nothing is waiting for review.', '');
  } else out.push(NOT_AVAILABLE, '');

  out.push('## Coming up', '');
  if (s.overdue.length) {
    out.push(
      'These are recorded as not yet in force, but their start date has passed. Check the official source before relying on them:',
      '',
      ...s.overdue.map((l) => `- ${longDate(l.date)}: [${cell(l.name)}](${base}laws/${l.id}/), ${cell(l.law)}`),
      '',
    );
  }
  if (s.upcoming.length) {
    out.push(`Laws and provisions the registry records as starting in the next ${UPCOMING_DAYS} days:`, '', '| Starts | Jurisdiction | Law |', '|---|---|---|', ...s.upcoming.map((l) => `| ${longDate(l.date)} | [${cell(l.name)}](${base}laws/${l.id}/) | ${cell(l.law)} |`), '');
  } else out.push(`The registry records no law starting in the next ${UPCOMING_DAYS} days.`, '');

  out.push('## Coverage', '', '| Region | Full entries | Basic entries |', '|---|---|---|');
  for (const [region, c] of Object.entries(s.coverage).sort(([a], [b]) => a.localeCompare(b, 'en'))) out.push(`| ${region} | ${c.full} | ${c.basic} |`);
  out.push(
    '',
    '## How this is kept',
    '',
    `Every fact links to an official source. Entries are **AI-checked**: checked against those sources with AI assistance, not reviewed by a lawyer. An AI agent prepares each update, and a person reviews and merges it. [How the registry is built and checked](${base}laws/about/).`,
  );
  return out.join('\n');
}

export async function writeStatus({ repo, docs, site, base, now = Date.now(), github }) {
  const entries = loadLaws(repo);
  const facts = github ?? (await githubFacts());
  const status = computeStatus({ entries, github: facts, now });
  const oldest = entries
    .map((e) => ({ id: e.id, name: e.display, checked: e.checked.date }))
    .sort((a, b) => a.checked.localeCompare(b.checked) || a.name.localeCompare(b.name, 'en'))
    .slice(0, 10);
  const jsonPath = join(site, 'public/status.json');
  mkdirSync(dirname(jsonPath), { recursive: true });
  writeFileSync(jsonPath, `${JSON.stringify(status, null, 2)}\n`);
  const frontmatter = [
    '---',
    'title: "Dashboard"',
    `description: ${JSON.stringify(`How current Bansat's law registry is: ${status.registry.entries} jurisdictions, their freshness, the latest changes, the watch and the review queue.`)}`,
    'sidebar: {"label":"Dashboard","order":0}',
    'editUrl: false',
    '---',
    '',
  ].join('\n');
  const pagePath = join(docs, 'status.md');
  if (!existsSync(dirname(pagePath))) mkdirSync(dirname(pagePath), { recursive: true });
  writeFileSync(pagePath, `${frontmatter}${statusPage(status, base, { oldest, failingIssue: facts.available ? facts.failing_issue : null })}\n`);
  return status;
}
