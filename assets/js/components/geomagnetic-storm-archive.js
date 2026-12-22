/**
 * Geomagnetic Storm Archive Component
 * Loads and displays historical geomagnetic storms with timeline visualization
 */

(function() {
    'use strict';
    
    let stormArchiveChart = null;
    let currentData = null;
    let currentStorms = [];
    let currentTimeframeMonths = 6; // Default to 6 months
    let currentMinStormLevel = 'all';
    let currentStartDate = null;
    let currentEndDate = null;
    let enabledStormLevels = {
        'none': true,
        'G1': true,
        'G2': true,
        'G3': true,
        'G4': true,
        'G5': true
    }; // Track which storm levels are enabled (all enabled by default)
    
    /**
     * Load storm archive data
     */
    function loadStormArchive() {
        const basePath = window.location.pathname.split('/').slice(0, -1).join('/') || '';
        const apiUrl = basePath + '/api/get_geomagnetic_storm_archive.php';
        
        // Build query parameters
        const params = {};
        if (currentStartDate && currentEndDate && currentTimeframeMonths === null) {
            // Custom date range is selected
            params.start_date = currentStartDate;
            params.end_date = currentEndDate;
        } else if (currentTimeframeMonths !== null && currentTimeframeMonths !== undefined && currentTimeframeMonths !== 'custom') {
            // Timeframe button is selected (not Custom)
            params.months = currentTimeframeMonths;
        } else if (!currentStartDate || !currentEndDate) {
            // Default to 6 months if nothing is selected
            params.months = 6;
        }
        // Note: We don't pass min_storm_level to API anymore - we filter client-side based on enabledStormLevels
        
        const queryString = Object.keys(params).map(key => `${key}=${encodeURIComponent(params[key])}`).join('&');
        const fullUrl = apiUrl + (queryString ? '?' + queryString : '');
        
        $.ajax({
            url: fullUrl,
            method: 'GET',
            dataType: 'json',
            cache: false,
            success: function(response) {
                if (response.success && response.data) {
                    currentData = response.data;
                    currentStorms = response.storms || [];
                    
                    // Update date range display
                    updateTimeframeDisplay(response.date_range);
                    
                    // Apply both filters: enabled storm levels AND minimum storm level
                    let filteredData = filterDataByStormLevels(currentData);
                    let filteredStorms = filterStormsByStormLevels(currentStorms);
                    
                    // Apply minimum storm level filter (for G-level buttons)
                    if (currentMinStormLevel !== 'all') {
                        filteredData = filterDataByMinStormLevel(filteredData, currentMinStormLevel);
                        filteredStorms = filterStormsByMinStormLevel(filteredStorms, currentMinStormLevel);
                    }
                    
                    // Render chart with filtered data
                    renderStormArchiveChart(filteredData, filteredStorms);
                    
                    // Render storm events table with filtered storms
                    renderStormEventsTable(filteredStorms);
                } else {
                    console.error('No storm archive data available', response);
                    const errorMsg = response.error || 'No storm archive data available';
                    showStormArchiveError(errorMsg);
                }
            },
            error: function(xhr, status, error) {
                console.error('Failed to load storm archive data:', status, error);
                let errorMsg = 'Failed to load storm archive data';
                try {
                    const errorResponse = JSON.parse(xhr.responseText);
                    if (errorResponse.error) {
                        errorMsg = errorResponse.error;
                    }
                } catch (e) {
                    if (xhr.status === 404) {
                        errorMsg = 'API endpoint not found. Please check the server configuration.';
                    } else if (xhr.status === 500) {
                        errorMsg = 'Server error. Please check the server logs.';
                    }
                }
                showStormArchiveError(errorMsg);
            }
        });
    }
    
    /**
     * Filter data by enabled storm levels
     */
    function filterDataByStormLevels(data) {
        if (!data || data.length === 0) return data;
        
        return data.filter(d => {
            const level = d.storm_level || 'none';
            return enabledStormLevels[level] === true;
        });
    }
    
    /**
     * Filter storms by enabled storm levels
     */
    function filterStormsByStormLevels(storms) {
        if (!storms || storms.length === 0) return storms;
        
        return storms.filter(storm => {
            const level = storm.max_storm_level || 'none';
            return enabledStormLevels[level] === true;
        });
    }
    
    /**
     * Filter data by minimum storm level (for G-level filter buttons)
     */
    function filterDataByMinStormLevel(data, minLevel) {
        if (!data || data.length === 0) return data;
        if (minLevel === 'all') return data;
        
        const levelThresholds = {
            'G1': 5,
            'G2': 6,
            'G3': 7,
            'G4': 8,
            'G5': 9
        };
        
        const minKp = levelThresholds[minLevel] || 5;
        
        // Return all data but mark which should be dimmed
        return data.map(d => {
            const shouldDim = d.kp < minKp;
            return {
                ...d,
                _dimmed: shouldDim
            };
        });
    }
    
    /**
     * Filter storms by minimum storm level (for G-level filter buttons)
     */
    function filterStormsByMinStormLevel(storms, minLevel) {
        if (!storms || storms.length === 0) return storms;
        if (minLevel === 'all') return storms;
        
        const levelThresholds = {
            'G1': 5,
            'G2': 6,
            'G3': 7,
            'G4': 8,
            'G5': 9
        };
        
        const minKp = levelThresholds[minLevel] || 5;
        
        return storms.filter(storm => {
            return (storm.peak_kp || 0) >= minKp;
        });
    }
    
    /**
     * Render the storm archive timeline chart
     */
    function renderStormArchiveChart(data, storms) {
        const ctx = document.getElementById('storm-archive-chart');
        if (!ctx) {
            console.error('Storm archive chart canvas not found');
            return;
        }
        
        // Destroy existing chart if it exists
        if (stormArchiveChart) {
            stormArchiveChart.destroy();
        }
        
        // Prepare labels (time)
        const labels = data.map(d => {
            const date = new Date(d.datetime);
            const month = date.toLocaleDateString('en-US', { month: 'short' });
            const day = date.getDate();
            const year = date.getFullYear();
            const time = date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
            
            // Show year if different from current year or if data spans multiple years
            if (date.getFullYear() !== new Date().getFullYear() || data.length > 0) {
                const firstYear = new Date(data[0].datetime).getFullYear();
                const lastYear = new Date(data[data.length - 1].datetime).getFullYear();
                if (firstYear !== lastYear || date.getFullYear() !== new Date().getFullYear()) {
                    return `${month} ${day}, ${year} ${time}`;
                }
            }
            return `${month} ${day}, ${time}`;
        });
        
        // Prepare data values (Kp)
        const kpValues = data.map(d => d.kp);
        
        // Prepare background colors based on storm level (dim if _dimmed flag is set)
        const backgroundColors = data.map(d => {
            let color = d.storm_color;
            // Dim out bars below the minimum storm level threshold (barely visible)
            if (d._dimmed) {
                // Convert color to rgba and reduce opacity to barely visible
                if (color === '#90EE90') return 'rgba(144, 238, 144, 0.05)'; // Light green - barely visible
                if (color === '#FFFF00') return 'rgba(255, 255, 0, 0.05)'; // Yellow - barely visible
                if (color === '#FFA500') return 'rgba(255, 165, 0, 0.05)'; // Orange - barely visible
                if (color === '#FF8C00') return 'rgba(255, 140, 0, 0.05)'; // Dark orange - barely visible
                if (color === '#FF0000') return 'rgba(255, 0, 0, 0.05)'; // Red - barely visible
                if (color === '#8B0000') return 'rgba(139, 0, 0, 0.05)'; // Dark red - barely visible
                // Generic dimming - 5% opacity (barely visible)
                return color + '0D'; // Add alpha channel (5% opacity in hex)
            }
            return color;
        });
        const borderColors = data.map(d => {
            let color = d.storm_color;
            if (d._dimmed) {
                // Dim borders too (barely visible)
                if (color === '#90EE90') return '#7ACC7A0D'; // 5% opacity
                if (color === '#FFFF00') return '#E6E6000D'; // 5% opacity
                if (color === '#FFA500') return '#E694000D'; // 5% opacity
                if (color === '#FF8C00') return '#E67C000D'; // 5% opacity
                if (color === '#FF0000') return '#E600000D'; // 5% opacity
                if (color === '#8B0000') return '#7A00000D'; // 5% opacity
                return color + '0D'; // 5% opacity
            }
            if (color === '#90EE90') return '#7ACC7A';
            if (color === '#FFFF00') return '#E6E600';
            if (color === '#FFA500') return '#E69400';
            if (color === '#FF8C00') return '#E67C00';
            if (color === '#FF0000') return '#E60000';
            if (color === '#8B0000') return '#7A0000';
            return color;
        });
        
        // Create storm regions for annotation (optional enhancement)
        const stormRegions = storms.map(storm => {
            const startIdx = data.findIndex(d => d.datetime >= storm.start_time);
            const endIdx = data.findIndex(d => d.datetime >= storm.end_time);
            return {
                start: startIdx >= 0 ? startIdx : 0,
                end: endIdx >= 0 ? endIdx : data.length - 1,
                level: storm.max_storm_level,
                color: getStormColor(storm.max_storm_level)
            };
        });
        
        // Create chart
        stormArchiveChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [
                    {
                        type: 'bar',
                        label: 'Kp Index',
                        data: kpValues,
                        backgroundColor: backgroundColors.map((color, idx) => {
                            // Make storm periods more prominent
                            const inStorm = storms.some(s => {
                                const stormTime = new Date(s.start_time);
                                const dataTime = new Date(data[idx].datetime);
                                return dataTime >= stormTime && dataTime <= new Date(s.end_time);
                            });
                            return inStorm ? color : color.replace(')', ', 0.7)').replace('#', 'rgba(').replace(/([0-9A-F]{2})([0-9A-F]{2})([0-9A-F]{2})/i, '$1,$2,$3');
                        }),
                        borderColor: borderColors,
                        borderWidth: 1,
                        order: 1
                    },
                    {
                        type: 'line',
                        label: 'Kp Trend',
                        data: kpValues,
                        borderColor: 'rgba(22, 101, 52, 1)', // Primary green
                        backgroundColor: 'rgba(22, 101, 52, 0.1)',
                        borderWidth: 2,
                        fill: true,
                        tension: 0.3,
                        pointRadius: 0,
                        pointHoverRadius: 4,
                        order: 0
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: 'index',
                    intersect: false
                },
                plugins: {
                    legend: {
                        display: true,
                        position: 'top',
                        labels: {
                            color: 'var(--text-primary)',
                            usePointStyle: true
                        }
                    },
                    tooltip: {
                        enabled: true,
                        backgroundColor: 'rgba(0, 0, 0, 0.8)',
                        titleColor: '#fff',
                        bodyColor: '#fff',
                        borderColor: 'var(--primary-color)',
                        borderWidth: 1,
                        callbacks: {
                            title: function(context) {
                                return context[0].label;
                            },
                            label: function(context) {
                                const idx = context.dataIndex;
                                const point = data[idx];
                                const stormLevel = point.storm_level !== 'none' ? ` (${point.storm_level})` : '';
                                return `Kp: ${point.kp}${stormLevel}`;
                            },
                            afterLabel: function(context) {
                                const idx = context.dataIndex;
                                const point = data[idx];
                                // Check if this point is part of a storm
                                const storm = storms.find(s => {
                                    const stormStart = new Date(s.start_time);
                                    const stormEnd = new Date(s.end_time);
                                    const dataTime = new Date(point.datetime);
                                    return dataTime >= stormStart && dataTime <= stormEnd;
                                });
                                
                                if (storm) {
                                    return `Storm Event: ${storm.max_storm_level} (Peak: Kp ${storm.peak_kp})`;
                                }
                                return null;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        ticks: {
                            color: 'var(--text-muted)',
                            maxRotation: 45,
                            minRotation: 45,
                            autoSkip: true,
                            maxTicksLimit: 20
                        },
                        grid: {
                            color: 'var(--border-color)'
                        }
                    },
                    y: {
                        beginAtZero: true,
                        max: 9,
                        ticks: {
                            color: 'var(--text-muted)',
                            stepSize: 1,
                            callback: function(value) {
                                // Add storm level labels
                                if (value === 5) return '5 (G1)';
                                if (value === 6) return '6 (G2)';
                                if (value === 7) return '7 (G3)';
                                if (value === 8) return '8 (G4)';
                                if (value === 9) return '9 (G5)';
                                return value;
                            }
                        },
                        grid: {
                            color: 'var(--border-color)'
                        }
                    }
                },
                onClick: function(event, elements) {
                    if (elements.length > 0) {
                        const idx = elements[0].index;
                        const point = data[idx];
                        // Find storm for this point and show details
                        const storm = storms.find(s => {
                            const stormStart = new Date(s.start_time);
                            const stormEnd = new Date(s.end_time);
                            const dataTime = new Date(point.datetime);
                            return dataTime >= stormStart && dataTime <= stormEnd;
                        });
                        
                        if (storm) {
                            showStormDetails(storm);
                        }
                    }
                }
            }
        });
    }
    
    /**
     * Get storm color by level
     */
    function getStormColor(level) {
        const colors = {
            'G1': '#FFFF00',
            'G2': '#FFA500',
            'G3': '#FF8C00',
            'G4': '#FF0000',
            'G5': '#8B0000'
        };
        return colors[level] || '#90EE90';
    }
    
    /**
     * Render storm events table
     */
    function renderStormEventsTable(storms) {
        const tbody = document.getElementById('storm-events-table-body');
        if (!tbody) {
            return;
        }
        
        if (!storms || storms.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">No storms found for the selected criteria.</td></tr>';
            return;
        }
        
        // Sort storms by peak time (most recent first)
        const sortedStorms = [...storms].sort((a, b) => {
            return new Date(b.peak_time) - new Date(a.peak_time);
        });
        
        tbody.innerHTML = sortedStorms.map(storm => {
            const peakDate = new Date(storm.peak_time);
            const startDate = new Date(storm.start_time);
            const endDate = new Date(storm.end_time);
            
            const dateDisplay = peakDate.toLocaleDateString('en-US', { 
                year: 'numeric', 
                month: 'short', 
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            });
            
            const stormLevelBadge = getStormLevelBadge(storm.max_storm_level);
            const durationDisplay = storm.duration_display || formatDuration(storm.duration_hours || 0);
            const associatedEventsCount = storm.associated_events ? storm.associated_events.length : 0;
            
            const eventsBadge = associatedEventsCount > 0 
                ? `<span class="badge bg-info">${associatedEventsCount} event${associatedEventsCount > 1 ? 's' : ''}</span>`
                : '<span class="text-muted">—</span>';
            
            return `
                <tr style="cursor: pointer;" onclick="window.showStormDetailsFromTable(${storm.id})" data-storm-id="${storm.id}">
                    <td>${escapeHtml(dateDisplay)}</td>
                    <td>${stormLevelBadge}</td>
                    <td><strong>${storm.peak_kp}</strong></td>
                    <td>${escapeHtml(durationDisplay)}</td>
                    <td>${eventsBadge}</td>
                    <td>
                        <button class="btn btn-sm btn-outline-success" onclick="event.stopPropagation(); window.showStormDetailsFromTable(${storm.id});">
                            <i class="fas fa-info-circle"></i> Details
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
        
        // Store storms globally for details modal
        window.currentStormsData = sortedStorms;
    }
    
    /**
     * Get storm level badge HTML
     */
    function getStormLevelBadge(level) {
        const badges = {
            'G1': '<span class="badge" style="background-color: #FFFF00; color: #000000;">G1 (Minor)</span>',
            'G2': '<span class="badge" style="background-color: #FFA500; color: white;">G2 (Moderate)</span>',
            'G3': '<span class="badge" style="background-color: #FF8C00; color: white;">G3 (Strong)</span>',
            'G4': '<span class="badge" style="background-color: #FF0000; color: white;">G4 (Severe)</span>',
            'G5': '<span class="badge" style="background-color: #8B0000; color: white;">G5 (Extreme)</span>'
        };
        return badges[level] || '<span class="badge bg-secondary">Unknown</span>';
    }
    
    /**
     * Format duration in hours
     */
    function formatDuration(hours) {
        if (hours < 1) {
            return Math.round(hours * 60) + ' min';
        } else if (hours < 24) {
            return Math.round(hours * 10) / 10 + ' hours';
        } else {
            const days = Math.floor(hours / 24);
            const remainingHours = hours % 24;
            if (remainingHours > 0) {
                return days + ' day' + (days > 1 ? 's' : '') + ' ' + Math.round(remainingHours * 10) / 10 + ' hours';
            }
            return days + ' day' + (days > 1 ? 's' : '');
        }
    }
    
    /**
     * Show storm details
     */
    window.showStormDetails = function(storm) {
        const container = document.getElementById('storm-details-container');
        const content = document.getElementById('storm-details-content');
        
        if (!container || !content) {
            return;
        }
        
        const startDate = new Date(storm.start_time);
        const endDate = new Date(storm.end_time);
        const peakDate = new Date(storm.peak_time);
        
        let html = `
            <div class="d-flex justify-content-between align-items-start mb-3">
                <div>
                    <h5 class="mb-1">
                        ${getStormLevelBadge(storm.max_storm_level)}
                        <span class="ms-2">Geomagnetic Storm Event</span>
                    </h5>
                    <p class="text-muted mb-0">Peak Kp: <strong>${storm.peak_kp}</strong> at ${peakDate.toLocaleString()}</p>
                </div>
            </div>
            
            <div class="row g-3 mb-3">
                <div class="col-md-4">
                    <div class="p-3 rounded border" style="background-color: rgba(22, 101, 52, 0.1); border-color: rgba(22, 101, 52, 0.3) !important;">
                        <h6 class="mb-2"><i class="fas fa-calendar text-success me-2"></i>Timeline</h6>
                        <p class="small mb-1"><strong>Start:</strong> ${startDate.toLocaleString()}</p>
                        <p class="small mb-1"><strong>Peak:</strong> ${peakDate.toLocaleString()}</p>
                        <p class="small mb-0"><strong>End:</strong> ${endDate.toLocaleString()}</p>
                    </div>
                </div>
                <div class="col-md-4">
                    <div class="p-3 rounded border" style="background-color: rgba(22, 101, 52, 0.1); border-color: rgba(22, 101, 52, 0.3) !important;">
                        <h6 class="mb-2"><i class="fas fa-clock text-success me-2"></i>Duration</h6>
                        <p class="small mb-0">${storm.duration_display || formatDuration(storm.duration_hours || 0)}</p>
                    </div>
                </div>
                <div class="col-md-4">
                    <div class="p-3 rounded border" style="background-color: rgba(22, 101, 52, 0.1); border-color: rgba(22, 101, 52, 0.3) !important;">
                        <h6 class="mb-2"><i class="fas fa-chart-line text-success me-2"></i>Peak Intensity</h6>
                        <p class="small mb-0">Kp Index: <strong>${storm.peak_kp}</strong> (${storm.max_storm_level})</p>
                    </div>
                </div>
            </div>
        `;
        
        if (storm.associated_events && storm.associated_events.length > 0) {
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
            
            // Badge config matching solar-events.js
            const badgeConfig = {
                flare: { class: 'bg-danger', label: 'Flare' },
                space_weather: { class: 'bg-info text-dark', label: 'Space Weather' },
                cme: { class: 'bg-warning text-dark', label: 'CME' },
                radiation: { class: 'bg-secondary', label: 'Radiation' },
                proton: { class: 'bg-secondary', label: 'Proton' },
                geomagnetic: { class: 'bg-primary', label: 'Geomagnetic' },
                unknown: { class: 'bg-dark', label: 'Event' }
            };
            
            // Helper function to generate Cruiser URL
            const generateCruiserURL = (timestamp) => {
                if (!timestamp) return null;
                const date = new Date(timestamp);
                const year = date.getUTCFullYear();
                const month = String(date.getUTCMonth() + 1).padStart(2, '0');
                const day = String(date.getUTCDate()).padStart(2, '0');
                const hour = String(date.getUTCHours()).padStart(2, '0');
                const minute = String(date.getUTCMinutes()).padStart(2, '0');
                return `https://sdowww.lmsal.com/sdomedia/SunInTime/${year}/${month}/${day}/${hour}${minute}00/2k_HMIIF.jpg`;
            };
            
            html += `
                <div class="mt-3">
                    <h6 class="mb-2"><i class="fas fa-sun text-warning me-2"></i>Associated Solar Events</h6>
                    <div class="table-responsive">
                        <table class="table table-sm table-hover">
                            <thead>
                                <tr>
                                    <th>Image</th>
                                    <th>Time</th>
                                    <th>Type</th>
                                    <th>Intensity</th>
                                    <th>Location</th>
                                </tr>
                            </thead>
                            <tbody>
            `;
            
            storm.associated_events.forEach((event, index) => {
                const eventTime = new Date(event.start_time || event.peak_time || event.end_time);
                const eventTimestamp = event.start_time || event.peak_time || event.end_time;
                
                // Categorize event
                const category = categorizeEvent(event.event_type);
                const badge = badgeConfig[category] || badgeConfig.unknown;
                const typeBadge = `<span class="badge ${badge.class}">${badge.label}</span>`;
                
                // Generate image display
                let imageDisplay = '-';
                let imageData = null;
                
                // Try to get image from event data
                if (event.images && event.images.length > 0) {
                    // Use the first available image or best image
                    const primaryImage = event.images[0];
                    const preferredUrl = window.getPreferredSolarImageUrl ? window.getPreferredSolarImageUrl(primaryImage) : (primaryImage.url || primaryImage.helioviewer_url);
                    if (preferredUrl) {
                        imageData = {
                            url: preferredUrl,
                            type: primaryImage.image_type || 'solar_image',
                            source: primaryImage.source || 'unknown',
                            timestamp: primaryImage.timestamp || eventTimestamp
                        };
                        const imageDataStr = JSON.stringify(imageData).replace(/'/g, "&#39;").replace(/"/g, '&quot;');
                        imageDisplay = `<img src="${escapeHtml(preferredUrl)}" alt="Solar Image" class="solar-event-thumb" style="max-width: 50px; max-height: 50px; cursor: pointer; object-fit: contain;" onclick="event.stopPropagation(); if (typeof window.openSolarImageModal === 'function') { window.openSolarImageModal('${imageDataStr}'); } else { window.open(window.location.href.replace(/[^/]*$/, '') + 'api/get_solar_image.php?url=' + encodeURIComponent('${escapeHtml(preferredUrl)}')); }" title="Solar snapshot at ${eventTime.toLocaleString()}">`;
                    }
                }
                
                // If no image, generate URLs
                if (!imageData && eventTimestamp) {
                    const helioURL = window.generateHelioviewerURL ? window.generateHelioviewerURL(eventTimestamp) : null;
                    const cruiserURL = generateCruiserURL(eventTimestamp);
                    if (helioURL || cruiserURL) {
                        imageData = {
                            helioviewer_url: helioURL,
                            cruiser_url: cruiserURL,
                            timestamp: eventTimestamp
                        };
                        const imageDataStr = JSON.stringify(imageData).replace(/'/g, "&#39;").replace(/"/g, '&quot;');
                        imageDisplay = `<i class="fas fa-images text-primary" style="cursor: pointer;" onclick="event.stopPropagation(); if (typeof window.openSolarImageModal === 'function') { window.openSolarImageModal('${imageDataStr}'); }" title="View solar images"></i>`;
                    }
                }
                
                // Prepare event data for clickable row - ensure all fields needed by displaySolarEventModal
                const eventData = {
                    type: event.event_type,
                    category: category,
                    time: eventTimestamp,
                    intensity: event.intensity,
                    location: event.location,
                    description: event.description,
                    source: event.source,
                    start_time: event.start_time,
                    peak_time: event.peak_time,
                    end_time: event.end_time,
                    id: event.id,
                    event_id: event.id,
                    images: event.images || [],
                    raw: event.raw || event,
                    helioviewer_url: window.generateHelioviewerURL ? window.generateHelioviewerURL(eventTimestamp) : null,
                    cruiser_url: generateCruiserURL(eventTimestamp),
                    // Include any other fields from the event object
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
                    gle_flag: event.gle_flag
                };
                const eventDataStr = JSON.stringify(eventData).replace(/'/g, "&#39;").replace(/"/g, '&quot;');
                
                // Style intensity as color-coded pill
                let intensityDisplay = '—';
                if (event.intensity && event.intensity !== 'N/A' && event.intensity !== '') {
                    const rawIntensity = event.intensity;
                    const intensity = escapeHtml(rawIntensity);
                    const flareClass = rawIntensity.charAt(0).toUpperCase();
                    const flareValue = parseFloat(rawIntensity.substring(1)) || 0;
                    let badgeClass = 'intensity-badge';
                    let isClickable = false;
                    
                    if (flareClass === 'X' || (flareClass === 'M' && flareValue >= 5)) {
                        badgeClass += ' flare-x';
                        isClickable = true;
                    } else if (flareClass === 'M' || (flareClass === 'C' && flareValue >= 5)) {
                        badgeClass += ' flare-m';
                        isClickable = true;
                    } else if (flareClass === 'C') {
                        badgeClass += ' flare-c';
                        isClickable = true;
                    } else if (flareClass === 'B') {
                        badgeClass += ' flare-b';
                    } else if (flareClass === 'A') {
                        badgeClass += ' flare-a';
                    }
                    
                    if (isClickable && (category === 'flare' || event.event_type === 'flare' || event.event_type === 'solar_flare' || (event.event_type && event.event_type.toLowerCase().includes('flare')))) {
                        const flareDataStr = JSON.stringify(eventData).replace(/'/g, "&#39;").replace(/"/g, '&quot;');
                        intensityDisplay = `<span class="${badgeClass} clickable-flare-badge" data-flare-data='${flareDataStr}' data-glossary-key="flare_intensity" style="cursor: pointer;">${intensity}</span>`;
                    } else {
                        intensityDisplay = `<span class="${badgeClass}" data-glossary-key="flare_intensity">${intensity}</span>`;
                    }
                }
                
                // Make location clickable for AR numbers
                let locationDisplay = '—';
                if (event.location) {
                    const location = escapeHtml(event.location);
                    if (location.toUpperCase().includes('AR')) {
                        const arMatch = location.match(/AR\s*(\d+)/i);
                        if (arMatch) {
                            const arNumber = arMatch[1];
                            locationDisplay = `<span class="clickable-ar-location glossary-term-highlight" data-ar-number="${arNumber}" data-glossary-key="ar" style="cursor: pointer; color: var(--primary-color); text-decoration: underline;" onclick="event.stopPropagation(); window.showActiveRegionEvents('${arNumber}');" title="Click to see all events for Active Region ${arNumber}">${location}</span>`;
                        } else {
                            locationDisplay = location;
                        }
                    } else {
                        locationDisplay = location;
                    }
                }
                
                html += `
                    <tr class="clickable-event-row cursor-pointer" data-event-data='${eventDataStr}' style="cursor: pointer;">
                        <td>${imageDisplay}</td>
                        <td>${eventTime.toLocaleString()}</td>
                        <td>${typeBadge}</td>
                        <td>${intensityDisplay}</td>
                        <td class="location-cell">${locationDisplay}</td>
                    </tr>
                `;
            });
            
            html += `
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        }
        
        content.innerHTML = html;
        container.style.display = 'block';
        
        // Attach event handlers for clickable rows
        attachEventRowHandlers();
        
        // Scroll to details
        container.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
    
    /**
     * Attach event handlers for clickable event rows
     */
    function attachEventRowHandlers() {
        // Handle clickable event rows
        $(document).off('click.stormArchiveEventRow', '.clickable-event-row')
                   .on('click.stormArchiveEventRow', '.clickable-event-row', function(e) {
            // Don't trigger if clicking on a badge or link
            if ($(e.target).closest('.clickable-flare-badge, .clickable-ar-location').length) {
                return;
            }
            
            const eventDataStr = $(this).attr('data-event-data');
            if (!eventDataStr) return;
            
            try {
                const eventData = JSON.parse(eventDataStr.replace(/&#39;/g, "'").replace(/&quot;/g, '"'));
                
                // Use the existing openSolarEventModal function from solar-events.js
                // This fetches related earthquakes and then displays the modal
                // This handles all event types (flare, CME, geomagnetic, etc.)
                if (typeof window.openSolarEventModal === 'function') {
                    window.openSolarEventModal(eventData);
                } else if (typeof window.displaySolarEventModal === 'function') {
                    // Fallback: if openSolarEventModal doesn't exist, fetch earthquakes first
                    const eventTime = eventData.peak_time ? new Date(eventData.peak_time) : 
                                 (eventData.start_time ? new Date(eventData.start_time) : 
                                 (eventData.time ? new Date(eventData.time) : null));
                    
                    if (eventTime && !isNaN(eventTime.getTime())) {
                        const timeWindow = 24 * 60 * 60 * 1000; // 24 hours
                        const startTime = eventTime;
                        const endTime = new Date(eventTime.getTime() + timeWindow);
                        
                        $.ajax({
                            url: 'api/get_earthquakes.php',
                            method: 'GET',
                            data: {
                                start_date: startTime.toISOString().slice(0, 19).replace('T', ' '),
                                end_date: endTime.toISOString().slice(0, 19).replace('T', ' ')
                            },
                            dataType: 'json',
                            success: function(response) {
                                const earthquakes = (response.success && response.data) ? response.data : [];
                                window.displaySolarEventModal(eventData, earthquakes);
                            },
                            error: function() {
                                window.displaySolarEventModal(eventData, []);
                            }
                        });
                    } else {
                        window.displaySolarEventModal(eventData, []);
                    }
                } else {
                    console.error('Neither openSolarEventModal nor displaySolarEventModal function found');
                }
            } catch (err) {
                console.error('Error parsing event data:', err);
            }
        });
        
        // Handle clickable flare badges (intensity pills)
        $(document).off('click.stormArchiveFlareBadge', '.clickable-flare-badge')
                   .on('click.stormArchiveFlareBadge', '.clickable-flare-badge', function(e) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            
            let flareData = null;
            const dataAttr = $(this).attr('data-flare-data');
            if (dataAttr) {
                try {
                    const unescaped = dataAttr.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
                    flareData = JSON.parse(unescaped);
                } catch (err) {
                    console.error('Error parsing flare data:', err);
                }
            }
            
            if (flareData && typeof window.openFlareDetailsModal === 'function') {
                window.openFlareDetailsModal(flareData);
            } else {
                console.error('openFlareDetailsModal function not found or no flare data');
            }
            
            return false;
        });
        
        // Handle clickable event rows (but not intensity badges or AR locations)
        $(document).off('click.stormArchiveEventRow', '.clickable-event-row')
                   .on('click.stormArchiveEventRow', '.clickable-event-row', function(e) {
            // Don't open modal if clicking on a flare badge or AR location
            if ($(e.target).closest('.clickable-flare-badge, .clickable-ar-location').length > 0) {
                return false;
            }
            
            e.preventDefault();
            e.stopPropagation();
            
            let eventData = null;
            const dataAttr = $(this).attr('data-event-data');
            if (dataAttr) {
                try {
                    const unescaped = dataAttr.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
                    eventData = JSON.parse(unescaped);
                } catch (err) {
                    console.error('Error parsing event data:', err);
                }
            }
            
            // Use the existing openSolarEventModal function from solar-events.js
            // This fetches related earthquakes and then displays the modal
            if (eventData && typeof window.openSolarEventModal === 'function') {
                window.openSolarEventModal(eventData);
            } else if (eventData && typeof window.displaySolarEventModal === 'function') {
                // Fallback: fetch earthquakes first
                const eventTime = eventData.peak_time ? new Date(eventData.peak_time) : 
                                 (eventData.start_time ? new Date(eventData.start_time) : 
                                 (eventData.time ? new Date(eventData.time) : null));
                
                if (eventTime && !isNaN(eventTime.getTime())) {
                    const timeWindow = 24 * 60 * 60 * 1000; // 24 hours
                    const startTime = eventTime;
                    const endTime = new Date(eventTime.getTime() + timeWindow);
                    
                    $.ajax({
                        url: 'api/get_earthquakes.php',
                        method: 'GET',
                        data: {
                            start_date: startTime.toISOString().slice(0, 19).replace('T', ' '),
                            end_date: endTime.toISOString().slice(0, 19).replace('T', ' ')
                        },
                        dataType: 'json',
                        success: function(response) {
                            const earthquakes = (response.success && response.data) ? response.data : [];
                            window.displaySolarEventModal(eventData, earthquakes);
                        },
                        error: function() {
                            window.displaySolarEventModal(eventData, []);
                        }
                    });
                } else {
                    window.displaySolarEventModal(eventData, []);
                }
            } else {
                console.error('Neither openSolarEventModal nor displaySolarEventModal function found');
            }
            
            return false;
        });
    }
    
    /**
     * Show all events for a specific Active Region
     */
    window.showActiveRegionEvents = function(arNumber) {
        const basePath = window.location.pathname.split('/').slice(0, -1).join('/') || '';
        const apiUrl = basePath + '/api/get_solar_events.php';
        
        // Get date range from current filters or default to last 30 days
        const now = new Date();
        const startDate = currentStartDate ? new Date(currentStartDate) : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        const endDate = currentEndDate ? new Date(currentEndDate) : now;
        
        $.ajax({
            url: apiUrl,
            method: 'GET',
            data: {
                start_date: startDate.toISOString().split('T')[0],
                end_date: endDate.toISOString().split('T')[0] + ' ' + endDate.toTimeString().split(' ')[0],
                limit: 200
            },
            dataType: 'json',
            cache: false,
            success: function(response) {
                if (response.success && response.solar_events) {
                    // Filter events by AR location
                    const arEvents = response.solar_events.filter(event => {
                        if (!event.location) return false;
                        const locationUpper = event.location.toUpperCase();
                        return locationUpper.includes('AR') && locationUpper.includes(arNumber);
                    });
                    
                    if (arEvents.length > 0) {
                        // Open modal with AR events
                        if (typeof window.openEventDetailsModal === 'function') {
                            // Create a summary event for the AR
                            const arEvent = {
                                type: 'active_region',
                                location: `AR ${arNumber}`,
                                description: `Active Region ${arNumber} - ${arEvents.length} associated event${arEvents.length > 1 ? 's' : ''}`,
                                events: arEvents,
                                total_events: arEvents.length
                            };
                            
                            // For now, show in console or create a custom modal
                            // Check if there's a better way to display AR info
                            console.log(`AR ${arNumber} Events:`, arEvents);
                            
                            // Create and show a modal with AR events list
                            showActiveRegionModal(arNumber, arEvents);
                        }
                    } else {
                        alert(`No events found for Active Region ${arNumber} in the selected date range.`);
                    }
                }
            },
            error: function(xhr, status, error) {
                console.error('Error fetching AR events:', error);
                alert(`Error loading events for Active Region ${arNumber}. Please try again.`);
            }
        });
    };
    
    /**
     * Show modal with Active Region events
     */
    function showActiveRegionModal(arNumber, events) {
        // Check if modal exists, if not create it
        let modal = document.getElementById('ar-events-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'ar-events-modal';
            modal.className = 'modal fade';
            modal.innerHTML = `
                <div class="modal-dialog modal-xl">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title">
                                <i class="fas fa-map-marker-alt"></i> Active Region ${arNumber} Events
                            </h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <div id="ar-events-modal-body"></div>
                        </div>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
        }
        
        const modalBody = document.getElementById('ar-events-modal-body');
        let html = `<p class="text-muted mb-3">Found ${events.length} event${events.length > 1 ? 's' : ''} associated with Active Region ${arNumber}</p>`;
        html += `
            <div class="table-responsive">
                <table class="table table-sm table-hover">
                    <thead>
                        <tr>
                            <th>Time</th>
                            <th>Type</th>
                            <th>Intensity</th>
                            <th>Description</th>
                        </tr>
                    </thead>
                    <tbody>
        `;
        
        events.forEach(event => {
            const eventTime = new Date(event.start_time || event.peak_time || event.time || event.end_time);
            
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
            
            // Prepare event data for clickable row
            const eventData = {
                type: event.event_type || event.type,
                category: categorizeEvent(event.event_type || event.type),
                time: event.start_time || event.peak_time || event.time || event.end_time,
                intensity: event.intensity,
                location: event.location,
                description: event.description,
                source: event.source,
                start_time: event.start_time,
                peak_time: event.peak_time,
                end_time: event.end_time,
                id: event.id,
                raw: event
            };
            const eventDataStr = JSON.stringify(eventData).replace(/'/g, "&#39;").replace(/"/g, '&quot;');
            
            // Style intensity as color-coded pill (clickable if flare)
            let intensityDisplay = '—';
            if (event.intensity && event.intensity !== 'N/A' && event.intensity !== '') {
                const rawIntensity = event.intensity;
                const intensity = escapeHtml(rawIntensity);
                const flareClass = rawIntensity.charAt(0).toUpperCase();
                const flareValue = parseFloat(rawIntensity.substring(1)) || 0;
                let badgeClass = 'intensity-badge';
                let isClickable = false;
                
                if (flareClass === 'X' || (flareClass === 'M' && flareValue >= 5)) {
                    badgeClass += ' flare-x';
                    isClickable = true;
                } else if (flareClass === 'M' || (flareClass === 'C' && flareValue >= 5)) {
                    badgeClass += ' flare-m';
                    isClickable = true;
                } else if (flareClass === 'C') {
                    badgeClass += ' flare-c';
                    isClickable = true;
                } else if (flareClass === 'B') {
                    badgeClass += ' flare-b';
                } else if (flareClass === 'A') {
                    badgeClass += ' flare-a';
                }
                
                if (isClickable && (event.event_type === 'flare' || event.event_type === 'solar_flare' || (event.event_type && event.event_type.toLowerCase().includes('flare')) || event.type === 'flare' || (event.type && event.type.toLowerCase().includes('flare')))) {
                    const flareDataStr = JSON.stringify(eventData).replace(/'/g, "&#39;").replace(/"/g, '&quot;');
                    intensityDisplay = `<span class="${badgeClass} clickable-flare-badge" data-flare-data='${flareDataStr}' data-glossary-key="flare_intensity" style="cursor: pointer;">${intensity}</span>`;
                } else {
                    intensityDisplay = `<span class="${badgeClass}" data-glossary-key="flare_intensity">${intensity}</span>`;
                }
            }
            
            html += `
                <tr class="clickable-event-row cursor-pointer" data-event-data='${eventDataStr}' style="cursor: pointer;">
                    <td>${eventTime.toLocaleString()}</td>
                    <td>${escapeHtml(event.event_type || event.type || 'Unknown')}</td>
                    <td>${intensityDisplay}</td>
                    <td>${escapeHtml(event.description || '—')}</td>
                </tr>
            `;
        });
        
        html += `
                    </tbody>
                </table>
            </div>
        `;
        
        modalBody.innerHTML = html;
        
        // Attach row click handlers
        attachEventRowHandlers();
        
        // Show modal using Bootstrap
        const bsModal = new bootstrap.Modal(modal);
        bsModal.show();
    }
    
    /**
     * Show storm details from table click
     */
    window.showStormDetailsFromTable = function(stormId) {
        if (!window.currentStormsData) {
            return;
        }
        
        const storm = window.currentStormsData.find(s => s.id === stormId);
        if (storm) {
            window.showStormDetails(storm);
        }
    };
    
    /**
     * Update timeframe display
     */
    function updateTimeframeDisplay(dateRange) {
        const timeframeEl = document.getElementById('storm-archive-timeframe');
        if (timeframeEl && dateRange) {
            if (dateRange.all_data || (!dateRange.start && !dateRange.end)) {
                timeframeEl.innerHTML = `<i class="fas fa-calendar-alt"></i> Showing all available data`;
            } else if (dateRange.start && dateRange.end) {
                const start = new Date(dateRange.start);
                const end = new Date(dateRange.end);
                let displayText = `<i class="fas fa-calendar-alt"></i> Showing data from ${start.toLocaleDateString()} to ${end.toLocaleDateString()}`;
                timeframeEl.innerHTML = displayText;
            } else {
                timeframeEl.innerHTML = `<i class="fas fa-calendar-alt"></i> Showing available data`;
            }
        }
    }
    
    /**
     * Show error message
     */
    function showStormArchiveError(message) {
        const container = document.getElementById('geomagnetic-storm-archive-container');
        if (container) {
            container.innerHTML = `
                <div class="alert alert-danger">
                    <i class="fas fa-exclamation-triangle"></i> ${escapeHtml(message)}
                </div>
            `;
        }
    }
    
    /**
     * Escape HTML
     */
    function escapeHtml(text) {
        const map = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        };
        return String(text).replace(/[&<>"']/g, m => map[m]);
    }
    
    /**
     * Initialize event handlers
     */
    function initEventHandlers() {
        // Timeframe buttons
        $('.storm-archive-timeframe-btn').on('click', function() {
            $('.storm-archive-timeframe-btn').removeClass('active');
            $(this).addClass('active');
            
            const monthsValue = $(this).data('months');
            const isCustom = monthsValue === 'custom';
            
            // Show/hide date range inputs based on Custom selection
            if (isCustom) {
                $('.storm-archive-date-range-container').show();
                currentTimeframeMonths = null; // Use custom dates
            } else {
                $('.storm-archive-date-range-container').hide();
                currentTimeframeMonths = parseInt(monthsValue) || 0;
                currentStartDate = null;
                currentEndDate = null;
                
                // Clear date inputs if timeframe is selected
                if (currentTimeframeMonths > 0) {
                    $('#storm-archive-date-start').val('');
                    $('#storm-archive-date-end').val('');
                }
            }
            
            loadStormArchive();
        });
        
        // Storm level filter buttons (G1+, G2+, etc.) - dim out bars below threshold
        $('.storm-level-filter-btn').on('click', function() {
            $('.storm-level-filter-btn').removeClass('active');
            $(this).addClass('active');
            currentMinStormLevel = $(this).data('level') || 'all';
            
            // Filter and re-render chart and table with current data (if data is already loaded)
            if (currentData && currentStorms) {
                const filteredData = filterDataByMinStormLevel(currentData, currentMinStormLevel);
                const filteredStorms = filterStormsByMinStormLevel(currentStorms, currentMinStormLevel);
                
                renderStormArchiveChart(filteredData, filteredStorms);
                renderStormEventsTable(filteredStorms);
            } else {
                // If no data loaded yet, just load it normally
                loadStormArchive();
            }
        });
        
        // Date inputs - real-time updates (only when Custom is selected)
        $('.storm-archive-date-input').on('change', function() {
            const startDate = $('#storm-archive-date-start').val();
            const endDate = $('#storm-archive-date-end').val();
            
            if (startDate && endDate) {
                currentStartDate = startDate + ' 00:00:00';
                currentEndDate = endDate + ' 23:59:59';
                currentTimeframeMonths = null; // Use custom dates
                
                // Ensure Custom button is active
                $('.storm-archive-timeframe-btn[data-months="custom"]').addClass('active');
                $('.storm-archive-timeframe-btn[data-months!="custom"]').removeClass('active');
                
                loadStormArchive();
            }
        });
        
        // Storm Level Guide button
        $('#storm-archive-level-guide').on('click', function() {
            if (typeof window.openStormLevelsModal === 'function') {
                window.openStormLevelsModal();
            } else {
                console.error('openStormLevelsModal not available');
                // Fallback: create simple modal
                alert('Storm Level Guide: Please see the main dashboard for detailed information.');
            }
        });
        
        // Refresh button
        $('#storm-archive-refresh').on('click', function() {
            loadStormArchive();
        });
        
        // Storm level indicator buttons (toggle visibility)
        $(document).off('click.stormLevelIndicator', '.storm-level-btn')
                   .on('click.stormLevelIndicator', '.storm-level-btn', function(e) {
            e.preventDefault();
            e.stopPropagation();
            
            const level = $(this).data('level') || 'none';
            const $indicator = $(this).find('.storm-level-indicator');
            
            // Toggle enabled state
            enabledStormLevels[level] = !enabledStormLevels[level];
            
            // Update visual state
            if (enabledStormLevels[level]) {
                // Enable - restore original color and opacity
                $indicator.css('opacity', '1');
                $indicator.css('filter', 'none');
                $indicator.css('border-color', 'var(--primary-color)');
            } else {
                // Disable - gray out
                $indicator.css('opacity', '0.3');
                $indicator.css('filter', 'grayscale(100%)');
                $indicator.css('border-color', '#666');
            }
            
            // Filter and re-render chart and table with current data (if data is already loaded)
            if (currentData && currentStorms) {
                const filteredData = filterDataByStormLevels(currentData);
                const filteredStorms = filterStormsByStormLevels(currentStorms);
                
                renderStormArchiveChart(filteredData, filteredStorms);
                renderStormEventsTable(filteredStorms);
            }
        });
    }
    
    /**
     * Initialize on page load
     */
    function init() {
        // Set default date range (6 months) - but hide date inputs initially
        const now = new Date();
        const sixMonthsAgo = new Date();
        sixMonthsAgo.setMonth(now.getMonth() - 6);
        
        $('#storm-archive-date-start').val(sixMonthsAgo.toISOString().split('T')[0]);
        $('#storm-archive-date-end').val(now.toISOString().split('T')[0]);
        
        // Hide date range container initially (only show when Custom is selected)
        $('.storm-archive-date-range-container').hide();
        
        // Initialize event handlers
        initEventHandlers();
        
        // Load data
        loadStormArchive();
    }
    
    // Expose load function globally
    window.loadGeomagneticStormArchive = loadStormArchive;
    
    // Auto-initialize when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
    
})();

