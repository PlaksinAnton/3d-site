"""Makes the pictures of the table and the floor: python3 tools/table.py <folder with the sources>

Sources, both by Poly Haven, CC0:
  "Wood Planks", https://polyhaven.com/a/wood_planks, 4K JPG: wood_planks_Diffuse.jpg, wood_planks_nor_gl.jpg
  "Old Wood Floor", https://polyhaven.com/a/old_wood_floor, 2K JPG: owf.jpg
Needs Pillow and numpy.

The sheet holds seven boards of the photograph, one under another, exactly as photographed, and
below them a strip of end grain for the sawn ends. site/js/table.js knows the same numbers.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageEnhance

source = Path(sys.argv[1])
assets = Path(__file__).resolve().parent.parent / 'site' / 'assets'
SHEET = 4096, 3600
BOARDS = 3268  # rows of the photograph that are used: seven whole boards
END_TOP, END_HEIGHT = 3290, 300  # the strip of end grain


def smooth_noise(rng, height, width, cells_y, cells_x):
    small = Image.fromarray(rng.random((cells_y + 1, cells_x + 1)).astype('float32'))
    return np.asarray(small.resize((width, height), Image.BICUBIC)) - 0.5


def end_grain():
    """Seven sawn ends side by side: growth rings around a heart outside the board, small drying cracks."""
    rng = np.random.default_rng(4)
    strip = np.zeros((END_HEIGHT, SHEET[0], 3))
    width = SHEET[0] // 7
    y, x = np.mgrid[0:END_HEIGHT, 0:width].astype(float)
    for i in range(7):
        heart_x, heart_y = width * rng.uniform(0.2, 0.8), END_HEIGHT * rng.uniform(1.15, 2.2)
        angle = np.arctan2(y - heart_y, x - heart_x)
        radius = np.hypot(x - heart_x, (y - heart_y) * 1.05)
        radius += 26 * smooth_noise(rng, END_HEIGHT, width, 3, 6) + 5 * smooth_noise(rng, END_HEIGHT, width, 14, 26)
        ring = radius / rng.uniform(15, 23)
        ring += 0.8 * np.sin(ring * 0.37)
        late = (ring % 1.0) ** 3  # slow pale growth, then a thin dark line
        tone = 0.60 - 0.27 * late + 0.10 * smooth_noise(rng, END_HEIGHT, width, 60, 120)
        tone += 0.10 * smooth_noise(rng, END_HEIGHT, width, 4, 5)
        for _ in range(rng.integers(3, 6)):  # cracks run from the bark towards the heart
            at, length = rng.uniform(angle.min(), angle.max()), rng.uniform(40, 150)
            start = rng.uniform(radius.min(), radius.max() - length)
            along = np.clip((radius - start) / length, 0, 1) * np.clip((start + length - radius) / length, 0, 1) * 4
            across = np.abs(angle - at) * radius
            tone -= 0.42 * np.exp(-(across / (0.4 + 2.2 * along)) ** 2) * (along > 0)
        edge = np.minimum(np.minimum(x, width - x) / 14, np.minimum(y, END_HEIGHT - y) / 14)
        tone *= 0.72 + 0.28 * np.clip(edge, 0, 1)
        strip[:, i * width:(i + 1) * width] = tone[..., None] * np.array([0.98, 0.76, 0.54])
    return Image.fromarray((np.clip(strip, 0, 1) * 235).astype('uint8'))


def fibres():
    """16 cm of bare wood, repeating: fibres and open pores, too fine for the photograph."""
    rng = np.random.default_rng(9)
    size = 1024
    along, across = np.meshgrid(np.fft.fftfreq(size) * size, np.fft.fftfreq(size) * size)

    def streaks(length, width):  # noise blurred to that size in pixels; wraps around by itself
        blur = np.exp(-((along * length) ** 2 + (across * width) ** 2) * (np.pi / size) ** 2 / 2)
        field = np.fft.ifft2(np.fft.fft2(rng.standard_normal((size, size))) * blur).real
        return field / field.std()

    pores = np.clip(streaks(26, 2.2) - 1.55, 0, 1.2)
    height = 0.55 * streaks(150, 2.5) + 0.35 * streaks(45, 1.6) + 0.3 * streaks(300, 9) - 1.9 * pores
    height -= height.mean()
    return Image.fromarray((np.clip(0.5 + 0.13 * height, 0, 1) * 255).astype('uint8'))


color = Image.new('RGB', SHEET, (60, 45, 32))
photo = Image.open(source / 'wood_planks_Diffuse.jpg').convert('RGB')
color.paste(photo.crop((0, 0, 4096, BOARDS)))
color.paste(end_grain(), (0, END_TOP))
# The lamp is amber already, so the wood itself is taken back towards grey.
color = ImageEnhance.Color(ImageEnhance.Contrast(color).enhance(1.7)).enhance(0.5)
relief = Image.new('RGB', SHEET, (128, 128, 255))
relief.paste(Image.open(source / 'wood_planks_nor_gl.jpg').convert('RGB').crop((0, 0, 4096, BOARDS)))

color.save(assets / 'table-desktop.webp', quality=90, method=6)
color.resize((1536, 1350), Image.LANCZOS).save(assets / 'table-mobile.webp', quality=85, method=6)
relief.resize((2048, 1800), Image.LANCZOS).save(assets / 'table-normal.webp', quality=92, method=6)
fibres().convert('RGB').save(assets / 'table-fibres.webp', quality=82, method=6)
floor = Image.open(source / 'owf.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS)
ImageEnhance.Color(floor).enhance(0.5).save(assets / 'floor.webp', quality=80, method=6)
for file in sorted([*assets.glob('table-*.webp'), assets / 'floor.webp']):
    print(file.name, file.stat().st_size)
