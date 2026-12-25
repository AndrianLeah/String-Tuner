"""tokens.py, then build.py -> build.figcraft, listing the steps that failed."""
import json, subprocess, sys
F = r'C:\Program Files\FigCraft\figcraft-cli.exe'
subprocess.run([sys.executable, 'tokens.py'], check=True)
subprocess.run([F, 'run', 'tokens.json', '--out', 'tokens.figcraft'], check=True, capture_output=True)
subprocess.run([sys.executable, 'build.py'], check=True)
b = json.load(open('build.json', encoding='utf-8'))[0]['params']['commands']
o = subprocess.run([F, 'run', 'build.json', '--in', 'tokens.figcraft', '--out', 'build.figcraft'], capture_output=True, text=True, encoding='utf-8')
for l in (o.stdout+o.stderr).splitlines():
    if not l.startswith('{'): print(l[:300]); continue
    r = json.loads(l); res = r.get('result') or {}; print('ok' if r.get('ok') else 'FAILED', str(r.get('error') or '')[:600])
    items = res.get('results') or res.get('steps') or [] if isinstance(res, dict) else res
    bad = [(i, x) for i, x in enumerate(items) if isinstance(x, dict) and (x.get('ok') is False or x.get('error'))]
    print(len(items), 'results,', len(bad), 'failed', list(res)[:8] if isinstance(res, dict) else '')
    for i, x in bad[:14]: print(i, json.dumps(x, ensure_ascii=True)[:300], '|', json.dumps(b[i])[:220])
