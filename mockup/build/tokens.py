"""Tokens of the String Tuner design: writes tokens.json for figcraft-cli run."""
import json
THEME = {  # name: (dark, light)
    'surface/body': ('#1C1F21', '#DFE2E0'), 'surface/panel': ('#0D0F10', '#F4F6F4'), 'surface/sheet': ('#24282B', '#F4F6F4'),
    'surface/control': ('#2F3437', '#CBD0CD'), 'surface/field': ('#171A1C', '#E3E7E4'), 'surface/separator': ('#363C40', '#D0D5D2'),
    'surface/scrim': ('#000000A6', '#15191A73'),
    'text/primary': ('#F6F3EA', '#15191A'), 'text/secondary': ('#A3A9AE', '#525A58'), 'text/inverse': ('#15181A', '#F4F6F4'),
    'state/off': ('#FF6F51', '#BE2F10'), 'state/ok': ('#4FE394', '#05703B'), 'state/focus': ('#8AB4FF', '#1F5FD6'),
    'lamp/unlit': ('#1F2325', '#E1E5E2'), 'lamp/key': ('#3D4549', '#BAC1BD'), 'lamp/ink': ('#F6F3EA', '#15191A'), 'lamp/off': ('#FF6242', '#D93A17'), 'lamp/ok': ('#4FE394', '#078A4A'),
    'glow/ink': ('#F6F3EA2E', '#FFFFFF00'), 'glow/off': ('#FF624280', '#FFFFFF00'), 'glow/ok': ('#4FE39480', '#FFFFFF00'),
}
LEVELS = 8       # how many brightness steps a lamp has in the drawings
INK = {'Primary': 'text/primary', 'Secondary': 'text/secondary', 'Inverse': 'text/inverse', 'Off': 'state/off', 'OK': 'state/ok'}
IDS = {}         # variable name -> id: FigCraft numbers them in the order they are made
def _ids():
    n = 0
    for k in THEME: n += 1; IDS[k] = f'VariableID:{n}'
    for t in ('ink', 'off', 'ok'):
        for i in range(1, LEVELS): n += 1; IDS[f'lamp/{t}-{i}'] = f'VariableID:{n}'
    for c, vs in SCALE.items():
        for k in vs: n += 1; IDS[f'{c.lower()}/{k}'] = f'VariableID:{n}'
    IDS['ink/icon'] = f'VariableID:{n+1}'
SCALE = {'Space': {'1': 4, '2': 8, '3': 12, '4': 16, '5': 20, '6': 24, '8': 32, '10': 40}, 'Radius': {'segment': 12, 'control': 16, 'row': 16, 'sheet': 32, 'panel': 32, 'full': 1000},
         'Size': {'hit': 48, 'key': 48, 'button': 56, 'control': 56, 'main': 64, 'lamp-pitch': 9.6, 'lamp-unlit': 6.6, 'lamp-lit': 7.8, 'icon-pitch': 3, 'icon-lamp': 2.6},
         'Motion': {'lamp-on': 40, 'lamp-off': 160, 'quick': 120, 'base': 200, 'slow': 320, 'wave': 900}}
_ids()
def lum(h):
    f = lambda v: v/12.92 if v <= .03928 else ((v+.055)/1.055)**2.4
    r, g, b = (f(int(h[i:i+2], 16)/255) for i in (1, 3, 5)); return .2126*r+.7152*g+.0722*b
def contrast(a, b): x, y = sorted((lum(a), lum(b))); return (y+.05)/(x+.05)
if __name__ == '__main__':
    s = [dict(command='variable.createCollection', params=dict(name='Theme', modes=['Dark', 'Light']))]
    s += [dict(command='variable.create', params=dict(collection='Theme', name=n, type='color', values=dict(Dark=d, Light=l))) for n, (d, l) in THEME.items()]
    for t in ('ink', 'off', 'ok'):
        for i in range(1, LEVELS):
            m = dict(mix={'from': dict(variable=IDS['lamp/unlit']), 'to': dict(variable=IDS[f'lamp/{t}']), 't': i/LEVELS})
            s.append(dict(command='variable.create', params=dict(collection='Theme', name=f'lamp/{t}-{i}', type='color', values=dict(Dark=m, Light=m), description=f'{t} lamp at {i}/{LEVELS} brightness')))
    for c, vs in SCALE.items():
        s.append(dict(command='variable.createCollection', params=dict(name=c))); s += [dict(command='variable.create', params=dict(collection=c, name=f'{c.lower()}/{n}', type='number', value=v)) for n, v in vs.items()]
    s += [dict(command='variable.createCollection', params=dict(name='Ink', modes=list(INK))), dict(command='variable.create', params=dict(collection='Ink', name='ink/icon', type='color', values={m: dict(alias=IDS[v]) for m, v in INK.items()}))]
    json.dump(s, open('tokens.json', 'w'))
    for i, m in enumerate(('dark', 'light')):
        print(m, {f'{a} on {b}': round(contrast(THEME[a][i][:7], THEME[b][i][:7]), 1) for a, b in [('text/primary', 'surface/body'), ('text/secondary', 'surface/body'), ('text/secondary', 'surface/sheet'), ('text/secondary', 'surface/control'), ('text/inverse', 'text/primary'), ('state/off', 'surface/body'), ('state/ok', 'surface/body'), ('state/ok', 'surface/sheet'), ('lamp/ink', 'surface/panel'), ('lamp/off', 'surface/panel'), ('lamp/ok', 'surface/panel'), ('state/focus', 'surface/body')]})
