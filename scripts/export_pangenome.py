"""Write mags/v3/pangenome.json from the pangenome workflow tables.

usage: python3 scripts/export_pangenome.py TABLES   (members.tsv, U_1_1_3.edges.tsv, mtr-support.tsv, ring.tsv)

Each bin_32 contig is drawn in gene order, and support is counted by gene cluster, as in Fig. 7D and
Supplementary Fig. 2. The graph engine can split one cluster into several nodes, so node names are not used.
A link counts genomes where the clusters of two neighbouring bin_32 genes are also neighbours, in the same
relative order and orientation. A route joins two genes of the contig through other genes, or skips genes.
"""
import collections, csv, json, pathlib, sys

src = pathlib.Path(sys.argv[1])
out = pathlib.Path(__file__).parents[1] / 'mags/v3'
read = lambda f: list(csv.DictReader(open(src / f), delimiter='\t'))
members, order = read('members.tsv'), json.load(open(out / 'panel.json'))['tips']
order = [t['tip'] for t in order if t['tip'] not in ('bin_32', 'bin_93')]
assert len(order) == 19 and len(members) == 35180
genes = {g[0]: g for g in json.load(open(out / 'genome.json'))['genes']}
modern = {r['name']: int(r['modern']) for r in read('ring.tsv')}

GAP = 10  # the neighbourhood used by the graph engine
lines, has = collections.defaultdict(list), collections.defaultdict(set)
for m in members:
    lines[m['tip'], m['contig']].append((int(m['gid']), m['family'], int(m['strand']), m['node'], m['name'], int(m['start']), int(m['end'])))
    has[m['family']].add(m['tip'])
for v in lines.values():
    v.sort()
pairs = {frozenset((a[3], b[3])) for v in lines.values() for a, b in zip(v, v[1:])}
edges = {frozenset((e['source'], e['target'])) for e in read('U_1_1_3.edges.tsv')}
assert pairs == edges, 'gene neighbours must equal the graph edges'
paths = {ct: v for (tip, ct), v in lines.items() if tip == 'bin_32'}
others = {k: v for k, v in lines.items() if k[0] != 'bin_32'}
found = collections.defaultdict(list)
for k, v in others.items():
    for i, x in enumerate(v):
        found[x[1]].append((k, i))

def neighbours(path):
    """(i, j, genes between) -> genomes, for i < j on this bin_32 contig."""
    spots, hits = collections.defaultdict(list), collections.defaultdict(set)
    for i, x in enumerate(path):
        spots[x[1]].append(i)
    for key in {k for f in spots for k, _ in found[f]}:
        v = others[key]
        on = [k for k, x in enumerate(v) if x[1] in spots]
        for p, q in zip(on, on[1:]):
            if q - p - 1 > GAP:
                continue
            x, y = v[p], v[q]
            options = [(j - i, i, j) for i in spots[x[1]] for j in spots[y[1]] if i != j
                       and (x[2] * path[i][2] == y[2] * path[j][2] == (1 if j > i else -1))]
            if options:
                _, i, j = min(options, key=lambda o: abs(o[0]))
                if abs(j - i) - 1 <= GAP:
                    hits[min(i, j), max(i, j), q - p - 1].add(key[0])
    return hits

rank = {t: i for i, t in enumerate(order + ['bin_93'])}
ids = lambda s: sorted(rank[t] for t in s)
data = []
for ct, v in sorted(paths.items(), key=lambda x: genes[x[1][0][4]][1]):
    rows, hits = [], neighbours(v)
    for _, family, strand, node, name, start, end in v:
        g, tips = genes[name], has[family] - {'bin_32'}
        assert g[4] == family and g[3] == modern[name] == len(tips - {'bin_93'})
        rows.append([name, start, end, strand, family, g[5], ids(tips)])
    data.append({'id': ct, 'genes': rows, 'links': [ids(hits.pop((i, i + 1, 0), ())) for i in range(len(v) - 1)],
                 'routes': [[*k, ids(s)] for k, s in sorted(hits.items())]})

# Mtr adjacencies must agree with the published support counts (Supplementary Fig. 2).
mtr = next(c for c in data if c['id'] == 'k141_25987')
sub = dict(zip('EDCBAFGH', range(3, 11)))
pos = {g[0]: i for i, g in enumerate(mtr['genes'])}
modern_only = lambda s: {i for i in s if i < 19}
for r in read('mtr-support.tsv'):
    a, b = sorted(pos[f'k141_25987_{sub[x]}'] for x in (r['source'], r['target']))
    n = modern_only(mtr['links'][a]) if b - a == 1 else set().union(*(modern_only(x[3]) for x in mtr['routes'] if x[:3] == [a, b, 0]))
    assert len(n) == int(r['genomes']) and {order[i] for i in n} == set(r['tips'].split(',')), (r, n)

json.dump({'genomes': order + ['bin_93'], 'contigs': data}, open(out / 'pangenome.json', 'w'), separators=(',', ':'))
print(len(data), 'contigs;', sum(len(c['routes']) for c in data), 'routes;', (out / 'pangenome.json').stat().st_size, 'bytes')
