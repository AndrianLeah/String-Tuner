"""What the app's lamp panel must show, lamp for lamp: src/panel/panel.fixture.json, checked by src/panel/scenes.test.ts.
Run again after changing panel.py:  python mockup/build/fixture.py"""
import json, os
from panel import N, ROWS, panel
TRACE = [-28, -28, -27, -27, -26, -24, -22, -20, -18, -17, -15, -14, -12, -10, -9, -8, -6, -5, -4, -4, -3, -2, -1, -1, 0, 1, 1, 2, 1, 1, 1]
A2, D3 = dict(note='A', octave='2'), dict(note='D', octave='3')
# name: (the app's state, how the drawing makes it)
STATES = {
    'rest': (dict(scene='rest'), dict(rest=True)),
    'asking': (dict(scene='asking'), dict(level=0)),
    'level 0.6': (dict(scene='level', level=.6, phase=.6), dict(level=.6, phase=.6)),
    'A2 -28': (dict(scene='tune', **A2, cents=-28, phase=.15), dict(**A2, cents=-28, phase=.15)),
    'A2 -9, fading': (dict(scene='tune', **A2, cents=-9, clarity=.4, phase=.2), dict(**A2, cents=-9, clarity=.4, phase=.2)),
    'D3 +22': (dict(scene='tune', **D3, cents=22, phase=.2), dict(**D3, cents=22, phase=.2)),
    'D3 locked, not plucked': (dict(scene='tune', **D3), D3),
    'A2 in tune, held 0.6': (dict(scene='tune', **A2, cents=1, inTune=True, hold=.6), dict(**A2, cents=1, ok=True, hold=.6)),
    'A2 confirmed': (dict(scene='tune', **A2, cents=1, inTune=True, hold=1), dict(**A2, cents=1, ok=True, hold=1)),
    'F#1': (dict(scene='tune', note='F', sign='♯', octave='1', cents=0, inTune=True, hold=.5), dict(note='F', sharp=True, octave='1', cents=0, ok=True, hold=.5)),
    'Eb2 -15': (dict(scene='tune', note='E', sign='♭', octave='2', cents=-15, phase=.2), dict(note='E', flat=True, octave='2', cents=-15, phase=.2)),
    'B0': (dict(scene='tune', note='B', octave='0', cents=-60), dict(note='B', octave='0', cents=-60)),
    'Sol3 -28': (dict(scene='tune', note='G', names='solfege', octave='3', cents=-28, phase=.15), dict(note='G', name='Sol', octave='3', cents=-28, phase=.15)),
    'strobe -4.2': (dict(scene='tune', **A2, view='strobe', cents=-4.2, phase=.12), dict(**A2, view='strobe', phase=.12)),
    'strobe in tune': (dict(scene='tune', **A2, view='strobe', cents=1, inTune=True, hold=.6), dict(**A2, view='strobe', ok=True, hold=.6)),
    'strobe, Sol#6': (dict(scene='tune', note='G', names='solfege', sign='♯', octave='6', view='strobe', cents=9, phase=.3), dict(note='G', name='Sol', sharp=True, octave='6', view='strobe', phase=.3)),
    'graph': (dict(scene='tune', **A2, view='graph', cents=1, inTune=True, trace=TRACE), dict(**A2, view='graph', ok=True, trace=TRACE)),
    'graph, Mib4': (dict(scene='tune', note='E', names='solfege', sign='♭', octave='4', view='graph', cents=12, trace=[31, 22, 12]), dict(note='E', name='Mi', flat=True, octave='4', view='graph', trace=[31, 22, 12])),
    'playing E2': (dict(scene='tone', note='E', octave='2'), dict(note='E', octave='2', tone_wave=True)),
    'done': (dict(scene='done'), dict(icon='check', cents=0, ok=True, hold=1)),
    'blocked': (dict(scene='blocked'), dict(icon='mic')),
}
LETTERS = dict(ink='abcdefgh', off='ijklmnop', ok='qrstuvwx')
def show(lit):
    """50 strings of 37 characters: ' ' is off, one letter for each tone and eighth of brightness"""
    def lamp(c, r):
        t, b = lit.get((c, r), ('ink', 0)); level = round(b*8)
        return LETTERS[t][level-1] if level else ' '
    return [''.join(lamp(c, r) for c in range(N)) for r in range(ROWS)]
out = []
for name, (state, drawing) in STATES.items():
    phase = state.pop('phase', 0)
    if 'octave' in state: state['octave'] = int(state['octave'])
    out.append(dict(name=name, phase=phase, state=state, lamps=show(panel(**drawing))))
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/panel/panel.fixture.json')
os.makedirs(os.path.dirname(path), exist_ok=True)
with open(path, 'w', encoding='utf-8', newline='\n') as f: json.dump(out, f, ensure_ascii=False, indent='\t'); f.write('\n')
