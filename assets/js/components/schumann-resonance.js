/**
 * Schumann Resonance Component
 * Loads and displays Schumann Resonance frequency data
 */

(function() {
    'use strict';
    
    let schumannChart = null;
    let fullDataset = null;
    let currentFetchedAt = null;
    let currentDataDate = null;
    let currentTimeframeHours = 168; // Default to 7d
    let currentStartDate = null;
    let currentEndDate = null;
    
    /**
     * Initialize date inputs with default values
     */
    function initializeDateInputs() {
        const startInput = document.getElementById('schumann-date-start');
        const endInput = document.getElementById('schumann-date-end');
        
        if (startInput && endInput) {
            const now = new Date();
            const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            
            // Set default values (7 days ago to now)
            startInput.value = sevenDaysAgo.toISOString().split('T')[0];
            endInput.value = now.toISOString().split('T')[0];
            
            currentStartDate = startInput.value;
            currentEndDate = endInput.value;
        }
    }
    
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
            console.warn('No Schumann Resonance data available to filter');
            return;
        }
        
        currentTimeframeHours = hours;
        const filteredData = filterDataByTimeframe(fullDataset, hours);
        
        if (filteredData.length === 0) {
            console.warn('No Schumann Resonance data available for selected timeframe');
            return;
        }
        
        renderSchumannChart(filteredData, currentFetchedAt, currentDataDate);
    }
    
    /**
     * Load Schumann Resonance data
     */
    function loadSchumannResonance() {
        const container = document.getElementById('schumann-resonance-container');
        const canvas = document.getElementById('schumann-resonance-chart');
        
        if (!canvas) {
            console.warn('Schumann Resonance chart canvas not found');
            return;
        }
        
        // Get date inputs
        const startInput = document.getElementById('schumann-date-start');
        const endInput = document.getElementById('schumann-date-end');
        
        let requestData = {
            _t: Date.now(),
            hours: currentTimeframeHours
        };
        
        // Use date range if provided, otherwise use hours
        if (startInput && endInput && startInput.value && endInput.value) {
            requestData.start_date = startInput.value;
            requestData.end_date = endInput.value;
            currentStartDate = startInput.value;
            currentEndDate = endInput.value;
        }
        
        // Store whether we're using date range for use in success callback
        const usingDateRange = startInput && endInput && startInput.value && endInput.value;
        const requestStartDate = usingDateRange ? startInput.value : null;
        const requestEndDate = usingDateRange ? endInput.value : null;
        
        $.ajax({
            url: 'api/get_schumann_resonance.php',
            method: 'GET',
            data: requestData,
            cache: false,
            dataType: 'json',
            success: function(response) {
                if (response.success && response.data && response.data.length > 0) {
                    // Filter data to ensure it matches the requested date range
                    let filteredData = response.data;
                    
                    // If using date range, filter the data to match exactly
                    if (usingDateRange && requestStartDate && requestEndDate) {
                        const startDate = new Date(requestStartDate + 'T00:00:00Z');
                        const endDate = new Date(requestEndDate + 'T23:59:59Z');
                        
                        filteredData = response.data.filter(function(point) {
                            const pointDate = new Date(point.datetime);
                            return pointDate >= startDate && pointDate <= endDate;
                        });
                    }
                    
                    if (filteredData.length === 0) {
                        showSchumannError('No Schumann Resonance data available for the selected date range');
                        return;
                    }
                    
                    fullDataset = filteredData;
                    currentFetchedAt = response.fetched_at || null;
                    currentDataDate = response.data_date || null;
                    
                    // Show warning if this is sample data
                    const warningEl = document.getElementById('schumann-data-warning');
                    if (warningEl && response.is_sample_data) {
                        warningEl.style.display = 'block';
                    } else if (warningEl) {
                        warningEl.style.display = 'none';
                    }
                    
                    // If using date range, render directly; otherwise filter by timeframe
                    if (usingDateRange) {
                        renderSchumannChart(fullDataset, currentFetchedAt, currentDataDate);
                    } else {
                        updateChartWithTimeframe(currentTimeframeHours);
                    }
                } else {
                    showSchumannError('No Schumann Resonance data available');
                }
            },
            error: function(xhr, status, error) {
                console.error('Failed to load Schumann Resonance data:', error);
                
                // Check if it's a date validation error
                if (xhr.status === 400) {
                    try {
                        const errorResponse = JSON.parse(xhr.responseText);
                        if (errorResponse.error) {
                            showSchumannError(errorResponse.error);
                            return;
                        }
                    } catch (e) {
                        // Fall through to generic error
                    }
                }
                
                showSchumannError('Failed to load Schumann Resonance data. Please try again later.');
            }
        });
    }
    
    /**
     * Render Schumann Resonance chart
     */
    function renderSchumannChart(data, fetchedAt, dataDate) {
        const ctx = document.getElementById('schumann-resonance-chart');
        if (!ctx) return;
        
        // Sort data by datetime
        const sortedData = [...data].sort((a, b) => new Date(a.datetime) - new Date(b.datetime));
        
        // Extract labels and values
        const labels = sortedData.map(d => {
            const date = new Date(d.datetime);
            return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' + 
                   date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        });
        
        const frequencies = sortedData.map(d => parseFloat(d.frequency || d.value || 7.83));
        
        // Calculate Y-axis range with padding
        const minFreq = Math.min(...frequencies);
        const maxFreq = Math.max(...frequencies);
        const range = maxFreq - minFreq;
        const padding = Math.max(0.02, range * 0.1); // At least 0.02 Hz padding, or 10% of range
        const yMin = Math.max(7.70, minFreq - padding);
        const yMax = Math.min(7.95, maxFreq + padding);
        
        // Update current frequency display
        if (frequencies.length > 0) {
            const currentFreq = frequencies[frequencies.length - 1];
            const currentFreqEl = document.getElementById('schumann-current-frequency');
            if (currentFreqEl) {
                currentFreqEl.textContent = currentFreq.toFixed(2) + ' Hz';
            }
        }
        
        // Update timeframe label
        const timeframeEl = document.getElementById('schumann-chart-timeframe');
        if (timeframeEl) {
            if (currentStartDate && currentEndDate) {
                const startDate = new Date(currentStartDate);
                const endDate = new Date(currentEndDate);
                timeframeEl.innerHTML = `<i class="fas fa-calendar-alt"></i> ${startDate.toLocaleDateString()} to ${endDate.toLocaleDateString()} | Data points: ${frequencies.length}`;
            } else if (dataDate) {
                timeframeEl.innerHTML = `<i class="fas fa-calendar-alt"></i> Last ${currentTimeframeHours}h | Data from: ${new Date(dataDate).toLocaleString()}`;
            }
        }
        
        // Destroy existing chart if it exists
        if (schumannChart) {
            schumannChart.destroy();
        }
        
        // Custom plugin to fill baseline area to bottom
        const baselineFillPlugin = {
            id: 'baselineFill',
            afterDatasetsDraw: (chart) => {
                const ctx = chart.ctx;
                const meta = chart.getDatasetMeta(1); // Baseline is dataset index 1
                const yScale = chart.scales.y;
                const baselineValue = 7.83;
                
                if (!meta || meta.hidden) return;
                
                ctx.save();
                ctx.beginPath();
                
                // Get the baseline points
                const points = meta.data;
                if (points.length === 0) {
                    ctx.restore();
                    return;
                }
                
                // Start from first point
                const firstPoint = points[0];
                ctx.moveTo(firstPoint.x, firstPoint.y);
                
                // Draw line along baseline
                for (let i = 1; i < points.length; i++) {
                    const point = points[i];
                    ctx.lineTo(point.x, point.y);
                }
                
                // Draw down to bottom of chart
                const lastPoint = points[points.length - 1];
                const bottomY = yScale.bottom;
                ctx.lineTo(lastPoint.x, bottomY);
                
                // Draw back along bottom
                ctx.lineTo(firstPoint.x, bottomY);
                
                // Close path
                ctx.closePath();
                
                // Fill with gradient
                const gradient = ctx.createLinearGradient(0, firstPoint.y, 0, bottomY);
                gradient.addColorStop(0, 'rgba(107, 114, 128, 0.2)');
                gradient.addColorStop(0.5, 'rgba(107, 114, 128, 0.15)');
                gradient.addColorStop(1, 'rgba(107, 114, 128, 0.08)');
                
                ctx.fillStyle = gradient;
                ctx.fill();
                
                ctx.restore();
            }
        };
        
        // Create new chart
        schumannChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Frequency (Hz)',
                    data: frequencies,
                    borderColor: 'rgba(59, 130, 246, 1)',
                    backgroundColor: 'rgba(59, 130, 246, 0.1)',
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHoverRadius: 6,
                    pointHoverBorderWidth: 2,
                    pointHoverBackgroundColor: 'rgba(59, 130, 246, 1)',
                    pointHoverBorderColor: '#ffffff',
                    tension: 0.4,
                    fill: true
                }, {
                    label: 'Baseline (7.83 Hz)',
                    data: new Array(frequencies.length).fill(7.83),
                    borderColor: 'rgba(107, 114, 128, 0.8)',
                    backgroundColor: 'rgba(107, 114, 128, 0.15)',
                    borderWidth: 2,
                    borderDash: [5, 5],
                    pointRadius: 0,
                    pointHoverRadius: 0,
                    fill: false,
                    tension: 0
                }]
            },
            plugins: [baselineFillPlugin],
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    intersect: false,
                    mode: 'index'
                },
                plugins: {
                    legend: {
                        display: true,
                        position: 'top'
                    },
                    tooltip: {
                        enabled: true,
                        callbacks: {
                            title: function(context) {
                                return context[0].label || '';
                            },
                            label: function(context) {
                                if (context.datasetIndex === 0) {
                                    const value = context.parsed.y;
                                    const dateTime = sortedData[context.dataIndex].datetime;
                                    return `Frequency: ${value.toFixed(2)} Hz (${new Date(dateTime).toLocaleString()})`;
                                }
                                return 'Baseline: 7.83 Hz';
                            }
                        },
                        backgroundColor: 'rgba(0, 0, 0, 0.8)',
                        titleColor: '#fff',
                        bodyColor: '#fff',
                        borderColor: 'rgba(59, 130, 246, 1)',
                        borderWidth: 1,
                        padding: 10,
                        displayColors: true
                    }
                },
                scales: {
                    y: {
                        beginAtZero: false,
                        min: yMin,
                        max: yMax,
                        title: {
                            display: true,
                            text: 'Frequency (Hz)'
                        },
                        ticks: {
                            stepSize: 0.01,
                            callback: function(value) {
                                return value.toFixed(2);
                            }
                        }
                    },
                    x: {
                        title: {
                            display: true,
                            text: 'Time'
                        },
                        ticks: {
                            maxRotation: 45,
                            minRotation: 45,
                            maxTicksLimit: 12
                        }
                    }
                }
            }
        });
    }
    
    /**
     * Show error message
     */
    function showSchumannError(message) {
        const container = document.getElementById('schumann-resonance-container');
        if (container) {
            container.innerHTML = `<div class="alert alert-warning text-center py-4">${message}</div>`;
        }
    }
    
    /**
     * Initialize Schumann Resonance chart when card is loaded
     */
    function initSchumannResonance() {
        // Initialize date inputs
        initializeDateInputs();
        
        // Check if chart canvas exists
        if (document.getElementById('schumann-resonance-chart')) {
            loadSchumannResonance();
        }
    }
    
    // Auto-initialize when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initSchumannResonance);
    } else {
        initSchumannResonance();
    }
    
    // Expose function for manual initialization
    window.loadSchumannResonance = loadSchumannResonance;
    
    // Listen for card expansion to auto-load
    $(document).on('shown.bs.collapse', '.card-body', function() {
        const $card = $(this).closest('.card-wrapper');
        const cardId = $card.data('card-id');
        if (cardId === 'schumann-resonance' && !schumannChart) {
            initializeDateInputs();
            loadSchumannResonance();
        }
    });
    
    // Handle date filter changes
    $(document).on('change', '#schumann-date-start, #schumann-date-end', function(e) {
        e.stopPropagation();
        const startInput = document.getElementById('schumann-date-start');
        const endInput = document.getElementById('schumann-date-end');
        
        // Wait a moment to ensure both inputs have been updated
        setTimeout(function() {
            if (startInput && endInput && startInput.value && endInput.value) {
                // Validate dates
                if (new Date(startInput.value) > new Date(endInput.value)) {
                    alert('Start date must be before end date');
                    // Reset to previous values
                    if (currentStartDate) startInput.value = currentStartDate;
                    if (currentEndDate) endInput.value = currentEndDate;
                    return;
                }
                
                // Update current date values
                currentStartDate = startInput.value;
                currentEndDate = endInput.value;
                
                // Clear timeframe button active state
                $('.schumann-timeframe-btn').removeClass('active');
                
                // Clear fullDataset to force fresh load
                fullDataset = null;
                
                // Reload data with new date range
                loadSchumannResonance();
            } else if (startInput && endInput && (!startInput.value || !endInput.value)) {
                // If one date is cleared, switch back to timeframe mode
                currentStartDate = null;
                currentEndDate = null;
                if (fullDataset && fullDataset.length > 0) {
                    updateChartWithTimeframe(currentTimeframeHours);
                } else {
                    loadSchumannResonance();
                }
            }
        }, 100);
    });
    
    // Handle timeframe button clicks
    $(document).on('click', '.schumann-timeframe-btn', function(e) {
        e.stopPropagation(); // Prevent card collapse
        
        const hours = parseInt($(this).data('hours'));
        if (!hours) return;
        
        // Update active button
        $('.schumann-timeframe-btn').removeClass('active');
        $(this).addClass('active');
        
        // Clear date inputs
        const startInput = document.getElementById('schumann-date-start');
        const endInput = document.getElementById('schumann-date-end');
        if (startInput) startInput.value = '';
        if (endInput) endInput.value = '';
        currentStartDate = null;
        currentEndDate = null;
        
        // Update chart with filtered data
        if (fullDataset && fullDataset.length > 0) {
            updateChartWithTimeframe(hours);
        } else {
            loadSchumannResonance();
        }
    });
    
    // Handle refresh button
    $(document).on('click', '#btn-refresh-schumann', function(e) {
        e.stopPropagation();
        // Clear cached dataset to force fresh fetch
        fullDataset = null;
        // Add refresh parameter to force server-side cache bypass
        const $btn = $(this);
        const originalHtml = $btn.html();
        $btn.prop('disabled', true).html('<i class="fas fa-spinner fa-spin"></i>');
        
        // Modify loadSchumannResonance to include refresh parameter
        const container = document.getElementById('schumann-resonance-container');
        const canvas = document.getElementById('schumann-resonance-chart');
        
        if (!canvas) {
            $btn.prop('disabled', false).html(originalHtml);
            return;
        }
        
        const startInput = document.getElementById('schumann-date-start');
        const endInput = document.getElementById('schumann-date-end');
        
        let requestData = {
            _t: Date.now(),
            refresh: true, // Force refresh parameter
            hours: currentTimeframeHours
        };
        
        // Use date range if provided, otherwise use hours
        if (startInput && endInput && startInput.value && endInput.value) {
            requestData.start_date = startInput.value;
            requestData.end_date = endInput.value;
        }
        
        const usingDateRange = startInput && endInput && startInput.value && endInput.value;
        const requestStartDate = usingDateRange ? startInput.value : null;
        const requestEndDate = usingDateRange ? endInput.value : null;
        
        $.ajax({
            url: 'api/get_schumann_resonance.php',
            method: 'GET',
            data: requestData,
            cache: false,
            dataType: 'json',
            success: function(response) {
                $btn.prop('disabled', false).html(originalHtml);
                if (response.success && response.data && response.data.length > 0) {
                    let filteredData = response.data;
                    
                    if (usingDateRange && requestStartDate && requestEndDate) {
                        const startDate = new Date(requestStartDate + 'T00:00:00Z');
                        const endDate = new Date(requestEndDate + 'T23:59:59Z');
                        
                        filteredData = response.data.filter(function(point) {
                            const pointDate = new Date(point.datetime);
                            return pointDate >= startDate && pointDate <= endDate;
                        });
                    }
                    
                    if (filteredData.length === 0) {
                        showSchumannError('No Schumann Resonance data available for the selected date range');
                        return;
                    }
                    
                    fullDataset = filteredData;
                    currentFetchedAt = response.fetched_at || null;
                    currentDataDate = response.data_date || null;
                    
                    const warningEl = document.getElementById('schumann-data-warning');
                    if (warningEl && response.is_sample_data) {
                        warningEl.style.display = 'block';
                    } else if (warningEl) {
                        warningEl.style.display = 'none';
                    }
                    
                    if (usingDateRange) {
                        renderSchumannChart(fullDataset, currentFetchedAt, currentDataDate);
                    } else {
                        updateChartWithTimeframe(currentTimeframeHours);
                    }
                } else {
                    showSchumannError('No Schumann Resonance data available');
                }
            },
            error: function(xhr, status, error) {
                $btn.prop('disabled', false).html(originalHtml);
                console.error('Failed to load Schumann Resonance data:', error);
                
                if (xhr.status === 400) {
                    try {
                        const errorResponse = JSON.parse(xhr.responseText);
                        if (errorResponse.error) {
                            showSchumannError(errorResponse.error);
                            return;
                        }
                    } catch (e) {
                        // Fall through to generic error
                    }
                }
                
                showSchumannError('Failed to load Schumann Resonance data. Please try again later.');
            }
        });
    });
    
})();

