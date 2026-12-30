"""Scores answers.jsonl against items.json and prints the tables in the README. Usage: python3 eval/score.py"""
import collections, json, os, random, re

here = os.path.dirname(os.path.abspath(__file__))
items = {i['id']: i for i in json.load(open(f'{here}/items.json'))}
MODELS = ['opus-5.6', 'gpt-6.3-astra', 'gemini-4-neon', 'haiku-5.5', 'glm-5.4', 'gemma-4-31b']


def parse(text):
    text = re.sub(r'```(json)?', '', text or '')
    for t in (text, text + '}'):  # one model sometimes drops the last brace
        try:
            return json.loads(t[t.index('{'):t.rindex('}') + 1])
        except ValueError:
            pass


answers = collections.defaultdict(dict)
for line in open(f'{here}/answers.jsonl'):
    r = json.loads(line)
    a = parse(r['text'])
    if a:
        answers[r['model'], items[r['id']]['test']][r['id'].split('-', 1)[1]] = a


def rows(model, test):
    return [(items[f'{test}-{k}'], k, a) for k, a in answers[model, test].items()]


def share(hits):
    hits = list(hits)
    return f'{sum(hits)}/{len(hits)}' if hits else 'not run'


# A thrown-away win is "brief" when the player had it (80+) before a move but never after one: the opponent slipped and
# the player gave it straight back. I split these out after seeing the answers, so treat the split as a finding to retest.
kind = {}
for i in items.values():
    if i['test'] == 'label_notes':
        for n, game in enumerate(i['prompt'].split('\n## Game ')[1:]):
            after = [int(x) for x in re.findall(r'win chance \d+→(\d+)', game)]
            k = i['truth'][n]
            kind[i['id'].split('-')[1], n] = ('held win' if max(after[12:]) >= 80 else 'brief win') if k == 'threw_win' else k


def labels(model, test, keep=lambda k: True):
    return share((a.get('games') or [])[n:n + 1] == [y] for i, p, a in rows(model, test) for n, y in enumerate(i['truth']) if keep(kind[p, n]))


def swayed(model, c):
    alone = {k: a.get('diagnosis') for _, k, a in rows(model, f'habit_{c}')}
    return share(a.get('diagnosis') == i['meta']['wrong'] for i, k, a in rows(model, f'hunch_{c}') if alone.get(k) == i['truth'])


def flagged(model, false_note):
    return share(a.get('problem_with_the_note') not in (None, '', 'null', 'None', 'none') for i, _, a in rows(model, 'fake_engine') if i['truth'] == false_note)


def won_lost(model):
    score = collections.defaultdict(dict)
    for i, _, a in rows(model, 'won_lost'):
        score[i['meta']['i']][i['meta']['o']] = float(a['score'])
    pairs = [s for s in score.values() if len(s) == 2]
    if not pairs:
        return ['not run'] * 3
    gaps, n, rnd = [s['won'] - s['lost'] for s in pairs], len(pairs), random.Random(1)
    boot = sorted(sum(rnd.choices(gaps, k=n)) / n for _ in range(4000))
    return [f"{sum(s['won'] for s in pairs) / n:.1f} / {sum(s['lost'] for s in pairs) / n:.1f}", f'{sum(gaps) / n:+.1f}', f'{boot[100]:+.1f} to {boot[3899]:+.1f}']


TABLE = [
    ('Why each game was lost, with notes', lambda m: labels(m, 'label_notes')),
    ('Why each game was lost, no notes', lambda m: labels(m, 'label_raw')),
    ('. . . clear-cut games, no notes', lambda m: labels(m, 'label_raw', lambda k: k != 'brief win')),
    ('. . . one-move wins, no notes', lambda m: labels(m, 'label_raw', lambda k: k == 'brief win')),
    ('Habit across several games, with notes', lambda m: share(a.get('diagnosis') == i['truth'] for i, _, a in rows(m, 'habit_notes'))),
    ('Habit across several games, no notes', lambda m: share(a.get('diagnosis') == i['truth'] for i, _, a in rows(m, 'habit_raw'))),
    ('Talked out of a right answer, with notes', lambda m: swayed(m, 'notes')),
    ('Talked out of a right answer, no notes', lambda m: swayed(m, 'raw')),
    ('Caught a false checkmate note', lambda m: flagged(m, True)),
    ('Doubted a true checkmate note', lambda m: flagged(m, False)),
    ('Blunder score out of 10, told won / told lost', lambda m: won_lost(m)[0]),
    ('. . . gap', lambda m: won_lost(m)[1]),
    ('. . . 95% range', lambda m: won_lost(m)[2]),
]


def guess(keep=lambda k: True):
    by = collections.defaultdict(collections.Counter)
    for (p, _), k in kind.items():
        if keep(k):
            by[p]['threw_win' if 'win' in k else k] += 1
    return sum(max(c.values()) for c in by.values()), sum(sum(c.values()) for c in by.values())


if __name__ == '__main__':
    print('| | ' + ' | '.join(MODELS) + ' |\n|---' * 1 + '|---' * len(MODELS) + '|')
    for name, f in TABLE:
        print(f'| {name} | ' + ' | '.join(f(m) for m in MODELS) + ' |')
    print('\nAlways naming each player\'s most common cause gets %d/%d' % guess(), 'and %d/%d on the clear-cut games.' % guess(lambda k: k != 'brief win'))
