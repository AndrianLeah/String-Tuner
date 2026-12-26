"""The signs that Onest lacks, ♯ and ♭, drawn to its height and weight: src/assets/fonts/signs.woff2.

    python scripts/fonts/signs.py        (needs fonttools and brotli)
"""
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

OUT = Path(__file__).parents[2] / 'src/assets/fonts/signs.woff2'
STEM = 74


def polygon(pen, points):
    pen.moveTo(points[0])
    for point in points[1:]:
        pen.lineTo(point)
    pen.closePath()


def sharp():
    pen = TTGlyphPen(None)
    for x, y in ((150, -60), (346, -20)):
        polygon(pen, [(x, y), (x, y + 750), (x + STEM, y + 750), (x + STEM, y)])
    for y in (150, 408):
        polygon(pen, [(50, y), (50, y + 96), (520, y + 166), (520, y + 70)])
    return pen.glyph(), 570


def flat():
    pen = TTGlyphPen(None)
    pen.moveTo((80, 0))
    pen.lineTo((80, 770))
    pen.lineTo((80 + STEM, 770))
    pen.lineTo((80 + STEM, 405))
    pen.qCurveTo((210, 460), (290, 460))
    pen.qCurveTo((430, 460), (430, 335))
    pen.qCurveTo((430, 190), (80, 0))
    pen.closePath()
    pen.moveTo((80 + STEM, 130))  # the hole goes the other way round
    pen.qCurveTo((346, 250), (346, 330))
    pen.qCurveTo((346, 384), (280, 384))
    pen.qCurveTo((210, 384), (80 + STEM, 318))
    pen.closePath()
    return pen.glyph(), 470


signs = {'sharp': sharp(), 'flat': flat(), '.notdef': (TTGlyphPen(None).glyph(), 500)}
order = ['.notdef', 'sharp', 'flat']
font = FontBuilder(1000, isTTF=True)
font.setupGlyphOrder(order)
font.setupCharacterMap({0x266F: 'sharp', 0x266D: 'flat'})
font.setupGlyf({name: signs[name][0] for name in order})
glyphs = font.font['glyf']
font.setupHorizontalMetrics({name: (signs[name][1], getattr(glyphs[name], 'xMin', 0)) for name in order})
font.setupHorizontalHeader(ascent=970, descent=-305)  # Onest's, so that lines keep their height
font.setupNameTable({'familyName': 'String Tuner Signs', 'styleName': 'Regular'})
font.setupOS2(sTypoAscender=970, sTypoDescender=-305, usWinAscent=970, usWinDescent=305)
font.setupPost()
font.font.flavor = 'woff2'
font.save(OUT)
print(OUT.name, OUT.stat().st_size, 'bytes')
