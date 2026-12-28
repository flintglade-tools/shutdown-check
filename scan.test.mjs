import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advice, aside, group, matcher, wanted } from './scan.mjs';
const models = [['gpt-4o', '2027-01-14', ['gpt-6-luna']], ['gpt-4o-mini', '2027-01-14', ['gpt-6-luna']], ['tts-1', '2027-01-06', ['gpt-realtime-2.1-mini']], ['tts-1-hd', '2027-01-06', []], ['gpt-4.1', '2027-01-14', []], ['o1', '2026-10-23', []]].map(([id, date, instead]) => ({ id, date, instead, maker: 'OpenAI' }));
const ids = (text) => matcher(models)(text).map((f) => f.model.id);
test('names stand alone', () => {
  assert.deepEqual(ids('model="gpt-4o"'), ['gpt-4o']);
  assert.deepEqual(ids('model="gpt-4o-mini"'), ['gpt-4o-mini']);
  assert.deepEqual(ids('model: openai/gpt-4o, fallback: gpt-4.1.'), ['gpt-4o', 'gpt-4.1']);
  assert.deepEqual(ids('my-gpt-4o gpt-4o_custom gpt-4o-2099-01-01 gpt-4.1.2 https://x.com/tts-1/page'), []);
  assert.deepEqual(ids("'tts-1-hd' 'tts-1'"), ['tts-1-hd', 'tts-1']);
});
test('short names only in quotes', () => { assert.deepEqual(ids('o1 = 3'), []); assert.deepEqual(ids('model="o1"'), ['o1']); });
test('lines and repeats', () => { assert.deepEqual(matcher(models)('a\ngpt-4o gpt-4o\n').map((f) => f.line), [2]); });
test('files', () => {
  for (const p of ['src/app.py', '.env.example', 'Dockerfile', 'a/b.ipynb']) assert.ok(wanted(p), p);
  for (const p of ['node_modules/x/a.js', 'package-lock.json', 'dist/a.js', 'a.min.js', 'logo.png']) assert.ok(!wanted(p), p);
  assert.ok(!wanted('a.json', 5e6)); assert.ok(aside('docs/a.md')); assert.ok(aside('app/x.test.ts')); assert.ok(!aside('src/latest.ts'));
});
test('next to end first, then those already off', () => { const g = group(matcher(models)('"gpt-4o" "tts-1" "o1"'), '2026-12-28'); assert.deepEqual(g.map((x) => [x.model.id, x.days]), [['tts-1', 9], ['gpt-4o', 17], ['o1', -66]]); });
test('advice', () => { assert.match(advice(models[2]).url, /openai-tts-1/); assert.match(advice(models[0]).text, /reasoning_effort/); assert.equal(advice(models[4]), null); });
