"""Draws the sample frame and the two sample deliveries (needs Pillow).

The frame stands for the approved reference; `render-first` is the stalled render
(tiles 1-6) and `render-retry` the retry (tiles 3-8, with tile 5 sampled
differently). Run from anywhere: python web/scripts/make-sample.py
"""
import hashlib, json, math, random, struct
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

W, H, COLS, ROWS = 960, 720, 4, 3
OUT = Path(__file__).resolve().parents[1] / "public" / "sample"


def lerp(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def frame():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    horizon = 450
    for y in range(horizon):
        t = y / horizon
        colour = lerp((28, 30, 74), (193, 82, 110), t / 0.65) if t < 0.65 else lerp((193, 82, 110), (255, 184, 108), (t - 0.65) / 0.35)
        d.line([(0, y), (W, y)], fill=colour)
    rnd = random.Random(7)
    for _ in range(170):
        x, y = rnd.randrange(W), rnd.randrange(230)
        d.ellipse([x, y, x + 1.6, y + 1.6], fill=lerp((255, 255, 255), (90, 80, 130), y / 230))
    glow = Image.new("L", (W, H), 0)
    ImageDraw.Draw(glow).ellipse([250, 250, 530, 530], fill=150)
    img.paste((255, 214, 140), mask=glow.filter(ImageFilter.GaussianBlur(45)))
    d = ImageDraw.Draw(img)
    d.ellipse([325, 325, 455, 455], fill=(255, 233, 180))
    for base, colour, seed, height in ((430, (92, 52, 102), 3, 120), (455, (55, 36, 80), 11, 90)):
        rnd = random.Random(seed)
        points = [(0, horizon)]
        for x in range(0, W + 80, 80):
            points.append((x, base - rnd.randrange(10, height)))
        points += [(W, horizon)]
        d.polygon(points, fill=colour)
    for y in range(horizon, H):
        t = (y - horizon) / (H - horizon)
        d.line([(0, y), (W, y)], fill=lerp((126, 66, 104), (14, 18, 46), t))
    rnd = random.Random(5)
    for _ in range(420):
        y = rnd.randrange(horizon + 4, H)
        spread = 30 + (y - horizon) * 0.55
        x = 390 + rnd.gauss(0, spread / 2) if rnd.random() < 0.55 else rnd.randrange(W)
        near = max(0, 1 - abs(x - 390) / (spread * 1.6))
        length = 8 + rnd.randrange(34)
        d.line([(x, y), (x + length, y)], fill=lerp((96, 74, 128), (255, 205, 130), near), width=2)
    # headland and lighthouse
    d.polygon([(560, H), (640, 560), (720, 505), (800, 520), (880, 470), (W, 455), (W, H)], fill=(16, 14, 32))
    d.polygon([(742, 512), (756, 250), (798, 250), (812, 512)], fill=(232, 224, 214))
    for y0 in (300, 390):
        d.polygon([(754 - (y0 - 250) * 0.05, y0), (800 + (y0 - 250) * 0.05, y0), (803 + (y0 - 250) * 0.05, y0 + 45), (751 - (y0 - 250) * 0.05, y0 + 45)], fill=(178, 58, 68))
    d.rectangle([750, 238, 804, 250], fill=(30, 24, 44))
    d.rectangle([760, 206, 794, 238], fill=(255, 224, 130))
    d.polygon([(752, 206), (777, 178), (802, 206)], fill=(30, 24, 44))
    beam = Image.new("L", (W, H), 0)
    ImageDraw.Draw(beam).polygon([(760, 214), (430, 110), (430, 250), (760, 230)], fill=80)
    img.paste((255, 236, 170), mask=beam.filter(ImageFilter.GaussianBlur(9)))
    return img.convert("RGBA")


def resampled(img, box):
    """The same tile rendered again with other samples: visibly grainier."""
    rnd = random.Random(99)
    tile = img.crop(box)
    px = tile.load()
    for y in range(tile.height):
        for x in range(tile.width):
            r, g, b, a = px[x, y]
            n = rnd.randrange(-14, 15)
            px[x, y] = (max(0, min(255, r + n)), max(0, min(255, g + n)), max(0, min(255, b + n)), a)
    return tile


def box(tile):
    col, row = (tile - 1) % COLS, (tile - 1) // COLS
    return (col * W // COLS, row * H // ROWS, (col + 1) * W // COLS, (row + 1) * H // ROWS)


def tile_hash(tile):
    data = bytearray(tile.tobytes())
    for i in range(3, len(data), 4):
        if data[i] == 0:
            data[i - 3 : i + 1] = bytes(4)
    return hashlib.sha256(struct.pack(">II", tile.width, tile.height) + data).hexdigest()


def delivery(source, tiles, name, again=()):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for t in tiles:
        img.paste(resampled(source, box(t)) if t in again else source.crop(box(t)), box(t))
    img.save(OUT / name, optimize=True)
    return [{"tile": t, "hash": tile_hash(img.crop(box(t)))} for t in tiles]


OUT.mkdir(parents=True, exist_ok=True)
reference = frame()
reference.save(OUT / "frame.png", optimize=True)
deliveries = {
    "frame": hashlib.sha256((OUT / "frame.png").read_bytes()).hexdigest(),
    "first": delivery(reference, range(1, 7), "render-first.png"),
    "retry": delivery(reference, range(3, 9), "render-retry.png", again=(5,)),
}
(OUT / "deliveries.json").write_text(json.dumps(deliveries, indent=1) + "\n", newline="\n")
print("wrote", OUT)
