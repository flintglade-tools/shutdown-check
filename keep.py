#!/usr/bin/env python3
"""Keep what a model says before its maker switches it off, then compare it with the replacement.

One file, no packages to install, Python 3.9 or later. It talks only to the API you point it at, with your own key
from the OPENAI_API_KEY environment variable, and writes only to the folder you name.

  python keep.py record prompts.jsonl --model gpt-4o --times 3     save the old model's answers
  python keep.py speak lines.txt --voice nova --voice onyx         save lines in the old voices
  python keep.py compare kept/gpt-4o --model gpt-6-luna            ask the new model the same, and write report.html

prompts.jsonl holds one request a line: {"id": "refund-1", "messages": [...], "temperature": 0}. A line of plain text works too.
Run it again after a break and it carries on where it stopped."""
import argparse, concurrent.futures as cf, datetime as dt, hashlib, html, json, os, pathlib, re, sys, time, urllib.error, urllib.request

BASE = os.environ.get('OPENAI_BASE_URL', 'https://api.openai.com/v1').rstrip('/')
now = lambda: dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')


def call(path, body):
    """One request. Waits and tries again when the service is busy, and says plainly when it can't work."""
    for wait in (2, 5, 15, 40, None):
        request = urllib.request.Request(BASE + path, json.dumps(body).encode(), {'Content-Type': 'application/json', 'User-Agent': 'keep.py/1', 'Authorization': f"Bearer {os.environ['OPENAI_API_KEY']}"})
        try:
            with urllib.request.urlopen(request, timeout=180) as r: return r.read(), r.headers.get('x-request-id')
        except urllib.error.HTTPError as x:
            detail = x.read().decode(errors='replace')
            if 'insufficient_quota' in detail or x.code not in (408, 409, 429, 500, 502, 503, 504) or wait is None: raise RuntimeError(f'HTTP {x.code}: {detail[:300]}') from None
        except (urllib.error.URLError, TimeoutError) as x:
            if wait is None: raise RuntimeError(str(x)) from None
        time.sleep(wait)


def prompts(path):
    out = []
    for n, line in enumerate(pathlib.Path(path).read_text(encoding='utf-8').splitlines(), 1):
        if not line.strip(): continue
        try: row = json.loads(line)
        except ValueError: row = line
        if not isinstance(row, dict): row = {'messages': [{'role': 'user', 'content': str(row)}]}
        if 'body' in row: row = {'id': row.get('custom_id'), **row['body']}          # a Batch API file works as it is
        if 'messages' not in row: sys.exit(f'Line {n} has no "messages".')
        out.append({**row, 'id': str(row.get('id') or n)})
    if len({r['id'] for r in out}) < len(out): sys.exit('Two lines have the same id.')
    return out


def lines(path): return [json.loads(l) for l in path.read_text(encoding='utf-8').splitlines()] if path.exists() else []


def ask(rows, model, times, folder, workers, yes):
    """Puts every prompt to a model `times` times and appends each answer to answers.jsonl as it arrives."""
    folder.mkdir(parents=True, exist_ok=True); file = folder / 'answers.jsonl'
    done = {(a['id'], a['n']) for a in lines(file)}
    todo = [(r, n) for r in rows for n in range(1, times + 1) if (r['id'], n) not in done]
    if not todo: print('Everything is already saved.'); return
    print(f'{len(todo)} requests to {model} at {BASE}, paid from your own account.')
    if not yes and input('Go ahead? [y/N] ').strip().lower() != 'y': sys.exit('Nothing was sent.')
    def one(job):
        row, n = job; body = {**{k: v for k, v in row.items() if k != 'id'}, 'model': model, 'stream': False}
        raw, request_id = call('/chat/completions', body); reply = json.loads(raw)
        return {'id': row['id'], 'n': n, 'asked_at': now(), 'request': body, 'request_id': request_id, 'reply': reply}
    failed = 0
    with file.open('a', encoding='utf-8') as out, cf.ThreadPoolExecutor(workers) as pool:
        for i, f in enumerate(cf.as_completed([pool.submit(one, j) for j in todo]), 1):
            try: out.write(json.dumps(f.result(), ensure_ascii=False) + '\n'); out.flush()
            except RuntimeError as x:
                failed += 1
                if failed == 1: print(f'\n{x}')
            print(f'\r{i} of {len(todo)}', end='', flush=True)
    print(f'\nSaved in {file}' + (f'. {failed} failed; run the same command again to retry them.' if failed else ''))


def seal(folder, about):
    """Writes a list of files with their checksums, so anyone can see later that nothing was changed."""
    files = {str(p.relative_to(folder)): hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(folder.rglob('*')) if p.is_file() and p.name not in ('manifest.json', 'report.html')}
    (folder / 'manifest.json').write_text(json.dumps({**about, 'sealed_at': now(), 'api': BASE, 'sha256': files}, indent=1, ensure_ascii=False), encoding='utf-8')
    print(f'Checksums in {folder / "manifest.json"}')


