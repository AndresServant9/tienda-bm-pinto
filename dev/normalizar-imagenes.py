"""Ejecutar con python3 dev/normalizar-imagenes.py (Pillow, NumPy y SciPy)."""
import base64
import io
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1] / "assets/catalogo"
OUT = ROOT / "normalizadas"
BACKGROUND = "#f4f4f4"
# El blanco de la camiseta de paseo se aproxima al gris de fondo.
# Limitamos la tolerancia y cerramos pequeñas discontinuidades antes del relleno.
WHITE = {"4ec11c390f92e20ca6fa", "bb7682c73b1a6e710f02"}


def cutout(path):
    photo = Image.open(path).convert("RGB")
    rgb = np.asarray(photo, dtype=np.int16)
    corners = rgb[list(range(20)) + list(range(-20, 0))]
    bg = np.median(np.hstack((corners[:, :20], corners[:, -20:])), axis=(0, 1))
    white = path.stem in WHITE
    mask = np.max(np.abs(rgb - bg), axis=2) > (5 if white else 22)
    if white:
        mask = ndimage.binary_closing(mask, iterations=4)
    # Relleno desde los bordes del complemento, conservando blancos interiores.
    mask = ndimage.binary_fill_holes(mask)
    labels, _ = ndimage.label(mask)
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    mask = sizes[labels] > 1000  # elimina motas JPEG, conserva ambas piezas
    alpha = Image.fromarray(mask.astype("uint8") * 255)
    box = alpha.getbbox()
    photo.putalpha(alpha.filter(ImageFilter.GaussianBlur(1.2)))
    return photo.crop(box)


def save(name, pieces):
    canvas = Image.new("RGB", (1000, 1000), BACKGROUND)
    gap = 36
    x = (1000 - sum(p.width for p in pieces) - gap * (len(pieces) - 1)) // 2
    for piece in pieces:
        canvas.paste(piece, (x, (1000 - piece.height) // 2), piece)
        x += piece.width + gap
    # WebP envuelto en SVG (texto) para poder versionarlo con las herramientas del club.
    buffer = io.BytesIO()
    canvas.save(buffer, "WEBP", quality=82, method=6)
    encoded = base64.b64encode(buffer.getvalue()).decode()
    (OUT / (name + ".svg")).write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" '
        'viewBox="0 0 1000 1000"><image width="1000" height="1000" '
        f'href="data:image/webp;base64,{encoded}"/></svg>'
    )


def scaled(piece, factor):
    return piece.resize(tuple(round(n * factor) for n in piece.size), Image.Resampling.LANCZOS)


def main():
    OUT.mkdir(exist_ok=True)
    for path in sorted(ROOT.glob("*.jpg")):
        piece = cutout(path)
        save(path.stem, [scaled(piece, 860 / max(piece.size))])

    jacket = cutout(ROOT / "1a1b08e1bd14f3a04264.jpg")
    for cut, stem in [("recto", "fd5750490303ca5d4f01"), ("slim", "a0a813eb34cf56ce9dfc")]:
        trousers = cutout(ROOT / (stem + ".jpg"))
        # La chaqueta mide el 82 % del alto del pantalón, como en el conjunto original.
        ratio = 0.82 * trousers.height / jacket.height
        factor = min(860 / trousers.height, 824 / (ratio * jacket.width + trousers.width))
        save("pack-" + cut, [scaled(jacket, ratio * factor), scaled(trousers, factor)])


if __name__ == "__main__":
    main()
