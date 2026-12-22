/**
 * Weather Integration Component
 * Loads and displays local weather information
 */

(function() {
    'use strict';
    
    let userLocation = null; // { lat, lon, name }
    
    /**
     * Get user's location from browser or stored preference
     */
    function getUserLocation(callback) {
        // Check if location is stored in localStorage
        const storedLocation = localStorage.getItem('weather_location');
        if (storedLocation) {
            try {
                const location = JSON.parse(storedLocation);
                if (location.lat && location.lon) {
                    userLocation = location;
                    callback(location);
                    return;
                }
            } catch (e) {
                console.warn('Failed to parse stored location:', e);
            }
        }
        
        // Try to get location from browser
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                function(position) {
                    userLocation = {
                        lat: position.coords.latitude,
                        lon: position.coords.longitude,
                        name: null,
                        country: null
                    };
                    // Try to reverse geocode to get location name and country
                    reverseGeocode(userLocation.lat, userLocation.lon, function(name) {
                        if (name) {
                            userLocation.name = name;
                        }
                        // Also try to get country code for temperature unit detection
                        getCountryCode(userLocation.lat, userLocation.lon, function(countryCode) {
                            if (countryCode) {
                                userLocation.country = countryCode;
                            }
                            localStorage.setItem('weather_location', JSON.stringify(userLocation));
                            callback(userLocation);
                        });
                    });
                },
                function(error) {
                    console.warn('Geolocation error:', error);
                    // Fallback to default location (can be configured)
                    const defaultLocation = { lat: 35.7757, lon: -87.9742, name: 'Fairview, Tennessee', country: 'US' };
                    userLocation = defaultLocation;
                    callback(defaultLocation);
                },
                { timeout: 10000, maximumAge: 3600000 }
            );
        } else {
            // Fallback to default location
            const defaultLocation = { lat: 35.7757, lon: -87.9742, name: 'Fairview, Tennessee', country: 'US' };
            userLocation = defaultLocation;
            callback(defaultLocation);
        }
    }
    
    /**
     * Reverse geocode coordinates to get location name
     */
    function reverseGeocode(lat, lon, callback) {
        // Use OpenStreetMap Nominatim API (free, no key required)
        // Use zoom level 18 for more detailed results
        $.ajax({
            url: 'https://nominatim.openstreetmap.org/reverse',
            method: 'GET',
            data: {
                format: 'json',
                lat: lat,
                lon: lon,
                zoom: 18,
                addressdetails: 1,
                'accept-language': 'en'
            },
            headers: {
                'User-Agent': 'Solar Damage Report Weather Integration'
            },
            success: function(data) {
                if (data && data.address) {
                    const addr = data.address;
                    let name = '';
                    
                    // Try to build a detailed location name
                    // Priority: city/town/village > county > state/province > country
                    const city = addr.city || addr.town || addr.village || addr.municipality || addr.suburb || addr.neighbourhood;
                    const county = addr.county;
                    const state = addr.state || addr.region;
                    const country = addr.country;
                    
                    if (city) {
                        name = city;
                    } else if (county) {
                        name = county;
                    }
                    
                    // Add state/province if different from city
                    if (state && state !== city && state !== county) {
                        name += (name ? ', ' : '') + state;
                    }
                    
                    // Add country if outside US/Canada (where state is usually enough)
                    if (country && country !== 'United States' && country !== 'Canada' && country !== state) {
                        name += (name ? ', ' : '') + country;
                    } else if (country === 'United States' && state) {
                        // For US, just show city, state (country is implied)
                        // Already handled above
                    } else if (!state && country) {
                        // If no state, show country
                        name += (name ? ', ' : '') + country;
                    }
                    
                    callback(name || 'Unknown Location');
                } else {
                    callback(null);
                }
            },
            error: function() {
                callback(null);
            }
        });
    }
    
    /**
     * Get country code from coordinates
     */
    function getCountryCode(lat, lon, callback) {
        // Use reverse geocoding to get country code
        $.ajax({
            url: 'https://nominatim.openstreetmap.org/reverse',
            method: 'GET',
            data: {
                format: 'json',
                lat: lat,
                lon: lon,
                zoom: 3, // Lower zoom for country-level
                addressdetails: 1,
                'accept-language': 'en'
            },
            headers: {
                'User-Agent': 'Solar Damage Report Weather Integration'
            },
            success: function(data) {
                if (data && data.address) {
                    // Get country code (ISO 3166-1 alpha-2)
                    const countryCode = data.address.country_code ? data.address.country_code.toUpperCase() : null;
                    callback(countryCode);
                } else {
                    callback(null);
                }
            },
            error: function() {
                callback(null);
            }
        });
    }
    
    /**
     * Load weather data
     */
    function loadWeather() {
        const loadingEl = document.getElementById('weather-loading');
        const contentEl = document.getElementById('weather-content');
        const errorEl = document.getElementById('weather-error');
        
        if (loadingEl) loadingEl.style.display = 'block';
        if (contentEl) contentEl.style.display = 'none';
        if (errorEl) errorEl.style.display = 'none';
        
        getUserLocation(function(location) {
            // Determine if location is in US for temperature unit
            const isUS = location.country === 'US';
            
            $.ajax({
                url: 'api/get_weather.php',
                method: 'GET',
                data: {
                    lat: location.lat,
                    lon: location.lon,
                    unit: isUS ? 'fahrenheit' : 'celsius',
                    _t: Date.now()
                },
                cache: false,
                dataType: 'json',
                success: function(response) {
                    if (loadingEl) loadingEl.style.display = 'none';
                    
                    if (response.success && response.data) {
                        renderWeather(response.data, location);
                        if (contentEl) contentEl.style.display = 'block';
                    } else {
                        showWeatherError(response.message || 'Failed to load weather data');
                    }
                },
                error: function(xhr, status, error) {
                    console.error('Failed to load weather data:', error);
                    if (loadingEl) loadingEl.style.display = 'none';
                    showWeatherError('Failed to load weather data. Please try again later.');
                }
            });
        });
    }
    
    /**
     * Render weather data
     */
    function renderWeather(data, location) {
        const loadingEl = document.getElementById('weather-loading');
        const errorEl = document.getElementById('weather-error');
        if (loadingEl) loadingEl.style.display = 'none';
        if (errorEl) errorEl.style.display = 'none';

        // Location
        const locationEl = document.getElementById('weather-location');
        if (locationEl) {
            locationEl.textContent = location.name || `${location.lat.toFixed(4)}, ${location.lon.toFixed(4)}`;
        }
        
        // Temperature - use stored location to determine unit
        const tempEl = document.getElementById('weather-temperature');
        if (tempEl) {
            const isUS = (userLocation && userLocation.country === 'US') || (data.temp_unit === 'F');
            const unit = isUS ? 'F' : 'C';
            const temp = data.temp || data.temperature || 0;
            tempEl.textContent = Math.round(temp) + '°' + unit;
        }
        
        // Feels like
        const feelsLikeEl = document.getElementById('weather-feels-like-value');
        if (feelsLikeEl) {
            const isUS = (userLocation && userLocation.country === 'US') || (data.temp_unit === 'F');
            const unit = isUS ? 'F' : 'C';
            const feelsLike = data.feels_like || data.feelsLike || data.temp || data.temperature || 0;
            feelsLikeEl.textContent = Math.round(feelsLike) + '°' + unit;
        }
        
        // Description
        const descEl = document.getElementById('weather-description');
        if (descEl) {
            descEl.textContent = data.description || data.weather || data.condition || '-';
        }
        
        // Icon
        const iconEl = document.getElementById('weather-icon-container');
        if (iconEl && data.icon_code) {
            const iconClass = getWeatherIconClass(data.icon_code, data.description);
            iconEl.innerHTML = `<i class="${iconClass} fa-4x"></i>`;
        }
        
        // Humidity
        const humidityEl = document.getElementById('weather-humidity');
        if (humidityEl) {
            humidityEl.textContent = (data.humidity || data.humidity_percent || 0) + '%';
        }
        
        // Wind
        const windEl = document.getElementById('weather-wind');
        if (windEl) {
            const speed = data.wind_speed || data.windSpeed || 0;
            const unit = data.wind_unit || 'mph';
            const direction = data.wind_direction || data.windDirection || '';
            windEl.textContent = Math.round(speed) + ' ' + unit + (direction ? ' ' + direction : '');
        }
        
        // Visibility
        const visibilityEl = document.getElementById('weather-visibility');
        if (visibilityEl) {
            const visibility = data.visibility || data.visibility_miles || 0;
            const unit = data.visibility_unit || 'mi';
            visibilityEl.textContent = visibility ? (visibility + ' ' + unit) : 'N/A';
        }
        
        // Pressure
        const pressureEl = document.getElementById('weather-pressure');
        if (pressureEl) {
            const pressure = data.pressure || data.pressure_in || 0;
            const unit = data.pressure_unit || 'inHg';
            pressureEl.textContent = pressure ? (pressure + ' ' + unit) : 'N/A';
        }
        
        // Updated time
        const updatedEl = document.getElementById('weather-updated');
        if (updatedEl) {
            const updated = data.updated_at || data.updated || new Date().toISOString();
            updatedEl.textContent = new Date(updated).toLocaleString();
        }
        
        // Initialize glossary tooltips after rendering
        setTimeout(function() {
            // Ensure glossary data is loaded first
            if (typeof window.loadGlossary === 'function' && (!window.glossaryData || Object.keys(window.glossaryData).length === 0)) {
                window.loadGlossary();
            }
            
            // Wait a bit for glossary to load, then attach tooltips
            setTimeout(function() {
                if (typeof window.highlightGlossaryTerms === 'function') {
                    window.highlightGlossaryTerms();
                }
                
                // Also manually attach tooltips to all glossary highlights
                $('.glossary-term-highlight[data-glossary-key]').each(function() {
                    const key = $(this).data('glossary-key');
                    if (key && window.glossaryData && window.glossaryData[key] && !$(this).data('tooltip-attached')) {
                        if (typeof window.attachGlossaryTooltip === 'function') {
                            window.attachGlossaryTooltip($(this), window.glossaryData[key]);
                            $(this).data('tooltip-attached', true);
                        }
                    }
                });
            }, 200);
        }, 100);
    }
    
    /**
     * Get Font Awesome icon class for weather condition
     */
    function getWeatherIconClass(iconCode, description) {
        if (!iconCode && !description) return 'fas fa-sun text-warning';
        
        const desc = (description || '').toLowerCase();
        const code = String(iconCode || '').toLowerCase();
        
        // Handle Open-Meteo weather codes (owm_ prefix)
        if (code.startsWith('owm_')) {
            const weatherCode = parseInt(code.replace('owm_', '')) || 0;
            
            // Clear/Partly cloudy (0-3)
            if (weatherCode <= 3) return 'fas fa-sun text-warning';
            // Fog (45, 48)
            if (weatherCode === 45 || weatherCode === 48) return 'fas fa-smog text-secondary';
            // Drizzle (51-57)
            if (weatherCode >= 51 && weatherCode <= 57) return 'fas fa-cloud-rain text-primary';
            // Rain (61-67, 80-82)
            if ((weatherCode >= 61 && weatherCode <= 67) || (weatherCode >= 80 && weatherCode <= 82)) {
                return 'fas fa-cloud-rain text-primary';
            }
            // Snow (71-77, 85-86)
            if ((weatherCode >= 71 && weatherCode <= 77) || (weatherCode >= 85 && weatherCode <= 86)) {
                return 'fas fa-snowflake text-info';
            }
            // Thunderstorm (95-99)
            if (weatherCode >= 95 && weatherCode <= 99) return 'fas fa-bolt text-warning';
        }
        
        // Handle descriptions
        if (desc.includes('sun') || desc.includes('clear')) return 'fas fa-sun text-warning';
        if (desc.includes('cloud')) return 'fas fa-cloud text-muted';
        if (desc.includes('rain')) return 'fas fa-cloud-rain text-primary';
        if (desc.includes('snow')) return 'fas fa-snowflake text-info';
        if (desc.includes('storm') || desc.includes('thunder')) return 'fas fa-bolt text-warning';
        if (desc.includes('mist') || desc.includes('fog')) return 'fas fa-smog text-secondary';
        
        // Default
        return 'fas fa-sun text-warning';
    }
    
    /**
     * Show error message
     */
    function showWeatherError(message) {
        const errorEl = document.getElementById('weather-error');
        const errorMsgEl = document.getElementById('weather-error-message');
        const errorDetailsEl = document.getElementById('weather-error-details');
        
        if (errorEl) {
            if (errorMsgEl) {
                // Extract main message and details
                const parts = message.split('. ');
                errorMsgEl.textContent = parts[0] + (parts.length > 1 ? '.' : '');
                
                // Show additional details if available
                if (parts.length > 1 && errorDetailsEl) {
                    const details = parts.slice(1).join('. ');
                    errorDetailsEl.innerHTML = details;
                    errorDetailsEl.style.display = 'block';
                } else if (errorDetailsEl) {
                    errorDetailsEl.style.display = 'none';
                }
            }
            errorEl.style.display = 'block';
            
            // If message mentions OpenWeatherMap, add helpful link
            if (message.includes('OpenWeatherMap') || message.includes('API key')) {
                if (errorDetailsEl && !errorDetailsEl.innerHTML.includes('https://openweathermap.org')) {
                    const existingDetails = errorDetailsEl.innerHTML || '';
                    const apiLink = '<br><a href="https://openweathermap.org/api" target="_blank" class="btn btn-sm btn-outline-primary mt-2"><i class="fas fa-external-link-alt"></i> Get Free API Key</a>';
                    errorDetailsEl.innerHTML = existingDetails + apiLink;
                    errorDetailsEl.style.display = 'block';
                }
            }
        }
    }
    
    /**
     * Initialize weather when card is loaded
     */
    function initWeather() {
        const container = document.getElementById('weather-integration-container');
        if (container) {
            console.log('Weather integration container found, initializing...');
            loadWeather();
        } else {
            console.warn('Weather integration container not found');
        }
    }
    
    // Auto-initialize when DOM is ready (only if not already in card-view)
    // In card-view.php, initialization is handled by that page's script
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function() {
            // Only auto-init if we're not in card-view mode
            if (!window.location.href.includes('card-view.php')) {
                initWeather();
            }
        });
    } else {
        // Only auto-init if we're not in card-view mode
        if (!window.location.href.includes('card-view.php')) {
            initWeather();
        }
    }
    
    // Expose function for manual initialization
    window.loadWeather = loadWeather;
    
    // Listen for card expansion to auto-load
    $(document).on('shown.bs.collapse', '.card-body', function() {
        const $card = $(this).closest('.card-wrapper');
        const cardId = $card.data('card-id');
        if (cardId === 'weather-integration') {
            loadWeather();
        }
    });
    
    // Handle refresh button - clears location cache and refreshes weather
    $(document).on('click', '#btn-refresh-weather', function(e) {
        e.stopPropagation();
        // Clear stored location to force getting current location again
        localStorage.removeItem('weather_location');
        userLocation = null;
        loadWeather();
    });
    
    // Handle retry button
    $(document).on('click', '#btn-retry-weather', function(e) {
        e.stopPropagation();
        loadWeather();
    });
    
})();

