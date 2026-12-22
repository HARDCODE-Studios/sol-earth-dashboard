#!/usr/bin/env python3
"""
Build data/world/world-atlas.json from public-domain Natural Earth vector data
and mledoze/countries metadata, enriched with curated oceans, rivers, lakes,
mountains, and volcanoes for world-map.php.
"""

import json
import math
import os
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "data", "world")
OUT_JSON = os.path.join(OUT_DIR, "world-atlas.json")
OUT_NOTICE = os.path.join(OUT_DIR, "NOTICE.txt")

URLS = {
    "mledoze": "https://raw.githubusercontent.com/mledoze/countries/master/countries.json",
    "ne110_countries": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson",
    "ne50_countries": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson",
    "ne50_cities": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_populated_places_simple.geojson",
    "ne50_rivers": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_rivers_lake_centerlines.geojson",
    "ne50_lakes": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_lakes.geojson",
}


def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "SolEarthDashboard/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def simplify_ring(coords, tol=0.12, max_pts=140):
    """Lightweight Douglas-Peucker simplification on [lon, lat] rings."""
    if len(coords) <= 4:
        return [[round(p[0], 2), round(p[1], 2)] for p in coords]

    def dp(pts, eps):
        if len(pts) < 3:
            return pts
        x1, y1 = pts[0][0], pts[0][1]
        x2, y2 = pts[-1][0], pts[-1][1]
        dx, dy = x2 - x1, y2 - y1
        denom = math.hypot(dx, dy)
        max_d = -1.0
        idx = 0
        for i in range(1, len(pts) - 1):
            px, py = pts[i][0], pts[i][1]
            if denom < 1e-9:
                d = math.hypot(px - x1, py - y1)
            else:
                d = abs(dy * px - dx * py + x2 * y1 - y2 * x1) / denom
            if d > max_d:
                max_d = d
                idx = i
        if max_d > eps:
            left = dp(pts[: idx + 1], eps)
            right = dp(pts[idx:], eps)
            return left[:-1] + right
        return [pts[0], pts[-1]]

    # For closed rings, split at farthest vertex from start so DP preserves shape
    closed = (abs(coords[0][0] - coords[-1][0]) < 1e-6 and abs(coords[0][1] - coords[-1][1]) < 1e-6)
    pts = coords[:-1] if closed else coords
    if len(pts) <= 4:
        out = pts
    else:
        far_i = max(range(1, len(pts)), key=lambda i: (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2)
        eps = tol
        while True:
            a = dp(pts[: far_i + 1], eps)
            b = dp(pts[far_i:] + [pts[0]], eps)
            out = a[:-1] + b[:-1]
            if len(out) <= max_pts or eps >= 1.5:
                break
            eps *= 1.45

    return [[round(p[0], 2), round(p[1], 2)] for p in out]


def extract_polys(geom, tol=0.12, min_ring_pts=3):
    polys = []
    if not geom:
        return polys
    gtype = geom.get("type")
    coords = geom.get("coordinates") or []
    if gtype == "Polygon":
        if coords and len(coords[0]) >= min_ring_pts:
            r = simplify_ring(coords[0], tol=tol)
            if len(r) >= 3:
                polys.append(r)
    elif gtype == "MultiPolygon":
        for poly in coords:
            if poly and len(poly[0]) >= min_ring_pts:
                r = simplify_ring(poly[0], tol=tol)
                if len(r) >= 3:
                    polys.append(r)
    return polys


def extract_lines(geom, tol=0.15):
    lines = []
    if not geom:
        return lines
    gtype = geom.get("type")
    coords = geom.get("coordinates") or []
    if gtype == "LineString":
        r = simplify_ring(coords, tol=tol, max_pts=90)
        if len(r) >= 2:
            lines.append(r)
    elif gtype == "MultiLineString":
        for seg in coords:
            r = simplify_ring(seg, tol=tol, max_pts=90)
            if len(r) >= 2:
                lines.append(r)
    return lines


def norm_iso2(props):
    for k in ("ISO_A2", "ISO_A2_EH"):
        v = (props.get(k) or "").strip()
        if len(v) == 2 and v != "-99":
            return v.upper()
    name = (props.get("ADMIN") or props.get("NAME") or "").lower()
    overrides = {
        "france": "FR",
        "norway": "NO",
        "kosovo": "XK",
        "somaliland": "SO",
        "northern cyprus": "CY",
        "taiwan": "TW",
    }
    return overrides.get(name, "")


def map_continent(region, subregion, ne_cont=""):
    if ne_cont in ("Africa", "Europe", "Asia", "North America", "South America", "Oceania", "Antarctica"):
        return ne_cont
    if region == "Americas":
        if "South" in (subregion or ""):
            return "South America"
        return "North America"
    if region in ("Africa", "Europe", "Asia", "Oceania", "Antarctica"):
        return region
    return ne_cont or "Other"


CONTINENTS = [
    {"id": "AF", "name": "Africa", "color": "#e29f2d", "lat": 2.0, "lon": 20.0, "areaKm2": 30370000, "pop": 1460000000, "highestPeak": "Mount Kilimanjaro (5,895 m)", "fact": "Second-largest and second-most populous continent, spanning both hemispheres with 54 sovereign countries."},
    {"id": "EU", "name": "Europe", "color": "#38bdf8", "lat": 51.0, "lon": 14.0, "areaKm2": 10180000, "pop": 745000000, "highestPeak": "Mount Elbrus (5,642 m)", "fact": "Western peninsula of Eurasia bordered by the Arctic, Atlantic, and Mediterranean Sea."},
    {"id": "AS", "name": "Asia", "color": "#f472b6", "lat": 34.0, "lon": 96.0, "areaKm2": 44580000, "pop": 4750000000, "highestPeak": "Mount Everest (8,849 m)", "fact": "Earth's largest and most populous continent, home to roughly 60% of the global population."},
    {"id": "NA", "name": "North America", "color": "#34d399", "lat": 42.0, "lon": -100.0, "areaKm2": 24710000, "pop": 604000000, "highestPeak": "Denali (6,190 m)", "fact": "Spans from Arctic Greenland and Canada down through Central America and the Caribbean Sea."},
    {"id": "SA", "name": "South America", "color": "#a78bfa", "lat": -16.0, "lon": -59.0, "areaKm2": 17840000, "pop": 440000000, "highestPeak": "Aconcagua (6,961 m)", "fact": "Home to the Amazon rainforest, the longest continental mountain range (Andes), and Angel Falls."},
    {"id": "OC", "name": "Oceania", "color": "#fb923c", "lat": -23.0, "lon": 138.0, "areaKm2": 8526000, "pop": 46000000, "highestPeak": "Puncak Jaya (4,884 m)", "fact": "Covers Australasia, Melanesia, Micronesia, and Polynesia across the central and south Pacific."},
    {"id": "AN", "name": "Antarctica", "color": "#94a3b8", "lat": -82.0, "lon": 0.0, "areaKm2": 14200000, "pop": 4000, "highestPeak": "Vinson Massif (4,892 m)", "fact": "Earth's coldest, driest, and windiest continent, holding about 70% of the world's fresh water as ice."},
]

OCEANS = [
    {"id": "pacific", "name": "Pacific Ocean", "kind": "ocean", "lat": 0.0, "lon": -155.0, "areaKm2": 165250000, "maxDepthM": 10984, "deepestPoint": "Challenger Deep (Mariana Trench)", "fact": "Largest and deepest ocean on Earth, covering roughly one-third of the planet's surface."},
    {"id": "atlantic", "name": "Atlantic Ocean", "kind": "ocean", "lat": 12.0, "lon": -34.0, "areaKm2": 106460000, "maxDepthM": 8376, "deepestPoint": "Milwaukee Deep (Puerto Rico Trench)", "fact": "Second-largest ocean, separating the Americas from Europe and Africa along the Mid-Atlantic Ridge."},
    {"id": "indian", "name": "Indian Ocean", "kind": "ocean", "lat": -20.0, "lon": 78.0, "areaKm2": 70560000, "maxDepthM": 7290, "deepestPoint": "Java Trench", "fact": "Third-largest ocean, bounded by Asia, Africa, Australia, and the Southern Ocean."},
    {"id": "southern", "name": "Southern Ocean", "kind": "ocean", "lat": -63.0, "lon": 25.0, "areaKm2": 21960000, "maxDepthM": 7434, "deepestPoint": "Factorian Deep (South Sandwich Trench)", "fact": "Encircles Antarctica and drives global thermohaline circulation via the Antarctic Circumpolar Current."},
    {"id": "arctic", "name": "Arctic Ocean", "kind": "ocean", "lat": 81.0, "lon": 15.0, "areaKm2": 14060000, "maxDepthM": 5550, "deepestPoint": "Molloy Hole", "fact": "Smallest and shallowest of the five major oceans, centered around the North Pole."},
    {"id": "mediterranean", "name": "Mediterranean Sea", "kind": "sea", "lat": 35.0, "lon": 18.0, "areaKm2": 2500000, "maxDepthM": 5267, "deepestPoint": "Calypso Deep", "fact": "Almost completely enclosed by Europe, Africa, and Western Asia, linked to the Atlantic at Gibraltar."},
    {"id": "caribbean", "name": "Caribbean Sea", "kind": "sea", "lat": 15.0, "lon": -75.0, "areaKm2": 2754000, "maxDepthM": 7686, "deepestPoint": "Cayman Trough", "fact": "Tropical Atlantic sea bordered by Central America, South America, and the Antilles islands."},
    {"id": "gulf_mexico", "name": "Gulf of Mexico", "kind": "sea", "lat": 25.0, "lon": -90.0, "areaKm2": 1550000, "maxDepthM": 4384, "deepestPoint": "Sigsbee Deep", "fact": "Ocean basin bordered by the United States, Mexico, and Cuba; feeds the warm Gulf Stream."},
    {"id": "red_sea", "name": "Red Sea", "kind": "sea", "lat": 20.5, "lon": 38.5, "areaKm2": 438000, "maxDepthM": 3040, "deepestPoint": "Suakin Trough", "fact": "Rift-valley seawater inlet between northeastern Africa and the Arabian Peninsula."},
    {"id": "arabian_sea", "name": "Arabian Sea", "kind": "sea", "lat": 15.0, "lon": 64.0, "areaKm2": 3862000, "maxDepthM": 4652, "deepestPoint": "Wheatley Deep", "fact": "Northwestern Indian Ocean region between the Arabian Peninsula and India."},
    {"id": "bay_bengal", "name": "Bay of Bengal", "kind": "sea", "lat": 14.0, "lon": 88.0, "areaKm2": 2172000, "maxDepthM": 4694, "deepestPoint": "Bengal Fan Basin", "fact": "Largest bay in the world, fed by the Ganges, Brahmaputra, and Irrawaddy rivers."},
    {"id": "south_china", "name": "South China Sea", "kind": "sea", "lat": 13.0, "lon": 114.0, "areaKm2": 3500000, "maxDepthM": 5559, "deepestPoint": "Manila Trench", "fact": "Major marginal sea of the western Pacific carrying roughly one-third of global maritime trade."},
    {"id": "sea_japan", "name": "Sea of Japan (East Sea)", "kind": "sea", "lat": 40.0, "lon": 135.0, "areaKm2": 978000, "maxDepthM": 3742, "deepestPoint": "Japan Basin", "fact": "Marginal sea between the Japanese archipelago, Korea, and the Russian Far East."},
    {"id": "bering_sea", "name": "Bering Sea", "kind": "sea", "lat": 58.0, "lon": -175.0, "areaKm2": 2000000, "maxDepthM": 4097, "deepestPoint": "Bowers Basin", "fact": "Subarctic Pacific sea between Alaska and Siberia, separated from the Pacific by the Aleutian Islands."},
    {"id": "tasman_sea", "name": "Tasman Sea", "kind": "sea", "lat": -38.0, "lon": 160.0, "areaKm2": 2300000, "maxDepthM": 5943, "deepestPoint": "Tasman Basin", "fact": "South Pacific marginal sea lying between Australia and New Zealand."},
    {"id": "coral_sea", "name": "Coral Sea", "kind": "sea", "lat": -18.0, "lon": 154.0, "areaKm2": 4791000, "maxDepthM": 9140, "deepestPoint": "New Britain Trench", "fact": "Home to the Great Barrier Reef off northeastern Australia."},
    {"id": "black_sea", "name": "Black Sea", "kind": "sea", "lat": 43.3, "lon": 34.0, "areaKm2": 436400, "maxDepthM": 2212, "deepestPoint": "Black Sea Basin", "fact": "Deep meromictic sea between Eastern Europe and Western Asia linked to the Mediterranean via the Bosporus."},
    {"id": "baltic_sea", "name": "Baltic Sea", "kind": "sea", "lat": 58.5, "lon": 20.0, "areaKm2": 377000, "maxDepthM": 459, "deepestPoint": "Landsort Deep", "fact": "Brackish inland sea of Northern Europe surrounded by Scandinavia, Finland, and the Baltic states."},
    {"id": "north_sea", "name": "North Sea", "kind": "sea", "lat": 56.0, "lon": 3.5, "areaKm2": 570000, "maxDepthM": 700, "deepestPoint": "Norwegian Trench", "fact": "Shallow Atlantic shelf sea between Great Britain, Scandinavia, Germany, and the Low Countries."},
    {"id": "hudson_bay", "name": "Hudson Bay", "kind": "sea", "lat": 60.0, "lon": -85.0, "areaKm2": 1230000, "maxDepthM": 270, "deepestPoint": "Hudson Bay Basin", "fact": "Large inland saltwater bay in northeastern Canada that freezes over each winter."},
]

RIVER_META = [
    ("Nile", ["Nile", "White Nile", "Blue Nile"], "Africa", 6650, "Egypt, Sudan, South Sudan, Uganda, Ethiopia", "Mediterranean Sea", 20.0, 31.0),
    ("Amazon", ["Amazon", "Amazonas"], "South America", 6400, "Brazil, Peru, Colombia", "Atlantic Ocean", -3.2, -60.0),
    ("Yangtze", ["Yangtze", "Chang Jiang"], "Asia", 6300, "China", "East China Sea", 30.8, 111.5),
    ("Mississippi", ["Mississippi"], "North America", 3730, "United States", "Gulf of Mexico", 36.0, -90.0),
    ("Missouri", ["Missouri"], "North America", 3767, "United States", "Mississippi River", 44.5, -100.3),
    ("Yenisei", ["Yenisei", "Yenisey"], "Asia", 3487, "Russia, Mongolia", "Kara Sea (Arctic)", 61.0, 90.0),
    ("Yellow River", ["Huang He", "Yellow"], "Asia", 5464, "China", "Bohai Sea", 36.5, 112.0),
    ("Ob", ["Ob", "Ob'"], "Asia", 3650, "Russia", "Gulf of Ob (Arctic)", 61.0, 72.0),
    ("Paraná", ["Parana", "Paraná"], "South America", 4880, "Brazil, Paraguay, Argentina", "Río de la Plata", -27.4, -56.5),
    ("Congo", ["Congo", "Zaire"], "Africa", 4700, "DR Congo, Republic of the Congo, Angola", "Atlantic Ocean", -1.5, 18.0),
    ("Amur", ["Amur"], "Asia", 2824, "Russia, China", "Strait of Tartary", 48.5, 134.0),
    ("Lena", ["Lena"], "Asia", 4294, "Russia", "Laptev Sea (Arctic)", 63.0, 128.0),
    ("Mekong", ["Mekong"], "Asia", 4350, "China, Myanmar, Laos, Thailand, Cambodia, Vietnam", "South China Sea", 15.0, 105.8),
    ("Mackenzie", ["Mackenzie"], "North America", 1738, "Canada", "Beaufort Sea (Arctic)", 64.5, -125.0),
    ("Niger", ["Niger"], "Africa", 4180, "Guinea, Mali, Niger, Benin, Nigeria", "Gulf of Guinea", 14.5, 0.5),
    ("Murray", ["Murray"], "Oceania", 2508, "Australia", "Southern Ocean", -34.2, 141.5),
    ("Volga", ["Volga"], "Europe", 3531, "Russia", "Caspian Sea", 52.0, 46.0),
    ("Indus", ["Indus"], "Asia", 3180, "China, India, Pakistan", "Arabian Sea", 29.0, 70.5),
    ("Danube", ["Danube"], "Europe", 2850, "Germany, Austria, Hungary, Serbia, Romania (10 countries)", "Black Sea", 46.0, 19.0),
    ("Euphrates", ["Euphrates"], "Asia", 2800, "Turkey, Syria, Iraq", "Persian Gulf", 34.5, 41.0),
    ("Tigris", ["Tigris"], "Asia", 1750, "Turkey, Syria, Iraq", "Persian Gulf", 34.2, 44.0),
    ("Zambezi", ["Zambezi"], "Africa", 2574, "Zambia, Angola, Namibia, Botswana, Zimbabwe, Mozambique", "Indian Ocean", -17.9, 25.8),
    ("Orange River", ["Orange"], "Africa", 2432, "Lesotho, South Africa, Namibia", "Atlantic Ocean", -28.8, 21.0),
    ("Limpopo", ["Limpopo"], "Africa", 1750, "South Africa, Botswana, Zimbabwe, Mozambique", "Indian Ocean", -22.3, 30.0),
    ("Ganges", ["Ganges", "Ganga"], "Asia", 2525, "India, Bangladesh", "Bay of Bengal", 25.6, 84.5),
    ("Brahmaputra", ["Brahmaputra", "Yarlung"], "Asia", 3848, "China, India, Bangladesh", "Bay of Bengal", 26.8, 92.5),
    ("Rio Grande", ["Rio Grande"], "North America", 3051, "United States, Mexico", "Gulf of Mexico", 29.5, -103.5),
    ("Yukon", ["Yukon"], "North America", 3190, "Canada, United States (Alaska)", "Bering Sea", 65.0, -150.0),
    ("Colorado", ["Colorado"], "North America", 2330, "United States, Mexico", "Gulf of California", 36.1, -112.1),
    ("Orinoco", ["Orinoco"], "South America", 2250, "Venezuela, Colombia", "Atlantic Ocean", 7.8, -64.5),
    ("São Francisco", ["Sao Francisco", "São Francisco"], "South America", 2914, "Brazil", "Atlantic Ocean", -11.0, -43.0),
    ("Rhine", ["Rhine"], "Europe", 1230, "Switzerland, Germany, France, Netherlands", "North Sea", 50.3, 7.6),
    ("Dnieper", ["Dnieper", "Dnipro"], "Europe", 2201, "Russia, Belarus, Ukraine", "Black Sea", 49.0, 33.0),
    ("Irrawaddy", ["Irrawaddy", "Ayeyarwady"], "Asia", 2288, "Myanmar", "Andaman Sea", 21.5, 95.5),
    ("Columbia", ["Columbia"], "North America", 2000, "Canada, United States", "Pacific Ocean", 46.2, -119.5),
    ("St. Lawrence", ["St. Lawrence", "Saint Lawrence"], "North America", 1197, "Canada, United States", "Gulf of St. Lawrence", 46.8, -71.2),
]

LAKE_META = [
    ("Caspian Sea", ["Caspian"], "Asia / Europe", 371000, 1025, "Saline", "Kazakhstan, Russia, Azerbaijan, Iran, Turkmenistan", 41.7, 50.7),
    ("Lake Superior", ["Superior"], "North America", 82100, 406, "Freshwater", "United States, Canada", 47.7, -87.5),
    ("Lake Victoria", ["Victoria"], "Africa", 59947, 81, "Freshwater", "Tanzania, Uganda, Kenya", -1.1, 33.0),
    ("Lake Huron", ["Huron"], "North America", 59600, 229, "Freshwater", "United States, Canada", 44.8, -82.4),
    ("Lake Michigan", ["Michigan"], "North America", 58000, 281, "Freshwater", "United States", 44.0, -87.0),
    ("Lake Tanganyika", ["Tanganyika"], "Africa", 32900, 1470, "Freshwater", "Tanzania, DR Congo, Burundi, Zambia", -6.2, 29.6),
    ("Lake Baikal", ["Baikal"], "Asia", 31722, 1642, "Freshwater", "Russia", 53.5, 108.2),
    ("Great Bear Lake", ["Great Bear"], "North America", 31153, 446, "Freshwater", "Canada", 66.0, -121.0),
    ("Lake Malawi", ["Malawi", "Nyasa"], "Africa", 29600, 706, "Freshwater", "Malawi, Mozambique, Tanzania", -12.1, 34.4),
    ("Great Slave Lake", ["Great Slave"], "North America", 27200, 614, "Freshwater", "Canada", 61.7, -114.0),
    ("Lake Erie", ["Erie"], "North America", 25667, 64, "Freshwater", "United States, Canada", 42.2, -81.2),
    ("Lake Winnipeg", ["Winnipeg"], "North America", 24514, 36, "Freshwater", "Canada", 52.1, -97.3),
    ("Lake Ontario", ["Ontario"], "North America", 18960, 244, "Freshwater", "United States, Canada", 43.7, -77.9),
    ("Lake Ladoga", ["Ladoga"], "Europe", 17700, 230, "Freshwater", "Russia", 60.8, 31.5),
    ("Lake Balkhash", ["Balkhash"], "Asia", 16400, 26, "Freshwater / Saline", "Kazakhstan", 46.5, 74.9),
    ("Lake Titicaca", ["Titicaca"], "South America", 8372, 281, "Freshwater", "Peru, Bolivia", -15.8, -69.4),
    ("Lake Nicaragua", ["Nicaragua"], "North America", 8264, 26, "Freshwater", "Nicaragua", 11.6, -85.4),
    ("Lake Chad", ["Chad"], "Africa", 1500, 11, "Freshwater", "Chad, Cameroon, Niger, Nigeria", 13.0, 14.0),
    ("Lake Turkana", ["Turkana"], "Africa", 6405, 109, "Saline", "Kenya, Ethiopia", 3.6, 36.1),
    ("Lake Issyk-Kul", ["Issyk"], "Asia", 6236, 668, "Saline", "Kyrgyzstan", 42.4, 77.3),
    ("Lake Eyre (Kati Thanda)", ["Eyre"], "Oceania", 9500, 6, "Saline (Ephemeral)", "Australia", -28.4, 137.4),
    ("Dead Sea", ["Dead Sea"], "Asia", 605, 298, "Hypersaline", "Jordan, Israel, Palestine", 31.5, 35.5),
    ("Great Salt Lake", ["Great Salt"], "North America", 4400, 10, "Saline", "United States", 41.1, -112.5),
    ("Lake Geneva", ["Geneva", "Leman"], "Europe", 580, 310, "Freshwater", "Switzerland, France", 46.45, 6.55),
]

MOUNTAINS = [
    {"id": "everest", "name": "Mount Everest", "kind": "peak", "continent": "Asia", "elevationM": 8849, "range": "Himalayas", "country": "Nepal / China", "lat": 27.988, "lon": 86.925, "fact": "Earth's highest mountain above sea level, located on the Mahalangur Himal border."},
    {"id": "k2", "name": "K2", "kind": "peak", "continent": "Asia", "elevationM": 8611, "range": "Karakoram", "country": "Pakistan / China", "lat": 35.881, "lon": 76.513, "fact": "Second-highest mountain on Earth, renowned for extreme technical difficulty."},
    {"id": "kangchenjunga", "name": "Kangchenjunga", "kind": "peak", "continent": "Asia", "elevationM": 8586, "range": "Himalayas", "country": "Nepal / India", "lat": 27.702, "lon": 88.148, "fact": "Third-highest mountain in the world, rising along the eastern Nepal-Sikkim border."},
    {"id": "aconcagua", "name": "Aconcagua", "kind": "peak", "continent": "South America", "elevationM": 6961, "range": "Andes", "country": "Argentina", "lat": -32.653, "lon": -70.011, "fact": "Highest mountain in the Americas, the Western Hemisphere, and the Southern Hemisphere."},
    {"id": "denali", "name": "Denali", "kind": "peak", "continent": "North America", "elevationM": 6190, "range": "Alaska Range", "country": "United States", "lat": 63.069, "lon": -151.007, "fact": "Highest peak in North America with one of the greatest base-to-peak vertical rises on Earth."},
    {"id": "kilimanjaro", "name": "Mount Kilimanjaro", "kind": "peak", "continent": "Africa", "elevationM": 5895, "range": "East African Rift", "country": "Tanzania", "lat": -3.067, "lon": 37.356, "fact": "Africa's highest peak and the tallest free-standing mountain above its base in the world."},
    {"id": "elbrus", "name": "Mount Elbrus", "kind": "peak", "continent": "Europe", "elevationM": 5642, "range": "Caucasus Mountains", "country": "Russia", "lat": 43.350, "lon": 42.445, "fact": "Highest mountain in Europe and one of the Seven Summits."},
    {"id": "mont_blanc", "name": "Mont Blanc", "kind": "peak", "continent": "Europe", "elevationM": 4808, "range": "Alps", "country": "France / Italy", "lat": 45.833, "lon": 6.865, "fact": "Highest peak in the Alps and Western Europe."},
    {"id": "matterhorn", "name": "Matterhorn", "kind": "peak", "continent": "Europe", "elevationM": 4478, "range": "Pennine Alps", "country": "Switzerland / Italy", "lat": 45.976, "lon": 7.659, "fact": "Iconic pyramidal peak straddling the Swiss-Italian border above Zermatt."},
    {"id": "vinson", "name": "Vinson Massif", "kind": "peak", "continent": "Antarctica", "elevationM": 4892, "range": "Sentinel Range", "country": "Antarctica", "lat": -78.525, "lon": -85.617, "fact": "Highest peak in Antarctica, located about 1,200 km from the South Pole."},
    {"id": "puncak_jaya", "name": "Puncak Jaya", "kind": "peak", "continent": "Oceania", "elevationM": 4884, "range": "Sudirman Range", "country": "Indonesia (New Guinea)", "lat": -4.083, "lon": 137.183, "fact": "Highest island mountain on Earth and highest peak in Oceania."},
    {"id": "mt_kenya", "name": "Mount Kenya", "kind": "peak", "continent": "Africa", "elevationM": 5199, "range": "East African Rift", "country": "Kenya", "lat": -0.152, "lon": 37.308, "fact": "Second-highest peak in Africa, rising right on the Equator."},
    {"id": "toubkal", "name": "Jbel Toubkal", "kind": "peak", "continent": "Africa", "elevationM": 4167, "range": "Atlas Mountains", "country": "Morocco", "lat": 31.060, "lon": -7.916, "fact": "Highest peak in the Atlas Mountains and North Africa."},
    {"id": "table_mtn", "name": "Table Mountain", "kind": "peak", "continent": "Africa", "elevationM": 1085, "range": "Cape Fold Belt", "country": "South Africa", "lat": -33.963, "lon": 18.410, "fact": "Flat-topped sandstone landmark overlooking Cape Town with extraordinary fynbos biodiversity."},
    {"id": "drakensberg", "name": "Drakensberg (Thabana Ntlenyana)", "kind": "range", "continent": "Africa", "elevationM": 3482, "range": "Great Escarpment", "country": "Lesotho / South Africa", "lat": -29.468, "lon": 29.269, "fact": "Highest mountain range in Southern Africa, forming the eastern escarpment of Lesotho."},
    {"id": "mt_cook", "name": "Aoraki / Mount Cook", "kind": "peak", "continent": "Oceania", "elevationM": 3724, "range": "Southern Alps", "country": "New Zealand", "lat": -43.595, "lon": 170.142, "fact": "Highest mountain in New Zealand, carved by the Tasman Glacier."},
    {"id": "kosciuszko", "name": "Mount Kosciuszko", "kind": "peak", "continent": "Oceania", "elevationM": 2228, "range": "Snowy Mountains", "country": "Australia", "lat": -36.456, "lon": 148.263, "fact": "Highest peak on mainland Australia."},
    {"id": "mt_logan", "name": "Mount Logan", "kind": "peak", "continent": "North America", "elevationM": 5959, "range": "Saint Elias Mountains", "country": "Canada", "lat": 60.567, "lon": -140.405, "fact": "Highest mountain in Canada and second-highest in North America."},
    {"id": "chimborazo", "name": "Chimborazo", "kind": "peak", "continent": "South America", "elevationM": 6263, "range": "Andes", "country": "Ecuador", "lat": -1.469, "lon": -78.817, "fact": "Its summit is the point on Earth's surface farthest from the center of the planet due to the equatorial bulge."},
    {"id": "mt_olympus", "name": "Mount Olympus", "kind": "peak", "continent": "Europe", "elevationM": 2917, "range": "Olympus Massif", "country": "Greece", "lat": 40.086, "lon": 22.358, "fact": "Highest mountain in Greece and home of the Twelve Olympians in Greek mythology."},
    {"id": "damavand", "name": "Mount Damavand", "kind": "peak", "continent": "Asia", "elevationM": 5610, "range": "Alborz Mountains", "country": "Iran", "lat": 35.955, "lon": 52.109, "fact": "Highest peak in the Middle East and tallest volcano in Asia."},
    {"id": "ararat", "name": "Mount Ararat", "kind": "peak", "continent": "Asia", "elevationM": 5137, "range": "Armenian Highlands", "country": "Turkey", "lat": 39.702, "lon": 44.298, "fact": "Snow-capped dormant volcanic cone and highest peak in Turkey."},
    {"id": "himalayas", "name": "Himalayas", "kind": "range", "continent": "Asia", "elevationM": 8849, "range": "Himalayan Arc", "country": "Nepal, India, China, Bhutan, Pakistan", "lat": 28.5, "lon": 83.5, "fact": "Highest mountain range on Earth, formed by the ongoing collision of the Indian and Eurasian plates."},
    {"id": "andes", "name": "Andes Mountains", "kind": "range", "continent": "South America", "elevationM": 6961, "range": "Cordillera de los Andes", "country": "7 South American countries", "lat": -18.0, "lon": -68.5, "fact": "Longest continental mountain range in the world, stretching ~7,000 km along South America's west coast."},
    {"id": "rockies", "name": "Rocky Mountains", "kind": "range", "continent": "North America", "elevationM": 4401, "range": "North American Cordillera", "country": "Canada, United States", "lat": 45.0, "lon": -111.0, "fact": "Major 4,800 km mountain range forming North America's Continental Divide."},
    {"id": "alps", "name": "The Alps", "kind": "range", "continent": "Europe", "elevationM": 4808, "range": "Alpine Arc", "country": "8 European countries", "lat": 46.5, "lon": 9.8, "fact": "Highest and most extensive mountain range lying entirely in Europe."},
    {"id": "urals", "name": "Ural Mountains", "kind": "range", "continent": "Europe / Asia", "elevationM": 1895, "range": "Ural Range", "country": "Russia, Kazakhstan", "lat": 60.0, "lon": 60.0, "fact": "2,500 km north-south range marking the traditional physiographic boundary between Europe and Asia."},
    {"id": "appalachians", "name": "Appalachian Mountains", "kind": "range", "continent": "North America", "elevationM": 2037, "range": "Appalachian Belt", "country": "United States, Canada", "lat": 37.5, "lon": -80.5, "fact": "Ancient 480-million-year-old eroded mountain chain running down eastern North America."},
]

VOLCANOES = [
    {"id": "fuji", "name": "Mount Fuji", "continent": "Asia", "elevationM": 3776, "vtype": "Stratovolcano", "status": "Active (Dormant since 1707)", "lastEruption": "1707", "country": "Japan", "lat": 35.361, "lon": 138.727, "fact": "Japan's highest peak and iconic symmetrical snow-capped volcanic cone near Tokyo."},
    {"id": "vesuvius", "name": "Mount Vesuvius", "continent": "Europe", "elevationM": 1281, "vtype": "Stratovolcano", "status": "Active", "lastEruption": "1944", "country": "Italy", "lat": 40.822, "lon": 14.429, "fact": "Famous for the 79 AD Plinian eruption that buried Pompeii and Herculaneum."},
    {"id": "etna", "name": "Mount Etna", "continent": "Europe", "elevationM": 3357, "vtype": "Stratovolcano", "status": "Active", "lastEruption": "Ongoing", "country": "Italy (Sicily)", "lat": 37.751, "lon": 14.993, "fact": "Tallest active volcano in Europe and one of the most continuously active volcanoes on Earth."},
    {"id": "stromboli", "name": "Stromboli", "continent": "Europe", "elevationM": 924, "vtype": "Stratovolcano", "status": "Active", "lastEruption": "Ongoing", "country": "Italy", "lat": 38.789, "lon": 15.213, "fact": "Known as the Lighthouse of the Mediterranean for nearly continuous mild eruptions over 2,000 years."},
    {"id": "santorini", "name": "Santorini (Thera)", "continent": "Europe", "elevationM": 367, "vtype": "Caldera", "status": "Active", "lastEruption": "1950", "country": "Greece", "lat": 36.404, "lon": 25.396, "fact": "Site of the colossal Minoan eruption around 1600 BC that reshaped the Aegean."},
    {"id": "kilauea", "name": "Kīlauea", "continent": "Oceania", "elevationM": 1247, "vtype": "Shield Volcano", "status": "Active", "lastEruption": "Ongoing", "country": "United States (Hawaii)", "lat": 19.407, "lon": -155.283, "fact": "One of Earth's most active basaltic shield volcanoes, powered by the Hawaiian mantle hotspot."},
    {"id": "mauna_loa", "name": "Mauna Loa", "continent": "Oceania", "elevationM": 4169, "vtype": "Shield Volcano", "status": "Active", "lastEruption": "2022", "country": "United States (Hawaii)", "lat": 19.475, "lon": -155.608, "fact": "Earth's largest active subaerial volcano by volume (~75,000 km³)."},
    {"id": "st_helens", "name": "Mount St. Helens", "continent": "North America", "elevationM": 2549, "vtype": "Stratovolcano", "status": "Active", "lastEruption": "2008", "country": "United States", "lat": 46.191, "lon": -122.196, "fact": "Produced the catastrophic 1980 lateral blast in the Cascade Volcanic Arc."},
    {"id": "yellowstone", "name": "Yellowstone Caldera", "continent": "North America", "elevationM": 2805, "vtype": "Supervolcano Caldera", "status": "Active Geothermal", "lastEruption": "~70,000 yrs ago", "country": "United States", "lat": 44.430, "lon": -110.670, "fact": "Vast hotspot caldera powering half of the world's known geysers."},
    {"id": "popocatepetl", "name": "Popocatépetl", "continent": "North America", "elevationM": 5426, "vtype": "Stratovolcano", "status": "Active", "lastEruption": "Ongoing", "country": "Mexico", "lat": 19.023, "lon": -98.622, "fact": "Second-highest peak in Mexico, towering 70 km southeast of Mexico City."},
    {"id": "cotopaxi", "name": "Cotopaxi", "continent": "South America", "elevationM": 5897, "vtype": "Stratovolcano", "status": "Active", "lastEruption": "2023", "country": "Ecuador", "lat": -0.684, "lon": -78.437, "fact": "One of the world's highest active volcanoes, crowned by an equatorial glacier."},
    {"id": "ojos_salado", "name": "Ojos del Salado", "continent": "South America", "elevationM": 6893, "vtype": "Stratovolcano", "status": "Dormant", "lastEruption": "~750 AD", "country": "Chile / Argentina", "lat": -27.109, "lon": -68.541, "fact": "Highest active volcano on Earth, rising from the arid Atacama Desert."},
    {"id": "krakatoa", "name": "Krakatoa (Anak Krakatau)", "continent": "Asia", "elevationM": 155, "vtype": "Caldera / Cone", "status": "Active", "lastEruption": "2023", "country": "Indonesia", "lat": -6.102, "lon": 105.423, "fact": "Its 1883 eruption in the Sunda Strait generated one of the loudest sounds in recorded history."},
    {"id": "tambora", "name": "Mount Tambora", "continent": "Asia", "elevationM": 2850, "vtype": "Stratovolcano", "status": "Active", "lastEruption": "1967", "country": "Indonesia", "lat": -8.248, "lon": 117.991, "fact": "Its 1815 VEI-7 eruption caused the 1816 'Year Without a Summer' across the Northern Hemisphere."},
    {"id": "merapi", "name": "Mount Merapi", "continent": "Asia", "elevationM": 2910, "vtype": "Stratovolcano", "status": "Active", "lastEruption": "Ongoing", "country": "Indonesia (Java)", "lat": -7.541, "lon": 110.446, "fact": "Indonesia's most active volcano, emitting frequent pyroclastic flows near Yogyakarta."},
    {"id": "pinatubo", "name": "Mount Pinatubo", "continent": "Asia", "elevationM": 1486, "vtype": "Stratovolcano", "status": "Active", "lastEruption": "1993", "country": "Philippines", "lat": 15.143, "lon": 120.350, "fact": "Its 1991 eruption was the second-largest of the 20th century, cooling global climate by ~0.5°C."},
    {"id": "sakurajima", "name": "Sakurajima", "continent": "Asia", "elevationM": 1117, "vtype": "Stratovolcano", "status": "Active", "lastEruption": "Ongoing", "country": "Japan", "lat": 31.585, "lon": 130.657, "fact": "Erupts hundreds of times per year just across Kagoshima Bay in Kyushu."},
    {"id": "eyjafjallajokull", "name": "Eyjafjallajökull", "continent": "Europe", "elevationM": 1651, "vtype": "Stratovolcano (Ice-capped)", "status": "Active", "lastEruption": "2010", "country": "Iceland", "lat": 63.631, "lon": -19.613, "fact": "Glacier-capped Icelandic volcano whose 2010 ash plume halted European air travel."},
    {"id": "nyiragongo", "name": "Mount Nyiragongo", "continent": "Africa", "elevationM": 3470, "vtype": "Stratovolcano", "status": "Active", "lastEruption": "2021", "country": "DR Congo", "lat": -1.522, "lon": 29.250, "fact": "Famous for its persistent lava lake and exceptionally fast-flowing nephelinite lava."},
    {"id": "ol_doinyo_lengai", "name": "Ol Doinyo Lengai", "continent": "Africa", "elevationM": 2962, "vtype": "Stratovolcano", "status": "Active", "lastEruption": "Ongoing", "country": "Tanzania", "lat": -2.764, "lon": 35.914, "fact": "Earth's only active volcano erupting cool, black natrocarbonatite lava."},
    {"id": "erta_ale", "name": "Erta Ale", "continent": "Africa", "elevationM": 613, "vtype": "Shield Volcano", "status": "Active", "lastEruption": "Ongoing", "country": "Ethiopia", "lat": 13.606, "lon": 40.664, "fact": "Continuously active basaltic shield volcano in the Afar Depression with a persistent lava lake."},
    {"id": "mt_cameroon", "name": "Mount Cameroon", "continent": "Africa", "elevationM": 4040, "vtype": "Stratovolcano", "status": "Active", "lastEruption": "2012", "country": "Cameroon", "lat": 4.217, "lon": 9.170, "fact": "Highest peak in West and Central Africa, rising directly from the Gulf of Guinea."},
    {"id": "teide", "name": "Mount Teide", "continent": "Africa / Europe", "elevationM": 3715, "vtype": "Stratovolcano", "status": "Active (Dormant)", "lastEruption": "1909", "country": "Spain (Tenerife)", "lat": 28.272, "lon": -16.642, "fact": "Highest point in Spain and the third-tallest volcanic structure from ocean floor on Earth."},
    {"id": "erebus", "name": "Mount Erebus", "continent": "Antarctica", "elevationM": 3794, "vtype": "Stratovolcano", "status": "Active", "lastEruption": "Ongoing", "country": "Antarctica", "lat": -77.529, "lon": 167.153, "fact": "Earth's southernmost active volcano, hosting a rare convecting phonolitic lava lake."},
    {"id": "ruapehu", "name": "Mount Ruapehu", "continent": "Oceania", "elevationM": 2797, "vtype": "Stratovolcano", "status": "Active", "lastEruption": "2007", "country": "New Zealand", "lat": -39.281, "lon": 175.564, "fact": "Largest active volcano in New Zealand, with a warm acidic crater lake at its summit."},
    {"id": "yasur", "name": "Mount Yasur", "continent": "Oceania", "elevationM": 361, "vtype": "Stratovolcano", "status": "Active", "lastEruption": "Ongoing", "country": "Vanuatu", "lat": -19.532, "lon": 169.447, "fact": "One of the most accessible continuously erupting volcanoes in the world."},
]


def main():
    print("Fetching mledoze countries metadata...")
    mledoze_list = fetch_json(URLS["mledoze"])
    meta_by_iso2 = {}
    iso3_to_iso2 = {}
    for c in mledoze_list:
        iso2 = (c.get("cca2") or "").upper()
        iso3 = (c.get("cca3") or "").upper()
        if iso2:
            meta_by_iso2[iso2] = c
        if iso3 and iso2:
            iso3_to_iso2[iso3] = iso2

    print("Fetching Natural Earth 110m & 50m countries...")
    ne110 = fetch_json(URLS["ne110_countries"])
    ne50 = fetch_json(URLS["ne50_countries"])

    ne110_by_iso2 = {}
    for feat in ne110["features"]:
        iso2 = norm_iso2(feat["properties"])
        if not iso2:
            continue
        # Merge polygons if duplicate iso2 (e.g. Somaliland + Somalia -> SO)
        if iso2 not in ne110_by_iso2:
            ne110_by_iso2[iso2] = {"props": feat["properties"], "polys": []}
        ne110_by_iso2[iso2]["polys"].extend(extract_polys(feat["geometry"], tol=0.14))

    ne50_by_iso2 = {}
    for feat in ne50["features"]:
        iso2 = norm_iso2(feat["properties"])
        if not iso2:
            continue
        if iso2 not in ne50_by_iso2:
            ne50_by_iso2[iso2] = {"props": feat["properties"], "polys": []}
        ne50_by_iso2[iso2]["polys"].extend(extract_polys(feat["geometry"], tol=0.06))

    # Build Countries: all UN members + independent states + major territories in NE110
    countries = []
    seen_iso2 = set()
    candidates = []
    for iso2, mc in meta_by_iso2.items():
        if mc.get("unMember") or mc.get("independent") or iso2 in ("TW", "XK", "GL", "PR", "PS", "AQ", "HK", "MO"):
            candidates.append(iso2)
    for iso2 in ne110_by_iso2:
        if iso2 not in seen_iso2 and iso2 in meta_by_iso2 and iso2 not in candidates:
            candidates.append(iso2)

    for iso2 in sorted(set(candidates)):
        mc = meta_by_iso2.get(iso2)
        if not mc:
            continue
        n110 = ne110_by_iso2.get(iso2)
        n50 = ne50_by_iso2.get(iso2)
        props = (n110 or n50 or {}).get("props", {})

        # Prefer crisp 110m polys for large landmasses; use 50m polys for small countries missing from 110m
        polys = (n110["polys"] if (n110 and n110["polys"]) else (n50["polys"] if (n50 and n50["polys"]) else []))

        name_obj = mc.get("name") or {}
        common = name_obj.get("common") or props.get("NAME") or iso2
        official = name_obj.get("official") or common
        region = mc.get("region") or ""
        subregion = mc.get("subregion") or props.get("SUBREGION") or ""
        continent = map_continent(region, subregion, props.get("CONTINENT") or "")

        # Nationality / Demonym
        dem_eng = (mc.get("demonyms") or {}).get("eng") or {}
        demonym = dem_eng.get("m") or dem_eng.get("f") or ""

        # Languages
        langs = list((mc.get("languages") or {}).values())[:8]

        # Currencies
        currs = []
        for code, info in (mc.get("currencies") or {}).items():
            cname = info.get("name") or code
            sym = info.get("symbol") or ""
            currs.append(f"{cname} ({sym})" if sym else f"{cname} ({code})")

        # Capitals
        caps = [x for x in (mc.get("capital") or []) if x]

        # Borders mapped to ISO2
        borders = [iso3_to_iso2[b] for b in (mc.get("borders") or []) if b in iso3_to_iso2]

        # Population from NE50/NE110
        pop = int(props.get("POP_EST") or 0)
        area = round(float(mc.get("area") or 0), 1)

        # Label center
        latlng = mc.get("latlng") or [0, 0]
        lat = float(props.get("LABEL_Y") if props.get("LABEL_Y") is not None else latlng[0])
        lon = float(props.get("LABEL_X") if props.get("LABEL_X") is not None else latlng[1])

        # Compute bounding box
        if polys:
            all_lons = [p[0] for ring in polys for p in ring]
            all_lats = [p[1] for ring in polys for p in ring]
            bbox = [round(min(all_lons), 2), round(min(all_lats), 2), round(max(all_lons), 2), round(max(all_lats), 2)]
        else:
            bbox = [round(lon - 0.5, 2), round(lat - 0.5, 2), round(lon + 0.5, 2), round(lat + 0.5, 2)]

        is_micro = (not polys) or (area > 0 and area < 3500)

        countries.append({
            "iso2": iso2,
            "iso3": (mc.get("cca3") or "").upper(),
            "name": common,
            "official": official,
            "continent": continent,
            "subregion": subregion,
            "lat": round(lat, 3),
            "lon": round(lon, 3),
            "bbox": bbox,
            "pop": pop,
            "area": area,
            "capitals": caps,
            "demonym": demonym,
            "languages": langs,
            "currencies": currs[:3],
            "landlocked": bool(mc.get("landlocked")),
            "borders": borders,
            "unMember": bool(mc.get("unMember")),
            "isMicro": is_micro,
            "polys": polys,
        })
        seen_iso2.add(iso2)

    country_by_iso2 = {c["iso2"]: c for c in countries}
    print(f"Built {len(countries)} countries ({sum(1 for c in countries if c['polys'])} with polygons, {sum(1 for c in countries if c['isMicro'])} micro-markers).")

    # Build Cities from Natural Earth 50m populated places
    print("Fetching Natural Earth 50m cities...")
    ne50_cities = fetch_json(URLS["ne50_cities"])
    cities_by_country = {}
    all_cities = []
    for feat in ne50_cities["features"]:
        p = feat["properties"]
        iso2 = (p.get("iso_a2") or "").upper()
        if iso2 not in country_by_iso2:
            continue
        name = (p.get("name") or "").strip()
        if not name:
            continue
        fcla = (p.get("featurecla") or "").lower()
        is_cap = ("admin-0 capital" in fcla) or (name in country_by_iso2[iso2]["capitals"])
        pop = int(p.get("pop_max") or 0)
        lat = round(float(p.get("latitude") or 0), 3)
        lon = round(float(p.get("longitude") or 0), 3)
        cities_by_country.setdefault(iso2, []).append({
            "name": name,
            "iso2": iso2,
            "country": country_by_iso2[iso2]["name"],
            "continent": country_by_iso2[iso2]["continent"],
            "lat": lat,
            "lon": lon,
            "pop": pop,
            "isCapital": is_cap,
        })

    # Keep all capitals + top cities per country (up to 6 per large country, 12 for mega countries)
    mega = {"US", "CN", "IN", "BR", "RU", "ZA", "AU", "CA", "GB", "DE", "FR", "JP", "MX", "ID"}
    cid = 1
    for iso2, clist in cities_by_country.items():
        # Deduplicate by name
        by_name = {}
        for ct in clist:
            k = ct["name"].lower()
            if k not in by_name or ct["pop"] > by_name[k]["pop"] or ct["isCapital"]:
                by_name[k] = ct
        uniq = sorted(by_name.values(), key=lambda x: (0 if x["isCapital"] else 1, -x["pop"]))
        cap_count = sum(1 for x in uniq if x["isCapital"])
        limit = max(cap_count + 2, 10 if iso2 in mega else 4)
        for ct in uniq[:limit]:
            rank = 1 if (ct["isCapital"] or ct["pop"] >= 4000000) else (2 if ct["pop"] >= 1000000 else 3)
            ct["id"] = f"city_{cid}"
            ct["rank"] = rank
            all_cities.append(ct)
            cid += 1

    # Add missing capitals for countries whose capital wasn't in NE50 cities
    covered_cap_iso2 = {ct["iso2"] for ct in all_cities if ct["isCapital"]}
    for c in countries:
        if c["iso2"] not in covered_cap_iso2 and c["capitals"]:
            all_cities.append({
                "id": f"city_{cid}",
                "name": c["capitals"][0],
                "iso2": c["iso2"],
                "country": c["name"],
                "continent": c["continent"],
                "lat": c["lat"],
                "lon": c["lon"],
                "pop": 0,
                "isCapital": True,
                "rank": 1,
            })
            cid += 1

    print(f"Built {len(all_cities)} world cities ({sum(1 for x in all_cities if x['isCapital'])} capitals).")

    # Build Rivers from Natural Earth 50m rivers + curated metadata
    print("Fetching Natural Earth 50m rivers...")
    ne_rivers = fetch_json(URLS["ne50_rivers"])
    river_feats = ne_rivers["features"]
    rivers = []
    for idx, (rname, aliases, cont, length_km, rcountries, mouth, rlat, rlon) in enumerate(RIVER_META):
        alias_low = [a.lower() for a in aliases]
        matched_lines = []
        for feat in river_feats:
            fn = (feat["properties"].get("name") or feat["properties"].get("name_en") or "").strip().lower()
            if not fn:
                continue
            if any(fn == a or (len(a) >= 5 and a in fn) for a in alias_low):
                matched_lines.extend(extract_lines(feat["geometry"], tol=0.14))
        rivers.append({
            "id": f"river_{idx + 1}",
            "name": rname,
            "continent": cont,
            "lengthKm": length_km,
            "countries": rcountries,
            "mouth": mouth,
            "lat": rlat,
            "lon": rlon,
            "lines": matched_lines[:14],
        })
    print(f"Built {len(rivers)} major rivers ({sum(1 for r in rivers if r['lines'])} with vector geometry).")

    # Build Lakes from Natural Earth 50m lakes + curated metadata
    print("Fetching Natural Earth 50m lakes...")
    ne_lakes = fetch_json(URLS["ne50_lakes"])
    lake_feats = ne_lakes["features"]
    lakes = []
    for idx, (lname, aliases, cont, area_km2, depth_m, wtype, lcountries, llat, llon) in enumerate(LAKE_META):
        alias_low = [a.lower() for a in aliases]
        matched_polys = []
        for feat in lake_feats:
            fn = (feat["properties"].get("name") or feat["properties"].get("name_en") or "").strip().lower()
            if not fn:
                continue
            if any(a in fn for a in alias_low):
                matched_polys.extend(extract_polys(feat["geometry"], tol=0.08))
        lakes.append({
            "id": f"lake_{idx + 1}",
            "name": lname,
            "continent": cont,
            "areaKm2": area_km2,
            "maxDepthM": depth_m,
            "waterType": wtype,
            "countries": lcountries,
            "lat": llat,
            "lon": llon,
            "polys": matched_polys[:8],
        })
    print(f"Built {len(lakes)} major lakes ({sum(1 for l in lakes if l['polys'])} with vector outlines).")

    os.makedirs(OUT_DIR, exist_ok=True)
    atlas = {
        "meta": {
            "source": "Natural Earth (Public Domain) + mledoze/countries + curated physical geography",
            "countries": len(countries),
            "cities": len(all_cities),
            "oceans": len(OCEANS),
            "rivers": len(rivers),
            "lakes": len(lakes),
            "mountains": len(MOUNTAINS),
            "volcanoes": len(VOLCANOES),
        },
        "continents": CONTINENTS,
        "countries": countries,
        "cities": all_cities,
        "oceans": OCEANS,
        "rivers": rivers,
        "lakes": lakes,
        "mountains": MOUNTAINS,
        "volcanoes": VOLCANOES,
    }

    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(atlas, f, ensure_ascii=False, separators=(",", ":"))

    size_kb = os.path.getsize(OUT_JSON) / 1024.0
    print(f"Wrote {OUT_JSON} ({size_kb:.1f} KB)")

    with open(OUT_NOTICE, "w", encoding="utf-8") as f:
        f.write(
            "World Atlas Static Dataset Attribution\n"
            "======================================\n"
            "- Coastlines, Country Borders, Populated Places, Rivers & Lakes: Natural Earth (https://www.naturalearthdata.com/) - Public Domain.\n"
            "- Country Metadata (demonyms, languages, currencies, borders, area): mledoze/countries (https://github.com/mledoze/countries) - ODbL / MIT.\n"
            "- Flags: SVG flags served via FlagCDN (https://flagcdn.com/) from public-domain national flag designs.\n"
            "- On-demand images & summaries: Wikipedia / Wikimedia Commons.\n"
        )


if __name__ == "__main__":
    main()
