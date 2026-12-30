"""Draws chart.png from score.py's numbers. Usage: uvx --from playwright python eval/chart.py (needs a Playwright browser)"""
import os
from playwright.sync_api import sync_playwright
from score import baselines, boot, collect, labels, load

here = os.path.dirname(os.path.abspath(__file__))
NAMES = {'fable-5.2': 'Fable 5.2', 'opus-5.6': 'Opus 5.6', 'sonnet-5.6': 'Sonnet 5.6', 'haiku-5.5': 'Haiku 5.5', 'gpt-6.3-astra': 'GPT-6.3 Astra', 'gemini-4-neon': 'Gemini 4 Neon', 'glm-5.4': 'GLM-5.4', 'gemma-4-31b': 'Gemma 4 31B'}
items, got, models, reps = load(f'{here}/items.json', f'{here}/answers.jsonl')
rows = sorted(((boot(collect(items, got, m, reps, 'kind_raw', labels)), NAMES[m]) for m in models), reverse=True)
count = boot(baselines(items)[1])[0] * 100
x = lambda p: 190 + 540 * (p - 40) / 60
bottom = 172 + 50 * len(rows)
s = [f'<line x1="{x(t)}" x2="{x(t)}" y1="150" y2="{bottom}" stroke="#e1e0d9"/><text x="{x(t)}" y="{bottom + 24}" text-anchor="middle" class="s">{t}%</text>' for t in (40, 60, 80, 100)]
s.append(f'<line x1="{x(count)}" x2="{x(count)}" y1="150" y2="{bottom}" stroke="#52514e" stroke-width="2" stroke-dasharray="5 4"/><text x="{x(count)}" y="138" text-anchor="middle" class="s">Just counting pieces: {count:.0f}%</text>')
for i, ((mid, lo, hi), name) in enumerate(rows):
    y = 178 + i * 50
    s.append(f'<text x="24" y="{y + 6}" class="n">{name}</text><line x1="{x(100 * lo)}" x2="{x(100 * hi)}" y1="{y}" y2="{y}" stroke="#a9c9ef" stroke-width="8" stroke-linecap="round"/>'
             f'<circle cx="{x(100 * mid)}" cy="{y}" r="9" fill="#2a78d6" stroke="#fcfcfb" stroke-width="2"/><text x="{x(100 * lo) - 14}" y="{y + 6}" text-anchor="end" class="v">{100 * mid:.0f}%</text>')
h = bottom + 92
html = f'''<body style="margin:0"><style>text{{font-family:-apple-system,Helvetica,Arial,sans-serif;fill:#0b0b0b}}.t{{font-size:27px;font-weight:700}}.s{{font-size:16px;fill:#52514e}}.n{{font-size:19px;font-weight:600}}.v{{font-size:17px;paint-order:stroke;stroke:#fcfcfb;stroke-width:6px}}</style>
<svg width="780" height="{h}" style="background:#fcfcfb;display:block"><text x="24" y="46" class="t">Three of eight didn’t clearly beat counting pieces</text>
<text x="24" y="76" class="s">How often each AI named the right kind of loss from the moves alone</text>{''.join(s)}
<text x="24" y="{bottom + 58}" class="s">150 lost games, 23 players, asked three times. Bars show the 95% range.</text><text x="24" y="{bottom + 80}" class="s">With Stockfish's notes, all eight got 100%.</text></svg>'''
with sync_playwright() as p:
    exe = os.environ.get('CHROME_PATH')
    b = p.chromium.launch(executable_path=exe) if exe else p.chromium.launch()
    g = b.new_page(viewport={'width': 780, 'height': h}, device_scale_factor=2)
    g.set_content(html)
    g.screenshot(path=f'{here}/chart.png')
    b.close()
