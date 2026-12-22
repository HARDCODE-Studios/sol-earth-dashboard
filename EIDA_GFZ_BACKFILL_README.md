# EIDA GFZ Earthquake Data Backfill

This document explains how to backfill your earthquakes database with historical data from the EIDA GFZ WebDC3 API, which contains earthquake data dating back to 1990.

## Overview

The EIDA GFZ (European Integrated Data Archive, GFZ Potsdam) provides comprehensive earthquake data through their WebDC3 service. This data complements the USGS data you're already collecting and provides historical coverage back to 1990.

## Database Migration

Before running the backfill, you need to update your database schema to support:
- `magnitude_type` field (ml, m, mb, mw, md)
- `source` field (usgs, eida_gfz)

### Run Migration

```bash
php cron/migrate_earthquake_eida_fields.php
```

This script will:
1. Add the `magnitude_type` column (VARCHAR(10))
2. Add the `source` column (VARCHAR(50), default 'usgs')
3. Add indexes for these new fields
4. Update the unique constraint to allow the same event ID from different sources
5. Set existing records to `source = 'usgs'`

## Backfill Script

The backfill script fetches earthquake data from EIDA GFZ in monthly chunks to avoid overwhelming the API.

### Basic Usage

```bash
php cron/backfill_earthquakes_from_eida.php [start_year] [end_year] [min_magnitude]
```

### Examples

**Backfill all data from 1990 to present (magnitude 4.4+):**
```bash
php cron/backfill_earthquakes_from_eida.php 1990 2024
```

**Backfill a specific year (magnitude 4.4+):**
```bash
php cron/backfill_earthquakes_from_eida.php 2020 2020
```

**Backfill with minimum magnitude 4.0:**
```bash
php cron/backfill_earthquakes_from_eida.php 1990 2024 1 4.0
```

**Backfill with minimum magnitude 3.5:**
```bash
php cron/backfill_earthquakes_from_eida.php 1990 2024 1 3.5
```

**Backfill with minimum magnitude 3.0:**
```bash
php cron/backfill_earthquakes_from_eida.php 1990 2024 1 3.0
```

**Backfill with minimum magnitude 2.0:**
```bash
php cron/backfill_earthquakes_from_eida.php 1990 2024 1 2.0
```

**Backfill with minimum magnitude 4.0:**
```bash
php cron/backfill_earthquakes_from_eida.php 1990 2024 1 4.0
```

**Backfill all earthquakes (magnitude 0.0+):**
```bash
php cron/backfill_earthquakes_from_eida.php 1990 2024 1 0.0
```

**Test with a small range first (magnitude 3.5+):**
```bash
php cron/backfill_earthquakes_from_eida.php 2024 2024
```

### Parameters

- `start_year` (optional): Starting year (default: 1990)
- `end_year` (optional): Ending year (default: current year)
- `min_magnitude` (optional): Minimum magnitude to fetch (default: 4.4)

### Features

- **Incremental Processing**: Processes data month-by-month to avoid API limits
- **Duplicate Detection**: Uses composite unique key (source, event_id) to prevent duplicates
- **Sun-facing Calculations**: Automatically calculates sun-facing status for each earthquake
- **Error Handling**: Retries failed requests up to 3 times with exponential backoff
- **Progress Reporting**: Shows progress every 100 events and logs summary per year
- **Rate Limiting**: Waits 1 second between months to be respectful to the API

### Output

The script will output:
- Progress indicators every 100 events
- Summary statistics per year
- Final totals: inserted, updated, skipped, errors

All activity is also logged to the daily log file in `logs/`.

### Time Estimate

Processing all data from 1990-2024 (35 years) may take several hours depending on:
- Number of earthquakes per month
- API response times
- Your network connection

**Recommendation**: Start with a small test (e.g., one year) to verify everything works before running the full backfill.

## Data Fields

EIDA GFZ data includes:
- **Time**: ISO 8601 format (YYYY-MM-DDTHH:MM:SS)
- **Magnitude**: Decimal value
- **Magnitude Type**: ml, m, mb, mw, or md
- **Latitude/Longitude**: Decimal degrees
- **Depth**: Kilometers
- **Event ID**: Unique identifier (e.g., "20251115_0000025")
- **Location Name**: Human-readable location (e.g., "Off Coast of Central America")

## Notes

- The EIDA GFZ API returns data as a JSON array (not standard JSON objects)
- Data is stored with `source = 'eida_gfz'` to distinguish from USGS data
- Existing USGS data is not affected
- If an event exists with the same ID from a different source, it will be inserted as a separate record

## Troubleshooting

**"Column already exists" errors**: Run the migration script again - it checks for existing columns before adding them.

**HTTP timeout errors**: The script includes retry logic. If you continue to have issues, you can process smaller date ranges.

**Memory issues**: If processing large date ranges, you may need to increase PHP memory limit:
```bash
php -d memory_limit=512M cron/backfill_earthquakes_from_eida.php 1990 2024 3.0
```

## API Information

- **Endpoint**: http://eida.gfz.de/webdc3/wsgi/event/sp
- **Documentation**: http://eida.gfz.de/webdc3/
- **No authentication required**: The API is publicly accessible

