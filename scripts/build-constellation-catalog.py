#!/usr/bin/env python3
"""
Builds data/constellations/sky-catalog.json from public-domain / BSD-3-Clause
astronomical catalog data (d3-celestial / Hipparcos / IAU).
Run: python scripts/build-constellation-catalog.py
"""

import json
import math
import os
import urllib.request

BASE_URL = "https://raw.githubusercontent.com/ofrohn/d3-celestial/master/"
ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT_DIR, "data", "constellations")

CONSTELLATION_MEANINGS = {
    "And": "Chained Maiden",
    "Ant": "Air Pump",
    "Aps": "Bird of Paradise",
    "Aql": "Eagle",
    "Aqr": "Water Bearer",
    "Ara": "Altar",
    "Ari": "Ram",
    "Aur": "Charioteer",
    "Boo": "Herdsman",
    "CMa": "Great Dog",
    "CMi": "Little Dog",
    "CVn": "Hunting Dogs",
    "Cae": "Chisel",
    "Cam": "Giraffe",
    "Cap": "Sea Goat",
    "Car": "Keel",
    "Cas": "Queen Cassiopeia",
    "Cen": "Centaur",
    "Cep": "King Cepheus",
    "Cet": "Sea Monster",
    "Cha": "Chameleon",
    "Cir": "Compass",
    "Cnc": "Crab",
    "Col": "Dove",
    "Com": "Berenice's Hair",
    "CrA": "Southern Crown",
    "CrB": "Northern Crown",
    "Crt": "Cup",
    "Cru": "Southern Cross",
    "Crv": "Crow",
    "Cyg": "Swan",
    "Del": "Dolphin",
    "Dor": "Dolphinfish",
    "Dra": "Dragon",
    "Equ": "Little Horse",
    "Eri": "River Eridanus",
    "For": "Furnace",
    "Gem": "Twins",
    "Gru": "Crane",
    "Her": "Hercules",
    "Hor": "Pendulum Clock",
    "Hya": "Water Snake",
    "Hyi": "Little Water Snake",
    "Ind": "Indian",
    "LMi": "Little Lion",
    "Lac": "Lizard",
    "Leo": "Lion",
    "Lep": "Hare",
    "Lib": "Scales",
    "Lup": "Wolf",
    "Lyn": "Lynx",
    "Lyr": "Lyre",
    "Men": "Table Mountain",
    "Mic": "Microscope",
    "Mon": "Unicorn",
    "Mus": "Fly",
    "Nor": "Carpenter's Square",
    "Oct": "Octant",
    "Oph": "Serpent Bearer",
    "Ori": "Hunter",
    "Pav": "Peacock",
    "Peg": "Winged Horse",
    "Per": "Hero Perseus",
    "Phe": "Phoenix",
    "Pic": "Painter's Easel",
    "PsA": "Southern Fish",
    "Psc": "Fishes",
    "Pup": "Stern",
    "Pyx": "Mariner's Compass",
    "Ret": "Reticle",
    "Scl": "Sculptor",
    "Sco": "Scorpion",
    "Sct": "Shield",
    "Ser": "Serpent",
    "Sex": "Sextant",
    "Sge": "Arrow",
    "Sgr": "Archer",
    "Tau": "Bull",
    "Tel": "Telescope",
    "TrA": "Southern Triangle",
    "Tri": "Triangle",
    "Tuc": "Toucan",
    "UMa": "Great Bear",
    "UMi": "Little Bear",
    "Vel": "Sails",
    "Vir": "Maiden",
    "Vol": "Flying Fish",
    "Vul": "Fox",
}

