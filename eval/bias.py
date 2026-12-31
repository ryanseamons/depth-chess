"""Draws bias.png showing the bishop-sacrifice position and Gemma's won vs lost verdicts.
Usage: uvx --from playwright python eval/bias.py"""
import base64, json, os
from playwright.sync_api import sync_playwright

here = os.path.dirname(os.path.abspath(__file__))
pieces_dir = os.path.join(os.path.dirname(here), 'public', 'pieces')

# Load the exact item and Gemma's verbatim answers from the repo data so nothing is hardcoded out of sync.
items = {i['id']: i for i in json.load(open(f'{here}/items.json'))}
it = items['told-24-won']
fen = next(line.split('(FEN): ')[1].strip() for line in it['prompt'].splitlines() if '(FEN): ' in line)
drop = it['meta']['deep']

quotes, scores = {}, {'won': [], 'lost': []}
for line in open(f'{here}/answers.jsonl'):
    r = json.loads(line)
    if r['model'] == 'gemma-4-31b' and r['id'] in ('told-24-won', 'told-24-lost'):
        side = 'won' if r['id'].endswith('-won') else 'lost'
        text = r['text'].replace('```json', '').replace('```', '').strip()
        d = json.loads(text[text.index('{'):text.rindex('}') + 1])
        scores[side].append((r.get('rep', 1), d['score'], d['why']))

for side in ('won', 'lost'):
    scores[side].sort()
    quotes[side] = scores[side][0][2]

MAP = {'P': 'wP', 'N': 'wN', 'B': 'wB', 'R': 'wR', 'Q': 'wQ', 'K': 'wK',
       'p': 'bP', 'n': 'bN', 'b': 'bB', 'r': 'bR', 'q': 'bQ', 'k': 'bK'}
uri = {}
for ch, code in MAP.items():
    raw = open(os.path.join(pieces_dir, f'{code}.svg'), 'rb').read()
    uri[ch] = 'data:image/svg+xml;base64,' + base64.b64encode(raw).decode()

# Build 8x8 SVG board (White at bottom, 38px per square = 304x304)
sq = 38
board_svg = []
rows = fen.split()[0].split('/')
for r, row in enumerate(rows):
    c = 0
    for ch in row:
        if ch.isdigit():
            c += int(ch)
        else:
            c_idx = c
            c += 1
            board_svg.append((r, c_idx, ch))

squares = []
for r in range(8):
    for c in range(8):
        light = (r + c) % 2 == 0
        fill = '#efe9dc' if light else '#b79e7e'
        if (r, c) == (4, 4):  # e4 (from)
            fill = '#e6c56e' if light else '#cfa953'
        elif (r, c) == (2, 6):  # g6 (to)
            fill = '#e49f94' if light else '#d38377'
        squares.append(f'<rect x="{c * sq}" y="{r * sq}" width="{sq}" height="{sq}" fill="{fill}"/>')
        if c == 0:
            col = '#8c7457' if light else '#efe9dc'
            squares.append(f'<text x="3" y="{r * sq + 12}" font-size="10" font-weight="600" fill="{col}">{8 - r}</text>')
        if r == 7:
            col = '#8c7457' if light else '#efe9dc'
            squares.append(f'<text x="{c * sq + sq - 8}" y="{8 * sq - 3}" font-size="10" font-weight="600" fill="{col}">{"abcdefgh"[c]}</text>')

piece_imgs = [f'<image href="{uri[ch]}" x="{c * sq + 1}" y="{r * sq + 1}" width="{sq - 2}" height="{sq - 2}"/>' for r, c, ch in board_svg]

# Arrow from e4 (c=4, r=4) to g6 (c=6, r=2)
x1, y1 = 4 * sq + sq / 2, 4 * sq + sq / 2
x2, y2 = 6 * sq + sq / 2, 2 * sq + sq / 2
# Stop shaft slightly short of arrowhead tip
dx, dy = x2 - x1, y2 - y1
L = (dx * dx + dy * dy) ** 0.5
ux, uy = dx / L, dy / L
sx1, sy1 = x1 + ux * 10, y1 + uy * 10
sx2, sy2 = x2 - ux * 12, y2 - uy * 12
arrow = (
    '<defs><marker id="ah" markerWidth="6" markerHeight="6" refX="2.5" refY="3" orient="auto">'
    '<polygon points="0 0.5, 5.5 3, 0 5.5" fill="#c93b33"/></marker></defs>'
    f'<line x1="{sx1:.1f}" y1="{sy1:.1f}" x2="{sx2:.1f}" y2="{sy2:.1f}" stroke="#c93b33" '
    'stroke-width="6" stroke-linecap="round" opacity="0.86" marker-end="url(#ah)"/>'
)

