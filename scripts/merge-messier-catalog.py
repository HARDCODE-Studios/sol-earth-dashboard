#!/usr/bin/env python3
"""Merge the full Messier catalog into data/constellations/sky-catalog.json."""

import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data", "constellations")
CATALOG = os.path.join(DATA, "sky-catalog.json")
MESSIER = os.path.join(DATA, "messier.json")

TYPE_MAP = {
    "gc": "gc",
    "oc": "oc",
    "pn": "pn",
    "snr": "neb",
    "sfr": "neb",
    "rn": "neb",
    "dn": "dn",
    "s": "gal",
    "e": "gal",
    "i": "gal",
    "pos": "oc",
}

KEEP_IDS = {
    "LMC", "SMC", "NGC 5139", "NGC 104", "NGC 3372", "NGC 4755", "Coalsack",
    "IC 2602", "NGC 3532", "Mel 25", "NGC 5128", "IC 2391", "NGC 2070", "NGC 4103",
}


def messier_rows():
    raw = json.loads(open(MESSIER, encoding="utf-8").read())
    rows = []
    for feat in raw["features"]:
        props = feat["properties"]
        lon, dec = feat["geometry"]["coordinates"]
        ra = lon + 360.0 if lon < 0 else lon
        mid = props.get("name") or feat.get("id")
        alt = (props.get("alt") or "").replace("´", "'").strip()
        desig = (props.get("desig") or "").strip()
        name = alt or desig or mid
        kind = TYPE_MAP.get(str(props.get("type") or "").lower(), "neb")
        mag = float(props.get("mag") or 99)
        rows.append([
            round(ra, 3),
            round(float(dec), 3),
            round(mag, 1),
            kind,
            mid,
            name,
            desig,
        ])
    rows.sort(key=lambda r: int(str(r[4]).lstrip("M") or 0))
    return rows


def main():
    catalog = json.loads(open(CATALOG, encoding="utf-8").read())
    extras = []
    for row in catalog.get("dsos", []):
        oid = row[4] if len(row) > 4 else ""
        if oid in KEEP_IDS:
            extras.append(row[:6] if len(row) >= 6 else row)

    dsos = messier_rows() + extras
    catalog["dsos"] = dsos
    catalog["meta"]["dsoCount"] = len(dsos)
    catalog["meta"]["messierCount"] = 110
    with open(CATALOG, "w", encoding="utf-8") as fh:
        json.dump(catalog, fh, separators=(",", ":"), ensure_ascii=False)
    print(f"Wrote {len(dsos)} DSOs ({len(extras)} southern extras) to {CATALOG}")


if __name__ == "__main__":
    main()
