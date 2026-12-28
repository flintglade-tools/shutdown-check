#!/usr/bin/env node
// Lists AI model names in a folder that are switched off or about to be.
//   node check.mjs [folder] [--within 60] [--json] [--strict]
import { appendFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { advice, aside, group, matcher, wanted, when } from './scan.mjs';

const args = process.argv.slice(2), flag = (n) => args.includes(n), value = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const within = Number(value('--within', 90)), root = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--within') ?? '.';
const local = JSON.parse(readFileSync(new URL('./dates.json', import.meta.url)));
// The dates change, so the newest list is fetched; the copy beside this file is used when there's no connection.
const dates = flag('--offline') ? local : await fetch('https://shutdown-check.flintglade-tools.workers.dev/dates.json', { signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.json() : local)).catch(() => local);

const today = new Date().toISOString().slice(0, 10), last = new Date(Date.now() + within * 864e5).toISOString().slice(0, 10);
const look = matcher(dates.models.filter((m) => m.date <= last)), findings = [];
let files = 0;
(function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name), name = relative(root, path).replaceAll('\\', '/');
    if (entry.isDirectory()) { if (wanted(`${name}/x.js`)) walk(path); continue; }
    if (!entry.isFile() || !wanted(name, statSync(path).size)) continue;
    files++;
    for (const f of look(readFileSync(path, 'utf8'))) findings.push({ ...f, file: name });
  }
})(root);

const groups = group(findings, today), main = groups.filter((g) => g.places.some((p) => !aside(p.file)));
if (flag('--json')) console.log(JSON.stringify({ read: dates.read, files, groups }, null, 1));
else {
  console.log(groups.length ? '' : `None of ${files} files names a model that ends within ${within} days. Dates read ${dates.read}.`);
  for (const g of groups) {
    const tip = advice(g.model);
    console.log(`${g.model.id}  ${when(g.days)} (${g.model.date})${g.model.instead.length ? `, ${g.model.maker} suggests ${g.model.instead.join(' or ')}` : ''}`);
    if (tip) console.log(`  ${tip.text} ${tip.url}`);
    for (const p of g.places.slice(0, 20)) console.log(`  ${p.file}:${p.line}  ${p.text.slice(0, 110)}`);
    if (g.places.length > 20) console.log(`  and ${g.places.length - 20} more`);
    console.log('');
  }
}
if (process.env.GITHUB_ACTIONS) {
  const clean = (s) => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  for (const g of main) for (const p of g.places.filter((x) => !aside(x.file)).slice(0, 10)) console.log(`::${g.days < 0 ? 'error' : 'warning'} file=${clean(p.file).replace(/,/g, '%2C').replace(/:/g, '%3A')},line=${p.line}::${clean(`${g.model.id} ${when(g.days)}`)}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, groups.length ? `| Model | Ends | Places | Suggested by its maker |\n|---|---|---|---|\n${groups.map((g) => `| \`${g.model.id}\` | ${g.model.date} | ${g.places.length} | ${g.model.instead.map((i) => `\`${i}\``).join(' or ')} |`).join('\n')}\n` : 'No model in this repository is about to be switched off.\n');
}
process.exitCode = flag('--strict') && main.length ? 1 : 0;
