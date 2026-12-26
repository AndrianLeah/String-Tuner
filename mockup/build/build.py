"""Builds the String Tuner design file: components first, then every screen from their instances."""
import json
from collections import defaultdict
from panel import panel, word, N, ROWS, GLYPH, SHARP, FLAT, DIGIT
from tokens import IDS, LEVELS, THEME, SCALE
from icons import ICON, PITCH, LAMP, size as icon_size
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
# Seven sizes in all (14, 16, 18, 22, 26, 32, 52), every line a multiple of 4
STYLES = {'Reading/Words': ('SemiBold', 32, 40, -.4), 'Reading/Words large': ('SemiBold', 52, 64, -1), 'Reading/Detail': ('Medium', 16, 24, 0), 'Reading/Detail large': ('Medium', 22, 28, 0),
          'Message/Title': ('SemiBold', 26, 32, -.3), 'Message/Body': ('Regular', 16, 24, 0), 'Key/Note': ('SemiBold', 22, 28, 0), 'Sheet/Title': ('SemiBold', 26, 32, -.3),
          'Control/Main': ('SemiBold', 18, 24, 0), 'Control/Label': ('Medium', 16, 24, 0), 'List/Title': ('SemiBold', 18, 24, 0), 'List/Notes': ('Medium', 14, 20, .2), 'Section/Label': ('Medium', 14, 20, 0)}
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
f = frame(None, 'Lamp letters', 0, 900, 1860, 660, 'surface/panel', cornerRadius=24); x = 0
cells = set()
for g in [GLYPH[n] for n in 'ABCDEFG']: cells |= {(c+x, r) for c, r in g}; x += 24
for g in (SHARP, FLAT, *[DIGIT[d] for d in '1234']): cells |= {(c+x, r) for c, r in g}; x += 9
x = 0
for g in ('Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'): w = word(g); m = min(c for c, r in w); cells |= {(c-m+x, r+38) for c, r in w}; x += max(c for c, r in w)-m+7
node(f, 'vector', 'letters', 0, 0, path=lamps(cells, 3.2, 40, 40, 8), fill=V('lamp/ink'), stroke='none')

# ── Components ──────────────────────────────────────────────────────────────
page('Components', V('surface/body'))   # the pieces are drawn on the ground they live on
icon = {}; title('Icons', 0, -60)
def icon_component(name, cells, x, p=PITCH, y=0):
    w, h = max(c for c, r in cells)+1, max(r for c, r in cells)+1; c = frame(None, f'Icon/{name}', x, y, w*p, h*p, type='component')
    node(c, 'vector', 'lamps', 0, 0, path=lamps(cells, LAMP/PITCH*p/2, p/2, p/2, p), fill=V('ink/icon'), stroke='none', **C('scale', 'scale')); return c
for i, (k, g) in enumerate(ICON.items()): icon[k] = icon_component(k, g, i*64)
def ic(parent, k, cx, cy, ink, **p): w, h = icon_size(k); return inst(parent, icon[k], cx-w*PITCH/2, cy-h*PITCH/2, ink=ink, **p)   # by its centre, never scaled
# Marks belong to the text beside them: smooth, in the weight of the font, and they grow with it
MARKS = {'up': (3.6, 'M12 20.5 V4 M5 11 L12 4 L19 11'), 'down': (3.6, 'M12 3.5 V20 M5 13 L12 20 L19 13'), 'check': (3, 'M4.5 12.5 L9.5 17.5 L19.5 7'), 'chevron': (2.6, 'M6.5 9.5 L12 15 L17.5 9.5'), 'search': (2.6, 'M17 11 A6 6 0 1 1 5 11 A6 6 0 1 1 17 11 Z M15.5 15.5 L20 20'),
         'clear': (2.6, 'M7 7 L17 17 M17 7 L7 17'), 'plus': (2.8, 'M5 12 H19 M12 5 V19'), 'sharp': (2.4, 'M9 4 V20 M15 4 V20 M5 9.5 H19 M5 15 H19'), 'flat': (2.4, 'M8 3 V20 M8 13 C10 10.5 16 10 16 14 C16 17 12 18.5 8 20')}
