"""The lamp panel: which lamp is lit, in which colour and how bright. Used by the drawings and by the animation."""
import math
N, ROWS, GW, GH, S = 37, 50, 21, 33, 5
def box(x0, y0, x1, y1, ch=(0, 0, 0, 0)):
    o = set()
    for y in range(y0, y1+1):
        for x in range(x0, x1+1):
            l, r, t, b = x-x0, x1-x, y-y0, y1-y
            if l+t < ch[0] or r+t < ch[1] or r+b < ch[2] or l+b < ch[3]: continue
            o.add((x, y))
    return o
R, B, I = GW-1, GH-1, GW-1-S     # right, bottom, last inner column
M0, M1 = 14, 18                  # middle bar
GLYPH = {
    'A': box(0, 0, R, B, (6, 6, 0, 0)) - box(S, S, I, M0+1, (3, 3, 0, 0)) - box(S, M1+3, I, B),
    'B': (box(0, 0, R, B, (0, 5, 5, 0)) - box(S, S, I, M0-1, (0, 2, 2, 0)) - box(S, M1+1, I, B-S, (0, 2, 2, 0))) - {(R, 15), (R, 16), (R, 17), (R-1, 16)},
    'C': box(0, 0, R, B, (6, 6, 6, 6)) - box(S, S, I, B-S, (3, 3, 3, 3)) - box(I+1, 12, R, 20),
    'D': box(0, 0, R, B, (0, 6, 6, 0)) - box(S, S, I, B-S, (0, 3, 3, 0)),
    'E': box(0, 0, R-1, B) - box(S, S, R, M0-1) - box(S, M1+1, R, B-S) - box(R-3, M0, R, M1),
    'F': box(0, 0, R-1, B) - box(S, S, R, M0-1) - box(S, M1+1, R, B) - box(R-3, M0, R, M1),
    'G': (box(0, 0, R, B, (6, 6, 6, 6)) - box(S, S, I, B-S, (3, 3, 3, 3)) - box(I+1, 11, R, 15)) | box(11, 16, R, 20),
}
SHARP = {(x, y) for y in range(12) for x in range(7) if x in (1, 2, 4, 5) or y in (3, 4, 7, 8)}
def rows(*a): return {(x, y) for y, r in enumerate(a) for x, c in enumerate(r) if c == '#'}
DIGIT = {'2': rows('.####.', '######', '##..##', '....##', '...###', '..###.', '.###..', '###...', '######', '######'),
         '3': rows('.####.', '######', '##..##', '....##', '..###.', '..###.', '....##', '##..##', '######', '.####.'),
         '4': rows('...###', '..####', '.##.##', '##..##', '##..##', '######', '######', '....##', '....##', '....##')}
FLAT = {(x, y) for x, y in box(0, 5, 5, 11, (0, 2, 3, 0)) - box(2, 7, 3, 9)} | box(0, 0, 1, 11)
DIGIT['1'] = rows('..##..', '.###..', '####..', '..##..', '..##..', '..##..', '..##..', '..##..', '######', '######')
def stroke(points, w, ox=0, oy=0):
    """Lamps within w of a polyline"""
    o = set()
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        for y in range(ROWS):
            for x in range(N):
                t = max(0, min(1, ((x-x0)*(x1-x0)+(y-y0)*(y1-y0))/((x1-x0)**2+(y1-y0)**2)))
                if math.hypot(x-x0-t*(x1-x0), y-y0-t*(y1-y0)) <= w: o.add((x, y))
    return o
CHECK = stroke([(8, 20), (15, 27), (29, 11)], 2.6)
_mic = box(13, 2, 23, 21, (3, 3, 3, 3)) | (box(7, 13, 29, 28, (0, 0, 8, 8)) - box(10, 13, 26, 25, (0, 0, 6, 6))) | box(17, 28, 19, 33) | box(11, 33, 25, 35)
SLASH = stroke([(7, 5), (30, 34)], 1.25)
def solid(cells, least=20):
    """Without the crumbs a cut leaves behind"""
    left, keep = set(cells), set()
    while left:
        part, todo = set(), [left.pop()]
        while todo:
            x, y = todo.pop(); part.add((x, y))
            for q in ((x+a, y+b) for a in (-1, 0, 1) for b in (-1, 0, 1)):
                if q in left: left.remove(q); todo.append(q)
        if len(part) >= least: keep |= part
    return keep
