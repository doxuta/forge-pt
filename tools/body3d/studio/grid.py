"""Lays pictures out as a labelled grid (a contact sheet), each scaled to one cell width.

Usage: python grid.py <out.png> <cell_width_px> <columns> <in.png> ...
"""
import os
import sys

from PIL import Image, ImageDraw

out, cell_w, cols = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
cells = []
for path in sys.argv[4:]:
    im = Image.open(path).convert("RGB")
    im = im.resize((cell_w, round(im.height * cell_w / im.width)), Image.LANCZOS)
    ImageDraw.Draw(im).text((6, 4), os.path.splitext(os.path.basename(path))[0], fill=(255, 255, 0))
    cells.append(im)
gap = 6
cell_h = max(c.height for c in cells)
rows = -(-len(cells) // cols)
sheet = Image.new("RGB", (cols * cell_w + (cols - 1) * gap, rows * cell_h + (rows - 1) * gap), (40, 40, 40))
for i, c in enumerate(cells):
    sheet.paste(c, ((i % cols) * (cell_w + gap), (i // cols) * (cell_h + gap)))
sheet.save(out)
print(out, sheet.size, len(cells), "cells")
