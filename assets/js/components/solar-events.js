/**
 * Solar Events Component
 * Handles solar event data loading, rendering, filtering, and modal display
 */
(function() {
    'use strict';
    
    // State variables - these need to be accessible from dashboard.js
    // We'll expose them to window for compatibility
    const SOLAR_EVENT_TYPE_LABELS = {
        flare: 'Flares',
        space_weather: 'Space Weather',
        cme: 'CMEs',
        geomagnetic: 'Geomagnetic',
        radiation: 'Radiation Storms',
        proton: 'Proton Events'
    };
    
    let solarEventFilters = new Set(['flare', 'cme', 'geomagnetic']);
    let solarEventFiltersInitialized = false;
    let lastSolarEventsData = null;
    const requestedSolarImageTimes = new Set();
    let solarEventsReloadScheduled = false;
    
    // Expose requestedSolarImageTimes to window for compatibility with renderSolarImages
    window.requestedSolarImageTimes = requestedSolarImageTimes;
    
    // Helper function to generate Cruiser URL
    function generateCruiserURL(timestamp) {
        if (!timestamp) return null;
        
        const date = new Date(timestamp);
        if (isNaN(date.getTime())) return null;
        
        const startTime = new Date(date.getTime() - 30 * 60 * 1000); // 30 min before
        const endTime = new Date(date.getTime() + 30 * 60 * 1000); // 30 min after
        
        return `https://cruiser.lmsal.com/?catalogName=SDO+Recent&subCatalogName=quarter_res&startTime=${startTime.toISOString()}&endTime=${endTime.toISOString()}&channel=171%3AAIA&channel=CONT%3AHMI`;
    }
    window.generateCruiserURL = generateCruiserURL;
    
    // Schedule reload of solar events (debounced)
    function scheduleSolarEventsReload(delay = 1500) {
        if (solarEventsReloadScheduled) return;
        solarEventsReloadScheduled = true;
        setTimeout(() => {
            solarEventsReloadScheduled = false;
            window.loadSolarEvents();
        }, delay);
    }
    window.scheduleSolarEventsReload = scheduleSolarEventsReload;
    
    // Store abort controllers for fetch requests
    const fetchAbortControllers = new Map();
    
    // Fetch solar image at a specific time
    async function fetchSolarImageAtTime(timestamp) {
        if (!timestamp) return null;
        
        // Cancel any existing request for this timestamp
        const existingController = fetchAbortControllers.get(timestamp);
        if (existingController) {
            existingController.abort();
        }
        
        // Create new abort controller
        const abortController = new AbortController();
        fetchAbortControllers.set(timestamp, abortController);
        
        try {
            const date = new Date(timestamp);
            if (isNaN(date.getTime())) {
                fetchAbortControllers.delete(timestamp);
                return null;
            }
            
            const isoString = date.toISOString();
            
            // Use our backend API to fetch the image (bypasses CORS)
            const response = await fetch(`api/get_solar_image.php?timestamp=${encodeURIComponent(isoString)}&channel=171`, {
                signal: abortController.signal,
                timeout: 10000 // 10 second timeout
            });
            
            if (response.ok) {
                const raw = await response.text();
                let data;
                try {
                    data = JSON.parse(raw);
                } catch (parseError) {
                    console.warn('Invalid JSON from solar image endpoint:', parseError, raw);
                    fetchAbortControllers.delete(timestamp);
                    return null;
                }
                if (data.success && data.image_url) {
                    // If it's a proxy URL, use it directly (proxy will handle conversion)
                    if (data.image_url.includes('proxy_solar_image.php')) {
                        fetchAbortControllers.delete(timestamp);
                        return data.image_url; // Proxy URL - will serve PNG if conversion works
                    }
                    fetchAbortControllers.delete(timestamp);
                    return data.image_url; // Cached local path or remote URL
                } else if (data.fallback_url) {
                    fetchAbortControllers.delete(timestamp);
                    return data.fallback_url;
                }
            }
            
            fetchAbortControllers.delete(timestamp);
            return null;
        } catch (error) {
            // Don't log aborted requests as errors
            if (error.name !== 'AbortError') {
                console.warn('Failed to fetch solar image:', error);
            }
            fetchAbortControllers.delete(timestamp);
            return null;
        }
    }
    window.fetchSolarImageAtTime = fetchSolarImageAtTime;
    
    function solarThumbUrl(img) {
        if (!img) return '';
        const resolved = img.resolved_image_url || '';
        if (/^https?:\/\//i.test(resolved)) return resolved;
        const direct = img.image_url || '';
        if (/^https?:\/\//i.test(direct)) return direct;
        const preferred = window.getPreferredSolarImageUrl ? window.getPreferredSolarImageUrl(img) : '';
        if (!preferred) return '';
        const local = preferred.startsWith('/assets/images/solar/') || preferred.startsWith('assets/images/solar/');
        if (local && !img.local_exists) return '';
        return preferred;
    }

    function solarImageLabel(img) {
        const raw = (img && (img.image_type || img.name || img.source)) || 'Image';
        return String(raw).replace(/_/g, ' ');
    }

    // Score solar event images for selection
    function scoreSolarEventImage(img) {
        if (!img) return -1;
        const source = (img.source || '').toLowerCase();
        if (source === 'helioviewer_api') return 100;
        if (img.local_path && img.local_path.includes('assets/images/solar/')) return 90;
        if (source.includes('soho')) return 70;
        if (source.includes('hmi') || source.includes('aia')) return 60;
        if (img.local_exists) return 50;
        return 10;
    }
    
    // Pick best image from array based on timestamp proximity and score
    function pickBestEventImage(images, eventTime) {
        if (!images || images.length === 0) return null;
        if (!eventTime) {
            // Fallback to old behavior if no event time
            return images.reduce((best, img) => {
                const score = scoreSolarEventImage(img);
                if (!best || score > best.score) {
                    return { img, score };
                }
                return best;
            }, null)?.img || null;
        }
        
        const eventTimestamp = new Date(eventTime).getTime();
        if (isNaN(eventTimestamp)) {
            // Fallback to old behavior if invalid event time
            return images.reduce((best, img) => {
                const score = scoreSolarEventImage(img);
                if (!best || score > best.score) {
                    return { img, score };
                }
                return best;
            }, null)?.img || null;
        }
        
        // Find image with closest timestamp to event time
        let bestImage = null;
        let bestTimeDiff = Infinity;
        let bestScore = -1;
        
        images.forEach(img => {
            if (!img.timestamp) return;
            const imgTimestamp = new Date(img.timestamp).getTime();
            if (isNaN(imgTimestamp)) return;
            
            const timeDiff = Math.abs(eventTimestamp - imgTimestamp);
            const score = scoreSolarEventImage(img);
            
            // Prefer image with closest timestamp
            // If timestamps are equally close (within 5 minutes), use score as tiebreaker
            const timeDiffMinutes = timeDiff / (1000 * 60);
            const isCloser = timeDiff < bestTimeDiff;
            const isEquallyClose = Math.abs(timeDiff - bestTimeDiff) < (5 * 60 * 1000); // Within 5 minutes
            
            if (isCloser || (isEquallyClose && score > bestScore)) {
                bestImage = img;
                bestTimeDiff = timeDiff;
                bestScore = score;
            }
        });
        
        return bestImage || images[0] || null;
    }
    window.pickBestEventImage = pickBestEventImage;
    
    // Get active solar event types for filtering
    function getActiveSolarEventTypes() {
        // If filters haven't been initialized or are empty, use default filters
        if (!solarEventFiltersInitialized || solarEventFilters.size === 0) {
            return new Set(['flare', 'cme', 'geomagnetic']);
        }
        return new Set(solarEventFilters);
    }
    
    // Build filter markup for event type filters
    function buildSolarEventFiltersMarkup(existingEventTypes = null) {
        // If existingEventTypes is provided, only show filters for types that exist
        let filterTypes = Object.entries(SOLAR_EVENT_TYPE_LABELS);
        if (existingEventTypes) {
            filterTypes = filterTypes.filter(([type]) => existingEventTypes.has(type));
        }
        const filterCount = filterTypes.length;
        let html = '<div id="solar-event-type-filters" class="mb-3">';
        html += '<div class="row g-2">';
        filterTypes.forEach(([type, label]) => {
            const isActive = solarEventFilters.has(type);
            const activeClass = isActive ? 'active' : '';
            html += `<div class="col">
                        <div class="solar-event-filter-toggle ${activeClass}" data-event-type="${type}" role="button" tabindex="0">
                            <input type="checkbox" class="solar-event-filter" data-event-type="${type}" ${isActive ? 'checked' : ''} style="display: none;">
                            <span class="filter-label">${label}</span>
                        </div>
                     </div>`;
        });
        html += '</div>';
        html += '</div>';
        return html;
    }
    
    // Attach event handlers for filter toggles
    function attachSolarEventFilterHandlers() {
        // Remove old handlers
        $(document).off('click', '.solar-event-filter-toggle');
        $(document).off('change', '.solar-event-filter');
        $(document).off('keydown', '.solar-event-filter-toggle');
        
        // Add new click handler for toggle divs
        $(document).on('click', '.solar-event-filter-toggle', function(e) {
            e.preventDefault();
            const $toggle = $(this);
            const eventType = $toggle.data('event-type');
            const $checkbox = $toggle.find('.solar-event-filter');
            const isCurrentlyActive = $toggle.hasClass('active');
            
            // Toggle state
            if (isCurrentlyActive) {
                $toggle.removeClass('active');
                $checkbox.prop('checked', false);
                solarEventFilters.delete(eventType);
            } else {
                $toggle.addClass('active');
                $checkbox.prop('checked', true);
                solarEventFilters.add(eventType);
            }
            
            // Re-render table if data exists
            if (lastSolarEventsData) {
                window.renderSolarEventsTable(lastSolarEventsData, { fromFilter: true });
            }
        });
        
        // Handle keyboard accessibility
        $(document).on('keydown', '.solar-event-filter-toggle', function(e) {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                $(this).click();
            }
        });
    }
    
    // Load solar events data
    window.loadSolarEvents = function(showLoading = false) {
        // Access currentDateRange and updateStatus from dashboard.js scope
        const currentDateRange = window.currentDateRange || { start: '', end: '' };
        const updateStatus = window.updateStatus || function() {};
        
        if (showLoading) {
            updateStatus('status-space-weather', 'updating');
            $('#solar-events-table').addClass('loading');
        }
        
        $.ajax({
            url: 'api/get_solar_events.php',
            method: 'GET',
            data: {
                start_date: currentDateRange.start,
                end_date: currentDateRange.end,
                limit: 50,
                _t: Date.now() // Cache-busting parameter
            },
            cache: false,
            dataType: 'json',
            success: function(response) {
                if (response.success) {
                    window.renderSolarEventsTable(response.data);
                    updateStatus('status-space-weather', 'active');
                    
                    // Trigger image fetching for events that need images
                    setTimeout(() => {
                        // This will be handled by renderSolarEventsTable
                    }, 100);
                } else {
                    updateStatus('status-space-weather', 'error');
                }
            },
            error: function() {
                updateStatus('status-space-weather', 'error');
            },
            complete: function() {
                $('#solar-events-table').removeClass('loading');
            }
        });
    };
    
    // Render solar events table - this is a large function
    window.renderSolarEventsTable = function(data, options = {}) {
        if (!options.fromFilter) {
            lastSolarEventsData = data;
            // Initialize filters on first load - always set to defaults
            if (!solarEventFiltersInitialized) {
                // Default filters: Flares, CMEs, and Geomagnetic
                solarEventFilters = new Set(['flare', 'cme', 'geomagnetic']);
                solarEventFiltersInitialized = true;
            }
        }

        const spaceWeather = data.space_weather || [];
        const solarImages = data.solar_images || [];
        const solarEvents = data.solar_events || [];

        if (spaceWeather.length === 0 && solarImages.length === 0 && solarEvents.length === 0) {
            $('#solar-events-table').html('<div class="p-3 text-center text-muted">No solar event data available</div>');
            return;
        }

        // Get active filter types - use defaults if filters haven't been initialized or are empty
        const activeTypes = getActiveSolarEventTypes();

        // Combine all events first to check which types exist
        const allEvents = [];
        
        // Add space weather
        spaceWeather.forEach(sw => {
            allEvents.push({
                type: 'space_weather',
                category: 'space_weather',
                time: sw.timestamp,
                kp: sw.kp_index != null ? parseFloat(sw.kp_index) : null,
                kp_3h: sw.kp_index_3h != null ? parseFloat(sw.kp_index_3h) : null,
                wind: sw.solar_wind_speed != null ? parseFloat(sw.solar_wind_speed) : null,
                density: sw.solar_wind_density != null ? parseFloat(sw.solar_wind_density) : null,
                bz: sw.bz_component != null ? parseFloat(sw.bz_component) : null,
                bt: sw.bt != null ? parseFloat(sw.bt) : null,
                storm: sw.geomagnetic_storm,
                cme_detected: sw.cme_detected || false,
                proton10: sw.proton_flux_10mev != null ? parseFloat(sw.proton_flux_10mev) : null,
                proton50: sw.proton_flux_50mev != null ? parseFloat(sw.proton_flux_50mev) : null,
                proton100: sw.proton_flux_100mev != null ? parseFloat(sw.proton_flux_100mev) : null,
                proton500: sw.proton_flux_500mev != null ? parseFloat(sw.proton_flux_500mev) : null,
                s_scale: sw.solar_s_scale || null,
                gle_flag: sw.gle_flag != null ? parseInt(sw.gle_flag, 10) : null,
                description: sw.raw_data || null,
                source: 'space_weather_conditions',
                raw: sw,
                images: []
            });
        });
        
        // Add solar flares/events
        const categorizeEvent = (eventType = '') => {
            const type = (eventType || '').toLowerCase();
            if (type.includes('flare')) return 'flare';
            if (type.includes('cme')) return 'cme';
            if (type.includes('radiation')) return 'radiation';
            if (type.includes('proton')) return 'proton';
            if (type.includes('geomagnetic') || type.includes('storm')) return 'geomagnetic';
            if (type.includes('space_weather')) return 'space_weather';
            return type || 'unknown';
        };

        solarEvents.forEach(se => {
            // Use API's event_category if available, otherwise categorize from event_type
            const category = se.event_category || categorizeEvent(se.event_type || '');
            // For geomagnetic events, try to extract G-level from intensity or description
            let intensity = se.intensity;
            if (category === 'geomagnetic' && !intensity) {
                // Try to find G-level in description or raw data
                const desc = se.description || se.raw_data || '';
                const gMatch = desc.match(/G(\d)/i);
                if (gMatch) {
                    intensity = 'G' + gMatch[1];
                } else if (se.raw_data) {
                    const rawMatch = se.raw_data.match(/G(\d)/i);
                    if (rawMatch) {
                        intensity = 'G' + rawMatch[1];
                    }
                }
            }
            
            allEvents.push({
                type: se.event_type || 'solar_event',
                category: category, // Use the categorized type
                event_category: se.event_category || category, // Also include API's event_category for compatibility
                time: se.peak_time || se.start_time,
                intensity: intensity,
                location: se.location,
                description: se.description || se.raw_data,
                source: se.source,
                start_time: se.start_time,
                peak_time: se.peak_time,
                end_time: se.end_time,
                event_id: se.id,
                raw: se,
                images: []
            });
        });
        
        // Match images to events by time - use peak_time or start_time for better accuracy
        allEvents.forEach(event => {
            // Use peak_time for flares, start_time for other events, or fallback to time
            const eventTimeStr = event.peak_time || event.start_time || event.time;
            if (!eventTimeStr) return;
            const eventTime = new Date(eventTimeStr);
            if (isNaN(eventTime.getTime())) return;
            
            // Get event date for synoptic map matching
            const eventDate = eventTime.toISOString().substring(0, 10); // YYYY-MM-DD
            
            // Find images within 2 hours of event (more precise for snapshot matching)
            // Special handling for synoptic maps - match by date (same day)
            solarImages.forEach(img => {
                if (!img.timestamp) return;
                const imgTime = new Date(img.timestamp);
                if (isNaN(imgTime.getTime())) return;
                
                // Check if this is a synoptic map
                const imageType = (img.image_type || '').toLowerCase();
                const isSynoptic = imageType.includes('synoptic') || imageType.includes('synoptic_map');
                
                if (isSynoptic) {
                    // For synoptic maps, match by date (same day)
                    const imgDate = imgTime.toISOString().substring(0, 10); // YYYY-MM-DD
                    if (imgDate === eventDate) {
                        event.images.push(img);
                    }
                } else {
                    const diff = Math.abs(eventTime.getTime() - imgTime.getTime());
                    if (diff <= 12 * 60 * 60 * 1000) {
                        event.images.push(img);
                    }
                }
            });
            
            // Sort images by type priority and timestamp proximity
            // Synoptic maps first, then by timestamp proximity to event time
            event.images.sort((a, b) => {
                const aType = (a.image_type || '').toLowerCase();
                const bType = (b.image_type || '').toLowerCase();
                const aIsSynoptic = aType.includes('synoptic');
                const bIsSynoptic = bType.includes('synoptic');
                
                // Synoptic maps first
                if (aIsSynoptic && !bIsSynoptic) return -1;
                if (!aIsSynoptic && bIsSynoptic) return 1;
                
                // Then by timestamp proximity to event time (closest first)
                const aTime = new Date(a.timestamp).getTime();
                const bTime = new Date(b.timestamp).getTime();
                const eventTimeMs = eventTime.getTime();
                const diffA = Math.abs(eventTimeMs - aTime);
                const diffB = Math.abs(eventTimeMs - bTime);
                return diffA - diffB; // Closest first
            });
        });
        
        allEvents.sort((a, b) => {
            const dateA = a.time ? new Date(a.time) : new Date(0);
            const dateB = b.time ? new Date(b.time) : new Date(0);
            return dateB - dateA;
        });

        // Check which event types exist in the data
        const existingEventTypes = new Set();
        allEvents.forEach(event => {
            // Check both category and event_category (API field name)
            const eventType = event.category || event.event_category || categorizeEvent(event.type);
            existingEventTypes.add(eventType);
        });

        // Check if proton flux has any data
        let hasProtonFluxData = false;
        allEvents.forEach(event => {
            if (event.proton10 != null || event.proton50 != null || event.proton100 != null || event.proton500 != null || event.gle_flag) {
                hasProtonFluxData = true;
            }
        });

        // Build filters section above table - only show filters for event types that exist
        let html = buildSolarEventFiltersMarkup(existingEventTypes);
        
        // Determine which event types will be visible after filtering
        const eventsToRender = allEvents.filter(event => {
            // Check both category and event_category (API field name)
            const eventType = event.category || event.event_category || categorizeEvent(event.type);
            return activeTypes.has(eventType);
        });

        // Determine which event types are in the filtered results
        const visibleEventTypesSet = new Set();
        eventsToRender.forEach(event => {
            // Check both category and event_category (API field name)
            const eventType = event.category || event.event_category || categorizeEvent(event.type);
            visibleEventTypesSet.add(eventType);
        });
        
        // Determine conditional column visibility based on filtered results
        const showProtonFluxColumn = visibleEventTypesSet.has('space_weather') && hasProtonFluxData;
        const showImpactColumn = !visibleEventTypesSet.has('space_weather') || visibleEventTypesSet.size > 1;
        const showIntensityColumn = !visibleEventTypesSet.has('cme') || visibleEventTypesSet.size > 1;
        
        html += '<div class="table-responsive">';
        html += '<table class="table table-hover table-sm solar-events-table">';
        const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local Time';
        html += '<thead><tr>';
        html += '<th>Image</th>';
        html += `<th>Time <small class="text-warning fw-semibold d-block" style="font-size: 0.75rem;">UTC (${localTz} shown below)</small></th>`;
        html += '<th>Type</th>';
        if (showIntensityColumn) {
            html += '<th>Intensity</th>';
        }
        html += '<th>Status</th>';
        if (showImpactColumn) {
            html += '<th>Earth arrival</th>';
        }
        if (showProtonFluxColumn) {
            html += '<th>Proton Flux</th>';
        }
        html += '</tr></thead><tbody>';

        const escapeHtml = (value) => {
            if (value === null || value === undefined) return '';
            return String(value)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        };

        const formatDateLabel = (value) => {
            if (!value) return null;
            const date = new Date(value);
            if (isNaN(date.getTime())) return null;
            // Show both UTC and local time for clarity
            const utcTime = date.toISOString().replace('T', ' ').substring(0, 19) + ' UTC';
            const localTime = date.toLocaleString();
            return `${utcTime}<br><small class="text-muted">(${localTime} local)</small>`;
        };

        const badgeConfig = {
            flare: { class: 'bg-danger', label: 'Flare' },
            space_weather: { class: 'bg-info text-dark', label: 'Space Weather' },
            cme: { class: 'bg-warning text-dark', label: 'CME' },
            radiation: { class: 'bg-secondary', label: 'Radiation' },
            proton: { class: 'bg-secondary', label: 'Proton' },
            geomagnetic: { class: 'bg-primary', label: 'Geomagnetic' },
            unknown: { class: 'bg-dark', label: 'Event' }
        };
        badgeConfig.default = badgeConfig.unknown;
        const eventsNeedingImages = [];

        if (eventsToRender.length === 0) {
            let colspan = 3; // Image, Time, Type
            if (showIntensityColumn) colspan++;
            colspan++; // Status
            if (showImpactColumn) colspan++;
            if (showProtonFluxColumn) colspan++;
            html += `<tr><td colspan="${colspan}" class="text-center text-muted py-3">No events match the selected filters.</td></tr>`;
        }

        eventsToRender.slice(0, 50).forEach(event => {
            const category = event.category || categorizeEvent(event.type);
            const badge = badgeConfig[category] || badgeConfig.default;
            const colorClass = window.getSolarEventColorClass ? window.getSolarEventColorClass(event.intensity, event.kp) : '';
            const eventDate = event.time ? new Date(event.time) : null;
            let time = 'Invalid Date';
            if (eventDate && !isNaN(eventDate.getTime())) {
                // Show UTC time first, then local time in smaller text
                const utcTime = eventDate.toISOString().replace('T', ' ').substring(0, 19) + ' UTC';
                const localTime = eventDate.toLocaleString();
                time = `${utcTime}<br><small class="text-muted" style="font-size: 0.75rem;">${localTime} local</small>`;
            }

            let typeBadge = `<span class="badge ${badge.class}">${badge.label}</span>`;
            let intensityDisplay = '-';
            let statusDisplay = '-';
            let impactTimeDisplay = '-';
            let protonDisplay = '-';

            if (category === 'flare' || category === 'solar_flare') {
                const rawIntensity = event.intensity || 'N/A';
                const intensity = rawIntensity !== 'N/A' ? escapeHtml(rawIntensity) : 'N/A';

                if (rawIntensity && rawIntensity !== 'N/A') {
                    const flareClass = rawIntensity.charAt(0).toUpperCase();
                    const flareValue = parseFloat(rawIntensity.substring(1)) || 0;
                    let badgeClass = 'intensity-badge';

                    if (flareClass === 'X' || (flareClass === 'M' && flareValue >= 5)) {
                        badgeClass += ' flare-x';
                    } else if (flareClass === 'M' || (flareClass === 'C' && flareValue >= 5)) {
                        badgeClass += ' flare-m';
                    } else if (flareClass === 'C') {
                        badgeClass += ' flare-c';
                    } else if (flareClass === 'B') {
                        badgeClass += ' flare-b';
                    } else if (flareClass === 'A') {
                        badgeClass += ' flare-a';
                    }

                    intensityDisplay = `<span class="${badgeClass}" data-glossary-key="flare_intensity">${intensity}</span>`;
                } else {
                    intensityDisplay = intensity;
                }

                if (event.location && event.location.toUpperCase().includes('AR')) {
                    const arMatch = event.location.match(/AR\s*(\d+)/i);
                    if (arMatch) {
                        statusDisplay = `<span class="glossary-term-highlight" data-glossary-key="ar" title="Active Region ${arMatch[1]}">${escapeHtml(event.location)}</span>`;
                    } else {
                        statusDisplay = escapeHtml(event.location);
                    }
                } else {
                    statusDisplay = event.location ? escapeHtml(event.location) : '-';
                }

                const impactTimes = window.calculateImpactTimes ? window.calculateImpactTimes(event.time, null) : null;
                if (impactTimes && impactTimes.light && impactTimes.plasma) {
                    const now = new Date();
                    const lightPast = impactTimes.light < now;
                    const plasmaPast = impactTimes.plasma < now;
                    
                    // Simplified format for table display - just show relative times
                    const formatSimpleImpactTime = (impactTime, isPast) => {
                        if (!impactTime || isNaN(impactTime.getTime())) return '-';
                        const diff = impactTime - now;
                        const diffMs = Math.abs(diff);
                        const diffHours = diffMs / (1000 * 60 * 60);
                        const diffDays = diffMs / (1000 * 60 * 60 * 24);
                        const diffMinutes = diffMs / (1000 * 60);
                        
                        const prefix = diff < 0 ? '' : 'in ';
                        const suffix = diff < 0 ? ' ago' : '';
                        
                        if (diffDays >= 1) {
                            return `${prefix}${diffDays.toFixed(1)}d${suffix}`;
                        } else if (diffHours >= 1) {
                            return `${prefix}${diffHours.toFixed(1)}h${suffix}`;
                        } else {
                            return `${prefix}${diffMinutes.toFixed(0)}m${suffix}`;
                        }
                    };
                    
                    const impactLines = [];
                    const lightTime = formatSimpleImpactTime(impactTimes.light, lightPast);
                    const plasmaTime = formatSimpleImpactTime(impactTimes.plasma, plasmaPast);
                    impactLines.push(`Light: ${lightTime}`);
                    impactLines.push(`Plasma: ${plasmaTime}`);
                    
                    // Only show SEP if significant (within 48 hours)
                    const sepEstimates = impactTimes.sep || {};
                    const sep10 = sepEstimates['10'];
                    if (sep10 && sep10.impactTime instanceof Date && !Number.isNaN(sep10.impactTime.getTime())) {
                        const sep10Diff = Math.abs(sep10.impactTime.getTime() - now.getTime());
                        const sep10Hours = sep10Diff / (1000 * 60 * 60);
                        if (sep10Hours <= 48) {
                        const sep10Past = sep10.impactTime < now;
                            impactLines.push(`SEP≥10: ${formatSimpleImpactTime(sep10.impactTime, sep10Past)}`);
                        }
                    }
                    const sep100 = sepEstimates['100'];
                    if (sep100 && sep100.impactTime instanceof Date && !Number.isNaN(sep100.impactTime.getTime())) {
                        const sep100Diff = Math.abs(sep100.impactTime.getTime() - now.getTime());
                        const sep100Hours = sep100Diff / (1000 * 60 * 60);
                        if (sep100Hours <= 48) {
                        const sep100Past = sep100.impactTime < now;
                            impactLines.push(`SEP≥100: ${formatSimpleImpactTime(sep100.impactTime, sep100Past)}`);
                        }
                    }
                    impactTimeDisplay = impactLines.join('<br>');
                }
            } else if (category === 'space_weather') {
                // Move "Normal" status to Intensity column, simplify Status column
                const statusBadge = event.storm
                    ? '<span class="badge bg-danger"><i class="fas fa-exclamation-triangle me-1"></i>Storm</span>'
                    : '<span class="badge bg-success">Normal</span>';
                
                const kpValue = event.kp != null && !isNaN(event.kp) ? event.kp.toFixed(1) : null;
                const kp3hValue = event.kp_3h != null && !isNaN(event.kp_3h) ? event.kp_3h.toFixed(1) : null;
                
                // Build intensity display - include status badge and Kp/S-scale info
                const intensityParts = [];
                intensityParts.push(statusBadge); // Status badge goes in Intensity column
                
                if (kpValue) {
                    const kpNumeric = parseFloat(kpValue);
                    let badgeClass = 'intensity-badge kp-index';
                    if (kpNumeric >= 5) {
                        badgeClass += ' kp-high';
                    } else if (kpNumeric >= 4) {
                        badgeClass += ' kp-medium';
                    } else if (kpNumeric >= 3) {
                        badgeClass += ' kp-low';
                    }
                    intensityParts.push(`<span class="${badgeClass}" data-glossary-key="kp_index">Kp: ${kpValue}</span>`);
                    if (kp3hValue) {
                        const kp3Num = parseFloat(kp3hValue);
                        if (!Number.isNaN(kp3Num)) {
                            const isApIndex = kp3Num > 9;
                            const label = isApIndex ? '3 hr Ap' : '3 hr avg';
                            const formatted = isApIndex ? kp3Num.toFixed(0) : kp3Num.toFixed(1);
                            intensityParts.push(`<small class="text-muted">${label}: ${formatted}</small>`);
                        }
                    }
                } else {
                    intensityParts.push('<span class="text-muted small">Kp: N/A</span>');
                }

                if (event.s_scale) {
                    const sClass = event.s_scale === 'S0' ? 'text-muted' : 'text-warning fw-semibold';
                    intensityParts.push(`<small class="${sClass}">S-scale: ${escapeHtml(event.s_scale)}</small>`);
                }
                
                intensityDisplay = intensityParts.join('<div class="mt-1"></div>');

                // Status column - compact inline format
                const statusParts = [];
                if (event.wind != null && !isNaN(event.wind)) {
                    statusParts.push(`<span class="text-success fw-semibold">${parseFloat(event.wind).toFixed(0)}</span> km/s`);
                }
                if (event.bz != null && !isNaN(event.bz)) {
                    statusParts.push(`Bz: <strong>${parseFloat(event.bz).toFixed(1)}</strong>`);
                }
                if (event.bt != null && !isNaN(event.bt)) {
                    statusParts.push(`Bt: <strong>${parseFloat(event.bt).toFixed(1)}</strong>`);
                }
                if (event.density != null && !isNaN(event.density)) {
                    statusParts.push(`<small class="text-muted">${parseFloat(event.density).toFixed(1)}</small>`);
                }
                statusDisplay = statusParts.length ? statusParts.join(' • ') : '-';

                const protonLines = [];
                const formatProtonFluxValue = window.formatProtonFluxValue || function(value) {
                    if (value === null || value === undefined) return null;
                    const numeric = Number(value);
                    if (!Number.isFinite(numeric)) return null;
                    const absVal = Math.abs(numeric);
                    if (absVal >= 10000) return numeric.toExponential(2);
                    if (absVal >= 1000) return numeric.toFixed(0);
                    if (absVal >= 100) return numeric.toFixed(1);
                    return numeric.toFixed(2);
                };
                
                if (event.proton10 != null && !Number.isNaN(event.proton10)) {
                    const formatted = formatProtonFluxValue(event.proton10);
                    if (formatted !== null) {
                        protonLines.push(`≥10 MeV: ${formatted} PFU`);
                    }
                }
                if (event.proton50 != null && !Number.isNaN(event.proton50)) {
                    const formatted = formatProtonFluxValue(event.proton50);
                    if (formatted !== null) {
                        protonLines.push(`≥50 MeV: ${formatted} PFU`);
                    }
                }
                if (event.proton100 != null && !Number.isNaN(event.proton100)) {
                    const formatted = formatProtonFluxValue(event.proton100);
                    if (formatted !== null) {
                        protonLines.push(`≥100 MeV: ${formatted} PFU`);
                    }
                }
                if (event.proton500 != null && !Number.isNaN(event.proton500)) {
                    const formatted = formatProtonFluxValue(event.proton500);
                    if (formatted !== null) {
                        protonLines.push(`≥500 MeV: ${formatted} PFU`);
                    }
                }
                if (event.gle_flag) {
                    protonLines.push('<span class="badge bg-danger"><i class="fas fa-bolt me-1"></i>GLE Candidate</span>');
                }
                protonDisplay = protonLines.length ? protonLines.join('<br>') : '<span class="text-muted small">N/A</span>';

                impactTimeDisplay = '-';
            } else if (category === 'geomagnetic') {
                // Handle geomagnetic events (GST)
                const rawIntensity = event.intensity || '';
                let geomagLevel = null;
                
                // Try to extract G-level from intensity or description
                if (rawIntensity) {
                    const gMatch = rawIntensity.match(/G(\d)/i);
                    if (gMatch) {
                        geomagLevel = 'G' + gMatch[1];
                    }
                }
                
                // Also check description/raw data for G-level
                if (!geomagLevel && event.description) {
                    const descMatch = event.description.match(/G(\d)/i);
                    if (descMatch) {
                        geomagLevel = 'G' + descMatch[1];
                    }
                }
                
                // Check raw data if available
                if (!geomagLevel && event.raw) {
                    const rawStr = typeof event.raw === 'string' ? event.raw : JSON.stringify(event.raw);
                    const rawMatch = rawStr.match(/G(\d)/i);
                    if (rawMatch) {
                        geomagLevel = 'G' + rawMatch[1];
                    }
                }
                
                if (geomagLevel) {
                    const stormInfo = {
                        'G1': { class: 'bg-warning text-dark', label: 'G1 (Minor)' },
                        'G2': { class: 'bg-warning', label: 'G2 (Moderate)' },
                        'G3': { class: 'bg-danger', label: 'G3 (Strong)' },
                        'G4': { class: 'bg-danger', label: 'G4 (Severe)' },
                        'G5': { class: 'bg-danger', label: 'G5 (Extreme)' }
                    };
                    const info = stormInfo[geomagLevel] || { class: 'bg-danger', label: geomagLevel };
                    intensityDisplay = `<span class="badge ${info.class}">${info.label}</span>`;
                } else if (rawIntensity) {
                    intensityDisplay = `<span class="intensity-badge">${escapeHtml(rawIntensity)}</span>`;
                } else {
                    intensityDisplay = '—';
                }
                
                const details = [];
                if (event.location) {
                    details.push(escapeHtml(event.location));
                }
                if (event.description) {
                    // Try to extract useful info from description
                    let desc = event.description;
                    // If it's JSON, try to parse it
                    if (desc.startsWith('{')) {
                        try {
                            const parsed = JSON.parse(desc);
                            if (parsed.gstID) {
                                details.push(`<small class="text-muted">ID: ${parsed.gstID}</small>`);
                            }
                            if (parsed.allKpIndex && parsed.allKpIndex.length > 0) {
                                const kpVals = parsed.allKpIndex.map(k => k.kpIndex).filter(k => k != null);
                                if (kpVals.length > 0) {
                                    const maxKp = Math.max(...kpVals);
                                    details.push(`<small class="text-muted">Max Kp: ${maxKp.toFixed(1)}</small>`);
                                }
                            }
                        } catch (e) {
                            details.push(`<small class="text-muted">${escapeHtml(desc.substring(0, 100))}</small>`);
                        }
                    } else {
                        details.push(`<small class="text-muted">${escapeHtml(desc.substring(0, 200))}</small>`);
                    }
                }
                statusDisplay = details.length ? details.join('<br>') : '-';

                const timeline = [];
                const startLabel = formatDateLabel(event.start_time);
                const peakLabel = formatDateLabel(event.peak_time);
                const endLabel = formatDateLabel(event.end_time);
                if (startLabel) timeline.push(`Start: ${startLabel}`);
                if (peakLabel && peakLabel !== startLabel) timeline.push(`Peak: ${peakLabel}`);
                if (endLabel) timeline.push(`End: ${endLabel}`);
                impactTimeDisplay = timeline.length ? timeline.join('<br>') : '-';
            } else {
                // Handle CME and other event types
                const rawIntensity = event.intensity || '';
                intensityDisplay = rawIntensity ? `<span class="intensity-badge">${escapeHtml(rawIntensity)}</span>` : '—';

                const details = [];
                if (event.location) {
                    details.push(escapeHtml(event.location));
                }
                if (event.description) {
                    // For CME events, truncate description more aggressively in table view to prevent overflow
                    const maxDescriptionLength = category === 'cme' ? 80 : 200;
                    const descText = escapeHtml(event.description);
                    if (descText.length > maxDescriptionLength) {
                        // Extract first sentence or first 80 chars, whichever is shorter
                        const firstSentence = descText.match(/^[^.!?]+[.!?]/);
                        const truncated = firstSentence && firstSentence[0].length <= maxDescriptionLength 
                            ? firstSentence[0] 
                            : descText.substring(0, maxDescriptionLength);
                        details.push(`<small class="text-muted" title="${descText}">${truncated}${descText.length > maxDescriptionLength ? '...' : ''}</small>`);
                    } else {
                        details.push(`<small class="text-muted">${descText}</small>`);
                    }
                }
                statusDisplay = details.length ? details.join('<br>') : '-';

                const timeline = [];
                const startLabel = formatDateLabel(event.start_time);
                const peakLabel = formatDateLabel(event.peak_time);
                const endLabel = formatDateLabel(event.end_time);
                if (startLabel) timeline.push(`Start: ${startLabel}`);
                if (peakLabel && peakLabel !== startLabel) timeline.push(`Peak: ${peakLabel}`);
                if (endLabel) timeline.push(`End: ${endLabel}`);
                impactTimeDisplay = timeline.length ? timeline.join('<br>') : '-';
            }

            // Generate image display - show multiple solar images in sequence, open zoomable gallery directly
            let imageDisplay = '-';
            let imageData = null;
            const eventTimestamp = event.peak_time || event.start_time || event.time;

            // Filter to only solar images (exclude news images)
            function isSolarImage(img) {
                if (!img) return false;
                const imageType = (img.image_type || '').toLowerCase();
                const source = (img.source || '').toLowerCase();
                // Exclude news images
                if (imageType.includes('news') || source.includes('news')) return false;
                // Include known solar image types
                if (imageType.includes('solar') || imageType.includes('synoptic') || 
                    imageType.includes('hmi') || imageType.includes('aia') || 
                    imageType.includes('lasco') || imageType.includes('suv') ||
                    imageType.includes('flare') || imageType.includes('cme') ||
                    source.includes('helioviewer') || source.includes('soho') ||
                    source.includes('sdo') || source.includes('lasco')) return true;
                // Include if it has a solar-related local path
                if (img.local_path && img.local_path.includes('solar')) return true;
                // Default: include if it has a timestamp and doesn't look like news
                return !imageType.includes('article') && !imageType.includes('headline');
            }

            if (event.images && event.images.length > 0) {
                // Filter to only solar images
                const solarImages = event.images.filter(isSolarImage);
                
                if (solarImages.length > 0) {
                    // Sort by timestamp proximity to event time
                    if (eventTimestamp) {
                        const eventTime = new Date(eventTimestamp).getTime();
                        solarImages.sort((a, b) => {
                            const timeA = a.timestamp ? Math.abs(new Date(a.timestamp).getTime() - eventTime) : Infinity;
                            const timeB = b.timestamp ? Math.abs(new Date(b.timestamp).getTime() - eventTime) : Infinity;
                            return timeA - timeB;
                        });
                    }
                    
                    // Get up to 5 images to cycle through
                    const displayImages = solarImages.slice(0, 5);
                    const allSolarImages = solarImages; // All images for gallery
                    
                    // Find images with valid URLs
                    const validImages = [];
                    for (const img of displayImages) {
                        const url = solarThumbUrl(img);
                        if (url) {
                            validImages.push({
                                img: img,
                                url: url,
                                title: solarImageLabel(img)
                            });
                        }
                    }
                    
                    if (validImages.length > 0) {
                        const primaryImage = validImages[0].img;
                        imageData = {
                            url: validImages[0].url,
                            type: primaryImage.image_type || 'solar_image',
                            source: primaryImage.source || 'unknown',
                            timestamp: primaryImage.timestamp || event.time,
                            local: !!primaryImage.local_exists,
                            allImages: allSolarImages
                        };
                        imageDisplay = `<button type="button" class="solar-event-thumb-btn" data-solar-thumb="1" title="${escapeHtml(validImages[0].title)}"><img src="${escapeHtml(validImages[0].url)}" alt="${escapeHtml(validImages[0].title)}"></button>`;
                    }
                }
            }

            if (!imageData) {
                if ((category === 'flare' || category === 'cme' || event.type === 'solar_flare') && (event.peak_time || event.start_time || event.time)) {
                    imageDisplay = '<span class="text-muted">-</span>';
                } else {
                    // For other event types, show icon to open gallery
                    const eventTime = event.peak_time || event.start_time || event.time;
                    const eventDataStr = JSON.stringify({
                        timestamp: eventTime,
                        eventId: event.event_id,
                        category: category
                    }).replace(/'/g, "&#39;").replace(/"/g, '&quot;');
                    imageDisplay = `<i class="fas fa-images text-primary" style="cursor: pointer;" onclick="event.stopPropagation(); (function(){const data=${eventDataStr};if(window.openSolarImageModal){window.openSolarImageModal({timestamp:data.timestamp});}})();" title="View solar images"></i>`;
                }
            }

            const clickable = 'cursor-pointer';
            const eventData = {
                type: event.type,
                category,
                time: event.time,
                intensity: event.intensity,
                location: event.location,
                description: event.description,
                raw_data: event.raw ? (event.raw.raw_data || event.raw.description || event.raw.raw) : null,
                source: event.source,
                start_time: event.start_time,
                peak_time: event.peak_time,
                end_time: event.end_time,
                event_id: event.event_id,
                kp: event.kp,
                kp_3h: event.kp_3h,
                wind: event.wind,
                density: event.density,
                bz: event.bz,
                bt: event.bt,
                storm: event.storm,
                cme_detected: event.cme_detected,
                proton10: event.proton10,
                proton50: event.proton50,
                proton100: event.proton100,
                proton500: event.proton500,
                s_scale: event.s_scale,
                gle_flag: event.gle_flag,
                images: event.images || [],
                raw: event.raw, // Include raw object for full event details
                helioviewer_url: window.generateHelioviewerURL ? window.generateHelioviewerURL(event.time) : null,
                cruiser_url: generateCruiserURL(event.time)
            };

            html += `<tr class="${colorClass} ${clickable}" data-event-data='${JSON.stringify(eventData).replace(/'/g, "&#39;")}'>`;
            html += `<td>${imageDisplay}</td>`;
            html += `<td>${time}</td>`;
            html += `<td>${typeBadge}</td>`;
            if (showIntensityColumn) {
                html += `<td><div class="solar-event-cell">${intensityDisplay}</div></td>`;
            }
            html += `<td><div class="solar-event-cell">${statusDisplay}</div></td>`;
            if (showImpactColumn) {
                html += `<td><div class="solar-event-cell">${impactTimeDisplay}</div></td>`;
            }
            if (showProtonFluxColumn) {
                html += `<td><div class="solar-event-protons">${protonDisplay}</div></td>`;
            }
            html += '</tr>';
        });
        
        html += '</tbody></table>';
        $('#solar-events-table').html(html);
        attachSolarEventFilterHandlers();
        
        // Attach click handlers for solar event rows using event delegation
        // This ensures clicks work even if rows are dynamically added
        $('#solar-events-table').off('click', '.solar-event-thumb-btn').on('click', '.solar-event-thumb-btn', function(e) {
            e.preventDefault();
            e.stopPropagation();
            const raw = $(this).closest('tr').attr('data-event-data');
            let images = [];
            if (raw) {
                try {
                    images = JSON.parse(raw.replace(/&#39;/g, "'")).images || [];
                } catch (err) {
                    images = [];
                }
            }
            const url = $(this).find('img').attr('src');
            if (window.openImageViewerWithGallery && url) {
                window.openImageViewerWithGallery(url, 'Solar image', images);
            }
        });

        $('#solar-events-table tbody').off('click', 'tr.cursor-pointer').on('click', 'tr.cursor-pointer', function(e) {
            // Don't trigger if clicking on an image or icon
            if ($(e.target).closest('img, i.fas, a, .solar-event-thumb-btn').length > 0) {
                return;
            }
            
            const eventDataStr = $(this).attr('data-event-data');
            if (eventDataStr) {
                try {
                    const eventData = JSON.parse(eventDataStr.replace(/&#39;/g, "'"));
                    window.openSolarEventModal(eventData);
                } catch (e) {
                    console.error('Error parsing event data:', e);
                }
            }
        });
        
        // Re-highlight glossary terms
        if (window.highlightGlossaryTerms) {
            setTimeout(() => window.highlightGlossaryTerms(), 100);
        }

        // Kick off background fetches for missing flare and CME images
        eventsNeedingImages.forEach(missing => {
            if (!missing.time) return;
            const timeKey = new Date(missing.time).toISOString();
            if (requestedSolarImageTimes.has(timeKey)) return;
            requestedSolarImageTimes.add(timeKey);
            fetchSolarImageAtTime(missing.time).then(imageUrl => {
                if (imageUrl) {
                    scheduleSolarEventsReload();
                } else {
                    requestedSolarImageTimes.delete(timeKey);
                }
            }).catch(() => {
                requestedSolarImageTimes.delete(timeKey);
            });
        });
    };
    
    // Open solar event modal from the row already on screen
    window.openSolarEventModal = function(eventData) {
        $('#solarEventModal').modal('show');
        window.displaySolarEventModal(eventData || {}, []);
    };

    
    // Global function to open solar image modal
    window.openSolarImageModal = async function(imageData, eventData) {
        if (!imageData) return;
        
        // Clean up imageData if it's a string (from onclick)
        if (typeof imageData === 'string') {
            try {
                imageData = JSON.parse(imageData.replace(/&quot;/g, '"'));
            } catch (e) {
                console.error('Error parsing imageData:', e);
                return;
            }
        }
        
        // If we have allImages array, open the zoomable gallery directly
        if (imageData.allImages && Array.isArray(imageData.allImages) && imageData.allImages.length > 0) {
            if (typeof window.openImageViewerWithGallery === 'function') {
                // Find the first image with a valid URL
                let firstImage = null;
                let firstUrl = null;
                for (const img of imageData.allImages) {
                    const url = window.getPreferredSolarImageUrl ? window.getPreferredSolarImageUrl(img) : (img.url || img.local_path);
                    if (url) {
                        firstImage = img;
                        firstUrl = url;
                        break;
                    }
                }
                if (firstUrl) {
                    window.openImageViewerWithGallery(firstUrl, 'Solar Images at Event Time', imageData.allImages);
                    return;
                }
            }
        }
        
        let modalContent = '';
        let modalTitle = 'Solar Image';
        
        if (imageData.url) {
            // Direct image URL
            const imgUrl = imageData.url.replace(/"/g, '&quot;');
            modalContent = `<img src="${imgUrl}" alt="Solar Image" id="solarImageModalImg" class="img-fluid" style="max-width: 100%; max-height: 70vh; object-fit: contain;">`;
            modalTitle = `Solar Image - ${imageData.source || 'Unknown Source'}`;
        } else {
            const helioUrl = imageData.helioviewer_url || (imageData.timestamp && window.generateHelioviewerURL ? window.generateHelioviewerURL(imageData.timestamp, '171') : null);
            if (!helioUrl && !imageData.cruiser_url) {
                return;
            }
            modalContent = '<div class="text-center p-4">';
            modalContent += '<p class="mb-3" style="color: var(--text-primary);">View this solar event on external viewers:</p>';
            modalContent += '<div class="d-flex flex-column gap-2 align-items-center">';
            if (helioUrl) {
                modalContent += `<a href="${helioUrl.replace(/"/g, '&quot;')}" target="_blank" class="btn btn-primary"><i class="fas fa-external-link-alt me-2"></i>Open in Helioviewer</a>`;
            }
            if (imageData.cruiser_url) {
                modalContent += `<a href="${imageData.cruiser_url.replace(/"/g, '&quot;')}" target="_blank" class="btn btn-outline-primary"><i class="fas fa-external-link-alt me-2"></i>Open in Cruiser</a>`;
            }
            modalContent += '</div></div>';
            modalTitle = 'Solar Image Viewers';
        }
        
        // Set modal content (only if not already set above)
        if (modalContent) {
            $('#solarImageModalTitle').html(`<i class="fas fa-image"></i> ${modalTitle}`);
            $('#solarImageModalBody').html(modalContent);
            const $modalImg = $('#solarImageModalImg');
            if ($modalImg.length) {
                $modalImg.css('cursor', 'zoom-in');
                $modalImg.off('click').on('click', function() {
                    const url = $(this).attr('src');
                    $('#solarImageModal').modal('hide');
                    if (window.openLightbox) {
                        window.openLightbox(null, 'image', url, imageData.type || 'Solar Image');
                    }
                });
            }
        }
        
        // Clear existing buttons and add new ones
        $('#solarImageModal .modal-header .btn-group, #solarImageModal .modal-header .d-flex').remove();
        
        // Add action buttons to header
        let headerButtons = $('<div>').addClass('d-flex gap-2 align-items-center');
        const candidateTimestamp = imageData.timestamp || (eventData && (eventData.time || eventData.peak_time)) || null;
        const helioTarget = imageData.helioviewer_url || (candidateTimestamp && window.generateHelioviewerURL ? window.generateHelioviewerURL(candidateTimestamp, '171') : null);
        const fallbackUrl = (imageData.url && imageData.url.startsWith('http')) ? imageData.url : null;
        const openUrl = helioTarget || fallbackUrl;

        if (openUrl) {
            const newTabBtn = $('<button>')
                .addClass('btn btn-sm btn-outline-light')
                .attr('title', 'Open in Helioviewer')
                .html('<i class="fas fa-external-link-alt"></i>')
                .on('click', function() {
                    window.open(openUrl, '_blank');
                });
            headerButtons.append(newTabBtn);
        }

        if (headerButtons.children().length > 0) {
            $('#solarImageModal .modal-header .btn-close').before(headerButtons);
        }
        
        // Show modal (if not already shown)
        if (!$('#solarImageModal').hasClass('show')) {
            $('#solarImageModal').modal('show');
        }
    };
    
    // Display solar event modal with full details
    window.displaySolarEventModal = function(eventData, earthquakes) {
        // Helper function to categorize event type
        const categorizeEvent = (eventType = '') => {
            if (!eventType) return 'unknown';
            const type = String(eventType).toLowerCase();
            if (type.includes('flare')) return 'flare';
            if (type.includes('cme')) return 'cme';
            if (type.includes('radiation')) return 'radiation';
            if (type.includes('proton')) return 'proton';
            if (type.includes('geomagnetic') || type.includes('storm')) return 'geomagnetic';
            if (type.includes('space_weather')) return 'space_weather';
            return 'unknown';
        };
        
        // Helper function to escape HTML
        const escapeHtml = (value) => {
            if (value === null || value === undefined) return '';
            return String(value)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        };
        
        // Build modal content with improved styling - using theme variables
        let html = '<div class="row g-3">';
        
        // Left side: Solar Event Data
        html += '<div class="col-12">';
        html += '<div class="card h-100">';
        html += '<div class="card-header" style="background-color: var(--bg-header); border-bottom: 2px solid var(--border-color);">';
        html += '<h5 class="mb-0" style="color: var(--text-primary);"><i class="fas fa-sun me-2"></i>Event Information</h5>';
        html += '</div>';
        html += '<div class="card-body" style="max-height: 70vh; overflow-y: auto; background-color: var(--bg-card); color: var(--text-primary);">';
        
        html += '<dl class="row mb-0">';
        
        // Determine event type from category
        const eventCategory = eventData.category || categorizeEvent(eventData.type);
        const typeLabels = {
            flare: 'Flare',
            cme: 'CME',
            geomagnetic: 'Geomagnetic',
            space_weather: 'Space Weather',
            radiation: 'Radiation Storm',
            proton: 'Proton Event',
            unknown: 'Solar Event'
        };
        const typeBadgeClasses = {
            flare: 'bg-danger',
            cme: 'bg-warning text-dark',
            geomagnetic: 'bg-primary',
            space_weather: 'bg-info text-dark',
            radiation: 'bg-secondary',
            proton: 'bg-secondary',
            unknown: 'bg-dark'
        };
        const eventTypeLabel = typeLabels[eventCategory] || typeLabels.unknown;
        const eventTypeBadgeClass = typeBadgeClasses[eventCategory] || typeBadgeClasses.unknown;
        html += `<dt class="col-sm-4" style="color: var(--text-muted);">Type:</dt><dd class="col-sm-8"><span class="badge ${eventTypeBadgeClass}">${eventTypeLabel}</span></dd>`;
        if (eventData.intensity) {
            const intensityText = String(eventData.intensity);
            const intensityClass = intensityText.startsWith('X') ? 'bg-danger' : 
                              intensityText.startsWith('M') ? 'bg-warning' : 'bg-info';
            html += `<dt class="col-sm-4" style="color: var(--text-muted);">Intensity:</dt><dd class="col-sm-8"><span class="badge ${intensityClass} fs-6">${eventData.intensity}</span></dd>`;
        }
        if (eventData.location) {
            html += `<dt class="col-sm-4" style="color: var(--text-muted);">Location:</dt><dd class="col-sm-8"><code style="background-color: var(--bg-card); color: var(--text-primary);">${eventData.location}</code></dd>`;
        }
        if (eventData.start_time) {
            const startDate = new Date(eventData.start_time);
            const startUtc = startDate.toISOString().replace('T', ' ').substring(0, 19) + ' UTC';
            const startLocal = startDate.toLocaleString();
            html += `<dt class="col-sm-4" style="color: var(--text-muted);">Start Time:</dt><dd class="col-sm-8" style="color: var(--text-primary);">${startUtc}<br><small class="text-muted" style="font-size: 0.875rem;">${startLocal} local</small></dd>`;
        }
        if (eventData.peak_time) {
            const peakDate = new Date(eventData.peak_time);
            const peakUtc = peakDate.toISOString().replace('T', ' ').substring(0, 19) + ' UTC';
            const peakLocal = peakDate.toLocaleString();
            html += `<dt class="col-sm-4" style="color: var(--text-muted);">Peak Time:</dt><dd class="col-sm-8" style="color: var(--text-primary);"><strong>${peakUtc}</strong><br><small class="text-muted" style="font-size: 0.875rem;">${peakLocal} local</small></dd>`;
        }
        if (eventData.end_time) {
            const endDate = new Date(eventData.end_time);
            const endUtc = endDate.toISOString().replace('T', ' ').substring(0, 19) + ' UTC';
            const endLocal = endDate.toLocaleString();
            html += `<dt class="col-sm-4" style="color: var(--text-muted);">End Time:</dt><dd class="col-sm-8" style="color: var(--text-primary);">${endUtc}<br><small class="text-muted" style="font-size: 0.875rem;">${endLocal} local</small></dd>`;
        }
        if (eventData.kp != null && !isNaN(eventData.kp)) {
            html += `<dt class="col-sm-4" style="color: var(--text-muted);">Kp Index:</dt><dd class="col-sm-8" style="color: var(--text-primary);">${parseFloat(eventData.kp).toFixed(1)}</dd>`;
        }
        if (eventData.wind != null && !isNaN(eventData.wind)) {
            html += `<dt class="col-sm-4" style="color: var(--text-muted);">Solar Wind:</dt><dd class="col-sm-8" style="color: var(--text-primary);">${parseFloat(eventData.wind).toFixed(0)} km/s</dd>`;
        }
        if (eventData.bz != null && !isNaN(eventData.bz)) {
            html += `<dt class="col-sm-4" style="color: var(--text-muted);">Bz Component:</dt><dd class="col-sm-8" style="color: var(--text-primary);">${parseFloat(eventData.bz).toFixed(1)} nT</dd>`;
        }
        if (eventData.bt != null && !isNaN(eventData.bt)) {
            html += `<dt class="col-sm-4" style="color: var(--text-muted);">Bt Total:</dt><dd class="col-sm-8" style="color: var(--text-primary);">${parseFloat(eventData.bt).toFixed(1)} nT</dd>`;
        }
        if (eventData.s_scale) {
            const sClass = eventData.s_scale === 'S0' ? 'text-muted' : 'text-warning fw-semibold';
            html += `<dt class="col-sm-4" style="color: var(--text-muted);">Radiation (S-scale):</dt><dd class="col-sm-8"><span class="${sClass}">${eventData.s_scale}</span></dd>`;
        }
        
        const modalFluxLines = [];
        const formatProtonFluxValue = window.formatProtonFluxValue || function(value) {
            if (value === null || value === undefined) return null;
            const numeric = Number(value);
            if (!Number.isFinite(numeric)) return null;
            const absVal = Math.abs(numeric);
            if (absVal >= 10000) return numeric.toExponential(2);
            if (absVal >= 1000) return numeric.toFixed(0);
            if (absVal >= 100) return numeric.toFixed(1);
            return numeric.toFixed(2);
        };
        
        if (eventData.proton10 != null && !isNaN(eventData.proton10)) {
            const formatted = formatProtonFluxValue(eventData.proton10);
            if (formatted !== null) {
                modalFluxLines.push(`≥10 MeV: ${formatted} PFU`);
            }
        }
        if (eventData.proton50 != null && !isNaN(eventData.proton50)) {
            const formatted = formatProtonFluxValue(eventData.proton50);
            if (formatted !== null) {
                modalFluxLines.push(`≥50 MeV: ${formatted} PFU`);
            }
        }
        if (eventData.proton100 != null && !isNaN(eventData.proton100)) {
            const formatted = formatProtonFluxValue(eventData.proton100);
            if (formatted !== null) {
                modalFluxLines.push(`≥100 MeV: ${formatted} PFU`);
            }
        }
        if (eventData.proton500 != null && !isNaN(eventData.proton500)) {
            const formatted = formatProtonFluxValue(eventData.proton500);
            if (formatted !== null) {
                modalFluxLines.push(`≥500 MeV: ${formatted} PFU`);
            }
        }
        if (eventData.gle_flag) {
            modalFluxLines.push('<span class="badge bg-danger"><i class="fas fa-bolt me-1"></i>GLE Candidate</span>');
        }
        if (modalFluxLines.length) {
            html += `<dt class="col-sm-4" style="color: var(--text-muted);">Proton Flux:</dt><dd class="col-sm-8" style="color: var(--text-primary);">${modalFluxLines.join('<br>')}</dd>`;
        }
        
        // Display description/status for CME and other events
        let descriptionText = null;
        if (eventData.description) {
            descriptionText = eventData.description;
        } else if (eventData.raw_data) {
            descriptionText = eventData.raw_data;
        } else if (eventData.raw) {
            if (eventData.raw.description) {
                descriptionText = eventData.raw.description;
            } else if (eventData.raw.raw_data) {
                descriptionText = eventData.raw.raw_data;
            } else if (typeof eventData.raw === 'string') {
                descriptionText = eventData.raw;
            }
        }
        
        if (descriptionText) {
            // Check if it's JSON (flare, CME, or geomagnetic storm data)
            let formattedDescription = '';
            if (typeof descriptionText === 'string' && descriptionText.trim().startsWith('{')) {
                try {
                    const parsed = JSON.parse(descriptionText);
                    
                    // Format flare JSON data (begin_time, max_time, max_flux, class, end_time)
                    if ((eventCategory === 'flare' || eventData.type === 'solar_flare') && 
                        (parsed.begin_time || parsed.max_time || parsed.class)) {
                        formattedDescription = '<div class="flare-details-parsed">';
                        
                        // Helper function to format timestamps
                        const formatTimestamp = (timestamp) => {
                            if (!timestamp) return '';
                            try {
                                const date = new Date(timestamp);
                                if (isNaN(date.getTime())) return escapeHtml(String(timestamp));
                                const utc = date.toISOString().replace('T', ' ').substring(0, 19) + ' UTC';
                                const local = date.toLocaleString();
                                return `${utc}<br><small class="text-muted" style="font-size: 0.875rem;">${local} local</small>`;
                            } catch (e) {
                                return escapeHtml(String(timestamp));
                            }
                        };
                        
                        if (parsed.begin_time) {
                            formattedDescription += `<div class="mb-2"><strong style="color: var(--text-muted);">Begin Time:</strong> <span style="color: var(--text-primary);">${formatTimestamp(parsed.begin_time)}</span></div>`;
                        }
                        
                        if (parsed.max_time) {
                            formattedDescription += `<div class="mb-2"><strong style="color: var(--text-muted);">Max Time:</strong> <span style="color: var(--text-primary);"><strong>${formatTimestamp(parsed.max_time)}</strong></span></div>`;
                        }
                        
                        if (parsed.end_time) {
                            formattedDescription += `<div class="mb-2"><strong style="color: var(--text-muted);">End Time:</strong> <span style="color: var(--text-primary);">${formatTimestamp(parsed.end_time)}</span></div>`;
                        }
                        
                        if (parsed.max_flux !== null && parsed.max_flux !== undefined) {
                            const fluxValue = typeof parsed.max_flux === 'number' ? parsed.max_flux.toExponential(2) : parsed.max_flux;
                            formattedDescription += `<div class="mb-2"><strong style="color: var(--text-muted);">Max Flux:</strong> <span style="color: var(--text-primary);">${escapeHtml(String(fluxValue))} W/m²</span></div>`;
                        }
                        
                        if (parsed.class) {
                            formattedDescription += `<div class="mb-2"><strong style="color: var(--text-muted);">Class:</strong> <span class="badge bg-warning">${escapeHtml(parsed.class)}</span></div>`;
                        }
                        
                        if (parsed.active_region || parsed.ar) {
                            formattedDescription += `<div class="mb-2"><strong style="color: var(--text-muted);">Active Region:</strong> <span style="color: var(--text-primary);">${escapeHtml(String(parsed.active_region || parsed.ar))}</span></div>`;
                        }
                        
                        formattedDescription += '</div>';
                    }
                    // Format geomagnetic storm JSON data
                    else if (eventCategory === 'geomagnetic' && parsed.gstID) {
                        formattedDescription = '<div class="geomagnetic-storm-details">';
                        
                        // Storm ID
                        if (parsed.gstID) {
                            formattedDescription += `<div class="mb-2"><strong>Storm ID:</strong> <code>${escapeHtml(parsed.gstID)}</code></div>`;
                        }
                        
                        // Start Time
                        if (parsed.startTime) {
                            const startDate = new Date(parsed.startTime);
                            const startUtc = startDate.toISOString().replace('T', ' ').substring(0, 19) + ' UTC';
                            const startLocal = startDate.toLocaleString();
                            formattedDescription += `<div class="mb-2"><strong>Start Time:</strong> ${startUtc}<br><small class="text-muted" style="font-size: 0.875rem;">${startLocal} local</small></div>`;
                        }
                        
                        // Kp Index values
                        if (parsed.allKpIndex && Array.isArray(parsed.allKpIndex) && parsed.allKpIndex.length > 0) {
                            formattedDescription += '<div class="mb-2"><strong>Kp Index Readings:</strong><ul class="mb-0 mt-1" style="padding-left: 1.5rem;">';
                            parsed.allKpIndex.forEach(kp => {
                                let kpTimeStr = 'Unknown time';
                                if (kp.observedTime) {
                                    const kpDate = new Date(kp.observedTime);
                                    const kpUtc = kpDate.toISOString().replace('T', ' ').substring(0, 19) + ' UTC';
                                    const kpLocal = kpDate.toLocaleString();
                                    kpTimeStr = `${kpUtc} (${kpLocal} local)`;
                                }
                                const kpValue = kp.kpIndex != null ? kp.kpIndex.toFixed(1) : 'N/A';
                                const kpSource = kp.source || 'Unknown';
                                formattedDescription += `<li>Kp ${kpValue} at ${kpTimeStr} (Source: ${escapeHtml(kpSource)})</li>`;
                            });
                            formattedDescription += '</ul></div>';
                            
                            // Calculate max Kp
                            const kpVals = parsed.allKpIndex.map(k => k.kpIndex).filter(k => k != null);
                            if (kpVals.length > 0) {
                                const maxKp = Math.max(...kpVals);
                                formattedDescription += `<div class="mb-2"><strong>Maximum Kp:</strong> <span class="badge bg-warning">${maxKp.toFixed(1)}</span></div>`;
                            }
                        }
                        
                        // Linked Events
                        if (parsed.linkedEvents && Array.isArray(parsed.linkedEvents) && parsed.linkedEvents.length > 0) {
                            formattedDescription += '<div class="mb-2"><strong>Linked Events:</strong><ul class="mb-0 mt-1" style="padding-left: 1.5rem;">';
                            parsed.linkedEvents.forEach(linked => {
                                if (linked.activityID) {
                                    formattedDescription += `<li><code>${escapeHtml(linked.activityID)}</code></li>`;
                                }
                            });
                            formattedDescription += '</ul></div>';
                        }
                        
                        // DONKI Link
                        if (parsed.link) {
                            formattedDescription += `<div class="mb-2"><strong>DONKI Link:</strong> <a href="${escapeHtml(parsed.link)}" target="_blank" class="text-primary">View on NASA DONKI <i class="fas fa-external-link-alt fa-sm"></i></a></div>`;
                        }
                        
                        // Submission Time
                        if (parsed.submissionTime) {
                            const subDate = new Date(parsed.submissionTime);
                            const subUtc = subDate.toISOString().replace('T', ' ').substring(0, 19) + ' UTC';
                            const subLocal = subDate.toLocaleString();
                            formattedDescription += `<div class="mb-2"><small class="text-muted">Submitted: ${subUtc} (${subLocal} local)</small></div>`;
                        }
                        
                        formattedDescription += '</div>';
                    } else {
                        // Not geomagnetic storm JSON, or doesn't have expected structure
                        formattedDescription = escapeHtml(descriptionText).replace(/\|/g, '<br>• ').replace(/\n\n+/g, '<br><br>').replace(/\n/g, '<br>');
                    }
                } catch (e) {
                    // Not valid JSON, treat as regular text
                    formattedDescription = escapeHtml(descriptionText).replace(/\|/g, '<br>• ').replace(/\n\n+/g, '<br><br>').replace(/\n/g, '<br>');
                }
            } else {
                // Not JSON, treat as regular text
                formattedDescription = escapeHtml(descriptionText).replace(/\|/g, '<br>• ').replace(/\n\n+/g, '<br><br>').replace(/\n/g, '<br>');
            }
            
            html += `<dt class="col-sm-4" style="color: var(--text-muted); vertical-align: top; padding-top: 0.5rem;">Event Details:</dt><dd class="col-sm-8" style="color: var(--text-primary); word-wrap: break-word; max-width: 100%; overflow-wrap: break-word; padding-top: 0.5rem; line-height: 1.6; white-space: normal;">${formattedDescription}</dd>`;
        }
        
        // Add impact times for flares
        if (eventCategory === 'flare' || eventData.type === 'solar_flare' || eventData.type === 'solar_event') {
            const impactTimes = window.calculateImpactTimes ? window.calculateImpactTimes(eventData.time || eventData.peak_time, null) : null;
            if (impactTimes && impactTimes.light && impactTimes.plasma) {
                const now = new Date();
                const lightPast = impactTimes.light < now;
                const plasmaPast = impactTimes.plasma < now;
                
                html += '<hr style="border-color: var(--border-color);">';
                html += '<h6 class="mb-2" style="color: var(--text-primary);"><i class="fas fa-clock me-2"></i>Earth arrival</h6>';
                html += '<dl class="row mb-0">';
                html += `<dt class="col-sm-4" style="color: var(--text-muted);">Light/Radiation:</dt><dd class="col-sm-8" style="color: var(--text-primary);">${window.formatImpactTime ? window.formatImpactTime(impactTimes.light, lightPast) : impactTimes.light.toLocaleString()}</dd>`;
                html += `<dt class="col-sm-4" style="color: var(--text-muted);">Plasma/CME:</dt><dd class="col-sm-8" style="color: var(--text-primary);">${window.formatImpactTime ? window.formatImpactTime(impactTimes.plasma, plasmaPast) : impactTimes.plasma.toLocaleString()} <small class="text-muted">(assumes 500 km/s when no measured CME speed is attached)</small></dd>`;
                const sepEstimates = impactTimes.sep || {};
                const sep10 = sepEstimates['10'];
                if (sep10 && sep10.impactTime instanceof Date && !Number.isNaN(sep10.impactTime.getTime())) {
                    const sep10Past = sep10.impactTime < now;
                    html += `<dt class="col-sm-4" style="color: var(--text-muted);">SEP ≥10 MeV:</dt><dd class="col-sm-8" style="color: var(--text-primary);">${window.formatImpactTime ? window.formatImpactTime(sep10.impactTime, sep10Past) : sep10.impactTime.toLocaleString()} <small class="text-muted">(relativistic estimate)</small></dd>`;
                }
                const sep100 = sepEstimates['100'];
                if (sep100 && sep100.impactTime instanceof Date && !Number.isNaN(sep100.impactTime.getTime())) {
                    const sep100Past = sep100.impactTime < now;
                    html += `<dt class="col-sm-4" style="color: var(--text-muted);">SEP ≥100 MeV:</dt><dd class="col-sm-8" style="color: var(--text-primary);">${window.formatImpactTime ? window.formatImpactTime(sep100.impactTime, sep100Past) : sep100.impactTime.toLocaleString()} <small class="text-muted">(relativistic estimate)</small></dd>`;
                }
                html += '</dl>';
            }
        }
        
        html += '</dl>';
        
        // Display images/GIFs and external links
        html += '<hr style="border-color: var(--border-color);">';
        html += '<h6 class="mb-2" style="color: var(--text-primary);"><i class="fas fa-images me-2"></i>Related Images & Links</h6>';
        
        // External image viewers
        if (eventData.helioviewer_url || eventData.cruiser_url) {
            html += '<div class="mb-2">';
            if (eventData.helioviewer_url) {
                html += `<a href="${eventData.helioviewer_url}" target="_blank" class="btn btn-sm btn-outline-primary me-2 mb-1"><i class="fas fa-external-link-alt me-1"></i>View on Helioviewer</a>`;
            }
            if (eventData.cruiser_url) {
                html += `<a href="${eventData.cruiser_url}" target="_blank" class="btn btn-sm btn-outline-primary me-2 mb-1"><i class="fas fa-external-link-alt me-1"></i>View on Cruiser</a>`;
            }
            html += '</div>';
        }
        
        if (eventData.images && eventData.images.length > 0) {
            // Group images by source
            const imagesBySource = {};
            eventData.images.forEach((img) => {
                const preferredUrl = window.getPreferredSolarImageUrl ? window.getPreferredSolarImageUrl(img) : (img.url || img.local_path);
                if (!preferredUrl) {
                    return;
                }
                
                // Extract source info
                let sourceKey = 'Other';
                let sourceLabel = 'Other';
                
                if (img.source) {
                    sourceLabel = img.source;
                    sourceKey = img.source;
                } else if (preferredUrl) {
                    try {
                        const urlObj = new URL(preferredUrl.startsWith('http') ? preferredUrl : window.location.origin + preferredUrl);
                        const hostname = urlObj.hostname;
                        
                        // Try to extract instrument from path
                        const path = urlObj.pathname.toLowerCase();
                        let instrument = null;
                        const instruments = ['lasco', 'ccor', 'eit', 'euvi', 'suvi', 'hmi', 'aia', 'fsi'];
                        for (const inst of instruments) {
                            if (path.includes(inst)) {
                                instrument = inst.toUpperCase();
                                break;
                            }
                        }
                        
                        sourceKey = hostname + (instrument ? ' -> ' + instrument : '');
                        sourceLabel = hostname + (instrument ? ' -> ' + instrument : '');
                    } catch (e) {
                        sourceKey = 'Other';
                        sourceLabel = 'Other';
                    }
                }
                
                if (!imagesBySource[sourceKey]) {
                    imagesBySource[sourceKey] = {
                        label: sourceLabel,
                        images: []
                    };
                }
                
                imagesBySource[sourceKey].images.push({
                    url: preferredUrl,
                    img: img
                });
            });
            
            const sourceKeys = Object.keys(imagesBySource);
            
            if (sourceKeys.length > 1) {
                // Multiple sources - show tabs
                html += '<ul class="nav nav-tabs mb-3" id="solarEventImageTabs" role="tablist">';
                sourceKeys.forEach((sourceKey, idx) => {
                    const isActive = idx === 0 ? 'active' : '';
                    const tabId = 'tab-' + sourceKey.replace(/[^a-zA-Z0-9]/g, '-');
                    html += `<li class="nav-item" role="presentation">`;
                    html += `<button class="nav-link ${isActive}" id="${tabId}-tab" data-bs-toggle="tab" data-bs-target="#${tabId}" type="button" role="tab">${escapeHtml(imagesBySource[sourceKey].label)}</button>`;
                    html += `</li>`;
                });
                html += '</ul>';
                
                html += '<div class="tab-content" id="solarEventImageTabContent">';
                sourceKeys.forEach((sourceKey, idx) => {
                    const isActive = idx === 0 ? 'show active' : '';
                    const tabId = 'tab-' + sourceKey.replace(/[^a-zA-Z0-9]/g, '-');
                    html += `<div class="tab-pane fade ${isActive}" id="${tabId}" role="tabpanel">`;
                    html += '<div class="solar-event-image-grid">';
                    imagesBySource[sourceKey].images.forEach((imgData) => {
                        const cleanUrl = imgData.url.replace(/"/g, '&quot;');
                        const label = solarImageLabel(imgData.img);
                        html += `<button type="button" class="solar-event-modal-thumb" data-image-url="${cleanUrl}" data-image-title="${escapeHtml(label)}">`;
                        html += `<img src="${cleanUrl}" alt="${escapeHtml(label)}">`;
                        html += `<span>${escapeHtml(label)}</span>`;
                        html += '</button>';
                    });
                    html += '</div></div>';
                });
                html += '</div>';
            } else {
                const sourceKey = sourceKeys[0];
                html += '<div class="solar-event-image-grid">';
                imagesBySource[sourceKey].images.forEach((imgData) => {
                    const cleanUrl = imgData.url.replace(/"/g, '&quot;');
                    const label = solarImageLabel(imgData.img);
                    html += `<button type="button" class="solar-event-modal-thumb" data-image-url="${cleanUrl}" data-image-title="${escapeHtml(label)}">`;
                    html += `<img src="${cleanUrl}" alt="${escapeHtml(label)}">`;
                    html += `<span>${escapeHtml(label)}</span>`;
                    html += '</button>';
                });
                html += '</div>';
            }
        } else if (!eventData.helioviewer_url && !eventData.cruiser_url) {
            html += '<p class="text-muted small mb-0">No images available for this event.</p>';
        }
        
        html += '</div></div></div>';
        html += '</div>';
        
        $('#solarEventModalContent').html(html);
        $('#solarEventModalContent').off('click.solarThumb').on('click.solarThumb', '.solar-event-modal-thumb', function(e) {
            e.preventDefault();
            e.stopPropagation();
            const url = $(this).attr('data-image-url');
            const title = $(this).attr('data-image-title') || 'Solar image';
            const pane = $(this).closest('.tab-pane');
            const scope = pane.length ? pane : $('#solarEventModalContent');
            const gallery = [];
            scope.find('.solar-event-modal-thumb').each(function() {
                gallery.push({
                    image_url: $(this).attr('data-image-url'),
                    image_type: $(this).attr('data-image-title') || 'Solar image'
                });
            });
            if (window.openImageViewerWithGallery && gallery.length) {
                window.openImageViewerWithGallery(url, title, gallery);
            } else if (window.openLightbox) {
                window.openLightbox(null, 'image', url, title);
            }
        });
        
        $('#solarEventModal').modal('show');
    };
})();