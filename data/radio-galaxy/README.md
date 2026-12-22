# Radio Galaxy Explorer data

6,161 MGCLS extended-source positions are in `mgcls-catalogue.json`, from the published Lochner & Rudnick (2024) catalogue (DOI 10.5281/zenodo.14440674). Rank is a follow-up order, not a host label. MeerKAT mosaic pixels are not included. The viewer fetches NASA SkyView cutouts at those coordinates (DSS2 Red, 2MASS-J, NVSS, SUMSS, TGSS ADR1, VLA FIRST). RACS is not served as image data by SkyView.

Three public NVSS/DSS examples remain as local FITS cutouts, retrieved 2026-10-29 from NASA/HEASARC SkyView.
The six local FITS files are 512 × 512 TAN reprojections of NVSS and DSS2 Red, approximately 6.4 MB total. They preserve WCS, units, survey and processing HISTORY. manifest.json records exact query URLs, SHA-256 hashes, pixel statistics and selected FITS header values.

NVSS: Condon et al. 1998, AJ 115, 1693, https://www.cv.nrao.edu/nvss/ . 1.4 GHz continuum, 45 arcsecond FWHM; coverage north of -40 degrees. The beam size comes from the survey documentation; it is not inferred from the sampled pixel size. Original observations were not simultaneous with the optical plates.
DSS: STScI Digitized Sky Survey, https://archive.stsci.edu/dss/ . DSS2 Red photographic plates; PSF and plate epochs vary. These cutout headers do not provide individual observation dates.
SkyView: https://skyview.gsfc.nasa.gov/ . Data-use guidance: https://skyview.gsfc.nasa.gov/current/help/acknowledge.html . Cite the underlying surveys for scientific use and SkyView (McGlynn, Scollick & White, 1998, IAU Symposium 179, 465). DSS includes POSS-II and southern SERC/AAO photographic survey material: original ownership and acknowledgements remain with the survey institutions; obtain original plate provenance before publication. These files are public research data, not a new licence grant over underlying survey material.

The named optical associations are curated demonstration targets, not predictions produced by this tool. Source reference links are in the manifest. Each pair has matching CRVAL/CDELT/CRPIX/projection and >99% finite pixel coverage, plus nonconstant signal. This establishes usable cutouts, not proof of a host association.
No MGCLS catalogue rows, subjective scores or private provenance files were copied into the web tree. The private retained bundle remains untouched.
Aladin Lite is distributed separately under LGPL-3.0-or-later; see assets/vendor/aladin-lite/NOTICE.txt.

Rebuild/check manifest: python scripts/prepare-radio-examples.py
Explicitly refetch the public FITS assets: python scripts/prepare-radio-examples.py --download
The script uses Python's standard library and writes only these named assets and manifest.
