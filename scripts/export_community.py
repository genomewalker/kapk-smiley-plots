"""Export both whole-assembly partitions. Keys are unique across runs."""

import argparse
import csv
import gzip
import hashlib
import json
import shutil
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "mags"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("manifest", type=Path)
parser.add_argument("genomes", type=Path)
parser.add_argument("--catalogue", type=Path)
parser.add_argument("--workbook", type=Path)
args = parser.parse_args()
out = root / "data" / "assemblies"
out.mkdir(parents=True, exist_ok=True)
if bool(args.catalogue) != bool(args.workbook):
    parser.error("Supply both the catalogue and its S19 workbook")


def read(path):
    with path.open() as f:
        rows = list(csv.DictReader(f, delimiter="\t"))
    index = {r["Name"]: r for r in rows}
    if len(rows) != 185 or len(index) != len(rows):
        raise ValueError(f"Unexpected record count or duplicate in {path}")
    return index


manifest = read(args.manifest)
for group, n in [("119_50", 53), ("long_unmerged", 132)]:
    if sum(r["collection"] == group for r in manifest.values()) != n:
        raise ValueError(group)


def prepare(key):
    r = manifest[key]
    if key != r["collection"] + "__" + r["bin"] or Path(key).name != key:
        raise ValueError(key)
    raw = (args.genomes / (key + ".fa")).read_bytes()
    if hashlib.sha256(raw).hexdigest() != r["sha256"]:
        raise ValueError(key)
    dst = out / (key + ".fa.gz")
    if not dst.exists():
        dst.write_bytes(gzip.compress(raw, compresslevel=5, mtime=0))
    if gzip.decompress(dst.read_bytes()) != raw:
        raise ValueError(f"Unexpected download content {key}")


with ThreadPoolExecutor(max_workers=8) as pool:
    list(pool.map(prepare, manifest))
if {p.name for p in out.glob("*.fa.gz")} != {k + ".fa.gz" for k in manifest}:
    raise ValueError("Stale FASTA found in export")
print("Verified", len(manifest), "raw bin downloads")
if not args.catalogue:
    raise SystemExit(0)

info = read(args.catalogue)
if set(info) != set(manifest):
    raise ValueError("Unexpected bins in table")
records = []
for k, r in info.items():
    if not all(r[key] == value for key, value in manifest[k].items()):
        raise ValueError(k)
    records.append(
        dict(
            key=k,
            collection=r["collection"],
            bin=r["bin"],
            size=int(r["bp"]),
            contigs=int(r["contigs"]),
            n50=int(r["n50"]),
            longest=int(r["longest"]),
            completeness=float(r["completeness"]),
            contamination=float(r["contamination"]),
            model=r["model"],
            taxonomy=r["taxonomy"],
            excluded=r.get("gtdb_filter", ""),
            gunc=r["gunc_pass"],
            level=r["gunc_level"],
            quality=(
                "High"
                if r["meets_90_5"] == "1"
                else "Medium" if r["meets_50_10"] == "1" else "Below"
            ),
            gc=float(r["gc_fraction"]),
            coverage=float(r["mean_coverage"]),
            ct=float(r["AMBER_ct_1p"]),
            ga=float(r["AMBER_ga_1p"]),
            a5=float(r["AMBER_amplitude_5p"]),
            a3=float(r["AMBER_amplitude_3p"]),
            damage=r["AMBER_damage_class"],
            revision=r["AMBER"],
            file=k + ".fa.gz",
            figure=k in ("119_50__bin_32", "long_unmerged__bin_93"),
        )
    )
profiles = {}
with (root / "v3/Bin-damage.tsv").open() as f:
    for r in csv.DictReader(f, delimiter="\t"):
        rate = round(int(r["mismatches"]) / int(r["eligible_bases"]), 4)
        profiles.setdefault((r["Name"], r["end"]), []).append(rate)
for r in records:
    r["d5"], r["d3"] = (profiles[r["key"], end] for end in ("5p_CT", "3p_GA"))
(root / "v3/community.json").write_text(
    json.dumps(records, separators=(",", ":"), allow_nan=False) + "\n"
)
shutil.copyfile(args.catalogue, root / "v3/Community.tsv")
shutil.copyfile(args.workbook, root / "v3/sup_table_7.xlsx")
