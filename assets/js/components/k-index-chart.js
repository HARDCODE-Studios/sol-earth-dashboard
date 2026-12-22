/**
 * Planetary K-Index Chart Component
 * Loads and displays the Estimated Planetary K-index bar chart
 */

(function() {
    'use strict';
    
    let kIndexChart = null;
    let fullDataset = null; // Store full dataset for filtering
    let currentFetchedAt = null;
    let currentDataDate = null;
    let currentTimeframeHours = 168; // Default to 7d
    
    /**
     * Filter data by timeframe (hours from now)
     */
    function filterDataByTimeframe(data, hours) {
        if (!data || data.length === 0) return data;
        
        const now = new Date();
        const cutoffTime = new Date(now.getTime() - hours * 60 * 60 * 1000);
        
        return data.filter(d => {
            const dataTime = new Date(d.datetime);
            return dataTime >= cutoffTime;
        });
    }
    
    /**
     * Update chart with filtered data
     */
    function updateChartWithTimeframe(hours) {
        if (!fullDataset || fullDataset.length === 0) {
            console.warn('No data available to filter');
            return;
        }
        
        currentTimeframeHours = hours;
        const filteredData = filterDataByTimeframe(fullDataset, hours);
        
        if (filteredData.length === 0) {
            console.warn('No data available for selected timeframe');
            return;
        }
        
        renderKIndexChart(filteredData, currentFetchedAt, currentDataDate);
    }
    
    /**
     * Load K-index data and render chart
     */
    function loadKIndexChart() {
        // Use absolute path to avoid path resolution issues
        // Get the base path from current location
        const basePath = window.location.pathname.split('/').slice(0, -1).join('/') || '';
        const apiUrl = basePath + '/api/get_swpc_k_index.php';
        
        $.ajax({
            url: apiUrl,
            method: 'GET',
            dataType: 'json',
            cache: false,
            success: function(response) {
                if (response.success && response.data && response.data.length > 0) {
                    // Store full dataset
                    fullDataset = response.data;
                    currentFetchedAt = response.fetched_at;
                    currentDataDate = response.data_date;
                    
                    // Filter and render with current timeframe
                    const filteredData = filterDataByTimeframe(fullDataset, currentTimeframeHours);
                    renderKIndexChart(filteredData, currentFetchedAt, currentDataDate);
                } else {
                    console.error('No K-index data available', response);
                    const errorMsg = response.error || 'No K-index data available';
                    showKIndexError(errorMsg);
                }
            },
            error: function(xhr, status, error) {
                console.error('Failed to load K-index data:', status, error);
                console.error('Response status:', xhr.status);
                console.error('Response text:', xhr.responseText);
                
                // Try to parse error response if it's JSON
                let errorMsg = 'Failed to load K-index data';
                try {
                    const errorResponse = JSON.parse(xhr.responseText);
                    if (errorResponse.error) {
                        errorMsg = errorResponse.error;
                    }
                } catch (e) {
                    // Not JSON, use default message or show HTTP status
                    if (xhr.status === 404) {
                        errorMsg = 'API endpoint not found. Please check the server configuration.';
                    } else if (xhr.status === 500) {
                        errorMsg = 'Server error. Please check the server logs.';
                    } else if (xhr.responseText) {
                        // Show first 200 chars of response for debugging
                        const preview = xhr.responseText.substring(0, 200);
                        errorMsg = `Error: ${xhr.status} - ${preview}`;
                    }
                }
                showKIndexError(errorMsg);
            }
        });
    }
    
    /**
     * Render the K-index bar chart
     */
    function renderKIndexChart(data, fetchedAt, dataDate) {
        const ctx = document.getElementById('k-index-chart');
        if (!ctx) {
            console.error('K-index chart canvas not found');
            return;
        }
        
        // Destroy existing chart if it exists
        if (kIndexChart) {
            kIndexChart.destroy();
        }
        
        // Prepare labels (time)
        const labels = data.map(d => {
            // Format as "Nov 12, 03:00" or similar
            const date = new Date(d.datetime);
            const month = date.toLocaleDateString('en-US', { month: 'short' });
            const day = date.getDate();
            const time = date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
            return `${month} ${day}, ${time}`;
        });
        
        // Prepare data values (Kp)
        const kpValues = data.map(d => d.kp);
        
        // Prepare background colors based on storm level
        const backgroundColors = data.map(d => d.storm_color);
        const borderColors = data.map(d => {
            // Slightly darker border
            const color = d.storm_color;
            if (color === '#90EE90') return '#7ACC7A';
            if (color === '#FFFF00') return '#E6E600';
            if (color === '#FFA500') return '#E69400';
            if (color === '#FF8C00') return '#E67C00';
            if (color === '#FF0000') return '#E60000';
            if (color === '#8B0000') return '#7A0000';
            return color;
        });
        
        // Update timeframe display
        const timeframeEl = document.getElementById('k-index-chart-timeframe');
        if (timeframeEl) {
            // Format timeframe label
            let timeframeLabel = '';
            if (currentTimeframeHours === 24) {
                timeframeLabel = '24h';
            } else if (currentTimeframeHours === 72) {
                timeframeLabel = '72h';
            } else if (currentTimeframeHours === 168) {
                timeframeLabel = '7d';
            } else if (currentTimeframeHours === 672) {
                timeframeLabel = '4w';
            } else {
                timeframeLabel = `${currentTimeframeHours}h`;
            }
            
            let displayText = `<i class="fas fa-calendar-alt"></i> Showing last ${timeframeLabel}`;
            if (fetchedAt) {
                const fetchedDate = new Date(fetchedAt);
                displayText += ` | Updated: ${fetchedDate.toLocaleString()}`;
            }
            timeframeEl.innerHTML = displayText;
        }
        
        // Create chart with mixed types (bar + line)
        kIndexChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [
                    {
                        type: 'bar',
                        label: 'Kp Index',
                        data: kpValues,
                        backgroundColor: backgroundColors,
                        borderColor: borderColors,
                        borderWidth: 1,
                        order: 1 // Render bars first (behind)
                    },
                    {
                        type: 'line',
                        label: 'Kp Trend',
                        data: kpValues,
                        borderColor: 'rgba(75, 192, 192, 1)',
                        backgroundColor: 'rgba(75, 192, 192, 0.2)',
                        borderWidth: 2,
                        fill: true, // Fill area under the line
                        tension: 0.3, // Smooth curve
                        pointRadius: 0, // Hide points for cleaner look
                        pointHoverRadius: 4,
                        order: 2 // Render line on top of bars
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    title: {
                        display: true,
                        text: 'Estimated Planetary K index (3 hour data)',
                        font: {
                            size: 16,
                            weight: 'bold'
                        }
                    },
                    legend: {
                        display: true,
                        position: 'top',
                        labels: {
                            usePointStyle: true,
                            padding: 15,
                            filter: function(item, chart) {
                                // Show both legend items
                                return true;
                            }
                        }
                    },
                    tooltip: {
                        mode: 'index',
                        intersect: false,
                        callbacks: {
                            label: function(context) {
                                const dataPoint = data[context.dataIndex];
                                const datasetLabel = context.dataset.label || '';
                                let label = `${datasetLabel}: Kp ${dataPoint.kp}`;
                                if (context.dataset.type === 'bar' && dataPoint.storm_level !== 'none') {
                                    label += ` (${dataPoint.storm_level})`;
                                }
                                if (context.dataset.type === 'bar' && dataPoint.a_running !== null) {
                                    label += ` | A: ${dataPoint.a_running}`;
                                }
                                return label;
                            },
                            afterLabel: function(context) {
                                const dataPoint = data[context.dataIndex];
                                return `Time: ${dataPoint.datetime}`;
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        max: 9,
                        title: {
                            display: true,
                            text: 'Kp index'
                        },
                        ticks: {
                            stepSize: 1
                        }
                    },
                    x: {
                        title: {
                            display: true,
                            text: 'Universal Time'
                        },
                        ticks: {
                            maxRotation: 45,
                            minRotation: 45
                        }
                    }
                }
            }
        });
    }
    
    /**
     * Show error message
     */
    function showKIndexError(message) {
        const container = document.getElementById('k-index-chart-container');
        if (container) {
            container.innerHTML = `<div class="alert alert-warning text-center py-4">${message}</div>`;
        } else {
            const ctx = document.getElementById('k-index-chart');
            if (ctx) {
                const parent = ctx.parentElement;
                if (parent) {
                    parent.innerHTML = `<div class="alert alert-warning text-center py-4">${message}</div>`;
                }
            }
        }
    }
    
    /**
     * Initialize K-index chart when card is loaded
     */
    function initKIndexChart() {
        // Check if chart canvas exists
        if (document.getElementById('k-index-chart')) {
            loadKIndexChart();
        }
    }
    
    // Auto-initialize when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initKIndexChart);
    } else {
        initKIndexChart();
    }
    
    /**
     * Render chart from external data (for card-view.php fallback)
     */
    window.renderKIndexChart = function(data, fetchedAt, dataDate) {
        renderKIndexChart(data, fetchedAt, dataDate);
    };
    
    // Expose function for manual initialization
    window.loadKIndexChart = loadKIndexChart;
    
    // Listen for card expansion to auto-load
    $(document).on('shown.bs.collapse', '.card-body', function() {
        const $card = $(this).closest('.card-wrapper');
        const cardId = $card.data('card-id');
        if (cardId === 'k-index-chart' && !kIndexChart) {
            loadKIndexChart();
        }
    });
    
    // Handle timeframe button clicks
    $(document).on('click', '.k-index-timeframe-btn', function(e) {
        e.stopPropagation(); // Prevent card collapse
        
        const hours = parseInt($(this).data('hours'));
        if (!hours) return;
        
        // Update active button
        $('.k-index-timeframe-btn').removeClass('active');
        $(this).addClass('active');
        
        // Update chart with filtered data
        updateChartWithTimeframe(hours);
    });
    
    /**
     * Storm level information data
     */
    const stormLevelData = {
        'none': {
            level: 'No Storm',
            kp: 'Kp < 5',
            icon: 'fa-check-circle',
            color: '#90EE90',
            description: 'Normal <span class="glossary-term-highlight" data-glossary-key="geomagnetic_storm">geomagnetic</span> conditions - No significant geomagnetic activity.',
            powerSystems: 'No impacts expected.',
            spacecraft: 'No impacts expected.',
            otherSystems: 'Normal conditions - <span class="glossary-term-highlight" data-glossary-key="aurora">Aurora</span> visible only at high latitudes (near poles).',
            frequency: 'Normal conditions',
            link: 'https://www.swpc.noaa.gov/noaa-scales-explanation'
        },
        'G1': {
            level: 'G1 (Minor)',
            kp: 'Kp = 5',
            icon: 'fa-exclamation-triangle',
            color: '#FFFF00',
            description: 'G1 (Minor) - <span class="glossary-term-highlight" data-glossary-key="kp_index">Kp=5</span>',
            powerSystems: 'Weak <span class="glossary-term-highlight" data-glossary-key="power_grid_impact">power grid</span> fluctuations can occur.',
            spacecraft: 'Minor impact on <span class="glossary-term-highlight" data-glossary-key="satellite_impact">satellite operations</span> possible.',
            otherSystems: 'Migratory animals are affected; <span class="glossary-term-highlight" data-glossary-key="aurora">aurora</span> commonly visible at high latitudes (northern Michigan and Maine).',
            frequency: '1700 per <span class="glossary-term-highlight" data-glossary-key="solar_cycle">cycle</span> (900 days per <span class="glossary-term-highlight" data-glossary-key="solar_cycle">cycle</span>)',
            link: 'https://www.swpc.noaa.gov/noaa-scales-explanation'
        },
        'G2': {
            level: 'G2 (Moderate)',
            kp: 'Kp = 6',
            icon: 'fa-exclamation-circle',
            color: '#FFA500',
            description: 'G2 (Moderate) - <span class="glossary-term-highlight" data-glossary-key="kp_index">Kp=6</span>',
            powerSystems: 'High-latitude <span class="glossary-term-highlight" data-glossary-key="power_grid_impact">power systems</span> may experience voltage alarms; long-duration <span class="glossary-term-highlight" data-glossary-key="geomagnetic_storm">storms</span> may cause transformer damage.',
            spacecraft: 'Corrective actions to orientation may be required; possible changes in <span class="glossary-term-highlight" data-glossary-key="satellite_drag">drag</span> affect orbit predictions.',
            otherSystems: '<span class="glossary-term-highlight" data-glossary-key="hf_radio_impact">HF radio</span> propagation can fade at higher latitudes; <span class="glossary-term-highlight" data-glossary-key="aurora">aurora</span> visible as low as New York and Idaho (typically 55° geomagnetic lat.).',
            frequency: '600 per <span class="glossary-term-highlight" data-glossary-key="solar_cycle">cycle</span> (360 days per <span class="glossary-term-highlight" data-glossary-key="solar_cycle">cycle</span>)',
            link: 'https://www.swpc.noaa.gov/noaa-scales-explanation'
        },
        'G3': {
            level: 'G3 (Strong)',
            kp: 'Kp = 7',
            icon: 'fa-bolt',
            color: '#FF8C00',
            description: 'G3 (Strong) - <span class="glossary-term-highlight" data-glossary-key="kp_index">Kp=7</span>',
            powerSystems: 'Voltage corrections may be required; false alarms triggered on some <span class="glossary-term-highlight" data-glossary-key="power_grid_impact">protection devices</span>.',
            spacecraft: 'Surface charging may occur on <span class="glossary-term-highlight" data-glossary-key="satellite_impact">satellite</span> components; <span class="glossary-term-highlight" data-glossary-key="satellite_drag">drag</span> may increase on low-Earth-orbit satellites; corrections may be needed for orientation problems.',
            otherSystems: 'Intermittent <span class="glossary-term-highlight" data-glossary-key="gps_impact">satellite navigation</span> and low-frequency radio navigation problems may occur; <span class="glossary-term-highlight" data-glossary-key="hf_radio_impact">HF radio</span> may be intermittent; <span class="glossary-term-highlight" data-glossary-key="aurora">aurora</span> visible as low as Illinois and Oregon (typically 50° geomagnetic lat.).',
            frequency: '200 per <span class="glossary-term-highlight" data-glossary-key="solar_cycle">cycle</span> (130 days per <span class="glossary-term-highlight" data-glossary-key="solar_cycle">cycle</span>)',
            link: 'https://www.swpc.noaa.gov/noaa-scales-explanation'
        },
        'G4': {
            level: 'G4 (Severe)',
            kp: 'Kp = 8, including a 9-',
            icon: 'fa-radiation-alt',
            color: '#FF0000',
            description: 'G4 (Severe) - <span class="glossary-term-highlight" data-glossary-key="kp_index">Kp=8</span>, including a 9-',
            powerSystems: 'Possible widespread voltage control problems; some <span class="glossary-term-highlight" data-glossary-key="power_grid_impact">protective systems</span> will mistakenly trip out key assets from the grid.',
            spacecraft: 'May experience <span class="glossary-term-highlight" data-glossary-key="satellite_impact">surface charging</span> and tracking problems; corrections may be needed for orientation problems.',
            otherSystems: '<span class="glossary-term-highlight" data-glossary-key="power_grid_impact">Induced pipeline currents</span> affect preventive measures; <span class="glossary-term-highlight" data-glossary-key="hf_radio_impact">HF radio</span> propagation sporadic; <span class="glossary-term-highlight" data-glossary-key="gps_impact">satellite navigation</span> degraded for hours; low-frequency radio navigation disrupted; <span class="glossary-term-highlight" data-glossary-key="aurora">aurora</span> visible as low as Alabama and northern California (typically 45° geomagnetic lat.).',
            frequency: '100 per <span class="glossary-term-highlight" data-glossary-key="solar_cycle">cycle</span> (60 days per <span class="glossary-term-highlight" data-glossary-key="solar_cycle">cycle</span>)',
            link: 'https://www.swpc.noaa.gov/noaa-scales-explanation'
        },
        'G5': {
            level: 'G5 (Extreme)',
            kp: 'Kp = 9',
            icon: 'fa-skull-crossbones',
            color: '#8B0000',
            description: 'G5 (Extreme) - <span class="glossary-term-highlight" data-glossary-key="kp_index">Kp=9</span>',
            powerSystems: 'Widespread voltage control problems and <span class="glossary-term-highlight" data-glossary-key="power_grid_impact">protective system problems</span> can occur; some grid systems may experience complete collapse or blackouts; transformers may experience damage.',
            spacecraft: 'May experience extensive <span class="glossary-term-highlight" data-glossary-key="satellite_impact">surface charging</span>; problems with orientation, uplink/downlink and tracking <span class="glossary-term-highlight" data-glossary-key="satellite_impact">satellites</span>.',
            otherSystems: '<span class="glossary-term-highlight" data-glossary-key="power_grid_impact">Pipeline currents</span> can reach hundreds of amps; <span class="glossary-term-highlight" data-glossary-key="hf_radio_impact">HF radio</span> propagation may be impossible in many areas for one to two days; <span class="glossary-term-highlight" data-glossary-key="gps_impact">satellite navigation</span> may be degraded for days; low-frequency radio navigation can be out for hours; <span class="glossary-term-highlight" data-glossary-key="aurora">aurora</span> visible as low as Florida and southern Texas (typically 40° geomagnetic lat.).',
            frequency: '4 per <span class="glossary-term-highlight" data-glossary-key="solar_cycle">cycle</span> (4 days per <span class="glossary-term-highlight" data-glossary-key="solar_cycle">cycle</span>)',
            link: 'https://www.swpc.noaa.gov/noaa-scales-explanation'
        }
    };
    
    /**
     * Display storm level details
     */
    function showStormLevelDetails(level) {
        const data = stormLevelData[level];
        if (!data) return;
        
        const $details = $('#storm-level-details');
        const $content = $('#storm-level-details-content');
        
        // Build HTML content
        let html = `
            <div class="d-flex justify-content-between align-items-start mb-3">
                <div>
                    <h5 class="mb-1">
                        <i class="fas ${data.icon} me-2" style="color: ${data.color};"></i>
                        ${data.level}
                        <span class="badge ms-2" style="background-color: ${data.color}; ${data.color === '#FFFF00' ? 'color: #000000;' : 'color: white;'}">${data.kp}</span>
                    </h5>
                    <p class="text-muted mb-0">${data.description}</p>
                </div>
                <a href="${data.link}" target="_blank" class="btn btn-sm btn-outline-secondary" title="Learn more about NOAA Space Weather Scales">
                    <i class="fas fa-external-link-alt me-1"></i> Learn More
                </a>
            </div>
            
            <div class="row g-3">
                <div class="col-md-4">
                    <div class="p-3 rounded border" style="background-color: rgba(255, 193, 7, 0.1); border-color: rgba(255, 193, 7, 0.3) !important;">
                        <h6 class="mb-2">
                            <i class="fas fa-bolt text-warning me-2"></i>
                            <span class="glossary-term-highlight" data-glossary-key="power_grid_impact">Power Systems</span>
                        </h6>
                        <p class="small mb-0">${data.powerSystems}</p>
                    </div>
                </div>
                <div class="col-md-4">
                    <div class="p-3 rounded border" style="background-color: rgba(0, 123, 255, 0.1); border-color: rgba(0, 123, 255, 0.3) !important;">
                        <h6 class="mb-2">
                            <i class="fas fa-satellite text-info me-2"></i>
                            <span class="glossary-term-highlight" data-glossary-key="satellite_impact">Spacecraft Operations</span>
                        </h6>
                        <p class="small mb-0">${data.spacecraft}</p>
                    </div>
                </div>
                <div class="col-md-4">
                    <div class="p-3 rounded border" style="background-color: rgba(40, 167, 69, 0.1); border-color: rgba(40, 167, 69, 0.3) !important;">
                        <h6 class="mb-2">
                            <i class="fas fa-globe-americas text-success me-2"></i>
                            Other Systems
                        </h6>
                        <p class="small mb-0">${data.otherSystems}</p>
                    </div>
                </div>
            </div>
            
            <div class="mt-3 pt-3 border-top">
                <div class="row">
                    <div class="col-md-6">
                        <small class="text-muted">
                            <i class="fas fa-chart-line me-1"></i>
                            <strong>Frequency:</strong> ${data.frequency}
                        </small>
                    </div>
                    <div class="col-md-6 text-md-end">
                        <small class="text-muted">
                            <span class="glossary-term-highlight" data-glossary-key="noaa_scales">NOAA Space Weather Scales</span>
                            <span class="glossary-term-highlight" data-glossary-key="geomagnetic_storm">Geomagnetic Storm</span>
                        </small>
                    </div>
                </div>
            </div>
        `;
        
        $content.html(html);
        $details.slideDown(300);
        
        // Attach glossary tooltips after a brief delay
        setTimeout(function() {
            if (typeof window.attachGlossaryTooltip !== 'undefined' && window.glossaryData) {
                $content.find('.glossary-term-highlight[data-glossary-key]').each(function() {
                    const key = $(this).data('glossary-key');
                    if (key && window.glossaryData[key] && !$(this).data('tooltip-attached')) {
                        window.attachGlossaryTooltip($(this), window.glossaryData[key]);
                        $(this).data('tooltip-attached', true);
                    }
                });
            } else if (typeof window.highlightGlossaryTerms === 'function') {
                window.highlightGlossaryTerms();
            }
        }, 100);
    }
    
    /**
     * Handle storm level button clicks
     */
    $(document).on('click', '.storm-level-btn', function(e) {
        e.stopPropagation(); // Prevent card collapse
        
        const level = $(this).data('level');
        if (!level) return;
        
        // Remove active state from all buttons
        $('.storm-level-btn').each(function() {
            $(this).find('.storm-level-indicator').css({
                'transform': 'scale(1)',
                'box-shadow': 'none',
                'border': 'none'
            });
        });
        
        // Add active state to clicked button
        const $indicator = $(this).find('.storm-level-indicator');
        $indicator.css({
            'transform': 'scale(1.05)',
            'box-shadow': '0 4px 12px rgba(0, 0, 0, 0.3)',
            'border': '2px solid rgba(255, 255, 255, 0.5)'
        });
        
        // Show details
        showStormLevelDetails(level);
        
        // Scroll to details section smoothly
        setTimeout(function() {
            const $details = $('#storm-level-details');
            if ($details.length) {
                $('html, body').animate({
                    scrollTop: $details.offset().top - 20
                }, 400);
            }
        }, 350);
    });
    
})();

