"""Lossless WOFF2 copies of the four active, bundled OFL typefaces."""
from pathlib import Path
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1] / 'public/fonts/type-study'
for name in ('barlow-0', 'barlow-1', 'barlow-2', 'barlowcondensed-0'):
    original = TTFont(root / (name + '.ttf'))
    original.flavor = 'woff2'
    target = root / (name + '.woff2')
    original.save(target)
    restored = TTFont(target)
    assert original.getBestCmap() == restored.getBestCmap()
    assert original.getGlyphOrder() == restored.getGlyphOrder()
    for table, fields in [('head', ['unitsPerEm']), ('hhea', ['ascent', 'descent', 'lineGap']), ('OS/2', ['usWeightClass', 'sxHeight', 'sCapHeight'])]:
        for field in fields:
            assert getattr(original[table], field) == getattr(restored[table], field)
    print(name, target.stat().st_size, 'bytes; characters, glyph order, weights and metrics preserved')
