"""Puts the lamp drawings, the icons and the colours into motion.src.html -> motion.html, one page that plays the interface."""
import json
import panel as P
from icons import ICON
from tokens import THEME
enc = lambda cells: sorted(y*64+x for x, y in cells)
data = dict(glyph={k: enc(v) for k, v in P.GLYPH.items()}, small={k: enc(v) for k, v in P.SMALL.items()}, digit={k: enc(v) for k, v in P.DIGIT.items()},
            fork=enc(P.FORK), check=enc(P.CHECK), mic=enc(P.MIC), slash=enc(P.SLASH), icon={k: enc(v) for k, v in ICON.items()})
css = lambda i: ';'.join(f"--{k.replace('/', '-')}:{v[i]}" for k, v in THEME.items())
s = open('motion.src.html', encoding='utf-8').read()
for a, b in (('/*DARK*/', css(0)), ('/*LIGHT*/', css(1)), ('/*DATA*/', json.dumps(data, separators=(',', ':')))): assert a in s, a; s = s.replace(a, b)
open('motion.html', 'w', encoding='utf-8', newline='\n').write(s); print(len(s)//1024, 'KB')
