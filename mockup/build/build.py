"""Builds the String Tuner design file: components first, then every screen from their instances."""
import json
from collections import defaultdict
from panel import panel, N, ROWS, GLYPH, SHARP, FLAT, DIGIT
from tokens import IDS, LEVELS, THEME, SCALE
steps, count = [], [0]
def do(cmd, as_=None, **params):
    steps.append(dict(command=cmd, params=params, **({'as': as_} if as_ else {}))); return as_
def ref(x): return {'$ref': x} if isinstance(x, str) else x
def V(n): return {'$var': IDS[n]}
def uid(p='n'): count[0] += 1; return f'{p}{count[0]}'
def node(parent, type, name, x, y, w=None, h=None, **p):
    r = dict(var for var in p.pop('bind', {}).items()); a = uid(); q = dict(type=type, name=name, x=x, y=y, props=p, select=False)
    if w is not None: q['width'] = w
    if h is not None: q['height'] = h
    for k in ('path', 'text'):
        if k in p: q[k] = p.pop(k)
    if parent: q['parent'] = ref(parent)
    do('node.create', a, **q)
    for f, v in r.items(): do('variable.bind', ids=[ref(a)], field=f, variable=IDS[v])
    return a
def frame(parent, name, x, y, w, h, fill='none', type='frame', **p):
    return node(parent, type, name, x, y, w, h, fill=V(fill) if fill in IDS else fill, clip=p.pop('clip', False), **p)
def rect(parent, x, y, w, h, fill, radius=None, name='shape', **p): return node(parent, 'rectangle', name, x, y, w, h, fill=V(fill), **({'bind': {'cornerRadius': radius}} if radius else {}), **p)
def ell(parent, cx, cy, d, fill, name='dot', **p): return node(parent, 'ellipse', name, cx-d/2, cy-d/2, d, d, fill=V(fill), **p)
HC, VC = dict(min='left', max='right', stretch='leftRight'), dict(min='top', max='bottom', stretch='topBottom')
C = lambda h, v='min': dict(constraints=dict(horizontal=HC.get(h, h), vertical=VC.get(v, v)))
STYLES = {'Reading/Words': ('SemiBold', 31, 40, -.4), 'Reading/Words large': ('SemiBold', 52, 64, -1), 'Reading/Detail': ('Medium', 16, 22, 0), 'Reading/Detail large': ('Medium', 22, 30, 0),
          'Message/Title': ('SemiBold', 27, 34, -.3), 'Message/Body': ('Regular', 17, 24, 0), 'Key/Note': ('SemiBold', 22, 28, 0), 'Sheet/Title': ('SemiBold', 25, 32, -.2),
          'Control/Main': ('SemiBold', 19, 24, 0), 'Control/Label': ('Medium', 16, 20, 0), 'List/Title': ('SemiBold', 17, 22, 0), 'List/Notes': ('Medium', 14, 18, .2), 'Section/Label': ('Medium', 15, 20, 0)}
def text(parent, s, style, x=0, y=0, w=None, color='text/primary', align='left', name=None, **p):
    st, size, lh, tr = STYLES[style]
    a = node(parent, 'text', name or s, x, y, w, text=s, fontFamily='Onest', fontStyle=st, fontSize=size, lineHeight=lh, letterSpacing=tr, fill=V(color), textAlign=align, textAutoResize='height' if w else 'widthAndHeight', **p)
    do('style.apply', ids=[ref(a)], style=style); return a
def inst(parent, comp, x=0, y=0, w=None, h=None, props=None, ink=None, **p):
    a = uid('i'); do('instance.create', a, component=ref(comp), x=x, y=y, parent=ref(parent))
    if w or h or p: do('node.set', ids=[ref(a)], **({'width': w} if w else {}), **({'height': h} if h else {}), **p)
    if props: do('instance.setProperties', ids=[ref(a)], properties=props)
    if ink: do('variable.setMode', ids=[ref(a)], collection='Ink', mode=ink)
    return a
def page(name, color='#8E9693'):
    a = uid('p'); do('page.add', a, name=name); do('page.select', id=ref(a)); do('page.setBackground', id=ref(a), color=color); return a
def variants(name, items, props={}):
    """items {variant name: component}; props {property: {variant name: (layer, type)}}"""
    s = uid('s'); do('component.combineVariants', s, ids=[ref(c) for c in items.values()]); do('node.set', ids=[ref(s)], name=name)
    for prop, layers in props.items():
        first = True
        for v, (layer, t) in layers.items():
            if first: do('component.addProperty', id=ref(s), name=prop, type=t, layer=ref(layer)); first = False
            else: do('component.bindProperty', layer=ref(layer), property=prop, field='characters' if t == 'text' else 'visible')
    return s
