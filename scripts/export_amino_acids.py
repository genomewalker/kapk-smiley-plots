"""Write mags/v3/amino-acids.json from Supplementary Data 1.

usage: python3 scripts/export_amino_acids.py DIR   (All-positions-20.tsv.gz and All-genes.tsv)

Each gene has a run-length string of position classes and the residues at its variable positions.
A gene without variable positions has a row per genome instead, to show what was compared:
m same as bin_32, d different at a position that was not compared, u bin_32 is uncertain, - no call.
"""
import collections, csv, gzip, itertools, json, pathlib, sys

src = pathlib.Path(sys.argv[1])
out = pathlib.Path(__file__).parents[1] / 'mags/v3'
order = [t['tip'] for t in json.load(open(out / 'panel.json'))['tips'] if t['tip'] not in ('bin_32', 'bin_93')]
code = {'all match': 'm', 'shared variable': 's', 'no modern match': 'n', 'regional coverage incomplete': 'r', 'no modern call': 'c', 'reference excluded': 'x'}
rows = collections.defaultdict(list)
with gzip.open(src / 'All-positions-20.tsv.gz', 'rt') as f:
    for r in csv.DictReader(f, delimiter='\t'):
        rows[r['gene']].append((int(r['position']), code[r['status']], r['bin_32'], ''.join(r[t] for t in order), r['bin_93'], int(r['matches']), int(r['called'])))
symbol = {g[0]: g[5] for g in json.load(open(out / 'genome.json'))['genes']}
def runs_of(text):
    return ''.join(c + str(len(list(g))) for c, g in itertools.groupby(text))
def call(ref, c, aa):
    return '-' if aa == '-' else 'u' if c == 'x' else 'm' if aa == ref else 'd'
data, rowwise, total = [], {}, collections.Counter()
for g in csv.DictReader(open(src / 'All-genes.tsv'), delimiter='\t'):
    v = sorted(rows.pop(g['gene']))
    assert [x[0] for x in v] == list(range(1, len(v) + 1)) and len(v) == int(g['aa']), g['gene']
    classes = ''.join(x[1] for x in v)
    n = collections.Counter(classes)
    total += n
    for k, c in code.items():
        assert n[c] == int(g[k] or 0), (g['gene'], k)
    sites = []
    for pos, c, aa, calls, b93, matches, called in v:
        if c in 'sn':
            assert len(calls) == 19 and calls.count(aa) == matches and 19 - calls.count('-') == called
            sites.append([pos, aa, calls, b93])
    if not sites:
        lines = [runs_of(call(x[2], x[1], x[3][i]) for x in v) for i in range(19)] + [runs_of(call(x[2], x[1], x[4]) for x in v)]
        rowwise[g['gene']] = [lines, [[x[0], x[2], x[4]] for x in v if x[1] == 'm' and x[4] not in ('-', x[2])]]
    data.append([g['gene'], int(g['start']), int(g['end']), g['family'], g['KO'], g['annotation'], symbol[g['gene']], len(v), n['m'] + n['s'] + n['n'], runs_of(classes), sites])
assert not rows and len(data) == 2079
assert (sum(total.values()), total['m'], total['s'], total['n']) == (484288, 316113, 12504, 220)
assert len(rowwise) == 793 and sum(len(r[1]) for r in rowwise.values()) == 28
json.dump({'genomes': order, 'genes': data, 'rows': rowwise}, open(out / 'amino-acids.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print(len(data), 'genes;', sum(g[8] > 0 for g in data), 'comparable;', sum(len(g[10]) > 0 for g in data), 'variable;', max((len(g[10]), g[0], g[5]) for g in data), (out / 'amino-acids.json').stat().st_size, 'bytes')
