Add: Geomagnetic Storm History

What it does:
Displays past geomagnetic storms (KP, Dst, solar wind shocks, CMEs) on a historical timeline.

Why it fits:
• You already show current geomagnetic conditions.
• You already show correlations with earthquakes.
• But you do not yet have a historical record browser, which is crucial for analysis, pattern recognition, comparisons, and predictions.

User value:
This lets users explore:
• Major storms (e.g., 2003 Halloween, 2012 near miss, 2024 G5 event)
• Long-term trends
• Solar cycle variations
• Patterns leading up to big events
• Comparison with historical earthquakes

It fills a scientific gap in your suite.

Suggested Tile Name
Geomagnetic Storm Archive

Overview of historical geomagnetic storms with KP, Dst, and solar wind data.

Alternative names:

• Solar Storm History
• Solar Cycle Archive
• KP/Dst Historical Viewer
• Geomag Timeline
• Storm Events Database

Short description example:

Historical record of major geomagnetic storms with KP index, Dst deviations, CME events, and solar wind shock data for long-term analysis.

Below is a curated list of free, no-API-key, no-authentication data sources you can call directly from your frontend or backend for a Geomagnetic Storm History tool.

All of these are long-term stable sources used by scientific communities, and all allow direct HTTP/JSON/CSV/XML access without keys.

✅ 1. NOAA SWPC Datasets (No Key Needed)
a) Daily KP Index (historical)

Format: Plain text
URL:

https://services.swpc.noaa.gov/text/daily-geomagnetic-indices.txt


Includes: Kp, Ap, solar flux, A-indices, planetary values.
Covers decades of historical data.

<hr>
b) 3-Hour KP Index (Historical & Current)

URL:

https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json


This includes timestamps going back a long way.
Excellent for plotting historical geomagnetic storms.

<hr>
c) Dst Index (Geomagnetic Storm Measurement)

Kyoto WDC hosts Dst data publicly and free:

Monthly Dst (FTP/XML/Plain):

http://wdc.kugi.kyoto-u.ac.jp/dst_realtime/202501/index.html


Replace YYYYMM as needed.
You can scrape this page cleanly – the underlying data is plain text.

Archive index:

http://wdc.kugi.kyoto-u.ac.jp/dst_final/index.html

✅ 2. NOAA Solar Event Reports (Historic Storms)

All official major solar storms since 1996.

URL:

https://services.swpc.noaa.gov/json/solar_events.json


Contains:
• M/X flares
• CMEs
• Proton events
• Alerts
• Event timestamps

Perfect for storm identification.

✅ 3. CMEs from NASA DONKI (NO KEY REQUIRED for public mirror)

NASA DONKI normally requires a key, BUT they host a public mirror endpoint that allows anonymous reads:

https://kauai.ccmc.gsfc.nasa.gov/DONKI/WS/get/cme?catalog=ALL


(If it ever changes, I can give you fallback mirrors.)

Provides:
• CME time
• Speed
• Width
• Arrival predictions
• Linked solar events

✅ 4. OMNIWeb Data (Solar Wind, IMF, Shock Events)

NASA OMNI is fully public.

Browse or fetch CSV parameters here:

https://omniweb.gsfc.nasa.gov/


Quick links:
Hourly solar wind parameters CSV:

https://omniweb.gsfc.nasa.gov/cgi/nx1.cgi?activity=hourly


You can request parameters via URL query without auth.

Includes:
• Solar wind speed
• Solar wind density
• IMF Bz
• Shock flags
• Proton temperature
• Historical events since 1963

✅ 5. Historic Geomagnetic Storm Lists

NOAA provides a public archive of major storms:

Monthly/annual KP summaries:

https://www-app3.gfz-potsdam.de/kp_index/


PDF, TXT, and tabular KP reaching back many decades.

✅ 6. Real-Time + Historical Solar Wind (No Key)

SWPC solar wind JSON:

https://services.swpc.noaa.gov/products/solar-wind/plasma-7-day.json


Magnetic field (IMF):

https://services.swpc.noaa.gov/products/solar-wind/mag-7-day.json


These also contain rolling history for short-term storm analysis.

✅ 7. SOHO & STEREO CME Catalogs (Public, No Key)

Cactus CME Catalog (public CSV/XML):

http://sidc.oma.be/cactus/catalog/LASCO/


This is excellent for historical CME storms.

⭐ Best Data Sources for a Geomagnetic Storm History Tool

To build a clean timeline:

Use:

KP 3-hour index

Dst index

Solar event reports (solar_events.json)

Historical CMEs (DONKI public mirror or Cactus CME)

Solar wind shocks (OMNIWeb)

This lets you detect:
• Storm onset (sudden storm commencement)
• Main phase (Dst drop)
• Peak severity (Kp ≥ 7)
• Recovery phases
• Associated flares/CMEs