# Schumann Resonance Data Sources - Updated

## New Data Sources Added

I've added several new data sources to improve real data availability:

### 1. **VLF Cumiana Station (Italy)** ⭐ **RECOMMENDED - NOW ACTIVE**
- **ID:** `vlf_cumiana`
- **URL:** http://www.vlf.it/cumiana/livedata.html
- **Status:** Available
- **Type:** Web scraping
- **Note:** Real-time VLF monitoring from Cumiana, Italy. Provides live spectrograms and data.
- **Currently set as active source**

### 2. **Schumann Resonance Today**
- **ID:** `schumann_today`
- **URL:** https://schumannresonance.today/
- **Status:** Experimental
- **Type:** Web scraping
- **Note:** Real-time Schumann Resonance measurements and visualizations

### 3. **Improved GCI HeartMath**
- **ID:** `gci_heartmath`
- **URL:** https://www.heartmath.org/gci/gcms/live-data/
- **Status:** Updated endpoints
- **Type:** Web scraping
- **Note:** Fixed endpoints to use current URLs

## How to Switch Data Sources

Edit `config/schumann_data_sources.php` and change the `active_source`:

```php
'active_source' => 'vlf_cumiana',  // Currently active - recommended
// or
'active_source' => 'schumann_today',  // Alternative
// or
'active_source' => 'gci_heartmath',  // Original source (may have 404 issues)
// or
'active_source' => 'simulated',  // Fallback to simulated data
```

## Data Priority

The system now fetches data in this order:
1. **Database** - Real stored data (if available)
2. **Active External Source** - Based on `active_source` setting
3. **Simulated Data** - Only as last resort

## Testing the New Sources

Run the cron job to test fetching:
```bash
php cron/fetch_schumann_resonance.php
```

Or test the API directly:
```bash
curl "http://solar-damage-report.hc/api/get_schumann_resonance.php?hours=24"
```

## Notes

- **Cumiana** is currently the most reliable source as it's a well-established monitoring station
- All sources use web scraping, so they may occasionally fail
- Data is cached for 5 minutes to reduce server load
- The system will automatically fall back to simulated data if all sources fail

## Future Improvements

Consider:
1. Adding more VLF OpenLab stations (Etna, Romagna, etc.)
2. Implementing direct API access if sources provide it
3. Adding data validation and quality checks
4. Implementing WebSocket connections for real-time updates (if available)
