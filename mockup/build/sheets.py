"""Exports the screens and puts them side by side in a phone body, for the chat."""
import subprocess, sys, os, glob
from PIL import Image, ImageDraw
F = r'C:\Program Files\FigCraft\figcraft-cli.exe'
def export(page, out, scale):
    os.makedirs(out, exist_ok=True); r = subprocess.run([F, 'export', 'build.figcraft', '--page', page, '--out', out, '--scale', str(scale)], capture_output=True, text=True, encoding='utf-8'); return r.stderr[-300:] if r.returncode else ''
def shots(page, out, names, scale):
    """Only these frames, two at a time: much quicker than the whole page"""
    from concurrent.futures import ThreadPoolExecutor
    os.makedirs(out, exist_ok=True)
    def one(n):
        r = subprocess.run([F, 'export', 'build.figcraft', '--page', page, '--node', n, '--out', f'{out}/{n}.png', '--scale', str(scale)], capture_output=True, text=True, encoding='utf-8')
        if r.returncode: raise SystemExit(f'{page}, {n}: {r.stderr[-300:]}')
        return f'{out}/{n}.png'
    with ThreadPoolExecutor(2) as ex: return list(ex.map(one, names))
def sheet(files, out, s=1, bg='#CFD3D1', cols=None, radius=48):
    ims = [Image.open(f).convert('RGB') for f in files]; cols = cols or len(ims); b, g = round(9*s), round(28*s); w = max(i.width for i in ims)+2*b; h = max(i.height for i in ims)+2*b; rows = -(-len(ims)//cols)
    o = Image.new('RGB', (cols*w+(cols+1)*g, rows*h+(rows+1)*g), bg)
    for n, i in enumerate(ims):
        x, y = g+(n % cols)*(w+g), g+(n//cols)*(h+g); W, H = i.width+2*b, i.height+2*b; k = 3
        m = Image.new('L', (W*k, H*k), 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, W*k-1, H*k-1], round((radius+9)*s)*k, fill=255); o.paste('#060708', (x, y), m.resize((W, H)))
        m = Image.new('L', (i.width*k, i.height*k), 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, i.width*k-1, i.height*k-1], round(radius*s)*k, fill=255); o.paste(i, (x+b, y+b), m.resize(i.size))
    o.save(out)