CONSTELLATION_TIPS = {
    "Cru": "Four bright stars in a kite shape inside the Milky Way. The long axis points toward the South Celestial Pole; Rigil Kentaurus and Hadar point straight at it.",
    "Cen": "Wraps around Crux. Alpha Centauri (Rigil Kentaurus) and Beta Centauri (Hadar) are the famous Pointers leading straight to the Southern Cross.",
    "Car": "Home to Canopus, the second-brightest star in the sky, and the glowing Carina Nebula along the Milky Way.",
    "Vel": "Lies between Carina and Centaurus. Forms the False Cross together with two stars of Carina, just west of the real Southern Cross.",
    "Ori": "Unmistakable three-star Belt framed by reddish Betelgeuse and blue-white Rigel. In the Southern Hemisphere, Orion appears upside down.",
    "CMa": "Follow Orion's Belt away from Aldebaran to reach Sirius, the brightest night star in the sky.",
    "Sco": "Curving fishhook tail in the Milky Way anchored by bright red supergiant Antares. Overhead in southern winter evenings.",
    "Sgr": "Look for the Teapot asterism just east of Scorpius's stinger; the spout points directly toward the center of the Milky Way.",
    "Tau": "Follow Orion's Belt the opposite way from Sirius to orange Aldebaran, the V-shaped Hyades, and the Pleiades cluster.",
    "Gem": "Bright twins Castor and Pollux sit north-east of Orion, making two parallel lines of stars.",
    "Leo": "Look for the backward question mark (the Sickle) anchored by bright blue-white Regulus.",
    "Vir": "Follow the arc of the Big Dipper handle to Arcturus, then continue on to blue-white Spica.",
    "Boo": "Kite-shaped constellation anchored by bright orange Arcturus, fourth-brightest star in the night sky.",
    "Cyg": "Large Northern Cross flying along the Milky Way, led by bright Deneb at the tail.",
    "Lyr": "Compact parallelogram anchored by dazzling blue-white Vega, one corner of the Summer Triangle.",
    "Aql": "Diamond shape along the Milky Way led by Altair flanked closely by two fainter stars.",
    "Cas": "Distinctive W or M shape opposite the Big Dipper across the North Celestial Pole.",
    "UMa": "Contains the Big Dipper. Its two outer bowl stars (Dubhe and Merak) point straight to Polaris.",
    "UMi": "Little Dipper ending at Polaris, which sits less than a degree from the North Celestial Pole.",
    "Peg": "Large Great Square of four medium-bright stars, easiest guidepost of the autumn/spring evening sky.",
    "And": "Two curved chains of stars extending from one corner of the Great Square of Pegasus; hosts the Andromeda Galaxy (M31).",
    "PsA": "Anchored by lonely bright Fomalhaut, the brightest star in an otherwise dim patch of sky.",
    "Gru": "Graceful curved line of bright stars (Alnair and Tiaki) south of Fomalhaut.",
    "Eri": "Long winding river starting near Rigel in Orion and ending far south at bright Achernar.",
    "Pav": "Marked by bright Peacock (Alpha Pavonis), southeast of Scorpius and Ara.",
    "TrA": "Crisp bright triangle just south of Norma and east of Alpha Centauri.",
    "Tuc": "Hosts the Small Magellanic Cloud and the giant globular cluster 47 Tucanae.",
    "Dor": "Contains most of the Large Magellanic Cloud, a bright satellite galaxy visible to the naked eye.",
    "Crv": "Small distinct four-sided sail shape right beside Spica in Virgo.",
    "Aqr": "Sprawling zodiac constellation between Capricornus and Pisces, above Fomalhaut.",
    "Cap": "Wide arrowhead or smiling triangle east of Sagittarius.",
    "Lib": "Diamond of stars wedged between Virgo's Spica and Scorpius's claws.",
    "Oph": "Large pentagon perched right above Antares and Scorpius.",
    "Aur": "Pentagon north of Orion anchored by brilliant yellow Capella.",
    "Per": "Curved arc along the Milky Way between Cassiopeia and Taurus; contains eclipsing binary Algol.",
    "CMi": "Two bright stars east of Orion led by Procyon, forming the Winter Triangle with Sirius and Betelgeuse.",
}

