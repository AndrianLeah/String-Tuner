"""Every picture of the icon the app needs, from app-icon.vectorcraft: the browser tab, the installed app, Android and
its splash screen. Run it after appicon.py; it writes over the files it made before."""
import glob, json, os, subprocess, tempfile
from PIL import Image, ImageDraw
from appicon import COLOR, S, V
from icons import APP, FORK, SOUND, SMALL_APP, SMALL_FORK, SMALL_SOUND
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); FILE = os.path.join(ROOT, 'mockup', 'app-icon.vectorcraft')
at = lambda *p: os.path.join(ROOT, *p)
BODY = {'dark': '#1C1F21', 'light': '#DFE2E0'}                     # --surface-body in each theme
LIGHT = {'Lamp': '#15191A', 'Lamp in tune': '#05703B'}             # --text-primary and --state-ok, light theme
LAYERS = ('Panel', 'Lamps off', 'Glow', 'Lamps lit')

def draw(board, show=LAYERS, colours={}, width=1024):
    """One artboard as a picture, with only some of its layers and other colours"""
    with tempfile.TemporaryDirectory() as tmp:
        src, png = os.path.join(tmp, 'icon.vectorcraft'), os.path.join(tmp, 'icon.png')
        steps = [('layer.setProps', '{"ids":[%s],"visible":false}' % LAYER_IDS[n]) for n in LAYERS if n not in show] + [('swatch.edit', '{"name":"%s","color":"%s"}' % c) for c in colours.items()]
        cmd = [V, 'run', '--in', FILE] + [a for c, p in steps for a in ('--cmd', c, '--params', p)] + ['--export', src]
        subprocess.run(cmd, check=True, capture_output=True)
        subprocess.run([V, 'convert', src, png, '--width', str(width), '--artboard', str(board), '--background', 'transparent', '--hidden-objects', 'omit'], check=True, capture_output=True)
        return Image.open(png).convert('RGBA').copy()

def rounded(im, part=.22):
    """With the corners of a tile; four times as large first, for smooth edges"""
    n = im.width*4; mask = Image.new('L', (n, n)); ImageDraw.Draw(mask).rounded_rectangle((0, 0, n-1, n-1), n*part, fill=255)
    out = im.copy(); out.putalpha(mask.resize(im.size, Image.LANCZOS)); return out

def small(im, size): return im.resize((size, size), Image.LANCZOS)

def ids_of_layers():
    out = subprocess.run([V, 'run', '--in', FILE, '--cmd', 'document.inspect'], check=True, capture_output=True, text=True, encoding='utf-8').stdout
    return {layer['name']: layer['id'] for layer in json.loads(out.strip().splitlines()[-1])['result']['layers']}

def tab_svg():
    """The browser tab's lamps as a picture without pixels: small enough to be written by hand"""
    pitch = 104; o = (S-(SMALL_APP-1)*pitch)/2; r = pitch*.45
    dots = lambda cells: ''.join(f'<circle cx="{o+x*pitch:g}" cy="{o+y*pitch:g}" r="{r:g}"/>' for x, y in sorted(cells))
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {S} {S}"><title>String Tuner</title><rect width="{S}" height="{S}" rx="{S*.22:g}" fill="{COLOR["Panel"]}"/>'
            f'<g fill="{COLOR["Lamp"]}">{dots(SMALL_FORK)}</g><g fill="{COLOR["Lamp in tune"]}">{dots(SMALL_SOUND)}</g></svg>\n')

# 16 pixels are fewer than the lamps need: the same fork, pixel by pixel
SIXTEEN = ['................', '....##....##....', '....##....##....', '.o..##....##..o.', '.o..##....##..o.', '.o..##....##..o.', '....##....##....', '....##....##....',
           '....########....', '.....######.....', '.......##.......', '.......##.......', '.......##.......', '.......##.......', '.......##.......', '................']
def sixteen():
    im = rounded(Image.new('RGBA', (16, 16), COLOR['Panel']))
    for y, row in enumerate(SIXTEEN):
        for x, c in enumerate(row):
            if c != '.': im.putpixel((x, y), tuple(int(COLOR['Lamp' if c == '#' else 'Lamp in tune'][i:i+2], 16) for i in (1, 3, 5))+(255,))
    return im