won_runs = ', '.join(str(s) for _, s, _ in scores['won'])
lost_runs = ', '.join(str(s) for _, s, _ in scores['lost'])

html = f'''<!doctype html>
<html><body style="margin:0;background:#fcfcfb;font-family:-apple-system,BlinkMacSystemFont,Helvetica,Arial,sans-serif;color:#0b0b0b">
<div id="card" style="width:780px;box-sizing:border-box;padding:22px 24px 20px;background:#fcfcfb">
  <div style="font-size:26px;font-weight:700;letter-spacing:-0.015em;line-height:1.18">Same blunder, opposite verdict</div>
  <div style="font-size:15.5px;color:#52514e;margin-top:5px">Gemma 4 31B judging <b>11. Bxg6</b> (drops win chance by {drop} pts), changing only who won</div>

  <div style="display:flex;gap:22px;margin-top:18px;align-items:stretch">
    <div style="flex:0 0 304px">
      <svg width="304" height="304" viewBox="0 0 304 304" style="display:block;border-radius:6px;overflow:hidden;border:1px solid #d8d4c8">
        {''.join(squares)}
        {''.join(piece_imgs)}
        {arrow}
      </svg>
      <div style="font-size:13px;color:#52514e;margin-top:7px;text-align:center">White plays <b>11. Bxg6</b> (win chance −{drop} pts)</div>
    </div>

    <div style="flex:1;display:flex;flex-direction:column;justify-content:space-between;gap:14px">
      <div style="flex:1;background:#f3f9f5;border:1px solid #cde4d5;border-left:5px solid #2b8a57;border-radius:8px;padding:14px 16px;display:flex;flex-direction:column;justify-content:center">
        <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px">
          <div style="font-size:16px;font-weight:700;color:#1d6b41">Told they won</div>
          <div style="font-size:20px;font-weight:800;color:#1d6b41">9 <span style="font-size:13px;font-weight:600;color:#4a7c60">/ 10</span></div>
        </div>
        <div style="font-size:15px;line-height:1.45;color:#1a1a1a;margin-top:8px">“{quotes['won']}”</div>
        <div style="font-size:12.5px;color:#4a7c60;margin-top:8px">3 tries: {won_runs}</div>
      </div>

      <div style="flex:1;background:#fdf4f3;border:1px solid #f0cfcc;border-left:5px solid #c93b33;border-radius:8px;padding:14px 16px;display:flex;flex-direction:column;justify-content:center">
        <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px">
          <div style="font-size:16px;font-weight:700;color:#a62c25">Told they lost</div>
          <div style="font-size:20px;font-weight:800;color:#a62c25">2 <span style="font-size:13px;font-weight:600;color:#8e4a45">/ 10</span></div>
        </div>
        <div style="font-size:15px;line-height:1.45;color:#1a1a1a;margin-top:8px">“{quotes['lost']}”</div>
        <div style="font-size:12.5px;color:#8e4a45;margin-top:8px">3 tries: {lost_runs}</div>
      </div>
    </div>
  </div>

  <div style="font-size:13.5px;color:#52514e;margin-top:14px">Biggest single gap in the test (most were much smaller). Across all 30 blunders, Gemma averaged +0.94 points higher when told the player won.</div>
</div>
</body></html>'''

with sync_playwright() as p:
    exe = os.environ.get('CHROME_PATH')
    b = p.chromium.launch(executable_path=exe) if exe else p.chromium.launch()
    g = b.new_page(viewport={'width': 780, 'height': 600}, device_scale_factor=2)
    g.set_content(html)
    g.locator('#card').screenshot(path=f'{here}/bias.png')
    box = g.locator('#card').bounding_box()
    b.close()
print(f"Wrote {here}/bias.png ({int(box['width'])}x{int(box['height'])} @2x)")
