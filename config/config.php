<?php
/**
 * Application Configuration
 */

return [
    'app_name' => 'Sol-Earth Dashboard',
    'app_version' => '1.0.0',
    'site_url' => getenv('SOL_BASE_URL') ?: 'https://www.hardcode-studios.com/sol-earth-dashboard',
    'organization_name' => 'Hardcode Studios',
    'organization_url' => 'https://www.hardcode-studios.com',
    'timezone' => 'UTC',
    'date_format' => 'Y-m-d H:i:s',
    
    // Data source URLs
    'usgs_api_base' => 'https://earthquake.usgs.gov/fdsnws/event/1/query',
    'noaa_swpc_base' => 'https://services.swpc.noaa.gov/products',
    'noaa_swpc_current' => 'https://www.swpc.noaa.gov/impacts/',
    'stanford_hmi_base' => 'https://jsoc1.stanford.edu/data/hmi/images/latest/',
    'soho_base' => 'https://soho.nascom.nasa.gov/data/realtime-images.html',
    'noaa_ccor1_base' => 'https://services.swpc.noaa.gov/products/ccor1/',
    
    // API Keys
    'nasa_api_key' => getenv('NASA_API_KEY') ?: 'DEMO_KEY',
    'nasa_donki_base' => 'https://api.nasa.gov/DONKI',
    'openweathermap_api_key' => getenv('OPENWEATHERMAP_API_KEY') ?: null,

    // Optional PayFast donations. Leave empty to disable live payments.
    'payfast' => [
        'merchant_id' => getenv('PAYFAST_MERCHANT_ID') ?: '',
        'merchant_key' => getenv('PAYFAST_MERCHANT_KEY') ?: '',
        'passphrase' => getenv('PAYFAST_PASSPHRASE') ?: '',
        'sandbox' => true,
    ],
    
    // Fetch intervals (in seconds)
    'fetch_intervals' => [
        'earthquakes' => 300,      // 5 minutes
        'space_weather' => 300,    // 5 minutes
        'solar_images' => 3600,    // 1 hour
    ],
    
    // Sun-facing calculation settings
    'subsolar_threshold' => 20,    // degrees from subsolar point
    
    // Display settings
    'default_date_range_days' => 7,
    'max_earthquakes_display' => 100,
    'max_solar_events_display' => 50,

    // AAVSO API (https://docs.aavso.org/)
    'aavso_api_base' => 'https://apps.aavso.org',
    'aavso_api_token' => getenv('AAVSO_API_TOKEN') ?: '',
];

