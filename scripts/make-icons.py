"""Draws the barbell app icon with the standard library only. Run: python3 scripts/make-icons.py"""
import struct, zlib, pathlib
BG, FG, AC = (16, 20, 19), (236, 238, 234), (95, 211, 165)
# x0, y0, x1, y1 in a 0-100 square, inside the maskable safe zone
RECTS = [(16, 47, 84, 53, FG), (26, 28, 34, 72, AC), (66, 28, 74, 72, AC),
         (19, 36, 24.5, 64, FG), (75.5, 36, 81, 64, FG)]
def png(size):
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            px, py, c = (x + .5) * 100 / size, (y + .5) * 100 / size, BG
            for a, b, d, e, col in RECTS:
                if a <= px <= d and b <= py <= e: c = col
            row += bytes(c)
        rows.append(bytes(row))
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(b''.join(rows), 9)) + chunk(b'IEND', b''))
out = pathlib.Path(__file__).parent.parent / 'public'
for name, s in [('icon-192', 192), ('icon-512', 512), ('apple-touch-icon', 180)]:
    (out / f'{name}.png').write_bytes(png(s))
