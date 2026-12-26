"""Publish checked Section 5 AMBER and metaDMG results in the local preview."""

from pathlib import Path
import csv
import json
import shutil
import sys
import zipfile

src = Path(sys.argv[1])
v3 = Path(__file__).resolve().parents[1] / "mags" / "v3"


def rows(name):
    with (src / (name + ".tsv")).open() as f:
        return list(csv.DictReader(f, delimiter="\t"))


profiles = json.loads((v3 / "damage.json").read_text())["profiles"]
panel = json.loads((v3 / "panel.json").read_text())
for r in rows("AMBER-profiles"):
    data = profiles[r["genome"] + "/" + r["library"] + "/amber_interior"]
    assert data[r["end"]][int(r["rank"]) - 1] == [
        int(r["events"]),
        int(r["eligible"]),
    ], r
for r in rows("AMBER-counts"):
    (old,) = [
        o
        for o in panel["damage"]
        if o["bin"] == r["genome"] and o["library"] == r["library"]
    ]
    assert all(
        int(r[k]) == old[x]
        for k, x in [
            ("first_both_events", "events"),
            ("first_both_eligible", "eligible"),
            ("inner_both_events", "rank11_15_events"),
            ("inner_both_eligible", "rank11_15_eligible"),
        ]
    )
local = rows("metaDMG-local")
ref = [r for r in local if r["genome"] == "bin_32" and r["ends"] == "both"]
assert len(ref) == 381 and all(r["above_threshold"] == "True" for r in ref)
obj = {
    "models": rows("AMBER-models"),
    "fits": rows("metaDMG-global"),
    "eligible": len(ref),
}
assert len(obj["models"]) == len(obj["fits"]) == 4
for file in ["sup_table_26.xlsx", "Table-26-data.zip"]:
    with zipfile.ZipFile(src / file) as z:
        assert z.testzip() is None
    shutil.copyfile(src / file, v3 / file)
(v3 / "authentication.json").write_text(json.dumps(obj, indent=2) + "\n")
