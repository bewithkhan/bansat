// Tests for the dashboard's figures (blueprint v3.2, FR-23 and FR-24). Run by `npm run check` at the repo root.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadLaws } from './laws.mjs';
import { computeStatus, githubFacts, statusPage } from './status.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '../..');
const NOW = Date.parse('2026-12-28T12:00:00Z');
const entry = (over) => ({
  id: 'xx',
  name: 'Testland',
  display: 'Testland',
  tier: 'full',
  laws: [{ name: 'Data Act', official_url: 'https://gov.example/act', status: 'in-force', in_force_from: '2020-01-01' }],
  regulators: [{ name: 'Regulator', url: 'https://gov.example/dpa' }],
  checked: { date: '2026-12-20', status: 'ai-checked' },
  history: [{ date: '2026-12-20', summary: 'First entry.' }],
  ...over,
});
const offline = { available: false };

test('the link count matches the validator, which leaves out secondary leads', () => {
  const validator = execFileSync('node', [join(REPO, 'scripts/validate-laws.ts')], { encoding: 'utf8' });
  const [, urls] = validator.match(/([\d,]+) URLs on official domains/) ?? [];
  const status = computeStatus({ entries: loadLaws(REPO), github: offline, now: NOW });
  assert.equal(status.registry.urls, Number(urls.replace(/,/g, '')));
  assert.equal(status.registry.entries, status.registry.full + status.registry.basic);
});

test('freshness uses each tier\'s own window', () => {
  const entries = [
    entry({ id: 'aa', checked: { date: '2026-11-28', status: 'ai-checked' } }), // 30 days: still fresh
    entry({ id: 'bb', checked: { date: '2026-11-27', status: 'ai-checked' } }), // 31 days: stale
    entry({ id: 'cc', tier: 'basic', checked: { date: '2026-07-01', status: 'ai-checked' } }), // 180 days: fresh
    entry({ id: 'dd', tier: 'basic', checked: { date: '2026-06-30', status: 'ai-checked' } }), // 181 days: stale
  ];
  const { freshness } = computeStatus({ entries, github: offline, now: NOW });
  assert.deepEqual([freshness.full.fresh, freshness.full.stale, freshness.basic.fresh, freshness.basic.stale], [1, 1, 1, 1]);
  assert.equal(freshness.full.oldest_checked, '2026-11-27');
});

test('upcoming holds the next 60 days, and overdue an enacted law whose start date has passed', () => {
  const laws = [
    { name: 'Soon', official_url: 'https://gov.example/1', status: 'enacted', in_force_from: '2027-01-01' },
    { name: 'Far', official_url: 'https://gov.example/2', status: 'enacted', in_force_from: '2027-06-01' },
    { name: 'Passed', official_url: 'https://gov.example/3', status: 'enacted', in_force_from: '2026-12-01' },
    { name: 'Undated', official_url: 'https://gov.example/4', status: 'enacted' },
  ];
  const s = computeStatus({ entries: [entry({ laws })], github: offline, now: NOW });
  assert.deepEqual(s.upcoming.map((l) => l.law), ['Soon']);
  assert.deepEqual(s.overdue.map((l) => l.law), ['Passed']);
});

test('without GitHub the queue says so, and the page says so in words', () => {
  const s = computeStatus({ entries: [entry({})], github: offline, now: NOW });
  assert.deepEqual(s.queue, { available: false });
  assert.equal(s.watch.last_run, null);
  const page = statusPage(s, '/bansat/');
  assert.match(page, /GitHub's API didn't answer/);
  assert.doesNotMatch(page, /Updates proposed/);
});

test('githubFacts reads the queue, the failing sources and the last run, and survives a failure', async () => {
  const answers = {
    '/issues': [
      { number: 5, created_at: '2026-12-06T10:00:00Z', labels: [{ name: 'law-watch' }], body: '' },
      { number: 4, created_at: '2026-11-09T10:00:00Z', labels: [{ name: 'law-watch' }], body: '' },
      { number: 9, created_at: '2026-12-01T10:00:00Z', labels: [{ name: 'law-watch' }], pull_request: {}, body: '' },
      { number: 3, created_at: '2026-11-09T10:00:00Z', labels: [{ name: 'law-watch-failing' }], body: '| Entry | Source |\n|---|---|\n| `ke` | https://a.example |\n| `tr` | https://b.example |\n| `tr` | https://c.example |\n| <script> | x |' },
    ],
    '/pulls': [{ head: { ref: 'law-watch/uk-2026-12-07' } }],
    '/branches': [{ name: 'main' }, { name: 'law-watch/uk-2026-12-07' }, { name: 'law-watch/de-2026-12-07' }, { name: 'other' }],
    '/actions': { workflow_runs: [{ created_at: '2026-12-27T06:30:00Z', conclusion: 'success' }] },
  };
  const fetchImpl = async (url) => {
    const key = Object.keys(answers).find((k) => url.includes(`bansat${k}`));
    return { ok: true, status: 200, json: async () => answers[key] };
  };
  const facts = await githubFacts({ token: '', fetchImpl });
  assert.deepEqual(
    [facts.available, facts.open_pull_requests, facts.open_watch_issues, facts.oldest_watch_issue, facts.updates_not_proposed, facts.failing_sources, facts.failing_entries, facts.last_run],
    [true, 1, 2, '2026-11-09', 1, 3, ['ke', 'tr'], { date: '2026-12-27', result: 'success' }],
  );
  const s = computeStatus({ entries: [entry({})], github: facts, now: NOW });
  const page = statusPage(s, '/bansat/', { failingIssue: facts.failing_issue });
  assert.match(page, /Updates prepared but not yet proposed:\*\* 1/);
  assert.match(page, /the oldest from 9 November 2026/);
  assert.doesNotMatch(page, /<script>/);
  const down = await githubFacts({ token: '', fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({}) }) });
  assert.deepEqual(down, { available: false });
});

test('a refused token falls back to an anonymous request', async () => {
  const seen = [];
  const fetchImpl = async (url, { headers }) => {
    seen.push(Boolean(headers.authorization));
    if (headers.authorization) return { ok: false, status: 401, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => (url.includes('/actions') ? { workflow_runs: [] } : []) };
  };
  const facts = await githubFacts({ token: 'refused', fetchImpl });
  assert.equal(facts.available, true);
  assert.ok(seen.includes(true) && seen.includes(false));
});