MIC = solid(_mic - stroke([(7, 5), (30, 34)], 2.7))
FORK = (box(11, 1, 25, 22, (0, 0, 4, 4)) - box(15, 1, 21, 18, (0, 0, 2, 2))) | box(16, 22, 20, 34, (0, 0, 1, 1))
curve = lambda c: math.copysign(min(1, abs(c)/50)**.8, c)
def panel(note=None, sharp=False, octave=None, cents=None, hold=0, ok=False, phase=0, level=None, wipe=1, ripple=None, clarity=1, flat=False, icon=None, rest=False):
    """{(col, row): (tone, brightness)}; tone is ink, off or ok"""
    p = {}; mid = N//2; top = 2; band = top+GH+4; tone = 'ok' if ok else 'ink'
    def put(c, r, t, b):
        if 0 <= c < N and 0 <= r < ROWS and b > p.get((c, r), ('', 0))[1]: p[c, r] = (t, min(1, b))
    if note:
        cells = [(x+8, y+top) for x, y in GLYPH[note]]
        if sharp: cells += [(x+30, y+top) for x, y in SHARP]
        if flat: cells += [(x+31, y+top) for x, y in FLAT]
        low = {(x+31, y+top+GH-10) for x, y in DIGIT[octave]} if octave else set()
        for x, y in cells+list(low):
            v = 1 if wipe >= 1 else max(0, min(1, (wipe*(GH+8)-(GH-(y-top)))/6)); put(x, y, tone, v*(.55 if (x, y) in low else 1))
    if rest:                                    # at rest: a tuning fork, its sound breathing in and out
        for c, r in FORK: put(c, r, 'ink', 1)
        for d, half, b in ((11, 4, .5), (15, 7, .3)):
            for r in range(-half, half+1):
                for q in (0, 1): [put(mid+e*(d+q-(abs(r) > half-2)), top+9+r, 'ink', b) for e in (-1, 1)]
    if icon == 'check': [put(c, r, 'ok', 1) for c, r in CHECK]
    if icon == 'mic': [put(c, r, 'ink', 1) for c, r in MIC]; [put(c, r, 'off', 1) for c, r in SLASH]
    if level is not None:                       # nothing heard yet: the microphone level, so you see that it listens
        for c in range(N):
            put(c, top+GH//2, 'ink', .3)
            if (c-mid) % 2: continue
            h = level*8*math.exp(-((c-mid)/8)**2)*(.6+.4*math.sin(c*.9+phase*2.1)*math.cos(c*.37-phase*1.3))
            for r in range(-9, 10): put(c, top+GH//2+r, 'ink', max(0, min(1, h-abs(r)+.6)))
    for c in () if icon == 'mic' else (mid-1, mid, mid+1):   # where the pitch has to arrive
        for r in (0, 8): put(c, band+r, 'ink', 1 if note or icon else .35)
    if cents is not None:
        pos = mid+curve(cents)*mid if not ok else mid+max(-1, min(1, curve(cents)*mid))
        t = 'ok' if ok else 'off'
        for c in range(N):                      # two lamps wide; brightness places it between lamps
            v = max(0, min(1, 1.3-abs(c-pos)))
            if v > .04:
                for r in range(1, 8): p[c, band+r] = (t, v*clarity)
        if ok:
            for c in range(N):
                v = max(0, min(1, hold*(mid+1)-abs(c-mid)+.5))
                if v: [put(c, band+r, 'ok', v*.95) for r in range(2, 7)]
        else:                                   # arrows that run towards the target
            d = 1 if pos < mid else -1
            gap = abs(mid-pos)-4                # whole arrows only, fading in and out at the ends
            for k in range(-1, 8):
                x = (k+phase % 1)*5+1           # tail of the arrow, measured from the needle
                f = max(0, min(1, x/1.5, (gap-x-.4)/1.5)) if gap > 3 else 0
                if f > .05:
                    for r in range(-2, 3):
                        for w in (0, 1): put(round(pos+d*(2+x+2-abs(r)+w-1)), band+4+r, 'off', .62*f)
    if ripple is not None:
        for c in range(N):
            for r in range(ROWS):
                q = math.hypot(c-mid, r-(band+4)); v = math.exp(-((q-ripple*62)/4.5)**2)*(1-ripple*.45)
                if v > .06: put(c, r, 'ok', v)
    return p
if __name__ == '__main__':
    from PIL import Image, ImageDraw
    im = Image.new('RGB', (7*30*8, 47*8), '#0E1011'); d = ImageDraw.Draw(im)
    for i, n in enumerate('ABCDEFG'):
        for (c, r), (t, b) in panel(n, n in 'CFG', '234'[i % 3], None).items():
            if c > 7: d.ellipse([(i*30+c-7)*8, r*8, (i*30+c-7)*8+6, r*8+6], fill='#F4F2EC')
    im.save('glyphs.png')
