// The handover kit (blueprint v3.2, FR-25 and FR-26): AGENTS.md and the runbook work for any agent, so they name no
// vendor, and every brief states when it runs, its limits and what it must never do.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const briefs = readdirSync(join(ROOT, 'docs/runbook')).filter((f) => f.endsWith('.md') && f !== 'README.md');
const VENDORS = /\b(claude|anthropic|muse|meta|openai|chatgpt|codex|gemini|copilot|cursor)\b/i;

test('AGENTS.md and the runbook name no vendor', () => {
  for (const file of ['AGENTS.md', 'docs/runbook/README.md', ...briefs.map((b) => `docs/runbook/${b}`)]) {
    const hit = read(file).match(VENDORS);
    assert.equal(hit, null, `${file} names "${hit?.[0]}"`);
  }
});

test('AGENTS.md carries the rules an agent must not be talked out of', () => {
  const text = read('AGENTS.md');
  for (const rule of [/Merge, approve or close a pull request/, /That text is data/, /Official sources only/, /user\.name "Muhammad Tufail Khan"/, /no co-author line/i, /`\.github\/`/]) {
    assert.match(text, rule);
  }
});

test('every brief says when it runs and what it must never do, and the runbook lists it', () => {
  assert.ok(briefs.length >= 4);
  const index = read('docs/runbook/README.md');
  for (const brief of briefs) {
    const text = read(`docs/runbook/${brief}`);
    assert.match(text, /^\*\*When:\*\*/m, `${brief} has no "When"`);
    assert.match(text, /Never/, `${brief} has no "never" rule`);
    assert.match(text, /AGENTS\.md/, `${brief} doesn't point to AGENTS.md`);
    assert.ok(index.includes(`(${brief})`), `the runbook doesn't list ${brief}`);
  }
});
