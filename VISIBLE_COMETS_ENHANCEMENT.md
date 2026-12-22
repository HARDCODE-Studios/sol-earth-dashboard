# Visible Comets Component Enhancement

## Overview
Completely rebuilt and enhanced the visible comets feature to provide accurate, up-to-date comet data with rich UI and comprehensive ephemeris information.

## Changes Made

### 1. Enhanced COBS Scraper (`cron/fetch_cobs_comets.php`)
- **Completely rewritten** to fetch from multiple COBS sources:
  - COBS statistics page for current year
  - COBS homepage for recently visible comets
- **Fetches comprehensive data**:
  - Orbital elements (perihelion distance, eccentricity, inclination, etc.)
  - Comet images (automatically cached)
  - Comet designations and names
- **Robust parsing** with multiple fallback patterns
- **Processes up to 25 visible comets** with rate limiting

### 2. Ephemeris Data Fetching (`cron/fetch_visible_comets_ephemeris.php`)
- **New cron script** to update ephemeris data for visible comets
- **Uses JPL Horizons API** for accurate position data
- **Falls back to local calculation** when JPL API unavailable
- **Updates ephemeris** for comets updated in last 60 days
- **Stores 30 days back, 60 days forward** of ephemeris data
- **Intelligent caching**: Only updates if ephemeris extends less than 7 days into future

### 3. Improved JPL Horizons Integration (`includes/jpl_horizons.php`)
- **Enhanced API call format** with proper parameter handling
- **Better error handling** and logging
- **Improved designation parsing** for various comet formats
- **GET and POST fallback** for maximum compatibility

### 4. Enhanced UI Component (`assets/js/components/comets.js`)
- **Rich visual status indicators**:
  - Visibility badges (Naked Eye, Binoculars, Telescope, Large Scope)
  - Color-coded magnitude indicators
  - Data freshness badges
- **Comprehensive information display**:
  - Current position (RA/Dec) with magnitude
  - Distance from Earth
  - Orbital elements (perihelion, period, eccentricity)
  - Perihelion time with countdown
  - Recent ephemeris table with past/future indicators
- **Better empty states**:
  - Informative messages when data is updating
  - Placeholders for missing data
- **Enhanced ephemeris table**:
  - Past and future ephemeris clearly marked
  - Scrollable table for large datasets
  - Timestamps with date/time display
- **Footer with data source attribution**

### 5. Cron Integration (`cron/cron-manager.php`)
- Added `fetch_visible_comets_ephemeris.php` to daily cron group
- Runs at 2 AM daily alongside other comet data fetches

## Data Flow

1. **Daily at 2 AM**: `fetch_cobs_comets.php` runs
   - Scrapes COBS for visible comets
   - Fetches orbital elements and images
   - Stores in database

2. **Daily at 2 AM**: `fetch_visible_comets_ephemeris.php` runs
   - Finds comets needing ephemeris updates
   - Fetches from JPL Horizons API
   - Falls back to local calculation if needed
   - Stores ephemeris in database

3. **On Page Load**: API endpoint serves data
   - Returns comets with orbital elements
   - Includes current ephemeris position
   - Includes recent ephemeris history
   - Falls back to COBS API if database stale

4. **UI Rendering**: JavaScript component displays
   - Rich comet cards with all available data
   - Visual status indicators
   - Interactive accordion sections
   - Real-time position information

## Features

### Visibility Indicators
- **Naked Eye** (magnitude ≤ 6): Green badge
- **Binoculars** (6 < mag ≤ 9): Yellow badge
- **Telescope** (9 < mag ≤ 12): Blue badge
- **Large Scope** (mag > 12): Gray badge

### Data Completeness
- Shows placeholder when orbital data is updating
- Displays "Position data updating..." when ephemeris pending
- Data freshness badges show last update time

### User Experience
- Responsive card layout (1 column mobile, 2 tablet, 3 desktop)
- Hover effects on cards
- Clickable images (open COBS page)
- Collapsible sections for details
- Refresh button to reload data
- Source attribution footer

## API Endpoints

### GET `/api/get_visible_comets.php`
Returns list of visible comets with ephemeris data.

**Query Parameters:**
- `limit` (optional): Number of comets to return (default: 20)
- `refresh` (optional): Force refresh from COBS API (default: false)

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "designation": "C/2025 T1",
      "name": "Comet C/2025 T1 (ATLAS)",
      "source_url": "https://www.cobs.si/comet/1234/",
      "image_url": "/cache/comet_1234.jpg",
      "perihelion_distance": 0.5,
      "absolute_magnitude": 8.5,
      "orbital_period": 2500.0,
      "eccentricity": 0.99,
      "perihelion_time": "2025-12-15 00:00:00",
      "current_ephemeris": {
        "ra": 120.5,
        "dec": -15.3,
        "magnitude": 10.2,
        "delta": 1.2
      },
      "recent_ephemeris": [...]
    }
  ],
  "source": "database"
}
```

## Database Schema

The component uses existing `comets` and `comet_ephemeris` tables:
- `comets`: Stores comet metadata and orbital elements
- `comet_ephemeris`: Stores position data (RA, Dec, magnitude, distance) for specific dates

## Future Enhancements

Potential improvements:
1. Interactive sky map showing comet positions
2. Observation planning tools (best viewing times)
3. Comet brightness predictions
4. Integration with observation logs
5. Push notifications for brightening comets
6. Export ephemeris data to various formats

## Testing

To test the enhancements:

1. **Run the scrapers manually:**
   ```bash
   php cron/fetch_cobs_comets.php
   php cron/fetch_visible_comets_ephemeris.php
   ```

2. **Check the API:**
   ```
   https://solar-damage-report.hc/api/get_visible_comets.php?limit=5
   ```

3. **View the page:**
   ```
   https://solar-damage-report.hc/card-view.php?card=visible-comets
   ```

## Troubleshooting

### No comets showing:
- Check if `fetch_cobs_comets.php` ran successfully
- Verify database has comet records
- Check logs for errors

### No ephemeris data:
- Ensure `fetch_visible_comets_ephemeris.php` is running
- Check if comets have orbital elements (required for ephemeris calculation)
- Verify JPL Horizons API is accessible
- Check logs for JPL API errors

### Images not loading:
- Verify image cache directory is writable
- Check if COBS images are accessible
- Review image cache logs
