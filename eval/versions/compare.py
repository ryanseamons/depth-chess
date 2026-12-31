"""Compares older and newer versions of the same models. Usage: python3 eval/versions/compare.py (add "chart" to draw chart.png)"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(here))
from score import baselines, boot, collect, labels, load, minus

FAMILY = {'Opus': ['opus-4.6', 'opus-4.7', 'opus-5', 'opus-5.5', 'opus-5.6'], 'Sonnet': ['sonnet-4.6', 'sonnet-5', 'sonnet-5.5', 'sonnet-5.6'],
          'GPT Astra': ['gpt-6-astra', 'gpt-6.2-astra', 'gpt-6.3-astra'], 'GPT Sol': ['gpt-6.2-sol']}
up = os.path.dirname(here)
items, new, _, _ = load(f'{up}/items.json', f'{up}/answers.jsonl')
_, old, _, _ = load(f'{up}/items.json', f'{here}/answers.jsonl')
got = {**new, **old}
every, items = items, {k: i for k, i in items.items() if i['test'] in ('kind_raw', 'kind_notes')}  # the older versions only got these
reps = [n for n in (1, 2, 3) if all((m, i, n) in got for f in FAMILY.values() for m in f for i in items)]
C = lambda m, t, f: collect(items, got, m, reps, t, f)
main = {m: C(m, 'kind_raw', labels) for f in FAMILY.values() for m in f}
pct = lambda r: f'{100 * r[0]:.0f}% ({100 * r[1]:.0f}-{100 * r[2]:.0f})'
print(f'Rounds finished by every version: {reps}\n')
print('| | Kind of loss, no notes | With notes |\n|---|---|---|')
for m in main:
    print('|', ' | '.join([m, pct(boot(main[m])), pct(boot(C(m, 'kind_notes', labels)))]), '|')
print('\nNewest minus oldest, allowing for three comparisons:')
for name, f in FAMILY.items():
    if len(f) > 1:
        r = boot(minus(main[f[-1]], main[f[0]]), tail=0.025 / 3)
        print(f'  {name}: {f[0]} to {f[-1]}: {100 * r[0]:+.0f} ({100 * r[1]:+.0f} to {100 * r[2]:+.0f}) points')
print('By round:', {m: [round(100 * boot(collect(items, got, m, [n], 'kind_raw', labels))[0]) for n in reps] for m in main})
print('Unreadable:', {m: sum(not got[m, i, n] for i in items for n in reps) for m in main})

if 'chart' in sys.argv:
    from playwright.sync_api import sync_playwright
    count = boot(baselines(every)[1])[0] * 100
    x, s, y = lambda p: 190 + 540 * (p - 40) / 60, [], 150
    for name, f in FAMILY.items():
        if len(f) < 2:
            continue
        s.append(f'<text x="24" y="{y + 6}" class="n">{name}</text>')
        y += 34
        for m in f:
            mid, lo, hi = (100 * v for v in boot(main[m]))
            label = m.replace('-astra', '').replace('gpt-', '').split('-')[-1]
            right = x(lo) - 56 < x(count) < x(lo) - 2
            tx, anchor = (x(hi) + 14, 'start') if right else (x(lo) - 14, 'end')
            s.append(f'<text x="44" y="{y + 6}" class="v">{label}</text><line x1="{x(lo)}" x2="{x(hi)}" y1="{y}" y2="{y}" stroke="#a9c9ef" stroke-width="8" stroke-linecap="round"/>'
                     f'<circle cx="{x(mid)}" cy="{y}" r="9" fill="#2a78d6" stroke="#fcfcfb" stroke-width="2"/><text x="{tx}" y="{y + 6}" text-anchor="{anchor}" class="v">{mid:.0f}%</text>')
            y += 38
        y += 16
    b = y - 10
    grid = ''.join(f'<line x1="{x(t)}" x2="{x(t)}" y1="126" y2="{b}" stroke="#e1e0d9"/><text x="{x(t)}" y="{b + 24}" text-anchor="middle" class="s">{t}%</text>' for t in (40, 60, 80, 100))
    grid += f'<line x1="{x(count)}" x2="{x(count)}" y1="126" y2="{b}" stroke="#52514e" stroke-width="2" stroke-dasharray="5 4"/><text x="{x(count)}" y="114" text-anchor="middle" class="s">Just counting pieces: {count:.0f}%</text>'
    title = next((a for a in sys.argv[1:] if a != 'chart'), 'Older and newer versions of the same models')
    html = f'''<body style="margin:0"><style>text{{font-family:-apple-system,Helvetica,Arial,sans-serif;fill:#0b0b0b}}.t{{font-size:27px;font-weight:700}}.s{{font-size:16px;fill:#52514e}}.n{{font-size:19px;font-weight:600}}.v{{font-size:17px;paint-order:stroke;stroke:#fcfcfb;stroke-width:6px}}</style>
<svg width="780" height="{b + 70}" style="background:#fcfcfb;display:block"><text x="24" y="46" class="t">{title}</text><text x="24" y="76" class="s">How often each version named the right kind of loss from the moves alone</text>{grid}{''.join(s)}
<text x="24" y="{b + 54}" class="s">150 lost games, 23 players, asked three times. Bars show the 95% range.</text></svg>'''
    with sync_playwright() as p:
        exe = os.environ.get('CHROME_PATH')
        br = p.chromium.launch(executable_path=exe) if exe else p.chromium.launch()
        g = br.new_page(viewport={'width': 780, 'height': b + 70}, device_scale_factor=2)
        g.set_content(html)
        g.screenshot(path=f'{here}/chart.png')
        br.close()