def title(s, x, y): node(None, 'text', s, x, y, text=s, fontFamily='Onest', fontStyle='SemiBold', fontSize=28, fill=V('text/primary'), textAutoResize='widthAndHeight')

for n, (st, size, lh, tr) in STYLES.items():
    do('style.create', type='text', name=n, value=dict(fontFamily='Onest', fontStyle=st, fontSize=size, lineHeight=lh, letterSpacing=tr))

# ── Foundations ─────────────────────────────────────────────────────────────
do('page.rename', name='Foundations'); do('page.setBackground', color='#8E9693')
def lamps(cells, r, ox=14.2, oy=14.8, p=9.6): return ' '.join(f'M{ox+c*p-r:.2f} {oy+q*p:.2f} a{r} {r} 0 1 0 {2*r} 0 a{r} {r} 0 1 0 {-2*r} 0 Z' for c, q in sorted(cells))
for i, m in enumerate(('Dark', 'Light')):
    f = frame(None, f'Colours · {m}', i*620, 0, 580, 860, 'surface/body', cornerRadius=24)
    text(f, f'Colours, {m.lower()}', 'Sheet/Title', 32, 28)
    for j, k in enumerate(THEME):
        x, y = 32+(j % 2)*264, 84+(j//2)*74; rect(f, x, y, 56, 56, k, 'radius/row', stroke=V('surface/separator'), strokeWeight=1)
        text(f, k, 'List/Title', x+70, y+5); text(f, THEME[k][i], 'List/Notes', x+70, y+30, color='text/secondary')
    do('variable.setMode', ids=[ref(f)], collection='Theme', mode=m)
f = frame(None, 'Type', 1240, 0, 620, 860, 'surface/body', cornerRadius=24); text(f, 'Type: Onest', 'Sheet/Title', 32, 28); y = 84
for k, v in STYLES.items(): text(f, 'Hold steady' if v[1] > 24 else k, k, 32, y); text(f, f'{k} · {v[1]}/{v[2]}', 'List/Notes', 390, y+v[2]/2-9, color='text/secondary'); y += v[2]+22
f = frame(None, 'Lamp letters', 0, 900, 1860, 360, 'surface/panel', cornerRadius=24); x = 0
cells = set()
for g in [GLYPH[n] for n in 'ABCDEFG']: cells |= {(c+x, r) for c, r in g}; x += 24
for g in (SHARP, FLAT, *[DIGIT[d] for d in '1234']): cells |= {(c+x, r) for c, r in g}; x += 9
node(f, 'vector', 'letters', 0, 0, path=lamps(cells, 3.2, 40, 40, 8), fill=V('lamp/ink'), stroke='none')

# ── Components ──────────────────────────────────────────────────────────────
page('Components', V('surface/body'))   # the pieces are drawn on the ground they live on
ICONS = {'chevron': 'M7 10 L12 15 L17 10', 'close': 'M6 6 L18 18 M18 6 L6 18', 'search': 'M17 11 A6 6 0 1 1 5 11 A6 6 0 1 1 17 11 Z M15.5 15.5 L20 20', 'check': 'M4.5 12.5 L9.5 17.5 L19.5 7',
         'minus': 'M5 12 H19', 'plus': 'M5 12 H19 M12 5 V19', 'up': 'M12 21 V3 M4.5 10.5 L12 3 L19.5 10.5', 'down': 'M12 3 V21 M4.5 13.5 L12 21 L19.5 13.5',
         'sharp': 'M9 4 V20 M15 4 V20 M5 9.5 H19 M5 15 H19', 'flat': 'M8 3 V20 M8 13 C10 10.5 16 10 16 14 C16 17 12 18.5 8 20'}
icon = {}; title('Icons', 0, -60)
for i, (k, d) in enumerate(ICONS.items()):
    c = frame(None, f'Icon/{k}', i*48, 0, 24, 24, type='component'); w = {'up': 3.4, 'down': 3.4, 'check': 2.8, 'sharp': 1.7, 'flat': 1.7}.get(k, 2.3)
    node(c, 'vector', 'shape', 0, 0, path=d, fill='none', stroke=V('ink/icon'), strokeWeight=w, strokeAlign='center', strokeCap='round', strokeJoin='round', **C('scale', 'scale')); icon[k] = c
c = frame(None, 'Icon/settings', 480, 0, 24, 24, type='component'); icon['settings'] = c
node(c, 'vector', 'lines', 0, 0, path='M2 6.5 H22 M2 17.5 H22', fill='none', stroke=V('ink/icon'), strokeWeight=2.2, strokeAlign='center', strokeCap='round', **C('scale', 'scale'))
for x, y in ((8.5, 6.5), (15.5, 17.5)): node(c, 'ellipse', 'knob', x-3.8, y-3.8, 7.6, 7.6, fill=V('ink/icon'), **C('scale', 'scale'))
c = frame(None, 'Icon/lock', 528, 0, 24, 24, type='component'); icon['lock'] = c
node(c, 'vector', 'shackle', 0, 0, path='M7 11 V8 A5 5 0 0 1 17 8 V11', fill='none', stroke=V('ink/icon'), strokeWeight=2.6, strokeAlign='center', **C('scale', 'scale'))
node(c, 'rectangle', 'body', 4, 10.5, 16, 11.5, fill=V('ink/icon'), cornerRadius=3, **C('scale', 'scale'))
for i, k in enumerate(('up', 'down')):
    c = frame(None, f'Icon/{k} large', 624+i*64, 0, 40, 40, type='component'); icon[k+' large'] = c
    node(c, 'vector', 'shape', 0, 0, path='M20 36 V5 M7 18 L20 5 L33 18' if k == 'up' else 'M20 4 V35 M7 22 L20 35 L33 22', fill='none', stroke=V('ink/icon'), strokeWeight=5.6, strokeAlign='center', strokeCap='round', strokeJoin='round', **C('scale', 'scale'))
c = frame(None, 'Icon/stop', 576, 0, 24, 24, type='component'); icon['stop'] = c; node(c, 'rectangle', 'square', 3, 3, 18, 18, fill=V('ink/icon'), cornerRadius=4, **C('scale', 'scale'))

PANELS = {
    'Rest': dict(rest=True), 'Listening': dict(level=1, phase=.6), 'Starting': dict(level=0),
    'A2 too low': dict(note='A', octave='2', cents=-28, phase=.15), 'A2 in tune': dict(note='A', octave='2', cents=1, ok=True, hold=.6), 'A2 fading': dict(note='A', octave='2', cents=-9, clarity=.4, phase=.2),
    'A2 confirmed': dict(note='A', octave='2', cents=1, ok=True, hold=1, ripple=.42), 'D3 locked': dict(note='D', octave='3'), 'D3 too high': dict(note='D', octave='3', cents=22, phase=.2),
    'E2 too low': dict(note='E', octave='2', cents=-41, phase=.35), 'G3 in tune': dict(note='G', octave='3', cents=-1, ok=True, hold=.35),
    'F♯4 too high': dict(note='F', sharp=True, octave='4', cents=30, phase=.25), 'F♯4 in tune': dict(note='F', sharp=True, octave='4', cents=0, ok=True), 'E♭2 too low': dict(note='E', flat=True, octave='2', cents=-15, phase=.2),
    'All in tune': dict(icon='check', cents=0, ok=True, hold=1), 'Microphone off': dict(icon='mic')}
P = {}; title('Lamp panel', 0, 80)
for i, (k, a) in enumerate(PANELS.items()):
    c = frame(None, f'State={k}', (i % 8)*400, 140+(i//8)*530, 374, 500, 'surface/panel', 'component', clip=True, bind={'cornerRadius': 'radius/panel'}); P[k] = c
    lit = panel(**a); sc = C('scale', 'scale'); g = defaultdict(list)
    node(c, 'vector', 'lamps off', 0, 0, path=lamps({(x, r) for r in range(ROWS) for x in range(N)}-set(lit), 3.3), fill=V('lamp/unlit'), stroke='none', **sc)
    for q, (t, b) in lit.items():
        l = round(b*LEVELS)
        if l: g[t, l].append(q)
        else: g['un', 0].append(q)
    for t in ('ink', 'off', 'ok'):
        q = [z for (u, l), v in g.items() if u == t and l > LEVELS*.6 for z in v]
        if q: node(c, 'vector', f'glow {t}', 0, 0, path=lamps(q, 3.9), fill=V(f'glow/{t}'), stroke='none', effects=[dict(type='layerBlur', radius=10)], **sc)
    for (t, l), q in sorted(g.items()):
        v = 'lamp/unlit' if t == 'un' else f'lamp/{t}' if l == LEVELS else f'lamp/{t}-{l}'
        node(c, 'vector', f'lamps {t} {l}/{LEVELS}', 0, 0, path=lamps(q, round(3.3+.6*l/LEVELS, 2)), fill=V(v), stroke='none', **sc)
variants('Lamp panel', P)

# String key
K = {}; lay, sh, fl = {}, {}, {}; title('String key', 0, 1220)
for i, (k, (lamp, disc, col)) in enumerate({'To tune': (None, 0, 'Secondary'), 'Waiting': (None, 0, 'Primary'), 'Out of tune': ('off', 1, 'Inverse'), 'In tune now': ('ok', 1, 'Inverse'), 'Tuned': ('ok', 0, 'Primary'),
        'Locked': ('lock', 1, 'Inverse'), 'Pressed': (None, 2, 'Primary'), 'Focus': (None, 3, 'Primary')}.items()):
    c = frame(None, f'State={k}', i*80, 1280, 57, 84, type='component'); K[k] = c
    if lamp == 'lock': inst(c, icon['lock'], 21, 2, 15, 15, ink='Primary')
    else:
        if lamp: ell(c, 28.5, 10, 13, f'glow/{lamp}', 'glow', effects=[dict(type='layerBlur', radius=8)])
        ell(c, 28.5, 10, 9, f'lamp/{lamp}' if lamp else 'surface/control', 'lamp')
    if disc: ell(c, 28.5, 56, 48, 'text/primary' if disc == 1 else 'surface/control', 'disc', **(dict(stroke=V('state/focus'), strokeWeight=3, strokeAlign='outside') if disc == 3 else {}))
    r = frame(c, 'note', 4.5, 32, 48, 48, layout='horizontal', mainAlign='center', crossAlign='center', gap=0, sizingH='fixed', sizingV='fixed')
    lay[k] = (text(r, 'A', 'Key/Note', color=dict(Primary='text/primary', Secondary='text/secondary', Inverse='text/inverse')[col], name='letter'), 'text')
    sh[k] = (inst(r, icon['sharp'], w=15, h=15, ink=col), 'boolean'); fl[k] = (inst(r, icon['flat'], w=15, h=15, ink=col), 'boolean')
KEY = variants('String key', K, {'Note': lay, 'Sharp': sh, 'Flat': fl})

# Reading: what to do, how far off, which string, which frequency
R = {}; pw, pd, pc, ph = {}, {}, {}, {}; title('Reading', 760, 1220)
for j, (size, w, a, b, ic) in enumerate((('Regular', 342, 'Reading/Words', 'Reading/Detail', 25), ('Large', 472, 'Reading/Words large', 'Reading/Detail large', 40))):
    for i, (tone, col, ar) in enumerate((('Neutral', 'text/primary', None), ('Too low', 'state/off', 'up'), ('Too high', 'state/off', 'down'), ('In tune', 'state/ok', None))):
        k = f'Tone={tone}, Size={size}'; c = frame(None, k, 760+i*(w+40), 1280+j*110, w, 64 if j == 0 else 96, type='component', layout='vertical', gap=2, sizingH='fixed', sizingV='hug'); R[tone, size] = c
        r1 = frame(c, 'words', 0, 0, w, 40, layout='horizontal', mainAlign='spaceBetween', crossAlign='center', sizingH='fill', sizingV='hug'); l = frame(r1, 'left', 0, 0, 200, 40, layout='horizontal', gap=8, crossAlign='center', sizingH='hug', sizingV='hug')
        if ar: inst(l, icon[ar if j == 0 else ar+' large'], w=ic, h=ic, ink='Off')
        pw[k] = (text(l, 'Tune up', a, name='words'), 'text'); pc[k] = (text(r1, '−28', a, color=col, name='cents'), 'text')
        r2 = frame(c, 'details', 0, 0, w, 22, layout='horizontal', mainAlign='spaceBetween', crossAlign='center', sizingH='fill', sizingV='hug')
        pd[k] = (text(r2, 'String 5', b, color='text/secondary', name='detail'), 'text'); ph[k] = (text(r2, '108.2 Hz', b, color='text/secondary', name='frequency'), 'text')
        do('node.set', ids=[ref(c)], sizingV='hug')
variants('Reading', {k: R[k] for k in R}, {'Words': pw, 'Cents': pc, 'Detail': pd, 'Frequency': ph})

c = frame(None, 'Message', 760, 1520, 342, 150, type='component', layout='vertical', gap=6, sizingH='fixed', sizingV='hug'); MSG = c
a = text(c, 'The microphone is blocked', 'Message/Title', w=342, name='title', sizingH='fill'); b = text(c, 'Allow it for this site.', 'Message/Body', w=342, color='text/secondary', name='body', sizingH='fill')
do('node.set', ids=[ref(c)], sizingV='hug'); do('component.addProperty', id=ref(c), name='Title', type='text', layer=ref(a)); do('component.addProperty', id=ref(c), name='Body', type='text', layer=ref(b)); do('component.addProperty', id=ref(c), name='Has body', type='boolean', layer=ref(b))

# Bottom bar
B = {}; pt, pl = {}, {}; title('Bottom bar', 0, 1430)
for i, k in enumerate(('Start', 'Starting', 'Listening', 'Try again', 'All in tune')):
    c = frame(None, f'State={k}', (i % 2)*370, 1490+(i//2)*70, 342, 60, type='component'); B[k] = c
    t = frame(c, 'tuning', 0, 6, 112, 48, layout='horizontal', gap=2, crossAlign='center', sizingH='fixed', sizingV='fixed', **C('min', 'center'))
    pt[k] = (text(t, 'Standard', 'Control/Label', w=88, name='tuning', maxLines=2), 'text'); do('node.set', ids=[ref(pt[k][0])], sizingH='hug', maxWidth=90); inst(t, icon['chevron'], w=20, h=20, ink='Secondary')
    if k == 'Listening': rect(c, 141, 0, 60, 60, 'surface/control', 'radius/full', 'stop', **C('center', 'center')); inst(c, icon['stop'], 159, 18, 24, 24, ink='Primary', **C('center', 'center'))
    elif k != 'All in tune':   # done: nothing left to stop
        rect(c, 113, 0, 116, 60, 'surface/control' if k == 'Starting' else 'text/primary', 'radius/full', 'main', **C('center', 'center'))
        pl[k] = (text(c, {'Starting': 'Starting…'}.get(k, k), 'Control/Main', 113, 18, 116, 'text/primary' if k == 'Starting' else 'text/inverse', 'center', 'label', **C('center', 'center')), 'text')
    inst(c, icon['settings'], 314, 16, 28, 28, ink='Primary', **C('max', 'center'))
variants('Bottom bar', B, {'Tuning': pt})

# Segmented control
SEG = {}; pl = {}; title('Segmented control', 0, 1720)
for i, (k, f, col) in enumerate((('Default', 'none', 'text/secondary'), ('Selected', 'text/primary', 'text/inverse'), ('Hover', 'surface/control', 'text/primary'), ('Focus', 'none', 'text/primary'))):
    c = frame(None, f'State={k}', i*110, 1780, 84, 40, f, 'component', bind={'cornerRadius': 'radius/segment'}, **(dict(stroke=V('state/focus'), strokeWeight=3, strokeAlign='inside') if k == 'Focus' else {})); SEG[k] = c
    pl[k] = (text(c, 'Guitar', 'Control/Label', 0, 10, 84, col, 'center', 'label', **C('stretch', 'center')), 'text')
variants('Segment', SEG, {'Label': pl})
def segmented(parent, x, y, w, labels, sel):
    t = frame(parent, 'segmented control', x, y, w, 48, 'surface/field', bind={'cornerRadius': 'radius/control'}); s = (w-8)/len(labels)
    for i, l in enumerate(labels): inst(t, SEG['Selected' if i == sel else 'Default'], 4+i*s, 4, s, props={'Label': l})
# Search field
S = {}; pl = {}; title('Search field', 0, 1870)
for i, (k, s, col) in enumerate((('Empty', 'Search tunings…', 'text/secondary'), ('Typed', 'drop', 'text/primary'), ('Focus', 'Search tunings…', 'text/secondary'))):
    c = frame(None, f'State={k}', i*370, 1930, 342, 48, 'surface/field', 'component', bind={'cornerRadius': 'radius/control'}, **(dict(stroke=V('state/focus'), strokeWeight=3, strokeAlign='inside') if k == 'Focus' else {})); S[k] = c
    inst(c, icon['search'], 14, 13, 22, 22, ink='Secondary'); pl[k] = (text(c, s, 'Control/Label', 46, 14, 240, col, name='query', **C('stretch')), 'text')
    if k == 'Typed': inst(c, icon['close'], 308, 14, 20, 20, ink='Secondary', **C('max'))
variants('Search field', S, {'Query': pl})
# List row
L = {}; a1, a2, a3 = {}, {}, {}; title('Tuning row', 0, 2030)
for i, k in enumerate(('Default', 'Selected', 'Own tuning', 'Hover', 'Focus')):
    s = k == 'Selected'; c = frame(None, f'State={k}', (i % 3)*370, 2090+(i//3)*84, 342, 62, 'text/primary' if s else 'surface/control' if k == 'Hover' else 'none', 'component', bind={'cornerRadius': 'radius/row'}, **(dict(stroke=V('state/focus'), strokeWeight=3, strokeAlign='inside') if k == 'Focus' else {})); L[k] = c
    a1[k] = (text(c, 'Standard', 'List/Title', 14, 9, 210, 'text/inverse' if s else 'text/primary', name='name', **C('stretch')), 'text'); a2[k] = (text(c, 'E2  A2  D3  G3  B3  E4', 'List/Notes', 14, 34, 230, 'text/inverse' if s else 'text/secondary', name='notes', **C('stretch')), 'text')
    a3[k] = (text(c, '6 str', 'List/Notes', 194 if k == 'Own tuning' else 228, 22, 66 if s else 100, 'text/inverse' if s else 'text/secondary', 'right', 'strings', **C('max')), 'text')
    if s: inst(c, icon['check'], 304, 20, 22, 22, ink='Inverse', **C('max'))
    if k == 'Own tuning': inst(c, icon['close'], 306, 21, 20, 20, ink='Secondary', **C('max'))
variants('Tuning row', L, {'Name': a1, 'Notes': a2, 'Strings': a3})
# Stepper
T = {}; pl = {}; title('Stepper', 0, 2290)
for i, k in enumerate(('Default', 'At the lowest', 'At the highest')):
    c = frame(None, f'State={k}', i*370, 2350, 342, 56, 'surface/field', 'component', bind={'cornerRadius': 'radius/control'}); T[k] = c
    for n, x, off in (('minus', 4, i == 1), ('plus', 290, i == 2)): rect(c, x, 4, 48, 48, 'surface/control', 'radius/segment', n, opacity=.4 if off else 1, **C('min' if n == 'minus' else 'max')); inst(c, icon[n], x+13, 17, 22, 22, ink='Primary', opacity=.4 if off else 1, **C('min' if n == 'minus' else 'max'))
    pl[k] = (text(c, ('A4 = 440 Hz', 'A4 = 436 Hz', 'A4 = 445 Hz')[i], 'Control/Main', 60, 16, 222, align='center', name='value', **C('stretch')), 'text')
variants('Stepper', T, {'Value': pl})
# Sheet
c = frame(None, 'Sheet', 1120, 1780, 390, 700, 'surface/sheet', 'component', cornerRadius=[34, 34, 0, 0]); SHEET = c; title('Sheet', 1120, 1720)
a = text(c, 'Tunings', 'Sheet/Title', 24, 26, 280, name='title'); do('component.addProperty', id=ref(c), name='Title', type='text', layer=ref(a))
ell(c, 346, 42, 40, 'surface/control', 'close', **C('max')); inst(c, icon['close'], 335, 31, 22, 22, ink='Primary', **C('max'))

# ── Screens ─────────────────────────────────────────────────────────────────
STD = ['E', 'A', 'D', 'G', 'B', 'E']
def keys(parent, x, y, w, states, notes=STD, step=None):
    n = len(notes); step = step or min(76, w/n); x0 = x+(w-step*n)/2 if step == 76 else x+(w-step*n)/2
    for i, (a, s) in enumerate(zip(notes, states)): inst(parent, K[s], x0+i*step+(step-57)/2, y, props={'Note': a[0], 'Sharp': '♯' in a, 'Flat': '♭' in a})
def st(cur=None, done=(), state='Out of tune', n=6, rest='To tune'): return [state if i == cur else 'Tuned' if i in done else rest for i in range(n)]
SCREENS = {
    'Ready': dict(panel='Rest', read=('Neutral', 'Ready to tune', '', 'Guitar, 6 strings', ''), keys=st(), bar='Start'),
    'Starting': dict(panel='Starting', msg=('Allow the microphone', 'Your device is asking for permission. The sound never leaves it.'), bar='Starting'),
    'Listening': dict(panel='Listening', read=('Neutral', 'Pluck a string', '', 'Any string, in any order', ''), keys=st(done=[0], rest='Waiting')),
    'Too low': dict(panel='A2 too low', read=('Too low', 'Tune up', '−28', 'String 5', '108.2 Hz'), keys=st(1, [0])),
    'In tune': dict(panel='A2 in tune', read=('In tune', 'Hold steady…', '+1', 'String 5', '110.1 Hz'), keys=st(1, [0], 'In tune now')),
    'Confirmed': dict(panel='A2 confirmed', read=('In tune', 'In tune', '+1', 'String 5', '110.1 Hz'), keys=st(1, [0], 'In tune now')),
    'Locked': dict(panel='D3 locked', read=('Neutral', 'Pluck string 4', '', 'Locked. Tap D to unlock', ''), keys=st(2, [0, 1], 'Locked')),
    'Locked, too high': dict(panel='D3 too high', read=('Too high', 'Tune down', '+22', 'String 4, locked', '148.7 Hz'), keys=st(2, [0, 1], 'Locked')),
    'All in tune': dict(panel='All in tune', done='All strings in tune!', keys=st(done=range(6)), bar='All in tune'),
    'Chromatic, too high': dict(panel='F♯4 too high', read=('Too high', 'Tune down', '+30', 'Nearest note', '376.5 Hz'), keys=['To tune', 'To tune', 'Out of tune', 'To tune', 'To tune'], notes=['E', 'F', 'F♯', 'G', 'G♯'], tuning='Chromatic'),
    'Chromatic, in tune': dict(panel='F♯4 in tune', read=('In tune', 'In tune', '0', 'Nearest note', '370.0 Hz'), keys=['To tune', 'To tune', 'In tune now', 'To tune', 'To tune'], notes=['E', 'F', 'F♯', 'G', 'G♯'], tuning='Chromatic'),
    'Microphone blocked': dict(panel='Microphone off', msg=('The microphone is blocked', 'Tap the icon next to the web address, allow the microphone for this site, then try again.'), bar='Try again'),
}
def content(f, s, px, py, pw, x, w, ry, ky, by, large=False):
    inst(f, P[s['panel']], px, py, pw, pw*500/374)
    if 'msg' in s: inst(f, MSG, x, ry, w, props={'Title': s['msg'][0], 'Body': s['msg'][1]})
    else:
        if 'done' in s: inst(f, MSG, x, ry, w, props={'Title': s['done'], 'Has body': False})
        else: t, a, c, d, h = s['read']; inst(f, R[t, 'Large' if large else 'Regular'], x, ry, w, props={'Words': a, 'Cents': c or ' ', 'Detail': d, 'Frequency': h or ' '})
        keys(f, x, ky, w, s['keys'], s.get('notes', STD))
    inst(f, B[s.get('bar', 'Listening')], x, by, w, props={'Tuning': s.get('tuning', 'Standard')})
def screen(name, x, y, w, h, mode): f = frame(None, name, x, y, w, h, 'surface/body', clip=True); do('variable.setMode', ids=[ref(f)], collection='Theme', mode=mode); return f
def phone(name, s, x, y, mode): f = screen(name, x, y, 390, 844, mode); content(f, s, 8, 52, 374, 24, 342, 566, 647, 750); return f
def rows(f, x, y, w, items, cols=1, gap=16):
    cw = (w-gap*(cols-1))/cols
    for i, (k, n, notes, m) in enumerate(items): inst(f, L[k], x+(i % cols)*(cw+gap), y+(i//cols)*68, cw, props={'Name': n, 'Notes': notes, 'Strings': m})
G = [('Selected', 'Standard', 'E2  A2  D3  G3  B3  E4', '6 str'), ('Default', 'Drop D', 'D2  A2  D3  G3  B3  E4', '6 str'), ('Default', 'Half Step Down', 'E♭2  A♭2  D♭3  G♭3  B♭3  E♭4', '6 str'), ('Default', 'Full Step Down', 'D2  G2  C3  F3  A3  D4', '6 str'),
     ('Default', 'Drop C', 'C2  G2  C3  F3  A3  D4', '6 str'), ('Default', 'Drop B', 'B1  F♯2  B2  E3  G♯3  C♯4', '6 str'), ('Default', 'Open G', 'D2  G2  D3  G3  B3  D4', '6 str'), ('Default', 'Open D', 'D2  A2  D3  F♯3  A3  D4', '6 str'), ('Default', 'Open E', 'E2  B2  E3  G♯3  B3  E4', '6 str'), ('Default', 'Open A', 'E2  A2  E3  A3  C♯4  E4', '6 str')]
CHR = ('Default', 'Chromatic', 'Any note, any instrument', '')
INSTR = ['Guitar', 'Ukulele', 'Bass', 'Violin']
def sheet(f, name, x, y, w, h, radius=None): rect(f, 0, 0, 1, 1, 'surface/scrim', name='scrim', **C('stretch', 'stretch')); do('node.set', ids=[ref(f'n{count[0]}')], width=f_size[f][0], height=f_size[f][1]); return inst(f, SHEET, x, y, w, h, props={'Title': name}, **({'cornerRadius': radius} if radius else {}))
f_size = {}
def tunings(f, x, y, w, h, items, search=('Empty', 'Search tunings…'), cols=1, radius=None):
    sheet(f, 'Tunings', x, y, w, h, radius); half = (w-48-16)/2 if cols == 2 else w-48   # on a wide sheet the instruments and the search share a row
    segmented(f, x+24, y+76, half, INSTR, 0); inst(f, S[search[0]], x+24+(half+16 if cols == 2 else 0), y+(76 if cols == 2 else 136), half, props={'Query': search[1]}); top = 140 if cols == 2 else 200
    c = frame(f, 'list', x+24, y+top, w-48, h-top, clip=True); rows(c, 0, 0, w-48, items, cols); return c
def settings(f, x, y, w, h, mode, radius=None):
    sheet(f, 'Settings', x, y, w, h, radius); q = y+84
    for l in ('Theme', 'Language', 'Reference pitch'):
        text(f, l, 'Section/Label', x+24, q, color='text/secondary'); q += 30
        if l == 'Theme': segmented(f, x+24, q, w-48, ['Light', 'Dark'], 0 if mode == 'Light' else 1)
        elif l == 'Language': segmented(f, x+24, q, w-48, ['English', 'Italiano', '中文'], 0)
        else: inst(f, T['Default'], x+24, q, w-48, props={'Value': 'A4 = 440 Hz'})
        q += 72
def big(name, s, x, y, w, h, mode, wide):
    f = screen(name, x, y, w, h, mode); f_size[f] = (w, h)
    if (w, h) == (844, 390): content(f, s, 56, 10, 277, 377, 411, 40, 146, 292)
    elif h > w: content(f, s, 130, 56, 560, 150, 520, 838, 950, 1070, True)
    else: pw = (h-100)*374/500; px = (w-pw-64-472)/2; content(f, s, px, 50, pw, px+pw+64, 472, h/2-190, h/2-30, h/2+110, True)
    return f
for mode in ('Dark', 'Light'):
    page(f'Screens · {mode}'); names = list(SCREENS)
    for i, n in enumerate(names): phone(n, SCREENS[n], (i % 6)*450, (i//6)*920, mode)
    y = 1840
    for i, n in enumerate(('Tunings', 'Tunings, search', 'Tunings, nothing found', 'Settings')):
        f = phone(n, SCREENS['Ready'], i*450, y, mode); f_size[f] = (390, 844)
        if i == 0: tunings(f, 0, 84, 390, 760, [CHR]+G)
        if i == 1: tunings(f, 0, 84, 390, 760, [G[1]]+[G[4], G[5]]+[('Own tuning', 'Drop D, my way', 'D2  A2  D3  G3  A3  D4', '6 str, custom')], ('Typed', 'drop'))
        if i == 2: c = tunings(f, 0, 84, 390, 760, [], ('Typed', 'banjo')); text(c, 'No tunings found', 'Message/Body', 0, 28, 342, 'text/secondary', 'center')
        if i == 3: settings(f, 0, 432, 390, 412, mode)
    y = 2780; big('Phone, landscape', SCREENS['Too low'], 0, y, 844, 390, mode, True); f = big('Phone, landscape, tunings', SCREENS['Ready'], 904, y, 844, 390, mode, True); tunings(f, 44, 16, 756, 374, [CHR]+G, cols=2)
    y = 3240; big('Tablet, portrait', SCREENS['Too low'], 0, y, 820, 1180, mode, False); big('Tablet, landscape', SCREENS['In tune'], 880, y, 1180, 820, mode, True)
    y = 4480; big('Computer', SCREENS['Too low'], 0, y, 1440, 900, mode, True); f = big('Computer, tunings', SCREENS['Ready'], 1500, y, 1440, 900, mode, True); tunings(f, 340, 150, 760, 600, [CHR]+G, cols=2, radius=34)
# ── States ──────────────────────────────────────────────────────────────────
page('States')
MORE = {
    'Sound fading': dict(panel='A2 fading', read=('Too low', 'Tune up', '−9', 'String 5', '109.4 Hz'), keys=st(1, [0])),
    'Blocked, Android app': dict(panel='Microphone off', msg=('The microphone is blocked', 'Open the phone’s settings, allow the microphone for String Tuner, then come back here.'), bar='Try again'),
    'No microphone': dict(panel='Microphone off', msg=('No microphone found', 'Connect a microphone or a headset with one, then try again.'), bar='Try again'),
    'Microphone busy': dict(panel='Microphone off', msg=('The microphone is busy', 'Another app is using it. Close that app, then try again.'), bar='Try again'),
    'Flats, half step down': dict(panel='E♭2 too low', read=('Too low', 'Tune up', '−15', 'String 6', '77.1 Hz'), keys=st(0), notes=['E♭', 'A♭', 'D♭', 'G♭', 'B♭', 'E♭'], tuning='Half Step Down'),
    'Four strings, violin': dict(panel='G3 in tune', read=('In tune', 'Hold steady…', '−1', 'String 4', '195.9 Hz'), keys=st(0, [], 'In tune now', 4), notes=['G', 'D', 'A', 'E'], tuning='Standard (GDAE)'),
    'Italian': dict(panel='A2 in tune', read=('In tune', 'Tieni fermo…', '+1', 'Corda 5', '110.1 Hz'), keys=st(1, [0], 'In tune now')),
    'Italian, all in tune': dict(panel='All in tune', done='Tutte le corde sono accordate!', keys=st(done=range(6)), bar='All in tune'),
}
for i, (n, s) in enumerate(MORE.items()): phone(n, s, (i % 4)*450, (i//4)*920, 'Dark')
f = screen('Small phone, 360 × 640', 1860, 0, 360, 640, 'Dark'); content(f, SCREENS['Too low'], 55, 24, 250, 18, 324, 372, 444, 550)
json.dump([dict(command='command.batch', params=dict(label='Build the design', onError='continue', commands=steps))], open('build.json', 'w', encoding='utf-8'), ensure_ascii=False)
print(len(steps), 'steps')
