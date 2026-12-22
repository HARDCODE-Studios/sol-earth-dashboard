<?php
/**
 * Schumann Resonance Data Sources Configuration
 * Defines available data sources and their access methods
 */

return [
    'data_sources' => [
        [
            'id' => 'gci_heartmath',
            'name' => 'Global Coherence Initiative (HeartMath Institute)',
            'type' => 'web_scrape', // No public API available
            'url' => 'https://www.heartmath.org/gci/gcms/live-data/',
            'status' => 'experimental', // Web scraping implemented but may have limitations
            'requires_auth' => false,
            'rate_limit' => 60, // seconds between requests
            'note' => 'Live data available but no public API. Web scraping implemented - may fall back to simulated data if JavaScript-rendered content cannot be parsed. Consider contacting GCI for API access.',
            'contact' => 'https://www.heartmath.org/contact/',
        ],
        [
            'id' => 'vlf_cumiana',
            'name' => 'VLF OpenLab - Cumiana Station (Italy)',
            'type' => 'web_scrape',
            'url' => 'http://www.vlf.it/cumiana/livedata.html',
            'status' => 'available',
            'requires_auth' => false,
            'rate_limit' => 30,
            'note' => 'Real-time VLF monitoring from Cumiana, Italy. Provides live spectrograms and data.',
            'station' => 'Cumiana',
        ],
        [
            'id' => 'vlf_openlab',
            'name' => 'VLF OpenLab Observatories',
            'type' => 'web_scrape',
            'url' => 'http://www.vlf.it/',
            'status' => 'available',
            'requires_auth' => false,
            'rate_limit' => 30,
            'note' => 'Multiple monitoring stations in Italy, France, and Canada. Check individual station pages for data access.',
            'stations' => [
                'Cumiana, Italy' => 'http://www.vlf.it/cumiana/',
                'Etna Volcano, Italy' => 'http://www.vlf.it/etna/',
                'Romagna, Italy' => 'http://www.vlf.it/romagna/',
                'Medicina, Italy' => 'http://www.vlf.it/medicina/',
                'Casina, Italy' => 'http://www.vlf.it/casina/',
                'Sardegna, Italy' => 'http://www.vlf.it/sardegna/',
                'Houeillès, France' => 'http://www.vlf.it/houeilles/',
                'Sudbury, Canada' => 'http://www.vlf.it/sudbury/',
            ],
        ],
        [
            'id' => 'schumann_today',
            'name' => 'Schumann Resonance Today',
            'type' => 'web_scrape',
            'url' => 'https://schumannresonance.today/',
            'status' => 'experimental',
            'requires_auth' => false,
            'rate_limit' => 60,
            'note' => 'Real-time Schumann Resonance measurements and visualizations. Web scraping required.',
        ],
        [
            'id' => 'tomsk_university',
            'name' => 'Tomsk State University',
            'type' => 'subscription',
            'url' => 'https://sosrff.tsu.ru/',
            'status' => 'restricted',
            'requires_auth' => true,
            'rate_limit' => 0,
            'note' => 'Previously public, now requires paid subscription. Data delivered via email in PDF format.',
            'contact' => 'https://sosrff.tsu.ru/',
        ],
        [
            'id' => 'simulated',
            'name' => 'Simulated Data (Fallback)',
            'type' => 'simulated',
            'url' => null,
            'status' => 'always_available',
            'requires_auth' => false,
            'rate_limit' => 0,
            'note' => 'Mathematically simulated data for demonstration purposes. Not real measurements.',
        ],
    ],
    
    'default_source' => 'simulated', // Fallback to simulated if no real source configured
    
    'active_source' => 'vlf_cumiana', // Change this to enable a real data source (vlf_cumiana, gci_heartmath, schumann_today, or simulated)
    
    'scraping' => [
        'enabled' => true, // Set to true to enable web scraping (check ToS first!)
        'user_agent' => 'Solar Damage Report Schumann Resonance Monitor/1.0',
        'timeout' => 30,
        'respect_robots_txt' => true,
        'cache_duration' => 300, // Cache scraped data for 5 minutes
    ],
    
    'api_keys' => [
        // Add API keys here if any sources require them
        // 'gci_heartmath' => '',
        // 'vlf_openlab' => '',
    ],
    
    'data_format' => [
        'datetime_format' => 'Y-m-d H:i:s',
        'timezone' => 'UTC',
        'frequency_precision' => 2, // decimal places
        'baseline_frequency' => 7.83, // Hz
    ],
    
    'validation' => [
        'earliest_date' => '1950-01-01', // Schumann Resonance first measured
        'frequency_min' => 7.70, // Hz
        'frequency_max' => 7.95, // Hz
    ],
];
