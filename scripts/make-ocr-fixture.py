"""Genera src-tauri/tests/fixtures/ocr-muestra.png, la imagen de prueba del OCR.

Uso: python3 scripts/make-ocr-fixture.py  (requiere Pillow)
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "src-tauri" / "tests" / "fixtures" / "ocr-muestra.png"
FONT = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 36)

img = Image.new("RGB", (1200, 500), "white")
draw = ImageDraw.Draw(img)
draw.text((60, 40), "Facturas pendientes de diciembre", font=FONT, fill="black")
draw.text((60, 120), "Capacitación del año", font=FONT, fill="black")
# Tabla de dos filas: fecha en x=60, importe en x=800.
for y, fecha, importe in [(260, "12/11", "$ 184.000"), (340, "14/11", "$ 1.240.500")]:
    draw.text((60, y), fecha, font=FONT, fill="black")
    draw.text((800, y), importe, font=FONT, fill="black")

OUT.parent.mkdir(parents=True, exist_ok=True)
img.save(OUT)
print(OUT)