CURATED_DSOS = [
    # [ra_deg, dec_deg, mag, type, id, name]
    [80.894, -69.756, 0.9, "gal", "LMC", "Large Magellanic Cloud"],
    [13.158, -72.800, 2.7, "gal", "SMC", "Small Magellanic Cloud"],
    [10.685, 41.269, 3.4, "gal", "M31", "Andromeda Galaxy"],
    [83.822, -5.391, 4.0, "neb", "M42", "Orion Nebula"],
    [56.750, 24.117, 1.6, "oc", "M45", "Pleiades"],
    [201.697, -47.480, 3.7, "gc", "NGC 5139", "Omega Centauri"],
    [6.024, -72.081, 4.1, "gc", "NGC 104", "47 Tucanae"],
    [161.265, -59.867, 1.0, "neb", "NGC 3372", "Carina Nebula"],
    [193.410, -60.360, 4.2, "oc", "NGC 4755", "Jewel Box Cluster"],
    [192.500, -63.000, 3.0, "dn", "Coalsack", "Coalsack Nebula"],
    [160.750, -64.400, 1.9, "oc", "IC 2602", "Southern Pleiades"],
    [166.600, -58.750, 3.0, "oc", "NGC 3532", "Wishing Well Cluster"],
    [268.467, -34.793, 3.3, "oc", "M7", "Ptolemy Cluster"],
    [265.083, -32.217, 4.2, "oc", "M6", "Butterfly Cluster"],
    [270.904, -24.387, 6.0, "neb", "M8", "Lagoon Nebula"],
    [270.675, -23.030, 6.3, "neb", "M20", "Trifid Nebula"],
    [130.100, 19.667, 3.7, "oc", "M44", "Beehive Cluster"],
    [34.750, 57.133, 3.7, "oc", "NGC 869", "Double Cluster"],
    [250.423, 36.460, 5.8, "gc", "M13", "Hercules Cluster"],
    [66.750, 15.867, 0.5, "oc", "Mel 25", "Hyades"],
    [23.462, 30.660, 5.7, "gal", "M33", "Triangulum Galaxy"],
    [201.365, -43.019, 6.8, "gal", "NGC 5128", "Centaurus A"],
    [279.100, -23.903, 5.1, "gc", "M22", "Sagittarius Cluster"],
    [129.917, -53.067, 2.5, "oc", "IC 2391", "Omicron Velorum Cluster"],
    [84.677, -69.100, 8.0, "neb", "NGC 2070", "Tarantula Nebula"],
    [186.650, -63.100, 4.9, "oc", "NGC 4103", "Crux Cluster"],
    [283.396, 33.029, 8.8, "pn", "M57", "Ring Nebula"],
    [299.901, 22.721, 7.5, "pn", "M27", "Dumbbell Nebula"],
]


