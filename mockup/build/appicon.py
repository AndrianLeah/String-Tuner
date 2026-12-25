"""The app's icon, drawn in VectorCraft with native shapes, layers and global swatches -> app-icon.vectorcraft, and PNGs of the three artboards."""
import json, subprocess, sys
from icons import APP, FORK, SOUND, SMALL_APP, SMALL_FORK, SMALL_SOUND
V = r'C:\Program Files\VectorCraft\vectorcraft-cli.exe'; S = 1024; GAP = 100
COLOR = {'Panel': '#0D0F10', 'Lamp off': '#1F2325', 'Lamp': '#F6F3EA', 'Lamp in tune': '#4FE394'}
steps = []
def do(command, **params): steps.append(dict(command=command, params=params)); return f'${len(steps)-1}.id'
def lamps(layer, name, board, cells, grid, pitch, d, swatch, glow=0, opacity=None):
    """A group of round lamps, centred on its artboard"""
    o = (S-(grid-1)*pitch)/2; ids = [do('shape.ellipse', x=board*(S+GAP)+o+x*pitch-d/2, y=o+y*pitch-d/2, width=d, height=d, onLayer=layer, select=False) for x, y in sorted(cells)]
    do('paint.setFill', swatch=swatch, ids=ids); do('paint.setStroke', none=True, ids=ids); g = do('object.group', ids=ids); do('layer.setProps', id=g, name=name)
    if glow: do('effect.apply', effect='blur.gaussian', params=dict(radius=glow), ids=[g])
    if opacity: do('transparency.set', ids=[g], opacity=opacity)
    return g
do('file.new', name='String Tuner app icon', width=S, height=S, units='Pixels', colorMode='rgb', rasterEffectsPpi=72)
for n, c in COLOR.items(): do('swatch.new', name=n, color=c, **{'global': True})
do('artboard.rename', index=0, name='App icon')
do('artboard.new', x=S+GAP, y=0, width=S, height=S, name='Android'); do('artboard.new', x=2*(S+GAP), y=0, width=S, height=S, name='Browser tab')
back, off, glow, lit = (do('layer.new', name=n, top=True) for n in ('Panel', 'Lamps off', 'Glow', 'Lamps lit'))
for b in range(3):
    r = do('shape.rectangle', x=b*(S+GAP), y=0, width=S, height=S, onLayer=back, select=False); do('paint.setFill', swatch='Panel', ids=[r]); do('paint.setStroke', none=True, ids=[r])
# Android shows the middle two thirds of its picture: the same icon on a bigger field of lamps
for b, name, grid, field, pitch, fork, sound in ((0, 'App icon', APP, APP+2, 57, FORK, SOUND), (1, 'Android', APP, APP+12, 36, FORK, SOUND), (2, 'Browser tab', SMALL_APP, SMALL_APP, 104, SMALL_FORK, SMALL_SOUND)):
    m = (field-grid)//2; every = {(x-m, y-m) for x in range(field) for y in range(field)}
    if b < 2: lamps(off, f'{name}, lamps off', b, every-fork-sound, grid, pitch, pitch*.62, 'Lamp off')
    for cells, what, sw in ((fork, 'fork', 'Lamp'), (sound, 'sound', 'Lamp in tune')):
        if b < 2: lamps(glow, f'{name}, {what} glow', b, cells, grid, pitch, pitch*1.1, sw, glow=pitch*.42, opacity=38)
        lamps(lit, f'{name}, {what}', b, cells, grid, pitch, pitch*(.82 if b < 2 else .9), sw)
if __name__ == '__main__':
    json.dump(steps, open('appicon.json', 'w'))
    out = '../app-icon.vectorcraft'
    r = subprocess.run([V, 'run', '--commands', 'appicon.json', '--export', out], capture_output=True, text=True, encoding='utf-8')
    bad = [l for l in (r.stdout+r.stderr).splitlines() if '"ok":false' in l.replace(' ', '') or 'rror' in l]; print(len(steps), 'steps', len(bad), 'failed', *[b[:400] for b in bad[:6]], sep='\n')
    for i, n in enumerate(('app-icon', 'app-icon-android', 'app-icon-tab')):
        q = subprocess.run([V, 'convert', out, f'png/{n}.png', '--width', '1024', '--artboard', str(i)], capture_output=True, text=True, encoding='utf-8')
        if q.returncode: print(n, q.stderr[-300:])