mark = {}; title('Marks', 1240, -60)
for k in ('up', 'down'): MARKS[k+' large'] = (6, ' '.join(str(float(t)*46/24) if t.replace('.', '').isdigit() else t for t in MARKS[k][1].replace('M', 'M ').replace('L', 'L ').replace('V', 'V ').split()))
for i, (k, (w, d)) in enumerate(MARKS.items()):
    q = 46 if 'large' in k else 24; c = frame(None, f'Mark/{k}', 1240+(i%9)*48, i//9*48, q, q, type='component'); mark[k] = c
    node(c, 'vector', 'shape', 0, 0, path=d, fill='none', stroke=V('ink/icon'), strokeWeight=w, strokeAlign='center', strokeCap='round', strokeJoin='round', **C('scale', 'scale'))
# Lamp keys: everything you press that has a picture. A small piece of the panel, with the picture lit on it
def field(k, w, h, round_):
    """The lamps of a key around picture k, on the picture's own grid"""
    iw, ih = icon_size(k); ox, oy = (w-iw*PITCH)/2, (h-ih*PITCH)/2; o = set()
    for x in range(-20, 30):
        for y in range(-20, 30):
            cx, cy = ox+(x+.5)*PITCH-w/2, oy+(y+.5)*PITCH-h/2
            if round_: inside = (cx*cx+cy*cy)**.5 <= w/2-4
            else: qx, qy = max(0, abs(cx)-(w/2-12)), max(0, abs(cy)-(h/2-12)); inside = (qx*qx+qy*qy)**.5 <= 8
            if inside and (x, y) not in ICON[k]: o.add((x, y))
    return o, ox, oy
KEYS = {'settings': (56, 56), 'stop': (64, 64), 'close': (48, 48), 'speaker': (48, 48), 'edit': (48, 48), 'delete': (56, 56), 'share': (56, 56), 'minus': (56, 48), 'plus': (56, 48)}
KEYC = {}
def lamp_key(name, k, x, y, w, h, fill='surface/control', lit='text/primary', unlit='lamp/key', focus=False):
    r = k not in ('minus', 'plus'); c = frame(None, f'Key/{name}', x, y, w, h, fill, 'component', bind={'cornerRadius': 'radius/full' if r else 'radius/segment'}, **(dict(stroke=V('state/focus'), strokeWeight=3, strokeAlign='outside') if focus else {}))
    o, ox, oy = field(k, w, h, r); q = lambda cells, d: lamps(cells, d/2, ox+PITCH/2, oy+PITCH/2, PITCH)
    if unlit: node(c, 'vector', 'lamps off', 0, 0, path=q(o, 2.1), fill=V(unlit), stroke='none')
    node(c, 'vector', 'lamps lit', 0, 0, path=q(ICON[k], LAMP), fill=V(lit), stroke='none'); KEYC[name] = c
title('Lamp keys', 1720, -60)
for i, (k, (w, h)) in enumerate(KEYS.items()): lamp_key(k, k, 1720+i*88, 0, w, h)
lamp_key('speaker, playing', 'speaker', 2512, 0, 48, 48, 'text/primary', 'text/inverse', None); lamp_key('settings, pressed', 'settings', 2600, 0, 56, 56, 'surface/separator'); lamp_key('settings, focus', 'settings', 2688, 0, 56, 56, focus=True)

PANELS = {
    'Rest': dict(rest=True), 'Listening': dict(level=1, phase=.6), 'Starting': dict(level=0),
    'A2 too low': dict(note='A', octave='2', cents=-28, phase=.15), 'A2 in tune': dict(note='A', octave='2', cents=1, ok=True, hold=.6), 'A2 fading': dict(note='A', octave='2', cents=-9, clarity=.4, phase=.2),
    'A2 confirmed': dict(note='A', octave='2', cents=1, ok=True, hold=1, ripple=.42), 'D3 locked': dict(note='D', octave='3'), 'D3 too high': dict(note='D', octave='3', cents=22, phase=.2),
    'E2 too low': dict(note='E', octave='2', cents=-41, phase=.35), 'G3 in tune': dict(note='G', octave='3', cents=-1, ok=True, hold=.35),
    'F♯4 too high': dict(note='F', sharp=True, octave='4', cents=30, phase=.25), 'F♯4 in tune': dict(note='F', sharp=True, octave='4', cents=0, ok=True), 'E♭2 too low': dict(note='E', flat=True, octave='2', cents=-15, phase=.2),
    'Playing E2': dict(note='E', octave='2', tone_wave=True), 'Strobe, A2 too low': dict(note='A', octave='2', view='strobe', phase=.12), 'Strobe, A2 in tune': dict(note='A', octave='2', view='strobe', ok=True, hold=.6),
    'Graph, A2 in tune': dict(note='A', octave='2', view='graph', ok=True, trace=[-28, -28, -27, -27, -26, -24, -22, -20, -18, -17, -15, -14, -12, -10, -9, -8, -6, -5, -4, -4, -3, -2, -1, -1, 0, 1, 1, 2, 1, 1, 1]),
    'Graph, D3 too high': dict(note='D', octave='3', view='graph', trace=[31, 30, 30, 29, 27, 26, 26, 25, 23, 21, 20, 20, 19, 17, 16, 15, 15, 14, 13, 12, 12]),
    'Sol3 too low': dict(note='G', name='Sol', octave='3', cents=-28, phase=.15), 'F♯1 in tune': dict(note='F', sharp=True, octave='1', cents=0, ok=True, hold=.5),
    'All in tune': dict(icon='check', cents=0, ok=True, hold=1), 'Microphone off': dict(icon='mic')}
P = {}; title('Lamp panel', 0, 80)
for i, (k, a) in enumerate(PANELS.items()):
    c = frame(None, f'State={k}', (i % 12)*400, 140+(i//12)*530, 374, 500, 'surface/panel', 'component', clip=True, bind={'cornerRadius': 'radius/panel'}); P[k] = c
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
K = {}; lay, sh, fl = {}, {}, {}; title('String key', 0, 1220)   # below the panels
for i, (k, (lamp, disc, col)) in enumerate({'To tune': (None, 0, 'Secondary'), 'Waiting': (None, 0, 'Primary'), 'Out of tune': ('off', 1, 'Inverse'), 'In tune now': ('ok', 1, 'Inverse'), 'Tuned': ('ok', 0, 'Primary'),
        'Locked': ('lock', 1, 'Inverse'), 'Playing': ('speaker', 1, 'Inverse'), 'Pressed': (None, 2, 'Primary'), 'Focus': (None, 3, 'Primary')}.items()):
    c = frame(None, f'State={k}', i*80, 1280, 56, 80, type='component'); K[k] = c
    if lamp in ('lock', 'speaker'): ic(c, lamp, 28, 12, 'Primary')
    else:
        if lamp: ell(c, 28, 12, 14, f'glow/{lamp}', 'glow', effects=[dict(type='layerBlur', radius=8)])
        ell(c, 28, 12, 10, f'lamp/{lamp}' if lamp else 'surface/control', 'lamp')
    if disc: ell(c, 28, 56, 48, 'text/primary' if disc == 1 else 'surface/control', 'disc', **(dict(stroke=V('state/focus'), strokeWeight=3, strokeAlign='outside') if disc == 3 else {}))
    r = frame(c, 'note', 4, 32, 48, 48, layout='horizontal', mainAlign='center', crossAlign='center', gap=0, sizingH='fixed', sizingV='fixed')
    lay[k] = (text(r, 'A', 'Key/Note', color=dict(Primary='text/primary', Secondary='text/secondary', Inverse='text/inverse')[col], name='letter'), 'text')
    sh[k] = (inst(r, mark['sharp'], w=16, h=16, ink=col), 'boolean'); fl[k] = (inst(r, mark['flat'], w=16, h=16, ink=col), 'boolean')
KEY = variants('String key', K, {'Note': lay, 'Sharp': sh, 'Flat': fl})

# Reading: what to do, how far off, which string, which frequency
R = {}; pw, pd, pc, ph = {}, {}, {}, {}; title('Reading', 760, 1220)
for j, (size, w, a, b, aw) in enumerate((('Regular', 342, 'Reading/Words', 'Reading/Detail', 28), ('Large', 472, 'Reading/Words large', 'Reading/Detail large', 46))):
    for i, (tone, col, ar) in enumerate((('Neutral', 'text/primary', None), ('Too low', 'state/off', 'up'), ('Too high', 'state/off', 'down'), ('In tune', 'state/ok', None))):
        k = f'Tone={tone}, Size={size}'; c = frame(None, k, 760+i*(w+40), 1280+j*110, w, 64 if j == 0 else 96, type='component', layout='vertical', gap=4, sizingH='fixed', sizingV='hug'); R[tone, size] = c
        r1 = frame(c, 'words', 0, 0, w, 40, layout='horizontal', mainAlign='spaceBetween', crossAlign='center', sizingH='fill', sizingV='hug'); l = frame(r1, 'left', 0, 0, 200, 40, layout='horizontal', gap=8, crossAlign='center', sizingH='hug', sizingV='hug')
        if ar: inst(l, mark[ar+' large' if j else ar], ink='Off') if j else inst(l, mark[ar], w=aw, h=aw, ink='Off')
        pw[k] = (text(l, 'Tune up', a, name='words'), 'text'); pc[k] = (text(r1, '−28', a, color=col, name='cents'), 'text')
        r2 = frame(c, 'details', 0, 0, w, 22, layout='horizontal', mainAlign='spaceBetween', crossAlign='center', sizingH='fill', sizingV='hug')
        pd[k] = (text(r2, 'String 5', b, color='text/secondary', name='detail'), 'text'); ph[k] = (text(r2, '108.2 Hz', b, color='text/secondary', name='frequency'), 'text')
        do('node.set', ids=[ref(c)], sizingV='hug')
variants('Reading', {k: R[k] for k in R}, {'Words': pw, 'Cents': pc, 'Detail': pd, 'Frequency': ph})

c = frame(None, 'Message', 760, 1520, 342, 150, type='component', layout='vertical', gap=8, sizingH='fixed', sizingV='hug'); MSG = c
a = text(c, 'The microphone is blocked', 'Message/Title', w=342, name='title', sizingH='fill'); b = text(c, 'Allow it for this site.', 'Message/Body', w=342, color='text/secondary', name='body', sizingH='fill')
do('node.set', ids=[ref(c)], sizingV='hug'); do('component.addProperty', id=ref(c), name='Title', type='text', layer=ref(a)); do('component.addProperty', id=ref(c), name='Body', type='text', layer=ref(b)); do('component.addProperty', id=ref(c), name='Has body', type='boolean', layer=ref(b))

# Bottom bar
B = {}; pt, pl = {}, {}; title('Bottom bar', 0, 1430)
for i, k in enumerate(('Start', 'Starting', 'Listening', 'Try again', 'All in tune')):
    c = frame(None, f'State={k}', (i % 2)*370, 1490+(i//2)*76, 342, 64, type='component'); B[k] = c
    t = frame(c, 'tuning', 0, 8, 108, 48, layout='horizontal', gap=4, crossAlign='center', sizingH='fixed', sizingV='fixed', **C('min', 'center'))
    pt[k] = (text(t, 'Standard', 'Control/Label', w=88, name='tuning', maxLines=2), 'text'); do('node.set', ids=[ref(pt[k][0])], sizingH='hug', maxWidth=80); inst(t, mark['chevron'], w=22, h=22, ink='Secondary')
    if k == 'Listening': inst(c, KEYC['stop'], 139, 0, **C('center', 'center'))
    elif k != 'All in tune':   # done: nothing left to stop
        rect(c, 111, 0, 120, 64, 'surface/control' if k == 'Starting' else 'text/primary', 'radius/full', 'main', **C('center', 'center'))
        pl[k] = (text(c, {'Starting': 'Starting…'}.get(k, k), 'Control/Main', 111, 20, 120, 'text/primary' if k == 'Starting' else 'text/inverse', 'center', 'label', **C('center', 'center')), 'text')
    inst(c, KEYC['settings'], 286, 4, **C('max', 'center'))
variants('Bottom bar', B, {'Tuning': pt})

# Segmented control
SEG = {}; pl = {}; title('Segmented control', 0, 1720)
for i, (k, f, col) in enumerate((('Default', 'none', 'text/secondary'), ('Selected', 'text/primary', 'text/inverse'), ('Hover', 'surface/control', 'text/primary'), ('Focus', 'none', 'text/primary'))):
    c = frame(None, f'State={k}', i*110, 1780, 84, 48, f, 'component', bind={'cornerRadius': 'radius/segment'}, **(dict(stroke=V('state/focus'), strokeWeight=3, strokeAlign='inside') if k == 'Focus' else {})); SEG[k] = c
    pl[k] = (text(c, 'Guitar', 'Control/Label', 0, 12, 84, col, 'center', 'label', **C('stretch', 'center')), 'text')
variants('Segment', SEG, {'Label': pl})
def segmented(parent, x, y, w, labels, sel):
    t = frame(parent, 'segmented control', x, y, w, 56, 'surface/field', bind={'cornerRadius': 'radius/control'}); s = (w-8)/len(labels)
    for i, l in enumerate(labels): inst(t, SEG['Selected' if i == sel else 'Default'], 4+i*s, 4, s, props={'Label': l})
VIEW = {}; pl = {}; title('View segment', 500, 1720)     # how the panel shows the pitch: a small picture of each view
for j, v in enumerate(('Needle', 'Strobe', 'Graph')):
    for i, (k, f, col) in enumerate((('Default', 'none', 'Secondary'), ('Selected', 'text/primary', 'Inverse'), ('Hover', 'surface/control', 'Primary'), ('Focus', 'none', 'Primary'))):
        n = f'View={v}, State={k}'; c = frame(None, n, 500+(j*4+i)*124, 1780, 110, 84, f, 'component', bind={'cornerRadius': 'radius/segment'}, **(dict(stroke=V('state/focus'), strokeWeight=3, strokeAlign='inside') if k == 'Focus' else {})); VIEW[v, k] = c
        d = frame(c, 'display', 4, 4, 102, 44, 'surface/panel', bind={'cornerRadius': 'space/2'}, **C('stretch')); g = ICON[v.lower()]; node(d, 'vector', 'lamps off', 0, 0, path=lamps({(x, y) for x in range(-8, 24) for y in range(-3, 10)}-g, 1.05, 3+8*3.0, 3+3*3.0+2.5, 3), fill=V('lamp/unlit'), stroke='none', **C('center')); node(d, 'vector', 'lamps lit', 0, 0, path=lamps(g, LAMP/2, 3+8*3.0, 3+3*3.0+2.5, 3), fill=V('lamp/ink'), stroke='none', **C('center')); text(c, v, 'Control/Label', 0, 54, 110, dict(Secondary='text/secondary', Inverse='text/inverse', Primary='text/primary')[col], 'center', 'label', **C('stretch'))
variants('View segment', VIEW)
def views(parent, x, y, w, sel):
    t = frame(parent, 'views', x, y, w, 92, 'surface/field', bind={'cornerRadius': 'radius/control'}); s = (w-8)/3
    for i, v in enumerate(('Needle', 'Strobe', 'Graph')): inst(t, VIEW[v, 'Selected' if i == sel else 'Default'], 4+i*s, 4, s)
# Search field
S = {}; pl = {}; title('Search field', 0, 1870)
for i, (k, s, col) in enumerate((('Empty', 'Search tunings…', 'text/secondary'), ('Typed', 'drop', 'text/primary'), ('Focus', 'Search tunings…', 'text/secondary'))):
    c = frame(None, f'State={k}', i*370, 1930, 342, 56, 'surface/field', 'component', bind={'cornerRadius': 'radius/control'}, **(dict(stroke=V('state/focus'), strokeWeight=3, strokeAlign='inside') if k == 'Focus' else {})); S[k] = c
    inst(c, mark['search'], 16, 16, ink='Secondary'); pl[k] = (text(c, s, 'Control/Label', 48, 16, 240, col, name='query', **C('stretch')), 'text')
    if k == 'Typed': inst(c, mark['clear'], 302, 16, ink='Secondary', **C('max'))
variants('Search field', S, {'Query': pl})
# List row
L = {}; a1, a2, a3 = {}, {}, {}; title('Tuning row', 0, 2030)
for i, k in enumerate(('Default', 'Selected', 'Own tuning', 'Own tuning selected', 'Hover', 'Focus')):
    s = 'elected' in k; own = 'Own' in k; c = frame(None, f'State={k}', (i % 3)*370, 2090+(i//3)*84, 342, 72, 'text/primary' if s else 'surface/control' if k == 'Hover' else 'none', 'component', bind={'cornerRadius': 'radius/row'}, **(dict(stroke=V('state/focus'), strokeWeight=3, strokeAlign='inside') if k == 'Focus' else {})); L[k] = c
    a1[k] = (text(c, 'Standard', 'List/Title', 16, 13, 200, 'text/inverse' if s else 'text/primary', name='name', **C('stretch')), 'text'); a2[k] = (text(c, 'E2  A2  D3  G3  B3  E4', 'List/Notes', 16, 39, 214, 'text/inverse' if s else 'text/secondary', name='notes', **C('stretch')), 'text')
    a3[k] = (text(c, '6 str', 'List/Notes', (232 if own and s else 270 if own else 292 if s else 326)-60, 26, 60, 'text/inverse' if s else 'text/secondary', 'right', 'strings', **C('max')), 'text')
    if s: inst(c, mark['check'], 246 if own else 304, 24, ink='Inverse', **C('max'))
    if own: inst(c, KEYC['edit'], 282, 12, **C('max'))
variants('Tuning row', L, {'Name': a1, 'Notes': a2, 'Strings': a3})
# Stepper
T = {}; pl = {}; title('Stepper', 0, 2290)
for i, k in enumerate(('Default', 'At the lowest', 'At the highest')):
    c = frame(None, f'State={k}', i*370, 2350, 342, 56, 'surface/field', 'component', bind={'cornerRadius': 'radius/control'}); T[k] = c
    for n, x, off in (('minus', 4, i == 1), ('plus', 282, i == 2)): inst(c, KEYC[n], x, 4, opacity=.4 if off else 1, **C('min' if n == 'minus' else 'max'))
    pl[k] = (text(c, ('A4 = 440 Hz', 'A4 = 400 Hz', 'A4 = 480 Hz')[i], 'Control/Main', 60, 16, 222, align='center', name='value', **C('stretch')), 'text')
variants('Stepper', T, {'Value': pl})
# Button, text field, switch, string of the editor
BTN = {}; pl = {}; title('Button', 0, 2460)
for i, (k, f, col) in enumerate((('Main', 'text/primary', 'text/inverse'), ('Quiet', 'surface/control', 'text/primary'), ('Focus', 'surface/control', 'text/primary'))):
    c = frame(None, f'Kind={k}', i*370, 2520, 342, 56, f, 'component', bind={'cornerRadius': 'radius/full'}, **(dict(stroke=V('state/focus'), strokeWeight=3, strokeAlign='inside') if k == 'Focus' else {})); BTN[k] = c
    pl[k] = (text(c, 'Save', 'Control/Main', 0, 16, 342, col, 'center', 'label', **C('stretch', 'center')), 'text')
variants('Button', BTN, {'Label': pl})
c = frame(None, 'Small button', 1120, 2520, 100, 48, 'surface/control', 'component', bind={'cornerRadius': 'radius/full'}); SMALL = c
inst(c, mark['plus'], 18, 13, 22, 22, ink='Primary'); a = text(c, 'New', 'Control/Label', 46, 12, name='label'); do('component.addProperty', id=ref(c), name='Label', type='text', layer=ref(a))
FIELD = {}; pl = {}; title('Text field', 0, 2620)
for i, (k, s, col) in enumerate((('Empty', 'Name', 'text/secondary'), ('Typed', 'My tuning', 'text/primary'), ('Focus', 'My tuning', 'text/primary'))):
    c = frame(None, f'State={k}', i*370, 2680, 342, 56, 'surface/field', 'component', bind={'cornerRadius': 'radius/control'}, **(dict(stroke=V('state/focus'), strokeWeight=3, strokeAlign='inside') if k == 'Focus' else {})); FIELD[k] = c
    pl[k] = (text(c, s, 'Control/Label', 16, 16, 310, col, name='text', **C('stretch')), 'text')
variants('Text field', FIELD, {'Text': pl})
SW = {}; pl = {}; title('Switch row', 0, 2780)
for i, k in enumerate(('On', 'Off', 'Focus')):
    c = frame(None, f'State={k}', i*370, 2840, 342, 48, 'none', 'component'); SW[k] = c; pl[k] = (text(c, 'Vibrate when in tune', 'Control/Label', 0, 12, 270, name='label', **C('stretch')), 'text')
    rect(c, 286, 8, 56, 32, 'surface/control' if k == 'Off' else 'text/primary', 'radius/full', 'track', **C('max'), **(dict(stroke=V('state/focus'), strokeWeight=3, strokeAlign='outside') if k == 'Focus' else {})); ell(c, 302 if k == 'Off' else 326, 24, 24, 'text/secondary' if k == 'Off' else 'surface/sheet', 'knob', **C('max'))
variants('Switch row', SW, {'Label': pl})
ES = {}; e1, e3 = {}, {}; title('Editor string', 0, 2940)
for i, k in enumerate(('Default', 'Playing')):
    c = frame(None, f'State={k}', i*370, 3000, 142, 56, 'none', 'component'); ES[k] = c
    e1[k] = (text(c, '6', 'Control/Label', 0, 16, 20, 'text/secondary', name='number'), 'text')
    inst(c, KEYC['speaker, playing' if k == 'Playing' else 'speaker'], 22, 4)
    e3[k] = (text(c, '82.4 Hz', 'List/Notes', 80, 18, color='text/secondary', name='frequency'), 'text')
variants('Editor string', ES, {'Number': e1, 'Frequency': e3})
# Sheet
c = frame(None, 'Sheet', 1120, 1780, 390, 700, 'surface/sheet', 'component', cornerRadius=[32, 32, 0, 0]); SHEET = c; title('Sheet', 1120, 1720)
a = text(c, 'Tunings', 'Sheet/Title', 24, 28, 270, name='title'); do('component.addProperty', id=ref(c), name='Title', type='text', layer=ref(a))
a = inst(c, KEYC['close'], 318, 20, **C('max')); do('component.addProperty', id=ref(c), name='Has close', type='boolean', layer=ref(a))

# ── Screens ─────────────────────────────────────────────────────────────────
STD = ['E', 'A', 'D', 'G', 'B', 'E']
def keys(parent, x, y, w, states, notes=STD, step=None):
    n = len(notes)
    if n > 6: x -= 16; w += 32   # seven and eight strings use the side margins
    step = step or min(76, w/n); x0 = x+(w-step*n)/2 if step == 76 else x+(w-step*n)/2
    for i, (a, s) in enumerate(zip(notes, states)): inst(parent, K[s], x0+i*step+(step-56)/2, y, props={'Note': a.rstrip('♯♭'), 'Sharp': '♯' in a, 'Flat': '♭' in a})
def st(cur=None, done=(), state='Out of tune', n=6, rest='To tune'): return [state if i == cur else 'Tuned' if i in done else rest for i in range(n)]
SCREENS = {
    'Ready': dict(panel='Rest', read=('Neutral', 'Ready to tune', '', 'Tap a string to hear it', ''), keys=st(), bar='Start'),
    'Starting': dict(panel='Starting', msg=('Allow the microphone', 'Your device is asking for permission. The sound never leaves it.'), bar='Starting'),
    'Listening': dict(panel='Listening', read=('Neutral', 'Pluck a string', '', 'Any string, in any order', ''), keys=st(done=[0], rest='Waiting')),
    'Too low': dict(panel='A2 too low', read=('Too low', 'Tune up', '−28', 'String 5', '108.2 Hz'), keys=st(1, [0])),
    'In tune': dict(panel='A2 in tune', read=('In tune', 'Hold steady…', '+1', 'String 5', '110.1 Hz'), keys=st(1, [0], 'In tune now')),
    'Confirmed': dict(panel='A2 confirmed', read=('In tune', 'In tune', '+1', 'String 5', '110.1 Hz'), keys=st(1, [0], 'In tune now')),
    'Locked': dict(panel='D3 locked', read=('Neutral', 'Pluck string 4', '', 'Locked. Tap D to unlock', ''), keys=st(2, [0, 1], 'Locked')),
    'Locked, too high': dict(panel='D3 too high', read=('Too high', 'Tune down', '+22', 'String 4, locked', '148.7 Hz'), keys=st(2, [0, 1], 'Locked')),
    'All in tune': dict(panel='All in tune', done='All strings in tune!', keys=st(done=range(6)), bar='All in tune'),
    'Hear a string': dict(panel='Playing E2', read=('Neutral', 'Playing E', '', 'String 6', '82.4 Hz'), keys=st(0, [], 'Playing', rest='Waiting'), bar='Start'),
    'Strobe, too low': dict(panel='Strobe, A2 too low', read=('Too low', 'Tune up', '−4.2', 'String 5', '109.7 Hz'), keys=st(1, [0])),
    'Strobe, in tune': dict(panel='Strobe, A2 in tune', read=('In tune', 'Hold steady…', '0.0', 'String 5', '110.0 Hz'), keys=st(1, [0], 'In tune now')),
    'Graph, too high': dict(panel='Graph, D3 too high', read=('Too high', 'Tune down', '+12.4', 'String 4', '147.9 Hz'), keys=st(2, [0, 1])),
    'Graph, in tune': dict(panel='Graph, A2 in tune', read=('In tune', 'Hold steady…', '+1.0', 'String 5', '110.1 Hz'), keys=st(1, [0], 'In tune now')),
    'Do Re Mi': dict(panel='Sol3 too low', read=('Too low', 'Tune up', '−28', 'String 3', '192.9 Hz'), keys=st(3, [0, 1, 2]), notes=['Mi', 'La', 'Re', 'Sol', 'Si', 'Mi']),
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
def phone(name, s, x, y, mode): f = screen(name, x, y, 390, 844, mode); content(f, s, 8, 52, 374, 24, 342, 568, 648, 752); return f
def rows(f, x, y, w, items, cols=1, gap=16):
    cw = (w-gap*(cols-1))/cols; q = y; i = 0
    for it in items:
        if it[0] == 'label':
            if i % cols: q += 76
            text(f, it[1], 'Section/Label', x+16, q+12, color='text/secondary'); q += 40; i = 0; continue
        k, n, notes, m = it; inst(f, L[k], x+(i % cols)*(cw+gap), q, cw, props={'Name': n, 'Notes': notes, 'Strings': m}); i += 1
        if i % cols == 0: q += 76
G = [('Selected', 'Standard', 'E2  A2  D3  G3  B3  E4', '6 str'), ('Default', 'Drop D', 'D2  A2  D3  G3  B3  E4', '6 str'), ('Default', 'Half Step Down', 'E♭2  A♭2  D♭3  G♭3  B♭3  E♭4', '6 str'), ('Default', 'Full Step Down', 'D2  G2  C3  F3  A3  D4', '6 str'),
     ('Default', 'Drop C', 'C2  G2  C3  F3  A3  D4', '6 str'), ('Default', 'Drop B', 'B1  G♭2  B2  E3  A♭3  D♭4', '6 str'), ('Default', 'Open G', 'D2  G2  D3  G3  B3  D4', '6 str'), ('Default', 'Open D', 'D2  A2  D3  F♯3  A3  D4', '6 str'), ('Default', 'Open E', 'E2  B2  E3  G♯3  B3  E4', '6 str'), ('Default', 'Open A', 'E2  A2  E3  A3  C♯4  E4', '6 str')]
CHR = ('Default', 'Chromatic', 'Any note', '')
INSTR = ['Guitar', 'Ukulele', 'Bass', 'Violin']
OWN = [('label', 'Your tunings'), ('Own tuning', 'Drop D, my way', 'D2  A2  D3  G3  A3  D4', '6 str'), ('label', 'All tunings'), CHR]
def sheet(f, name, x, y, w, h, radius=None): rect(f, 0, 0, 1, 1, 'surface/scrim', name='scrim', **C('stretch', 'stretch')); do('node.set', ids=[ref(f'n{count[0]}')], width=f_size[f][0], height=f_size[f][1]); return inst(f, SHEET, x, y, w, h, props={'Title': name}, **({'cornerRadius': radius} if radius else {}))
f_size = {}
def tunings(f, x, y, w, h, items, search=('Empty', 'Search tunings…'), cols=1, radius=None):
    sheet(f, 'Tunings', x, y, w, h, radius); inst(f, SMALL, x+w-24-48-12-100, y+20)
    if cols == 2: inst(f, S[search[0]], x+152, y+16, w-152-24-48-12-100-16, props={'Query': search[1]})
    else: inst(f, S[search[0]], x+24, y+152, w-48, props={'Query': search[1]})
    segmented(f, x+24, y+(80 if cols == 2 else 84), w-48, INSTR, 0); top = 144 if cols == 2 else 216
    c = frame(f, 'list', x+24, y+top, w-48, h-top, clip=True); rows(c, 0, 0, w-48, items, cols); return c
def group(f, x, y, w, mode, items):
    q = y
    for l in items:
        if l == 'Vibrate when in tune': inst(f, SW['On'], x, q, w, props={'Label': l}); q += 72; continue
        text(f, l, 'Section/Label', x, q, color='text/secondary'); q += 28
        if l == 'Panel': views(f, x, q, w, 0); q += 36
        elif l == 'In tune within': segmented(f, x, q, w, ['±1 cent', '±3', '±5'], 1)
        elif l == 'Note names': segmented(f, x, q, w, ['C D E', 'Do Re Mi'], 0)
        elif l == 'Theme': segmented(f, x, q, w, ['Light', 'Dark'], 0 if mode == 'Light' else 1)
        elif l == 'Language': segmented(f, x, q, w, ['English', 'Italiano', '中文'], 0)
        else: inst(f, T['Default'], x, q, w, props={'Value': 'A4 = 440 Hz' if l == 'Reference pitch' else 'No capo'})
        q += 76
    return q
SET1, SET2 = ['Panel', 'In tune within', 'Reference pitch', 'Capo'], ['Note names', 'Vibrate when in tune', 'Theme', 'Language']
def settings(f, x, y, w, h, mode, radius=None, cols=1, end=False):
    sheet(f, 'Settings', x, y, w, h, radius)
    c = frame(f, 'list', x+24, y+84, w-48, h-84, clip=True)
    if cols == 2: half = (w-48-40)/2; group(c, 0, 0, half, mode, SET1); group(c, half+40, 0, half, mode, SET2)
    else: group(c, 0, -(820-(h-84)+32) if end else 0, w-48, mode, SET1+SET2)
STRINGS = [('6', 'D2', '73.4 Hz'), ('5', 'A2', '110.0 Hz'), ('4', 'D3', '146.8 Hz'), ('3', 'G3', '196.0 Hz'), ('2', 'A3', '220.0 Hz'), ('1', 'D4', '293.7 Hz')]
FINE = ['−2', '0', '0', '+1', '−4', '−1']
def editor(f, x, y, w, h, fine=False, edit=False, playing=None, cols=1, radius=None):
    sheet(f, 'Edit tuning' if edit else 'New tuning', x, y, w, h, radius); half = (w-48-32)/2 if cols == 2 else w-48; x2 = x+24+half+32 if cols == 2 else x+24
    if cols == 2: a, c = (x+180, y+16, 232), (x+424, y+16, w-424-24-48-12)   # wide: name and switch share the title's line
    else: a, c = (x+24, y+84, half), (x+24, y+152, half)
    inst(f, FIELD['Typed'], *a, props={'Text': 'Drop D, my way'}); segmented(f, *c, ['Notes', 'Fine, in cents'], 1 if fine else 0); top = y+(84 if cols == 2 else 220)
    for i, (n, v, hz) in enumerate(STRINGS): ex, ey = x+24 if i < 3 or cols == 1 else x2, top+(i % 3 if cols == 2 else i)*60; inst(f, ES['Playing' if i == playing else 'Default'], ex, ey, props={'Number': n, 'Frequency': hz}); inst(f, T['Default'], ex+half-184, ey, 184, props={'Value': FINE[i] if fine else v})
    b = y+h-24-56; inst(f, T['Default'], x+24, b if cols == 2 else top+6*60+8, half, props={'Value': '6 strings'})
    if edit:
        for k, bx in (('delete', x2), ('share', x2+half-56)): inst(f, KEYC[k], bx, b)
        inst(f, BTN['Main'], x2+68, b, half-136, props={'Label': 'Save'})
    else: inst(f, BTN['Main'], x2, b, half, props={'Label': 'Save'})
def ask(f, title_, body, main, quiet, w=390, h=844):
    k = 236; a = sheet(f, ' ', 0, h-k, w, k); do('instance.setProperties', ids=[ref(a)], properties={'Has close': False})
    inst(f, MSG, 24, h-k+28, w-48, props={'Title': title_, 'Body': body}); half = (w-48-12)/2
    inst(f, BTN['Quiet'], 24, h-104, half, props={'Label': quiet}); inst(f, BTN['Main'], 24+half+12, h-104, half, props={'Label': main})
def big(name, s, x, y, w, h, mode, wide):
    f = screen(name, x, y, w, h, mode); f_size[f] = (w, h)
    if (w, h) == (844, 390): content(f, s, 56, 10, 277, 377, 411, 40, 146, 292)
    elif h > w: content(f, s, 130, 56, 560, 150, 520, 838, 950, 1070, True)
    else: pw = (h-100)*374/500; px = (w-pw-64-472)/2; content(f, s, px, 50, pw, px+pw+64, 472, h/2-190, h/2-30, h/2+110, True)
    return f
for mode in ('Dark', 'Light'):
    page(f'Screens · {mode}'); names = list(SCREENS)
    for i, n in enumerate(names): phone(n, SCREENS[n], (i % 6)*450, (i//6)*920, mode)
    y = 2780
    for i, n in enumerate(('Tunings', 'Tunings, search', 'Tunings, nothing found', 'New tuning', 'New tuning, hearing a string', 'Edit tuning, fine', 'Save the changes', 'Delete a tuning', 'Settings', 'Settings, further down')):
        f = phone(n, SCREENS['Ready'], (i % 6)*450, y+(i//6)*920, mode); f_size[f] = (390, 844)
        if i == 0: tunings(f, 0, 64, 390, 780, OWN+G)
        if i == 1: tunings(f, 0, 64, 390, 780, [('Own tuning', 'Drop D, my way', 'D2  A2  D3  G3  A3  D4', '6 str'), G[1], G[4], G[5]], ('Typed', 'drop'))
        if i == 2: c = tunings(f, 0, 64, 390, 780, [], ('Typed', 'banjo')); text(c, 'No tunings found', 'Message/Body', 0, 28, 342, 'text/secondary', 'center')
        if i == 3: editor(f, 0, 64, 390, 780)
        if i == 4: editor(f, 0, 64, 390, 780, playing=1)
        if i == 5: editor(f, 0, 64, 390, 780, fine=True, edit=True)
        if i in (6, 7): editor(f, 0, 64, 390, 780, edit=True)
        if i == 6: ask(f, 'Save your changes?', 'You changed “Drop D, my way”.', 'Save', 'Discard')
        if i == 7: ask(f, 'Delete this tuning?', '“Drop D, my way” cannot be brought back.', 'Delete', 'Keep')
        if i in (8, 9): settings(f, 0, 64, 390, 780, mode, end=i == 9)
    y = 4640; big('Phone, landscape', SCREENS['Too low'], 0, y, 844, 390, mode, True); f = big('Phone, landscape, tunings', SCREENS['Ready'], 904, y, 844, 390, mode, True); tunings(f, 44, 8, 756, 382, OWN+G, cols=2)
    f = big('Phone, landscape, new tuning', SCREENS['Ready'], 1808, y, 844, 390, mode, True); editor(f, 44, 8, 756, 382, cols=2)
    y = 5100; big('Tablet, portrait', SCREENS['Too low'], 0, y, 820, 1180, mode, False); big('Tablet, landscape', SCREENS['Strobe, in tune'], 880, y, 1180, 820, mode, True)
    y = 6340; big('Computer', SCREENS['Too low'], 0, y, 1440, 900, mode, True); f = big('Computer, tunings', SCREENS['Ready'], 1500, y, 1440, 900, mode, True); tunings(f, 340, 90, 760, 720, OWN+G, cols=2, radius=32)
    f = big('Computer, new tuning', SCREENS['Ready'], 0, y+960, 1440, 900, mode, True); editor(f, 340, 262, 760, 376, cols=2, edit=True, radius=32); f = big('Computer, settings', SCREENS['Ready'], 1500, y+960, 1440, 900, mode, True); settings(f, 340, 170, 760, 560, mode, 32, 2)
# ── States ──────────────────────────────────────────────────────────────────
page('States')
MORE = {
    'Sound fading': dict(panel='A2 fading', read=('Too low', 'Tune up', '−9', 'String 5', '109.4 Hz'), keys=st(1, [0])),
    'Blocked, Android app': dict(panel='Microphone off', msg=('The microphone is blocked', 'Open the phone’s settings, allow the microphone for String Tuner, then come back here.'), bar='Try again'),
    'No microphone': dict(panel='Microphone off', msg=('No microphone found', 'Connect a microphone or a headset with one, then try again.'), bar='Try again'),
    'Microphone busy': dict(panel='Microphone off', msg=('The microphone is busy', 'Another app is using it. Close that app, then try again.'), bar='Try again'),
    'Flats, half step down': dict(panel='E♭2 too low', read=('Too low', 'Tune up', '−15', 'String 6', '77.1 Hz'), keys=st(0), notes=['E♭', 'A♭', 'D♭', 'G♭', 'B♭', 'E♭'], tuning='Half Step Down'),
    'Four strings, violin': dict(panel='G3 in tune', read=('In tune', 'Hold steady…', '−1', 'String 4', '195.9 Hz'), keys=st(0, [], 'In tune now', 4), notes=['G', 'D', 'A', 'E'], tuning='Standard (GDAE)'),
    'Eight strings': dict(panel='F♯1 in tune', read=('In tune', 'Hold steady…', '0', 'String 8', '46.2 Hz'), keys=st(0, [], 'In tune now', 8), notes=['F♯', 'B', 'E', 'A', 'D', 'G', 'B', 'E'], tuning='My eight strings'),
    'With a capo': dict(panel='F♯4 too high', read=('Too high', 'Tune down', '+30', 'String 1', '376.5 Hz'), keys=st(5, [0, 1, 2, 3, 4]), notes=['F♯', 'B', 'E', 'A', 'C♯', 'F♯'], tuning='Standard, capo 2'),
    'Italian': dict(panel='A2 in tune', read=('In tune', 'Tieni fermo…', '+1', 'Corda 5', '110.1 Hz'), keys=st(1, [0], 'In tune now')),
    'Italian, all in tune': dict(panel='All in tune', done='Tutte le corde sono accordate!', keys=st(done=range(6)), bar='All in tune'),
}
for i, (n, s) in enumerate(MORE.items()): phone(n, s, (i % 5)*450, (i//5)*920, 'Dark')
f = screen('Small phone, 360 × 640', 2300, 0, 360, 640, 'Dark'); content(f, SCREENS['Too low'], 55, 24, 250, 18, 324, 372, 444, 550)
json.dump([dict(command='command.batch', params=dict(label='Build the design', onError='continue', commands=steps))], open('build.json', 'w', encoding='utf-8'), ensure_ascii=False)
print(len(steps), 'steps')
