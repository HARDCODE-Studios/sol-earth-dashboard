"""Rebuild the public example manifest; optionally refetch the six NASA FITS cutouts.
Run from the repository: python scripts/prepare-radio-examples.py [--download]
Standard library only. Never reads the private MGCLS reference folder.
"""
from pathlib import Path
from urllib.request import urlopen
from urllib.parse import urlencode
from datetime import datetime, timezone
import argparse, hashlib, json, math, struct
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "radio-galaxy"
SOURCES = [
    dict(id="fornax-a", name="Fornax A / NGC 1316", ra=50.673825, dec=-37.208227, fov=1.2,
         context="Extended radio lobes around NGC 1316. Their brightness peaks are not the optical host position.",
         reference="https://simbad.cds.unistra.fr/simbad/sim-id?Ident=NGC+1316"),
    dict(id="m87", name="M87 / Virgo A", ra=187.70593, dec=12.39112, fov=0.4,
         context="Bright central radio galaxy. The 45-arcsecond NVSS beam cannot resolve the small optical jet.",
         reference="https://simbad.cds.unistra.fr/simbad/sim-id?Ident=M+87"),
    dict(id="3c31", name="3C 31 / NGC 383", ra=16.8542, dec=32.4126, fov=0.5,
         context="Extended radio structure in a field with multiple optical galaxies. Proximity alone does not establish a host.",
         reference="https://simbad.cds.unistra.fr/simbad/sim-id?Ident=3C+31"),
]
def inspect_fits(path):
    data = path.read_bytes()
    if data[:6] != b"SIMPLE": raise ValueError(f"{path}: not FITS")
    header, offset = {}, 0
    while True:
        card = data[offset:offset+80].decode("ascii")
        offset += 80
        if card[:8] == "END     ": break
        if card[8:10] == "= ":
            value = card[10:].split(" /", 1)[0].strip().strip("'").strip()
            try: value = float(value.replace("D", "E"))
            except ValueError: pass
            header[card[:8].strip()] = value
    offset = ((offset + 2879) // 2880) * 2880
    assert header["BITPIX"] == -32 and header["NAXIS1"] == header["NAXIS2"] == 512
    assert header["CTYPE1"] == "RA---TAN" and header["CTYPE2"] == "DEC--TAN"
    raw = struct.unpack_from(">262144f", data, offset)
    values = sorted(v for v in raw if math.isfinite(v) and abs(v) < 1e20)
    assert len(values) / len(raw) > .99, f"{path}: incomplete coverage"
    assert values[-1] > values[0], f"{path}: no varying image signal"
    # Display cuts only; never use them to infer significance or contours.
    lo, hi = values[int(len(values)*.02)], values[int(len(values)*.995)]
    if hi <= lo: hi = values[-1]
    return dict(sha256=hashlib.sha256(data).hexdigest(), bytes=len(data),
                finiteFraction=len(values)/len(raw), cuts=[lo,hi],
                fitsHeader={k:header[k] for k in ("CTYPE1","CTYPE2","CRVAL1","CRVAL2","CDELT1","CDELT2","CRPIX1","CRPIX2","EQUINOX","BUNIT","SURVEY","DATE-OBS","BMAJ","BMIN") if k in header})
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--download", action="store_true")
    args=parser.parse_args()
    OUT.mkdir(parents=True,exist_ok=True)
    sources=[]
    for original in SOURCES:
        source=original.copy()
        for kind,survey in (("optical","DSS2 Red"),("radio","NVSS")):
            filename=f"{source['id']}-{kind}.fits"
            file=OUT/filename
            query="https://skyview.gsfc.nasa.gov/current/cgi/runquery.pl?"+urlencode(
                dict(Position=f"{source['ra']},{source['dec']}",Survey=survey,Coordinates="J2000",Projection="Tan",Pixels=512,Size=source["fov"],Return="FITS"))
            if args.download:
                body=urlopen(query,timeout=90).read()
                if body[:6]!=b"SIMPLE": raise ValueError("Provider did not return FITS")
                part=file.with_suffix(".fits.part")
                part.write_bytes(body)
                inspect_fits(part)
                part.replace(file)
            info=inspect_fits(file)
            for axis in (1,2):
                assert abs(info["fitsHeader"][f"CRVAL{axis}"] - source["ra" if axis==1 else "dec"]) < 1e-7
            info.update(file=f"data/radio-galaxy/{filename}", queryUrl=query, survey=survey)
            source[kind]=info
        assert all(source["optical"]["fitsHeader"][k] == source["radio"]["fitsHeader"][k] for k in ("CRPIX1","CRPIX2","CRVAL1","CRVAL2","CDELT1","CDELT2","CTYPE1","CTYPE2"))
        assert source["optical"]["fitsHeader"]["CDELT2"] == source["radio"]["fitsHeader"]["CDELT2"]
        sources.append(source)
        print(source["id"], "paired WCS / finite coverage / SHA-256 verified")
    manifest=dict(schemaVersion=1,retrievedAt=datetime.fromtimestamp(max(p.stat().st_mtime for p in OUT.glob("*.fits")),timezone.utc).date().isoformat(),verifiedAt=datetime.now(timezone.utc).isoformat(),
                  provenance="NASA/HEASARC SkyView reprojections of NVSS and DSS2 Red. Observation dates unknown; retrieval is not observation.",
                  sources=sources)
    (OUT/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
if __name__=="__main__": main()
