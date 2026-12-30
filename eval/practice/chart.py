"""Draws chart.png from score.py's numbers. Usage: uvx --from playwright python eval/chart.py (needs a Playwright browser)"""
import os
from playwright.sync_api import sync_playwright
from score import guess, labels

here = os.path.dirname(os.path.abspath(__file__))
NAMES = [('Opus 5.6', 'opus-5.6'), ('GPT-6.3 Astra', 'gpt-6.3-astra'), ('Gemini 4 Neon', 'gemini-4-neon'), ('Haiku 5.5', 'haiku-5.5'), ('GLM-5.4', 'glm-5.4'), ('Gemma 4', 'gemma-4-31b')]
pct = lambda s: 100 * int(s.split('/')[0]) / int(s.split('/')[1])
x = lambda p: 190 + 540 * (p - 40) / 60
base = 100 * guess()[0] / guess()[1]
s = [f'<line x1="{x(t)}" x2="{x(t)}" y1="196" y2="520" stroke="#e1e0d9"/><text x="{x(t)}" y="544" text-anchor="middle" class="s">{t}%</text>' for t in (40, 60, 80, 100)]
s.append(f'<line x1="{x(base)}" x2="{x(base)}" y1="196" y2="520" stroke="#52514e" stroke-dasharray="4 4"/><text x="{x(base)}" y="184" text-anchor="middle" class="s">Just guessing: {base:.0f}%</text>')
for i, (name, m) in enumerate(NAMES):
    y, a, b = 224 + i * 54, pct(labels(m, 'label_raw')), pct(labels(m, 'label_notes'))
    s.append(f'<text x="24" y="{y + 6}" class="n">{name}</text><line x1="{x(a)}" x2="{x(b)}" y1="{y}" y2="{y}" stroke="#c3c2b7" stroke-width="3"/>')
    for v, color in ((a, '#898781'), (b, '#2a78d6')):
        nudge = 12 if v - base < 3 else 0  # keep the label off the dashed line
        s.append(f'<circle cx="{x(v)}" cy="{y}" r="9" fill="{color}" stroke="#fcfcfb" stroke-width="2"/><text x="{x(v) + nudge}" y="{y + 27}" text-anchor="middle" class="v">{v:.0f}%</text>')
html = f'''<body style="margin:0"><style>text{{font-family:-apple-system,Helvetica,Arial,sans-serif;fill:#0b0b0b}}.t{{font-size:29px;font-weight:700}}.s{{font-size:16px;fill:#52514e}}.n{{font-size:19px;font-weight:600}}.v{{font-size:16px;paint-order:stroke;stroke:#fcfcfb;stroke-width:6px}}</style>
<svg width="780" height="628" style="background:#fcfcfb;display:block"><text x="24" y="46" class="t">Smaller models needed Stockfish the most</text><text x="24" y="76" class="s">How often each AI correctly said why a game was lost (62 games)</text>
<circle cx="32" cy="116" r="8" fill="#898781"/><text x="48" y="122" class="s">Moves and clock only</text><circle cx="232" cy="116" r="8" fill="#2a78d6"/><text x="248" y="122" class="s">With Stockfish's notes</text>{''.join(s)}
<text x="24" y="584" class="s">Practice run: 8 players, typical ratings 820-1160, one try per model.</text><text x="24" y="608" class="s">"Just guessing" means always naming each player's most common cause.</text></svg>'''
with sync_playwright() as p:
    exe = os.environ.get('CHROME_PATH')
    b = p.chromium.launch(executable_path=exe) if exe else p.chromium.launch()
    g = b.new_page(viewport={'width': 780, 'height': 628}, device_scale_factor=2)
    g.set_content(html)
    g.screenshot(path=f'{here}/chart.png')
    b.close()
