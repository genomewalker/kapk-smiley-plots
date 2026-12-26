"""Rebuild the static Figure 7 explorer from the publication replay and artwork."""

from pathlib import Path
import csv
import gzip
import hashlib
import json
import shutil
import sys
import openpyxl
import ast
from PIL import Image

base, figure, work = map(Path, sys.argv[1:])
plot = base / "frozen/plot"
expected = base / "expected"
out = Path(__file__).resolve().parents[1] / "mags/v3"
out.mkdir(parents=True, exist_ok=True)


def rows(name, parent=plot):
    with (parent / (name + ".tsv")).open() as stream:
        return list(csv.DictReader(stream, delimiter="\t"))


def save(name, value):
    (out / (name + ".json")).write_text(
        json.dumps(value, separators=(",", ":"), allow_nan=False) + "\n"
    )


def keyed(table, key):
    result = {row[key]: row for row in table}
    assert len(result) == len(table)
    return result


tips = rows("Tree-order", figure)
ids = [r["tip"] for r in tips]
assert len(ids) == 21 and ids[-2:] == ["bin_93", "bin_32"]
qc = keyed(rows("QC"), "tip")
for t in tips:
    name = t["tip"]
    path = base / "data/genomes" / (name + ".fa")
    raw = path.read_bytes()
    assert (
        hashlib.sha256(raw).hexdigest() == t["sequence_sha256"] == qc[name]["sha256"]
    ), name
    t.update(
        bp=int(qc[name]["bp"]), acgt=int(qc[name]["ACGT"]), contigs=raw.count(b">")
    )
    if name.startswith("bin_"):
        (out / (name + ".fa.gz")).write_bytes(gzip.compress(raw, mtime=0))

matrix = keyed(rows("Tree-identity", expected), "MAG")
for a in ids:
    for b in ids:
        assert matrix[a][b] == matrix[b][a]
pairs = []
for r in rows("reciprocal"):
    a, b = r["a"], r["b"]
    if a in ids and b in ids:
        assert abs(float(matrix[a][b]) - float(r["NUCmer_identity"])) < 1e-6
        pairs.append(
            [a, b, float(matrix[a][b]), float(r["callable_a"]), float(r["callable_b"])]
        )
assert len(pairs) == 210
sites = rows("map-sites")
for s in sites:
    s["tips"] = [r["tip"] for r in tips if r["genome"] in s["genomes"].split(",")]
assert sorted(x for s in sites for x in s["tips"]) == sorted(ids)
lines = [[]]
for r in rows("coast"):
    if r["x"] == "NA" or r["y"] == "NA":
        lines.append([])
    else:
        lines[-1].append([round(float(r["x"]), 3), round(float(r["y"]), 3)])
save("coast", [v for v in lines if len(v) > 1])
nodes = rows("node-ages-Ma")
assert {t["tree"] for t in tips} == {
    n["label"]
    for n in nodes
    if n["left"] == "0" and not n["label"].startswith("outgroup")
}
coverage = keyed(rows("Comparison-coverage"), "MAG")
book = openpyxl.load_workbook(
    next(base.glob("supplement-inputs/**/Contig-damage.xlsx")),
    data_only=True,
    read_only=True,
)
records = iter(book["All controls"].values)
keys = next(records)
damage = [
    dict(zip(keys, r)) for r in records if r[4] == "amber_interior" and r[1] == "all"
]
assert len(damage) == 5
save(
    "panel",
    dict(
        tips=tips,
        pairs=pairs,
        sites=sites,
        nodes=nodes,
        clocks=rows("Clock", expected),
        coverage=coverage,
        breadth=rows("Panel-breadth"),
        damage=damage,
    ),
)
order = [
    r["MAG"]
    for r in sorted(rows("Ring-order"), key=lambda r: int(r["rank_from_inside"]))
] + ["bin_93"]
assert order == ids[:-1]
windows = []
for w, b, i in zip(
    rows("Window-states"), rows("Window-bases"), rows("Window-identity"), strict=True
):
    assert all(w[k] == b[k] == i[k] for k in ["ct", "start", "len"])
    calls = [int(b[k]) for k in order]
    identity = [None if i[k] == "NA" else round(float(i[k]), 7) for k in order]
    # start is zero-based in the concatenation. start_bp is one-based within the contig.
    assert int(w["start"]) == (windows[-1][3] - 1 + windows[-1][2] if windows else 0)
    assert int(w["end_bp"]) == int(w["start_bp"]) + int(w["len"]) - 1
    windows.append(
        [
            w["ct"],
            int(w["start_bp"]) - 1,
            int(w["len"]),
            int(w["start"]) + 1,
            int(w["comparable"]),
            int(w["nonsyn"]),
            int(w["no modern match"]),
            int(b["callable"]),
            calls,
            identity,
        ]
    )
