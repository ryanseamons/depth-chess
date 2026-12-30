"""How often each AI names the same losing move a person did. Usage: python3 eval/human/score.py"""
import json, os, re, sys
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(here))
from score import ORDER, boot, parse, plain

items = json.load(open(f'{here}/items.json'))
got = {}
for line in open(f'{here}/answers.jsonl') if os.path.exists(f'{here}/answers.jsonl') else []:
    r = json.loads(line)
    if parse(r.get('text')) or (r['model'], r['id'], r['rep']) not in got:
        got[r['model'], r['id'], r['rep']] = parse(r.get('text'))


def picks(item, answer):
    """The half-moves it picked. A pick only counts if that move was really played there by the player who lost."""
    out, san = [], item['meta']['san'].split(' ')
    for p in (answer.get('picks') or [])[:3]:
        try:
            i = (int(re.match(r'\d+', str(p['move']))[0]) - 1) * 2 + (item['meta']['you'] == 'b')
            out.append(i if i >= 0 and plain(san[i]) == plain(p.get('san')) else None)
        except (KeyError, IndexError, TypeError, ValueError, AttributeError):
            out.append(None)
    return out


def row(name, get, reps=(1,)):
    first, any3, sf = {}, {}, {}
    for i in items:
        for n in reps:
            p = get(i, n)
            first.setdefault(i['id'], []).append(p[:1] == [i['truth']])
            any3.setdefault(i['id'], []).append(i['truth'] in p)
            sf.setdefault(i['id'], []).append(p[:1] == i['meta']['stockfish'][:1])
    f = lambda b: '{:.0f}% ({:.0f}-{:.0f})'.format(*(100 * x for x in b))
    print(f'| {name} | {f(boot(first))} | {f(boot(any3))} | {f(boot(sf))} |')


print(f'{len(items)} games\n\n| | Top pick is the move the person named | One of three picks is | Top pick is Stockfish\'s biggest drop |\n|---|---|---|---|')
for m in ORDER:
    reps = [n for n in (1, 2) if all((m, i['id'], n) in got for i in items)]
    if reps:
        row(m, lambda i, n: picks(i, got[m, i['id'], n]), reps)
row("Stockfish's biggest drops", lambda i, n: i['meta']['stockfish'])
row('Biggest loss of pieces', lambda i, n: i['meta']['pieces'])
g = sum(1 / i['meta']['mine'] for i in items) / len(items)
print(f'\nGuessing a move at random: {100 * g:.0f}%')
k = [i for i in items if i['meta']['kind']]
print('My answer key gives', len(k), 'of these games a kind of loss. The move the person named is one the key would accept as evidence in', sum(i['truth'] in i['meta']['key'] for i in k))
for t in ('opening', 'threw_win', 'one_move'):
    x = [i for i in k if i['meta']['kind'] == t]
    print(f"  {t}: {sum(i['truth'] in i['meta']['key'] for i in x)} of {len(x)}")
print('Stockfish says the named move cost at least 10 points of win chance in', sum(i['meta']['lost'] >= 10 for i in items), 'of', len(items))
