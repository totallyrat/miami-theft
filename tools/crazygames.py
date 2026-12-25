#!/usr/bin/env python3
"""Packs the game for CrazyGames:  python3 tools/crazygames.py
Writes two zips into dist/ and checks them against their rules:
  miami-theft-basic-launch.zip   no ads (Basic Launch switches ads off, and turns down games with ad buttons that do nothing)
  miami-theft-full-launch.zip    the same game with video ads through their SDK (js/cg.js)
three.js and the two fonts are taken from vendor/ when they are there, so the package needs nothing from other sites:
  vendor/three.module.min.js        three.js r160
  vendor/fonts/fonts.css + *.woff2  Oswald and Barlow Condensed
Without them the package still works, but loads those from their public addresses."""
import os, re, shutil, sys, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VEND = os.path.join(ROOT, 'vendor')
SDK = 'https://sdk.crazygames.com/crazygames-sdk-v3.js'
SKIP = {'.DS_Store', 'icon-512.png', 'icon-180.png'}
MB = 1024 * 1024


def read(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


def write(p, s):
    with open(p, 'w', encoding='utf-8') as f:
        f.write(s)


def once(s, a, b, what):
    if a not in s:
        sys.exit(f'index.html changed: could not find {what}')
    return s.replace(a, b, 1)


def pack(name, ads):
    OUT = os.path.join(ROOT, 'dist', name)
    ZIP = os.path.join(ROOT, 'dist', f'miami-theft-{name}.zip')
    warn = []
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    for d in ('js', 'css', 'assets'):
        shutil.copytree(os.path.join(ROOT, d), os.path.join(OUT, d), ignore=lambda _, names: [n for n in names if n in SKIP])
    html = read(os.path.join(ROOT, 'index.html'))
    html = once(html, '<meta charset="utf-8">', f'<meta charset="utf-8">\n<script>window.CG_BUILD = 1;{" window.CG_ADS = 1;" if ads else ""}</script>\n<script src="{SDK}"></script>', 'the charset line')
    html = re.sub(r'<link rel="(manifest|apple-touch-icon)"[^>]*>\n?', '', html)
    fonts = os.path.join(VEND, 'fonts', 'fonts.css')
    if os.path.exists(fonts):
        shutil.copytree(os.path.join(VEND, 'fonts'), os.path.join(OUT, 'css', 'fonts'))
        html = re.sub(r'<link rel="preconnect"[^\n]*\n', '', html)
        html = re.sub(r'<link rel="stylesheet" href="https://fonts.googleapis.com[^>]*>', '<link rel="stylesheet" href="css/fonts/fonts.css">', html)
    else:
        warn.append('fonts come from Google Fonts (no vendor/fonts)')
    write(os.path.join(OUT, 'index.html'), html)
    three = os.path.join(VEND, 'three.module.min.js')
    if os.path.exists(three):
        shutil.copy(three, os.path.join(OUT, 'js', 'three.module.min.js'))
        t = os.path.join(OUT, 'js', 'three.js')
        write(t, re.sub(r'https://cdn\.jsdelivr\.net/npm/three@[\d.]+/build/', './', read(t)))
    else:
        warn.append('three.js comes from jsdelivr.net (no vendor/three.module.min.js)')

    # ---- their rules
    files = [os.path.join(d, f) for d, _, fs in os.walk(OUT) for f in fs]
    size = sum(os.path.getsize(f) for f in files)
    bad = []
    if len(files) > 1500: bad.append(f'{len(files)} files (at most 1500)')
    if size > 50 * MB: bad.append(f'{size / MB:.1f} MB (at most 50)')
    for f in files:
        if not f.endswith(('.js', '.css', '.html')) or f.endswith('three.module.min.js'):
            continue
        s, rel = read(f), os.path.relpath(f, OUT)
        for m in re.finditer(r'''(?:src|href)=["'](/[^/"'][^"']*)|url\(["']?(/[^/)"']+)''', s):
            bad.append(f'{rel}: absolute path {m.group(1) or m.group(2)}')
        for m in re.finditer(r'https?://([a-z0-9.-]+)', s):
            if m.group(1) not in ('www.w3.org', 'sdk.crazygames.com', 'www.youtube.com', 'youtube.com', 'example.com', 'openfontlicense.org'):  # (YouTube: switched off in this build)
                warn.append(f'{rel} mentions {m.group(1)}')
    os.makedirs(os.path.dirname(ZIP), exist_ok=True)
    with zipfile.ZipFile(ZIP, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for f in sorted(files):
            z.write(f, os.path.relpath(f, OUT))
    print(f'{os.path.relpath(ZIP, ROOT)}: {len(files)} files, {size / MB:.1f} MB ({os.path.getsize(ZIP) / MB:.1f} MB zipped)')
    for w in sorted(set(warn)): print('note:', w)
    for b in bad: print('PROBLEM:', b)
    return len(bad)


if __name__ == '__main__':
    n = pack('basic-launch', False) + pack('full-launch', True)
    print('ready to upload' if not n else 'fix the problems above first')
    sys.exit(1 if n else 0)
