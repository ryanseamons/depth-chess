"""Draws eval/public/chart.png (two-panel chart: Lichess motifs with Stockfish's line + ChessQA hard commentary).
Usage: uvx --from playwright python eval/public/chart.py"""
import contextlib, io, os, sys
from playwright.sync_api import sync_playwright

here = os.path.dirname(os.path.abspath(__file__))
up = os.path.dirname(here)
sys.path.insert(0, up)
from score import ORDER
import importlib.util

spec = importlib.util.spec_from_file_location('public_score', f'{here}/score.py')
ps = importlib.util.module_from_spec(spec)
with contextlib.redirect_stdout(io.StringIO()):
    spec.loader.exec_module(ps)

NAMES = {
    'fable-5.2': 'Fable 5.2', 'opus-5.6': 'Opus 5.6', 'sonnet-5.6': 'Sonnet 5.6',
    'haiku-5.5': 'Haiku 5.5', 'gpt-6.3-astra': 'GPT-6.3 Astra', 'gemini-4-neon': 'Gemini 4 Neon',
    'glm-5.4': 'GLM-5.4', 'gemma-4-31b': 'Gemma 4 31B',
}

rows = []
for m in ORDER:
    reps = [n for n in (1, 2) if all((m, i['id'], n) in ps.got for i in ps.items)]
    if reps and m in NAMES:
        mb = ps.score_set(m, 'motif', ps.motif_ok, reps)
        qb = ps.score_set(m, 'chessqa', ps.choice_ok, reps)
        rows.append((mb[0], qb[0], mb, qb, NAMES[m]))

rows.sort(key=lambda r: (r[0] + r[1]) / 2, reverse=True)

# Layout: 780px wide. Left names 0..176, Panel 1: 184..456 (w=272), Panel 2: 496..756 (w=260)
p1_x = lambda p: 188 + 260 * p / 100
p2_x = lambda p: 496 + 260 * p / 100
top = 152
bottom = top + 16 + 48 * len(rows)

def panel(xfn, base, base_label, header, idx):
    out = [f'<text x="{xfn(0)}" y="114" class="h">{header}</text>']
    for t in (0, 25, 50, 75, 100):
        out.append(f'<line x1="{xfn(t)}" x2="{xfn(t)}" y1="{top - 6}" y2="{bottom}" stroke="#e1e0d9"/>')
        out.append(f'<text x="{xfn(t)}" y="{bottom + 22}" text-anchor="middle" class="s">{t}%</text>')
    bx = xfn(base)
    out.append(f'<line x1="{bx}" x2="{bx}" y1="{top - 6}" y2="{bottom}" stroke="#52514e" stroke-width="1.8" stroke-dasharray="5 4"/>')
    out.append(f'<text x="{bx}" y="{top - 14}" text-anchor="middle" class="s">{base_label}</text>')
    for k, r in enumerate(rows):
        y = top + 20 + k * 48
        mid, lo, hi = (100 * v for v in r[idx])
        # Put label on left of lo unless too close to left edge or baseline
        lx = xfn(lo) - 10
        rx = xfn(hi) + 10
        use_right = (lx - 38 < xfn(0)) or (lx - 42 < bx < lx + 4)
        if use_right and rx + 36 > xfn(100) + 14:
            use_right = False
        tx, anchor = (rx, 'start') if use_right else (lx, 'end')
        out.append(
            f'<line x1="{xfn(lo)}" x2="{xfn(hi)}" y1="{y}" y2="{y}" stroke="#a9c9ef" stroke-width="7.5" stroke-linecap="round"/>'
            f'<circle cx="{xfn(mid)}" cy="{y}" r="8" fill="#2a78d6" stroke="#fcfcfb" stroke-width="2"/>'
            f'<text x="{tx}" y="{y + 5}" text-anchor="{anchor}" class="v">{mid:.0f}%</text>'
        )
    return ''.join(out)

names_svg = ''.join(f'<text x="24" y="{top + 25 + k * 48}" class="n">{r[4]}</text>' for k, r in enumerate(rows))
title = sys.argv[1] if len(sys.argv) > 1 else 'Public datasets tell the same story'
H = bottom + 86

html = f'''<body style="margin:0"><style>
text{{font-family:-apple-system,Helvetica,Arial,sans-serif;fill:#0b0b0b}}
.t{{font-size:26px;font-weight:700}}
.s{{font-size:14.5px;fill:#52514e}}
.h{{font-size:16px;font-weight:700;fill:#222}}
.n{{font-size:18px;font-weight:600}}
.v{{font-size:15.5px;paint-order:stroke;stroke:#fcfcfb;stroke-width:5px}}
</style>
<svg width="780" height="{H}" style="background:#fcfcfb;display:block">
<text x="24" y="44" class="t">{title}</text>
<text x="24" y="72" class="s">Independent checks on Lichess puzzles (given Stockfish's line) and ChessQA hard commentary</text>
{names_svg}
{panel(p1_x, 16.7, 'Random: 17%', "Name the motif (with Stockfish's line)", 2)}
{panel(p2_x, 25.0, 'Random: 25%', 'ChessQA hard commentary', 3)}
<text x="24" y="{bottom + 54}" class="s">90 Lichess club puzzles (CC0) and 100 ChessQA hard commentary items (MIT), asked twice.</text>
<text x="24" y="{bottom + 74}" class="s">Bars show 95% ranges.</text>
</svg>'''

with sync_playwright() as p:
    exe = os.environ.get('CHROME_PATH')
    b = p.chromium.launch(executable_path=exe) if exe else p.chromium.launch()
    g = b.new_page(viewport={'width': 780, 'height': H}, device_scale_factor=2)
    g.set_content(html)
    g.screenshot(path=f'{here}/chart.png')
    b.close()
print(f'Wrote {here}/chart.png (780x{H} @2x)')
