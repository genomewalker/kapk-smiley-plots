"""Export genome-wide profiles and the focal-contig controls. Requires the Figure 7 export."""

import csv
import gzip
import hashlib
import json
from pathlib import Path
import sys
import openpyxl

data, section = map(Path, sys.argv[1:])
out = Path(__file__).resolve().parents[1] / "mags/v3"
panel = json.loads((out / "panel.json").read_text())
genomes = ["bin_32", "bin_93"]
libraries = ["S13", "S16", "S17"]


def checked(folder, file):
    directory = section / folder
    manifest = {
        line.split()[1].removeprefix("./"): line.split()[0]
        for line in (directory / "SHA256SUMS").read_text().splitlines()
        if line
    }
    path = directory / file
    assert hashlib.sha256(path.read_bytes()).hexdigest() == manifest[file], file
    return path


def rows(path):
    with path.open() as f:
        return list(csv.DictReader(f, delimiter="\t"))


def collect(file):
    values = rows(checked("amber-independent", file + ".interior_damage.tsv"))
    assert len(values) == 50
    return {
        (r["end"], int(r["rank"])): (int(r["mismatches"]), int(r["opportunities"]))
        for r in values
    }


profiles = {}
for lib in ["119_50"] + libraries:
    profiles[("bin_32" if lib == "119_50" else "bin_93", lib, "amber_interior")] = (
        collect(lib)
    )
profiles["bin_93", "pool", "amber_interior"] = {
    key: tuple(
        sum(x)
        for x in zip(
            *(profiles["bin_93", lib, "amber_interior"][key] for lib in libraries)
        )
    )
    for key in profiles["bin_93", "S13", "amber_interior"]
}
for r in rows(checked("smiley-internal", "profiles.tsv")):
    if r["cohort"] == "all" and r["method"] in (
        "internal",
        "heldout",
        "polished",
        "raw",
    ):
        k = (r["genome"], r["lib"], r["method"])
        profiles.setdefault(k, {})[
            ({"L": "5p", "R": "3p"}[r["end"]], int(r["pos"]))
        ] = (int(r["events"]), int(r["n"]))
book = openpyxl.load_workbook(
    next(data.glob("supplement-inputs/**/Contig-damage.xlsx")),
    read_only=True,
    data_only=True,
)
records = iter(book["All controls"].values)
keys = next(records)
control = [dict(zip(keys, r)) for r in records]
lookup = {
    (r["bin"], r["library"], r["method"]): r for r in control if r["scope"] == "all"
}
assert len(profiles) == 37
for k, p in profiles.items():
    expected = lookup[k]
    for end in ("5p", "3p"):
        assert sorted(i for e, i in p if e == end) == list(
            range(1, 26 if k[2] == "amber_interior" else 16)
        )
        for index, suffix in enumerate(("k", "n")):
            assert p[end, 1][index] == expected["first" + end + suffix], (
                k,
                end,
                p[end, 1],
                expected,
            )
            assert (
                sum(p[end, i][index] for i in range(11, 16))
                == expected["inner" + end + suffix]
            ), k
    assert all(0 <= v[0] <= v[1] for v in p.values())


def assembly(name):
    raw = gzip.decompress((out / (name + ".fa.gz")).read_bytes())
    tip = next(t for t in panel["tips"] if t["tip"] == name)
    assert hashlib.sha256(raw).hexdigest() == tip["sequence_sha256"]
    contigs = []
    for block in raw.upper().split(b">")[1:]:
        lines = block.splitlines()
        seq = b"".join(lines[1:])
        assert set(seq) <= set(b"ACGTN")
        contigs.append(
            (
                lines[0].decode().lower().split()[0],
                len(seq),
                seq.count(b"N"),
                seq.count(b"G") + seq.count(b"C"),
            )
        )
    contigs.sort(key=lambda c: -c[1])
    length = sum(t[1] for t in contigs)
    assert (
        length == tip["bp"]
        and len(contigs) == tip["contigs"]
        and length - sum(t[2] for t in contigs) == tip["acgt"]
    )
    return contigs


stats = {name: assembly(name) for name in genomes}
with (out / "Contig-stats.tsv").open("w") as stream:
    writer = csv.writer(stream, delimiter="\t", lineterminator="\n")
    writer.writerow(["genome", "contig", "length_bp", "N", "GC_bases"])
    for name in genomes:
        writer.writerows((name, *values) for values in stats[name])
with (out / "Damage-profiles.tsv").open("w") as stream:
    writer = csv.writer(stream, delimiter="\t", lineterminator="\n")
    writer.writerow(
        ["genome", "library", "method", "end", "rank", "events", "eligible"]
    )
    for key, p in profiles.items():
        writer.writerows((*key, *idx, *counts) for idx, counts in sorted(p.items()))
for folder, file in [("smiley-internal", "Smiley.pdf")]:
    (out / file).write_bytes(checked(folder, file).read_bytes())
(out / "damage.json").write_text(
    json.dumps(
        dict(
            stats=stats,
            control=control,
            profiles={
                "/".join(k): {
                    end: [p[e, i] for e, i in sorted(p) if e == end]
                    for end in ["5p", "3p"]
                }
                for k, p in profiles.items()
            },
        ),
        separators=(",", ":"),
        allow_nan=False,
    )
    + "\n"
)
print(
    "Verified",
    len(profiles),
    "profiles against workbook and",
    sum(map(len, stats.values())),
    "contigs",
)
