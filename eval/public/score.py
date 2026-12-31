"""Scores the public-datasets follow-up (Lichess motifs with Stockfish's line + ChessQA hard commentary).
Usage: python3 eval/public/score.py"""
import collections, json, os, re, sys

here = os.path.dirname(os.path.abspath(__file__))
up = os.path.dirname(here)
sys.path.insert(0, up)
from score import ORDER, boot, collect, labels, load as load_main, parse

MOTIFS = ['fork', 'pin', 'skewer', 'discovered_attack', 'back_rank_mate', 'trapped_piece']
NORM = {
    'fork': 'fork', 'pin': 'pin', 'skewer': 'skewer',
    'discovered_attack': 'discovered_attack', 'discoveredattack': 'discovered_attack', 'discovered attack': 'discovered_attack',
    'back_rank_mate': 'back_rank_mate', 'backrankmate': 'back_rank_mate', 'back rank mate': 'back_rank_mate', 'back-rank mate': 'back_rank_mate',
    'trapped_piece': 'trapped_piece', 'trappedpiece': 'trapped_piece', 'trapped piece': 'trapped_piece',
}

items = json.load(open(f'{here}/items.json'))
got = {}
if os.path.exists(f'{here}/answers.jsonl'):
    for line in open(f'{here}/answers.jsonl'):
        r = json.loads(line)
        k = (r['model'], r['id'], r.get('rep', 1))
        if parse(r.get('text')) or k not in got:
            got[k] = parse(r.get('text'))


def motif_ok(item, ans):
    v = str(ans.get('motif') or '').strip().lower()
    return NORM.get(v, v) == item['truth']


def choice_ok(item, ans):
    v = str(ans.get('choice') or ans.get('answer') or '').strip().upper()
    m = re.match(r'^([ABCD])\b', v)
    return (m.group(1) if m else '') == item['truth']


def spearman(xs, ys):
    def rank(a):
        order = sorted(range(len(a)), key=lambda i: a[i])
        r = [0.0] * len(a)
        i = 0
        while i < len(a):
            j = i
            while j + 1 < len(a) and a[order[j + 1]] == a[order[i]]:
                j += 1
            avg = (i + j) / 2.0 + 1.0
            for k in range(i, j + 1):
                r[order[k]] = avg
            i = j + 1
        return r
    rx, ry = rank(xs), rank(ys)
    n = len(xs)
    mx, my = sum(rx) / n, sum(ry) / n
    num = sum((a - mx) * (b - my) for a, b in zip(rx, ry))
    den = (sum((a - mx) ** 2 for a in rx) * sum((b - my) ** 2 for b in ry)) ** 0.5
    return num / den if den else 0.0


def score_set(model, test, fn, reps):
    rows = {i['id']: [float(fn(i, got[model, i['id'], n])) for n in reps] for i in items if i['test'] == test}
    return boot(rows)


def main():
    motif_items = [i for i in items if i['test'] == 'motif']
    qa_items = [i for i in items if i['test'] == 'chessqa']
    models = [m for m in ORDER if any((m, i['id'], 1) in got for i in items)]
    pct = lambda b: f'{100 * b[0]:.0f}% ({100 * b[1]:.0f}-{100 * b[2]:.0f})'
    print(f'{len(motif_items)} Lichess motif items (with Stockfish line) + {len(qa_items)} ChessQA hard commentary items\n')
    print('| Model | Rounds | Lichess motif (with Stockfish line) | ChessQA hard commentary | Unreadable |')
    print('|---|---|---|---|---|')
    m_scores, q_scores, done_models = [], [], []
    for m in models:
        reps = [n for n in (1, 2) if all((m, i['id'], n) in got for i in items)]
        if not reps:
            continue
        mb = score_set(m, 'motif', motif_ok, reps)
        qb = score_set(m, 'chessqa', choice_ok, reps)
        bad = sum(not got[m, i['id'], n] for i in items for n in reps)
        print(f'| {m} | {reps} | {pct(mb)} | {pct(qb)} | {bad}/{len(items) * len(reps)} |')
        done_models.append(m)
        m_scores.append(mb[0])
        q_scores.append(qb[0])

    print('\nRandom guess baseline: 17% on Lichess motif (1/6), 25% on ChessQA (1/4)')

    if done_models:
        print('\nPer-motif accuracy (%):')
        print('| Model | ' + ' | '.join(MOTIFS) + ' |')
        print('|---|' + '---|' * len(MOTIFS))
        for m in done_models:
            reps = [n for n in (1, 2) if all((m, i['id'], n) in got for i in items)]
            cells = []
            for t in MOTIFS:
                sub = [i for i in motif_items if i['truth'] == t]
                acc = sum(motif_ok(i, got[m, i['id'], n]) for i in sub for n in reps) / (len(sub) * len(reps))
                cells.append(f'{100 * acc:.0f}%')
            print(f'| {m} | ' + ' | '.join(cells) + ' |')

        # Compare ranking against Depth's main no-notes eval
        main_items, main_got, _, main_reps = load_main(f'{up}/items.json', f'{up}/answers.jsonl')
        depth_scores = [boot(collect(main_items, main_got, m, main_reps, 'kind_raw', labels))[0] for m in done_models]
        if len(done_models) >= 3:
            print(f'\nRank correlation (Spearman rho) across {len(done_models)} models:')
            print(f'  Depth main (no notes) vs Lichess motif (with line): rho = {spearman(depth_scores, m_scores):.2f}')
            print(f'  Depth main (no notes) vs ChessQA hard commentary:   rho = {spearman(depth_scores, q_scores):.2f}')
            print(f'  Lichess motif vs ChessQA hard commentary:           rho = {spearman(m_scores, q_scores):.2f}')


if __name__ == '__main__':
    main()