DENSITY = {'ldpi': .75, 'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
def for_android(app, back, front, splash):
    res = lambda *p: at('android', 'app', 'src', 'main', 'res', *p)
    # The two layers are 108 dp wide, of which a phone shows the middle 72 in its own shape
    for name, k in DENSITY.items():
        small(back, round(108*k)).save(res(f'mipmap-{name}', 'ic_launcher_background.png'), optimize=True); small(front, round(108*k)).save(res(f'mipmap-{name}', 'ic_launcher_foreground.png'), optimize=True)
        small(rounded(app), round(48*k)).save(res(f'mipmap-{name}', 'ic_launcher.png'), optimize=True); small(rounded(app, .5), round(48*k)).save(res(f'mipmap-{name}', 'ic_launcher_round.png'), optimize=True)
    # The same lamps in one colour, for phones that give every icon the colours of the wallpaper
    pitch = 36; o = (S-(APP-1)*pitch)/2; r = pitch*.41
    path = ''.join(f'M{o+x*pitch-r:.1f},{o+y*pitch:g}a{r:.1f},{r:.1f} 0 1,0 {2*r:.1f},0a{r:.1f},{r:.1f} 0 1,0 -{2*r:.1f},0z' for x, y in sorted(FORK | SOUND))
    head = '<?xml version="1.0" encoding="utf-8"?>\n'; ns = 'xmlns:android="http://schemas.android.com/apk/res/android"'
    write = lambda text, *p: open(res(*p), 'w', encoding='utf-8', newline='\n').write(head+text)
    write(f'<vector {ns}\n    android:width="108dp"\n    android:height="108dp"\n    android:viewportWidth="{S}"\n    android:viewportHeight="{S}">\n    <path\n        android:fillColor="#FFFFFF"\n        android:pathData="{path}" />\n</vector>\n', 'drawable', 'ic_launcher_monochrome.xml')
    for n in ('ic_launcher', 'ic_launcher_round'):
        write(f'<adaptive-icon {ns}>\n    <background android:drawable="@mipmap/ic_launcher_background" />\n    <foreground android:drawable="@mipmap/ic_launcher_foreground" />\n    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />\n</adaptive-icon>\n', 'mipmap-anydpi-v26', n+'.xml')
    for file in glob.glob(res('*', 'splash.png')):
        page = splash['dark' if 'night' in os.path.basename(os.path.dirname(file)) else 'light']; w, h = Image.open(file).size
        cut = page.resize((max(w, h),)*2, Image.LANCZOS); x, y = (cut.width-w)//2, (cut.height-h)//2; cut.crop((x, y, x+w, y+h)).save(file, optimize=True)

if __name__ == '__main__':
    LAYER_IDS = ids_of_layers(); LIT = ('Glow', 'Lamps lit')
    app, android, tab = (draw(n) for n in range(3))
    front = draw(1, LIT); splash = {}
    for theme, fork in (('dark', front), ('light', draw(1, ('Lamps lit',), LIGHT))):
        splash[theme] = Image.new('RGB', (2732, 2732), BODY[theme]); splash[theme].paste(fork, ((2732-S)//2,)*2, fork)
    for_android(app, draw(1, ('Panel', 'Lamps off')).convert('RGB'), front, splash)
    # The web app: a tile as it is, and one for phones that cut it into their own shape (they keep the middle 80%)
    out = at('public', 'assets', 'icons'); os.makedirs(out, exist_ok=True)
    for size in (48, 72, 96, 128, 192, 256, 512): small(rounded(tab if size < 96 else app), size).save(os.path.join(out, f'icon-{size}.webp'), quality=90, method=6)
    edge = round((S-S*2/3/.8)/2); field = android.crop((edge, edge, S-edge, S-edge)).convert('RGB')
    for size in (192, 512): small(field, size).save(os.path.join(out, f'maskable-{size}.webp'), quality=90, method=6)
    small(app, 180).convert('RGB').save(at('public', 'apple-touch-icon.png'), optimize=True)
    tile = rounded(tab); small(tile, 48).save(at('public', 'favicon.ico'), sizes=[(16, 16), (32, 32), (48, 48)], append_images=[sixteen(), small(tile, 32)])
    open(at('public', 'favicon.svg'), 'w', encoding='utf-8', newline='\n').write(tab_svg())
