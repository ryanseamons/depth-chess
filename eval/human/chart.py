"""Draws eval/human/chart.png. Usage: uvx --from playwright python eval/human/chart.py (needs a Playwright browser)"""
import contextlib, io, os, sys
from playwright.sync_api import sync_playwright
here = os.path.dirname(os.path.abspath(__file__))
sys.path[0] = os.path.dirname(here)  # so "score" means the main scorer, not the one next to this file
from score import ORDER, boot
import importlib.util
spec = importlib.util.spec_from_file_location('human_score', f'{here}/score.py')
h = importlib.util.module_from_spec(spec)
with contextlib.redirect_stdout(io.StringIO()):
    spec.loader.exec_module(h)

NAMES = {'fable-5.2': 'Fable 5.2', 'opus-5.6': 'Opus 5.6', 'sonnet-5.6': 'Sonnet 5.6', 'haiku-5.5': 'Haiku 5.5', 'gpt-6.3-astra': 'GPT-6.3 Astra', 'gemini-4-neon': 'Gemini 4 Neon', 'glm-5.4': 'GLM-5.4', 'gemma-4-31b': 'Gemma 4 31B'}
top = lambda m: boot({i['id']: [h.picks(i, h.got[m, i['id'], n])[:1] == [i['truth']] for n in (1, 2)] for i in h.items})
rows = sorted(((top(m), NAMES[m]) for m in ORDER if (m, h.items[0]['id'], 2) in h.got), reverse=True)
sf = 100 * sum(i['meta']['stockfish'][0] == i['truth'] for i in h.items) / len(h.items)
x = lambda p: 200 + 530 * p / 60
bottom = 172 + 50 * len(rows)
s = [f'<line x1="{x(t)}" x2="{x(t)}" y1="150" y2="{bottom}" stroke="#e1e0d9"/><text x="{x(t)}" y="{bottom + 24}" text-anchor="middle" class="s">{t}%</text>' for t in (0, 20, 40, 60)]
s.append(f'<line x1="{x(sf)}" x2="{x(sf)}" y1="150" y2="{bottom}" stroke="#52514e" stroke-width="2" stroke-dasharray="5 4"/><text x="{x(sf)}" y="138" text-anchor="middle" class="s">Stockfish: {sf:.0f}%</text>')
for k, ((mid, lo, hi), name) in enumerate(rows):
    y = 178 + k * 50
    s.append(f'<text x="24" y="{y + 6}" class="n">{name}</text><line x1="{x(100 * lo)}" x2="{x(100 * hi)}" y1="{y}" y2="{y}" stroke="#a9c9ef" stroke-width="8" stroke-linecap="round"/>'
             f'<circle cx="{x(100 * mid)}" cy="{y}" r="9" fill="#2a78d6" stroke="#fcfcfb" stroke-width="2"/><text x="{x(100 * lo) - 14}" y="{y + 6}" text-anchor="end" class="v">{100 * mid:.0f}%</text>')
H = bottom + 92
html = f'''<body style="margin:0"><style>text{{font-family:-apple-system,Helvetica,Arial,sans-serif;fill:#0b0b0b}}.t{{font-size:27px;font-weight:700}}.s{{font-size:16px;fill:#52514e}}.n{{font-size:19px;font-weight:600}}.v{{font-size:17px;paint-order:stroke;stroke:#fcfcfb;stroke-width:6px}}</style>
<svg width="780" height="{H}" style="background:#fcfcfb;display:block"><text x="24" y="46" class="t">Top AIs agree with people as often as Stockfish</text>
<text x="24" y="76" class="s">How often each AI blamed the same move a person did for losing the game</text>{''.join(s)}
<text x="24" y="{bottom + 58}" class="s">118 games with notes from GameKnot players, asked twice. The AIs only saw the moves.</text><text x="24" y="{bottom + 80}" class="s">Bars show the 95% range. Guessing at random gets 4%.</text></svg>'''
with sync_playwright() as p:
    exe = os.environ.get('CHROME_PATH')
    b = p.chromium.launch(executable_path=exe) if exe else p.chromium.launch()
    g = b.new_page(viewport={'width': 780, 'height': H}, device_scale_factor=2)
    g.set_content(html)
    g.screenshot(path=f'{here}/chart.png')
    b.close()
