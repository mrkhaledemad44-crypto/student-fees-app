#!/usr/bin/env python3
"""يولّد أيقونات التطبيق (legacy + adaptive + splash) من app/icons/."""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(ROOT, 'app')
ICONS = os.path.join(APP, 'icons')
SIZES = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
ADAPTIVE_PX = 432

def rounded(img, ratio=0.225):
    size = img.size[0]
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * ratio), fill=255)
    out = img.copy(); out.putalpha(mask); return out

def circle(img):
    size = img.size[0]
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, size - 1, size - 1], fill=255)
    out = img.copy(); out.putalpha(mask); return out

def main():
    full = Image.open(os.path.join(ICONS, 'full.png')).convert('RGBA')
    fg = Image.open(os.path.join(ICONS, 'foreground.png')).convert('RGBA')
    bg = Image.open(os.path.join(ICONS, 'background.png')).convert('RGBA')
    square = rounded(full)
    round_icon = circle(full)
    for name, px in SIZES.items():
        folder = os.path.join(APP, 'res', 'mipmap-' + name)
        os.makedirs(folder, exist_ok=True)
        square.resize((px, px), Image.LANCZOS).save(os.path.join(folder, 'ic_launcher.png'))
        round_icon.resize((px, px), Image.LANCZOS).save(os.path.join(folder, 'ic_launcher_round.png'))
        print('legacy', name, px)
    layer = os.path.join(APP, 'res', 'mipmap-xxxhdpi')
    fg.resize((ADAPTIVE_PX, ADAPTIVE_PX), Image.LANCZOS).save(os.path.join(layer, 'ic_launcher_foreground.png'))
    bg.resize((ADAPTIVE_PX, ADAPTIVE_PX), Image.LANCZOS).save(os.path.join(layer, 'ic_launcher_background.png'))
    print('adaptive layers', ADAPTIVE_PX)
    splash_dir = os.path.join(APP, 'res', 'drawable-nodpi')
    os.makedirs(splash_dir, exist_ok=True)
    full.resize((288, 288), Image.LANCZOS).save(os.path.join(splash_dir, 'splash_icon.png'))
    print('splash icon 288')

main()
