/**
 * Impact Prediction Component
 * Handles countdown, location prediction, and impact time calculations
 */
(function() {
    'use strict';

    // Constants (copied from dashboard.js)
    const ASTRONOMICAL_UNIT_KM = 149597870.7; // Mean Sun-Earth distance in km
    const MIN_CME_SPEED_KM_S = 300;  // Typical slow CME speed (SWPC guidance)
    const MAX_CME_SPEED_KM_S = 3000; // Fast CME upper bound used for clamping

    // State variables
    let countdownInterval = null;
    let countdownUpdateInterval = null;
    let predictedImpactTime = null;
    let currentFlareData = null;
    let predictedImpactLocation = null;
    let fixedPredictionLocation = null; // Truly fixed location that never changes once set
    let locationMap = null;
    let locationMarker = null;

    // Expose state variables via window for compatibility
    Object.defineProperty(window, 'predictedImpactTime', {
        get: function() { return predictedImpactTime; },
        set: function(value) { predictedImpactTime = value; },
        configurable: true
    });

    Object.defineProperty(window, 'currentFlareData', {
        get: function() { return currentFlareData; },
        set: function(value) { currentFlareData = value; },
        configurable: true
    });

    Object.defineProperty(window, 'predictedImpactLocation', {
        get: function() { return predictedImpactLocation; },
        set: function(value) { predictedImpactLocation = value; },
        configurable: true
    });

    Object.defineProperty(window, 'fixedPredictionLocation', {
        get: function() { return fixedPredictionLocation; },
        set: function(value) { fixedPredictionLocation = value; },
        configurable: true
    });

    // Helper function to get generateHelioviewerURL from dashboard.js
    function generateHelioviewerURL(timestamp, channel) {
        if (typeof window.generateHelioviewerURL === 'function') {
            return window.generateHelioviewerURL(timestamp, channel);
        }
        // Fallback implementation
        if (!timestamp) return null;
        const date = new Date(timestamp);
        if (isNaN(date.getTime())) return null;
        const isoString = date.toISOString();
        return `https://helioviewer.org/?action=play&startTime=${encodeURIComponent(isoString)}&endTime=${encodeURIComponent(isoString)}&imageScale=2&observatory=SDO&instrument=AIA&detector=AIA&measurement=${channel || '171'}`;
    }

    // Helper function to get getPreferredSolarImageUrl from dashboard.js
    function getPreferredSolarImageUrl(image) {
        if (typeof window.getPreferredSolarImageUrl === 'function') {
            return window.getPreferredSolarImageUrl(image);
        }
        // Fallback implementation
        if (!image) return null;
        if (image.resolved_image_url && image.local_exists) {
            return image.resolved_image_url;
        }
        if (image.local_exists && image.local_path) {
            const normalized = image.local_path.startsWith('/')
                ? image.local_path
                : '/' + image.local_path.replace(/^\/+/, '');
            return normalized;
        }
        if (image.image_url) {
            return String(image.image_url).trim();
        }
        return null;
    }

    // Helper function to get fetchSolarImageAtTime from solar-events.js
    function fetchSolarImageAtTime(timestamp) {
        if (typeof window.fetchSolarImageAtTime === 'function') {
            return window.fetchSolarImageAtTime(timestamp);
        }
        return Promise.resolve(null);
    }

    // Helper function to get openFlareDetailsModal from dashboard.js
    function openFlareDetailsModal(flareData) {
        if (typeof window.openFlareDetailsModal === 'function') {
            return window.openFlareDetailsModal(flareData);
        }
    }

    // Helper: Get Julian Day
    function getJulianDay(date) {
        const time = date.getTime();
        return (time / 86400000) + 2440587.5;
    }

    // Helper: Format location
    function formatLocation(lat, lon) {
        const latDir = lat >= 0 ? 'N' : 'S';
        const lonDir = lon >= 0 ? 'E' : 'W';
        return `${Math.abs(lat).toFixed(2)}°${latDir}, ${Math.abs(lon).toFixed(2)}°${lonDir}`;
    }

    // Helper: Get location name
    function getLocationName(lat, lon) {
        // Approximate location names based on coordinates
        if (Math.abs(lat) < 5) {
            if (lon > -30 && lon < 30) return 'Equatorial Africa';
            if (lon > 30 && lon < 90) return 'Equatorial Indian Ocean';
            if (lon > 90 && lon < 150) return 'Equatorial Southeast Asia';
            if (lon > 150 || lon < -150) return 'Equatorial Pacific';
            if (lon > -150 && lon < -30) return 'Equatorial Atlantic';
        }
        if (lat > 20 && lat < 50) {
            if (lon > -10 && lon < 50) return 'Europe/North Africa';
            if (lon > 50 && lon < 150) return 'Asia';
            if (lon > -150 && lon < -50) return 'North America';
        }
        if (lat < -20 && lat > -50) {
            if (lon > 100 && lon < 180) return 'Australia/New Zealand';
            if (lon > -80 && lon < -30) return 'South America';
        }
        return null;
    }

    // Predict earthquake magnitude based on flare intensity and historical data
    function predictEarthquakeMagnitude(flare, earthquakes) {
        if (!flare || !flare.intensity) return null;
        
        const intensity = flare.intensity || '';
        const intensityValue = parseFloat(intensity.replace(/[^0-9.]/g, '')) || 0;
        const flareClass = intensity.charAt(0).toUpperCase();
        
        // Base magnitude prediction from flare class
        let baseMagnitude = 4.0; // Default base
        
        if (flareClass === 'X') {
            baseMagnitude = 5.5 + (intensityValue * 0.3); // X-class flares: 5.5-7.5+
        } else if (flareClass === 'M') {
            baseMagnitude = 4.5 + (intensityValue * 0.2); // M-class flares: 4.5-6.5
        } else if (flareClass === 'C') {
            baseMagnitude = 4.0 + (intensityValue * 0.15); // C-class flares: 4.0-5.5
        }
        
        // Adjust based on historical earthquake data if available
        if (earthquakes && earthquakes.length > 0) {
            const recentMagnitudes = earthquakes
                .filter(eq => eq.magnitude && eq.magnitude >= 4.0)
                .map(eq => parseFloat(eq.magnitude))
                .slice(0, 20); // Last 20 significant earthquakes
            
            if (recentMagnitudes.length > 0) {
                const avgMagnitude = recentMagnitudes.reduce((a, b) => a + b, 0) / recentMagnitudes.length;
                const maxMagnitude = Math.max(...recentMagnitudes);
                
                // Weighted average: 60% flare-based, 40% historical average
                baseMagnitude = (baseMagnitude * 0.6) + (avgMagnitude * 0.4);
                
                // Cap at reasonable maximum based on historical max
                baseMagnitude = Math.min(baseMagnitude, maxMagnitude + 0.5);
            }
        }
        
        // Ensure reasonable bounds
        baseMagnitude = Math.max(4.0, Math.min(8.0, baseMagnitude));
        
        return baseMagnitude;
    }

    // Calculate subsolar point (location on Earth directly facing the sun)
    window.calculateSubsolarPoint = function(datetime) {
        const jd = getJulianDay(datetime);
        const n = jd - 2451545.0;
        
        // Mean longitude of the sun
        let L = ((280.460 + 0.9856474 * n) % 360);
        if (L < 0) L += 360;
        
        // Mean anomaly
        let g = ((357.528 + 0.9856003 * n) % 360);
        if (g < 0) g += 360;
        const g_rad = g * Math.PI / 180;
        
        // Ecliptic longitude
        const lambda = L + 1.915 * Math.sin(g_rad) + 0.020 * Math.sin(2 * g_rad);
        const lambda_rad = lambda * Math.PI / 180;
        
        // Obliquity of the ecliptic
        const epsilon = 23.439 - 0.0000004 * n;
        const epsilon_rad = epsilon * Math.PI / 180;
        
        // Declination (solar declination)
        const delta = Math.asin(Math.sin(epsilon_rad) * Math.sin(lambda_rad)) * 180 / Math.PI;
        
        // Subsolar latitude equals solar declination
        const subsolar_lat = delta;
        
        // Greenwich mean sidereal time
        const hours = datetime.getUTCHours() + datetime.getUTCMinutes() / 60 + datetime.getUTCSeconds() / 3600;
        let gmst = ((6.697375 + 0.0657098242 * n + hours) % 24);
        if (gmst < 0) gmst += 24;
        
        // Right ascension
        let alpha = Math.atan2(Math.cos(epsilon_rad) * Math.sin(lambda_rad), Math.cos(lambda_rad)) * 180 / Math.PI;
        if (alpha < 0) alpha += 360;
        
        // Subsolar longitude
        let subsolar_lon = (gmst * 15) - alpha;
        if (subsolar_lon < -180) subsolar_lon += 360;
        if (subsolar_lon > 180) subsolar_lon -= 360;
        
        return {
            latitude: subsolar_lat,
            longitude: subsolar_lon
        };
    };

    // Reverse geocoding using OpenStreetMap Nominatim API
    window.reverseGeocode = async function(lat, lon) {
        try {
            const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=5&addressdetails=1`;
            const response = await fetch(url, {
                headers: {
                    'User-Agent': 'Solar Damage Report Dashboard'
                }
            });
            
            if (!response.ok) {
                throw new Error('Geocoding failed');
            }
            
            const data = await response.json();
            
            if (data && data.address) {
                const addr = data.address;
                const parts = [];
                
                if (addr.city) parts.push(addr.city);
                else if (addr.town) parts.push(addr.town);
                else if (addr.village) parts.push(addr.village);
                
                if (addr.state) parts.push(addr.state);
                else if (addr.region) parts.push(addr.region);
                
                if (addr.country) parts.push(addr.country);
                
                if (parts.length > 0) {
                    return parts.join(', ');
                }
                
                // Fallback to display_name if available
                if (data.display_name) {
                    const nameParts = data.display_name.split(',');
                    return nameParts.slice(0, 3).join(', '); // Take first 3 parts
                }
            }
            
            return null;
        } catch (error) {
            console.warn('Reverse geocoding failed:', error);
            return null;
        }
    };

    // Initialize location map
    window.initLocationMap = function(lat, lon, locationName) {
        // Validate coordinates
        if (isNaN(lat) || isNaN(lon) || !isFinite(lat) || !isFinite(lon)) {
            console.error('Invalid coordinates:', lat, lon);
            return;
        }
        
        // Check if map container exists
        const mapContainer = document.getElementById('location-mini-map');
        if (!mapContainer) {
            console.warn('Map container not found');
            return;
        }
        
        // Destroy existing map if it exists
        if (locationMap) {
            try {
                locationMap.remove();
            } catch (e) {
                // Map might already be removed, ignore error
            }
            locationMap = null;
            locationMarker = null;
        }
        
        // Clear container's innerHTML to remove any Leaflet remnants
        mapContainer.innerHTML = '';
        
        // Create new map
        try {
            locationMap = L.map('location-mini-map').setView([lat, lon], 3);
        } catch (e) {
            console.error('Failed to initialize map:', e);
            return;
        }
        
        // Add OpenStreetMap tiles
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors',
            maxZoom: 18
        }).addTo(locationMap);
        
        // Add marker
        locationMarker = L.marker([lat, lon]).addTo(locationMap);
        
        // Add popup with location info
        const coords = formatLocation(lat, lon);
        let popupContent = `<strong>Sun-Facing Location</strong><br>`;
        
        if (locationName && !locationName.includes(coords)) {
            popupContent += `${locationName}<br><small>${coords}</small>`;
        } else if (locationName) {
            popupContent += locationName;
        } else {
            popupContent += coords;
        }
        
        locationMarker.bindPopup(popupContent).openPopup();
        
        // Show map container and trigger map resize after a short delay
        $('#location-map-container').show();
        
        // Trigger map resize after container is shown (Leaflet needs this)
        setTimeout(() => {
            if (locationMap) {
                locationMap.invalidateSize();
            }
        }, 100);
    };

    // Display probability card
    function displayProbabilityCard(probability) {
        const probabilityHtml = `
            <div style="font-size: 3rem; font-weight: bold; color: var(--primary-color); line-height: 1; margin-bottom: 0.25rem;">
                ${probability}%
            </div>
        `;
        
        $('#probability-display-content').html(probabilityHtml);
    }

    // Display probability formula
    function displayProbabilityFormula(flareClass, intensityValue, finalProbability) {
        // Reset card title to "Probability Calculation"
        const cardTitle = $('#probability-formula-content').closest('.card').find('.small.fw-bold').first();
        if (cardTitle.length) {
            cardTitle.text('PROBABILITY CALCULATION');
        }
        
        let baseProbability = 30;
        if (flareClass === 'X') baseProbability = 80;
        else if (flareClass === 'M') baseProbability = 60;
        else if (flareClass === 'C') baseProbability = 40;
        
        const intensityBonus = intensityValue * 5;
        const calculated = Math.min(95, baseProbability + intensityBonus);
        
        const formulaHtml = `
            <div class="mb-1">
                <strong style="font-size: 0.75rem;">Formula:</strong><br>
                <code style="font-size: 0.7rem; color: var(--primary-color); line-height: 1.2;">Probability = min(95, Base + (Intensity × 5))</code>
            </div>
            <div class="mb-0">
                <strong style="font-size: 0.75rem;">Variables:</strong>
                <ul class="mb-0" style="list-style: none; padding-left: 0; font-size: 0.75rem; line-height: 1.3;">
                    <li class="mb-0">• Flare Class: <strong style="font-size: 0.85rem; color: var(--primary-color);">${flareClass}</strong> → Base: <strong style="font-size: 0.85rem; color: var(--primary-color);">${baseProbability}%</strong></li>
                    <li class="mb-0">• Intensity: <strong style="font-size: 0.85rem; color: var(--primary-color);">${intensityValue.toFixed(1)}</strong></li>
                    <li class="mb-0">• Bonus: <strong style="font-size: 0.85rem; color: var(--primary-color);">${intensityValue.toFixed(1)}</strong> × 5 = <strong style="font-size: 0.85rem; color: var(--primary-color);">${intensityBonus.toFixed(1)}%</strong></li>
                    <li class="mb-0">• <strong style="font-size: 0.85rem; color: var(--primary-color);">${baseProbability}%</strong> + <strong style="font-size: 0.85rem; color: var(--primary-color);">${intensityBonus.toFixed(1)}%</strong> = <strong style="font-size: 0.85rem; color: var(--primary-color);">${calculated.toFixed(1)}%</strong></li>
                </ul>
            </div>
        `;
        
        $('#probability-formula-content').html(formulaHtml);
        $('#impact-time-probability-row').show();
    }

    // Display probability accuracy for past predictions
    async function displayProbabilityAccuracy(prediction) {
        const predDate = new Date(prediction.predicted_impact_time);
        const now = new Date();
        
        // Only show accuracy for past predictions
        if (predDate >= now) {
            displayProbabilityFormula(
                prediction.flare_class || 'C',
                parseFloat((prediction.flare_intensity || '').replace(/[^0-9.]/g, '')) || 0,
                parseFloat(prediction.probability) || 0
            );
            return;
        }
        
        // Calculate accuracy scores
        const timeWindowStart = new Date(predDate.getTime() - 24 * 60 * 60 * 1000);
        const timeWindowEnd = new Date(predDate.getTime() + 24 * 60 * 60 * 1000);
        
        try {
            const eqResponse = await $.ajax({
                url: 'api/get_earthquakes.php',
                method: 'GET',
                data: {
                    start_date: timeWindowStart.toISOString().split('T')[0],
                    end_date: timeWindowEnd.toISOString().split('T')[0],
                    limit: 100
                }
            });
            
            const eqResult = typeof eqResponse === 'string' ? JSON.parse(eqResponse) : eqResponse;
            let closestDistance = Infinity;
            let closestTimeDiff = Infinity;
            let closestMagnitude = null;
            let magnitudeAccuracy = 0;
            
            if (eqResult.success && eqResult.data) {
                eqResult.data.forEach(eq => {
                    if (eq.latitude && eq.longitude) {
                        const lat1 = deg2rad(parseFloat(prediction.predicted_latitude));
                        const lat2 = deg2rad(parseFloat(eq.latitude));
                        const lon1 = deg2rad(parseFloat(prediction.predicted_longitude));
                        const lon2 = deg2rad(parseFloat(eq.longitude));
                        
                        const dLat = lat2 - lat1;
                        const dLon = lon2 - lon1;
                        
                        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                                 Math.cos(lat1) * Math.cos(lat2) *
                                 Math.sin(dLon / 2) * Math.sin(dLon / 2);
                        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                        const distanceKm = 6371 * c;
                        
                        if (distanceKm <= 500) {
                            const eqTime = new Date(eq.event_time);
                            const timeDiffHours = Math.abs((eqTime - predDate) / (1000 * 60 * 60));
                            
                            if (distanceKm < closestDistance) {
                                closestDistance = distanceKm;
                                closestTimeDiff = timeDiffHours;
                                closestMagnitude = parseFloat(eq.magnitude) || null;
                            }
                        }
                    }
                });
            }
            
            // Calculate accuracy scores (0-100 each)
            const distanceScore = closestDistance === Infinity ? 0 : Math.max(0, Math.round(50 * (1 - closestDistance / 500)));
            const timeScore = closestTimeDiff === Infinity ? 0 : Math.max(0, Math.round(50 * (1 - closestTimeDiff / 24)));
            
            // Magnitude accuracy: compare predicted vs actual
            if (prediction.predicted_magnitude && closestMagnitude !== null) {
                const magDiff = Math.abs(parseFloat(prediction.predicted_magnitude) - closestMagnitude);
                // Perfect match = 100, difference of 2.0 = 0
                magnitudeAccuracy = Math.max(0, Math.round(100 * (1 - magDiff / 2.0)));
            }
            
            // Update card title
            const cardTitle = $('#probability-formula-content').closest('.card').find('.small.fw-bold').first();
            if (cardTitle.length) {
                cardTitle.text('PROBABILITY ACCURACY');
            }
            
            let distanceColor = '#dc3545';
            if (distanceScore >= 40) distanceColor = '#28a745';
            else if (distanceScore >= 20) distanceColor = '#ffc107';
            
            let timeColor = '#dc3545';
            if (timeScore >= 40) timeColor = '#28a745';
            else if (timeScore >= 20) timeColor = '#ffc107';
            
            let magColor = '#dc3545';
            if (magnitudeAccuracy >= 70) magColor = '#28a745';
            else if (magnitudeAccuracy >= 40) magColor = '#ffc107';
            
            const accuracyHtml = `
                <div class="mb-2">
                    <strong style="font-size: 0.75rem;">Distance Accuracy:</strong><br>
                    <span style="font-size: 0.9rem; font-weight: bold; color: ${distanceColor};">
                        ${distanceScore}%
                    </span>
                    ${closestDistance !== Infinity ? `<small style="font-size: 0.7rem; color: var(--text-muted); display: block;">${closestDistance.toFixed(1)} km away</small>` : '<small style="font-size: 0.7rem; color: var(--text-muted); display: block;">No match found</small>'}
                </div>
                <div class="mb-2">
                    <strong style="font-size: 0.75rem;">Time Accuracy:</strong><br>
                    <span style="font-size: 0.9rem; font-weight: bold; color: ${timeColor};">
                        ${timeScore}%
                    </span>
                    ${closestTimeDiff !== Infinity ? `<small style="font-size: 0.7rem; color: var(--text-muted); display: block;">${closestTimeDiff.toFixed(1)} hours off</small>` : '<small style="font-size: 0.7rem; color: var(--text-muted); display: block;">No match found</small>'}
                </div>
                <div class="mb-0">
                    <strong style="font-size: 0.75rem;">Magnitude Accuracy:</strong><br>
                    ${prediction.predicted_magnitude ? `
                        <span style="font-size: 0.9rem; font-weight: bold; color: ${magColor};">
                            ${magnitudeAccuracy}%
                        </span>
                        ${closestMagnitude !== null ? `
                            <small style="font-size: 0.7rem; color: var(--text-muted); display: block;">
                                Predicted: M${parseFloat(prediction.predicted_magnitude).toFixed(1)} | Actual: M${closestMagnitude.toFixed(1)}
                            </small>
                        ` : '<small style="font-size: 0.7rem; color: var(--text-muted); display: block;">No magnitude data</small>'}
                    ` : '<small style="font-size: 0.7rem; color: var(--text-muted); display: block;">No prediction made</small>'}
                </div>
            `;
            
            $('#probability-formula-content').html(accuracyHtml);
            $('#impact-time-probability-row').show();
        } catch (error) {
            // Fallback to formula display on error
            displayProbabilityFormula(
                prediction.flare_class || 'C',
                parseFloat((prediction.flare_intensity || '').replace(/[^0-9.]/g, '')) || 0,
                parseFloat(prediction.probability) || 0
            );
        }
    }

    // Process flare card images
    function processFlareCardImages(images, flareData) {
        if (!images || images.length === 0) {
            $('#flare-card-images').html('<div class="text-center text-white p-4" style="font-size: 0.75rem;">No images available</div>');
            return;
        }
        
        // Limit to first 3 images and display them side by side as thumbnails
        const displayImages = images.slice(0, 3);
        
        // Create side-by-side thumbnails
        let thumbnailsHtml = '<div style="display: flex; gap: 4px; height: 100%; align-items: stretch;">';
        
        displayImages.forEach((img, idx) => {
            const imgUrl = img.resolved_image_url || img.image_url;
            
            // Extract channel/wavelength from image_type or metadata
            let channel = 'Unknown';
            if (img.image_type) {
                const match = img.image_type.match(/(\d+)/);
                if (match) {
                    channel = match[1];
                } else if (img.image_type.includes('lasco')) {
                    channel = 'LASCO C3';
                } else if (img.image_type.includes('c2')) {
                    channel = 'LASCO C2';
                }
            }
            
            // Try metadata if available
            if (channel === 'Unknown' && img.metadata) {
                try {
                    const metadata = typeof img.metadata === 'string' ? JSON.parse(img.metadata) : img.metadata;
                    if (metadata.channel) {
                        channel = metadata.channel;
                    } else if (metadata.wavelength) {
                        channel = metadata.wavelength;
                    }
                } catch (e) {
                    // Ignore parse errors
                }
            }
            
            // Try direct channel/wavelength fields
            if (channel === 'Unknown') {
                channel = img.channel || img.wavelength || 'Unknown';
            }
            
            // Format channel display
            let channelDisplay = channel;
            if (channel && !isNaN(channel) && !channel.includes('LASCO')) {
                channelDisplay = `${channel} Å`;
            } else if (channel && channel !== 'Unknown') {
                channelDisplay = channel;
            }
            
            thumbnailsHtml += `
                <div style="flex: 1; position: relative; background: #000; border-radius: 4px; overflow: hidden; cursor: pointer;">
                    <img src="${imgUrl}" alt="Solar Image ${channelDisplay}" style="width: 100%; height: 100%; object-fit: contain; display: block;" onerror="this.onerror=null; this.src='data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'400\' height=\'300\'%3E%3Ctext x=\'50%25\' y=\'50%25\' text-anchor=\'middle\' fill=\'%23fff\'%3EImage not available%3C/text%3E%3C/svg%3E';">
                    <div style="position: absolute; bottom: 0; left: 0; right: 0; background: rgba(0,0,0,0.7); color: white; padding: 2px; text-align: center; font-size: 0.65rem;">
                        ${channelDisplay}
                    </div>
                </div>
            `;
        });
        
        thumbnailsHtml += '</div>';
        
        $('#flare-card-images').html(thumbnailsHtml);
        
        // Store images for click handler
        $('#flare-card-images').data('flare-images', images);
        $('#flare-card-images').data('flare-data', flareData);
        
        // Click on any thumbnail to open flare details modal
        $('#flare-card-images').off('click.flare').on('click.flare', function(e) {
            const storedFlareData = $(this).data('flare-data');
            if (storedFlareData) {
                openFlareDetailsModal(storedFlareData);
            }
        });
    }

    // Load and display solar images in the flare card
    window.loadFlareCardImages = function(peakTime, flareData) {
        const startTime = new Date(new Date(peakTime).getTime() - 2 * 60 * 60 * 1000).toISOString();
        const endTime = new Date(new Date(peakTime).getTime() + 2 * 60 * 60 * 1000).toISOString();
        
        // Show loading state
        $('#flare-card-images').show();
        
        // Try get_flare_details API first
        const flareId = flareData.id;
        
        $.ajax({
            url: 'api/get_flare_details.php',
            method: 'GET',
            data: {
                id: flareId || null,
                peak_time: peakTime
            },
            dataType: 'json',
            success: function(response) {
                let images = [];
                
                if (response.success && response.data && response.data.images && response.data.images.length > 0) {
                    images = response.data.images;
                    processFlareCardImages(images, flareData);
                } else {
                    // Fallback: try get_solar_events API
                    $.ajax({
                        url: 'api/get_solar_events.php',
                        method: 'GET',
                        data: {
                            start_date: startTime.split('T')[0],
                            end_date: endTime.split('T')[0],
                            limit: 20
                        },
                        dataType: 'json',
                        success: function(eventsResponse) {
                            if (eventsResponse.success && eventsResponse.solar_images && eventsResponse.solar_images.length > 0) {
                                processFlareCardImages(eventsResponse.solar_images, flareData);
                            } else {
                                $('#flare-card-images').html('<div class="text-center text-white p-4" style="font-size: 0.75rem;">No images available</div>');
                            }
                        },
                        error: function() {
                            $('#flare-card-images').html('<div class="text-center text-white p-4" style="font-size: 0.75rem;">Error loading images</div>');
                        }
                    });
                }
            },
            error: function() {
                // Fallback: try get_solar_events API
                $.ajax({
                    url: 'api/get_solar_events.php',
                    method: 'GET',
                    data: {
                        start_date: startTime.split('T')[0],
                        end_date: endTime.split('T')[0],
                        limit: 20
                    },
                    dataType: 'json',
                    success: function(eventsResponse) {
                        if (eventsResponse.success && eventsResponse.solar_images && eventsResponse.solar_images.length > 0) {
                            processFlareCardImages(eventsResponse.solar_images, flareData);
                        } else {
                            $('#flare-card-images').html('<div class="text-center text-white p-4" style="font-size: 0.75rem;">No images available</div>');
                        }
                    },
                    error: function() {
                        $('#flare-card-images').html('<div class="text-center text-white p-4" style="font-size: 0.75rem;">Error loading images</div>');
                    }
                });
            }
        });
    };

    // Load solar image
    window.loadSolarImage = function(timestamp, imageUrl, imageMeta = null) {
        if (!timestamp) return;
        
        const $imgContainer = $('#countdown-flare-image');
        const $img = $('#flare-img-preview');
        
        // Always show container first
        $imgContainer.show();
        
        const setMetadata = (meta) => {
            if (meta) {
                $img.data('image-meta', meta);
                const labels = [];
                if (meta.source) {
                    labels.push(meta.source.toUpperCase());
                }
                if (meta.local || meta.local_exists) {
                    labels.push('Cached');
                }
                if (labels.length) {
                    $img.attr('title', labels.join(' • '));
                } else {
                    $img.removeAttr('title');
                }
            } else {
                $img.removeData('image-meta');
                $img.removeAttr('title');
            }
        };

        const openImageModal = (url) => {
            const meta = $img.data('image-meta') || {};
            const titleParts = ['<i class="fas fa-image"></i> Solar Flare Image'];
            if (meta.source) {
                titleParts.push(`<small class="text-muted ms-2">${meta.source.toUpperCase()}</small>`);
            }
            $('#solarImageModalTitle').html(titleParts.join(' '));

            let bodyHtml = `<img src="${url}" alt="Solar Flare" class="img-fluid solar-modal-image" style="max-width: 100%; max-height: 70vh; object-fit: contain; cursor: zoom-in;" data-image-url="${url}">`;
            const caption = [];
            if (meta.timestamp) {
                const metaDate = new Date(meta.timestamp);
                if (!isNaN(metaDate.getTime())) {
                    caption.push(`<div class="small text-muted mt-2">Captured: ${metaDate.toLocaleString()}</div>`);
                }
            }
            if (meta.type) {
                caption.push(`<div class="small text-muted">Type: ${meta.type}</div>`);
            }
            if (meta.source) {
                caption.push(`<div class="small text-muted">Source: ${meta.source.toUpperCase()}</div>`);
            }
            if (caption.length) {
                bodyHtml += caption.join('');
            }

            $('#solarImageModalBody').html(bodyHtml);
            $('#solarImageModalBody .solar-modal-image').off('click').on('click', function() {
                const imgUrl = $(this).data('image-url') || $(this).attr('src');
                if (typeof window.openLightbox === 'function') {
                    window.openLightbox(null, 'image', imgUrl, 'Solar Flare Image');
                }
            });
            $('#solarImageModal').modal('show');
        };
        
        if (!imageUrl) {
            setMetadata(null);
            // No image URL - show placeholder
            const helioviewerLink = generateHelioviewerURL(timestamp, '171');
            if (helioviewerLink) {
                $img.attr('src', 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAwIiBoZWlnaHQ9IjMwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjMzMzIi8+PHRleHQgeD0iNTAlIiB5PSI1MCUiIGZvbnQtZmFtaWx5PSJBcmlhbCIgZm9udC1zaXplPSIxOCIgZmlsbD0iI2ZmZiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZHk9Ii4zZW0iPkNsaWNrIHRvIHZpZXcgc29sYXIgaW1hZ2U8L3RleHQ+PC9zdmc+');
                $img.attr('alt', 'Solar Image - Click to view');
                $img.data('image-url', helioviewerLink);
                $img.css('cursor', 'pointer');
                
                $img.off('click').on('click', function() {
                    window.open(helioviewerLink, '_blank');
                });
            } else {
                $imgContainer.hide();
            }
            if (typeof window !== 'undefined') {
                window.currentFlareImage = null;
            }
            return;
        }
        
        // Handle JP2 images (need conversion)
        if (typeof imageUrl === 'object' && imageUrl.format === 'jp2') {
            setMetadata(null);
            const helioviewerLink = imageUrl.fallback || generateHelioviewerURL(timestamp, '171');
            if (helioviewerLink) {
                $img.attr('src', 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAwIiBoZWlnaHQ9IjMwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjMzMzIi8+PHRleHQgeD0iNTAlIiB5PSI1MCUiIGZvbnQtZmFtaWx5PSJBcmlhbCIgZm9udC1zaXplPSIxOCIgZmlsbD0iI2ZmZiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZHk9Ii4zZW0iPkNsaWNrIHRvIHZpZXcgc29sYXIgaW1hZ2U8L3RleHQ+PC9zdmc+');
                $img.attr('alt', 'Solar Image - Click to view');
                $img.data('image-url', helioviewerLink);
                $img.css('cursor', 'pointer');
                
                $img.off('click').on('click', function() {
                    window.open(helioviewerLink, '_blank');
                });
            }
            return;
        }
        
        if (imageUrl) {
            // Check if it's a data URL (base64) or regular URL
            if (imageUrl.startsWith('data:image/')) {
                setMetadata(imageMeta);
                $img.attr('src', imageUrl);
                $img.attr('alt', 'Solar Flare Image');
                $img.data('image-url', imageUrl);
                $img.css('cursor', 'pointer');
                if (typeof window !== 'undefined') {
                    window.currentFlareImage = imageUrl;
                }
                
                // Attach click handler to open in modal
                $img.off('click').on('click', function() {
                    const url = $(this).data('image-url') || $(this).attr('src');
                    openImageModal(url);
                });
                
                // Set up error handler
                $img.off('error').on('error', function() {
                    console.warn('Image failed to load');
                    const helioviewerLink = generateHelioviewerURL(timestamp, '171');
                    if (helioviewerLink) {
                        $img.attr('src', 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAwIiBoZWlnaHQ9IjMwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjMzMzIi8+PHRleHQgeD0iNTAlIiB5PSI1MCUiIGZvbnQtZmFtaWx5PSJBcmlhbCIgZm9udC1zaXplPSIxOCIgZmlsbD0iI2ZmZiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZHk9Ii4zZW0iPkNsaWNrIHRvIHZpZXcgc29sYXIgaW1hZ2U8L3RleHQ+PC9zdmc+');
                        $img.data('image-url', helioviewerLink);
                        $img.off('click').on('click', function() {
                            window.open(helioviewerLink, '_blank');
                        });
                    }
                });
            } else if (!imageUrl.includes('helioviewer.org/?action=')) {
                setMetadata(imageMeta);
                // Direct image URL (PNG from API or blob URL)
                $img.off('error').on('error', function() {
                    console.warn('Image failed to load:', imageUrl);
                    if (imageUrl.startsWith('blob:')) {
                        URL.revokeObjectURL(imageUrl);
                    }
                    const helioviewerLink = generateHelioviewerURL(timestamp, '171');
                    if (helioviewerLink) {
                        $img.attr('src', 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAwIiBoZWlnaHQ9IjMwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjMzMzIi8+PHRleHQgeD0iNTAlIiB5PSI1MCUiIGZvbnQtZmFtaWx5PSJBcmlhbCIgZm9udC1zaXplPSIxOCIgZmlsbD0iI2ZmZiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZHk9Ii4zZW0iPkNsaWNrIHRvIHZpZXcgc29sYXIgaW1hZ2U8L3RleHQ+PC9zdmc+');
                        $img.data('image-url', helioviewerLink);
                        $img.off('click').on('click', function() {
                            window.open(helioviewerLink, '_blank');
                        });
                    }
                });
                
                $img.off('load').on('load', function() {
                    // Image loaded successfully
                });
                
                $img.attr('src', imageUrl);
                $img.attr('alt', 'Solar Flare Image');
                $img.data('image-url', imageUrl);
                $img.css('cursor', 'pointer');
                if (typeof window !== 'undefined') {
                    window.currentFlareImage = imageUrl;
                }
                
                $img.off('click').on('click', function() {
                    const url = $(this).data('image-url') || $(this).attr('src');
                    openImageModal(url);
                });
            } else {
                setMetadata(null);
                // Fallback: generate Helioviewer link (always show placeholder)
                const helioviewerLink = generateHelioviewerURL(timestamp, '171');
                if (helioviewerLink) {
                    $img.attr('src', 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAwIiBoZWlnaHQ9IjMwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjMzMzIi8+PHRleHQgeD0iNTAlIiB5PSI1MCUiIGZvbnQtZmFtaWx5PSJBcmlhbCIgZm9udC1zaXplPSIxOCIgZmlsbD0iI2ZmZiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZHk9Ii4zZW0iPkNsaWNrIHRvIHZpZXcgc29sYXIgaW1hZ2U8L3RleHQ+PC9zdmc+');
                    $img.attr('alt', 'Solar Image - Click to view');
                    $img.data('image-url', helioviewerLink);
                    $img.css('cursor', 'pointer');
                    
                    $img.off('click').on('click', function() {
                        window.open(helioviewerLink, '_blank');
                    });
                } else {
                    $imgContainer.hide();
                }
                if (typeof window !== 'undefined') {
                    window.currentFlareImage = null;
                }
            }
        }
    };

    // Update countdown display
    window.updateCountdownDisplay = function() {
        if (!predictedImpactTime) {
            $('#impact-countdown').text('');
            return;
        }
        
        const now = new Date();
        const diff = predictedImpactTime.getTime() - now.getTime();
        
        if (diff <= 0) {
            $('#countdown-time').text('00:00:00');
            $('#countdown-label').text('Impact Time Has Passed');
            $('#impact-countdown').text('Impact Time Has Passed');
            return;
        }
        
        const days = Math.floor(diff / 86400000);
        const hours = Math.floor((diff % 86400000) / 3600000);
        const minutes = Math.floor((diff % 3600000) / 60000);
        const seconds = Math.floor((diff % 60000) / 1000);
        
        // Format countdown for Impact Time card (always show full detail)
        let impactCountdownText = '';
        if (days > 0) {
            impactCountdownText = `${days}d ${hours}h ${minutes}m`;
        } else if (hours > 0) {
            impactCountdownText = `${hours}h ${minutes}m ${seconds}s`;
        } else {
            impactCountdownText = `${minutes}m ${seconds}s`;
        }
        $('#impact-countdown').text(impactCountdownText);
        
        // Make countdown responsive - smaller on smaller widths
        const $countdownEl = $('#impact-countdown');
        if ($countdownEl.length) {
            const cardWidth = $('#impact-time-probability-row .col-4:first').width();
            if (cardWidth < 200) {
                $countdownEl.css('font-size', '1.4rem');
            } else if (cardWidth < 250) {
                $countdownEl.css('font-size', '1.6rem');
            } else {
                $countdownEl.css('font-size', '1.8rem');
            }
        }
        
        // Update countdown display (for hidden countdown-time element)
        if (days > 0) {
            $('#countdown-time').text(`${days}d ${hours}h`);
        } else if (hours > 0) {
            // Show hours:minutes when more than 1 hour but less than 1 day
            $('#countdown-time').text(
                String(hours).padStart(2, '0') + ':' +
                String(minutes).padStart(2, '0')
            );
        } else {
            // Show minutes:seconds when within 1 hour (real-time countdown)
            $('#countdown-time').text(
                String(minutes).padStart(2, '0') + ':' +
                String(seconds).padStart(2, '0')
            );
        }
    };

    // Predict next event (internal function)
    function predictNextEvent(solarEventsData, spaceWeather, earthquakes) {
        const solarEvents = solarEventsData.solar_events || [];
        const solarImages = solarEventsData.solar_images || [];

        const findClosestSolarImage = (targetDate, windowMs = 2 * 60 * 60 * 1000) => {
            if (!targetDate || !solarImages || solarImages.length === 0) {
                return null;
            }

            let bestImage = null;
            let bestDiff = windowMs;

            solarImages.forEach(img => {
                if (!img.timestamp) return;
                const imgDate = new Date(img.timestamp);
                if (isNaN(imgDate.getTime())) return;
                const diff = Math.abs(imgDate.getTime() - targetDate.getTime());
                if (diff <= windowMs) {
                    if (!bestImage || diff < bestDiff || (img.local_exists && bestImage && !bestImage.local_exists)) {
                        bestImage = img;
                        bestDiff = diff;
                    }
                }
            });

            return bestImage;
        };
        
        // Find most recent significant solar flare
        // Use flexible filtering like generateMultiplePredictions does
        const recentFlares = solarEvents
            .filter(se => {
                const eventType = se.event_type || se.type || se.event_category || '';
                const hasIntensity = se.intensity && se.intensity.trim() !== '';
                const isFlare = eventType === 'solar_flare' || 
                               eventType === 'flare' || 
                               eventType.toLowerCase().includes('flare') ||
                               (hasIntensity && (eventType === '' || !eventType));
                return isFlare && hasIntensity;
            })
            .sort((a, b) => {
                const dateA = a.peak_time ? new Date(a.peak_time) : new Date(0);
                const dateB = b.peak_time ? new Date(b.peak_time) : new Date(0);
                return dateB - dateA;
            });
        
        if (recentFlares.length > 0) {
            const latestFlare = recentFlares[0];
            const flareTime = latestFlare.peak_time ? new Date(latestFlare.peak_time) : null;
            
            if (flareTime && !isNaN(flareTime.getTime())) {
                // Calculate travel time based on actual solar wind speed if available
                let windSpeed = null;
                if (spaceWeather && Array.isArray(spaceWeather) && spaceWeather.length > 0) {
                    const flareTimestamp = flareTime.getTime();
                    let closestSW = null;
                    let minTimeDiff = Infinity;
                    
                    spaceWeather.forEach(sw => {
                        if (sw.timestamp && sw.solar_wind_speed) {
                            const swTime = new Date(sw.timestamp).getTime();
                            const timeDiff = Math.abs(swTime - flareTimestamp);
                            if (timeDiff < 24 * 60 * 60 * 1000 && timeDiff < minTimeDiff) {
                                minTimeDiff = timeDiff;
                                closestSW = sw;
                            }
                        }
                    });
                    
                    if (closestSW && closestSW.solar_wind_speed) {
                        windSpeed = parseFloat(closestSW.solar_wind_speed);
                    }
                }
                
                // Default speed if not available: 500 km/s (typical CME speed)
                const defaultSpeed = 500; // km/s
                const speedCandidate = windSpeed && !isNaN(windSpeed) && windSpeed > 0 ? windSpeed : defaultSpeed;
                const cappedSpeed = Math.min(Math.max(speedCandidate, MIN_CME_SPEED_KM_S), MAX_CME_SPEED_KM_S);
                
                // Calculate travel time: distance / speed
                const travelTimeSeconds = ASTRONOMICAL_UNIT_KM / cappedSpeed;
                const travelTimeHours = travelTimeSeconds / 3600;
                
                // Clamp to reasonable range (1-5 days)
                const minHours = 24; // 1 day minimum
                const maxHours = 120; // 5 days maximum
                const clampedTravelTime = Math.max(minHours, Math.min(maxHours, travelTimeHours));
                
                const predictedTime = new Date(flareTime.getTime() + (clampedTravelTime * 60 * 60 * 1000));
                const now = new Date();
                const diff = predictedTime.getTime() - now.getTime();
                
                if (diff > 0) {
                    // Only treat as a new prediction if we don't have a fixed location yet, or the predicted time changes significantly
                    const isNewPrediction = !fixedPredictionLocation || !predictedImpactTime ||
                        Math.abs(predictedImpactTime.getTime() - predictedTime.getTime()) > 60000; // More than 1 minute difference
                    
                    // Store predicted time globally for real-time countdown
                    predictedImpactTime = predictedTime;
                    currentFlareData = latestFlare;
                    
                    // Calculate sun-facing location at predicted impact time ONLY when we get a genuinely new prediction
                    if (isNewPrediction) {
                        const subsolarPoint = window.calculateSubsolarPoint(predictedTime);
                        fixedPredictionLocation = {
                            latitude: subsolarPoint.latitude,
                            longitude: subsolarPoint.longitude
                        };
                        
                        // Update map if it's already loaded to show the new prediction
                        if (window.map && typeof window.updateMap === 'function') {
                            // Trigger a map refresh to show the prediction marker
                            setTimeout(() => {
                                if (typeof window.loadMapData === 'function') {
                                    window.loadMapData(false);
                                }
                            }, 500);
                        }
                    }
                    
                    // Keep predictedImpactLocation in sync with the fixed coordinates
                    if (fixedPredictionLocation) {
                        predictedImpactLocation = {
                            latitude: fixedPredictionLocation.latitude,
                            longitude: fixedPredictionLocation.longitude
                        };
                    }
                    
                    // Update countdown display
                    window.updateCountdownDisplay();
                    
                    // Calculate probability based on flare intensity
                    const intensity = latestFlare.intensity || '';
                    const intensityValue = parseFloat(intensity.replace(/[^0-9.]/g, '')) || 0;
                    const flareClass = intensity.charAt(0).toUpperCase();
                    let probability = 30;
                    
                    if (flareClass === 'X') probability = 80;
                    else if (flareClass === 'M') probability = 60;
                    else if (flareClass === 'C') probability = 40;
                    
                    probability = Math.min(95, probability + (intensityValue * 5));
                    
                    // Make flare name clickable and move to Impact Time card
                    const flareNameHtml = intensity ? `<a href="#" class="flare-name-link" data-flare-id="${latestFlare.id || ''}" data-flare-intensity="${intensity}" style="color: var(--primary-color); text-decoration: underline; cursor: pointer;">${intensity}</a>` : 'Solar';
                    $('#impact-flare-info').html(`Impact from ${flareNameHtml} Flare`);
                    
                    // Store flare data for modal
                    if (latestFlare.id) {
                        $('#impact-flare-info .flare-name-link').data('flare-data', latestFlare);
                    }
                    
                    // Keep countdown label simple
                    $('#countdown-label').text('Estimated Time to Next Impact');
                    
                    // Display prominent probability and formula
                    const probabilityValue = (parseFloat(probability) || 0).toFixed(0);
                    displayProbabilityCard(probabilityValue);
                    displayProbabilityFormula(flareClass, intensityValue, probability);
                    
                    // Update probability label in header
                    $('#countdown-probability').text(`Probability: ${probabilityValue}%`);
                    
                    // Format predicted impact time
                    const impactTimeStr = predictedTime.toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        timeZoneName: 'short'
                    });
                    
                    // Format flare peak time
                    const flarePeakStr = flareTime.toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        timeZoneName: 'short'
                    });
                    
                    // Build flare information text
                    let flareInfo = `<strong>${intensity} Class Flare</strong>`;
                    
                    // Only show description if it's not JSON and is readable text
                    if (latestFlare.description) {
                        let description = latestFlare.description.trim();
                        if (description.startsWith('{') || description.startsWith('[')) {
                            try {
                                const parsed = JSON.parse(description);
                                if (parsed.instruments && Array.isArray(parsed.instruments) && parsed.instruments.length > 0) {
                                    const instrumentNames = parsed.instruments.map(inst => inst.displayName || inst.name || 'Unknown').join(', ');
                                    flareInfo += `<br><small style="color: var(--text-muted); font-size: 0.7rem;">Instruments: ${instrumentNames}</small>`;
                                }
                            } catch (e) {
                                if (description.length <= 150) {
                                    flareInfo += `<br><small style="color: var(--text-muted); font-size: 0.7rem;">${description}</small>`;
                                }
                            }
                        } else {
                            if (description.length <= 150) {
                                flareInfo += `<br><small style="color: var(--text-muted); font-size: 0.7rem;">${description}</small>`;
                            } else {
                                flareInfo += `<br><small style="color: var(--text-muted); font-size: 0.7rem;">${description.substring(0, 100)}...</small>`;
                            }
                        }
                    }
                    
                    // Display flare information in left card
                    $('#countdown-flare-info').html(flareInfo);
                    $('#flare-peak-time').text(flarePeakStr);
                    
                    // Make flare class clickable
                    if (intensity && latestFlare.id) {
                        const flareClassHtml = `<a href="#" class="flare-name-link" data-flare-id="${latestFlare.id}" data-flare-intensity="${intensity}" style="color: var(--primary-color); text-decoration: underline; cursor: pointer;">${intensity}</a>`;
                        $('#flare-class').html(flareClassHtml);
                        $('#flare-class .flare-name-link').data('flare-data', latestFlare);
                        $('#flare-class .flare-name-link').off('click').on('click', function(e) {
                            e.preventDefault();
                            openFlareDetailsModal(latestFlare);
                        });
                    } else {
                        $('#flare-class').text(intensity || 'Unknown');
                    }
                    
                    // Display flare location (AR value) - check multiple possible fields
                    let flareLocation = latestFlare.location || latestFlare.active_region || latestFlare.activeRegionNum || null;
                    
                    // If location contains AR info, format it nicely
                    if (flareLocation) {
                        // If it's just a number, add "AR " prefix
                        if (/^\d+$/.test(flareLocation)) {
                            flareLocation = 'AR ' + flareLocation;
                        } else if (!flareLocation.toUpperCase().includes('AR')) {
                            // If it doesn't have AR prefix but looks like a number, add it
                            const arMatch = flareLocation.match(/(\d+)/);
                            if (arMatch) {
                                flareLocation = 'AR ' + arMatch[1];
                            }
                        }
                        $('#flare-location').text(flareLocation);
                    } else {
                        // Try to extract from description if available
                        if (latestFlare.description) {
                            try {
                                const desc = typeof latestFlare.description === 'string' ? latestFlare.description : JSON.stringify(latestFlare.description);
                                const arMatch = desc.match(/AR\s*(\d+)/i) || desc.match(/active[_\s]?region[_\s]?(\d+)/i);
                                if (arMatch) {
                                    $('#flare-location').text('AR ' + arMatch[1]);
                                } else {
                                    $('#flare-location').text('Unknown');
                                }
                            } catch (e) {
                                $('#flare-location').text('Unknown');
                            }
                        } else {
                            $('#flare-location').text('Unknown');
                        }
                    }
                    
                    // Store flare data for the card button
                    $('#btn-flare-details-card').data('flare-data', latestFlare);
                    
                    // Load solar images for the flare card
                    if (flareTime) {
                        window.loadFlareCardImages(flareTime, latestFlare);
                    }
                    // Initialize Bootstrap tooltips
                    if (typeof window.initializeTooltips === 'function') {
                        window.initializeTooltips();
                    } else if (typeof bootstrap !== 'undefined' && bootstrap.Tooltip) {
                        const tooltipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
                        tooltipTriggerList.map(function (tooltipTriggerEl) {
                            // Dispose existing tooltip if any
                            const existing = bootstrap.Tooltip.getInstance(tooltipTriggerEl);
                            if (existing) {
                                existing.dispose();
                            }
                            // Create new tooltip with proper configuration
                            const tooltip = new bootstrap.Tooltip(tooltipTriggerEl, {
                                html: tooltipTriggerEl.getAttribute('data-bs-html') === 'true',
                                placement: tooltipTriggerEl.getAttribute('data-bs-placement') || 'top',
                                trigger: 'hover focus',
                                container: 'body',
                                delay: { show: 200, hide: 100 }
                            });
                            // Ensure tooltip hides on mouseleave
                            $(tooltipTriggerEl).off('mouseleave.tooltip').on('mouseleave.tooltip', function() {
                                const tooltipInstance = bootstrap.Tooltip.getInstance(this);
                                if (tooltipInstance) {
                                    tooltipInstance.hide();
                                }
                            });
                            return tooltip;
                        });
                    }
                    
                    // Display impact time in both locations
                    $('#countdown-impact-time').text(impactTimeStr);
                    $('#impact-time-display').text(impactTimeStr);
                    
                    // Show the cards immediately (don't wait for geocoding)
                    $('#prediction-details-row').show();
                    $('#impact-time-probability-row').show();
                    // Hide duplicate countdown display - content is now in cards
                    $('#countdown-display').hide();
                    
                    // Hide Accuracy button for current/live prediction (not a saved past prediction)
                    $('#btn-check-accuracy').hide();
                    window.currentPredictionId = null; // Clear stored prediction ID
                    
                    // Ensure the card body is expanded
                    const cardWrapper = $('[data-card-id="impact-prediction"]');
                    if (cardWrapper.length) {
                        const cardBody = cardWrapper.find('.card-body');
                        if (cardBody.hasClass('collapse') && !cardBody.hasClass('show')) {
                            cardBody.collapse('show');
                        }
                    }
                    
                    // Auto-save prediction after a delay (only for new predictions)
                    // Then refresh the saved predictions list to include it
                    if (isNewPrediction) {
                        setTimeout(async () => {
                            if (predictedImpactTime && predictedImpactLocation) {
                                const predictionId = await window.saveCurrentPrediction();
                                if (predictionId) {
                                    // Refresh saved predictions list after saving
                                    setTimeout(() => {
                                        window.loadSavedPredictions();
                                    }, 500);
                                }
                            }
                        }, 2000); // Reduced delay to 2 seconds
                    }
                    
                    // Predict earthquake magnitude based on flare intensity and historical correlations
                    const predictedMagnitude = predictEarthquakeMagnitude(latestFlare, earthquakes);
                    if (predictedMagnitude) {
                        // Determine color based on magnitude
                        let magnitudeColor = '#6c757d'; // Default gray
                        let magnitudeBg = 'rgba(108, 117, 125, 0.2)';
                        
                        if (predictedMagnitude >= 7.0) {
                            magnitudeColor = '#dc3545'; // Red for major
                            magnitudeBg = 'rgba(220, 53, 69, 0.2)';
                        } else if (predictedMagnitude >= 6.0) {
                            magnitudeColor = '#fd7e14'; // Orange for strong
                            magnitudeBg = 'rgba(253, 126, 20, 0.2)';
                        } else if (predictedMagnitude >= 5.0) {
                            magnitudeColor = '#ffc107'; // Yellow for moderate
                            magnitudeBg = 'rgba(255, 193, 7, 0.2)';
                        } else {
                            magnitudeColor = '#28a745'; // Green for minor
                            magnitudeBg = 'rgba(40, 167, 69, 0.2)';
                        }
                        
                        // Make magnitude clickable to open earthquake modal
                        const magnitudeHtml = `<a href="#" class="magnitude-link" data-magnitude="${predictedMagnitude.toFixed(1)}" style="text-decoration: none; cursor: pointer;"><span class="badge" style="background-color: ${magnitudeBg}; color: ${magnitudeColor}; border: 1px solid ${magnitudeColor}; padding: 4px 10px; border-radius: 12px; font-size: 0.85rem; font-weight: bold;">M${predictedMagnitude.toFixed(1)}</span></a>`;
                        $('#predicted-magnitude').html(magnitudeHtml);
                        $('#predicted-magnitude-container').show();
                    } else {
                        $('#predicted-magnitude-container').hide();
                    }
                    
                    // Reverse geocode location and display
                    if (predictedImpactLocation) {
                        window.reverseGeocode(predictedImpactLocation.latitude, predictedImpactLocation.longitude).then(locationName => {
                            const coords = formatLocation(predictedImpactLocation.latitude, predictedImpactLocation.longitude);
                            
                            if (locationName) {
                                $('#location-name').html(`<strong>${locationName}</strong>`);
                            } else {
                                const approxName = getLocationName(predictedImpactLocation.latitude, predictedImpactLocation.longitude);
                                if (approxName) {
                                    $('#location-name').html(`<strong>${approxName}</strong>`);
                                } else {
                                    $('#location-name').html('<strong>Ocean/Remote Location</strong>');
                                }
                            }
                            
                            $('#location-coords').text(coords);
                            
                            // Initialize map with location
                            window.initLocationMap(predictedImpactLocation.latitude, predictedImpactLocation.longitude, locationName || getLocationName(predictedImpactLocation.latitude, predictedImpactLocation.longitude));
                        }).catch(() => {
                            // Fallback if geocoding fails
                            const approxName = getLocationName(predictedImpactLocation.latitude, predictedImpactLocation.longitude);
                            const coords = formatLocation(predictedImpactLocation.latitude, predictedImpactLocation.longitude);
                            
                            if (approxName) {
                                $('#location-name').html(`<strong>${approxName}</strong>`);
                            } else {
                                $('#location-name').html('<strong>Ocean/Remote Location</strong>');
                            }
                            $('#location-coords').text(coords);
                            if (predictedImpactLocation && predictedImpactLocation.latitude && predictedImpactLocation.longitude) {
                                window.initLocationMap(predictedImpactLocation.latitude, predictedImpactLocation.longitude, approxName);
                            }
                        });
                    } else {
                        // No location yet, show placeholder
                        $('#location-name').html('<strong>Calculating...</strong>');
                        $('#location-coords').text('');
                    }
                    
                    // Fetch and display solar image at flare peak time
                    const showPlaceholderImage = () => {
                        const helioviewerLink = generateHelioviewerURL(flareTime, '171');
                        if (helioviewerLink) {
                            window.loadSolarImage(flareTime, null);
                        } else {
                            $('#countdown-flare-image').hide();
                        }
                    };

                    const useSolarImage = (image) => {
                        if (!image) return false;
                        const url = getPreferredSolarImageUrl(image);
                        if (!url) return false;
                        window.loadSolarImage(flareTime, url, image);
                        return true;
                    };

                    const cachedImage = findClosestSolarImage(flareTime);
                    const cachedUsed = useSolarImage(cachedImage);

                    const triggerFetch = () => {
                        fetchSolarImageAtTime(flareTime).then(imageUrl => {
                            if (imageUrl) {
                                window.loadSolarImage(flareTime, imageUrl);
                                return;
                            }

                            const fallbackImage = findClosestSolarImage(flareTime, 4 * 60 * 60 * 1000);
                            if (useSolarImage(fallbackImage)) {
                                return;
                            }

                            showPlaceholderImage();
                        }).catch((error) => {
                            console.warn('Error fetching solar image:', error);
                            const fallbackImage = findClosestSolarImage(flareTime, 4 * 60 * 60 * 1000);
                            if (useSolarImage(fallbackImage)) {
                                return;
                            }
                            showPlaceholderImage();
                        });
                    };

                    triggerFetch();
                    
                    return;
                } else {
                    // Predicted time has passed
                    predictedImpactTime = null;
                    currentFlareData = null;
                    predictedImpactLocation = null;
                    fixedPredictionLocation = null; // Clear fixed location too
                }
            }
        }
        
        // Fallback: Use earthquake interval pattern
        if (earthquakes && earthquakes.length >= 2) {
            const times = earthquakes
                .map(eq => eq.event_time ? new Date(eq.event_time) : null)
                .filter(t => t != null && !isNaN(t.getTime()))
                .sort((a, b) => b - a);
            
            if (times.length >= 2) {
                const intervals = [];
                for (let i = 0; i < times.length - 1; i++) {
                    intervals.push(times[i].getTime() - times[i + 1].getTime());
                }
                
                const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
                const lastTime = times[0].getTime();
                const predictedTime = new Date(lastTime + avgInterval);
                const now = Date.now();
                const diff = predictedTime.getTime() - now;
                
                if (diff > 0) {
                    // Treat as new prediction only if fixed location is missing or predicted time changes significantly
                    const isNewPrediction = !fixedPredictionLocation || !predictedImpactTime ||
                        Math.abs(predictedImpactTime.getTime() - predictedTime.getTime()) > 60000; // More than 1 minute difference
                    
                    predictedImpactTime = predictedTime;
                    
                    if (isNewPrediction) {
                        const subsolarPoint = window.calculateSubsolarPoint(predictedTime);
                        fixedPredictionLocation = {
                            latitude: subsolarPoint.latitude,
                            longitude: subsolarPoint.longitude
                        };
                        
                        // Update map if it's already loaded to show the new prediction
                        if (window.map && typeof window.updateMap === 'function') {
                            // Get current map data and update with new prediction
                            const currentDateRange = window.currentDateRange || {
                                start: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                                end: new Date().toISOString().split('T')[0]
                            };
                            // Trigger a map refresh to show the prediction marker
                            setTimeout(() => {
                                if (typeof window.loadMapData === 'function') {
                                    window.loadMapData(false);
                                }
                            }, 500);
                        }
                    }
                    
                    if (fixedPredictionLocation) {
                        predictedImpactLocation = {
                            latitude: fixedPredictionLocation.latitude,
                            longitude: fixedPredictionLocation.longitude
                        };
                    }
                    
                    window.updateCountdownDisplay();
                    
                    $('#countdown-label').text('Estimated Time to Next Impact');
                    
                    const impactTimeStr = predictedTime.toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        timeZoneName: 'short'
                    });
                    
                    // Display impact time in both locations
                    $('#countdown-impact-time').text(impactTimeStr);
                    $('#impact-time-display').text(impactTimeStr);
                    
                    // Predict earthquake magnitude (earthquake-based prediction)
                    const predictedMagnitude = predictEarthquakeMagnitude(null, earthquakes);
                    if (predictedMagnitude) {
                        // Determine color based on magnitude
                        let magnitudeColor = '#6c757d';
                        let magnitudeBg = 'rgba(108, 117, 125, 0.2)';
                        
                        if (predictedMagnitude >= 7.0) {
                            magnitudeColor = '#dc3545';
                            magnitudeBg = 'rgba(220, 53, 69, 0.2)';
                        } else if (predictedMagnitude >= 6.0) {
                            magnitudeColor = '#fd7e14';
                            magnitudeBg = 'rgba(253, 126, 20, 0.2)';
                        } else if (predictedMagnitude >= 5.0) {
                            magnitudeColor = '#ffc107';
                            magnitudeBg = 'rgba(255, 193, 7, 0.2)';
                        } else {
                            magnitudeColor = '#28a745';
                            magnitudeBg = 'rgba(40, 167, 69, 0.2)';
                        }
                        
                        const magnitudeHtml = `<a href="#" class="magnitude-link" data-magnitude="${predictedMagnitude.toFixed(1)}" style="text-decoration: none; cursor: pointer;"><span class="badge" style="background-color: ${magnitudeBg}; color: ${magnitudeColor}; border: 1px solid ${magnitudeColor}; padding: 4px 10px; border-radius: 12px; font-size: 0.85rem; font-weight: bold;">M${predictedMagnitude.toFixed(1)}</span></a>`;
                        $('#predicted-magnitude').html(magnitudeHtml);
                        $('#predicted-magnitude-container').show();
                    } else {
                        $('#predicted-magnitude-container').hide();
                    }
                    
                    // Display flare info (earthquake-based)
                    $('#countdown-flare-info').html('<strong>Based on Earthquake Pattern Analysis</strong>');
                    $('#flare-peak-time').text('-');
                    $('#flare-location').text('-');
                    
                    // Reverse geocode location
                    if (predictedImpactLocation) {
                        window.reverseGeocode(predictedImpactLocation.latitude, predictedImpactLocation.longitude).then(locationName => {
                            const coords = formatLocation(predictedImpactLocation.latitude, predictedImpactLocation.longitude);
                            
                            if (locationName) {
                                $('#location-name').html(`<strong>${locationName}</strong>`);
                            } else {
                                const approxName = getLocationName(predictedImpactLocation.latitude, predictedImpactLocation.longitude);
                                if (approxName) {
                                    $('#location-name').html(`<strong>${approxName}</strong>`);
                                } else {
                                    $('#location-name').html('<strong>Ocean/Remote Location</strong>');
                                }
                            }
                            
                            $('#location-coords').text(coords);
                            window.initLocationMap(predictedImpactLocation.latitude, predictedImpactLocation.longitude, locationName || getLocationName(predictedImpactLocation.latitude, predictedImpactLocation.longitude));
                        }).catch(() => {
                            const approxName = getLocationName(predictedImpactLocation.latitude, predictedImpactLocation.longitude);
                            const coords = formatLocation(predictedImpactLocation.latitude, predictedImpactLocation.longitude);
                            
                            if (approxName) {
                                $('#location-name').html(`<strong>${approxName}</strong>`);
                            } else {
                                $('#location-name').html('<strong>Ocean/Remote Location</strong>');
                            }
                            $('#location-coords').text(coords);
                            if (predictedImpactLocation && predictedImpactLocation.latitude && predictedImpactLocation.longitude) {
                                window.initLocationMap(predictedImpactLocation.latitude, predictedImpactLocation.longitude, approxName);
                            }
                        });
                    }
                    
                    $('#prediction-details-row').show();
                    $('#countdown-flare-image').hide();
                    
                    // Auto-save prediction after a delay (only for new predictions)
                    // Then refresh the saved predictions list to include it
                    if (isNewPrediction) {
                        setTimeout(async () => {
                            if (predictedImpactTime && predictedImpactLocation) {
                                const predictionId = await window.saveCurrentPrediction();
                                if (predictionId) {
                                    // Refresh saved predictions list after saving
                                    setTimeout(() => {
                                        window.loadSavedPredictions();
                                    }, 500);
                                }
                            }
                        }, 2000); // Reduced delay to 2 seconds
                    }
                    return;
                }
            }
        }
        
        // No upcoming prediction available - fallback to last prediction
        $.ajax({
            url: 'api/get_impact_predictions.php',
            method: 'GET',
            data: { limit: 1, include_past: 1 },
            success: function(fallbackResponse) {
                const fallbackResult = typeof fallbackResponse === 'string' ? JSON.parse(fallbackResponse) : fallbackResponse;
                if (fallbackResult.success && fallbackResult.data && fallbackResult.data.length > 0) {
                    // Sort by predicted_impact_time ascending to get the soonest upcoming prediction
                    const now = new Date();
                    const upcoming = fallbackResult.data.filter(pred => new Date(pred.predicted_impact_time) > now);
                    if (upcoming.length > 0) {
                        const sorted = upcoming.sort((a, b) => {
                            return new Date(a.predicted_impact_time) - new Date(b.predicted_impact_time);
                        });
                        const soonestPred = sorted[0];
                        window.loadPrediction(soonestPred.id);
                    } else {
                        // If no upcoming, get the most recent past prediction
                        const sorted = fallbackResult.data.sort((a, b) => {
                            return new Date(b.predicted_impact_time) - new Date(a.predicted_impact_time);
                        });
                        window.loadPrediction(sorted[0].id);
                    }
                }
            },
            error: function() {
                // Silently fail fallback
            }
        });
        
        // No prediction available at all
        predictedImpactTime = null;
        currentFlareData = null;
        predictedImpactLocation = null;
        fixedPredictionLocation = null; // Clear fixed location too
        $('#countdown-time').text('--:--:--');
        $('#countdown-label').text('Estimated Time to Next Impact');
        $('#prediction-details-row').hide();
        $('#countdown-flare-image').hide();
    };

    // Calculate countdown
    window.calculateCountdown = function() {
        // Get all solar events (not just flares) to calculate predictions in real-time
        // Don't filter by event_type - we'll filter in JavaScript to get all flares
        $.ajax({
            url: 'api/get_solar_events.php',
            method: 'GET',
            data: { 
                limit: 100, // Get more events to ensure we have flares
                // Don't filter by event_type - get all events and filter in JS
                _t: Date.now() // Cache-busting parameter
            },
            cache: false,
            dataType: 'json',
            success: function(seResponse) {
                $.ajax({
                    url: 'api/get_space_weather.php',
                    method: 'GET',
                    data: { 
                        limit: 10,
                        _t: Date.now() // Cache-busting parameter
                    },
                    cache: false,
                    dataType: 'json',
                    success: function(swResponse) {
                        $.ajax({
                            url: 'api/get_earthquakes.php',
                            method: 'GET',
                            data: { 
                                limit: 50,
                                _t: Date.now() // Cache-busting parameter
                            },
                            cache: false,
                            dataType: 'json',
                            success: function(eqResponse) {
                                if (seResponse.success && swResponse.success && eqResponse.success) {
                                    predictNextEvent(seResponse.data, swResponse.data, eqResponse.data);
                                    
                                    // Also generate predictions for multiple upcoming flares
                                    setTimeout(() => {
                                        window.generateMultiplePredictions(seResponse.data, swResponse.data).then(() => {
                                            window.loadSavedPredictions(); // Refresh the buttons
                                        }).catch(() => {
                                            // Silently fail
                                        });
                                    }, 3000); // Increased delay to ensure first prediction is saved
                                }
                            },
                            error: function() {
                                console.warn('Failed to load earthquakes for countdown');
                            }
                        });
                    },
                    error: function() {
                        console.warn('Failed to load space weather for countdown');
                    }
                });
            },
            error: function(xhr, status, error) {
                // Only log if it's a real error (not abort/timeout)
                if (xhr && xhr.readyState !== 0 && status !== 'abort' && status !== 'timeout') {
                    console.warn('Failed to load solar events for countdown:', status, error);
                }
            }
        });
    };

    // Start countdown
    window.startCountdown = function() {
        if (countdownInterval) clearInterval(countdownInterval);
        if (countdownUpdateInterval) clearInterval(countdownUpdateInterval);
        
        // Reset the viewing saved prediction flag
        window.viewingSavedPrediction = false;
        
        // Update prediction data every 30 seconds (only if not viewing a saved prediction)
        countdownInterval = setInterval(() => {
            if (!window.viewingSavedPrediction) {
            window.calculateCountdown();
            }
        }, 30000);
        
        // Update countdown display every second if within 1 hour (only if not viewing a saved prediction)
        countdownUpdateInterval = setInterval(() => {
            if (!window.viewingSavedPrediction) {
            window.updateCountdownDisplay();
            }
        }, 1000);
        
        window.calculateCountdown();
        
        // Load saved predictions and set up UI
        window.setupPredictionControls();
        
        // Load predictions immediately and then periodically refresh
        window.loadSavedPredictions();
        setInterval(() => {
            window.loadSavedPredictions();
        }, 60000); // Refresh every minute
        
        // Also generate multiple upcoming predictions after countdown is calculated
        setTimeout(() => {
            // This will be triggered after calculateCountdown runs
        }, 10000);
    };

    // Save current prediction to database
    window.saveCurrentPrediction = async function() {
        if (!predictedImpactTime || !predictedImpactLocation) {
            console.warn('No prediction to save - missing time or location');
            return null;
        }

        const intensity = currentFlareData?.intensity || '';
        const intensityValue = parseFloat(intensity.replace(/[^0-9.]/g, '')) || 0;
        const flareClass = intensity.charAt(0).toUpperCase();
        
        let probability = 30;
        if (flareClass === 'X') probability = 80;
        else if (flareClass === 'M') probability = 60;
        else if (flareClass === 'C') probability = 40;
        probability = Math.min(95, probability + (intensityValue * 5));

        // Get location name - try multiple sources
        let locationName = '';
        const $locationName = $('#location-name');
        if ($locationName.length) {
            locationName = $locationName.text().replace(/^\s*<strong>|<\/strong>\s*$/g, '').trim();
        }
        if (!locationName || locationName === 'Calculating...') {
            // Try to get from coordinates or use approximate name
            locationName = getLocationName(predictedImpactLocation.latitude, predictedImpactLocation.longitude) || 
                          formatLocation(predictedImpactLocation.latitude, predictedImpactLocation.longitude);
        }

        // Get predicted magnitude
        let predictedMagnitude = null;
        if ($('#predicted-magnitude-container').is(':visible')) {
            const magText = $('#predicted-magnitude').text();
            const magMatch = magText.match(/M?([\d.]+)/);
            if (magMatch) {
                predictedMagnitude = parseFloat(magMatch[1]);
            }
        }

        const predictionData = {
            predicted_impact_time: predictedImpactTime.toISOString(),
            predicted_latitude: predictedImpactLocation.latitude,
            predicted_longitude: predictedImpactLocation.longitude,
            location_name: locationName || null,
            predicted_magnitude: predictedMagnitude,
            probability: probability,
            flare_id: currentFlareData?.id || null,
            flare_intensity: intensity || null,
            flare_class: flareClass || null,
            flare_peak_time: currentFlareData?.peak_time || null,
            flare_location: currentFlareData?.location || null,
            prediction_type: currentFlareData ? 'flare_based' : 'earthquake_pattern'
        };

        try {
            const response = await $.ajax({
                url: 'api/save_impact_prediction.php',
                method: 'POST',
                contentType: 'application/json',
                data: JSON.stringify(predictionData)
            });

            const result = typeof response === 'string' ? JSON.parse(response) : response;
            if (result.success) {
                // Store the prediction ID for matching
                if (result.prediction_id) {
                    window.currentPredictionId = result.prediction_id;
                }
                // Refresh the prediction buttons immediately
                setTimeout(() => {
                    window.loadSavedPredictions();
                }, 500);
                return result.prediction_id;
            } else {
                console.error('Failed to save prediction:', result.error || 'Unknown error');
            }
        } catch (error) {
            console.error('Failed to save prediction:', error);
            if (error.responseText) {
                try {
                    const errorResult = JSON.parse(error.responseText);
                    console.error('Error details:', errorResult);
                } catch (e) {
                    console.error('Raw error response:', error.responseText);
                }
            }
        }
        return null;
    };

    // Load saved predictions and display date buttons
    window.loadSavedPredictions = async function() {
        try {
            // Load upcoming predictions (high probability, future predictions)
            const response = await $.ajax({
                url: 'api/get_impact_predictions.php',
                method: 'GET',
                data: { limit: 50 },
                error: function(xhr, status, error) {
                    // Only log if it's a real error (not abort/timeout)
                    if (xhr.readyState !== 0 && status !== 'abort' && status !== 'timeout') {
                        console.error('Failed to load saved predictions:', status, error);
                    }
                }
            });

            const result = typeof response === 'string' ? JSON.parse(response) : response;
            const buttons = $('#prediction-date-buttons');
            buttons.empty();
            
            if (result.success && result.data && result.data.length > 0) {
                const now = new Date();
                
                // Filter for upcoming predictions with high probability (>= 85%)
                // Also filter out invalid predictions (NaN coordinates or missing data)
                const upcomingHighProb = result.data
                    .filter(pred => {
                        const lat = parseFloat(pred.predicted_latitude);
                        const lon = parseFloat(pred.predicted_longitude);
                        const predDate = new Date(pred.predicted_impact_time);
                        const probability = parseFloat(pred.probability) || 0;
                        return !isNaN(lat) && !isNaN(lon) && isFinite(lat) && isFinite(lon) &&
                               pred.id && pred.predicted_impact_time &&
                               predDate > now && probability >= 85;
                    })
                    .sort((a, b) => {
                        // Sort chronologically by date (ascending) to maintain consistent order
                        return new Date(a.predicted_impact_time) - new Date(b.predicted_impact_time);
                    })
                    .slice(0, 10); // Limit to top 10
                
                if (upcomingHighProb.length > 0) {
                    upcomingHighProb.forEach(pred => {
                    const predDate = new Date(pred.predicted_impact_time);
                    // Check if this saved prediction matches the currently displayed prediction
                    // Match by time (within 1 hour) since predictions can be updated
                    const isActive = predictedImpactTime && 
                        Math.abs(new Date(pred.predicted_impact_time).getTime() - predictedImpactTime.getTime()) < 3600000; // 1 hour window
                        const probability = parseFloat(pred.probability) || 0;
                        const magnitude = pred.predicted_magnitude ? parseFloat(pred.predicted_magnitude) : null;
                    
                    // Format date as MM-DD for compact display
                    const month = String(predDate.getMonth() + 1).padStart(2, '0');
                    const day = String(predDate.getDate()).padStart(2, '0');
                    const dateStr = `${month}-${day}`;
                    
                    // Build compact button text: "MM-DD | Probability% | Magnitude"
                    let buttonText = dateStr;
                    if (probability > 0) {
                        buttonText += ` | ${probability.toFixed(0)}%`;
                    }
                    if (magnitude !== null && !isNaN(magnitude)) {
                        buttonText += ` | ${magnitude.toFixed(1)}`;
                    }
                    
                    // Build detailed tooltip
                    let tooltip = `${predDate.toLocaleString()}`;
                    if (probability > 0) {
                        tooltip += ` - ${probability.toFixed(0)}% probability`;
                    }
                    if (magnitude !== null && !isNaN(magnitude)) {
                        tooltip += ` - M${magnitude.toFixed(1)} magnitude`;
                    }
                    
                    const btn = $(`
                        <button class="btn btn-sm ${isActive ? 'btn-primary' : 'btn-outline-secondary'} prediction-date-btn" 
                                data-prediction-id="${pred.id}" 
                                title="${tooltip}">
                            ${buttonText}
                        </button>
                    `);
                    buttons.append(btn);
                });
                
                // If current prediction is not in the list, add it as a temporary button
                // This handles the case where the prediction hasn't been saved yet or was just calculated
                if (predictedImpactTime && predictedImpactTime > now) {
                    const currentProb = parseFloat($('#probability-display-content').text().replace(/[^0-9.]/g, '')) || 0;
                    const isInList = upcomingHighProb.some(pred => 
                        Math.abs(new Date(pred.predicted_impact_time).getTime() - predictedImpactTime.getTime()) < 3600000
                    );
                    
                    if (!isInList && currentProb >= 85) {
                        // Add current prediction to the list (it will be saved soon)
                        // Format date as MM-DD for compact display
                        const currentMonth = String(predictedImpactTime.getMonth() + 1).padStart(2, '0');
                        const currentDay = String(predictedImpactTime.getDate()).padStart(2, '0');
                        const currentDateStr = `${currentMonth}-${currentDay}`;
                        const currentMagnitude = parseFloat($('#predicted-magnitude').text().replace(/[^0-9.]/g, '')) || null;
                        
                        // Build compact button text: "MM-DD | Probability% | Magnitude"
                        let currentButtonText = currentDateStr;
                        if (currentProb > 0) {
                            currentButtonText += ` | ${currentProb.toFixed(0)}%`;
                        }
                        if (currentMagnitude !== null && !isNaN(currentMagnitude)) {
                            currentButtonText += ` | ${currentMagnitude.toFixed(1)}`;
                        }
                        
                        // Build detailed tooltip
                        let currentTooltip = `${predictedImpactTime.toLocaleString()}`;
                        if (currentProb > 0) {
                            currentTooltip += ` - ${currentProb.toFixed(0)}% probability`;
                        }
                        if (currentMagnitude !== null && !isNaN(currentMagnitude)) {
                            currentTooltip += ` - M${currentMagnitude.toFixed(1)} magnitude`;
                        }
                        currentTooltip += ' (Current)';
                        
                        const currentBtn = $(`
                            <button class="btn btn-sm btn-primary prediction-date-btn" 
                                    data-prediction-id="current" 
                                    data-is-current="true"
                                    title="${currentTooltip}">
                                ${currentButtonText}
                            </button>
                        `);
                        // Insert at the beginning since it's the current one
                        buttons.prepend(currentBtn);
                    }
                }

                buttons.css('display', 'flex');
                // Hide Accuracy button for upcoming predictions - only show for past predictions
                $('#btn-check-accuracy').hide();
                } else {
                    // No high-probability upcoming predictions
                    buttons.hide();
                }
            } else {
                // No predictions yet, but keep the container ready
                buttons.hide();
            }
            
            // Always show the Past button so users can manually view all predictions
            $('#btn-view-past-predictions').css('display', 'inline-block');
        } catch (error) {
            // Only log if it's a real error (not abort/timeout)
            if (error.readyState !== 0 && error.statusText !== 'abort' && error.statusText !== 'timeout') {
                console.error('Failed to load saved predictions:', error);
            }
            // Still show Past button even on error
            $('#btn-view-past-predictions').css('display', 'inline-block');
        }
    };

    // Load a specific saved prediction
    window.loadPrediction = async function(predictionId) {
        try {
            const response = await $.ajax({
                url: 'api/get_impact_predictions.php',
                method: 'GET',
                data: { id: predictionId }
            });

            const result = typeof response === 'string' ? JSON.parse(response) : response;
            if (result.success && result.data) {
                const pred = result.data;
                
                // Update predicted time and location
                predictedImpactTime = new Date(pred.predicted_impact_time);
                predictedImpactLocation = {
                    latitude: parseFloat(pred.predicted_latitude),
                    longitude: parseFloat(pred.predicted_longitude)
                };
                fixedPredictionLocation = {
                    latitude: parseFloat(pred.predicted_latitude),
                    longitude: parseFloat(pred.predicted_longitude)
                };

                // Update display
                window.updateCountdownDisplay();
                
                const impactTimeStr = predictedImpactTime.toLocaleString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    timeZoneName: 'short'
                });

                $('#countdown-impact-time').text(impactTimeStr);
                $('#impact-time-display').text(impactTimeStr);

                if (pred.location_name) {
                    $('#location-name').html(`<strong>${pred.location_name}</strong>`);
                }
                $('#location-coords').text(formatLocation(predictedImpactLocation.latitude, predictedImpactLocation.longitude));

                if (pred.predicted_magnitude) {
                    const mag = parseFloat(pred.predicted_magnitude);
                    let magnitudeColor = '#6c757d';
                    let magnitudeBg = 'rgba(108, 117, 125, 0.2)';
                    
                    if (mag >= 7.0) {
                        magnitudeColor = '#dc3545';
                        magnitudeBg = 'rgba(220, 53, 69, 0.2)';
                    } else if (mag >= 6.0) {
                        magnitudeColor = '#fd7e14';
                        magnitudeBg = 'rgba(253, 126, 20, 0.2)';
                    } else if (mag >= 5.0) {
                        magnitudeColor = '#ffc107';
                        magnitudeBg = 'rgba(255, 193, 7, 0.2)';
                    } else {
                        magnitudeColor = '#28a745';
                        magnitudeBg = 'rgba(40, 167, 69, 0.2)';
                    }
                    
                    const magnitudeHtml = `<span class="badge" style="background-color: ${magnitudeBg}; color: ${magnitudeColor}; border: 1px solid ${magnitudeColor}; padding: 4px 10px; border-radius: 12px; font-size: 0.85rem; font-weight: bold;">M${mag.toFixed(1)}</span>`;
                    $('#predicted-magnitude').html(magnitudeHtml);
                    $('#predicted-magnitude-container').show();
                }

                if (pred.probability) {
                    const probabilityValue = (parseFloat(pred.probability) || 0).toFixed(0);
                    displayProbabilityCard(probabilityValue);
                    // Update probability label in header
                    $('#countdown-probability').text(`Probability: ${probabilityValue}%`);
                } else {
                    // Clear "Probability: Calculating..." text if no probability available
                    $('#countdown-probability').text('');
                }

                // Check if this is a past prediction
                const predDate = new Date(pred.predicted_impact_time);
                const now = new Date();
                const isPast = predDate < now;
                
                // Store current prediction ID for accuracy check
                window.currentPredictionId = predictionId;
                
                // Update button active states without recreating all buttons
                $('.prediction-date-btn').removeClass('btn-primary').addClass('btn-outline-secondary');
                $(`.prediction-date-btn[data-prediction-id="${predictionId}"]`).removeClass('btn-outline-secondary').addClass('btn-primary');
                
                // Show/hide Accuracy button based on whether prediction is past
                if (isPast) {
                    $('#btn-check-accuracy').show();
                } else {
                    $('#btn-check-accuracy').hide();
                }

                // Load flare images and probability calculation if flare data is available
                if (pred.flare_id || pred.flare_peak_time) {
                    // Try to get flare data
                    $.ajax({
                        url: 'api/get_flare_details.php',
                        method: 'GET',
                        data: {
                            id: pred.flare_id || null,
                            peak_time: pred.flare_peak_time || null
                        },
                        dataType: 'json',
                        success: function(flareResponse) {
                            if (flareResponse.success && flareResponse.data) {
                                const flareData = flareResponse.data;
                                const intensity = pred.flare_intensity || flareData.intensity || '';
                                
                                // Load flare images
                                if (pred.flare_peak_time) {
                                    window.loadFlareCardImages(pred.flare_peak_time, flareData);
                                }
                                
                                // Display probability formula or accuracy (for past predictions)
                                if (isPast) {
                                    displayProbabilityAccuracy(pred);
                                } else {
                                    const intensityValue = parseFloat(intensity.replace(/[^0-9.]/g, '')) || 0;
                                    const flareClass = intensity.charAt(0).toUpperCase() || pred.flare_class || 'C';
                                    const probability = parseFloat(pred.probability) || 0;
                                    displayProbabilityFormula(flareClass, intensityValue, probability);
                                }
                                
                                // Make flare name clickable
                                const flareNameHtml = intensity ? `<a href="#" class="flare-name-link" data-flare-id="${flareData.id || pred.flare_id || ''}" data-flare-intensity="${intensity}" style="color: var(--primary-color); text-decoration: underline; cursor: pointer;">${intensity}</a>` : 'Solar';
                                $('#impact-flare-info').html(`Impact from ${flareNameHtml} Flare`);
                                
                                // Store flare data for modal and set up click handler
                                if (flareData.id) {
                                    $('#impact-flare-info .flare-name-link').data('flare-data', flareData);
                                    $('#impact-flare-info .flare-name-link').off('click').on('click', function(e) {
                                        e.preventDefault();
                                        openFlareDetailsModal(flareData);
                                    });
                                    
                                    // Make flare class clickable
                                    const flareClassHtml = `<a href="#" class="flare-name-link" data-flare-id="${flareData.id}" data-flare-intensity="${intensity}" style="color: var(--primary-color); text-decoration: underline; cursor: pointer;">${intensity}</a>`;
                                    $('#flare-class').html(flareClassHtml);
                                    $('#flare-class .flare-name-link').data('flare-data', flareData);
                                    $('#flare-class .flare-name-link').off('click').on('click', function(e) {
                                        e.preventDefault();
                                        openFlareDetailsModal(flareData);
                                    });
                                    
                                    // Display flare location (AR value)
                                    let flareLocation = flareData.location || flareData.active_region || flareData.activeRegionNum || null;
                                    if (flareLocation) {
                                        if (/^\d+$/.test(flareLocation)) {
                                            flareLocation = 'AR ' + flareLocation;
                                        } else if (!flareLocation.toUpperCase().includes('AR')) {
                                            const arMatch = flareLocation.match(/(\d+)/);
                                            if (arMatch) {
                                                flareLocation = 'AR ' + arMatch[1];
                                            }
                                        }
                                        $('#flare-location').text(flareLocation);
                                    } else if (flareData.description) {
                                        try {
                                            const desc = typeof flareData.description === 'string' ? flareData.description : JSON.stringify(flareData.description);
                                            const arMatch = desc.match(/AR\s*(\d+)/i) || desc.match(/active[_\s]?region[_\s]?(\d+)/i);
                                            if (arMatch) {
                                                $('#flare-location').text('AR ' + arMatch[1]);
                                            } else {
                                                $('#flare-location').text('Unknown');
                                            }
                                        } catch (e) {
                                            $('#flare-location').text('Unknown');
                                        }
                                    } else {
                                        $('#flare-location').text('Unknown');
                                    }
                                } else {
                                    $('#flare-class').text(intensity || 'Unknown');
                                    $('#flare-location').text('Unknown');
                                }
                            } else {
                                // Fallback: use prediction data
                                if (pred.flare_class) {
                                    const intensity = pred.flare_intensity || pred.flare_class || '';
                                    
                                    // Update impact flare info
                                    const flareNameHtml = intensity ? `<a href="#" class="flare-name-link" data-flare-id="${pred.flare_id || ''}" data-flare-intensity="${intensity}" style="color: var(--primary-color); text-decoration: underline; cursor: pointer;">${intensity}</a>` : 'Solar';
                                    $('#impact-flare-info').html(`Impact from ${flareNameHtml} Flare`);
                                    
                                    if (isPast) {
                                        displayProbabilityAccuracy(pred);
                                    } else {
                                        const intensityValue = parseFloat(intensity.replace(/[^0-9.]/g, '')) || 0;
                                        const flareClass = intensity.charAt(0).toUpperCase() || pred.flare_class || 'C';
                                        const probability = parseFloat(pred.probability) || 0;
                                        displayProbabilityFormula(flareClass, intensityValue, probability);
                                    }
                                    
                                    if (pred.flare_peak_time) {
                                        // Try to load images with minimal flare data
                                        window.loadFlareCardImages(pred.flare_peak_time, {
                                            id: pred.flare_id,
                                            intensity: pred.flare_intensity || pred.flare_class,
                                            peak_time: pred.flare_peak_time
                                        });
                                    }
                                }
                            }
                        },
                        error: function() {
                            // Fallback: use prediction data
                            if (pred.flare_class) {
                                const intensity = pred.flare_intensity || pred.flare_class || '';
                                
                                // Update impact flare info
                                const flareNameHtml = intensity ? `<a href="#" class="flare-name-link" data-flare-id="${pred.flare_id || ''}" data-flare-intensity="${intensity}" style="color: var(--primary-color); text-decoration: underline; cursor: pointer;">${intensity}</a>` : 'Solar';
                                $('#impact-flare-info').html(`Impact from ${flareNameHtml} Flare`);
                                
                                if (isPast) {
                                    displayProbabilityAccuracy(pred).catch(() => {
                                        // Silently fail
                                    });
                                } else {
                                    const intensityValue = parseFloat(intensity.replace(/[^0-9.]/g, '')) || 0;
                                    const flareClass = intensity.charAt(0).toUpperCase() || pred.flare_class || 'C';
                                    const probability = parseFloat(pred.probability) || 0;
                                    displayProbabilityFormula(flareClass, intensityValue, probability);
                                }
                                
                                if (pred.flare_peak_time) {
                                    window.loadFlareCardImages(pred.flare_peak_time, {
                                        id: pred.flare_id,
                                        intensity: pred.flare_intensity || pred.flare_class,
                                        peak_time: pred.flare_peak_time
                                    });
                                }
                            }
                        }
                    });
                } else if (isPast) {
                    // No flare data but it's a past prediction - show accuracy
                    displayProbabilityAccuracy(pred).catch(() => {
                        // Silently fail
                    });
                    
                    // Update impact flare info if available
                    if (pred.flare_intensity || pred.flare_class) {
                        const intensity = pred.flare_intensity || pred.flare_class || '';
                        const flareNameHtml = intensity ? `<a href="#" class="flare-name-link" data-flare-id="${pred.flare_id || ''}" data-flare-intensity="${intensity}" style="color: var(--primary-color); text-decoration: underline; cursor: pointer;">${intensity}</a>` : 'Solar';
                        $('#impact-flare-info').html(`Impact from ${flareNameHtml} Flare`);
                    }
                } else if (pred.flare_class) {
                    // No flare data but it's a future prediction - show formula
                    const intensity = pred.flare_intensity || pred.flare_class || '';
                    const intensityValue = parseFloat(intensity.replace(/[^0-9.]/g, '')) || 0;
                    const flareClass = intensity.charAt(0).toUpperCase() || pred.flare_class || 'C';
                    const probability = parseFloat(pred.probability) || 0;
                    displayProbabilityFormula(flareClass, intensityValue, probability);
                    
                    // Update impact flare info
                    const flareNameHtml = intensity ? `<a href="#" class="flare-name-link" data-flare-id="${pred.flare_id || ''}" data-flare-intensity="${intensity}" style="color: var(--primary-color); text-decoration: underline; cursor: pointer;">${intensity}</a>` : 'Solar';
                    $('#impact-flare-info').html(`Impact from ${flareNameHtml} Flare`);
                }

                if (pred.flare_class) {
                    // Make flare class clickable if flare_id is available
                    const intensity = pred.flare_intensity || pred.flare_class;
                    if (pred.flare_id && intensity) {
                        const flareClassHtml = `<a href="#" class="flare-name-link" data-flare-id="${pred.flare_id}" data-flare-intensity="${intensity}" style="color: var(--primary-color); text-decoration: underline; cursor: pointer;">${intensity}</a>`;
                        $('#flare-class').html(flareClassHtml);
                        $('#flare-class .flare-name-link').off('click').on('click', function(e) {
                            e.preventDefault();
                            // Fetch flare data on click
                            $.ajax({
                                url: 'api/get_flare_details.php',
                                method: 'GET',
                                data: { id: pred.flare_id },
                                dataType: 'json',
                                success: function(flareResponse) {
                                    if (flareResponse.success && flareResponse.data) {
                                        openFlareDetailsModal(flareResponse.data);
                                    }
                                },
                                error: function() {
                                    console.error('Failed to load flare details');
                                }
                            });
                        });
                    } else {
                        $('#flare-class').text(intensity || 'Unknown');
                    }
                    if (pred.flare_peak_time) {
                        const flareTime = new Date(pred.flare_peak_time);
                        $('#flare-peak-time').text(flareTime.toLocaleString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                        }));
                    }
                    // Display flare location (AR value) from saved prediction
                    if (pred.flare_location) {
                        let flareLocation = pred.flare_location;
                        // Ensure AR prefix if it's just a number
                        if (/^\d+$/.test(flareLocation)) {
                            flareLocation = 'AR ' + flareLocation;
                        }
                        $('#flare-location').text(flareLocation);
                    } else if (pred.flare_id) {
                        // Try to get location from flare data if available
                        $('#flare-location').text('Unknown');
                    } else {
                        $('#flare-location').text('Unknown');
                    }
                }

                // Initialize map
                window.initLocationMap(predictedImpactLocation.latitude, predictedImpactLocation.longitude, pred.location_name);

                $('#prediction-details-row').show();
                $('#impact-time-probability-row').show();
                
                // Prevent auto-refresh by clearing the countdown intervals if viewing a saved prediction
                if (window.countdownInterval) {
                    clearInterval(window.countdownInterval);
                    window.countdownInterval = null;
                }
                if (window.countdownUpdateInterval) {
                    clearInterval(window.countdownUpdateInterval);
                    window.countdownUpdateInterval = null;
                }
                
                // Set a flag to prevent auto-refresh
                window.viewingSavedPrediction = true;

                // Update button states
                $('.prediction-date-btn').removeClass('btn-primary').addClass('btn-outline-secondary');
                $(`.prediction-date-btn[data-prediction-id="${predictionId}"]`).removeClass('btn-outline-secondary').addClass('btn-primary');

                return result;
            }
        } catch (error) {
            console.error('Failed to load prediction:', error);
        }
        return null;
    };

        // Setup prediction control handlers
    window.setupPredictionControls = function() {
        // Date button clicks
        $(document).off('click', '.prediction-date-btn').on('click', '.prediction-date-btn', function() {
            const predictionId = $(this).data('prediction-id');
            if (predictionId) {
                window.loadPrediction(predictionId);
            }
        });

        // View past predictions button
        $('#btn-view-past-predictions').off('click').on('click', function() {
            window.showPastPredictionsModal();
        });

        // Auto-generate predictions for past week on first load (only once)
        if (!window.pastPredictionsGenerated) {
            window.pastPredictionsGenerated = true;
            setTimeout(() => {
                window.generatePredictionsForPastWeek().then(() => {
                    window.loadSavedPredictions();
                }).catch(() => {
                    console.error('Failed to auto-generate past predictions:', err);
                });
            }, 5000); // Wait 5 seconds after page load
        }
        
        // Periodically regenerate predictions for recent flares (every hour)
        if (!window.predictionUpdateInterval) {
            window.predictionUpdateInterval = setInterval(() => {
                window.generatePredictionsForPastWeek().then(() => {
                    window.loadSavedPredictions();
                }).catch((err) => {
                    console.error('Failed to update predictions:', err);
                });
            }, 60 * 60 * 1000); // Every hour
        }

        // Check accuracy button
        $('#btn-check-accuracy').off('click').on('click', function() {
            // Get prediction ID from active button or current prediction
            const activeBtn = $('.prediction-date-btn.btn-primary');
            const predictionId = activeBtn.length ? activeBtn.data('prediction-id') : null;
            if (predictionId) {
                window.checkPredictionAccuracy(predictionId);
            } else {
                // Try without ID - function will try to find it
                window.checkPredictionAccuracy();
            }
        });
    };

    // Generate predictions for all flares from the past week
    window.generatePredictionsForPastWeek = async function() {
        try {
            const now = new Date();
            const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            
            // Load solar events from past week - don't filter by event_type in API call
            // Format dates properly for MySQL (YYYY-MM-DD HH:MM:SS) using UTC to avoid timezone issues
            const formatDateForAPI = (date) => {
                // Use UTC methods to avoid timezone offset issues
                const year = date.getUTCFullYear();
                const month = String(date.getUTCMonth() + 1).padStart(2, '0');
                const day = String(date.getUTCDate()).padStart(2, '0');
                const hours = String(date.getUTCHours()).padStart(2, '0');
                const minutes = String(date.getUTCMinutes()).padStart(2, '0');
                const seconds = String(date.getUTCSeconds()).padStart(2, '0');
                return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
            };
            
            // Format start as beginning of day, end as end of day in UTC
            // Use the date part only and add time components
            const startDateStr = formatDateForAPI(oneWeekAgo).substring(0, 10) + ' 00:00:00';
            // For end date, use today's date and set to end of day
            const todayStr = formatDateForAPI(now).substring(0, 10);
            const endDateStr = todayStr + ' 23:59:59';
            
            const response = await $.ajax({
                url: 'api/get_solar_events.php',
                method: 'GET',
                data: {
                    start_date: startDateStr,
                    end_date: endDateStr,
                    limit: 200
                }
            });

            const result = typeof response === 'string' ? JSON.parse(response) : response;
            
            // Check if result has data directly or in a nested structure
            let solarEvents = [];
            if (result.success && result.data) {
                // API returns { success: true, data: { solar_events: [...], ... } }
                if (result.data.solar_events && Array.isArray(result.data.solar_events)) {
                solarEvents = result.data.solar_events;
                } else if (Array.isArray(result.data)) {
                    solarEvents = result.data;
                }
            } else if (result.solar_events && Array.isArray(result.solar_events)) {
                solarEvents = result.solar_events;
            } else if (Array.isArray(result)) {
                solarEvents = result;
            }
            
            // Filter for flares - check multiple possible event_type values
            const flares = solarEvents.filter(se => {
                const eventType = se.event_type || se.type || se.event_category || '';
                const hasIntensity = se.intensity && se.intensity.trim() !== '';
                const isFlare = eventType === 'solar_flare' || 
                               eventType === 'flare' || 
                               eventType.toLowerCase().includes('flare') ||
                               (hasIntensity && (eventType === '' || !eventType));
                return isFlare && hasIntensity;
            }).sort((a, b) => {
                const dateA = a.peak_time ? new Date(a.peak_time) : new Date(0);
                const dateB = b.peak_time ? new Date(b.peak_time) : new Date(0);
                return dateB - dateA;
            });

            // Load space weather for speed calculations
            const swResponse = await $.ajax({
                url: 'api/get_space_weather.php',
                method: 'GET',
                data: { limit: 100 }
            });
            const swResult = typeof swResponse === 'string' ? JSON.parse(swResponse) : swResponse;
            const spaceWeather = swResult.success ? swResult.data : [];

            if (flares.length === 0) {
                return 0;
            }

            let savedCount = 0;

            // Generate predictions for each flare
            for (let i = 0; i < flares.length; i++) {
                const flare = flares[i];
                const flareTime = flare.peak_time ? new Date(flare.peak_time) : null;
                if (!flareTime || isNaN(flareTime.getTime())) continue;

                // Calculate predicted impact time
                let windSpeed = null;
                const flareTimestamp = flareTime.getTime();
                
                // Find closest space weather data
                let closestSW = null;
                let minTimeDiff = Infinity;
                spaceWeather.forEach(sw => {
                    if (sw.timestamp && sw.solar_wind_speed) {
                        const swTime = new Date(sw.timestamp).getTime();
                        const timeDiff = Math.abs(swTime - flareTimestamp);
                        if (timeDiff < 24 * 60 * 60 * 1000 && timeDiff < minTimeDiff) {
                            minTimeDiff = timeDiff;
                            closestSW = sw;
                        }
                    }
                });
                
                if (closestSW && closestSW.solar_wind_speed) {
                    windSpeed = parseFloat(closestSW.solar_wind_speed);
                }

                const defaultSpeed = 500;
                const speedCandidate = windSpeed && !isNaN(windSpeed) && windSpeed > 0 ? windSpeed : defaultSpeed;
                const cappedSpeed = Math.min(Math.max(speedCandidate, MIN_CME_SPEED_KM_S), MAX_CME_SPEED_KM_S);
                
                const travelTimeSeconds = ASTRONOMICAL_UNIT_KM / cappedSpeed;
                const travelTimeHours = travelTimeSeconds / 3600;
                const minHours = 24;
                const maxHours = 120;
                const clampedTravelTime = Math.max(minHours, Math.min(maxHours, travelTimeHours));
                
                const predictedTime = new Date(flareTime.getTime() + (clampedTravelTime * 60 * 60 * 1000));
                
                // Calculate location
                const subsolarPoint = window.calculateSubsolarPoint(predictedTime);
                
                // Calculate probability
                const intensity = flare.intensity || '';
                const intensityValue = parseFloat(intensity.replace(/[^0-9.]/g, '')) || 0;
                const flareClass = intensity.charAt(0).toUpperCase();
                let probability = 30;
                if (flareClass === 'X') probability = 80;
                else if (flareClass === 'M') probability = 60;
                else if (flareClass === 'C') probability = 40;
                probability = Math.min(95, probability + (intensityValue * 5));

                // Get location name
                let locationName = getLocationName(subsolarPoint.latitude, subsolarPoint.longitude);
                if (!locationName) {
                    locationName = formatLocation(subsolarPoint.latitude, subsolarPoint.longitude);
                }

                // Calculate predicted magnitude
                const predictedMagnitude = predictEarthquakeMagnitude(flare, null);

                // Save prediction (for both past and future)
                const predictionData = {
                    predicted_impact_time: predictedTime.toISOString(),
                    predicted_latitude: subsolarPoint.latitude,
                    predicted_longitude: subsolarPoint.longitude,
                    location_name: locationName,
                    predicted_magnitude: predictedMagnitude,
                    probability: probability,
                    flare_id: flare.id || null,
                    flare_intensity: intensity || null,
                    flare_class: flareClass || null,
                    flare_peak_time: flare.peak_time || null,
                    flare_location: flare.location || null,
                    cme_speed_km_s: cappedSpeed,
                    travel_time_hours: clampedTravelTime,
                    base_probability: probability - (intensityValue * 5),
                    intensity_bonus: intensityValue * 5,
                    prediction_type: 'flare_based'
                };

                try {
                    const saveResponse = await $.ajax({
                        url: 'api/save_impact_prediction.php',
                        method: 'POST',
                        contentType: 'application/json',
                        data: JSON.stringify(predictionData),
                        dataType: 'json'
                    });
                    
                    const saveResult = typeof saveResponse === 'string' ? JSON.parse(saveResponse) : saveResponse;
                    if (saveResult && saveResult.success) {
                        savedCount++;
                    }
                } catch (error) {
                    // Silently fail for individual predictions to avoid console spam
                }
            }
            return savedCount;
        } catch (error) {
            console.error('Failed to generate predictions:', error);
            throw error;
        }
    };

    // Generate predictions for multiple upcoming flares
    window.generateMultiplePredictions = async function(solarEventsData, spaceWeather) {
        const solarEvents = solarEventsData.solar_events || [];
        const now = new Date();
        const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
        
        // Find all significant flares - check multiple possible event_type values
        const recentFlares = solarEvents
            .filter(se => {
                const eventType = se.event_type || se.type || se.event_category || '';
                const hasIntensity = se.intensity && se.intensity.trim() !== '';
                const isFlare = eventType === 'solar_flare' || 
                               eventType === 'flare' || 
                               eventType.toLowerCase().includes('flare') ||
                               (hasIntensity && (eventType === '' || !eventType));
                return isFlare && hasIntensity;
            })
            .sort((a, b) => {
                const dateA = a.peak_time ? new Date(a.peak_time) : new Date(0);
                const dateB = b.peak_time ? new Date(b.peak_time) : new Date(0);
                return dateB - dateA;
            });

        const predictions = [];

        for (const flare of recentFlares.slice(0, 10)) { // Limit to 10 most recent
            const flareTime = flare.peak_time ? new Date(flare.peak_time) : null;
            if (!flareTime || isNaN(flareTime.getTime())) continue;

            // Calculate travel time
            let windSpeed = null;
            const flareTimestamp = flareTime.getTime();
            
            let closestSW = null;
            let minTimeDiff = Infinity;
            if (spaceWeather && Array.isArray(spaceWeather)) {
                spaceWeather.forEach(sw => {
                    if (sw.timestamp && sw.solar_wind_speed) {
                        const swTime = new Date(sw.timestamp).getTime();
                        const timeDiff = Math.abs(swTime - flareTimestamp);
                        if (timeDiff < 24 * 60 * 60 * 1000 && timeDiff < minTimeDiff) {
                            minTimeDiff = timeDiff;
                            closestSW = sw;
                        }
                    }
                });
            }
            
            if (closestSW && closestSW.solar_wind_speed) {
                windSpeed = parseFloat(closestSW.solar_wind_speed);
            }

            const defaultSpeed = 500;
            const speedCandidate = windSpeed && !isNaN(windSpeed) && windSpeed > 0 ? windSpeed : defaultSpeed;
            const cappedSpeed = Math.min(Math.max(speedCandidate, MIN_CME_SPEED_KM_S), MAX_CME_SPEED_KM_S);
            
            const travelTimeSeconds = ASTRONOMICAL_UNIT_KM / cappedSpeed;
            const travelTimeHours = travelTimeSeconds / 3600;
            const minHours = 24;
            const maxHours = 120;
            const clampedTravelTime = Math.max(minHours, Math.min(maxHours, travelTimeHours));
            
            const predictedTime = new Date(flareTime.getTime() + (clampedTravelTime * 60 * 60 * 1000));
            
            // Include if predicted time is in the future and within 7 days, OR if it's in the past (for historical tracking)
            const isUpcoming = predictedTime > now && predictedTime <= sevenDaysFromNow;
            const isPast = predictedTime <= now; // Include past predictions too for accuracy tracking
            
            if (isUpcoming || isPast) {
                const subsolarPoint = window.calculateSubsolarPoint(predictedTime);
                
                const intensity = flare.intensity || '';
                const intensityValue = parseFloat(intensity.replace(/[^0-9.]/g, '')) || 0;
                const flareClass = intensity.charAt(0).toUpperCase();
                let probability = 30;
                if (flareClass === 'X') probability = 80;
                else if (flareClass === 'M') probability = 60;
                else if (flareClass === 'C') probability = 40;
                probability = Math.min(95, probability + (intensityValue * 5));

                predictions.push({
                    flare: flare,
                    predictedTime: predictedTime,
                    location: subsolarPoint,
                    probability: probability,
                    intensity: intensity,
                    flareClass: flareClass,
                    intensityValue: intensityValue
                });
            }
        }
        
        // Save all predictions (process in sequence to avoid overwhelming the server)
        let savedCount = 0;
        const savePromises = predictions.map((pred, index) => {
            return new Promise((resolve) => {
                let locationName = getLocationName(pred.location.latitude, pred.location.longitude);
                if (!locationName) {
                    locationName = formatLocation(pred.location.latitude, pred.location.longitude);
                }

                // Calculate predicted magnitude
                const predictedMagnitude = predictEarthquakeMagnitude(pred.flare, null);

                const predictionData = {
                    predicted_impact_time: pred.predictedTime.toISOString(),
                    predicted_latitude: pred.location.latitude,
                    predicted_longitude: pred.location.longitude,
                    location_name: locationName,
                    predicted_magnitude: predictedMagnitude,
                    probability: pred.probability,
                    flare_id: pred.flare.id || null,
                    flare_intensity: pred.intensity || null,
                    flare_class: pred.flareClass || null,
                    flare_peak_time: pred.flare.peak_time || null,
                    flare_location: pred.flare.location || null,
                    prediction_type: 'flare_based'
                };

                $.ajax({
                    url: 'api/save_impact_prediction.php',
                    method: 'POST',
                    contentType: 'application/json',
                    data: JSON.stringify(predictionData),
                    dataType: 'json'
                }).then((response) => {
                    const result = typeof response === 'string' ? JSON.parse(response) : response;
                    if (result && result.success) {
                        savedCount++;
                    }
                    resolve(result && result.success);
                }).catch(error => {
                    resolve(false);
                });
            });
        });

        await Promise.all(savePromises);
        return predictions;
    };

    // Helper: Convert degrees to radians
    function deg2rad(deg) {
        return deg * (Math.PI / 180);
    }

    // Show past predictions modal
    window.showPastPredictionsModal = async function() {
        // Show modal instantly with loading state
        let modalHtml = `
            <div class="modal fade" id="pastPredictionsModal" tabindex="-1">
                <div class="modal-dialog modal-xl">
                    <div class="modal-content">
                        <div class="modal-header" style="background-color: var(--primary-color, #0d6efd); color: white;">
                            <h5 class="modal-title" style="color: white;"><i class="fas fa-history"></i> Past Impact Predictions</h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <div class="text-center py-5">
                                <div class="spinner-border text-primary" role="status">
                                    <span class="visually-hidden">Loading...</span>
                                </div>
                                <p class="mt-3 text-muted">Loading predictions...</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        // Remove existing modal if any
        $('#pastPredictionsModal').remove();
        $('body').append(modalHtml);
        $('#pastPredictionsModal').modal('show');
        
        try {
            // Auto-link earthquakes in background (don't wait for it)
            $.ajax({
                url: 'api/auto_link_predictions.php',
                method: 'POST',
                contentType: 'application/json',
                timeout: 30000,
                error: function(xhr, status, error) {
                    // Silently fail - background operation
                }
            }).then(linkResponse => {
                const linkResult = typeof linkResponse === 'string' ? JSON.parse(linkResponse) : linkResponse;
                if (linkResult.success) {
                    console.log('Auto-linked earthquakes:', linkResult.message);
                }
            }).catch(() => {
                // Silently fail
            });
            
            // Load predictions with updated earthquake links
            const response = await $.ajax({
                url: 'api/get_impact_predictions.php',
                method: 'GET',
                data: { limit: 50, include_past: 1 }
            });

            const result = typeof response === 'string' ? JSON.parse(response) : response;
            if (result.success && result.data) {
                // Filter out invalid predictions (NaN coordinates or missing data)
                const validPredictions = result.data.filter(pred => {
                    const lat = parseFloat(pred.predicted_latitude);
                    const lon = parseFloat(pred.predicted_longitude);
                    return !isNaN(lat) && !isNaN(lon) && isFinite(lat) && isFinite(lon) && 
                           pred.id && pred.predicted_impact_time;
                });
                
                // Use earthquake count and accuracy from API (already calculated)
                const predictionsWithAccuracy = validPredictions.map(pred => {
                    return {
                        ...pred,
                        earthquake_count: parseInt(pred.earthquake_count) || 0,
                        earthquake_count_within_range: parseInt(pred.earthquake_count_within_range) || 0,
                        accuracy_score: pred.accuracy_score !== undefined && pred.accuracy_score !== null ? parseInt(pred.accuracy_score) : null
                    };
                });
                
                // Sort predictions by date descending (most recent first)
                predictionsWithAccuracy.sort((a, b) => {
                    const dateA = new Date(a.predicted_impact_time);
                    const dateB = new Date(b.predicted_impact_time);
                    return dateB - dateA; // Descending order
                });
                
                // Reverse geocode all locations in parallel with timeout
                const predictionsWithLocations = await Promise.all(predictionsWithAccuracy.map(async (pred) => {
                    let location = pred.location_name;
                    
                    // If no location_name, try reverse geocoding
                    if (!location && pred.predicted_latitude && pred.predicted_longitude) {
                        const lat = parseFloat(pred.predicted_latitude);
                        const lon = parseFloat(pred.predicted_longitude);
                        
                        // First try approximate location name (fast, no API call)
                        location = getLocationName(lat, lon);
                        
                        // If approximate name not available, try reverse geocoding with timeout
                        if (!location) {
                            try {
                                const geocodePromise = window.reverseGeocode(lat, lon);
                                const timeoutPromise = new Promise((_, reject) => 
                                    setTimeout(() => reject(new Error('Timeout')), 3000)
                                );
                                location = await Promise.race([geocodePromise, timeoutPromise]);
                            } catch (error) {
                                // Silently fail - will use fallback
                            }
                        }
                        
                        // If still no location, check if it's ocean/remote and use descriptive name
                        if (!location) {
                            // Check if coordinates are in ocean areas
                            const absLat = Math.abs(lat);
                            const absLon = Math.abs(lon);
                            
                            // Ocean areas - provide descriptive names
                            if (absLat < 30) {
                                if (lon > -30 && lon < 30) location = 'Equatorial Atlantic/Africa';
                                else if (lon > 30 && lon < 90) location = 'Equatorial Indian Ocean';
                                else if (lon > 90 && lon < 150) location = 'Equatorial Pacific/Asia';
                                else if (lon > 150 || lon < -150) location = 'Equatorial Pacific';
                                else if (lon > -150 && lon < -30) location = 'Equatorial Pacific/Americas';
                            } else if (lat > 0) {
                                if (lon > -10 && lon < 50) location = 'Northern Atlantic/Europe';
                                else if (lon > 50 && lon < 150) location = 'Northern Pacific/Asia';
                                else if (lon > -150 && lon < -50) location = 'Northern Pacific/Americas';
                            } else {
                                if (lon > 100 && lon < 180) location = 'Southern Pacific/Australia';
                                else if (lon > -80 && lon < -30) location = 'Southern Atlantic/South America';
                                else if (lon > -30 && lon < 50) location = 'Southern Atlantic/Africa';
                                else location = 'Southern Ocean';
                            }
                        }
                        
                        // Final fallback to formatted coordinates if still no location
                        if (!location) {
                            location = formatLocation(lat, lon);
                        }
                    } else if (!location) {
                        // No coordinates available
                        location = 'Unknown';
                    }
                    
                    return {
                        ...pred,
                        displayLocation: location
                    };
                }));
                
                // Update modal body with loaded data
                const modalBody = $('#pastPredictionsModal .modal-body');
                modalBody.html(`
                                    <div class="table-responsive">
                                        <table class="table table-hover">
                                            <thead>
                                                <tr>
                                                    <th>Date</th>
                                                    <th>Location</th>
                                                    <th>Predicted Magnitude</th>
                                                    <th>Probability</th>
                                                    <th>Flare</th>
                                                    <th>Earthquakes</th>
                                                    <th>Accuracy</th>
                                                    <th>Status</th>
                                                    <th>Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                `;

                predictionsWithLocations.forEach(pred => {
                    const predDate = new Date(pred.predicted_impact_time);
                    const now = new Date();
                    const isPast = predDate < now;
                    const location = pred.displayLocation || 'Unknown';
                    
                    // Format magnitude with color coding
                    let magnitudeHtml = '-';
                    if (pred.predicted_magnitude) {
                        const mag = parseFloat(pred.predicted_magnitude);
                        let magColor = '#17a2b8'; // blue/cyan for low (< 5.0)
                        if (mag >= 7.0) magColor = '#dc3545'; // red for high (>= 7.0)
                        else if (mag >= 6.0) magColor = '#fd7e14'; // orange for M6.0-6.9
                        else if (mag >= 5.0) magColor = '#ffc107'; // yellow for M5.0-5.9
                        else magColor = '#28a745'; // green for < 5.0
                        
                        magnitudeHtml = `<span style="color: ${magColor}; font-weight: bold;">M${mag.toFixed(1)}</span>`;
                    }
                    
                    // Format probability with color coding
                    let probabilityHtml = '-';
                    if (pred.probability) {
                        const prob = parseFloat(pred.probability) || 0;
                        let probColor = '#dc3545'; // red for low
                        if (prob >= 70) probColor = '#28a745'; // green for high (>= 70%)
                        else if (prob >= 40) probColor = '#ffc107'; // yellow for medium (40-69%)
                        
                        probabilityHtml = `<span style="color: ${probColor}; font-weight: bold;">${prob.toFixed(0)}%</span>`;
                    }
                    
                    // Format accuracy score with color
                    let accuracyHtml = '-';
                    if (pred.accuracy_score !== undefined && pred.accuracy_score !== null && pred.accuracy_score > 0) {
                        let accuracyColor = '#dc3545'; // red
                        if (pred.accuracy_score >= 70) accuracyColor = '#28a745'; // green
                        else if (pred.accuracy_score >= 40) accuracyColor = '#ffc107'; // yellow
                        
                        accuracyHtml = `<span style="color: ${accuracyColor}; font-weight: bold;">${pred.accuracy_score}%</span>`;
                    }
                    
                    // Format earthquake count
                    const eqCount = parseInt(pred.earthquake_count) || 0;
                    const eqCountHtml = eqCount > 0 ? `<span style="font-weight: bold;">${eqCount}</span>` : '-';
                    
                    tableHtml += `
                        <tr class="${isPast ? 'table-secondary' : ''}">
                            <td>${predDate.toLocaleString()}</td>
                            <td>${location}</td>
                            <td>${magnitudeHtml}</td>
                            <td>${probabilityHtml}</td>
                            <td>${pred.flare_intensity || pred.flare_class || '-'}</td>
                            <td>${eqCountHtml}</td>
                            <td>${accuracyHtml}</td>
                            <td><span class="badge ${isPast ? 'bg-secondary' : 'bg-primary'}">${isPast ? 'Past' : 'Upcoming'}</span></td>
                            <td>
                                <button class="btn btn-sm btn-outline-primary view-prediction-btn" data-id="${pred.id}">
                                    <i class="fas fa-eye"></i> View
                                </button>
                                ${isPast ? `<button class="btn btn-sm btn-outline-info check-accuracy-btn" data-id="${pred.id}">
                                    <i class="fas fa-chart-line"></i> Accuracy
                                </button>` : ''}
                            </td>
                        </tr>
                    `;
                });

                tableHtml += `
                                            </tbody>
                                        </table>
                                    </div>
                `;

                // Update modal body with loaded data
                modalBody.html(tableHtml);

                // Setup button handlers
                $('.view-prediction-btn').on('click', function() {
                    const id = $(this).data('id');
                    // Hide modal and remove backdrop
                    $('#pastPredictionsModal').modal('hide');
                    // Remove backdrop manually if it wasn't removed
                    setTimeout(() => {
                        $('.modal-backdrop').remove();
                        $('body').removeClass('modal-open');
                        $('body').css('padding-right', '');
                        window.loadPrediction(id);
                    }, 300); // Wait for modal hide animation
                });

                $('.check-accuracy-btn').on('click', function() {
                    const id = $(this).data('id');
                    window.checkPredictionAccuracy(id);
                });

                // Show modal
                $('#pastPredictionsModal').modal('show');
            }
        } catch (error) {
            console.error('Failed to load past predictions:', error);
        }
    };

    // Check prediction accuracy by finding earthquakes within range
    window.checkPredictionAccuracy = async function(predictionId = null) {
        if (!predictionId) {
            // Try to get from stored current prediction ID
            if (window.currentPredictionId) {
                predictionId = window.currentPredictionId;
            } else {
                // Fallback: Find current prediction ID from active button
                const activeBtn = $('.prediction-date-btn.btn-primary');
                if (activeBtn.length) {
                    predictionId = activeBtn.data('prediction-id');
                }
            }
        }

        if (!predictionId) {
            console.warn('No prediction selected for accuracy check');
            return;
        }

        // Show modal instantly with loading state
        let loadingModalHtml = `
            <div class="modal fade" id="accuracyModal" tabindex="-1">
                <div class="modal-dialog modal-lg">
                    <div class="modal-content">
                        <div class="modal-header" style="background-color: var(--primary-color, #0d6efd); color: white;">
                            <h5 class="modal-title" style="color: white;"><i class="fas fa-chart-line"></i> Prediction Accuracy</h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <div class="text-center py-5">
                                <div class="spinner-border text-primary" role="status">
                                    <span class="visually-hidden">Loading...</span>
                                </div>
                                <p class="mt-3 text-muted">Calculating accuracy...</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        $('#accuracyModal').remove();
        $('body').append(loadingModalHtml);
        $('#accuracyModal').modal('show');

        try {
            // Get prediction details with earthquakes
            const response = await $.ajax({
                url: 'api/get_impact_predictions.php',
                method: 'GET',
                data: { id: predictionId }
            });

            const result = typeof response === 'string' ? JSON.parse(response) : response;
            if (result.success && result.data) {
                const pred = result.data;
                const earthquakes = result.earthquakes || [];

                // Check for earthquakes within 24 hours and 500km
                const predTime = new Date(pred.predicted_impact_time);
                const timeWindowStart = new Date(predTime.getTime() - 24 * 60 * 60 * 1000);
                const timeWindowEnd = new Date(predTime.getTime() + 24 * 60 * 60 * 1000);

                // Get all earthquakes in the time window
                const eqResponse = await $.ajax({
                    url: 'api/get_earthquakes.php',
                    method: 'GET',
                    data: {
                        start_date: timeWindowStart.toISOString().split('T')[0],
                        end_date: timeWindowEnd.toISOString().split('T')[0],
                        limit: 100
                    }
                });

                const eqResult = typeof eqResponse === 'string' ? JSON.parse(eqResponse) : eqResponse;
                let nearbyEarthquakes = [];

                if (eqResult.success && eqResult.data) {
                    eqResult.data.forEach(eq => {
                        if (eq.latitude && eq.longitude) {
                            // Calculate distance
                            const lat1 = deg2rad(parseFloat(pred.predicted_latitude));
                            const lat2 = deg2rad(parseFloat(eq.latitude));
                            const lon1 = deg2rad(parseFloat(pred.predicted_longitude));
                            const lon2 = deg2rad(parseFloat(eq.longitude));
                            
                            const dLat = lat2 - lat1;
                            const dLon = lon2 - lon1;
                            
                            const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                                     Math.cos(lat1) * Math.cos(lat2) *
                                     Math.sin(dLon / 2) * Math.sin(dLon / 2);
                            const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                            const distanceKm = 6371 * c;

                            if (distanceKm <= 500) {
                                const eqTime = new Date(eq.event_time);
                                const timeDiffHours = (eqTime - predTime) / (1000 * 60 * 60);
                                
                                nearbyEarthquakes.push({
                                    ...eq,
                                    distance_km: distanceKm,
                                    time_diff_hours: timeDiffHours
                                });
                            }
                        }
                    });
                }

                // Auto-link nearby earthquakes to prediction
                nearbyEarthquakes.forEach(eq => {
                    $.ajax({
                        url: 'api/link_prediction_earthquake.php',
                        method: 'POST',
                        contentType: 'application/json',
                        data: JSON.stringify({
                            prediction_id: predictionId,
                            earthquake_id: eq.id,
                            distance_km: eq.distance_km,
                            time_diff_hours: eq.time_diff_hours
                        }),
                        error: function(err) {
                            console.warn('Failed to link earthquake:', err);
                        }
                    });
                });

                // Show accuracy modal
                window.showAccuracyModal(pred, nearbyEarthquakes, earthquakes);
            }
        } catch (error) {
            console.error('Failed to check accuracy:', error);
        }
    };

    // Show accuracy modal
    window.showAccuracyModal = function(prediction, nearbyEarthquakes, linkedEarthquakes) {
        const predDate = new Date(prediction.predicted_impact_time);
        
        // Calculate accuracy score
        let accuracyScore = 0;
        let closestDistance = Infinity;
        let closestTimeDiff = Infinity;
        
        const allEarthquakes = [...nearbyEarthquakes, ...(linkedEarthquakes || [])];
        const uniqueEarthquakes = Array.from(new Map(allEarthquakes.map(eq => [eq.id, eq])).values());
        
        if (uniqueEarthquakes.length > 0) {
            uniqueEarthquakes.forEach(eq => {
                const distance = eq.distance_km || Infinity;
                const timeDiff = Math.abs(eq.time_diff_hours || Infinity);
                if (distance < closestDistance) closestDistance = distance;
                if (timeDiff < closestTimeDiff) closestTimeDiff = timeDiff;
            });
            
            // Distance score: 0-50 points (500km = 0, 0km = 50)
            // Time score: 0-50 points (24h = 0, 0h = 50)
            const distanceScore = Math.max(0, 50 * (1 - closestDistance / 500));
            const timeScore = Math.max(0, 50 * (1 - closestTimeDiff / 24));
            accuracyScore = Math.round(distanceScore + timeScore);
        }
        
        let accuracyColor = '#dc3545'; // red
        if (accuracyScore >= 70) accuracyColor = '#28a745'; // green
        else if (accuracyScore >= 40) accuracyColor = '#ffc107'; // yellow
        
        // Build modal body content
        let modalBodyHtml = `
                            <div class="mb-3">
                                <strong>Prediction Date:</strong> ${predDate.toLocaleString()}<br>
                                <strong>Location:</strong> ${prediction.location_name || formatLocation(prediction.predicted_latitude, prediction.predicted_longitude)}<br>
                                <strong>Predicted Magnitude:</strong> ${prediction.predicted_magnitude ? `M${parseFloat(prediction.predicted_magnitude).toFixed(1)}` : 'N/A'}<br>
                                <strong>Probability:</strong> ${prediction.probability ? (parseFloat(prediction.probability) || 0).toFixed(0) + '%' : 'N/A'}<br>
                                <strong>Accuracy Score:</strong> <span style="color: ${accuracyColor}; font-weight: bold; font-size: 1.1em;">${accuracyScore}%</span>
                            </div>
                            
                            <h6>Nearby Earthquakes (within 500km, ±24 hours)</h6>
                            <div class="table-responsive">
                                <table class="table table-sm">
                                    <thead>
                                        <tr>
                                            <th>Time</th>
                                            <th>Magnitude</th>
                                            <th>Location</th>
                                            <th>Distance</th>
                                            <th>Time Diff</th>
                                        </tr>
                                    </thead>
                                    <tbody>
        `;

        if (uniqueEarthquakes.length === 0) {
            modalBodyHtml += '<tr><td colspan="5" class="text-center text-muted">No earthquakes found within range</td></tr>';
        } else {
            uniqueEarthquakes.forEach(eq => {
                const eqDate = new Date(eq.event_time);
                const distance = parseFloat(eq.distance_km) || 0;
                const timeDiff = parseFloat(eq.time_diff_hours) || 0;
                const isMatch = distance <= 500 && Math.abs(timeDiff) <= 24;
                
                modalBodyHtml += `
                    <tr class="${isMatch ? 'table-success' : ''}">
                        <td>${eqDate.toLocaleString()}</td>
                        <td><strong>M${eq.magnitude || 'N/A'}</strong></td>
                        <td>${eq.place || eq.location_description || 'Unknown'}</td>
                        <td>${distance.toFixed(1)} km</td>
                        <td>${timeDiff >= 0 ? '+' : ''}${timeDiff.toFixed(1)}h</td>
                    </tr>
                `;
            });
        }

        modalBodyHtml += `
                                    </tbody>
                                </table>
                            </div>
                            <div class="alert alert-info mt-3">
                                <strong>Accuracy Criteria:</strong> Earthquakes within 500km and ±24 hours are considered matches.
                            </div>
        `;

        // Update existing modal body instead of recreating
        const existingModal = $('#accuracyModal');
        if (existingModal.length) {
            existingModal.find('.modal-body').html(modalBodyHtml);
        } else {
            // Create new modal if it doesn't exist
            let fullModalHtml = `
                <div class="modal fade" id="accuracyModal" tabindex="-1">
                    <div class="modal-dialog modal-lg">
                        <div class="modal-content">
                            <div class="modal-header" style="background-color: var(--primary-color, #0d6efd); color: white;">
                                <h5 class="modal-title" style="color: white;"><i class="fas fa-chart-line"></i> Prediction Accuracy</h5>
                                <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                            </div>
                            <div class="modal-body">
                                ${modalBodyHtml}
                            </div>
                        </div>
                    </div>
                </div>
            `;
            $('#accuracyModal').remove();
            $('body').append(fullModalHtml);
            $('#accuracyModal').modal('show');
        }
    };

    // Helper: Convert degrees to radians
    function deg2rad(deg) {
        return deg * (Math.PI / 180);
    }
})();