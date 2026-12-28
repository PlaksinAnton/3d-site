"""Draws the seamless materials of the machine: paint, metal, satin, bakelite, wood and its end grain.

    python3 surfaces.py [paint|metal|satin|bakelite|wood|endgrain ...]

Every material is a square that repeats without a visible seam. It gives three pictures in out/tiles/:
  <name>_color   colour, close to white where the model tints it (metal, bakelite)
  <name>_orm     R: uneven pattern that breaks up worn edges, G: roughness, B: metal
  <name>_normal  fine relief
Needs numpy and Pillow.
"""
import sys
from pathlib import Path
from urllib.request import urlretrieve

import numpy as np
from PIL import Image, ImageDraw

SIZE_OF_TILE = 2048
WOOD_SIZE = 3072  # about what the photograph holds
OUT = Path(__file__).parent / 'out' / 'tiles'
OUT.mkdir(parents=True, exist_ok=True)



def set_size(size):
    global SIZE, FX, FY
    SIZE = size
    FY, FX = np.meshgrid(np.fft.fftfreq(SIZE) * SIZE, np.fft.rfftfreq(SIZE) * SIZE, indexing='ij')


def noise(rng, low, high, slope=1.0, stretch=1.0):
    """Seamless noise with details from `low` to `high` waves per tile. stretch > 1 draws it out along x."""
    f = np.hypot(FX * stretch, FY) + 1e-6
    band = np.where((f >= low) & (f <= high), f ** -slope, 0)
    band = band * np.exp(-((f / high) ** 4))
    field = np.fft.irfft2(np.fft.rfft2(rng.standard_normal((SIZE, SIZE))) * band, s=(SIZE, SIZE))
    return (field - field.mean()) / field.std()


def blur(field, radius):
    f2 = (FX ** 2 + FY ** 2) / SIZE ** 2
    return np.fft.irfft2(np.fft.rfft2(field) * np.exp(-2 * (np.pi * radius) ** 2 * f2), s=(SIZE, SIZE))