def fetch_json(path):
    req = urllib.request.Request(
        BASE_URL + path, headers={"User-Agent": "SolGeoDashboard-ConstellationBuilder/1.0"}
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_text(path):
    req = urllib.request.Request(
        BASE_URL + path, headers={"User-Agent": "SolGeoDashboard-ConstellationBuilder/1.0"}
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return resp.read().decode("utf-8")


def norm_ra(lon):
    return round(lon % 360.0, 3)


def norm_dec(lat):
    return round(lat, 3)


def decimate_ring(ring, step):
    if len(ring) <= 12:
        return [[norm_ra(p[0]), norm_dec(p[1])] for p in ring]
    out = []
    for i in range(0, len(ring) - 1, step):
        out.append([norm_ra(ring[i][0]), norm_dec(ring[i][1])])
    return out


def main():
    print("Fetching d3-celestial catalog data...")
    stars_raw = fetch_json("data/stars.6.json")
    starnames_raw = fetch_json("data/starnames.json")
    con_names_raw = fetch_json("data/constellations.json")
    con_lines_raw = fetch_json("data/constellations.lines.json")
    con_bounds_raw = fetch_json("data/constellations.bounds.json")
    mw_raw = fetch_json("data/mw.json")

    # 1. Process stars
    stars = []
    for feat in stars_raw["features"]:
        sid = str(feat["id"])
        lon, dec = feat["geometry"]["coordinates"]
        ra = norm_ra(lon)
        dec = norm_dec(dec)
        props = feat["properties"]
        mag = round(float(props["mag"]), 2)
        bv_str = str(props.get("bv", "")).strip()
        try:
            bv = round(float(bv_str), 2) if bv_str else 0.0
        except ValueError:
            bv = 0.0
        info = starnames_raw.get(sid, {})
        name = (info.get("name") or "").strip()
        bayer = (info.get("bayer") or "").strip()
        con = (info.get("c") or "").strip()
        # Compact entry: [ra, dec, mag, bv] or [ra, dec, mag, bv, name, bayer, con]
        if name or bayer or con:
            stars.append([ra, dec, mag, bv, name, bayer, con])
        else:
            stars.append([ra, dec, mag, bv])

    # Sort brightest first
    stars.sort(key=lambda s: s[2])

    # Verify famous stars
    print("\nVerification of bright stars:")
    for check in ["Sirius", "Canopus", "Rigil Kentaurus", "Arcturus", "Vega", "Betelgeuse", "Acrux", "Polaris", "Antares"]:
        found = next((s for s in stars if len(s) > 4 and s[4] == check), None)
        if found:
            print(f"  {check:16s} RA={found[0]:7.3f} deg ({found[0]/15:5.2f}h)  Dec={found[1]:+7.3f} deg  mag={found[2]:+5.2f}  bv={found[3]:+.2f}")
        else:
            print(f"  {check:16s} NOT FOUND")

    # 2. Process constellations (lines + centroids + boundaries)
    # Note: Serpens appears twice with id="Ser" (Caput ~RA 232, Cauda ~RA 280).
    # Key by (id, nearest_ra_bucket) or preserve list per id and match by closest mean RA.
    def poly_mean_ra(polylines):
        xs, ys = [], []
        for line in polylines:
            for ra, _dec in line:
                rad = math.radians(ra)
                xs.append(math.cos(rad))
                ys.append(math.sin(rad))
        if not xs:
            return 0.0
        return math.degrees(math.atan2(sum(ys), sum(xs))) % 360.0

    lines_list_by_id = {}
    for feat in con_lines_raw["features"]:
        cid = feat["id"]
        geom = feat["geometry"]
        polylines = []
        if geom["type"] == "MultiLineString":
            for line in geom["coordinates"]:
                polylines.append([[norm_ra(p[0]), norm_dec(p[1])] for p in line])
        elif geom["type"] == "LineString":
            polylines.append([[norm_ra(p[0]), norm_dec(p[1])] for p in geom["coordinates"]])
        lines_list_by_id.setdefault(cid, []).append((poly_mean_ra(polylines), polylines))

    bounds_list_by_id = {}
    for feat in con_bounds_raw["features"]:
        cid = feat["id"]
        geom = feat["geometry"]
        polys = []
        if geom["type"] == "Polygon":
            for ring in geom["coordinates"]:
                polys.append([[norm_ra(p[0]), norm_dec(p[1])] for p in ring])
        elif geom["type"] == "MultiPolygon":
            for poly in geom["coordinates"]:
                for ring in poly:
                    polys.append([[norm_ra(p[0]), norm_dec(p[1])] for p in ring])
        bounds_list_by_id.setdefault(cid, []).append((poly_mean_ra(polys), polys))

    def pick_closest(entries, target_ra):
        if not entries:
            return []
        if len(entries) == 1:
            return entries[0][1]
        def ang_diff(a, b):
            d = abs(a - b) % 360.0
            return min(d, 360.0 - d)
        return min(entries, key=lambda e: ang_diff(e[0], target_ra))[1]

    # Track brightest stars per constellation for inspector info
    bright_by_con = {}
    for s in stars:
        if len(s) > 6 and s[6]:
            con_code = s[6]
            lst = bright_by_con.setdefault(con_code, [])
            if len(lst) < 5 and (s[4] or s[2] < 3.5):
                label = s[4] if s[4] else (f"{s[5]} {con_code}".strip())
                lst.append([label, s[2]])

    constellations = []
    seen_ids = {}
    for feat in con_names_raw["features"]:
        cid = feat["id"]
        props = feat["properties"]
        lon, dec = feat["geometry"]["coordinates"]
        ra = norm_ra(lon)
        dec = norm_dec(dec)
        base_id = cid[:3] if cid.startswith("Ser") else cid
        latin_name = props.get("name", cid)
        seen_ids[cid] = seen_ids.get(cid, 0) + 1
        unique_id = cid if seen_ids[cid] == 1 else f"{cid}{seen_ids[cid]}"
        if base_id == "Ser":
            if ra < 255.0:
                unique_id = "Ser1"
                latin_name = "Serpens Caput"
            else:
                unique_id = "Ser2"
                latin_name = "Serpens Cauda"

        meaning = CONSTELLATION_MEANINGS.get(base_id, props.get("en", latin_name))
        tip = CONSTELLATION_TIPS.get(base_id, "")
        rank = int(props.get("rank", 2))
        con_lines = pick_closest(lines_list_by_id.get(cid, []), ra)
        con_bounds = pick_closest(bounds_list_by_id.get(cid, []), ra)
        top_stars = bright_by_con.get(base_id, [])

        constellations.append({
            "id": unique_id,
            "code": base_id,
            "name": latin_name,
            "en": meaning,
            "ra": ra,
            "dec": dec,
            "rank": rank,
            "lines": con_lines,
            "bounds": con_bounds,
            "stars": top_stars,
            "tip": tip,
        })

    constellations.sort(key=lambda c: c["name"])

    # 3. Process Milky Way contours (keep ol1, ol2, ol3 gently decimated for crisp 60fps canvas fill)
    milky_way = []
    step_by_layer = {"ol1": 3, "ol2": 3, "ol3": 2}
    for feat in mw_raw["features"]:
        lid = feat["id"]
        if lid not in step_by_layer:
            continue
        step = step_by_layer[lid]
        layer_polys = []
        for poly in feat["geometry"]["coordinates"]:
            if not poly:
                continue
            outer = decimate_ring(poly[0], step)
            if len(outer) >= 4:
                layer_polys.append(outer)
        milky_way.append({"id": lid, "polys": layer_polys})

    os.makedirs(OUT_DIR, exist_ok=True)
    out_path = os.path.join(OUT_DIR, "sky-catalog.json")
    payload = {
        "meta": {
            "epoch": "J2000.0",
            "starCount": len(stars),
            "constellationCount": len(constellations),
            "dsoCount": len(CURATED_DSOS),
            "source": "ESA Hipparcos / IAU via d3-celestial (BSD-3-Clause)",
        },
        "stars": stars,
        "constellations": constellations,
        "dsos": CURATED_DSOS,
        "milkyWay": milky_way,
    }
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"), ensure_ascii=False)

    notice_path = os.path.join(OUT_DIR, "NOTICE.txt")
    with open(notice_path, "w", encoding="utf-8") as f:
        f.write(
            "Constellation & Star Catalog Attribution\n"
            "========================================\n\n"
            "Star positions, magnitudes, B-V indices, IAU constellation lines,\n"
            "IAU constellation boundaries, and Milky Way contours are derived from\n"
            "d3-celestial by Olaf Frohn (BSD-3-Clause License):\n"
            "  https://github.com/ofrohn/d3-celestial\n\n"
            "Underlying public astronomical catalogs:\n"
            "- ESA Hipparcos Main Catalogue (J2000.0)\n"
            "- IAU Constellation Names, Lines, and Delporte Boundaries\n"
        )

    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"\nWrote {out_path} ({size_kb:.1f} KB)")
    print(f"Stars: {len(stars)}, Constellations: {len(constellations)}, DSOs: {len(CURATED_DSOS)}, MW layers: {len(milky_way)}")


if __name__ == "__main__":
    main()
