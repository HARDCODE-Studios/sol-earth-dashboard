<?php
/**
 * Solar Data Sources Configuration
 * Defines data sources, their base URLs, and access patterns
 */

return [
    'data_sources' => [
        [
            'name' => 'SECCHI',
            'hostname' => 'solar.jhuapl.edu',
            'base_url' => 'https://solar.jhuapl.edu/secchi/',
            'instruments' => ['LASCO', 'CCOR'],
            'rate_limit' => 2, // seconds between requests
        ],
        [
            'name' => 'STEREO Beacon',
            'hostname' => 'stereo-ssc.nascom.nasa.gov',
            'base_url' => 'https://stereo-ssc.nascom.nasa.gov/beacon/',
            'instruments' => ['EUVI', 'COR'],
            'rate_limit' => 2,
        ],
        [
            'name' => 'STEREO Browse',
            'hostname' => 'stereo.gsfc.nasa.gov',
            'base_url' => 'https://stereo.gsfc.nasa.gov/browse/',
            'instruments' => ['EUVI', 'COR'],
            'rate_limit' => 2,
        ],
        [
            'name' => 'SOHO',
            'hostname' => 'soho.nascom.nasa.gov',
            'base_url' => 'https://soho.nascom.nasa.gov/data/realtime/',
            'instruments' => ['LASCO', 'EIT'],
            'rate_limit' => 2,
        ],
        [
            'name' => 'EUI Daily Synoptics',
            'hostname' => 'www.sidc.be',
            'base_url' => 'https://www.sidc.be/EUI/data/movie/dailySynoptics/',
            'instruments' => ['EUI', 'FSI'],
            'rate_limit' => 1,
        ],
    ],
    
    'crawling' => [
        'max_depth' => 10,
        'max_requests_per_source' => 100,
        'timeout' => 30,
        'user_agent' => 'Solar Damage Report Sitemap Generator/1.0',
        'respect_robots_txt' => true,
    ],
    
    'cache' => [
        'sitemap_ttl' => 86400, // 24 hours
        'image_cache_dir' => 'cache/solar_images',
    ],
];

