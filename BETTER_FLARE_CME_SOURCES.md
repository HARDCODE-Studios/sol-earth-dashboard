# Better Resources for Real-Time Flare and CME Data

## Current Sources (Issues Identified)

### Current Implementation
1. **NOAA SWPC GOES XRS** (`fetch_solar_flares.php`)
   - Multiple endpoints tried (30d, 7d, 1d, etc.)
   - **Problem**: Many endpoints return 404 (API structure changed)
   - **Problem**: Limited to GOES satellite data only
   - **Problem**: No real-time CME data

2. **NOAA SWPC CME Analysis** (`fetch_comprehensive_flares.php`)
   - `https://services.swpc.noaa.gov/json/cme_analysis.json`
   - **Problem**: May not be real-time
   - **Problem**: Limited metadata

3. **NASA DONKI** (`fetch_nasa_flares.php`)
   - Currently using DEMO_KEY (limited)
   - **Problem**: Not integrated into main refresh cycle
   - **Problem**: Requires API key for full access

## Recommended Better Sources

### 1. **NASA DONKI API** ⭐ **BEST FOR REAL-TIME**

**Why Better:**
- Official NASA space weather database
- Real-time updates
- Comprehensive event types (FLR, CME, GST, RBE, SEP, MPC)
- Free API key available
- Well-documented JSON API

**Endpoints:**
```
https://api.nasa.gov/DONKI/FLR?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&api_key=YOUR_KEY
https://api.nasa.gov/DONKI/CME?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&api_key=YOUR_KEY
https://api.nasa.gov/DONKI/GST?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&api_key=YOUR_KEY
```

**Features:**
- Solar Flares (FLR): Begin/peak/end times, class, active region, source location
- CMEs: Speed, angular width, Earth-directed flag, impact probability
- Geomagnetic Storms (GST): Kp index, storm times
- Radiation Belt Enhancements (RBE)
- Solar Energetic Particles (SEP)
- Magnetopause Crossings (MPC)

**Get API Key:**
- Visit: https://api.nasa.gov/
- Free, no approval needed
- Rate limit: 1000 requests/hour (more than enough)

**Implementation Priority: HIGH**

---

### 2. **Helioviewer API** ⭐ **BEST FOR IMAGES + METADATA**

**Why Better:**
- Real-time solar images with flare/CME metadata
- Multiple instruments (SDO, SOHO, STEREO)
- Event detection integrated with images
- Free, no API key required

**Endpoints:**
```
https://api.helioviewer.org/v2/getEvents/?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
https://api.helioviewer.org/v2/getJP2Image/?date=YYYY-MM-DDTHH:MM:SS&sourceId=14
```

**Features:**
- Flare events with precise timing
- CME detections
- Active region tracking
- Image metadata linked to events

**Implementation Priority: MEDIUM** (complements DONKI)

---

### 3. **ESA Space Weather Service**

**Why Better:**
- European Space Agency official data
- Real-time CME alerts
- Different perspective/validation source
- Free access

**Endpoints:**
```
https://swe.ssa.esa.int/web/guest/data-display-services
```

**Features:**
- CME catalog
- Solar flare database
- Real-time alerts
- Forecast data

**Implementation Priority: MEDIUM** (backup/validation)

---

### 4. **CCMC CME Scoreboard**

**Why Better:**
- Real-time CME arrival predictions
- Earth impact probability
- Speed and direction data
- Model-based forecasts

**Endpoints:**
```
https://ccmc.gsfc.nasa.gov/scoreboards/cme/
```

**Features:**
- CME arrival time predictions
- Geomagnetic storm forecasts
- Multiple model comparisons
- Historical accuracy tracking

**Implementation Priority: LOW** (forecast data, not real-time detections)

---

### 5. **SpaceWeatherLive.com API** (Unofficial)

**Why Better:**
- Aggregates multiple sources
- Real-time updates
- User-friendly format
- CME alerts

**Note:** May require web scraping (no official API)

**Implementation Priority: LOW** (scraping not ideal)

---

## Recommended Implementation Plan

### Phase 1: Enhance NASA DONKI Integration (HIGH PRIORITY)