assert len(windows) == 3815 and len(set(w[0] for w in windows)) == 381
assert sum(w[2] for w in windows) == tips[-1]["bp"]
print(
    "Windows, comparable, variable, unmatched:",
    len(windows),
    *[sum(w[j] for w in windows) for j in (4, 5, 6)],
)
assert [sum(w[j] for w in windows) for j in (4, 5, 6)] == [328837, 12724, 220]
for j, name in enumerate(order):
    assert sum(w[9][j] is not None for w in windows) == int(coverage[name]["plotted"])
graph = keyed(rows("graph/ring", expected), "name")
genes = []
for r in rows("ordered-genes"):
    g = graph[r["name"]]
    assert g["modern"] == r["modern"]
    genes.append(
        [
            r["name"],
            int(r["from"]),
            int(r["to"]),
            int(r["modern"]),
            g["family"],
            r["model"],
        ]
    )
save("genome", dict(order=order, windows=windows, genes=genes))
calls = rows("Figure-sites", expected)
highlights = {(r["group"], r["pos"]): r for r in rows("Highlighted-residues", expected)}
for protein in ["Mtr8", "TyrRS", "MCM"]:
    # PyMOL projects before structure.py crops the two monomers.
    sticks = Image.open(work / (protein + "-sticks.png")).convert("RGBA")
    artwork = Image.open(work / (protein + "-outlined.png")).convert("RGBA")
    width, height = sticks.size
    dx = dy = 0
    if protein != "Mtr8":
        line = next(
            l
            for l in (work / (protein + ".log")).read_text().splitlines()
            if l.startswith(f"{protein} {width} {height} (")
        )
        box = ast.literal_eval(line[line.index("(") : line.index(")") + 1])
        stickbox = sticks.getbbox()
        margin = round(width * 0.018)
        dx = min(box[0], stickbox[0]) - margin
        dy = min(box[1], stickbox[1]) - margin
        assert artwork.size == (
            max(box[2], stickbox[2]) + margin - dx,
            max(box[3], stickbox[3]) + margin - dy,
        )
    projection = {(r["group"], r["pos"]): r for r in rows(protein + "-coords", work)}
    for r in calls:
        key = r["group"], r["pos"]
        if key in projection and key in highlights:
            p = projection[key]
            assert highlights[key]["aa"] == r["aa"] and p["variable"] == "True"
            x, y = float(p["cx"]) * width, (1 - float(p["cy"])) * height
            assert sticks.getpixel((round(x), round(y)))[3] >= 128
            assert artwork.getpixel((round(x) - dx, round(y) - dy))[3] >= 128
            r.update(
                model=protein,
                x=(x - dx) / artwork.width,
                y=(y - dy) / artwork.height,
                plddt=highlights[key]["pLDDT"],
            )
    shutil.copyfile(work / (protein + "-outlined.png"), out / (protein + ".png"))
    shutil.copyfile(figure / ("bin32-" + protein + ".pdb"), out / (protein + ".pdb"))
assert len(calls) == 74 and sum("model" in r for r in calls) == 62
for r in calls:
    pos = int(r["left_bp"] if r["strand"] == "1" else r["right_bp"])
    hit = [w for w in windows if w[0] == r["contig"] and w[1] < pos <= w[1] + w[2]]
    assert len(hit) == 1 and hit[0][5] > 0
    w = hit[0]
    assert any(
        g[0] == r["gene"] and g[1] <= w[3] + w[2] - 1 and g[2] >= w[3] for g in genes
    )
    assert sum(r[t] == r["aa"] for t in ids[:-2]) == int(r["matches"])
save("residues", calls)
for name in [
    "Tree-order.tsv",
    "Tree-identity.tsv",
    "Clock.tsv",
    "Figure-sites.tsv",
    "Highlighted-residues.tsv",
]:
    shutil.copyfile((figure if name == "Tree-order.tsv" else expected) / name, out / name)
shutil.copyfile(figure / "Figure-7.pdf", out / "Methanoflorens-figure.pdf")
legend = (figure / "Legend.md").read_text().split("## Supplementary Data")[0].strip()
legend = legend.replace("expanded assembly", "extended assembly").replace(
    "native", "original"
)
legend = legend.replace(
    "59.1% of unmasked bin_32 bases aligned to each modern MAG and 93.1%",
    "57.9% of the full bin_32 sequence aligned to each modern MAG and 91.2%",
)
(out / "Legend.md").write_text(legend + chr(10))
