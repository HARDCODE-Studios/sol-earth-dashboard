# Sol-Earth Dashboard

A dashboard that correlates solar events with earthquake occurrences, and includes sky, atlas, and observing tools.

**[Open the live tool](https://www.hardcode-studios.com/sol-earth-dashboard/)**

![Sol-Earth Dashboard live SOHO solar image gallery](docs/screenshots/sol-earth-dashboard.jpg)

The live dashboard displays recent SOHO extreme-ultraviolet solar observations in its image grid. The timestamps and imagery are a snapshot; live observations change over time.

## Explore the standalone tools

| Tool | Live demo | Source |
| --- | --- | --- |
| Radio Galaxy Explorer | [Open](https://www.hardcode-studios.com/sol-earth-dashboard/radio-galaxy-explorer.php) | [Repository and screenshot](https://github.com/HARDCODE-Studios/radio-galaxy-explorer) |
| Sky Chart | [Open](https://www.hardcode-studios.com/sol-earth-dashboard/constellation-map.php) | [Repository and screenshot](https://github.com/HARDCODE-Studios/sky-chart) |
| World Atlas | [Open](https://www.hardcode-studios.com/sol-earth-dashboard/world-map.php) | [Repository and screenshot](https://github.com/HARDCODE-Studios/world-atlas) |
| AAVSO Observer | [Open](https://www.hardcode-studios.com/sol-earth-dashboard/aavso-observer.php) | [Repository](https://github.com/HARDCODE-Studios/aavso-observer) |

The dashboard is intended for exploratory data comparison and education. Correlation alone does not establish a causal link between solar activity and earthquakes.

## Features

- **Real-time Data Collection**: Automatically fetches earthquake data from USGS and solar/space weather data from multiple sources
- **Sun-Facing Calculations**: Determines if earthquake locations are sun-facing using two methods:
  - Method 1: Daylight check (sun above horizon)
  - Method 2: Subsolar point distance (within 20° of subsolar point)
- **Interactive Dashboard**: 
  - Side-by-side comparison tables with color-coded rows
  - Interactive world map with earthquake markers
  - Timeline charts comparing solar events and earthquakes
  - Correlation analysis charts
- **Auto-Refresh**: Data updates automatically without page reloads
- **Historical Analysis**: View and analyze data for custom date ranges

## Data Sources

- **Earthquakes**: USGS Earthquake Hazards Program API
- **Space Weather**: NOAA Space Weather Prediction Center (SWPC)
- **Solar Images**: 
  - Stanford HMI (Helioseismic and Magnetic Imager)
  - SOHO (Solar and Heliospheric Observatory)
  - NOAA CCor1

## Installation

### Prerequisites

- PHP 7.4 or higher
- MySQL 8.3.16 or higher
- Web server (Apache/Nginx)
- cURL extension enabled

### Setup Steps

1. Create a MySQL database, then set credentials if they are not local defaults:

```powershell
$env:SOL_DB_HOST = "localhost"
$env:SOL_DB_USER = "root"
$env:SOL_DB_PASS = ""
$env:SOL_DB_NAME = "solar_damage_report"
```

2. Run `php setup_database.php`.
3. Optional keys: `NASA_API_KEY`, `AAVSO_API_TOKEN`, `OPENWEATHERMAP_API_KEY`.
4. Make `logs/` writable.
5. Open `index.php`.

Standalone tools in this repo:

- `constellation-map.php` Sky Chart
- `world-map.php` World Atlas
- `aavso-observer.php` AAVSO Observer
- `radio-galaxy-explorer.php` Radio Galaxy Explorer

## File Structure

```
/
├── index.php                 # Main dashboard page
├── setup_database.php         # Database setup script
├── config/
│   ├── database.php         # Database configuration
│   └── config.php            # Application configuration
├── api/
│   ├── get_earthquakes.php   # Earthquake data API
│   ├── get_solar_events.php  # Solar events API
│   ├── get_space_weather.php # Space weather API
│   ├── get_correlations.php  # Correlations API
│   └── get_map_data.php      # Map data API
├── cron/
│   ├── fetch_all_data.php    # Master cron script
│   ├── fetch_earthquakes.php # Fetch earthquake data
│   ├── fetch_space_weather.php # Fetch space weather
│   ├── fetch_hmi_images.php  # Fetch HMI images
│   ├── fetch_soho_images.php # Fetch SOHO images
│   ├── fetch_ccor1_images.php # Fetch CCor1 images
│   └── calculate_sun_facing.php # Calculate sun-facing status
├── includes/
│   ├── functions.php         # Helper functions
│   └── solar_calculations.php # Solar position calculations
├── assets/
│   ├── css/
│   │   └── style.css         # Dashboard styles
│   └── js/
│       └── dashboard.js      # Dashboard JavaScript
├── sql/
│   └── schema.sql            # Database schema
└── logs/                     # Log files (auto-created)
```

## Usage

### Dashboard Features

1. **Side-by-Side Tables**
   - Left: Recent solar events (space weather conditions)
   - Right: Recent earthquakes
   - Rows are color-coded for easy visual correlation
   - Click refresh buttons to update data manually

2. **Interactive Map**
   - Shows earthquake locations worldwide
   - Markers are color-coded by magnitude
   - Click markers for detailed information
   - Use "Sun-Facing" filter to show only sun-facing earthquakes

3. **Timeline Chart**
   - Compares solar activity (Kp index) with earthquake magnitudes over time
   - Select different time ranges from dropdown

4. **Correlation Charts**
   - Scatter plot: Solar activity vs earthquake magnitude
   - Bar chart: Sun-facing vs non-sun-facing earthquake counts
   - Heat map: Time difference vs correlation strength

### Date Range Selection

- Use the date pickers in the header to select custom date ranges
- Or use the timeline chart dropdown for preset ranges
- Click "Apply" to update all visualizations

### Auto-Refresh

- Data refreshes automatically:
  - Earthquakes: Every 5 minutes
  - Space Weather: Every 5 minutes
  - Solar Images: Every hour
- Status indicators in header show last update status

## API Endpoints

All endpoints return JSON and accept GET parameters:

- `api/get_earthquakes.php`
  - Parameters: `start_date`, `end_date`, `min_magnitude`, `sun_facing_only`, `limit`
  
- `api/get_solar_events.php`
  - Parameters: `start_date`, `end_date`, `event_type`, `limit`
  
- `api/get_space_weather.php`
  - Parameters: `start_date`, `end_date`, `limit`
  
- `api/get_correlations.php`
  - Parameters: `start_date`, `end_date`, `min_score`, `limit`
  
- `api/get_map_data.php`
  - Parameters: `start_date`, `end_date`, `min_magnitude`

## Database Schema

### Tables

- **earthquakes**: Stores earthquake data with sun-facing calculations
- **solar_images**: Stores solar image URLs and metadata
- **space_weather_conditions**: Stores space weather metrics (Kp index, solar wind, etc.)
- **solar_events**: Stores solar event records
- **correlations**: Stores correlation analysis results

See `sql/schema.sql` for complete schema details.

## Troubleshooting

### Database Connection Issues
- Check `config/database.php` credentials
- Ensure MySQL is running
- Verify database exists: `SHOW DATABASES;`

### Data Not Fetching
- Check `logs/` directory for error messages
- Verify cron jobs are running
- Test individual fetch scripts manually:
  ```bash
  php cron/fetch_earthquakes.php
  php cron/fetch_space_weather.php
  ```

### API Errors
- Check PHP error logs
- Verify API endpoints are accessible
- Ensure database tables exist

### Map Not Displaying
- Check browser console for JavaScript errors
- Verify Leaflet.js is loading
- Check internet connection (map tiles require internet)

## Development

### Adding New Data Sources

1. Create new fetch script in `cron/`
2. Register it in the appropriate group inside `cron/cron-manager.php`
3. Create API endpoint if needed
4. Update dashboard JavaScript to display new data

### Customizing Sun-Facing Threshold

Edit `config/config.php`:
```php
'subsolar_threshold' => 20, // degrees from subsolar point
```

## License

This project is provided as-is for research and educational purposes.

## Credits

- **Earthquake Data**: [USGS](https://earthquake.usgs.gov)
- **Space Weather Data**: [NOAA SWPC](https://www.swpc.noaa.gov)
- **Solar Images**: [Stanford HMI](https://jsoc.stanford.edu), [SOHO](https://soho.nascom.nasa.gov)

## Support

For issues or questions, check the logs directory for error messages and ensure all dependencies are properly installed.

