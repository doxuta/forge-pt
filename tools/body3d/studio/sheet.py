"""Cuts tall page captures into phone-height tiles and lays them side by side.

Usage: python sheet.py <out.png> <tile_width_px> <in.png>[:first_tile[:last_tile]] ...
"""
import sys
from PIL import Image

out, tile_w = sys.argv[1], int(sys.argv[2])
tiles = []
for spec in sys.argv[3:]:
    parts = spec.split(":")
    im = Image.open(parts[0]).convert("RGB")
    th = round(im.width * 956 / 440)  # one phone screen of the capture
    n = max(1, -(-im.height // th))
    first = int(parts[1]) if len(parts) > 1 else 0
    last = int(parts[2]) if len(parts) > 2 else n - 1
    for i in range(first, min(last, n - 1) + 1):
        box = (0, i * th, im.width, min(im.height, (i + 1) * th))
        t = Image.new("RGB", (im.width, th), (128, 128, 128))
        t.paste(im.crop(box), (0, 0))
        tiles.append(t.resize((tile_w, round(th * tile_w / im.width)), Image.LANCZOS))
gap = 12
sheet = Image.new("RGB", (len(tiles) * tile_w + (len(tiles) - 1) * gap, tiles[0].height), (255, 0, 255))
for i, t in enumerate(tiles):
    sheet.paste(t, (i * (tile_w + gap), 0))
sheet.save(out)
print(out, sheet.size, len(tiles), "tiles")
