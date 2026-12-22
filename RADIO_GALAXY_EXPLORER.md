# Radio Galaxy Explorer (local prototype)

Open http://127.0.0.1:8097/radio-galaxy-explorer.php while the development server is running, or open the Radio Galaxy Explorer link under All Tools / Deep Sky on your existing local PHP site.

To start the independent local server from this repository:
```powershell
php -S 127.0.0.1:8097 -t .
```
Stop that terminal with Ctrl+C when finished. The tool has no database requirement, migrations, API keys, account or subscription. It uses existing app-name configuration and theme colours. The explorer is a dedicated workspace linked from cards-index.php; it does not add the heavy sky viewers to the default dashboard.

## What is implemented
- Local 512-square DSS2 Red optical / NVSS 1.4 GHz radio FITS examples for Fornax A, M87 and 3C 31.
- Aladin Lite 3.9.2-beta reads actual FITS celestial WCS. Views share centre, TAN projection and angular width, north up/east left; either view can drive navigation.
- Radio blend on optical, a 45-arcsecond NVSS beam indicator, candidate-host rings, per-source browser notes, reproducible URL fragment and evidence JSON export.
- Field-width validation and conservative cached-footprint warnings. No substitution imagery on loading failure.
- Provenance, FITS downloads, original SkyView queries, units, display cuts, finite-pixel checks and SHA-256 hashes in data/radio-galaxy/manifest.json.
- Optional Legacy DR10 JPEG cutout at the current centre and scale opens externally. It is not silently substituted for the displayed DSS image.
- Aladin telemetry is disabled (log:false); page connect-src permits only this origin, data: and blob:. Core FITS imagery and viewer are vendored locally. External source links require an intentional click.

## Verified on HARDCODE-CC, 2026-10-29
PHP 8.5.1 syntax checks passed for radio-galaxy-explorer.php and cards-index.php; Node syntax check passed for assets/js/components/radio-galaxy.mjs.
scripts/prepare-radio-examples.py verified the three FITS pairs: actual TAN headers, matching CRVAL/CDELT/CRPIX, 512-square images, nonconstant signal, >99% finite data, SHA-256 hashes.
Edge UI checks passed: all three source selections, optical/radio rendering, radio opacity at 0 and 100, candidate mark/clear, per-source notes and reload persistence, URL restoration, invalid width 999 rejected, width 100 warns beyond cached footprint, and a 390px responsive viewport with no horizontal overflow. Sky canvases were verified square; the shared chart stylesheet's 300px max-height is locally overridden.
The final version also disables controls while FITS are loading, clears stale view links when changing source and preserves explicit image-failure status.
JSON export browser verification was interrupted while waiting for a download and the browser tool reset. No matching radio-evidence-3c31 JSON was found in the normal Downloads folder. Its completion remains unverified; the export was not repeated or routed around pending approval. Missing-file failure handling was reviewed but not yet exercised end-to-end in the browser. Test notes/candidates were cleared through the app.

## Scientific limits / next step
This is morphological inspection, not quantitative analysis or automated host classification. DSS photographic PSF and NVSS 45-arcsecond beam are unmatched; display stretch is not physical flux or significance. SkyView reprojection sampling does not improve survey resolution. Dates in the manifest are retrieval dates; no individual observation epoch is invented.
The retained private MGCLS bundle remains outside the web tree and is neither copied nor read at runtime. Its subjective Protégé rankings are not ground-truth hosts. None of its 6,161 sources is claimed to have verified image overlap in this prototype.
Official MGCLS data-release entry: https://mgcls.sarao.ac.za/data-releases/ ; DR1 DOI https://doi.org/10.48479/7epd-w356 . Original MGCLS FITS access/WCS, per-image beam and overlapping optical coverage still need connection and verification before adding those sources.
CDS image hosts timed out from this PC during work. NASA SkyView public FITS acquisition succeeded. No paid API or ML stack is involved.

## Files
Only pre-existing file changed: cards-index.php (one Deep Sky tool link).
New app files: radio-galaxy-explorer.php; assets/css/radio-galaxy.css; assets/js/components/radio-galaxy.mjs.
New data files: data/radio-galaxy/{manifest.json,README.md,*-optical.fits,*-radio.fits}.
New vendored viewer/licences: assets/vendor/aladin-lite/.
Data check/refetch utility: scripts/prepare-radio-examples.py (Python standard library only).
Run the check with python scripts/prepare-radio-examples.py; pass --download explicitly to regenerate the six named public FITS assets. No Git operations, deployment, production DB changes or global installations were used.

## Archive deletion diagnosis (read-only)
Target: C:\Users\hardc\Documents\PROJECTS\2026\Archived\Astronomaly-20261028-222405
The archive remains in place. No deletion, move, permission/ACL change, process termination or permanent deletion was attempted.
Observed: 1,091,954,937 file bytes; longest path 215 characters; directory owner HARDCODE-CC\\hardc with FullControl; no deny ACE found on any directory; 19 read-only files (including normal Git pack files); every file could be opened for an exclusive read, with no sharing or access failures; no process command line matched the archive path at the time of inspection.
These checks do not establish the cause of Explorer's delete failure, or exclude directory handles, antivirus/security intervention or Recycle Bin issues. The smallest next diagnostic is the exact Windows error text/path shown by the failed normal Delete attempt. No basis was found for changing permissions or permanently deleting anything.
Prior Recycle Bin operation was reported denied as "Attempted to perform an unauthorized operation". It was not retried.