def text(answer):
    m = answer['reply']['choices'][0]['message']
    return m.get('content') or m.get('refusal') or json.dumps(m.get('tool_calls'), indent=1, ensure_ascii=False) or ''


def words(s): return set(re.findall(r'\w+', s.lower()))


def report(old, new, folder, names):
    e, rows, by = html.escape, [], {}
    for side, answers in enumerate((old, new)):
        for a in answers: by.setdefault(a['id'], ([], []))[side].append(a)
    for key, (a, b) in by.items():
        if not a or not b: continue
        x, y = text(a[0]), text(b[0]); shared = len(words(x) & words(y)) / max(1, len(words(x) | words(y)))
        last = a[0]['request']['messages'][-1]['content']
        rows.append((shared, key, last if isinstance(last, str) else json.dumps(last), x, y))
    rows.sort()
    size = lambda i: round(sum(len(r[i].split()) for r in rows) / max(1, len(rows)))
    page = f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{e(names[0])} and {e(names[1])}</title>
<style>:root{{color-scheme:light dark}}body{{font:16px/1.5 system-ui,sans-serif;max-width:80rem;margin:2rem auto;padding:0 1rem}}section{{border-top:1px solid #8886;padding:1rem 0}}.two{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,24rem),1fr));gap:1.5rem}}pre{{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;margin:.25rem 0}}h2{{font-size:1rem}}</style>
<h1>{e(names[0])} beside {e(names[1])}</h1><p>{len(rows)} prompts, the ones that changed most first. Average length went from {size(3)} to {size(4)} words. "Words in common" counts vocabulary only, so read the top ones yourself.</p>'''
    for shared, key, prompt, x, y in rows:
        page += f'<section><h2>{e(key)}, {shared:.0%} of words in common</h2><pre>{e(prompt[:1500])}</pre><div class="two"><div><strong>{e(names[0])}</strong><pre>{e(x)}</pre></div><div><strong>{e(names[1])}</strong><pre>{e(y)}</pre></div></div></section>'
    (folder / 'report.html').write_text(page + '</html>', encoding='utf-8'); print(f'Open {folder / "report.html"}')


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); sub = p.add_subparsers(dest='do', required=True)
    r = sub.add_parser('record'); r.add_argument('prompts'); r.add_argument('--model', required=True); r.add_argument('--times', type=int, default=1)
    s = sub.add_parser('speak'); s.add_argument('lines'); s.add_argument('--model', default='tts-1'); s.add_argument('--voice', action='append', required=True); s.add_argument('--format', default='mp3')
    c = sub.add_parser('compare'); c.add_argument('kept', type=pathlib.Path); c.add_argument('--model', required=True); c.add_argument('--drop', action='append', default=[], help='leave a setting out for the new model, such as temperature')
    for x in (r, s, c): x.add_argument('--out', type=pathlib.Path, default=pathlib.Path('kept')); x.add_argument('--workers', type=int, default=4); x.add_argument('--yes', action='store_true', help="don't ask before sending")
    a = p.parse_args()
    if not os.environ.get('OPENAI_API_KEY'): sys.exit('Set OPENAI_API_KEY first.')
    if a.do == 'record':
        folder = a.out / a.model; ask(prompts(a.prompts), a.model, a.times, folder, a.workers, a.yes); seal(folder, {'model': a.model, 'times': a.times})
    elif a.do == 'speak':
        folder = a.out / a.model; todo = [l.strip() for l in pathlib.Path(a.lines).read_text(encoding='utf-8').splitlines() if l.strip()]
        print(f'{len(todo) * len(a.voice)} recordings, {sum(map(len, todo)) * len(a.voice):,} characters, paid from your own account.')
        if not a.yes and input('Go ahead? [y/N] ').strip().lower() != 'y': sys.exit('Nothing was sent.')
        for voice in a.voice:
            (folder / voice).mkdir(parents=True, exist_ok=True)
            for n, line in enumerate(todo, 1):
                file = folder / voice / f'{n:04d}.{a.format}'
                if not file.exists(): file.write_bytes(call('/audio/speech', {'model': a.model, 'voice': voice, 'input': line, 'response_format': a.format})[0]); print(file)
        (folder / 'lines.txt').write_text('\n'.join(todo), encoding='utf-8'); seal(folder, {'model': a.model, 'voices': a.voice})
    else:
        old = lines(a.kept / 'answers.jsonl')
        if not old: sys.exit(f'No answers in {a.kept}.')
        seen, rows = set(), []
        for x in old:
            if x['id'] not in seen: seen.add(x['id']); rows.append({'id': x['id'], **{k: v for k, v in x['request'].items() if k not in ('model', 'stream', *a.drop)}})
        folder = a.kept.parent / f'{a.kept.name} then {a.model}'; ask(rows, a.model, 1, folder, a.workers, a.yes)
        report(old, lines(folder / 'answers.jsonl'), folder, (a.kept.name, a.model))


if __name__ == '__main__':
    try: main()
    except RuntimeError as x: sys.exit(str(x))
    except KeyboardInterrupt: sys.exit('\nStopped. What arrived is saved; run the same command to carry on.')
