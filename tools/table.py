"""Makes the table textures: python3 tools/table.py <folder with the three source pictures>

Source: "Wood Planks" by Poly Haven, CC0, https://polyhaven.com/a/wood_planks, 4K JPG:
wood_planks_Diffuse.jpg, wood_planks_nor_gl.jpg. Needs Pillow.
One picture covers the whole table top (1.70 x 1.15 m), so nothing repeats.
"""
import sys
from pathlib import Path
from PIL import Image, ImageEnhance

source = Path(sys.argv[1])
name = sys.argv[2] if len(sys.argv) > 2 else 'wood_planks'
assets = Path(__file__).resolve().parent.parent / 'site' / 'assets'


def top(kind):
    picture = Image.open(source / f'{name}_{kind}.jpg').convert('RGB')
    width, height = picture.size
    return picture.crop((0, 0, width, round(width * 1.15 / 1.70)))


# The lamp is amber already, so the wood itself is taken back towards grey.
color = ImageEnhance.Color(ImageEnhance.Contrast(top('Diffuse')).enhance(1.7)).enhance(0.5)
for width, tier in ((4096, 'desktop'), (1536, 'mobile')):
    height = round(width * 1.15 / 1.70)
    color.resize((width, height), Image.LANCZOS).save(assets / f'table-{tier}.webp', quality=90, method=6)
top('nor_gl').resize((2048, 1386), Image.LANCZOS).save(assets / 'table-normal.webp', quality=92, method=6)
for file in sorted(assets.glob('table-*.webp')):
    print(file.name, file.stat().st_size)