**Action Items:**
1. Get free NASA API key from https://api.nasa.gov/
2. Update `fetch_nasa_flares.php` to use real API key
3. Add CME endpoint: `DONKI/CME`
4. Add to main refresh cycle (currently only in maintenance)
5. Add error handling for rate limits

**Expected Benefits:**
- More reliable than NOAA endpoints
- Real-time CME data with speed/direction
- Better metadata (active regions, impact probability)
- Official NASA source

### Phase 2: Add Helioviewer Events API (MEDIUM PRIORITY)

**Action Items:**
1. Create new script: `fetch_helioviewer_events.php`
2. Fetch flare/CME events from Helioviewer
3. Cross-reference with DONKI data for validation
4. Link events to solar images

**Expected Benefits:**
- Image-linked event data
- Additional validation source
- Better active region tracking

### Phase 3: Add ESA as Backup (MEDIUM PRIORITY)

**Action Items:**
1. Research ESA API endpoints
2. Create `fetch_esa_space_weather.php`
3. Use as validation/backup source

**Expected Benefits:**
- Independent validation
- European perspective
- Additional data points

## Code Changes Needed

### 1. Update `fetch_nasa_flares.php`

**Current Issues:**
- Uses DEMO_KEY (limited)
- Only fetches flares (not CMEs)
- Not in main refresh cycle

**Recommended Changes:**
```php
// Add to config/config.php:
'nas_api_key' => 'YOUR_NASA_API_KEY_HERE',

// Update fetch_nasa_flares.php to:
// 1. Use real API key from config
// 2. Add CME endpoint
// 3. Add GST (geomagnetic storms) endpoint
// 4. Better error handling
```

### 2. Add to `cron-manager.php`

**Current:** `fetch_nasa_flares.php` is in 'maintenance' group (rarely runs)

**Recommended:** Add to 'frequent' group for real-time updates

### 3. Create New Script: `fetch_donki_cme.php`

**Purpose:** Dedicated CME fetching from DONKI

**Features:**
- Real-time CME detections
- Speed, width, direction
- Earth impact probability
- Multiple CME types

## Comparison Table

| Source | Real-Time | CME Data | Flare Data | API Key | Reliability | Priority |
|--------|-----------|----------|------------|---------|-------------|----------|
| **NASA DONKI** | ✅ Yes | ✅ Excellent | ✅ Excellent | Free | ⭐⭐⭐⭐⭐ | **HIGH** |
| **Helioviewer** | ✅ Yes | ✅ Good | ✅ Good | None | ⭐⭐⭐⭐ | MEDIUM |
| **NOAA SWPC** | ⚠️ Partial | ⚠️ Limited | ⚠️ 404s | None | ⭐⭐⭐ | LOW |
| **ESA** | ✅ Yes | ✅ Good | ✅ Good | None | ⭐⭐⭐⭐ | MEDIUM |
| **CCMC** | ⚠️ Forecast | ✅ Predictions | ❌ No | None | ⭐⭐⭐ | LOW |

## Immediate Action Items

1. **Get NASA API Key** (5 minutes)
   - Visit: https://api.nasa.gov/
   - Register for free API key
   - Add to `config/config.php`

2. **Update `fetch_nasa_flares.php`** (30 minutes)
   - Use real API key
   - Add CME endpoint
   - Improve error handling

3. **Add to Refresh Cycle** (10 minutes)
   - Move from 'maintenance' to 'frequent' group
   - Test with Refresh button

4. **Create CME Script** (1 hour)
   - New `fetch_donki_cme.php`
   - Dedicated CME data fetching
   - Better CME metadata

## Expected Improvements

After implementing NASA DONKI properly:
- ✅ More reliable real-time flare data
- ✅ Real-time CME detections (currently missing)
- ✅ Better metadata (speed, direction, impact probability)
- ✅ Official NASA source (more authoritative)
- ✅ No more 404 errors from NOAA endpoints
- ✅ Better active region tracking

## Testing

After implementation:
1. Click Refresh button
2. Check logs for DONKI API calls
3. Verify CME data in database
4. Compare with NOAA data for validation
5. Monitor for 24 hours to ensure reliability

