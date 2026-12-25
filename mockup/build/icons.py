"""The icons: drawn with the panel's own round lamps. One lamp and one pitch for all: a small icon has fewer lamps, never smaller ones.
Everything you press that has a picture is one of these, lit on a lamp key. Arrows, checks and other signs inside a line of text are smooth marks (build.py)"""
PITCH, LAMP = 3, 2.6
def _g(s): return {(x, y) for y, r in enumerate(s.split('/')) for x, c in enumerate(r) if c == '#'}
ICON = {k: _g(v) for k, v in {
    'close':    '##...##/###.###/.#####./..###../.#####./###.###/##...##',
    'plus':     '..##../..##../######/######/..##../..##..',
    'minus':    '######/######',
    'settings': '.#..#..#./.#..#..#./.#.###.#./.#.###.#./.#..#..#./###.#.###/###.#.###/.#..#..#./.#..#..#.',
    'speaker':  '...##..../..###..#./#####...#/#####.#.#/#####.#.#/#####...#/..###..#./...##....',
    'edit':     '......##./.....####/....#.###/...###.#./..#####../.#####.../#.###..../##.#...../###......',
    'delete':   '...###.../#########/........./.#######./.##.#.##./.##.#.##./.##.#.##./.##.#.##./.#######.',
    'share':    '....#..../...###.../..#####../....#..../##..#..##/##..#..##/##.....##/#########/#########',
    'lock':     '..###../.#...#./.#...#./#######/#######/###.###/#######/#######',
    'stop':     '#######/#######/#######/#######/#######/#######/#######',
    # The three views of the panel, as small pictures
    'needle':   '.......#......./.......#......./.......#......./#..#...#...#..#/#..#...#...#..#/.......#......./.......#.......',
    'strobe':   '###...###...###/###...###...###/.............../##.##.##.##.##./.............../#.#.#.#.#.#.#.#/#.#.#.#.#.#.#.#',
    'graph':    '.##............/#..#.........../....#........../.....##......../.......##....../.........######/#.#.#.#.#.#.#.#',
}.items()}
def size(k): g = ICON[k]; return max(x for x, y in g)+1, max(y for x, y in g)+1
# The app's icon: the tuning fork and its sound. Drawn in VectorCraft by appicon.py
APP = 17
FORK = {(x+5, y+2) for x, y in _g('##...##/##...##/##...##/##...##/##...##/##...##/##...##/#######/.#####./..###../..###../..###../..###..')}
SOUND = {(x, y) for q, h in ((3, (5, 6)), (1, (4, 5, 6, 7))) for y in h for x in (q, 16-q)}
SMALL_APP = 9                  # the browser tab: fewer lamps, never smaller ones
SMALL_FORK = {(x+2, y) for x, y in _g('#...#/#...#/#...#/#...#/#####/..#../..#../..#../..#..')}
SMALL_SOUND = {(x, y) for x in (0, 8) for y in (1, 2)}
