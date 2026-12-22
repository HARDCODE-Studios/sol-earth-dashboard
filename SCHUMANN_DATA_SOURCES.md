# Schumann Resonance Data Sources

This document describes available data sources for Schumann Resonance measurements and how to integrate them.

## Current Status

**⚠️ IMPORTANT:** Currently, the system uses **simulated data** by default. Real data integration requires additional implementation.

## Available Data Sources

### 1. Global Coherence Initiative (HeartMath Institute) ⭐ **RECOMMENDED**

- **Website:** https://www.heartmath.org/gci/gcms/live-data/
- **Type:** Web scraping (no public API)
- **Status:** Live data available
- **Stations:** Multiple worldwide (California, Saudi Arabia, Lithuania, Canada, New Zealand, South Africa)
- **Data Format:** Real-time visualizations and spectrograms
- **Access:** Public viewing, but no API
- **Implementation:** Requires web scraping (check Terms of Service first!)

**To Enable:**
1. ✅ **Already Implemented!** The web scraping function is ready
2. Set `'active_source' => 'gci_heartmath'` in `config/schumann_data_sources.php` (already set)
3. Enable scraping: `'scraping' => ['enabled' => true]` (already enabled)

**⚠️ Important Limitations:**
- GCI's website uses JavaScript to load data dynamically, which means simple HTML scraping may not capture all data
- The scraper tries multiple strategies but may still fall back to simulated data
- For best results, consider:
  - Using a headless browser (Puppeteer, Selenium) for JavaScript execution
  - Contacting GCI directly for API access
  - Using alternative sources like VLF OpenLab that may have simpler page structures

### 2. VLF OpenLab Observatories ⭐ **MULTIPLE STATIONS**

- **Website:** http://www.vlf.it/
- **Type:** Web scraping
- **Status:** Public access available
- **Stations Available:**
  - Cumiana, Italy: http://www.vlf.it/cumiana/
  - Etna Volcano, Italy: http://www.vlf.it/etna/
  - Romagna, Italy: http://www.vlf.it/romagna/
  - Medicina, Italy: http://www.vlf.it/medicina/
  - Casina, Italy: http://www.vlf.it/casina/
  - Sardegna, Italy: http://www.vlf.it/sardegna/
  - Houeillès, France: http://www.vlf.it/houeilles/
  - Sudbury, Canada: http://www.vlf.it/sudbury/

**To Enable:**
1. Review VLF OpenLab Terms of Service
2. Implement scraping for desired station(s)
3. Set `'active_source' => 'vlf_openlab'` in config
4. Specify station in function call

### 3. Tomsk State University (Russia)

- **Website:** https://sosrff.tsu.ru/
- **Type:** Subscription (paid)
- **Status:** Restricted - requires paid subscription
- **Access:** Email delivery of PDF data
- **Note:** Previously public, now subscription-only

**Not Recommended:** Requires payment and manual data processing.

### 4. Simulated Data (Current Default)

- **Type:** Mathematical simulation
- **Status:** Always available
- **Purpose:** Demonstration and testing
- **Accuracy:** Not real measurements

## Configuration

Edit `config/schumann_data_sources.php` to:

1. **Change Active Source:**
   ```php
   'active_source' => 'gci_heartmath', // or 'vlf_openlab', 'simulated'
   ```

2. **Enable Web Scraping:**
   ```php
   'scraping' => [
       'enabled' => true, // Set to true to enable scraping
       // ... other settings
   ],
   ```

3. **Add API Keys (if needed):**
   ```php
   'api_keys' => [
       'gci_heartmath' => 'your_key_here',
   ],
   ```

## Implementation Guide

### Step 1: Choose a Data Source

Review the available sources above and select one that fits your needs.

### Step 2: Check Terms of Service

**CRITICAL:** Before implementing web scraping:
- Read the website's Terms of Service
- Check robots.txt (e.g., https://www.heartmath.org/robots.txt)
- Respect rate limits
- Consider contacting the organization for permission

### Step 3: Implement Data Fetching

Edit `api/get_schumann_resonance.php` and implement the fetch function:

```php
function fetchFromGCI($startDateTime, $endDateTime) {
    // 1. Make HTTP request to GCI page
    // 2. Parse HTML/JSON response
    // 3. Extract frequency data
    // 4. Convert to our format:
    //    [
    //        ['datetime' => '2024-01-01 12:00:00', 'frequency' => 7.84, 'value' => 7.84],
    //        ...
    //    ]
    // 5. Return array or null if failed
}
```

### Step 4: Test and Validate

- Test with recent dates
- Verify data format matches expected structure
- Check error handling
- Monitor rate limits

### Step 5: Update Configuration

Set the active source in `config/schumann_data_sources.php`:
```php
'active_source' => 'gci_heartmath', // or your chosen source
```

## Data Format

All data sources must return data in this format:

```php
[
    [
        'datetime' => '2024-01-01 12:00:00', // ISO format
        'frequency' => 7.84,                  // Hz, 2 decimal places
        'value' => 7.84                       // Same as frequency
    ],
    // ... more data points
]
```

## Rate Limits

Respect rate limits to avoid being blocked:
- **GCI:** ~60 seconds between requests (recommended)
- **VLF OpenLab:** ~30 seconds between requests
- Use caching to reduce requests

## Legal Considerations

⚠️ **IMPORTANT:**
- Always check Terms of Service before scraping
- Respect robots.txt
- Don't overload servers with requests
- Consider contacting organizations for API access
- Attribute data sources appropriately

## Contact Information

- **GCI/HeartMath:** https://www.heartmath.org/contact/
- **VLF OpenLab:** Check individual station pages for contact info
- **Tomsk University:** https://sosrff.tsu.ru/

## Future Improvements

Potential enhancements:
1. Database caching of historical data
2. Multiple source aggregation
3. Real-time WebSocket connections (if available)
4. API integration if sources provide APIs
5. Data quality validation and filtering

## Support

For questions or issues:
1. Check this documentation
2. Review `config/schumann_data_sources.php`
3. Check API logs for errors
4. Verify data source availability
