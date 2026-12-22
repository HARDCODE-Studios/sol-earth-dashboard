/**
 * Earthquakes Component
 * Handles earthquake data loading, rendering, and matching with solar events
 */
(function() {
    'use strict';
    
    // Helper function to calculate antipodal point (opposite side of Earth)
    function getAntipodalPoint(lat, lon) {
        return {
            latitude: -lat,
            longitude: lon > 0 ? lon - 180 : lon + 180
        };
    }
    
    // Helper function to calculate distance between two points on Earth (Haversine formula)
    function calculateDistance(lat1, lon1, lat2, lon2) {
        const R = 6371; // Earth's radius in km
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                  Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                  Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }
    
    // Function to detect entry/exit earthquake pairs
    // Entry/Exit theory: When a solar impact (CME/flare plasma) passes through Earth,
    // it can cause earthquakes at both the entry point (sun-facing side) and exit point (opposite side).
    // Entry is typically stronger and occurs on the sun-facing side, exit is typically weaker on the opposite side.
    function detectEntryExitPairs(earthquakes) {
        if (!earthquakes || earthquakes.length < 2) return {};
        
        const pairs = {};
        const processed = new Set();
        
        // Sort by time (oldest first)
        const sorted = [...earthquakes].sort((a, b) => {
            const timeA = a.event_time ? new Date(a.event_time).getTime() : 0;
            const timeB = b.event_time ? new Date(b.event_time).getTime() : 0;
            return timeA - timeB;
        });
        
        for (let i = 0; i < sorted.length; i++) {
            if (processed.has(i)) continue;
            
            const eq1 = sorted[i];
            if (!eq1.latitude || !eq1.longitude || !eq1.event_time) continue;
            
            // Entry point must be sun-facing
            if (!eq1.sun_facing_daylight && !eq1.sun_facing_subsolar) continue;
            
            const time1 = new Date(eq1.event_time).getTime();
            const antipodal1 = getAntipodalPoint(eq1.latitude, eq1.longitude);
            
            // Look for potential exit point within 1-6 hours
            for (let j = i + 1; j < sorted.length; j++) {
                if (processed.has(j)) continue;
                
                const eq2 = sorted[j];
                if (!eq2.latitude || !eq2.longitude || !eq2.event_time) continue;
                
                const time2 = new Date(eq2.event_time).getTime();
                const timeDiff = time2 - time1;
                const hoursDiff = timeDiff / (1000 * 60 * 60);
                
                // Check if within 1-6 hours window
                if (hoursDiff >= 1 && hoursDiff <= 6) {
                    // Calculate distance from eq2 to antipodal point of eq1
                    const distanceToAntipodal = calculateDistance(
                        eq2.latitude, eq2.longitude,
                        antipodal1.latitude, antipodal1.longitude
                    );
                    
                    // If within 2000km of antipodal point, consider it a pair
                    // Exit point should be on the opposite side (not sun-facing)
                    if (distanceToAntipodal <= 2000) {
                        // Entry point is usually stronger and is sun-facing (eq1)
                        // Exit point is usually weaker and is on opposite side
                        const mag1 = eq1.magnitude || 0;
                        const mag2 = eq2.magnitude || 0;
                        
                        // Entry should be the stronger, sun-facing earthquake
                        let entryEq, exitEq;
                        // Prefer eq1 as entry since it's sun-facing, but if eq2 is much stronger, use it
                        if (mag1 >= mag2 || (mag2 - mag1) < 0.5) {
                            entryEq = eq1;
                            exitEq = eq2;
                        } else {
                            // If eq2 is significantly stronger but eq1 is sun-facing,
                            // still use eq1 as entry (entry must be sun-facing)
                            entryEq = eq1;
                            exitEq = eq2;
                        }
                        
                        // Store the pair
                        const entryId = entryEq.id || entryEq.usgs_event_id;
                        const exitId = exitEq.id || exitEq.usgs_event_id;
                        
                        pairs[entryId] = { type: 'entry', pairId: exitId, distance: distanceToAntipodal, timeDiff: hoursDiff };
                        pairs[exitId] = { type: 'exit', pairId: entryId, distance: distanceToAntipodal, timeDiff: hoursDiff };
                        
                        processed.add(i);
                        processed.add(j);
                        break; // Found a pair, move to next earthquake
                    }
                } else if (hoursDiff > 6) {
                    // Too far apart in time, stop searching
                    break;
                }
            }
        }
        
        return pairs;
    }
    
    // Match earthquakes with flares/CMEs
    function matchEarthquakesWithFlares(earthquakes, solarEvents) {
        const matches = {};
        
        if (!earthquakes || !solarEvents || earthquakes.length === 0 || solarEvents.length === 0) {
            return matches;
        }
        
        earthquakes.forEach(eq => {
            // Only match sun-facing earthquakes
            if (!eq.sun_facing_daylight && !eq.sun_facing_subsolar) {
                return;
            }
            
            const eqId = eq.id || eq.usgs_event_id;
            const eqTime = eq.event_time ? new Date(eq.event_time) : null;
            if (!eqTime || isNaN(eqTime.getTime())) {
                return;
            }
            
            let bestMatch = null;
            let bestScore = 0;
            
            solarEvents.forEach(event => {
                // Only consider flares and CMEs
                const eventType = (event.event_type || '').toLowerCase();
                if (!eventType.includes('flare') && !eventType.includes('cme')) {
                    return;
                }
                
                const eventTime = event.peak_time || event.start_time;
                if (!eventTime) return;
                
                const eventDate = new Date(eventTime);
                if (isNaN(eventDate.getTime())) return;
                
                // Event must occur before earthquake
                if (eventDate >= eqTime) return;
                
                let impactTime = null;
                let timeWindowHours = 48; // Default window
                
                // For CMEs, calculate impact time based on CME speed
                if (eventType.includes('cme') || (event.cme_speed_kms && parseFloat(event.cme_speed_kms) > 0)) {
                    const cmeSpeed = event.cme_speed_kms ? parseFloat(event.cme_speed_kms) : 500;
                    const impactTimes = window.calculateImpactTimes ? window.calculateImpactTimes(eventTime, cmeSpeed) : null;
                    if (impactTimes && impactTimes.plasma) {
                        impactTime = new Date(impactTimes.plasma);
                        timeWindowHours = 72; // Wider window for CMEs (1-4 days typical)
                    }
                } else if (eventType.includes('flare') && event.intensity) {
                    // For flares, check if it had a CME
                    // If intensity is X or M class, likely to have CME, use 48-96 hour window
                    const intensity = (event.intensity || '').toUpperCase();
                    const flareClass = intensity.charAt(0);
                    if (flareClass === 'X' || flareClass === 'M') {
                        // Assume CME impact time (1-4 days)
                        const cmeSpeed = 500; // Default CME speed
                        const impactTimes = window.calculateImpactTimes ? window.calculateImpactTimes(eventTime, cmeSpeed) : null;
                        if (impactTimes && impactTimes.plasma) {
                            impactTime = new Date(impactTimes.plasma);
                            timeWindowHours = 96; // Wider window for X/M class flares with likely CMEs
                        } else {
                            // No CME, but flare radiation impact (minutes to hours)
                            impactTime = new Date(eventDate.getTime() + (8.3 * 60 * 1000)); // Light speed impact
                            timeWindowHours = 24; // Shorter window for radiation-only
                        }
                    } else {
                        // Smaller flares, radiation impact only
                        impactTime = new Date(eventDate.getTime() + (8.3 * 60 * 1000)); // Light speed impact
                        timeWindowHours = 12; // Very short window for small flares
                    }
                }
                
                if (!impactTime || isNaN(impactTime.getTime())) return;
                
                // Calculate time difference between earthquake and impact time
                const timeDiffMs = Math.abs(eqTime.getTime() - impactTime.getTime());
                const timeDiffHours = timeDiffMs / (1000 * 60 * 60);
                
                // Earthquake should occur within time window after impact
                if (timeDiffHours > timeWindowHours) return;
                
                // Score based on intensity and time proximity
                const intensity = event.intensity || '';
                const intensityValue = parseFloat(intensity.replace(/[^0-9.]/g, '')) || 0;
                const flareClass = intensity.charAt(0).toUpperCase();
                let intensityScore = 0;
                
                if (flareClass === 'X') intensityScore = 10;
                else if (flareClass === 'M') intensityScore = 7;
                else if (flareClass === 'C') intensityScore = 4;
                
                const proximityScore = Math.max(0, 10 - (timeDiffHours / timeWindowHours) * 10);
                const totalScore = intensityScore + proximityScore;
                
                if (totalScore > bestScore) {
                    bestScore = totalScore;
                    bestMatch = event;
                }
            });
            
            if (bestMatch && bestScore >= 5) { // Minimum score threshold
                matches[eqId] = bestMatch;
            }
        });
        
        return matches;
    }
    
    // Table Rendering
    function renderEarthquakesTable(data, solarEventsData = {}) {
        // Access escapeHtml from parent scope (dashboard.js)
        const escapeHtml = window.escapeHtml || function(value) {
            if (value === null || value === undefined) return '';
            return String(value)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        };
        
        // PRESERVE FILTER STATE BEFORE RENDERING
        // Always read filter state from DOM to ensure filters persist during auto-refresh
        const $sunFacingToggle = $('#toggle-sun-facing-earthquakes');
        // Check both class and button state to ensure we get the correct state
        const sunFacingActive = $sunFacingToggle.length > 0 && (
            $sunFacingToggle.hasClass('active') || 
            $sunFacingToggle.hasClass('btn-success') ||
            $sunFacingToggle.find('.sun-facing-icon-on').is(':visible')
        );
        const $magnitudeInput = $('#magnitude-filter-input');
        const $magnitudeDisplay = $('#magnitude-filter-display');
        // Read values - prefer input if visible, otherwise display
        const magnitudeInputValue = $magnitudeInput.length > 0 ? $magnitudeInput.val() : '';
        const magnitudeDisplayValue = $magnitudeDisplay.length > 0 ? $magnitudeDisplay.text().trim() : '';
        
        // Determine current magnitude filter value (prefer input if it exists, otherwise display)
        let minMagnitude = 1.0;
        if (magnitudeInputValue && magnitudeInputValue !== '' && !isNaN(parseFloat(magnitudeInputValue))) {
            minMagnitude = parseFloat(magnitudeInputValue);
        } else if (magnitudeDisplayValue && magnitudeDisplayValue !== '' && !isNaN(parseFloat(magnitudeDisplayValue))) {
            minMagnitude = parseFloat(magnitudeDisplayValue);
        }
        // Ensure magnitude is within valid range
        if (minMagnitude < 0.1) minMagnitude = 0.1;
        if (minMagnitude > 9.9) minMagnitude = 9.9;
        
        // Get depth filter value - always read from DOM
        const $depthInput = $('#depth-filter-input');
        const $depthDisplay = $('#depth-filter-display');
        const depthInputValue = $depthInput.length > 0 ? $depthInput.val() : '';
        let depthDisplayValue = $depthDisplay.length > 0 ? $depthDisplay.text().trim() : '';
        
        // Remove "km" suffix from display value if present
        depthDisplayValue = depthDisplayValue.replace(/\s*km\s*$/i, '').trim();
        
        // Determine current depth filter value (prefer input if it exists, otherwise display)
        let maxDepth = null; // null means no filter
        if (depthInputValue && depthInputValue !== '' && !isNaN(parseFloat(depthInputValue))) {
            maxDepth = parseFloat(depthInputValue);
        } else if (depthDisplayValue && depthDisplayValue !== '' && depthDisplayValue !== '∞' && !isNaN(parseFloat(depthDisplayValue))) {
            maxDepth = parseFloat(depthDisplayValue);
        }
        // Ensure depth is within valid range (0-700 km)
        if (maxDepth !== null) {
            if (maxDepth < 0) maxDepth = 0;
            if (maxDepth > 700) maxDepth = 700;
        }
        
        // RESTORE FILTER STATE AFTER DETERMINING VALUES
        // Ensure display and input stay in sync with preserved values
        if ($magnitudeDisplay.is(':visible') && magnitudeDisplayValue && magnitudeDisplayValue !== '') {
            // Only update if display is visible and has a value
            const formattedMag = minMagnitude.toFixed(1);
            if ($magnitudeDisplay.text().trim() !== formattedMag) {
                $magnitudeDisplay.text(formattedMag);
            }
        }
        // Ensure input has the value (even if hidden)
        if (magnitudeInputValue && magnitudeInputValue !== '' && !isNaN(parseFloat(magnitudeInputValue))) {
            if ($magnitudeInput.val() !== minMagnitude.toFixed(1)) {
                $magnitudeInput.val(minMagnitude.toFixed(1));
            }
        } else {
            // If input is empty but display has value, sync them
            if (magnitudeDisplayValue && magnitudeDisplayValue !== '' && !isNaN(parseFloat(magnitudeDisplayValue))) {
                $magnitudeInput.val(minMagnitude.toFixed(1));
            }
        }
        
        // Sync depth filter display and input
        if (maxDepth === null) {
            // No depth filter - show infinity symbol
            if ($depthDisplay.is(':visible')) {
                const currentText = $depthDisplay.text().trim().replace(/\s*km\s*$/i, '').trim();
                if (currentText !== '∞') {
                    $depthDisplay.text('∞').css('color', 'var(--text-muted)');
                }
            }
            if ($depthInput.val() !== '') {
                $depthInput.val('');
            }
        } else {
            // Depth filter is set - add "km" suffix to display
            const depthStr = maxDepth.toFixed(0);
            const depthDisplayText = depthStr + ' km';
            if ($depthDisplay.is(':visible')) {
                const currentText = $depthDisplay.text().trim().replace(/\s*km\s*$/i, '').trim();
                if (currentText !== depthStr && currentText !== '∞') {
                    $depthDisplay.text(depthDisplayText);
                    // Update color
                    if (typeof window.updateDepthColor === 'function') {
                        window.updateDepthColor($depthDisplay, maxDepth);
                    } else {
                        // Fallback color update
                        const d = parseFloat(maxDepth);
                        const light = document.documentElement.getAttribute('data-theme') === 'light';
                        if (d <= 35) {
                            $depthDisplay.css('color', light ? '#b91c1c' : '#f87171');
                        } else if (d <= 70) {
                            $depthDisplay.css('color', light ? '#c2410c' : '#fb923c');
                        } else if (d <= 300) {
                            $depthDisplay.css('color', light ? '#a16207' : '#fbbf24');
                        } else {
                            $depthDisplay.css('color', light ? '#0e7490' : '#22d3ee');
                        }
                    }
                }
            }
            if ($depthInput.val() !== depthStr) {
                $depthInput.val(depthStr);
            }
        }
        
        if (!data || data.length === 0) {
            $('#earthquakes-table').html('<div class="p-3 text-center text-muted">No earthquake data available</div>');
            return;
        }
        
        // Use preserved filter state
        const sunFacingOnly = sunFacingActive;
        
        let filteredData = data;
        if (sunFacingOnly) {
            filteredData = filteredData.filter(eq => eq.sun_facing_daylight === 1 || eq.sun_facing_subsolar === 1);
        }
        
        // Filter by magnitude
        filteredData = filteredData.filter(eq => {
            const mag = parseFloat(eq.magnitude) || 0;
            return mag >= minMagnitude;
        });
        
        // Filter by depth (if filter is set)
        if (maxDepth !== null) {
            filteredData = filteredData.filter(eq => {
                const depth = eq.depth != null && !isNaN(eq.depth) ? parseFloat(eq.depth) : null;
                if (depth === null) return false; // Exclude earthquakes without depth data
                return depth <= maxDepth;
            });
        }
        
        if (filteredData.length === 0) {
            let filterText = '';
            if (sunFacingOnly) filterText += 'sun-facing ';
            if (minMagnitude > 0.1) filterText += 'magnitude ≥ ' + minMagnitude.toFixed(1);
            if (maxDepth !== null) {
                if (filterText) filterText += ', ';
                filterText += 'depth ≤ ' + maxDepth.toFixed(0) + 'km';
            }
            $('#earthquakes-table').html('<div class="p-3 text-center text-muted">No ' + filterText + ' earthquake data available</div>');
            return;
        }
        
        let html = '<table class="table table-hover table-sm">';
        html += '<thead><tr>';
        html += '<th>Time</th><th>Magnitude</th><th>Location</th><th>Depth</th>';
        html += '</tr></thead><tbody>';
        
        filteredData.forEach((eq, index) => {
            const colorClass = window.getEarthquakeColorClass ? window.getEarthquakeColorClass(eq.magnitude) : '';
            const eventDate = eq.event_time ? new Date(eq.event_time) : null;
            const time = eventDate && !isNaN(eventDate.getTime()) ? eventDate.toLocaleString() : 'Invalid Date';
            const depth = eq.depth != null && !isNaN(eq.depth) ? parseFloat(eq.depth).toFixed(1) + ' km' : 'N/A';
            const magnitude = eq.magnitude != null && !isNaN(eq.magnitude) ? parseFloat(eq.magnitude).toFixed(1) : 'N/A';
            const eqId = eq.id || eq.usgs_event_id;
            
            // Location cell with tooltip only on location
            const locationText = escapeHtml(eq.place || 'Unknown');
            const locationCell = `<td class="text-truncate location-cell" style="max-width: 200px;" data-bs-toggle="tooltip" data-bs-placement="top" title="${locationText}">${locationText}</td>`;
            
            // Make row clickable to open earthquake modal
            const eqDataAttr = escapeHtml(JSON.stringify({
                id: eqId,
                magnitude: eq.magnitude,
                place: eq.place,
                event_time: eq.event_time,
                latitude: eq.latitude,
                longitude: eq.longitude,
                depth: eq.depth,
                type: 'earthquake'
            }));
            
            html += `<tr class="${colorClass} clickable-earthquake-row" data-earthquake-id="${eqId}" data-earthquake-data="${eqDataAttr}" style="cursor: pointer;">`;
            html += `<td>${time}</td>`;
            html += `<td><strong>${magnitude}</strong></td>`;
            html += locationCell;
            html += `<td>${depth}</td>`;
            html += '</tr>';
        });
        
        html += '</tbody></table>';
        $('#earthquakes-table').html(html);
        
        // Reinitialize tooltips for location cells only
        if (typeof window.initializeTooltips === 'function') {
            window.initializeTooltips();
        } else {
            $('.location-cell[data-bs-toggle="tooltip"]').tooltip();
            $('#magnitude-filter-display[data-bs-toggle="tooltip"]').tooltip();
            $('#depth-filter-display[data-bs-toggle="tooltip"]').tooltip();
        }
        
        // Re-highlight glossary terms
        setTimeout(() => {
            if (typeof window.highlightGlossaryTerms === 'function') {
                window.highlightGlossaryTerms();
            }
        }, 100);
    }
    
    // Expose functions to window
    window.loadEarthquakes = function(showLoading = false) {
        // Access currentDateRange and updateStatus from parent scope
        // These will be available when dashboard.js loads
        // Always use current time for end date to get latest earthquakes
        const now = new Date();
        const currentDateRange = window.currentDateRange || {
            start: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
            end: now.toISOString().split('T')[0] + ' ' + now.toTimeString().split(' ')[0]
        };
        
        // Update end date to current time to ensure we get latest data
        if (window.currentDateRange) {
            window.currentDateRange.end = now.toISOString().split('T')[0] + ' ' + now.toTimeString().split(' ')[0];
        }
        
        const updateStatus = window.updateStatus || function(elementId, status) {
            const $el = $('#' + elementId);
            $el.removeClass('active updating error');
            if (status === 'active') {
                $el.addClass('active').attr('title', 'Last updated: ' + new Date().toLocaleTimeString());
            } else if (status === 'updating') {
                $el.addClass('updating');
            } else if (status === 'error') {
                $el.addClass('error');
            }
        };
        
        if (showLoading) {
            updateStatus('status-earthquakes', 'updating');
            $('#earthquakes-table').addClass('loading');
        }
        
        // Load both earthquakes and solar events for matching
        $.when(
            $.ajax({
                url: 'api/get_earthquakes.php',
                method: 'GET',
                data: {
                    start_date: currentDateRange.start,
                    end_date: currentDateRange.end,
                    limit: 100,
                    _t: Date.now()
                },
                cache: false,
                dataType: 'json'
            }),
            $.ajax({
                url: 'api/get_solar_events.php',
                method: 'GET',
                data: {
                    start_date: currentDateRange.start,
                    end_date: currentDateRange.end,
                    limit: 100,
                    _t: Date.now()
                },
                cache: false,
                dataType: 'json'
            })
        ).done(function(eqResponse, seResponse) {
            // $.when() passes responses as [data, textStatus, jqXHR] arrays
            const eqData = Array.isArray(eqResponse) ? eqResponse[0] : eqResponse;
            const seData = Array.isArray(seResponse) ? seResponse[0] : seResponse;
            
            const earthquakes = eqData && eqData.success ? eqData.data : [];
            const solarEvents = seData && seData.success ? seData.data : {};
            
            renderEarthquakesTable(earthquakes, solarEvents);
            updateStatus('status-earthquakes', 'active');
        }).fail(function() {
            updateStatus('status-earthquakes', 'error');
        }).always(function() {
            $('#earthquakes-table').removeClass('loading');
        });
    };
    
    // Reload the latest stored events; source ingestion runs on the hosting schedule.
    window.refreshEarthquakes = function() {
        window.loadEarthquakes(true);
    };

    window.renderEarthquakesTable = renderEarthquakesTable;
    window.matchEarthquakesWithFlares = matchEarthquakesWithFlares;
    window.detectEntryExitPairs = detectEntryExitPairs;
    window.getAntipodalPoint = getAntipodalPoint;
    window.calculateDistance = calculateDistance;
    
    // Initialize Magnitude Scales Modal
    window.initMagnitudeScalesModal = function() {
        // Magnitude scale data with color coding
        const magnitudeScales = [
            { min: 0, max: 2.9, category: 'Micro', color: '#28a745', bgColor: 'rgba(40, 167, 69, 0.1)', description: 'Generally not felt, but recorded by seismographs', frequency: 'Millions per year', effects: 'None felt by humans' },
            { min: 3.0, max: 3.9, category: 'Minor', color: '#17a2b8', bgColor: 'rgba(23, 162, 184, 0.1)', description: 'Often felt, but rarely causes damage', frequency: '~130,000 per year', effects: 'May be felt indoors, especially on upper floors' },
            { min: 4.0, max: 4.9, category: 'Light', color: '#17a2b8', bgColor: 'rgba(23, 162, 184, 0.15)', description: 'Noticeable shaking of indoor items, rattling noises', frequency: '~13,000 per year', effects: 'Windows, doors rattle; dishes may clink' },
            { min: 5.0, max: 5.9, category: 'Moderate', color: '#ffc107', bgColor: 'rgba(255, 193, 7, 0.2)', description: 'Can cause damage to poorly constructed buildings', frequency: '~1,300 per year', effects: 'Felt by all; some damage to weak structures' },
            { min: 6.0, max: 6.9, category: 'Strong', color: '#fd7e14', bgColor: 'rgba(253, 126, 20, 0.2)', description: 'Can be destructive in areas up to about 160 kilometers', frequency: '~130 per year', effects: 'Damage to well-built structures; felt over large area' },
            { min: 7.0, max: 7.9, category: 'Major', color: '#dc3545', bgColor: 'rgba(220, 53, 69, 0.2)', description: 'Can cause serious damage over larger areas', frequency: '~15 per year', effects: 'Serious damage over large areas; ground cracks' },
            { min: 8.0, max: 8.9, category: 'Great', color: '#721c24', bgColor: 'rgba(114, 28, 36, 0.25)', description: 'Can cause serious damage in areas several hundred kilometers across', frequency: '~1 per year', effects: 'Massive destruction; tsunamis possible' },
            { min: 9.0, max: 9.9, category: 'Great', color: '#721c24', bgColor: 'rgba(114, 28, 36, 0.3)', description: 'Devastating in areas several thousand kilometers across', frequency: '~1 per 20 years', effects: 'Near-total destruction; massive tsunamis' },
            { min: 10.0, max: 10.0, category: 'Epic', color: '#000000', bgColor: 'rgba(0, 0, 0, 0.3)', description: 'Theoretical maximum - never recorded', frequency: 'Never recorded', effects: 'Catastrophic global effects' }
        ];
        
        // Build magnitude scales table
        let scalesHtml = '<table class="table table-hover table-sm mb-0">';
        scalesHtml += '<thead><tr>';
        scalesHtml += '<th style="width: 15%;">Magnitude</th>';
        scalesHtml += '<th style="width: 12%;">Category</th>';
        scalesHtml += '<th style="width: 25%;">Description</th>';
        scalesHtml += '<th style="width: 15%;">Frequency</th>';
        scalesHtml += '<th style="width: 33%;">Effects</th>';
        scalesHtml += '</tr></thead><tbody>';
        
        magnitudeScales.forEach(scale => {
            const magnitudeRange = scale.min === scale.max 
                ? `M${scale.min.toFixed(1)}` 
                : `M${scale.min.toFixed(1)} - M${scale.max.toFixed(1)}`;
            
            scalesHtml += `<tr style="background-color: ${scale.bgColor}; border-left: 4px solid ${scale.color};">`;
            scalesHtml += `<td><strong style="color: ${scale.color};">${magnitudeRange}</strong></td>`;
            scalesHtml += `<td><span class="badge" style="background-color: ${scale.color}; color: white;">${scale.category}</span></td>`;
            scalesHtml += `<td>${scale.description}</td>`;
            scalesHtml += `<td><small>${scale.frequency}</small></td>`;
            scalesHtml += `<td><small>${scale.effects}</small></td>`;
            scalesHtml += '</tr>';
        });
        
        scalesHtml += '</tbody></table>';
        $('#magnitude-scales-table-container').html(scalesHtml);
        
        // Build effects table with more detailed information
        const effectsData = [
            {
                range: 'M < 3.0',
                color: '#28a745',
                felt: 'Not felt',
                damage: 'None',
                examples: 'Microseisms, mining blasts',
                energy: '< 1 ton TNT',
                notes: 'Recorded only by sensitive seismographs'
            },
            {
                range: 'M 3.0 - 3.9',
                color: '#17a2b8',
                felt: 'Rarely felt',
                damage: 'None',
                examples: 'Small local events',
                energy: '1-10 tons TNT',
                notes: 'May be noticed by people at rest on upper floors'
            },
            {
                range: 'M 4.0 - 4.9',
                color: '#17a2b8',
                felt: 'Felt by many',
                damage: 'Minor',
                examples: '2011 Virginia M5.8',
                energy: '10-1,000 tons TNT',
                notes: 'Windows rattle, dishes clink, hanging objects swing'
            },
            {
                range: 'M 5.0 - 5.9',
                color: '#ffc107',
                felt: 'Felt by all',
                damage: 'Moderate',
                examples: '2018 Alaska M7.1',
                energy: '1,000-100,000 tons TNT',
                notes: 'Some damage to weak structures; plaster cracks'
            },
            {
                range: 'M 6.0 - 6.9',
                color: '#fd7e14',
                felt: 'Felt over wide area',
                damage: 'Significant',
                examples: '1994 Northridge M6.7, 2011 Christchurch M6.3',
                energy: '100,000-10M tons TNT',
                notes: 'Damage to well-built structures; ground cracks'
            },
            {
                range: 'M 7.0 - 7.9',
                color: '#dc3545',
                felt: 'Felt over very large area',
                damage: 'Major',
                examples: '2010 Haiti M7.0, 2011 Japan M9.1',
                energy: '10M-1B tons TNT',
                notes: 'Serious damage; tsunamis possible; ground deformation'
            },
            {
                range: 'M 8.0 - 8.9',
                color: '#721c24',
                felt: 'Felt over extremely large area',
                damage: 'Great',
                examples: '2004 Sumatra M9.1, 2011 Japan M9.1',
                energy: '1B-100B tons TNT',
                notes: 'Massive destruction; large tsunamis; ground rupture'
            },
            {
                range: 'M ≥ 9.0',
                color: '#000000',
                felt: 'Global effects',
                damage: 'Catastrophic',
                examples: '1960 Chile M9.5 (largest recorded)',
                energy: '> 100B tons TNT',
                notes: 'Near-total destruction; massive tsunamis; global effects'
            }
        ];
        
        let effectsHtml = '<table class="table table-hover table-sm mb-0">';
        effectsHtml += '<thead><tr>';
        effectsHtml += '<th style="width: 12%;">Range</th>';
        effectsHtml += '<th style="width: 12%;">Felt</th>';
        effectsHtml += '<th style="width: 12%;">Damage</th>';
        effectsHtml += '<th style="width: 20%;">Examples</th>';
        effectsHtml += '<th style="width: 15%;">Energy Release</th>';
        effectsHtml += '<th style="width: 29%;">Notes</th>';
        effectsHtml += '</tr></thead><tbody>';
        
        effectsData.forEach(effect => {
            effectsHtml += `<tr style="border-left: 4px solid ${effect.color};">`;
            effectsHtml += `<td><strong style="color: ${effect.color};">${effect.range}</strong></td>`;
            effectsHtml += `<td>${effect.felt}</td>`;
            effectsHtml += `<td>${effect.damage}</td>`;
            effectsHtml += `<td><small>${effect.examples}</small></td>`;
            effectsHtml += `<td><small>${effect.energy}</small></td>`;
            effectsHtml += `<td><small>${effect.notes}</small></td>`;
            effectsHtml += '</tr>';
        });
        
        effectsHtml += '</tbody></table>';
        $('#magnitude-effects-table-container').html(effectsHtml);
        
        // Highlight glossary terms after rendering
        setTimeout(() => {
            if (typeof window.highlightGlossaryTerms === 'function') {
                window.highlightGlossaryTerms();
            }
        }, 100);
    };
    
    // Initialize event handlers immediately when script loads
    // Handle refresh button click
    $(document).off('click.refreshEarthquakes', '#btn-refresh-earthquakes')
               .on('click.refreshEarthquakes', '#btn-refresh-earthquakes', function(e) {
        e.preventDefault();
        e.stopPropagation();
        window.refreshEarthquakes();
        return false;
    });
    
    // Handle magnitude scales button click
    $(document).off('click.magnitudeScales', '#btn-magnitude-scales')
               .on('click.magnitudeScales', '#btn-magnitude-scales', function(e) {
        e.preventDefault();
        e.stopPropagation();
        
        // Initialize modal content if not already done
        if ($('#magnitude-scales-table-container').html() === '') {
            window.initMagnitudeScalesModal();
        }
        
        // Show modal
        $('#magnitudeScalesModal').modal('show');
        return false;
    });
    
    // Initialize modal when shown
    $(document).off('shown.bs.modal.magnitudeScales', '#magnitudeScalesModal')
               .on('shown.bs.modal.magnitudeScales', '#magnitudeScalesModal', function() {
        // Initialize content if not already done
        if ($('#magnitude-scales-table-container').html() === '') {
            window.initMagnitudeScalesModal();
        }
        
        // Highlight glossary terms
        setTimeout(() => {
            if (typeof window.highlightGlossaryTerms === 'function') {
                window.highlightGlossaryTerms();
            }
        }, 100);
    });
    
    // Handle flare badge clicks using document-level event delegation
    $(document).off('click.flareBadge', '#earthquakes-table .clickable-flare-badge')
               .on('click.flareBadge', '#earthquakes-table .clickable-flare-badge', function(e) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        
        let flareData = null;
        
        // Try to get data from attribute (since it's stored as JSON string)
        const dataAttr = $(this).attr('data-flare-data');
        if (dataAttr) {
            try {
                // Unescape HTML entities before parsing
                const unescaped = dataAttr.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
                flareData = JSON.parse(unescaped);
            } catch (err) {
                console.error('Error parsing flare data from attribute:', err, dataAttr);
                // Fallback to jQuery data method
                flareData = $(this).data('flare-data');
            }
        } else {
            // Fallback to jQuery data method
            flareData = $(this).data('flare-data');
        }
        
        if (flareData && typeof window.openFlareDetailsModal === 'function') {
            window.openFlareDetailsModal(flareData);
        } else if (flareData) {
            console.error('openFlareDetailsModal function not found. Available:', typeof window.openFlareDetailsModal);
        } else {
            console.error('No flare data found on badge. dataAttr:', dataAttr);
        }
        return false; // Prevent event bubbling
    });
    
    // Handle earthquake row clicks using document-level event delegation (but not on flare badges or location cells)
    $(document).off('click.earthquakeRow', '#earthquakes-table .clickable-earthquake-row')
               .on('click.earthquakeRow', '#earthquakes-table .clickable-earthquake-row', function(e) {
        // Don't open modal if clicking on a flare badge or its children
        if ($(e.target).closest('.clickable-flare-badge').length > 0) {
            return false;
        }
        
        // Don't open modal if clicking on location cell (which has tooltip)
        if ($(e.target).closest('.location-cell').length > 0) {
            return false;
        }
        
        e.preventDefault();
        e.stopPropagation();
        let eqData = null;
        
        // Get earthquake data from attribute
        const dataAttr = $(this).attr('data-earthquake-data');
        if (dataAttr) {
            try {
                // Unescape HTML entities before parsing
                const unescaped = dataAttr.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
                eqData = JSON.parse(unescaped);
            } catch (err) {
                console.error('Error parsing earthquake data from attribute:', err, dataAttr);
            }
        }
        
        if (eqData && typeof window.openEventDetailsModal === 'function') {
            window.openEventDetailsModal(eqData);
        } else if (eqData) {
            console.error('openEventDetailsModal function not found. Available on window:', typeof window.openEventDetailsModal);
        }
        return false; // Prevent event bubbling
    });
})();

