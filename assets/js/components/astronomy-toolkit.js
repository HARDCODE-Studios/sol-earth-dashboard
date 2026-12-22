/**
 * Astronomy Toolkit Component
 * Shows visible planets, comets, and celestial objects based on location and time
 */
(function() {
    'use strict';
    
    let userLocation = null;
    let currentDate = new Date();
    
    // Moon phase emojis and Wikipedia info
    const moonPhases = {
        'new': { icon: '🌑', name: 'New Moon', illumination: 0, wiki: 'New_Moon', image: 'assets/images/moon-phases/new.jpg' },
        'waxing-crescent': { icon: '🌒', name: 'Waxing Crescent', illumination: 25, wiki: 'Waxing_crescent', image: 'assets/images/moon-phases/waxing-crescent.jpg' },
        'first-quarter': { icon: '🌓', name: 'First Quarter', illumination: 50, wiki: 'First_quarter_moon', image: 'assets/images/moon-phases/first-quarter.jpg' },
        'waxing-gibbous': { icon: '🌔', name: 'Waxing Gibbous', illumination: 75, wiki: 'Waxing_gibbous', image: 'assets/images/moon-phases/waxing-gibbous.jpg' },
        'full': { icon: '🌕', name: 'Full Moon', illumination: 100, wiki: 'Full_moon', image: 'assets/images/moon-phases/full.jpg' },
        'waning-gibbous': { icon: '🌖', name: 'Waning Gibbous', illumination: 75, wiki: 'Waning_gibbous', image: 'assets/images/moon-phases/waning-gibbous.jpg' },
        'last-quarter': { icon: '🌗', name: 'Last Quarter', illumination: 50, wiki: 'Last_quarter_moon', image: 'assets/images/moon-phases/last-quarter.jpg' },
        'waning-crescent': { icon: '🌘', name: 'Waning Crescent', illumination: 25, wiki: 'Waning_crescent', image: 'assets/images/moon-phases/waning-crescent.jpg' }
    };
    
    /**
     * Calculate moon phase
     */
    function calculateMoonPhase(date) {
        const year = date.getFullYear();
        const month = date.getMonth() + 1;
        const day = date.getDate();
        
        // Simple moon phase calculation (approximate)
        const daysSinceNewMoon = (year * 365.25 + month * 30.6 + day) % 29.53;
        
        if (daysSinceNewMoon < 1.84) return moonPhases['new'];
        if (daysSinceNewMoon < 5.53) return moonPhases['waxing-crescent'];
        if (daysSinceNewMoon < 9.22) return moonPhases['first-quarter'];
        if (daysSinceNewMoon < 12.91) return moonPhases['waxing-gibbous'];
        if (daysSinceNewMoon < 16.61) return moonPhases['full'];
        if (daysSinceNewMoon < 20.30) return moonPhases['waning-gibbous'];
        if (daysSinceNewMoon < 23.99) return moonPhases['last-quarter'];
        return moonPhases['waning-crescent'];
    }
    
    /**
     * Get geolocation
     */
    function getCurrentLocation() {
        if (!navigator.geolocation) {
            console.warn('Geolocation is not supported by your browser');
            showError('Geolocation is not supported by your browser. Please enter your location manually.');
            return;
        }
        
        const $btn = $('#toolkit-use-current-location');
        $btn.prop('disabled', true).html('<i class="fas fa-spinner fa-spin"></i>');
        
        console.log('Requesting geolocation...');
        
        navigator.geolocation.getCurrentPosition(
            function(position) {
                console.log('Geolocation success:', position.coords);
                userLocation = {
                    lat: position.coords.latitude,
                    lon: position.coords.longitude
                };
                
                // Update location input
                const locationStr = `${userLocation.lat.toFixed(4)}, ${userLocation.lon.toFixed(4)}`;
                $('#toolkit-location').val(locationStr);
                console.log('Location set to:', locationStr);
                
                // Reverse geocode to get city name (don't wait for it)
                reverseGeocode(userLocation.lat, userLocation.lon);
                
                $btn.prop('disabled', false).html('<i class="fas fa-crosshairs"></i> Current');
                
                // Ensure date/time are set (they should already be from init, but double-check)
                const dateInput = $('#toolkit-date').val();
                const timeInput = $('#toolkit-time').val();
                
                if (dateInput) {
                    const [year, month, day] = dateInput.split('-');
                    currentDate = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
                } else {
                    currentDate = new Date();
                }
                
                if (timeInput) {
                    const [hours, minutes] = timeInput.split(':');
                    currentDate.setHours(parseInt(hours), parseInt(minutes), 0, 0);
                } else {
                    const now = new Date();
                    currentDate.setHours(now.getHours(), now.getMinutes(), 0, 0);
                }
                
                console.log('Date/time set to:', currentDate);
                console.log('Auto-calculating visible objects...');
                
                // Auto-calculate after getting location - use a small delay to ensure UI is ready
                setTimeout(function() {
                    calculateVisibleObjects();
                }, 100);
            },
            function(error) {
                console.warn('Geolocation error:', error.code, error.message);
                $btn.prop('disabled', false).html('<i class="fas fa-crosshairs"></i> Current');
                
                // Show a helpful message but don't block - user can enter manually
                let errorMsg = 'Could not get your location automatically. ';
                if (error.code === error.PERMISSION_DENIED) {
                    errorMsg += 'Please allow location access or enter your location manually.';
                } else if (error.code === error.POSITION_UNAVAILABLE) {
                    errorMsg += 'Location information is unavailable. Please enter your location manually.';
                } else {
                    errorMsg += 'Please enter your location manually.';
                }
                
                // Don't show as error alert, just log it
                console.log(errorMsg);
                
                // Still ensure date/time are set even if location fails
                const now = new Date();
                if (!$('#toolkit-date').val()) {
                    $('#toolkit-date').val(now.toISOString().split('T')[0]);
                }
                if (!$('#toolkit-time').val()) {
                    const hours = String(now.getHours()).padStart(2, '0');
                    const minutes = String(now.getMinutes()).padStart(2, '0');
                    $('#toolkit-time').val(`${hours}:${minutes}`);
                }
            },
            {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 0
            }
        );
    }
    
    /**
     * Reverse geocode coordinates to city name
     */
    function reverseGeocode(lat, lon) {
        // Using OpenStreetMap Nominatim API (free, no key required)
        fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`)
            .then(response => response.json())
            .then(data => {
                if (data.address) {
                    const city = data.address.city || data.address.town || data.address.village || '';
                    const state = data.address.state || '';
                    const country = data.address.country || '';
                    
                    let locationText = '';
                    if (city) locationText += city;
                    if (state) locationText += (locationText ? ', ' : '') + state;
                    if (country) locationText += (locationText ? ', ' : '') + country;
                    
                    if (!locationText) {
                        locationText = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
                    }
                    
                    $('#toolkit-location-text').text(locationText);
                    $('#toolkit-location-info').show();
                }
            })
            .catch(err => {
                console.log('Could not reverse geocode:', err);
                $('#toolkit-location-text').text(`${lat.toFixed(4)}, ${lon.toFixed(4)}`);
                $('#toolkit-location-info').show();
            });
    }
    
    /**
     * Parse location input
     */
    function parseLocationInput(input) {
        input = input.trim();
        
        // Check if it's coordinates
        const coordMatch = input.match(/^(-?\d+\.?\d*),\s*(-?\d+\.?\d*)$/);
        if (coordMatch) {
            return {
                lat: parseFloat(coordMatch[1]),
                lon: parseFloat(coordMatch[2])
            };
        }
        
        // Otherwise, try to geocode the city name
        // For now, return null and show error
        // In production, you'd use a geocoding service
        return null;
    }
    
    /**
     * Search for locations using OpenStreetMap Nominatim
     */
    let locationSearchTimeout = null;
    let locationSearchResults = [];
    
    function searchLocation(query) {
        if (!query || query.length < 3) {
            $('#toolkit-location-results').hide().html('');
            return;
        }
        
        // Clear previous timeout
        if (locationSearchTimeout) {
            clearTimeout(locationSearchTimeout);
        }
        
        // Debounce search
        locationSearchTimeout = setTimeout(function() {
            // Check if it's already coordinates
            const coordMatch = query.match(/^(-?\d+\.?\d*),\s*(-?\d+\.?\d*)$/);
            if (coordMatch) {
                $('#toolkit-location-results').hide().html('');
                return;
            }
            
            // Use OpenStreetMap Nominatim API
            const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5`;
            
            fetch(url, {
                headers: {
                    'User-Agent': 'SolarDamageReport/1.0'
                }
            })
            .then(response => response.json())
            .then(data => {
                locationSearchResults = data;
                displayLocationResults(data);
            })
            .catch(error => {
                console.error('Location search error:', error);
                $('#toolkit-location-results').hide().html('');
            });
        }, 300);
    }
    
    /**
     * Display location search results
     */
    function displayLocationResults(results) {
        const $resultsContainer = $('#toolkit-location-results');
        
        if (!results || results.length === 0) {
            $resultsContainer.hide().html('');
            return;
        }
        
        let html = '<div class="location-results-list">';
        results.forEach(result => {
            const displayName = result.display_name || `${result.name || ''}, ${result.address?.country || ''}`;
            const lat = parseFloat(result.lat);
            const lon = parseFloat(result.lon);
            
            html += `
                <div class="location-result-item" data-lat="${lat}" data-lon="${lon}" data-name="${displayName.replace(/"/g, '&quot;')}">
                    <i class="fas fa-map-marker-alt me-2"></i>
                    <span>${displayName}</span>
                </div>
            `;
        });
        html += '</div>';
        
        $resultsContainer.html(html).show();
        
        // Attach click handlers
        $('.location-result-item').on('click', function() {
            const lat = parseFloat($(this).data('lat'));
            const lon = parseFloat($(this).data('lon'));
            const name = $(this).data('name');
            
            userLocation = { lat: lat, lon: lon };
            $('#toolkit-location').val(`${lat.toFixed(4)}, ${lon.toFixed(4)}`);
            $('#toolkit-location-text').text(name);
            $('#toolkit-location-info').show();
            $('#toolkit-location-results').hide().html('');
            
            // Auto-calculate if location is set
            if (userLocation) {
                calculateVisibleObjects();
            }
        });
    }
    
    /**
     * Calculate visible objects
     */
    function calculateVisibleObjects() {
        console.log('calculateVisibleObjects called, userLocation:', userLocation);
        
        if (!userLocation) {
            const locationInput = $('#toolkit-location').val().trim();
            console.log('No userLocation, checking input:', locationInput);
            if (!locationInput) {
                showError('Please enter your location or use current location');
                return;
            }
            
            const parsed = parseLocationInput(locationInput);
            if (!parsed) {
                showError('Could not parse location. Please use format: "City, State" or "Latitude, Longitude"');
                return;
            }
            
            userLocation = parsed;
            console.log('Parsed location:', userLocation);
        }
        
        // Get selected date/time
        const dateInput = $('#toolkit-date').val();
        const timeInput = $('#toolkit-time').val();
        
        console.log('Date input:', dateInput, 'Time input:', timeInput);
        
        if (dateInput) {
            const [year, month, day] = dateInput.split('-');
            currentDate = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
        } else {
            // Default to current date
            currentDate = new Date();
        }
        
        if (timeInput) {
            const [hours, minutes] = timeInput.split(':');
            currentDate.setHours(parseInt(hours), parseInt(minutes), 0, 0);
        } else {
            // Default to current time
            const now = new Date();
            currentDate.setHours(now.getHours(), now.getMinutes(), 0, 0);
        }
        
        console.log('Calculating for date:', currentDate, 'location:', userLocation);
        
        $('#toolkit-loading').show();
        $('#toolkit-results').hide();
        $('#toolkit-error').hide();
        
        // Fetch real data from APIs
        fetchAstronomyData();
    }
    
    /**
     * Calculate if a celestial object is visible from a location
     * @param {number} ra Right ascension in degrees
     * @param {number} dec Declination in degrees
     * @param {number} lat Observer latitude in degrees
     * @param {number} lon Observer longitude in degrees
     * @param {Date} dateTime Observation date/time
     * @returns {object} {visible: bool, altitude: number, azimuth: number}
     */
    function calculateVisibility(ra, dec, lat, lon, dateTime) {
        if (ra == null || dec == null || lat == null || lon == null) {
            return { visible: false, altitude: -90, azimuth: 0 };
        }
        
        // Convert to radians
        const latRad = lat * Math.PI / 180;
        const decRad = dec * Math.PI / 180;
        const raRad = ra * Math.PI / 180;
        
        // Calculate Local Sidereal Time (LST)
        const jd = getJulianDay(dateTime);
        const n = jd - 2451545.0;
        const hours = dateTime.getUTCHours() + dateTime.getUTCMinutes() / 60 + dateTime.getUTCSeconds() / 3600;
        let gmst = ((6.697375 + 0.0657098242 * n + hours) % 24);
        if (gmst < 0) gmst += 24;
        
        const lst = (gmst + lon / 15) % 24;
        if (lst < 0) lst += 24;
        
        // Hour angle
        const ha = (lst * 15 - ra) * Math.PI / 180;
        
        // Calculate altitude (elevation above horizon)
        const sinAlt = Math.sin(latRad) * Math.sin(decRad) + Math.cos(latRad) * Math.cos(decRad) * Math.cos(ha);
        const altitude = Math.asin(Math.max(-1, Math.min(1, sinAlt))) * 180 / Math.PI;
        
        // Calculate azimuth
        const cosAz = (Math.sin(decRad) - Math.sin(latRad) * sinAlt) / (Math.cos(latRad) * Math.cos(Math.asin(Math.max(-1, Math.min(1, sinAlt)))));
        let azimuth = Math.acos(Math.max(-1, Math.min(1, cosAz))) * 180 / Math.PI;
        if (Math.sin(ha) > 0) azimuth = 360 - azimuth;
        
        // Object is visible if altitude > 0 (above horizon)
        // For better visibility, we could require altitude > 10 degrees
        return {
            visible: altitude > 0,
            altitude: altitude,
            azimuth: azimuth
        };
    }
    
    /**
     * Get Julian Day from Date
     */
    function getJulianDay(date) {
        const time = date.getTime();
        return (time / 86400000) + 2440587.5;
    }
    
    /**
     * Look up comet on Wikipedia and get image + link
     */
    function lookupCometWikipedia(comet, callback) {
        // Try to find Wikipedia page for the comet
        const name = comet.name || comet.designation || '';
        if (!name) {
            callback(null);
            return;
        }
        
        // Check if this is an ATLAS comet (discovered by ATLAS observatory)
        const isAtlasComet = /ATLAS|Atlas/i.test(name) || /ATLAS|Atlas/i.test(comet.designation || '');
        
        // Clean up the name for Wikipedia search
        let searchTerm = name;
        // Remove common prefixes
        searchTerm = searchTerm.replace(/^Comet\s+/i, '');
        
        // For ATLAS comets, try the full designation format
        let wikiPageName = null;
        if (isAtlasComet && comet.designation) {
            // Try formats like "C/2025 T1 (ATLAS)" -> "C/2025_T1_(ATLAS)" or "C/2025_T1"
            const designation = comet.designation.replace(/\s+/g, '_').replace(/[()]/g, '');
            wikiPageName = designation;
        }
        
        // Try the designation first, then the name
        const searchTerms = [];
        if (wikiPageName) {
            searchTerms.push(wikiPageName);
        }
        if (comet.designation && comet.designation !== name) {
            searchTerms.push(comet.designation.replace(/\s+/g, '_').replace(/[()]/g, ''));
        }
        searchTerms.push(searchTerm.replace(/\s+/g, '_'));
        
        // Try Wikipedia API search
        const tryWikiLookup = (termIndex) => {
            if (termIndex >= searchTerms.length) {
                // If all searches failed and it's an ATLAS comet, try the disambiguation page
                if (isAtlasComet) {
                    // Link to the Comet_ATLAS disambiguation page as fallback
                    callback({
                        url: 'https://en.wikipedia.org/wiki/Comet_ATLAS',
                        image: null,
                        title: name
                    });
                } else {
                    callback(null);
                }
                return;
            }
            
            const wikiApiUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(searchTerms[termIndex])}`;
            
            $.ajax({
                url: wikiApiUrl,
                method: 'GET',
                dataType: 'json',
                cache: false,
                timeout: 5000,
                success: function(data) {
                    // Check if this is a disambiguation page
                    if (data.type === 'disambiguation') {
                        // For ATLAS comets, try to find the specific comet in the disambiguation
                        // For now, link to the disambiguation page
                        callback({
                            url: data.content_urls.desktop.page,
                            image: null,
                            title: name
                        });
                        return;
                    }
                    
                    if (data && data.content_urls && data.content_urls.desktop) {
                        const wikiUrl = data.content_urls.desktop.page;
                        let imageUrl = null;
                        
                        // Get image if available
                        if (data.originalimage && data.originalimage.source) {
                            imageUrl = data.originalimage.source;
                        } else if (data.thumbnail && data.thumbnail.source) {
                            // Try to get larger version from thumbnail
                            const thumbUrl = data.thumbnail.source;
                            imageUrl = thumbUrl.replace(/\/\d+px-/, '/').replace('/thumb/', '/');
                        }
                        
                        callback({
                            url: wikiUrl,
                            image: imageUrl,
                            title: data.title || name
                        });
                    } else {
                        // Try next search term
                        tryWikiLookup(termIndex + 1);
                    }
                },
                error: function() {
                    // Try next search term
                    tryWikiLookup(termIndex + 1);
                }
            });
        };
        
        // Start with first search term
        tryWikiLookup(0);
    }
    
    /**
     * Fetch astronomy data from APIs
     */
    function fetchAstronomyData() {
        // Fetch comets - request more to show a good selection
        // Astronomy toolkit should show comets visible from selected location
        $.ajax({
            url: 'api/get_visible_comets.php',
            method: 'GET',
            data: { limit: 30, _t: Date.now() }, // Get more comets
            dataType: 'json',
            cache: false,
            success: function(response) {
                if (response.success && response.data && response.data.length > 0) {
                    let allComets = response.data;
                    
                    // Filter comets by visibility at the selected location (but be less strict)
                    if (userLocation) {
                        const visibleComets = [];
                        const otherComets = [];
                        
                        for (let comet of allComets) {
                            const currentEph = comet.current_ephemeris || {};
                            if (currentEph.ra != null && currentEph.dec != null) {
                                const visibility = calculateVisibility(
                                    parseFloat(currentEph.ra),
                                    parseFloat(currentEph.dec),
                                    userLocation.lat,
                                    userLocation.lon,
                                    currentDate
                                );
                                
                                if (visibility.visible) {
                                    comet.visibility = visibility;
                                    visibleComets.push(comet);
                                } else {
                                    // Keep comets that might be visible at other times
                                    otherComets.push(comet);
                                }
                            } else {
                                // If no ephemeris, include it anyway (better to show than hide)
                                visibleComets.push(comet);
                            }
                        }
                        
                        // Show visible comets first, then add others up to limit
                        window.toolkitComets = visibleComets.concat(otherComets).slice(0, 16);
                    } else {
                        // If no location, show all comets (up to 16)
                        window.toolkitComets = allComets.slice(0, 16);
                    }
                    
                    console.log('Fetched', window.toolkitComets.length, 'comets for astronomy toolkit (real-time data only)');
                    
                    // Look up Wikipedia info for each comet (only real-time data, no hardcoded fallbacks)
                    let wikiLookups = 0;
                    const totalComets = window.toolkitComets.length;
                    
                    if (totalComets > 0) {
                        window.toolkitComets.forEach((comet, index) => {
                            lookupCometWikipedia(comet, function(wikiInfo) {
                                if (wikiInfo) {
                                    comet.wikiUrl = wikiInfo.url;
                                    comet.wikiImage = wikiInfo.image;
                                    comet.wikiTitle = wikiInfo.title;
                                }
                                wikiLookups++;
                                
                                // When all lookups are done, display results
                                if (wikiLookups === totalComets) {
                                    displayResults();
                                }
                            });
                        });
                    } else {
                        // No comets from API, display empty state
                        displayResults();
                    }
                } else {
                    window.toolkitComets = [];
                    console.log('No comets returned from API');
                    displayResults();
                }
            },
            error: function(xhr, status, error) {
                console.warn('Failed to fetch comets:', status, error);
                window.toolkitComets = [];
                displayResults();
            }
        });
    }
    
    /**
     * Fetch accurate viewing times from API
     */
    function fetchViewingTimes(lat, lon, date, callback) {
        const dateStr = date.toISOString().split('T')[0];
        
        $.ajax({
            url: 'api/get_viewing_times.php',
            method: 'GET',
            data: {
                lat: lat,
                lon: lon,
                date: dateStr
            },
            dataType: 'json',
            cache: false,
            success: function(response) {
                if (response.success && response.data) {
                    callback(response.data);
                } else {
                    console.warn('Failed to fetch viewing times, using fallback');
                    callback(calculateViewingTimesFallback(lat, lon, date));
                }
            },
            error: function(xhr, status, error) {
                console.warn('Error fetching viewing times:', status, error);
                callback(calculateViewingTimesFallback(lat, lon, date));
            }
        });
    }
    
    /**
     * Fallback viewing times calculation (if API fails)
     */
    function calculateViewingTimesFallback(lat, lon, date) {
        // Calculate day of year
        const start = new Date(date.getFullYear(), 0, 0);
        const diff = date - start;
        const dayOfYear = Math.floor(diff / (1000 * 60 * 60 * 24));
        
        // Approximate sunset/sunrise times (simplified calculation)
        const latRad = lat * Math.PI / 180;
        const declination = 23.45 * Math.sin((360 / 365) * (dayOfYear - 81) * Math.PI / 180);
        const declRad = declination * Math.PI / 180;
        
        // Hour angle
        const hourAngle = Math.acos(-Math.tan(latRad) * Math.tan(declRad)) * 180 / Math.PI;
        
        // Solar noon offset (simplified)
        const solarNoon = 12 + (lon / 15);
        const sunrise = solarNoon - (hourAngle / 15);
        const sunset = solarNoon + (hourAngle / 15);
        
        // Format times
        const formatTime = (hours) => {
            const h = Math.floor(hours);
            const m = Math.round((hours - h) * 60);
            const period = h >= 12 ? 'PM' : 'AM';
            const displayH = h > 12 ? h - 12 : (h === 0 ? 12 : h);
            return `${displayH}:${String(m).padStart(2, '0')} ${period}`;
        };
        
        // Approximate twilight
        const twilightEnd = sunset + 0.5;
        const bestViewingStart = twilightEnd;
        const bestViewingEnd = sunset + 3.5;
        const moonrise = sunset + 2;
        
        return [
            { label: 'Sunset', time: formatTime(sunset), icon: 'fa-sun', image: 'assets/images/viewing-times/sunset.jpg' },
            { label: 'Twilight Ends', time: formatTime(twilightEnd), icon: 'fa-moon', image: 'assets/images/viewing-times/twilight.png' },
            { label: 'Best Viewing Window', time: `${formatTime(bestViewingStart)} - ${formatTime(bestViewingEnd)}`, icon: 'fa-star', image: 'assets/images/viewing-times/night-sky.jpg' },
            { label: 'Moonrise', time: formatTime(moonrise), icon: 'fa-moon', image: 'assets/images/viewing-times/moonrise.jpg' },
            { label: 'Sunrise', time: formatTime(sunrise), icon: 'fa-sun', image: 'assets/images/viewing-times/sunrise.jpg' }
        ];
    }
    
    /**
     * Display results
     */
    function displayResults() {
        console.log('displayResults called');
        $('#toolkit-loading').hide();
        $('#toolkit-results').show();
        
        const $results = $('#toolkit-results');
        if ($results.length === 0) {
            console.error('Results container not found!');
            return;
        }
        
        // Moon phase - image above emoji + text, events on the right
        const moonPhase = calculateMoonPhase(currentDate);
        const wikiUrl = `https://en.wikipedia.org/wiki/${moonPhase.wiki || 'Moon'}`;
        let moonHtml = `
            <div class="moon-phase-left">
                <div class="moon-phase-image-container">
                    <img src="${moonPhase.image}" alt="${moonPhase.name}" class="moon-phase-image" onerror="this.style.display='none';">
                </div>
                <div class="moon-phase-bottom">
                    <div class="moon-phase-icon">${moonPhase.icon}</div>
                    <div class="moon-phase-info">
                        <a href="${wikiUrl}" target="_blank" rel="noopener noreferrer" class="moon-phase-name-link">
                            <div class="moon-phase-name">${moonPhase.name}</div>
                        </a>
                        <div class="moon-details">
                            <div><strong><span class="glossary-term-highlight" data-glossary-key="illumination">Illumination</span>:</strong> ${moonPhase.illumination}%</div>
                            <div><strong>Date:</strong> ${currentDate.toLocaleDateString()}</div>
                            <div><strong>Time:</strong> ${currentDate.toLocaleTimeString()}</div>
                        </div>
                    </div>
                </div>
            </div>
            <div class="moon-events-wrapper"></div>
        `;
        
        // Set initial HTML
        $('#toolkit-moon').html(moonHtml);
        
        // Fetch moon events
        const dateStr = currentDate.toISOString().split('T')[0];
        $.ajax({
            url: 'api/get_moon_events.php',
            method: 'GET',
            data: { date: dateStr },
            dataType: 'json',
            cache: false,
            success: function(response) {
                if (response.success && response.data && response.data.length > 0) {
                    let eventsHtml = '<div class="moon-events-container">';
                    response.data.forEach(event => {
                        const eventWikiUrl = `https://en.wikipedia.org/wiki/${event.wiki || 'Moon'}`;
                        
                        // Format dates
                        const formatDate = (dateStr) => {
                            if (!dateStr) return 'N/A';
                            const date = new Date(dateStr + 'T00:00:00');
                            return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
                        };
                        
                        const formatRelativeDate = (dateStr) => {
                            if (!dateStr) return 'N/A';
                            const date = new Date(dateStr + 'T00:00:00');
                            const today = new Date();
                            today.setHours(0, 0, 0, 0);
                            const eventDate = new Date(date);
                            eventDate.setHours(0, 0, 0, 0);
                            const diffTime = eventDate - today;
                            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                            
                            if (diffDays === 0) return 'Today';
                            if (diffDays === 1) return 'Tomorrow';
                            if (diffDays === -1) return 'Yesterday';
                            if (diffDays > 0) return `In ${diffDays} days`;
                            return `${Math.abs(diffDays)} days ago`;
                        };
                        
                        eventsHtml += `
                            <div class="moon-event-card">
                                <div class="moon-event-image-container">
                                    <img src="${event.image}" alt="${event.name}" class="moon-event-image" onerror="this.style.display='none';">
                                </div>
                                <div class="moon-event-content">
                                    <a href="${eventWikiUrl}" target="_blank" rel="noopener noreferrer" class="moon-event-name-link">
                                        <div class="moon-event-name">${event.name}</div>
                                    </a>
                                    <div class="moon-event-description">${event.description}</div>
                                    <div class="moon-event-details">
                                        ${event.frequency ? `<div class="moon-event-detail-item"><i class="fas fa-calendar-alt"></i> <strong>Frequency:</strong> ${event.frequency}</div>` : ''}
                                        ${event.duration ? `<div class="moon-event-detail-item"><i class="fas fa-clock"></i> <strong>Duration:</strong> ${event.duration}</div>` : ''}
                                        ${event.distance_km ? `<div class="moon-event-detail-item"><i class="fas fa-ruler"></i> <strong>Distance:</strong> ${event.distance_km.toLocaleString()} km</div>` : ''}
                                        ${event.size_increase ? `<div class="moon-event-detail-item"><i class="fas fa-arrow-up"></i> <strong>Size Increase:</strong> ${event.size_increase}</div>` : ''}
                                        ${event.size_decrease ? `<div class="moon-event-detail-item"><i class="fas fa-arrow-down"></i> <strong>Size Decrease:</strong> ${event.size_decrease}</div>` : ''}
                                        ${event.previous_date ? `<div class="moon-event-detail-item"><i class="fas fa-chevron-left"></i> <strong>Previous:</strong> ${formatDate(event.previous_date)} <span class="moon-event-relative">(${formatRelativeDate(event.previous_date)})</span></div>` : ''}
                                        ${event.next_date ? `<div class="moon-event-detail-item"><i class="fas fa-chevron-right"></i> <strong>Next:</strong> ${formatDate(event.next_date)} <span class="moon-event-relative">(${formatRelativeDate(event.next_date)})</span></div>` : ''}
                                    </div>
                                </div>
                            </div>
                        `;
                    });
                    eventsHtml += '</div>';
                    $('.moon-events-wrapper').html(eventsHtml);
                }
                
                // Re-initialize glossary tooltips
                setTimeout(() => {
                    if (typeof window.highlightGlossaryTerms === 'function') {
                        window.highlightGlossaryTerms();
                    }
                }, 100);
            },
            error: function(xhr, status, error) {
                console.warn('Error fetching moon events:', status, error);
            }
        });
        
        // Fetch real-time planet data
        if (userLocation) {
            const dateStr = currentDate.toISOString().split('T')[0];
            const timeStr = currentDate.toTimeString().split(' ')[0].substring(0, 5);
            
            $.ajax({
                url: 'api/get_planet_data.php',
                method: 'GET',
                data: {
                    lat: userLocation.lat,
                    lon: userLocation.lon,
                    date: dateStr,
                    time: timeStr
                },
                dataType: 'json',
                cache: false,
                success: function(response) {
                    if (response.success && response.data) {
                        displayPlanets(response.data);
                    } else {
                        console.warn('Failed to fetch planet data, using fallback');
                        displayPlanetsFallback();
                    }
                },
                error: function(xhr, status, error) {
                    console.warn('Error fetching planet data:', status, error);
                    displayPlanetsFallback();
                }
            });
        } else {
            displayPlanetsFallback();
        }
        
        // Comets - use real data from API (fallbacks already added in fetchAstronomyData)
        const comets = window.toolkitComets || [];
        
        let cometsHtml = '';
        if (comets.length > 0) {
            comets.forEach(comet => {
                const currentEph = comet.current_ephemeris || {};
                const magnitude = currentEph.magnitude != null ? parseFloat(currentEph.magnitude).toFixed(1) : 'N/A';
                const name = comet.name || comet.designation || 'Unknown Comet';
                const wikiUrl = comet.wikiUrl || null;
                const wikiImage = comet.wikiImage || null;
                const constellation = comet.constellation || '';
                const notes = comet.notes || '';
                
                // Create comet name with or without link
                const nameHtml = wikiUrl 
                    ? `<a href="${wikiUrl}" target="_blank" rel="noopener noreferrer" class="comet-name-link-toolkit">${name}</a>`
                    : `<div class="comet-name-toolkit">${name}</div>`;
                
                // Create image HTML if available
                const imageHtml = wikiImage 
                    ? `<div class="comet-image-container-toolkit"><img src="${wikiImage}" alt="${name}" class="comet-image-toolkit" onerror="this.style.display='none';"></div>`
                    : '';
                
                cometsHtml += `
                    <div class="comet-card-toolkit">
                        ${imageHtml}
                        ${nameHtml}
                        <div class="comet-details-toolkit">
                            ${magnitude !== 'N/A' ? `<div><strong><span class="glossary-term-highlight" data-glossary-key="apparent_magnitude">Magnitude</span>:</strong> ${magnitude}</div>` : ''}
                            ${constellation ? `<div><strong><span class="glossary-term-highlight" data-glossary-key="constellation">Constellation</span>:</strong> ${constellation}</div>` : ''}
                            ${currentEph.ra != null && currentEph.dec != null ? `
                                <div><strong><span class="glossary-term-highlight" data-glossary-key="ra">RA</span>:</strong> ${parseFloat(currentEph.ra).toFixed(2)}°</div>
                                <div><strong><span class="glossary-term-highlight" data-glossary-key="dec">Dec</span>:</strong> ${parseFloat(currentEph.dec).toFixed(2)}°</div>
                            ` : ''}
                            ${comet.visibility ? `<div class="text-muted small"><strong><span class="glossary-term-highlight" data-glossary-key="altitude">Altitude</span>:</strong> ${comet.visibility.altitude.toFixed(1)}°</div>` : ''}
                            ${notes ? `<div class="text-muted small"><em>${notes}</em></div>` : ''}
                        </div>
                    </div>
                `;
            });
        } else {
            cometsHtml = '<div class="text-muted text-center py-3 col-12">No comets currently visible</div>';
        }
        $('#toolkit-comets').html(cometsHtml);
        
        // Fetch accurate viewing times
        if (userLocation) {
            fetchViewingTimes(userLocation.lat, userLocation.lon, currentDate, function(viewingTimes) {
                displayViewingTimes(viewingTimes);
            });
        } else {
            // Fallback to default times
            const fallbackTimes = [
                { label: 'Sunset', time: '5:45 PM', icon: 'fa-sun', image: 'assets/images/viewing-times/sunset.jpg' },
                { label: 'Twilight Ends', time: '7:15 PM', icon: 'fa-moon', image: 'assets/images/viewing-times/twilight.png' },
                { label: 'Best Viewing Window', time: '7:15 PM - 11:00 PM', icon: 'fa-star', image: 'assets/images/viewing-times/night-sky.jpg' },
                { label: 'Moonrise', time: '10:30 PM', icon: 'fa-moon', image: 'assets/images/viewing-times/moonrise.jpg' },
                { label: 'Sunrise', time: '6:45 AM', icon: 'fa-sun', image: 'assets/images/viewing-times/sunrise.jpg' }
            ];
            displayViewingTimes(fallbackTimes);
        }
        
        // Initialize glossary tooltips after rendering
        setTimeout(() => {
            // Ensure glossary data is loaded first
            if (typeof window.loadGlossary === 'function' && (!window.glossaryData || Object.keys(window.glossaryData).length === 0)) {
                window.loadGlossary();
            }
            
            // Wait a bit for glossary to load, then attach tooltips
            setTimeout(() => {
                if (typeof window.highlightGlossaryTerms === 'function') {
                    window.highlightGlossaryTerms();
                }
                
                // Also manually attach tooltips to all glossary highlights in toolkit
                $('#toolkit-results, #toolkit-planets, #toolkit-moon, #toolkit-comets, #toolkit-viewing-times').find('.glossary-term-highlight[data-glossary-key]').each(function() {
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
     * Display planets from API data
     */
    function displayPlanets(planetsData) {
        // Planet wiki and image mapping
        const planetInfo = {
            'Mercury': { wiki: 'Mercury_(planet)', image: 'assets/images/planets/mercury.jpg' },
            'Venus': { wiki: 'Venus', image: 'assets/images/planets/venus.jpg' },
            'Mars': { wiki: 'Mars', image: 'assets/images/planets/mars.png' },
            'Jupiter': { wiki: 'Jupiter', image: 'assets/images/planets/jupiter.png' },
            'Saturn': { wiki: 'Saturn', image: 'assets/images/planets/saturn.jpg' },
            'Uranus': { wiki: 'Uranus', image: 'assets/images/planets/uranus.png' },
            'Neptune': { wiki: 'Neptune', image: 'assets/images/planets/neptune.png' }
        };
        
        let planetsHtml = '';
        planetsData.forEach(planet => {
            const info = planetInfo[planet.name] || { wiki: planet.name, image: '' };
            const wikiUrl = `https://en.wikipedia.org/wiki/${info.wiki}`;
            const magnitude = planet.magnitude !== null ? planet.magnitude : 'N/A';
            const constellation = planet.constellation || 'N/A';
            
            planetsHtml += `
                <div class="planet-card ${planet.visible ? 'visible' : 'not-visible'}">
                    <div class="planet-image-container">
                        <img src="${info.image}" alt="${planet.name}" class="planet-image" onerror="this.src='data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'200\' height=\'200\'%3E%3Crect fill=\'%23ccc\' width=\'200\' height=\'200\'/%3E%3Ctext x=\'50%25\' y=\'50%25\' text-anchor=\'middle\' dy=\'.3em\' fill=\'%23999\'%3E${planet.name}%3C/text%3E%3C/svg%3E';">
                    </div>
                    <a href="${wikiUrl}" target="_blank" rel="noopener noreferrer" class="planet-name-link">
                        <div class="planet-name">${planet.name}</div>
                    </a>
                    <span class="planet-status ${planet.visible ? 'status-visible' : 'status-not-visible'}">
                        ${planet.visible ? 'Visible' : 'Not Visible'}
                    </span>
                    <div class="planet-details">
                        <div><strong><span class="glossary-term-highlight" data-glossary-key="apparent_magnitude">Magnitude</span>:</strong> ${magnitude}</div>
                        <div><strong>Rise:</strong> ${planet.riseTime || 'N/A'}</div>
                        <div><strong>Set:</strong> ${planet.setTime || 'N/A'}</div>
                        <div><strong><span class="glossary-term-highlight" data-glossary-key="constellation">Constellation</span>:</strong> ${constellation}</div>
                    </div>
                </div>
            `;
        });
        $('#toolkit-planets').html(planetsHtml);
        
        // Re-initialize glossary tooltips for planets
        setTimeout(() => {
            if (typeof window.highlightGlossaryTerms === 'function') {
                window.highlightGlossaryTerms();
            }
        }, 100);
    }
    
    /**
     * Display planets fallback (if API fails)
     */
    function displayPlanetsFallback() {
        const planets = [
            { name: 'Mercury', visible: true, riseTime: 'N/A', setTime: 'N/A', magnitude: 'N/A', constellation: 'N/A', wiki: 'Mercury_(planet)', image: 'assets/images/planets/mercury.jpg' },
            { name: 'Venus', visible: true, riseTime: 'N/A', setTime: 'N/A', magnitude: 'N/A', constellation: 'N/A', wiki: 'Venus', image: 'assets/images/planets/venus.jpg' },
            { name: 'Mars', visible: true, riseTime: 'N/A', setTime: 'N/A', magnitude: 'N/A', constellation: 'N/A', wiki: 'Mars', image: 'assets/images/planets/mars.png' },
            { name: 'Jupiter', visible: true, riseTime: 'N/A', setTime: 'N/A', magnitude: 'N/A', constellation: 'N/A', wiki: 'Jupiter', image: 'assets/images/planets/jupiter.png' },
            { name: 'Saturn', visible: true, riseTime: 'N/A', setTime: 'N/A', magnitude: 'N/A', constellation: 'N/A', wiki: 'Saturn', image: 'assets/images/planets/saturn.jpg' },
            { name: 'Uranus', visible: false, riseTime: 'N/A', setTime: 'N/A', magnitude: 'N/A', constellation: 'N/A', wiki: 'Uranus', image: 'assets/images/planets/uranus.png' },
            { name: 'Neptune', visible: false, riseTime: 'N/A', setTime: 'N/A', magnitude: 'N/A', constellation: 'N/A', wiki: 'Neptune', image: 'assets/images/planets/neptune.png' }
        ];
        displayPlanets(planets);
    }
    
    /**
     * Display viewing times
     */
    function displayViewingTimes(viewingTimes) {
        let viewingTimesHtml = '';
        viewingTimes.forEach(item => {
            viewingTimesHtml += `
                <div class="viewing-time-card-toolkit">
                    <div class="viewing-time-image-container">
                        <img src="${item.image || 'assets/images/viewing-times/default.jpg'}" alt="${item.label}" class="viewing-time-image" onerror="this.style.display='none';">
                    </div>
                    <div class="viewing-time-card-content-wrapper">
                        <div class="viewing-time-icon"><i class="fas ${item.icon}"></i></div>
                        <div class="viewing-time-content">
                            <div class="viewing-time-label-toolkit">${item.label}</div>
                            <div class="viewing-time-value-toolkit">${item.time}</div>
                        </div>
                    </div>
                </div>
            `;
        });
        $('#toolkit-viewing-times').html(viewingTimesHtml);
    }
    
    /**
     * Show error
     */
    function showError(message) {
        $('#toolkit-error-message').text(message);
        $('#toolkit-error').show();
        $('#toolkit-loading').hide();
        $('#toolkit-results').hide();
    }
    
    /**
     * Initialize component
     */
    function init() {
        console.log('Initializing astronomy toolkit...');
        
        // Ensure elements exist
        const $date = $('#toolkit-date');
        const $time = $('#toolkit-time');
        const $location = $('#toolkit-location');
        
        if ($date.length === 0 || $time.length === 0 || $location.length === 0) {
            console.error('Required elements not found!');
            return;
        }
        
        // Set default date/time to current date/time IMMEDIATELY
        const now = new Date();
        
        // Set date to today - force set even if already has value
        const dateStr = now.toISOString().split('T')[0];
        $date.val(dateStr);
        $date.attr('value', dateStr); // Also set attribute for better compatibility
        console.log('Set date to:', dateStr, 'Actual value:', $date.val());
        
        // Set time to current time (rounded to nearest minute)
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        const timeStr = `${hours}:${minutes}`;
        $time.val(timeStr);
        $time.attr('value', timeStr); // Also set attribute for better compatibility
        console.log('Set time to:', timeStr, 'Actual value:', $time.val());
        
        // Update currentDate to match
        currentDate = new Date(now);
        currentDate.setSeconds(0, 0);
        
        // Event handlers (remove existing first to prevent duplicates)
        $('#toolkit-use-current-location').off('click').on('click', function() {
            getCurrentLocation();
        });
        $('#toolkit-calculate').off('click').on('click', function() {
            calculateVisibleObjects();
        });
        $('#toolkit-location').off('keypress input').on('keypress', function(e) {
            if (e.which === 13) {
                e.preventDefault();
                // If there's a result selected, use it, otherwise try to parse
                if (locationSearchResults.length > 0) {
                    const firstResult = locationSearchResults[0];
                    userLocation = {
                        lat: parseFloat(firstResult.lat),
                        lon: parseFloat(firstResult.lon)
                    };
                    $('#toolkit-location').val(`${userLocation.lat.toFixed(4)}, ${userLocation.lon.toFixed(4)}`);
                    $('#toolkit-location-results').hide().html('');
                    calculateVisibleObjects();
                } else {
                    calculateVisibleObjects();
                }
            }
        }).on('input', function() {
            const query = $(this).val().trim();
            searchLocation(query);
        });
        
        // Hide results when clicking outside
        $(document).on('click', function(e) {
            if (!$(e.target).closest('#toolkit-location, #toolkit-location-results').length) {
                $('#toolkit-location-results').hide();
            }
        });
        
        $('#toolkit-date, #toolkit-time').off('change').on('change', function() {
            // Auto-calculate if location is set
            if (userLocation) {
                calculateVisibleObjects();
            }
        });
        
        // Auto-get location on load and calculate
        console.log('Requesting current location...');
        getCurrentLocation();
    }
    
    // Track if initialized to prevent duplicate handlers
    let isInitialized = false;
    
    // Auto-initialize when document is ready
    $(document).ready(function() {
        console.log('Astronomy toolkit component: document ready');
        
        function tryInit() {
            const $location = $('#toolkit-location');
            const $date = $('#toolkit-date');
            const $time = $('#toolkit-time');
            
            console.log('Checking for toolkit elements - location:', $location.length, 'date:', $date.length, 'time:', $time.length);
            
            if ($location.length > 0 && $date.length > 0 && $time.length > 0 && !isInitialized) {
                console.log('All elements found, initializing astronomy toolkit component');
                init();
                isInitialized = true;
                return true;
            }
            return false;
        }
        
        // Try immediately
        if (!tryInit()) {
            // Wait a bit for DOM to be fully ready
            setTimeout(function() {
                if (!tryInit()) {
                    // Try one more time after a longer delay
                    setTimeout(function() {
                        if (!tryInit()) {
                            console.warn('toolkit elements not found after multiple attempts');
                        }
                    }, 500);
                }
            }, 200);
        }
        
        // Also initialize when card is expanded (Bootstrap collapse event)
        $(document).on('shown.bs.collapse', function(e) {
            const $target = $(e.target);
            if ($target.find('#toolkit-location').length > 0) {
                console.log('Card expanded, checking astronomy toolkit');
                // Re-initialize if location wasn't set
                if (!userLocation) {
                    if (!isInitialized) {
                        init();
                        isInitialized = true;
                    } else {
                        getCurrentLocation();
                    }
                } else {
                    // Re-calculate if location is already set
                    calculateVisibleObjects();
                }
            }
        });
        
        // Also check if card is already visible (not collapsed) - important for card-view page
        setTimeout(function() {
            const $location = $('#toolkit-location');
            if ($location.length > 0 && $location.is(':visible')) {
                console.log('Card already visible, checking astronomy toolkit');
                // Only re-init if not initialized yet
                if (!isInitialized) {
                    console.log('Not initialized yet, initializing now...');
                    init();
                    isInitialized = true;
                } else if (userLocation) {
                    // If location is already set, just ensure date/time are current and recalculate
                    const now = new Date();
                    const dateStr = now.toISOString().split('T')[0];
                    const hours = String(now.getHours()).padStart(2, '0');
                    const minutes = String(now.getMinutes()).padStart(2, '0');
                    const timeStr = `${hours}:${minutes}`;
                    
                    $('#toolkit-date').val(dateStr);
                    $('#toolkit-time').val(timeStr);
                    currentDate = new Date(now);
                    currentDate.setSeconds(0, 0);
                    
                    console.log('Recalculating with existing location...');
                    calculateVisibleObjects();
                } else {
                    // Location not set yet, try to get it
                    console.log('Location not set, fetching...');
                    getCurrentLocation();
                }
            }
        }, 500);
    });
    
    // Export for manual initialization - make it available immediately
    window.loadAstronomyToolkit = function() {
        console.log('loadAstronomyToolkit called');
        
        // Wait for jQuery and elements to be ready
        function tryLoad() {
            if (typeof $ === 'undefined') {
                console.log('jQuery not ready, retrying...');
                setTimeout(tryLoad, 100);
                return;
            }
            
            const $location = $('#toolkit-location');
            const $date = $('#toolkit-date');
            const $time = $('#toolkit-time');
            
            console.log('Checking elements - location:', $location.length, 'date:', $date.length, 'time:', $time.length);
            
            if ($location.length === 0 || $date.length === 0 || $time.length === 0) {
                console.log('Elements not found yet, retrying...');
                setTimeout(tryLoad, 100);
                return;
            }
            
            console.log('Elements found! Initializing...');
            
            if (!isInitialized) {
                console.log('Initializing for first time...');
                // Ensure date/time are set to current client time (not server time)
                const now = new Date();
                const dateStr = now.toISOString().split('T')[0];
                const hours = String(now.getHours()).padStart(2, '0');
                const minutes = String(now.getMinutes()).padStart(2, '0');
                const timeStr = `${hours}:${minutes}`;
                
                $date.val(dateStr);
                $time.val(timeStr);
                console.log('Set date/time to current:', dateStr, timeStr);
                
                init();
                isInitialized = true;
            } else {
                console.log('Already initialized, refreshing date/time and location...');
                // If already initialized, ensure date/time are current
                const now = new Date();
                const dateStr = now.toISOString().split('T')[0];
                const hours = String(now.getHours()).padStart(2, '0');
                const minutes = String(now.getMinutes()).padStart(2, '0');
                const timeStr = `${hours}:${minutes}`;
                
                $date.val(dateStr);
                $time.val(timeStr);
                currentDate = new Date(now);
                currentDate.setSeconds(0, 0);
                
                console.log('Date/time refreshed to:', dateStr, timeStr);
                
                if (!userLocation) {
                    console.log('No location, fetching...');
                    getCurrentLocation();
                } else {
                    console.log('Location already set, recalculating...');
                    calculateVisibleObjects();
                }
            }
        }
        
        // Start trying immediately
        tryLoad();
    };
    
    // Also try to initialize immediately if DOM is already ready
    if (typeof $ !== 'undefined' && $(document).ready) {
        $(document).ready(function() {
            console.log('Astronomy toolkit: DOM ready, checking for elements...');
            // Small delay to ensure card-view.php has loaded the card content
            setTimeout(function() {
                const $location = $('#toolkit-location');
                if ($location.length > 0 && $location.is(':visible') && !isInitialized) {
                    console.log('Auto-initializing astronomy toolkit (DOM ready)...');
                    window.loadAstronomyToolkit();
                } else if ($location.length > 0) {
                    console.log('Elements found but already initialized or not visible');
                } else {
                    console.log('Elements not found yet on DOM ready');
                }
            }, 300);
        });
    }
    
    // Also try immediate initialization if script loads after DOM is ready
    if (typeof document !== 'undefined' && document.readyState === 'complete') {
        setTimeout(function() {
            if (typeof $ !== 'undefined') {
                const $location = $('#toolkit-location');
                if ($location.length > 0 && !isInitialized) {
                    console.log('Auto-initializing astronomy toolkit (script loaded after DOM ready)...');
                    window.loadAstronomyToolkit();
                }
            }
        }, 100);
    }
})();