def step(field, a, b):
    t = np.clip((field - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def warp(field, dx, dy):
    """Moves every pixel by dx, dy pixels, with interpolation, across the seam."""
    y, x = np.mgrid[0:SIZE, 0:SIZE]
    x, y = x + dx, y + dy
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - x0, y - y0
    at = lambda j, i: field[j % SIZE, i % SIZE]
    return (at(y0, x0) * (1 - fx) + at(y0, x0 + 1) * fx) * (1 - fy) + (at(y0 + 1, x0) * (1 - fx) + at(y0 + 1, x0 + 1) * fx) * fy


def strokes(rng, count, length, width, angle=None, spread=np.pi):
    """Scratches: slightly bent lines that fade towards their ends. 0 to 1."""
    total = np.zeros((SIZE, SIZE), np.float32)
    layers = 6
    for layer in range(layers):
        sheet = Image.new('L', (SIZE, SIZE), 0)
        draw = ImageDraw.Draw(sheet)
        for _ in range(count // layers):
            x, y = rng.random(2) * SIZE
            a = rng.random() * 2 * np.pi if angle is None else angle + rng.normal() * spread
            size, bend = length * rng.lognormal(0, 0.6), rng.normal() * 0.15
            points = []
            for t in np.linspace(0, 1, 9):
                points.append((x, y))
                x, y, a = x + np.cos(a) * size / 8, y + np.sin(a) * size / 8, a + bend / 8
            shade = int(255 * rng.uniform(0.25, 1))
            for ox in (-SIZE, 0, SIZE):
                for oy in (-SIZE, 0, SIZE):
                    draw.line([(px + ox, py + oy) for px, py in points], fill=shade, width=width)
        total = np.maximum(total, np.asarray(sheet, np.float32) / 255)
    return np.clip(blur(total, 0.55), 0, 1)


def normal_map(height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    length = np.sqrt(dx ** 2 + dy ** 2 + 1)
    return np.stack([-dx / length, dy / length, 1 / length], -1) * 0.5 + 0.5  # green points up, as in glTF


def srgb(linear):
    linear = np.clip(linear, 0, 1)
    return np.where(linear <= 0.0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - 0.055)


def save(name, color, pattern, rough, metal, height, strength):
    color = np.broadcast_to(color[..., None] if color.ndim == 2 else color, (SIZE, SIZE, 3))
    orm = np.stack([np.broadcast_to(np.asarray(v, float), (SIZE, SIZE)) for v in (pattern, rough, metal)], -1)
    for kind, picture in (('color', srgb(color)), ('orm', orm), ('normal', normal_map(height, strength))):
        Image.fromarray((np.clip(picture, 0, 1) * 255 + 0.5).astype(np.uint8)).save(OUT / f'{name}_{kind}.png', compress_level=1)
    print(name)


def paint():
    """Black wrinkle finish as on the covers of the real machine: a skin of small folds, worn smooth in places. Tile: 100 mm."""
    rng = np.random.default_rng(3)
    grain = noise(rng, 90, 420, 0.6)
    folds = np.abs(noise(rng, 45, 130, 0.2))  # narrow valleys between round humps
    folds = np.minimum(folds, 1.4)
    cloud, hands = noise(rng, 1, 9, 1.2), noise(rng, 2, 30, 1.5, 1.6)
    fine, deep = strokes(rng, 160, 220, 1), strokes(rng, 16, 300, 2)
    height = folds * 2.6 + grain * 0.35 - deep * 2.5 - fine * 0.6
    color = 0.0165 * np.exp(cloud * 0.05 + hands * 0.03 + grain * 0.06) * (0.72 + 0.34 * folds)
    color = color + fine * 0.006 + deep * 0.030
    tone = np.stack([color, color, color * 0.985], -1)
    rough = 0.56 - folds * 0.07 + hands * 0.02 + grain * 0.02 + fine * 0.05
    save('paint', tone, 0.5 + 0.2 * noise(rng, 8, 300, 0.9), np.clip(rough, 0.3, 0.8), 0, height, 0.10)


def metal():
    """Nickel, steel or brass, tinted by the model: polishing lines, handling scratches, a few small pits.
    Dull patches stay faint: strong ones look like zinc coating. Tile: 40 mm."""
    rng = np.random.default_rng(5)
    lines = noise(rng, 60, 900, 0.35, 28)
    cross = noise(rng, 40, 700, 0.4, 5)
    cloud, patches = noise(rng, 1, 10, 1.3), noise(rng, 4, 80, 1.3)
    fine, deep = strokes(rng, 420, 200, 1), strokes(rng, 30, 160, 2)
    pits = step(noise(rng, 90, 420, 0.4), 3.4, 4.1)
    dull = step(patches + cloud * 0.6, 0.5, 2.4)
    color = 0.90 * np.exp(cloud * 0.03 + lines * 0.02) * (1 - dull * 0.03) * (1 - pits * 0.4)
    tone = np.stack([color, color * (1 - dull * 0.03), color * (1 - dull * 0.09)], -1)
    rough = 0.29 + dull * 0.03 + lines * 0.034 + cross * 0.018 + fine * 0.10 + pits * 0.3 + cloud * 0.012
    height = lines * 0.35 + cross * 0.2 - fine * 0.7 - deep * 2.2 - pits * 2.0 + patches * 0.1
    save('metal', tone, 0.5 + 0.2 * noise(rng, 6, 200, 0.9), np.clip(rough, 0.14, 0.8), 1, height, 0.075)


def satin():
    """Nickel silver and aluminium turned on a lathe: fine lines around the axis, hair scratches from handling
    along them, a few pinpricks of corrosion. No clouds or stains: they read as mould, not as metal. Tile: 40 mm."""
    rng = np.random.default_rng(12)
    lines, broad = noise(rng, 120, 1000, 0.2, 60), noise(rng, 12, 120, 0.6, 40)
    around = strokes(rng, 240, 260, 1, angle=0, spread=0.10)
    across = strokes(rng, 60, 70, 1)
    pits = step(noise(rng, 160, 520, 0.3), 3.8, 4.4)
    color = 0.92 * np.exp(lines * 0.016 + broad * 0.010) * (1 - pits * 0.6) + around * 0.03
    tone = np.stack([color, color * (1 - pits * 0.05), color * (1 - pits * 0.15)], -1)
    rough = 0.37 + lines * 0.03 + broad * 0.012 + around * 0.08 + across * 0.05 + pits * 0.3
    height = lines * 0.5 + broad * 0.25 - around * 1.1 - across * 0.7 - pits * 2.5
    save('satin', tone, 0.5 + 0.2 * noise(rng, 6, 200, 0.9), np.clip(rough, 0.25, 0.7), 0.95, height, 0.06)


def bakelite():
    """Pressed resin, tinted by the model: a hint of flow, handling marks, dust. Tile: 50 mm."""
    rng = np.random.default_rng(8)
    flow = noise(rng, 2, 60, 1.3, 2.5)
    flow = warp(flow, noise(rng, 1, 6, 1.5) * 60, noise(rng, 1, 6, 1.5) * 60)
    cloud, hands = noise(rng, 1, 8, 1.2), noise(rng, 3, 60, 1.3)
    grain = noise(rng, 120, 700, 0.5)
    fine, deep = strokes(rng, 520, 200, 1), strokes(rng, 22, 210, 2)
    specks = step(noise(rng, 80, 500, 0.3), 3.0, 3.8)
    color = 0.78 * np.exp(flow * 0.09 + grain * 0.04) + fine * 0.22 + deep * 0.5 + specks * 0.4
    rough = 0.36 + hands * 0.045 + cloud * 0.03 + fine * 0.13 + deep * 0.2 + grain * 0.015 + specks * 0.3
    height = grain * 0.22 + hands * 0.5 - fine * 0.7 - deep * 2.4 + specks * 1.5
    save('bakelite', np.clip(color, 0, 1), 0.5 + 0.2 * noise(rng, 8, 200, 0.9), np.clip(rough, 0.2, 0.8), 0, height, 0.07)


PHOTO = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/16k/oak_veneer_01/oak_veneer_01_diff_16k.jpg'


def photo(left, top, size):
    """A square of a photograph of real oak (Poly Haven, CC0), made seamless: its rims fade into each other."""
    file = OUT.parent / 'oak.jpg'
    if not file.exists():
        urlretrieve(PHOTO, file)  # 116 MB, once
    rim = size // 9
    Image.MAX_IMAGE_PIXELS = None
    # The grain of the photograph runs upwards; here it runs along x.
    cut = Image.open(file).crop((left, top, left + size + rim, top + size + rim)).rotate(90)
    cut = np.asarray(cut, np.float32) / 255
    for axis in (0, 1):
        cut = np.moveaxis(cut, axis, 0)
        t = np.linspace(0, 1, rim, dtype=np.float32)[:, None, None]
        t = t * t * (3 - 2 * t)
        cut = np.concatenate([cut[:rim] * t + cut[size:size + rim] * (1 - t), cut[rim:size]])
        cut = np.moveaxis(cut, 0, axis)
    small = Image.fromarray((cut * 255 + 0.5).astype(np.uint8)).resize((SIZE, SIZE), Image.LANCZOS)
    value = np.asarray(small, np.float64) / 255
    return np.where(value <= 0.04045, value / 12.92, ((value + 0.055) / 1.055) ** 2.4)


def wood():
    """Varnished oak from a photograph, the grain along x, darkened by age and handled. Tile: 320 mm."""
    rng = np.random.default_rng(21)
    color = photo(1500, 2500, 2867)
    light = color.mean(-1)
    fine_grain = light / blur(light, 7 * SIZE / 2048) - 1
    fiber, cloud = noise(rng, 120, 1000, 0.35, 40), noise(rng, 1, 7, 1.3, 1.5)
    stain = step(noise(rng, 2, 40, 1.5), 1.6, 3.4)
    fine, deep = strokes(rng, 130, 130, 1), strokes(rng, 18, 150, 2)
    pore = step(-fine_grain, 0.10, 0.34)
    # Old varnish: deeper and redder, with more contrast between the bands.
    color = color / color.mean((0, 1))
    color = color ** np.array([1.15, 1.22, 1.25]) * np.array([0.215, 0.118, 0.055])
    color = color * (np.exp(cloud * 0.10) * (1 - pore * 0.45) * (1 - stain * 0.35))[..., None]
    color = color + (fine * 0.03 + deep * 0.06)[..., None] * np.array([1, 0.72, 0.46])
    rough = 0.47 + pore * 0.22 + cloud * 0.04 + fine * 0.10 + stain * 0.10 + fiber * 0.02
    height = np.clip(fine_grain, -0.4, 0.3) * 7 + fiber * 0.25 - deep * 2.5 - fine * 0.6
    save('wood', color, 0.5 + 0.2 * noise(rng, 6, 160, 0.9, 5), np.clip(rough, 0.3, 0.9), 0, height, 0.13)


def endgrain():
    """Oak sawn across the grain: yearly rings with a row of open pores each, and pale rays across them. Tile: 64 mm."""
    rng = np.random.default_rng(31)
    y, x = np.mgrid[0:SIZE, 0:SIZE] / SIZE
    bend = np.sin(2 * np.pi * x) * 0.9 + noise(rng, 1, 4, 1.2) * 0.35 + noise(rng, 5, 30, 1.2) * 0.06
    ring = (y * 20 + bend) % 1
    early = np.clip(1 - np.abs(ring - 0.14) / 0.17, 0, 1)
    pores = step(noise(rng, 110, 260, 0.1), 0.75, 1.25) * step(early, 0.05, 0.4)
    small = step(noise(rng, 200, 420, 0.1), 1.7, 2.2) * (1 - early) * step(noise(rng, 6, 40, 0.8, 0.4), 0.0, 1.0)
    rays = step(noise(rng, 20, 420, 0.15, 24).T, 1.5, 2.6)
    saw = noise(rng, 30, 220, 0.4, 14)
    cloud = noise(rng, 1, 8, 1.3)
    tone = np.exp(cloud * 0.08 + saw * 0.03) * (1.15 - 0.42 * step(ring, 0.25, 0.95)) * (1 - pores * 0.8) * (1 - small * 0.4) * (1 + rays * 0.28)
    color = tone[..., None] * np.array([0.122, 0.060, 0.026])  # the cut drinks more varnish, so it is darker
    rough = 0.60 + pores * 0.2 + saw * 0.03 - rays * 0.05
    height = -pores * 3.0 - small * 1.2 + saw * 0.5 + rays * 0.4
    save('endgrain', color, 0.5 + 0.2 * noise(rng, 6, 160, 0.9), np.clip(rough, 0.35, 0.95), 0, height, 0.10)


for name in sys.argv[1:] or ('paint', 'metal', 'satin', 'bakelite', 'wood', 'endgrain'):
    set_size(WOOD_SIZE if name == 'wood' else SIZE_OF_TILE)
    globals()[name]()
