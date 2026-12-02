"""Slice Pixel Crawler static sheets into sprite rectangles (connected components).
Writes client/src/game/atlas.json and labeled previews to a preview dir (arg 1)."""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
ROOT = os.path.join(os.path.dirname(__file__), '..', 'client', 'public', 'assets', 'pixel-crawler')
OUT = os.path.join(os.path.dirname(__file__), '..', 'client', 'src', 'game', 'atlas.json')
PREV = sys.argv[1] if len(sys.argv) > 1 else None
SHEETS = {
  'wall':  'Environment/Structures/Buildings/Walls.png',
  'roof':  'Environment/Structures/Buildings/Roofs.png',
  'bprop': 'Environment/Structures/Buildings/Props.png',
  'bshad': 'Environment/Structures/Buildings/Shadows.png',
  'veg':   'Environment/Props/Static/Vegetation.png',
  'rock':  'Environment/Props/Static/Rocks.png',
  'farm':  'Environment/Props/Static/Farm.png',
  'furn':  'Environment/Props/Static/Furniture.png',
  'res':   'Environment/Props/Static/Resources.png',
  'tool':  'Environment/Props/Static/Tools.png',
  'eso':   'Environment/Props/Static/Esoteric.png',
  'dprop': 'Environment/Props/Static/Dungeon_Props.png',
  'shad':  'Environment/Props/Static/Shadows.png',
  'wbench':'Environment/Structures/Stations/Workbench/Workbench.png',
  'anvil': 'Environment/Structures/Stations/Anvil/Anvil.png',
  'furnace':'Environment/Structures/Stations/Furnace/Furnace.png',
  'bonfire':'Environment/Structures/Stations/Bonfire/Bonfire.png',
  't1s3':'Environment/Props/Static/Trees/Model_01/Size_03.png','t1s4':'Environment/Props/Static/Trees/Model_01/Size_04.png','t1s5':'Environment/Props/Static/Trees/Model_01/Size_05.png',
  't2s4':'Environment/Props/Static/Trees/Model_02/Size_04.png','t2s5':'Environment/Props/Static/Trees/Model_02/Size_05.png','t3s4':'Environment/Props/Static/Trees/Model_03/Size_04.png',
}
atlas = {}
for key, rel in SHEETS.items():
    im = Image.open(os.path.join(ROOT, rel)).convert('RGBA')
    a = np.array(im)[:, :, 3] > 0
    lab, n = ndimage.label(ndimage.binary_dilation(a, iterations=2))
    boxes = []
    for i, sl in enumerate(ndimage.find_objects(lab)):
        ys, xs = sl
        sub = a[sl] & (lab[sl] == i + 1)
        if sub.sum() < 12: continue
        yy, xx = np.where(sub)
        x0, x1, y0, y1 = xs.start + xx.min(), xs.start + xx.max() + 1, ys.start + yy.min(), ys.start + yy.max() + 1
        boxes.append([int(x0), int(y0), int(x1 - x0), int(y1 - y0)])
    boxes.sort(key=lambda b: (b[1] // 8, b[0]))
    atlas[key] = {'src': 'Environment/' + rel.split('Environment/')[1], 'size': list(im.size), 'boxes': boxes}
    if PREV:
        bg = Image.new('RGBA', im.size, (90, 60, 110, 255)); bg.alpha_composite(im)
        sc = 3 if im.width <= 450 else 2
        bg = bg.resize((im.width * sc, im.height * sc), Image.NEAREST); d = ImageDraw.Draw(bg)
        for i, (x, y, w, h) in enumerate(boxes):
            d.rectangle([x * sc, y * sc, (x + w) * sc, (y + h) * sc], outline=(255, 255, 0, 255))
            d.text((x * sc + 1, y * sc + 1), str(i), fill=(255, 255, 255, 255))
        bg.save(os.path.join(PREV, f'atlas_{key}.png'))
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump(atlas, open(OUT, 'w'))
print({k: len(v['boxes']) for k, v in atlas.items()})
