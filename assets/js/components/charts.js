/**
 * Charts Component
 * Handles chart initialization, data loading, and rendering for all dashboard charts
 */
(function() {
    'use strict';

    // Chart state - expose to window for compatibility
    let charts = {
        timeline: null,
        scatter: null,
        scatterKp: null,      // Separate chart for Kp Index
        scatterWind: null,    // Separate chart for Wind Speed
        bar: null,
        heatmap: null
    };
    
    // Chart type state for scatter charts
    let scatterChartType = 'scatter'; // 'scatter', 'density', 'box', 'trend'
    
    // Chart type state for bar charts
    let barChartType = 'bar'; // 'bar', 'horizontal', 'pie', 'trend'
    
    // Chart type state for heatmap charts
    let heatmapChartType = 'bubble'; // 'bubble', 'timeseries'

    // Expose charts object via window for compatibility
    Object.defineProperty(window, 'charts', {
        get: function() { return charts; },
        set: function(value) { charts = value; },
        configurable: true
    });

    // Helper function to initialize heatmap chart
    function initializeHeatmapChart(chartType) {
        const heatmapCtx = document.getElementById('heatmap-chart');
        if (!heatmapCtx) return;
        
        // Destroy existing chart if it exists
        if (charts.heatmap) {
            charts.heatmap.destroy();
        }
        
        // Get current theme colors
        const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
        const isLight = currentTheme === 'light';
        const textColor = isLight ? 'rgba(30, 41, 59, 0.9)' : 'rgba(226, 232, 240, 0.8)';
        const tickColor = isLight ? 'rgba(30, 41, 59, 0.7)' : 'rgba(226, 232, 240, 0.7)';
        const gridColor = isLight ? 'rgba(226, 232, 240, 0.3)' : 'rgba(51, 65, 85, 0.3)';
        
        // Determine chart type
        let type;
        if (chartType === 'bubble') {
            type = 'bubble';
        } else if (chartType === 'timeseries') {
            type = 'line';
        } else {
            type = 'scatter';
        }
        
        charts.heatmap = new Chart(heatmapCtx, {
            type: type,
            data: {
                datasets: []
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                aspectRatio: 1.5,
                scales: {
                    x: {
                        title: {
                            display: true,
                            text: 'Kp Index',
                            color: textColor
                        },
                        ticks: {
                            color: tickColor
                        },
                        grid: {
                            color: gridColor
                        }
                    },
                    y: {
                        title: {
                            display: true,
                            text: 'Earthquake Magnitude',
                            color: textColor
                        },
                        ticks: {
                            color: tickColor
                        },
                        grid: {
                            color: gridColor
                        }
                    }
                },
                plugins: {
                    legend: {
                        labels: {
                            color: textColor
                        }
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                if (type === 'line') {
                                    // Time series mode
                                    return context.dataset.label + ': ' + context.parsed.y.toFixed(2);
                                } else if (type === 'bubble') {
                                    const r = context.raw.r;
                                    const count = Math.round((r - 3) / 1.5);
                                    return `Kp: ${context.parsed.x}, Magnitude: ${context.parsed.y}, Frequency: ${count}`;
                                } else {
                                    const v = context.raw.v || 1;
                                    return `Kp: ${context.parsed.x}, Magnitude: ${context.parsed.y}, Frequency: ${v}`;
                                }
                            }
                        }
                    }
                }
            }
        });
    }

    // Initialize all charts
    window.initCharts = function() {
        console.log('initCharts called');
        // Timeline chart
        const timelineCtx = document.getElementById('timeline-chart');
        if (timelineCtx) {
            // Get current theme to set initial colors
            const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
            const isLight = currentTheme === 'light';
            const textColor = isLight ? 'rgba(30, 41, 59, 0.9)' : 'rgba(226, 232, 240, 0.8)';
            const tickColor = isLight ? 'rgba(30, 41, 59, 0.7)' : 'rgba(226, 232, 240, 0.7)';
            const gridColor = isLight ? 'rgba(226, 232, 240, 0.3)' : 'rgba(51, 65, 85, 0.3)';
            
            charts.timeline = new Chart(timelineCtx, {
                type: 'line',
                data: {
                    labels: [],
                    datasets: []
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: true,
                    aspectRatio: 2.5,
                    scales: {
                        x: {
                            type: 'category',
                            title: {
                                display: true,
                                text: 'Time',
                                color: textColor
                            },
                            ticks: {
                                color: tickColor,
                                maxRotation: 45,
                                minRotation: 45,
                                maxTicksLimit: 24
                            },
                            grid: {
                                color: gridColor
                            }
                        },
                        y: { 
                            beginAtZero: true,
                            title: {
                                display: true,
                                text: 'Magnitude',
                                color: 'rgb(239, 68, 68)' // Red to match Earthquake Magnitude
                            },
                            ticks: {
                                color: 'rgba(239, 68, 68, 0.8)' // Red ticks
                            },
                            grid: {
                                color: gridColor
                            }
                        },
                        y1: {
                            type: 'linear',
                            display: true,
                            position: 'right',
                            title: {
                                display: true,
                                text: 'Kp Index',
                                color: 'rgb(37, 99, 235)' // Blue to match Kp Index
                            },
                            ticks: {
                                color: 'rgba(37, 99, 235, 0.8)' // Blue ticks
                            },
                            grid: {
                                drawOnChartArea: false
                            }
                        },
                        y2: {
                            type: 'linear',
                            display: true,
                            position: 'right',
                            title: {
                                display: true,
                                text: 'Flares',
                                color: 'rgb(245, 158, 11)' // Orange to match Solar Flares
                            },
                            ticks: {
                                color: 'rgba(245, 158, 11, 0.8)' // Orange ticks
                            },
                            grid: {
                                drawOnChartArea: false
                            },
                            afterFit: function(scale) {
                                scale.width = 50;
                            }
                        }
                    },
                    plugins: {
                        legend: {
                            labels: {
                                color: textColor
                            }
                        },
                        tooltip: {
                            mode: 'index',
                            intersect: false
                        }
                    }
                }
            });
        }
        
        // Scatter chart (legacy - keep for backward compatibility)
        const scatterCtx = document.getElementById('scatter-chart');
        if (scatterCtx) {
            // Get current theme to set initial colors
            const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
            const isLight = currentTheme === 'light';
            const textColor = isLight ? 'rgba(30, 41, 59, 0.9)' : 'rgba(226, 232, 240, 0.8)';
            const tickColor = isLight ? 'rgba(30, 41, 59, 0.7)' : 'rgba(226, 232, 240, 0.7)';
            const gridColor = isLight ? 'rgba(226, 232, 240, 0.3)' : 'rgba(51, 65, 85, 0.3)';
            
            charts.scatter = new Chart(scatterCtx, {
                type: 'scatter',
                data: {
                    datasets: []
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: true,
                    aspectRatio: 1.5,
                    scales: {
                        x: {
                            title: {
                                display: true,
                                text: 'Kp Index / Wind Speed (km/s)',
                                color: textColor
                            },
                            ticks: {
                                color: tickColor
                            },
                            grid: {
                                color: gridColor
                            }
                        },
                        y: {
                            title: {
                                display: true,
                                text: 'Magnitude',
                                color: 'rgb(239, 68, 68)' // Red for magnitude
                            },
                            ticks: {
                                color: 'rgba(239, 68, 68, 0.8)' // Red ticks
                            },
                            grid: {
                                color: gridColor
                            }
                        }
                    },
                    plugins: {
                        legend: {
                            labels: {
                                color: textColor
                            }
                        },
                        tooltip: {
                            callbacks: {
                                label: function(context) {
                                    const datasetLabel = context.dataset.label;
                                    const x = context.parsed.x;
                                    const y = context.parsed.y;
                                    // Format tooltip based on dataset type
                                    if (datasetLabel.includes('Kp Index')) {
                                        return `${datasetLabel}: Kp=${x.toFixed(1)}, Magnitude=${y.toFixed(1)}`;
                                    } else if (datasetLabel.includes('Wind Speed')) {
                                        return `${datasetLabel}: Speed=${x.toFixed(0)} km/s, Magnitude=${y.toFixed(1)}`;
                                    }
                                    return `${datasetLabel}: (${x.toFixed(2)}, ${y.toFixed(2)})`;
                                }
                            }
                        }
                    }
                }
            });
        }
        
        // Initialize Kp Index chart (will be recreated when type changes)
        initializeScatterChartKp();
        
        // Initialize Wind Speed chart (will be recreated when type changes)
        initializeScatterChartWind();
        
        // Bar chart
        const barCtx = document.getElementById('bar-chart');
        if (barCtx) {
            // Get current theme to set initial colors
            const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
            const isLight = currentTheme === 'light';
            const textColor = isLight ? 'rgba(30, 41, 59, 0.9)' : 'rgba(226, 232, 240, 0.8)';
            const tickColor = isLight ? 'rgba(30, 41, 59, 0.7)' : 'rgba(226, 232, 240, 0.7)';
            const gridColor = isLight ? 'rgba(226, 232, 240, 0.3)' : 'rgba(51, 65, 85, 0.3)';
            
            charts.bar = new Chart(barCtx, {
                type: 'bar',
                data: {
                    labels: [],
                    datasets: []
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: true,
                    aspectRatio: 1.5,
                    scales: {
                        y: {
                            beginAtZero: true,
                            title: {
                                display: true,
                                text: 'Count',
                                color: textColor
                            },
                            ticks: {
                                color: tickColor
                            },
                            grid: {
                                color: gridColor
                            }
                        },
                        x: {
                            ticks: {
                                color: tickColor
                            },
                            grid: {
                                color: gridColor
                            }
                        }
                    },
                    plugins: {
                        legend: {
                            display: true,
                            labels: {
                                color: textColor
                            }
                        },
                        tooltip: {
                            callbacks: {
                                label: function(context) {
                                    const label = context.dataset.label || '';
                                    const value = context.parsed.y;
                                    const total = context.dataset.data.reduce((a, b) => a + b, 0);
                                    const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
                                    return `${label}: ${value} (${percentage}%)`;
                                }
                            }
                        }
                    }
                }
            });
        }
        
        // Heatmap chart (using bubble chart for frequency visualization)
        const heatmapCtx = document.getElementById('heatmap-chart');
        if (heatmapCtx) {
            initializeHeatmapChart('bubble');
        }
    };

    // Helper function to initialize Kp Index chart
    function initializeScatterChartKp() {
        const scatterKpCtx = document.getElementById('scatter-chart-kp');
        if (!scatterKpCtx) return;
        
        // Destroy existing chart if it exists
        if (charts.scatterKp) {
            charts.scatterKp.destroy();
        }
        
        const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
        const isLight = currentTheme === 'light';
        const textColor = isLight ? 'rgba(30, 41, 59, 0.9)' : 'rgba(226, 232, 240, 0.8)';
        const tickColor = isLight ? 'rgba(30, 41, 59, 0.7)' : 'rgba(226, 232, 240, 0.7)';
        const gridColor = isLight ? 'rgba(226, 232, 240, 0.3)' : 'rgba(51, 65, 85, 0.3)';
        
        charts.scatterKp = new Chart(scatterKpCtx, {
            type: 'scatter',
            data: {
                datasets: []
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: {
                        title: {
                            display: true,
                            text: 'Kp Index',
                            color: textColor
                        },
                        ticks: {
                            color: tickColor,
                            stepSize: 1
                        },
                        grid: {
                            color: gridColor
                        },
                        beginAtZero: true
                    },
                    y: {
                        title: {
                            display: true,
                            text: 'Magnitude',
                            color: 'rgb(239, 68, 68)'
                        },
                        ticks: {
                            color: 'rgba(239, 68, 68, 0.8)'
                        },
                        grid: {
                            color: gridColor
                        },
                        beginAtZero: true
                    }
                },
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                const x = context.parsed.x;
                                const y = context.parsed.y;
                                return `Kp Index: ${x.toFixed(1)}, Magnitude: ${y.toFixed(1)}`;
                            }
                        }
                    }
                }
            }
        });
    }
    
    // Helper function to initialize Wind Speed chart
    function initializeScatterChartWind() {
        const scatterWindCtx = document.getElementById('scatter-chart-wind');
        if (!scatterWindCtx) return;
        
        // Destroy existing chart if it exists
        if (charts.scatterWind) {
            charts.scatterWind.destroy();
        }
        
        const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
        const isLight = currentTheme === 'light';
        const textColor = isLight ? 'rgba(30, 41, 59, 0.9)' : 'rgba(226, 232, 240, 0.8)';
        const tickColor = isLight ? 'rgba(30, 41, 59, 0.7)' : 'rgba(226, 232, 240, 0.7)';
        const gridColor = isLight ? 'rgba(226, 232, 240, 0.3)' : 'rgba(51, 65, 85, 0.3)';
        
        charts.scatterWind = new Chart(scatterWindCtx, {
            type: 'scatter',
            data: {
                datasets: []
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: {
                        title: {
                            display: true,
                            text: 'Solar Wind Speed (km/s)',
                            color: textColor
                        },
                        ticks: {
                            color: tickColor
                        },
                        grid: {
                            color: gridColor
                        },
                        beginAtZero: true
                    },
                    y: {
                        title: {
                            display: true,
                            text: 'Magnitude',
                            color: 'rgb(239, 68, 68)'
                        },
                        ticks: {
                            color: 'rgba(239, 68, 68, 0.8)'
                        },
                        grid: {
                            color: gridColor
                        },
                        beginAtZero: true
                    }
                },
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                const x = context.parsed.x;
                                const y = context.parsed.y;
                                return `Wind Speed: ${x.toFixed(0)} km/s, Magnitude: ${y.toFixed(1)}`;
                            }
                        }
                    }
                }
            }
        });
    }

    // Update all charts with data
    window.updateCharts = function() {
        const currentDateRange = window.currentDateRange || {
            start: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
            end: new Date().toISOString().split('T')[0]
        };
        
        console.log('updateCharts called', { start: currentDateRange.start, end: currentDateRange.end });
        // Load data for charts
        $.ajax({
            url: 'api/get_earthquakes.php',
            method: 'GET',
            data: {
                start_date: currentDateRange.start,
                end_date: currentDateRange.end,
                limit: 500
            },
            dataType: 'json',
            success: function(eqResponse) {
                console.log('Earthquakes loaded:', eqResponse.success, eqResponse.data?.length || 0);
                if (!eqResponse.success || !eqResponse.data) {
                    console.error('Failed to load earthquakes:', eqResponse);
                    return;
                }
                $.ajax({
                    url: 'api/get_space_weather.php',
                    method: 'GET',
                    data: {
                        start_date: currentDateRange.start,
                        end_date: currentDateRange.end,
                        limit: 500
                    },
                    dataType: 'json',
                    success: function(swResponse) {
                        console.log('Space weather loaded:', swResponse.success, swResponse.data?.length || 0);
                        if (!swResponse.success || !swResponse.data) {
                            console.error('Failed to load space weather:', swResponse);
                            return;
                        }
                        $.ajax({
                            url: 'api/get_solar_events.php',
                            method: 'GET',
                            data: {
                                start_date: currentDateRange.start,
                                end_date: currentDateRange.end,
                                limit: 500
                            },
                            dataType: 'json',
                            success: function(seResponse) {
                                console.log('Solar events loaded:', seResponse.success);
                                const solarEvents = seResponse.success ? (seResponse.data?.solar_events || []) : [];
                                console.log('Updating charts with data:', {
                                    earthquakes: eqResponse.data.length,
                                    spaceWeather: swResponse.data.length,
                                    solarEvents: solarEvents.length
                                });
                                window.updateTimelineChart(eqResponse.data, swResponse.data, solarEvents);
                                window.updateBarChart(eqResponse.data, null, solarEvents);
                                window.updateScatterChart(eqResponse.data, swResponse.data);
                                // Store data for chart type switching
                                window.lastEarthquakeData = eqResponse.data;
                                window.lastSpaceWeatherData = swResponse.data;
                                window.updateScatterCharts(eqResponse.data, swResponse.data);
                                window.updateHeatmapChart(eqResponse.data, swResponse.data);
                                // Update timeframe display
                                window.updateScatterChartTimeframe(currentDateRange.start, currentDateRange.end);
                                window.updateBarChartTimeframe(currentDateRange.start, currentDateRange.end);
                                window.updateHeatmapChartTimeframe(currentDateRange.start, currentDateRange.end);
                            },
                            error: function(xhr, status, error) {
                                console.error('Error loading solar events:', error);
                                // Continue without flares if API fails
                                console.log('Updating charts without flares');
                                window.updateTimelineChart(eqResponse.data, swResponse.data, []);
                                window.updateBarChart(eqResponse.data, null, []);
                                window.updateScatterChart(eqResponse.data, swResponse.data);
                                // Store data for chart type switching
                                window.lastEarthquakeData = eqResponse.data;
                                window.lastSpaceWeatherData = swResponse.data;
                                window.updateScatterCharts(eqResponse.data, swResponse.data);
                                window.updateHeatmapChart(eqResponse.data, swResponse.data);
                                // Update timeframe display
                                window.updateScatterChartTimeframe(currentDateRange.start, currentDateRange.end);
                                window.updateBarChartTimeframe(currentDateRange.start, currentDateRange.end);
                                window.updateHeatmapChartTimeframe(currentDateRange.start, currentDateRange.end);
                            }
                        });
                    },
                    error: function(xhr, status, error) {
                        console.error('Error loading space weather:', error);
                    }
                });
            },
            error: function(xhr, status, error) {
                console.error('Error loading earthquakes:', error);
            }
        });
    };

    // Update scatter chart
    window.updateScatterChart = function(earthquakes, spaceWeather) {
        if (!charts.scatter) {
            console.warn('Scatter chart not initialized');
            return;
        }
        
        // Create time-indexed space weather map
        const swMap = {};
        spaceWeather.forEach(sw => {
            if (!sw.timestamp) return;
            const date = new Date(sw.timestamp);
            if (isNaN(date.getTime())) return;
            const hour = date.toISOString().slice(0, 13);
            swMap[hour] = sw;
        });
        
        const scatterData = [];
        const scatterDataWind = [];
        
        earthquakes.forEach(eq => {
            if (!eq.event_time || !eq.magnitude) return;
            const date = new Date(eq.event_time);
            if (isNaN(date.getTime())) return;
            const hour = date.toISOString().slice(0, 13);
            const sw = swMap[hour];
            if (sw) {
                if (sw.kp_index != null) {
                    scatterData.push({
                        x: parseFloat(sw.kp_index),
                        y: parseFloat(eq.magnitude)
                    });
                }
                if (sw.solar_wind_speed != null) {
                    scatterDataWind.push({
                        x: parseFloat(sw.solar_wind_speed),
                        y: parseFloat(eq.magnitude)
                    });
                }
            }
        });
        
        if (scatterData.length === 0 && scatterDataWind.length === 0) {
            console.warn('No scatter chart data available');
        }
        
        // Determine which datasets to show
        const datasets = [];
        
        // Add Kp Index dataset if data exists
        if (scatterData.length > 0) {
            datasets.push({
                label: 'Kp Index vs Magnitude',
                data: scatterData,
                backgroundColor: 'rgba(239, 68, 68, 0.6)',
                borderColor: 'rgba(239, 68, 68, 0.8)',
                pointRadius: 4,
                pointHoverRadius: 6,
                xAxisID: 'x'
            });
        }
        
        // Add Wind Speed dataset if data exists - use secondary x-axis if both exist
        if (scatterDataWind.length > 0) {
            // Check if we need a secondary x-axis for wind speed
            const needsSecondaryAxis = scatterData.length > 0;
            
            datasets.push({
                label: 'Solar Wind Speed vs Magnitude',
                data: scatterDataWind,
                backgroundColor: 'rgba(37, 99, 235, 0.6)',
                borderColor: 'rgba(37, 99, 235, 0.8)',
                pointRadius: 4,
                pointHoverRadius: 6,
                xAxisID: needsSecondaryAxis ? 'x1' : 'x'
            });
        }
        
        charts.scatter.data.datasets = datasets;
        
        // Update x-axis title based on what data we have
        if (scatterData.length > 0 && scatterDataWind.length > 0) {
            // Both datasets - show combined title
            charts.scatter.options.scales.x.title.text = 'Kp Index (red) / Wind Speed km/s (blue)';
        } else if (scatterData.length > 0) {
            charts.scatter.options.scales.x.title.text = 'Kp Index';
        } else if (scatterDataWind.length > 0) {
            charts.scatter.options.scales.x.title.text = 'Solar Wind Speed (km/s)';
        }
        
        charts.scatter.update();
    };

    // Helper function to calculate linear regression
    function calculateRegression(data) {
        if (!data || data.length === 0) return null;
        
        const n = data.length;
        let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
        
        data.forEach(point => {
            sumX += point.x;
            sumY += point.y;
            sumXY += point.x * point.y;
            sumX2 += point.x * point.x;
        });
        
        const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
        const intercept = (sumY - slope * sumX) / n;
        
        // Calculate R-squared
        const yMean = sumY / n;
        let ssRes = 0, ssTot = 0;
        data.forEach(point => {
            const yPred = slope * point.x + intercept;
            ssRes += Math.pow(point.y - yPred, 2);
            ssTot += Math.pow(point.y - yMean, 2);
        });
        const rSquared = 1 - (ssRes / ssTot);
        
        // Get min and max x values for line
        const xValues = data.map(p => p.x);
        const minX = Math.min(...xValues);
        const maxX = Math.max(...xValues);
        
        return {
            slope: slope,
            intercept: intercept,
            rSquared: rSquared,
            lineData: [
                { x: minX, y: slope * minX + intercept },
                { x: maxX, y: slope * maxX + intercept }
            ]
        };
    }
    
    // Helper function to create density bins
    function createDensityBins(data, xBins, yBins) {
        if (!data || data.length === 0) return [];
        
        const xValues = data.map(p => p.x);
        const yValues = data.map(p => p.y);
        const minX = Math.min(...xValues);
        const maxX = Math.max(...xValues);
        const minY = Math.min(...yValues);
        const maxY = Math.max(...yValues);
        
        const xBinSize = (maxX - minX) / xBins;
        const yBinSize = (maxY - minY) / yBins;
        
        const bins = {};
        data.forEach(point => {
            const xBin = Math.floor((point.x - minX) / xBinSize);
            const yBin = Math.floor((point.y - minY) / yBinSize);
            const key = `${xBin}_${yBin}`;
            bins[key] = (bins[key] || 0) + 1;
        });
        
        const densityData = [];
        Object.keys(bins).forEach(key => {
            const [xBin, yBin] = key.split('_').map(Number);
            densityData.push({
                x: minX + (xBin + 0.5) * xBinSize,
                y: minY + (yBin + 0.5) * yBinSize,
                r: Math.min(20, Math.max(3, bins[key] * 2)) // Radius based on count
            });
        });
        
        return densityData;
    }
    
    // Helper function to create box plot data
    function createBoxPlotData(data, bins) {
        if (!data || data.length === 0) return { labels: [], datasets: [] };
        
        const xValues = data.map(p => p.x);
        const minX = Math.min(...xValues);
        const maxX = Math.max(...xValues);
        const binSize = (maxX - minX) / bins;
        
        const binData = {};
        for (let i = 0; i < bins; i++) {
            const binLabel = (minX + i * binSize).toFixed(1) + '-' + (minX + (i + 1) * binSize).toFixed(1);
            binData[binLabel] = [];
        }
        
        data.forEach(point => {
            const binIndex = Math.min(bins - 1, Math.floor((point.x - minX) / binSize));
            const binLabel = (minX + binIndex * binSize).toFixed(1) + '-' + (minX + (binIndex + 1) * binSize).toFixed(1);
            binData[binLabel].push(point.y);
        });
        
        const labels = Object.keys(binData);
        const boxData = labels.map(label => {
            const values = binData[label].sort((a, b) => a - b);
            if (values.length === 0) return null;
            
            const q1Index = Math.floor(values.length * 0.25);
            const medianIndex = Math.floor(values.length * 0.5);
            const q3Index = Math.floor(values.length * 0.75);
            
            return {
                min: values[0],
                q1: values[q1Index],
                median: values[medianIndex],
                q3: values[q3Index],
                max: values[values.length - 1]
            };
        });
        
        return { labels: labels, boxData: boxData };
    }
    
    // Update separate scatter charts (Kp Index and Wind Speed)
    window.updateScatterCharts = function(earthquakes, spaceWeather, chartType) {
        if (!charts.scatterKp && !charts.scatterWind) {
            // Charts not initialized yet, skip
            return;
        }
        
        // Use provided chart type or current state
        const currentChartType = chartType || scatterChartType;
        
        // Create time-indexed space weather map
        const swMap = {};
        spaceWeather.forEach(sw => {
            if (!sw.timestamp) return;
            const date = new Date(sw.timestamp);
            if (isNaN(date.getTime())) return;
            const hour = date.toISOString().slice(0, 13);
            swMap[hour] = sw;
        });
        
        const scatterDataKp = [];
        const scatterDataWind = [];
        
        earthquakes.forEach(eq => {
            if (!eq.event_time || !eq.magnitude) return;
            const date = new Date(eq.event_time);
            if (isNaN(date.getTime())) return;
            const hour = date.toISOString().slice(0, 13);
            const sw = swMap[hour];
            if (sw) {
                if (sw.kp_index != null) {
                    scatterDataKp.push({
                        x: parseFloat(sw.kp_index),
                        y: parseFloat(eq.magnitude)
                    });
                }
                if (sw.solar_wind_speed != null) {
                    scatterDataWind.push({
                        x: parseFloat(sw.solar_wind_speed),
                        y: parseFloat(eq.magnitude)
                    });
                }
            }
        });
        
        // Get current theme colors
        const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
        const isLight = currentTheme === 'light';
        const textColor = isLight ? 'rgba(30, 41, 59, 0.9)' : 'rgba(226, 232, 240, 0.8)';
        const tickColor = isLight ? 'rgba(30, 41, 59, 0.7)' : 'rgba(226, 232, 240, 0.7)';
        const gridColor = isLight ? 'rgba(226, 232, 240, 0.3)' : 'rgba(51, 65, 85, 0.3)';
        
        // Render based on chart type
        // Always recreate charts to ensure proper type switching
        if (currentChartType === 'scatter') {
            // Ensure charts are scatter type
            if (charts.scatterKp && charts.scatterKp.config && charts.scatterKp.config.type !== 'scatter') {
                charts.scatterKp.destroy();
                initializeScatterChartKp();
            }
            if (charts.scatterWind && charts.scatterWind.config && charts.scatterWind.config.type !== 'scatter') {
                charts.scatterWind.destroy();
                initializeScatterChartWind();
            }
            renderScatterChart(charts.scatterKp, scatterDataKp, 'rgba(239, 68, 68, 0.6)', 'rgba(239, 68, 68, 0.8)');
            renderScatterChart(charts.scatterWind, scatterDataWind, 'rgba(37, 99, 235, 0.6)', 'rgba(37, 99, 235, 0.8)');
        } else if (currentChartType === 'density') {
            renderDensityChart(charts.scatterKp, scatterDataKp, 'rgba(239, 68, 68, 0.6)', 'rgba(239, 68, 68, 0.8)', 15, 15);
            renderDensityChart(charts.scatterWind, scatterDataWind, 'rgba(37, 99, 235, 0.6)', 'rgba(37, 99, 235, 0.8)', 15, 15);
        } else if (currentChartType === 'box') {
            renderBoxPlotChart(charts.scatterKp, scatterDataKp, 'rgba(239, 68, 68, 0.8)', 8);
            renderBoxPlotChart(charts.scatterWind, scatterDataWind, 'rgba(37, 99, 235, 0.8)', 8);
        } else if (currentChartType === 'trend') {
            // Ensure charts are scatter type for trend (needs scatter + line)
            if (charts.scatterKp && charts.scatterKp.config && charts.scatterKp.config.type !== 'scatter') {
                charts.scatterKp.destroy();
                initializeScatterChartKp();
            }
            if (charts.scatterWind && charts.scatterWind.config && charts.scatterWind.config.type !== 'scatter') {
                charts.scatterWind.destroy();
                initializeScatterChartWind();
            }
            renderTrendChart(charts.scatterKp, scatterDataKp, 'rgba(239, 68, 68, 0.6)', 'rgba(239, 68, 68, 0.8)', 'rgba(239, 68, 68, 0.3)');
            renderTrendChart(charts.scatterWind, scatterDataWind, 'rgba(37, 99, 235, 0.6)', 'rgba(37, 99, 235, 0.8)', 'rgba(37, 99, 235, 0.3)');
        }
    };
    
    // Render scatter chart
    function renderScatterChart(chart, data, bgColor, borderColor) {
        if (!chart) return;
        const isKp = chart === charts.scatterKp;
        
        // Ensure chart type is scatter (recreate if needed)
        if (chart.config && chart.config.type !== 'scatter') {
            const ctx = chart.canvas.getContext('2d');
            const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
            const isLight = currentTheme === 'light';
            const textColor = isLight ? 'rgba(30, 41, 59, 0.9)' : 'rgba(226, 232, 240, 0.8)';
            const tickColor = isLight ? 'rgba(30, 41, 59, 0.7)' : 'rgba(226, 232, 240, 0.7)';
            const gridColor = isLight ? 'rgba(226, 232, 240, 0.3)' : 'rgba(51, 65, 85, 0.3)';
            
            chart.destroy();
            if (isKp) {
                initializeScatterChartKp();
                chart = charts.scatterKp;
            } else {
                initializeScatterChartWind();
                chart = charts.scatterWind;
            }
        }
        
        chart.data.datasets = [{
            label: isKp ? 'Kp Index vs Magnitude' : 'Solar Wind Speed vs Magnitude',
            data: data,
            backgroundColor: bgColor,
            borderColor: borderColor,
            pointRadius: 4,
            pointHoverRadius: 6
        }];
        chart.update();
    }
    
    // Render density chart (using bubble chart)
    function renderDensityChart(chart, data, bgColor, borderColor, xBins, yBins) {
        if (!chart) return;
        const densityData = createDensityBins(data, xBins, yBins);
        
        // Change chart type to bubble if needed
        if (!chart.config || chart.config.type !== 'bubble') {
            const ctx = chart.canvas.getContext('2d');
            const isKp = chart === charts.scatterKp;
            const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
            const isLight = currentTheme === 'light';
            const textColor = isLight ? 'rgba(30, 41, 59, 0.9)' : 'rgba(226, 232, 240, 0.8)';
            const tickColor = isLight ? 'rgba(30, 41, 59, 0.7)' : 'rgba(226, 232, 240, 0.7)';
            const gridColor = isLight ? 'rgba(226, 232, 240, 0.3)' : 'rgba(51, 65, 85, 0.3)';
            
            chart.destroy();
            if (isKp) {
                charts.scatterKp = new Chart(ctx, {
                    type: 'bubble',
                    data: { datasets: [] },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        scales: {
                            x: {
                                title: { display: true, text: 'Kp Index', color: textColor },
                                ticks: { color: tickColor, stepSize: 1 },
                                grid: { color: gridColor },
                                beginAtZero: true
                            },
                            y: {
                                title: { display: true, text: 'Magnitude', color: 'rgb(239, 68, 68)' },
                                ticks: { color: 'rgba(239, 68, 68, 0.8)' },
                                grid: { color: gridColor },
                                beginAtZero: true
                            }
                        },
                        plugins: {
                            legend: { display: false },
                            tooltip: {
                                callbacks: {
                                    label: function(context) {
                                        const point = context.raw;
                                        return `Kp: ${point.x.toFixed(1)}, Mag: ${point.y.toFixed(1)}, Density: ${Math.round(Math.PI * point.r * point.r / 7)}`;
                                    }
                                }
                            }
                        }
                    }
                });
                chart = charts.scatterKp;
            } else {
                charts.scatterWind = new Chart(ctx, {
                    type: 'bubble',
                    data: { datasets: [] },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        scales: {
                            x: {
                                title: { display: true, text: 'Solar Wind Speed (km/s)', color: textColor },
                                ticks: { color: tickColor },
                                grid: { color: gridColor },
                                beginAtZero: true
                            },
                            y: {
                                title: { display: true, text: 'Magnitude', color: 'rgb(239, 68, 68)' },
                                ticks: { color: 'rgba(239, 68, 68, 0.8)' },
                                grid: { color: gridColor },
                                beginAtZero: true
                            }
                        },
                        plugins: {
                            legend: { display: false },
                            tooltip: {
                                callbacks: {
                                    label: function(context) {
                                        const point = context.raw;
                                        return `Speed: ${point.x.toFixed(0)} km/s, Mag: ${point.y.toFixed(1)}, Density: ${Math.round(Math.PI * point.r * point.r / 7)}`;
                                    }
                                }
                            }
                        }
                    }
                });
                chart = charts.scatterWind;
            }
        }
        
        chart.data.datasets = [{
            label: chart === charts.scatterKp ? 'Kp Index vs Magnitude (Density)' : 'Solar Wind Speed vs Magnitude (Density)',
            data: densityData,
            backgroundColor: bgColor,
            borderColor: borderColor,
            borderWidth: 1
        }];
        chart.update();
    }
    
    // Render box plot chart (using bar chart with error bars simulation)
    function renderBoxPlotChart(chart, data, color, bins) {
        if (!chart) return;
        const boxData = createBoxPlotData(data, bins);
        const isKp = chart === charts.scatterKp;
        
        // Change chart type to bar for box plots
        if (!chart.config || chart.config.type !== 'bar') {
            const ctx = chart.canvas.getContext('2d');
            const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
            const isLight = currentTheme === 'light';
            const textColor = isLight ? 'rgba(30, 41, 59, 0.9)' : 'rgba(226, 232, 240, 0.8)';
            const tickColor = isLight ? 'rgba(30, 41, 59, 0.7)' : 'rgba(226, 232, 240, 0.7)';
            const gridColor = isLight ? 'rgba(226, 232, 240, 0.3)' : 'rgba(51, 65, 85, 0.3)';
            
            chart.destroy();
            if (isKp) {
                charts.scatterKp = new Chart(ctx, {
                    type: 'bar',
                    data: { labels: [], datasets: [] },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        scales: {
                            x: {
                                title: { display: true, text: 'Kp Index Range', color: textColor },
                                ticks: { color: tickColor },
                                grid: { color: gridColor }
                            },
                            y: {
                                title: { display: true, text: 'Magnitude', color: 'rgb(239, 68, 68)' },
                                ticks: { color: 'rgba(239, 68, 68, 0.8)' },
                                grid: { color: gridColor },
                                beginAtZero: true
                            }
                        },
                        plugins: {
                            legend: { display: false },
                            tooltip: {
                                callbacks: {
                                    afterBody: function(context) {
                                        const index = context[0].dataIndex;
                                        const box = boxData.boxData[index];
                                        if (!box) return '';
                                        return `Min: ${box.min.toFixed(2)}\nQ1: ${box.q1.toFixed(2)}\nMedian: ${box.median.toFixed(2)}\nQ3: ${box.q3.toFixed(2)}\nMax: ${box.max.toFixed(2)}`;
                                    }
                                }
                            }
                        }
                    }
                });
                chart = charts.scatterKp;
            } else {
                charts.scatterWind = new Chart(ctx, {
                    type: 'bar',
                    data: { labels: [], datasets: [] },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        scales: {
                            x: {
                                title: { display: true, text: 'Wind Speed Range (km/s)', color: textColor },
                                ticks: { color: tickColor, maxRotation: 45, minRotation: 45 },
                                grid: { color: gridColor }
                            },
                            y: {
                                title: { display: true, text: 'Magnitude', color: 'rgb(239, 68, 68)' },
                                ticks: { color: 'rgba(239, 68, 68, 0.8)' },
                                grid: { color: gridColor },
                                beginAtZero: true
                            }
                        },
                        plugins: {
                            legend: { display: false },
                            tooltip: {
                                callbacks: {
                                    afterBody: function(context) {
                                        const index = context[0].dataIndex;
                                        const box = boxData.boxData[index];
                                        if (!box) return '';
                                        return `Min: ${box.min.toFixed(2)}\nQ1: ${box.q1.toFixed(2)}\nMedian: ${box.median.toFixed(2)}\nQ3: ${box.q3.toFixed(2)}\nMax: ${box.max.toFixed(2)}`;
                                    }
                                }
                            }
                        }
                    }
                });
                chart = charts.scatterWind;
            }
        }
        
        // For box plots, show median values as bars
        chart.data.labels = boxData.labels;
        chart.data.datasets = [{
            label: 'Median Magnitude',
            data: boxData.boxData.map(box => box ? box.median : null),
            backgroundColor: color,
            borderColor: color,
            borderWidth: 1
        }];
        chart.update();
    }
    
    // Render trend chart (scatter with regression line)
    function renderTrendChart(chart, data, bgColor, borderColor, lineColor) {
        if (!chart) return;
        const regression = calculateRegression(data);
        const isKp = chart === charts.scatterKp;
        
        // Ensure chart type is scatter (recreate if needed)
        if (!chart.config || chart.config.type !== 'scatter') {
            const ctx = chart.canvas.getContext('2d');
            const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
            const isLight = currentTheme === 'light';
            const textColor = isLight ? 'rgba(30, 41, 59, 0.9)' : 'rgba(226, 232, 240, 0.8)';
            const tickColor = isLight ? 'rgba(30, 41, 59, 0.7)' : 'rgba(226, 232, 240, 0.7)';
            const gridColor = isLight ? 'rgba(226, 232, 240, 0.3)' : 'rgba(51, 65, 85, 0.3)';
            
            chart.destroy();
            if (isKp) {
                charts.scatterKp = new Chart(ctx, {
                    type: 'scatter',
                    data: { datasets: [] },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        scales: {
                            x: {
                                title: { display: true, text: 'Kp Index', color: textColor },
                                ticks: { color: tickColor, stepSize: 1 },
                                grid: { color: gridColor },
                                beginAtZero: true
                            },
                            y: {
                                title: { display: true, text: 'Magnitude', color: 'rgb(239, 68, 68)' },
                                ticks: { color: 'rgba(239, 68, 68, 0.8)' },
                                grid: { color: gridColor },
                                beginAtZero: true
                            }
                        },
                        plugins: {
                            legend: { display: true, labels: { color: textColor } },
                            tooltip: {
                                callbacks: {
                                    label: function(context) {
                                        if (context.datasetIndex === 0) {
                                            const x = context.parsed.x;
                                            const y = context.parsed.y;
                                            return `Kp Index: ${x.toFixed(1)}, Magnitude: ${y.toFixed(1)}`;
                                        }
                                        return context.dataset.label;
                                    }
                                }
                            }
                        }
                    }
                });
                chart = charts.scatterKp;
            } else {
                charts.scatterWind = new Chart(ctx, {
                    type: 'scatter',
                    data: { datasets: [] },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        scales: {
                            x: {
                                title: { display: true, text: 'Solar Wind Speed (km/s)', color: textColor },
                                ticks: { color: tickColor },
                                grid: { color: gridColor },
                                beginAtZero: true
                            },
                            y: {
                                title: { display: true, text: 'Magnitude', color: 'rgb(239, 68, 68)' },
                                ticks: { color: 'rgba(239, 68, 68, 0.8)' },
                                grid: { color: gridColor },
                                beginAtZero: true
                            }
                        },
                        plugins: {
                            legend: { display: true, labels: { color: textColor } },
                            tooltip: {
                                callbacks: {
                                    label: function(context) {
                                        if (context.datasetIndex === 0) {
                                            const x = context.parsed.x;
                                            const y = context.parsed.y;
                                            return `Wind Speed: ${x.toFixed(0)} km/s, Magnitude: ${y.toFixed(1)}`;
                                        }
                                        return context.dataset.label;
                                    }
                                }
                            }
                        }
                    }
                });
                chart = charts.scatterWind;
            }
        }
        
        const datasets = [{
            label: isKp ? 'Kp Index vs Magnitude' : 'Solar Wind Speed vs Magnitude',
            data: data,
            backgroundColor: bgColor,
            borderColor: borderColor,
            pointRadius: 4,
            pointHoverRadius: 6
        }];
        
        if (regression && regression.lineData) {
            datasets.push({
                label: `Trend Line (R² = ${regression.rSquared.toFixed(3)})`,
                data: regression.lineData,
                type: 'line',
                borderColor: lineColor.replace('0.3', '0.8'),
                backgroundColor: 'transparent',
                borderWidth: 2,
                borderDash: [5, 5],
                pointRadius: 0,
                fill: false,
                tension: 0
            });
        }
        
        chart.data.datasets = datasets;
        chart.update();
    }
    
    // Set chart type and update charts
    window.setScatterChartType = function(type) {
        scatterChartType = type;
        // Trigger update if charts exist and data is available
        if ((charts.scatterKp || charts.scatterWind) && window.lastEarthquakeData && window.lastSpaceWeatherData) {
            window.updateScatterCharts(window.lastEarthquakeData, window.lastSpaceWeatherData, type);
        }
    };
    
    // Update timeframe display
    window.updateScatterChartTimeframe = function(startDate, endDate) {
        const timeframeEl = document.getElementById('scatter-chart-timeframe');
        if (!timeframeEl) return;
        
        try {
            const start = new Date(startDate);
            const end = new Date(endDate);
            const startStr = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            const endStr = end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            timeframeEl.innerHTML = `<i class="fas fa-calendar-alt"></i> Data from ${startStr} to ${endStr}`;
        } catch (e) {
            timeframeEl.innerHTML = `<i class="fas fa-calendar-alt"></i> ${startDate} to ${endDate}`;
        }
    };

    // Update heatmap chart
    window.updateHeatmapChart = function(earthquakes, spaceWeather, chartType = null) {
        // Store data for chart type switching
        window.lastHeatmapEarthquakeData = earthquakes;
        window.lastHeatmapSpaceWeatherData = spaceWeather;
        
        if (!earthquakes || earthquakes.length === 0 || !spaceWeather || spaceWeather.length === 0) {
            console.warn('No data for heatmap chart');
            if (charts.heatmap) {
                charts.heatmap.data.datasets = [];
                charts.heatmap.update();
            }
            return;
        }
        
        // Use provided chart type or current state
        const type = chartType || heatmapChartType;
        
        // Check if we need to recreate the chart (type change)
        const needsRecreate = !charts.heatmap || 
            (type === 'bubble' && charts.heatmap.config.type !== 'bubble') ||
            (type === 'timeseries' && charts.heatmap.config.type !== 'line');
        
        if (needsRecreate) {
            initializeHeatmapChart(type);
        }
        
        // Declare datasets variable
        let datasets;
        
        // Handle time series view differently
        if (type === 'timeseries') {
            // Create time-indexed data
            const timeData = [];
            const swMap = {};
            
            // Index space weather by hour
            spaceWeather.forEach(sw => {
                if (!sw.timestamp || sw.kp_index == null) return;
                const date = new Date(sw.timestamp);
                if (isNaN(date.getTime())) return;
                const hour = date.toISOString().slice(0, 13);
                if (!swMap[hour]) swMap[hour] = [];
                swMap[hour].push({ time: date, kp: parseFloat(sw.kp_index) });
            });
            
            // Index earthquakes by hour
            const eqMap = {};
            earthquakes.forEach(eq => {
                if (!eq.event_time || !eq.magnitude) return;
                const date = new Date(eq.event_time);
                if (isNaN(date.getTime())) return;
                const hour = date.toISOString().slice(0, 13);
                if (!eqMap[hour]) eqMap[hour] = [];
                eqMap[hour].push({ time: date, mag: parseFloat(eq.magnitude) });
            });
            
            // Combine all unique hours
            const allHours = new Set([...Object.keys(swMap), ...Object.keys(eqMap)]);
            const sortedHours = Array.from(allHours).sort();
            
            // Prepare data points
            const magnitudeData = [];
            const kpData = [];
            
            sortedHours.forEach(hour => {
                const date = new Date(hour + ':00:00');
                const sw = swMap[hour];
                const eq = eqMap[hour];
                
                if (eq && eq.length > 0) {
                    // Average magnitude for this hour
                    const avgMag = eq.reduce((sum, e) => sum + e.mag, 0) / eq.length;
                    magnitudeData.push({ x: date, y: avgMag });
                }
                
                if (sw && sw.length > 0) {
                    // Average Kp for this hour
                    const avgKp = sw.reduce((sum, s) => sum + s.kp, 0) / sw.length;
                    kpData.push({ x: date, y: avgKp });
                }
            });
            
            // Get current theme colors
            const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
            const isLight = currentTheme === 'light';
            const textColor = isLight ? 'rgba(30, 41, 59, 0.9)' : 'rgba(226, 232, 240, 0.8)';
            const tickColor = isLight ? 'rgba(30, 41, 59, 0.7)' : 'rgba(226, 232, 240, 0.7)';
            const gridColor = isLight ? 'rgba(226, 232, 240, 0.3)' : 'rgba(51, 65, 85, 0.3)';
            
            // Update chart options for time series
            charts.heatmap.options.scales = {
                x: {
                    type: 'time',
                    time: {
                        unit: 'day',
                        displayFormats: {
                            day: 'MMM d'
                        }
                    },
                    title: {
                        display: true,
                        text: 'Date',
                        color: textColor
                    },
                    ticks: {
                        color: tickColor
                    },
                    grid: {
                        color: gridColor
                    }
                },
                y: {
                    type: 'linear',
                    position: 'left',
                    title: {
                        display: true,
                        text: 'Earthquake Magnitude',
                        color: 'rgba(239, 68, 68, 0.8)'
                    },
                    ticks: {
                        color: 'rgba(239, 68, 68, 0.8)'
                    },
                    grid: {
                        color: gridColor
                    }
                },
                y1: {
                    type: 'linear',
                    position: 'right',
                    title: {
                        display: true,
                        text: 'Kp Index',
                        color: 'rgba(37, 99, 235, 0.8)'
                    },
                    ticks: {
                        color: 'rgba(37, 99, 235, 0.8)'
                    },
                    grid: {
                        drawOnChartArea: false
                    }
                }
            };
            
            datasets = [
                {
                    label: 'Earthquake Magnitude',
                    data: magnitudeData,
                    yAxisID: 'y',
                    borderColor: 'rgba(239, 68, 68, 0.8)',
                    backgroundColor: 'rgba(239, 68, 68, 0.15)',
                    pointRadius: 3,
                    pointHoverRadius: 5,
                    tension: 0.4,
                    fill: true,
                    borderWidth: 2
                },
                {
                    label: 'Kp Index',
                    data: kpData,
                    yAxisID: 'y1',
                    borderColor: 'rgba(37, 99, 235, 0.8)',
                    backgroundColor: 'rgba(37, 99, 235, 0.15)',
                    pointRadius: 3,
                    pointHoverRadius: 5,
                    tension: 0.4,
                    fill: true,
                    borderWidth: 2
                }
            ];
        } else {
            // Original correlation heatmap visualization
            // Create a 2D grid for heatmap visualization
            // Group data into bins
            const kpBins = {};
            
            // Create time-indexed space weather map
            const swMap = {};
            spaceWeather.forEach(sw => {
                if (!sw.timestamp) return;
                const date = new Date(sw.timestamp);
                if (isNaN(date.getTime())) return;
                const hour = date.toISOString().slice(0, 13);
                swMap[hour] = sw;
            });
            
            // Count occurrences in bins
            earthquakes.forEach(eq => {
                if (!eq.event_time || !eq.magnitude) return;
                const date = new Date(eq.event_time);
                if (isNaN(date.getTime())) return;
                const hour = date.toISOString().slice(0, 13);
                const sw = swMap[hour];
                if (sw && sw.kp_index != null) {
                    const kp = Math.round(parseFloat(sw.kp_index) * 2) / 2; // Round to nearest 0.5
                    const mag = Math.round(parseFloat(eq.magnitude) * 2) / 2; // Round to nearest 0.5
                    const key = `${kp}_${mag}`;
                    if (!kpBins[key]) kpBins[key] = { kp, mag, count: 0 };
                    kpBins[key].count++;
                }
            });
            
            // Bubble chart - size represents frequency
            const heatmapData = Object.values(kpBins).map(bin => ({
                x: bin.kp,
                y: bin.mag,
                r: Math.min(15, Math.max(3, bin.count * 1.5)) // Radius based on count, min 3, max 15
            }));
            
            datasets = [{
                label: 'Correlation Frequency',
                data: heatmapData,
                backgroundColor: 'rgba(37, 99, 235, 0.6)',
                borderColor: 'rgba(37, 99, 235, 0.8)',
                borderWidth: 1
            }];
        }
        
        if (charts.heatmap) {
            charts.heatmap.data.datasets = datasets;
            charts.heatmap.update();
        }
    };

    // Update timeline chart
    window.updateTimelineChart = function(earthquakes, spaceWeather, flares = []) {
        if (!charts.timeline) return;
        
        // Group by hour
        const eqByHour = {};
        earthquakes.forEach(eq => {
            if (!eq.event_time) return;
            const date = new Date(eq.event_time);
            if (isNaN(date.getTime())) return;
            const hour = date.toISOString().slice(0, 13) + ':00:00';
            if (!eqByHour[hour]) eqByHour[hour] = [];
            eqByHour[hour].push(parseFloat(eq.magnitude) || 0);
        });
        
        const swByHour = {};
        spaceWeather.forEach(sw => {
            if (!sw.timestamp) return;
            const date = new Date(sw.timestamp);
            if (isNaN(date.getTime())) return;
            const hour = date.toISOString().slice(0, 13) + ':00:00';
            if (!swByHour[hour]) swByHour[hour] = [];
            const kp = sw.kp_index != null ? parseFloat(sw.kp_index) : null;
            if (kp != null) swByHour[hour].push(kp);
        });
        
        // Group flares by hour and count them
        const flaresByHour = {};
        flares.forEach(flare => {
            const time = flare.peak_time || flare.start_time;
            if (!time) return;
            const date = new Date(time);
            if (isNaN(date.getTime())) return;
            const hour = date.toISOString().slice(0, 13) + ':00:00';
            if (!flaresByHour[hour]) flaresByHour[hour] = [];
            // Convert flare intensity to numeric value for display
            let intensityValue = 0;
            if (flare.intensity) {
                const intensity = flare.intensity.toString().toUpperCase();
                if (intensity.startsWith('X')) {
                    intensityValue = 10 + parseFloat(intensity.substring(1)) || 10;
                } else if (intensity.startsWith('M')) {
                    intensityValue = 5 + parseFloat(intensity.substring(1)) || 5;
                } else if (intensity.startsWith('C')) {
                    intensityValue = 2 + parseFloat(intensity.substring(1)) || 2;
                } else if (intensity.startsWith('B')) {
                    intensityValue = 1 + parseFloat(intensity.substring(1)) || 1;
                } else {
                    intensityValue = parseFloat(intensity) || 0;
                }
            }
            flaresByHour[hour].push(intensityValue);
        });
        
        const allHours = [...new Set([...Object.keys(eqByHour), ...Object.keys(swByHour), ...Object.keys(flaresByHour)])].sort();
        
        // Format labels to be shorter (MM/DD HH:mm)
        const formattedLabels = allHours.map(hour => {
            const date = new Date(hour);
            if (isNaN(date.getTime())) return hour;
            const month = (date.getMonth() + 1).toString().padStart(2, '0');
            const day = date.getDate().toString().padStart(2, '0');
            const hours = date.getHours().toString().padStart(2, '0');
            const minutes = date.getMinutes().toString().padStart(2, '0');
            return `${month}/${day} ${hours}:${minutes}`;
        });
        
        charts.timeline.data.labels = formattedLabels;
        charts.timeline.data.datasets = [
            {
                label: 'Earthquake Magnitude (Avg)',
                data: allHours.map(h => {
                    const mags = eqByHour[h] || [];
                    return mags.length > 0 ? mags.reduce((a, b) => a + b, 0) / mags.length : null;
                }),
                borderColor: 'rgb(239, 68, 68)',
                backgroundColor: 'rgba(239, 68, 68, 0.3)', // Stronger fill for area under line
                yAxisID: 'y',
                tension: 0.4,
                fill: true, // Fill area under the line
                pointRadius: 4,
                pointHoverRadius: 6,
                pointStyle: 'circle',
                borderWidth: 2
            },
            {
                label: 'Kp Index (Avg)',
                data: allHours.map(h => {
                    const kps = swByHour[h] || [];
                    return kps.length > 0 ? kps.reduce((a, b) => a + b, 0) / kps.length : null;
                }),
                borderColor: 'rgb(37, 99, 235)',
                backgroundColor: 'rgba(37, 99, 235, 0.1)',
                yAxisID: 'y1',
                tension: 0.4,
                pointRadius: 5,
                pointHoverRadius: 7,
                pointStyle: 'triangle', // Different point style - triangles
                showLine: false, // No line, just points
                borderWidth: 2
            },
            {
                label: 'Solar Flares',
                data: allHours.map(h => {
                    const flareCount = flaresByHour[h] ? flaresByHour[h].length : null;
                    return flareCount;
                }),
                borderColor: 'rgb(245, 158, 11)',
                backgroundColor: 'rgba(245, 158, 11, 0.6)',
                yAxisID: 'y2',
                tension: 0.4,
                pointRadius: 0, // No points on bars
                pointHoverRadius: 0,
                type: 'bar',
                order: 0,
                borderRadius: 2, // Rounded bar corners
                borderSkipped: false
            },
            {
                label: 'Solar Flare Intensity (Max)',
                data: allHours.map(h => {
                    const intensities = flaresByHour[h] || [];
                    return intensities.length > 0 ? Math.max(...intensities) : null;
                }),
                borderColor: 'rgb(251, 146, 60)',
                backgroundColor: 'rgba(251, 146, 60, 0.1)',
                yAxisID: 'y2',
                tension: 0.4,
                pointRadius: 5,
                pointHoverRadius: 7,
                pointStyle: 'rect', // Square points to distinguish from Kp Index triangles
                borderDash: [8, 4], // Longer dashes for more distinct line
                borderWidth: 2
            }
        ];
        charts.timeline.update();
    };

    // Function to update chart colors based on theme
    window.updateChartColorsForTheme = function(theme) {
        const isLight = theme === 'light';
        
        // Colors for light theme (dark text) and dark theme (light text)
        const textColor = isLight ? 'rgba(30, 41, 59, 0.9)' : 'rgba(226, 232, 240, 0.8)';
        const tickColor = isLight ? 'rgba(30, 41, 59, 0.7)' : 'rgba(226, 232, 240, 0.7)';
        const gridColor = isLight ? 'rgba(226, 232, 240, 0.3)' : 'rgba(51, 65, 85, 0.3)';
        
        // Update timeline chart
        if (charts.timeline) {
            const scales = charts.timeline.options.scales;
            if (scales) {
                // X axis
                if (scales.x) {
                    if (scales.x.title) scales.x.title.color = textColor;
                    if (scales.x.ticks) scales.x.ticks.color = tickColor;
                    if (scales.x.grid) scales.x.grid.color = gridColor;
                }
                // Y axis (Magnitude) - Red
                if (scales.y) {
                    if (scales.y.title) scales.y.title.color = 'rgb(239, 68, 68)';
                    if (scales.y.ticks) scales.y.ticks.color = 'rgba(239, 68, 68, 0.8)';
                    if (scales.y.grid) scales.y.grid.color = gridColor;
                }
                // Y1 axis (Kp Index) - Blue
                if (scales.y1) {
                    if (scales.y1.title) scales.y1.title.color = 'rgb(37, 99, 235)';
                    if (scales.y1.ticks) scales.y1.ticks.color = 'rgba(37, 99, 235, 0.8)';
                }
                // Y2 axis (Flares) - Orange
                if (scales.y2) {
                    if (scales.y2.title) scales.y2.title.color = 'rgb(245, 158, 11)';
                    if (scales.y2.ticks) scales.y2.ticks.color = 'rgba(245, 158, 11, 0.8)';
                }
            }
            // Update legend
            if (charts.timeline.options.plugins && charts.timeline.options.plugins.legend) {
                if (charts.timeline.options.plugins.legend.labels) {
                    charts.timeline.options.plugins.legend.labels.color = textColor;
                }
            }
            charts.timeline.update('none'); // 'none' means no animation for smoother theme switching
        }
        
        // Update scatter chart (legacy)
        if (charts.scatter) {
            const scales = charts.scatter.options.scales;
            if (scales) {
                // X axis
                if (scales.x) {
                    if (scales.x.title) scales.x.title.color = textColor;
                    if (scales.x.ticks) scales.x.ticks.color = tickColor;
                    if (scales.x.grid) scales.x.grid.color = gridColor;
                }
                // Y axis (Magnitude) - Red
                if (scales.y) {
                    if (scales.y.title) scales.y.title.color = 'rgb(239, 68, 68)';
                    if (scales.y.ticks) scales.y.ticks.color = 'rgba(239, 68, 68, 0.8)';
                    if (scales.y.grid) scales.y.grid.color = gridColor;
                }
            }
            // Update legend
            if (charts.scatter.options.plugins && charts.scatter.options.plugins.legend) {
                if (charts.scatter.options.plugins.legend.labels) {
                    charts.scatter.options.plugins.legend.labels.color = textColor;
                }
            }
            charts.scatter.update('none');
        }
        
        // Update Kp Index scatter chart
        if (charts.scatterKp) {
            const scales = charts.scatterKp.options.scales;
            if (scales) {
                // X axis
                if (scales.x) {
                    if (scales.x.title) scales.x.title.color = textColor;
                    if (scales.x.ticks) scales.x.ticks.color = tickColor;
                    if (scales.x.grid) scales.x.grid.color = gridColor;
                }
                // Y axis (Magnitude) - Red
                if (scales.y) {
                    if (scales.y.title) scales.y.title.color = 'rgb(239, 68, 68)';
                    if (scales.y.ticks) scales.y.ticks.color = 'rgba(239, 68, 68, 0.8)';
                    if (scales.y.grid) scales.y.grid.color = gridColor;
                }
            }
            charts.scatterKp.update('none');
        }
        
        // Update Wind Speed scatter chart
        if (charts.scatterWind) {
            const scales = charts.scatterWind.options.scales;
            if (scales) {
                // X axis
                if (scales.x) {
                    if (scales.x.title) scales.x.title.color = textColor;
                    if (scales.x.ticks) scales.x.ticks.color = tickColor;
                    if (scales.x.grid) scales.x.grid.color = gridColor;
                }
                // Y axis (Magnitude) - Red
                if (scales.y) {
                    if (scales.y.title) scales.y.title.color = 'rgb(239, 68, 68)';
                    if (scales.y.ticks) scales.y.ticks.color = 'rgba(239, 68, 68, 0.8)';
                    if (scales.y.grid) scales.y.grid.color = gridColor;
                }
            }
            charts.scatterWind.update('none');
        }
        
        // Update heatmap chart
        if (charts.heatmap) {
            const scales = charts.heatmap.options.scales;
            if (scales) {
                // X axis
                if (scales.x) {
                    if (scales.x.title) scales.x.title.color = textColor;
                    if (scales.x.ticks) scales.x.ticks.color = tickColor;
                    if (scales.x.grid) scales.x.grid.color = gridColor;
                }
                // Y axis
                if (scales.y) {
                    if (scales.y.title) scales.y.title.color = textColor;
                    if (scales.y.ticks) scales.y.ticks.color = tickColor;
                    if (scales.y.grid) scales.y.grid.color = gridColor;
                }
            }
            // Update legend
            if (charts.heatmap.options.plugins && charts.heatmap.options.plugins.legend) {
                if (charts.heatmap.options.plugins.legend.labels) {
                    charts.heatmap.options.plugins.legend.labels.color = textColor;
                }
            }
            charts.heatmap.update('none');
        }
        
        // Update bar chart
        if (charts.bar) {
            const scales = charts.bar.options.scales;
            if (scales) {
                // X axis
                if (scales.x) {
                    if (scales.x.ticks) scales.x.ticks.color = tickColor;
                    if (scales.x.grid) scales.x.grid.color = gridColor;
                }
                // Y axis
                if (scales.y) {
                    if (scales.y.title) scales.y.title.color = textColor;
                    if (scales.y.ticks) scales.y.ticks.color = tickColor;
                    if (scales.y.grid) scales.y.grid.color = gridColor;
                }
            }
            // Update legend
            if (charts.bar.options.plugins && charts.bar.options.plugins.legend) {
                if (charts.bar.options.plugins.legend.labels) {
                    charts.bar.options.plugins.legend.labels.color = textColor;
                }
            }
            charts.bar.update('none');
        }
    };

    // Store last earthquake and solar events data for bar chart type switching
    window.lastBarChartData = null;
    window.lastBarChartSolarEvents = null;
    
    // Helper function to build trend chart data
    function buildTrendChartData(earthquakes, solarEvents) {
        if (!earthquakes || earthquakes.length === 0) {
            return {
                labels: [],
                sunFacingCounts: [],
                xFlares: [],
                mFlares: [],
                cmes: []
            };
        }
        
        // Group earthquakes by hour
        const eqByHour = {};
        earthquakes.forEach(eq => {
            if (!eq.event_time) return;
            const date = new Date(eq.event_time);
            if (isNaN(date.getTime())) return;
            const hour = date.toISOString().slice(0, 13) + ':00:00';
            if (!eqByHour[hour]) {
                eqByHour[hour] = { total: 0, sunFacing: 0 };
            }
            eqByHour[hour].total++;
            if (eq.sun_facing_daylight || eq.sun_facing_subsolar) {
                eqByHour[hour].sunFacing++;
            }
        });
        
        // Group solar events by hour
        const flaresByHour = { x: {}, m: {}, cme: {} };
        solarEvents.forEach(event => {
            const eventType = (event.event_type || '').toLowerCase();
            const time = event.peak_time || event.start_time;
            if (!time) return;
            
            const date = new Date(time);
            if (isNaN(date.getTime())) return;
            const hour = date.toISOString().slice(0, 13) + ':00:00';
            
            if (eventType.includes('cme')) {
                if (!flaresByHour.cme[hour]) flaresByHour.cme[hour] = 0;
                flaresByHour.cme[hour]++;
            } else if (eventType.includes('flare') && event.intensity) {
                const intensity = (event.intensity || '').toUpperCase();
                const flareClass = intensity.charAt(0);
                if (flareClass === 'X') {
                    if (!flaresByHour.x[hour]) flaresByHour.x[hour] = 0;
                    flaresByHour.x[hour]++;
                } else if (flareClass === 'M') {
                    if (!flaresByHour.m[hour]) flaresByHour.m[hour] = 0;
                    flaresByHour.m[hour]++;
                }
            }
        });
        
        // Get all unique hours and sort
        const allHours = [...new Set([...Object.keys(eqByHour), ...Object.keys(flaresByHour.x), ...Object.keys(flaresByHour.m), ...Object.keys(flaresByHour.cme)])].sort();
        
        // Format labels (MM/DD HH:mm)
        const labels = allHours.map(hour => {
            const date = new Date(hour);
            if (isNaN(date.getTime())) return hour;
            const month = (date.getMonth() + 1).toString().padStart(2, '0');
            const day = date.getDate().toString().padStart(2, '0');
            const hours = date.getHours().toString().padStart(2, '0');
            const minutes = date.getMinutes().toString().padStart(2, '0');
            return `${month}/${day} ${hours}:${minutes}`;
        });
        
        // Build data arrays
        const sunFacingCounts = allHours.map(h => eqByHour[h] ? eqByHour[h].sunFacing : 0);
        const xFlares = allHours.map(h => flaresByHour.x[h] || null);
        const mFlares = allHours.map(h => flaresByHour.m[h] || null);
        const cmes = allHours.map(h => flaresByHour.cme[h] || null);
        
        return {
            labels: labels,
            sunFacingCounts: sunFacingCounts,
            xFlares: xFlares,
            mFlares: mFlares,
            cmes: cmes
        };
    }
    
    // Helper function to render bar chart based on type
    function renderBarChartByType(chartType, earthquakes, solarEvents) {
        if (!charts.bar) {
            console.warn('Bar chart not initialized');
            return;
        }
        
        if (!earthquakes || earthquakes.length === 0) {
            console.warn('No earthquake data for bar chart');
            charts.bar.data.labels = [];
            charts.bar.data.datasets = [];
            charts.bar.update();
            return;
        }
        
        // Calculate data
        const sunFacing = earthquakes.filter(eq => eq.sun_facing_daylight).length;
        const notSunFacing = earthquakes.length - sunFacing;
        const sunFacingSubsolar = earthquakes.filter(eq => eq.sun_facing_subsolar).length;
        
        const labels = ['Sun-Facing (Daylight)', 'Sun-Facing (Subsolar)', 'Not Sun-Facing'];
        const data = [sunFacing, sunFacingSubsolar, notSunFacing];
        const backgroundColor = [
            'rgba(16, 185, 129, 0.8)',
            'rgba(34, 197, 94, 0.8)',
            'rgba(100, 116, 139, 0.8)'
        ];
        const borderColor = [
            'rgba(16, 185, 129, 1)',
            'rgba(34, 197, 94, 1)',
            'rgba(100, 116, 139, 1)'
        ];
        
        // Get current theme colors
        const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
        const isLight = currentTheme === 'light';
        const textColor = isLight ? 'rgba(30, 41, 59, 0.9)' : 'rgba(226, 232, 240, 0.8)';
        const tickColor = isLight ? 'rgba(30, 41, 59, 0.7)' : 'rgba(226, 232, 240, 0.7)';
        const gridColor = isLight ? 'rgba(226, 232, 240, 0.3)' : 'rgba(51, 65, 85, 0.3)';
        
        // Check if we need to change chart type
        const currentType = charts.bar.config.type;
        const isCurrentPie = currentType === 'pie';
        const isNewPie = chartType === 'pie';
        const isNewTrend = chartType === 'trend';
        const currentIndexAxis = charts.bar.options.indexAxis;
        const needsHorizontal = chartType === 'horizontal';
        const isCurrentlyHorizontal = currentIndexAxis === 'y' && currentType === 'bar';
        
        const needsRecreate = isCurrentPie !== isNewPie ||
                              isNewTrend ||
                              (needsHorizontal !== isCurrentlyHorizontal && currentType === 'bar' && !isNewTrend);
        
        if (needsRecreate) {
            const ctx = charts.bar.canvas.getContext('2d');
            charts.bar.destroy();
            
            let newType = 'bar';
            if (chartType === 'pie') {
                newType = 'pie';
            } else if (chartType === 'trend') {
                newType = 'line';
            } else if (chartType === 'horizontal') {
                newType = 'bar';
            }
            
            let chartOptions;
            
            if (chartType === 'trend') {
                // Trend line chart: sun-facing earthquakes over time with flare/CME markers
                const trendData = buildTrendChartData(earthquakes, solarEvents || []);
                
                chartOptions = {
                    type: 'line',
                    data: {
                        labels: trendData.labels,
                        datasets: [
                            {
                                label: 'Sun-Facing Earthquakes',
                                data: trendData.sunFacingCounts,
                                borderColor: 'rgba(16, 185, 129, 1)',
                                backgroundColor: 'rgba(16, 185, 129, 0.1)',
                                borderWidth: 2,
                                fill: true,
                                tension: 0.4,
                                pointRadius: 0,
                                pointHoverRadius: 0,
                                pointStyle: false
                            },
                            {
                                label: 'X-Class Flares',
                                data: trendData.xFlares,
                                borderColor: 'rgba(239, 68, 68, 1)',
                                backgroundColor: 'rgba(239, 68, 68, 0.8)',
                                borderWidth: 2,
                                pointRadius: 10,
                                pointHoverRadius: 12,
                                pointStyle: 'triangle',
                                showLine: false
                            },
                            {
                                label: 'M-Class Flares',
                                data: trendData.mFlares,
                                borderColor: 'rgba(251, 191, 36, 1)',
                                backgroundColor: 'rgba(251, 191, 36, 0.8)',
                                borderWidth: 2,
                                pointRadius: 9,
                                pointHoverRadius: 11,
                                pointStyle: 'rect',
                                showLine: false
                            },
                            {
                                label: 'CMEs',
                                data: trendData.cmes,
                                borderColor: 'rgba(59, 130, 246, 1)',
                                backgroundColor: 'rgba(59, 130, 246, 0.8)',
                                borderWidth: 2,
                                pointRadius: 8,
                                pointHoverRadius: 10,
                                pointStyle: 'circle',
                                showLine: false
                            }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: true,
                        aspectRatio: 1.5,
                        scales: {
                            y: {
                                beginAtZero: true,
                                title: {
                                    display: true,
                                    text: 'Count',
                                    color: textColor
                                },
                                ticks: {
                                    color: tickColor
                                },
                                grid: {
                                    color: gridColor
                                }
                            },
                            x: {
                                type: 'category',
                                title: {
                                    display: true,
                                    text: 'Time',
                                    color: textColor
                                },
                                ticks: {
                                    color: tickColor,
                                    maxRotation: 45,
                                    minRotation: 45
                                },
                                grid: {
                                    color: gridColor
                                }
                            }
                        },
                        plugins: {
                            legend: {
                                display: true,
                                labels: {
                                    color: textColor
                                }
                            },
                            tooltip: {
                                mode: 'index',
                                intersect: false
                            }
                        }
                    }
                };
            } else {
                // Regular bar/pie chart
                chartOptions = {
                    type: newType,
                    data: {
                        labels: labels,
                        datasets: [{
                            label: 'Earthquakes',
                            data: data,
                            backgroundColor: backgroundColor,
                            borderColor: borderColor,
                            borderWidth: 2
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: true,
                        aspectRatio: 1.5,
                        plugins: {
                            legend: {
                                display: true,
                                labels: {
                                    color: textColor
                                }
                            },
                            tooltip: {
                                callbacks: {
                                    label: function(context) {
                                        const label = context.label || '';
                                        let value = 0;
                                        // For pie charts, value is in context.parsed or context.raw
                                        // For bar charts, value is in context.parsed.y
                                        if (context.parsed !== null && context.parsed !== undefined) {
                                            if (typeof context.parsed === 'number') {
                                                value = context.parsed;
                                            } else if (context.parsed.y !== undefined) {
                                                value = context.parsed.y;
                                            }
                                        } else if (context.raw !== null && context.raw !== undefined) {
                                            value = typeof context.raw === 'number' ? context.raw : 0;
                                        }
                                        const total = data.reduce((a, b) => a + b, 0);
                                        const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
                                        return `${label}: ${value} (${percentage}%)`;
                                    }
                                }
                            }
                        }
                    }
                };
            }
            
            // Add scales for bar charts (not pie/trend)
            if (newType === 'bar') {
                chartOptions.options.scales = {
                    y: {
                        beginAtZero: true,
                        title: {
                            display: true,
                            text: 'Count',
                            color: textColor
                        },
                        ticks: {
                            color: tickColor
                        },
                        grid: {
                            color: gridColor
                        }
                    },
                    x: {
                        ticks: {
                            color: tickColor
                        },
                        grid: {
                            color: gridColor
                        }
                    }
                };
                
                // For horizontal bar, swap axes
                if (chartType === 'horizontal') {
                    chartOptions.options.indexAxis = 'y';
                    chartOptions.options.scales.x.title = {
                        display: true,
                        text: 'Count',
                        color: textColor
                    };
                    delete chartOptions.options.scales.y.title;
                }
            }
            
            charts.bar = new Chart(ctx, chartOptions);
        } else if (chartType === 'trend') {
            // Update trend chart data
            const trendData = buildTrendChartData(earthquakes, solarEvents || []);
            charts.bar.data.labels = trendData.labels;
            charts.bar.data.datasets[0].data = trendData.sunFacingCounts;
            charts.bar.data.datasets[1].data = trendData.xFlares;
            charts.bar.data.datasets[2].data = trendData.mFlares;
            charts.bar.data.datasets[3].data = trendData.cmes;
            
            // Update theme colors
            if (charts.bar.options.plugins) {
                if (charts.bar.options.plugins.legend) {
                    charts.bar.options.plugins.legend.labels.color = textColor;
                }
            }
            if (charts.bar.options.scales) {
                if (charts.bar.options.scales.y) {
                    if (charts.bar.options.scales.y.title) {
                        charts.bar.options.scales.y.title.color = textColor;
                    }
                    if (charts.bar.options.scales.y.ticks) {
                        charts.bar.options.scales.y.ticks.color = tickColor;
                    }
                    if (charts.bar.options.scales.y.grid) {
                        charts.bar.options.scales.y.grid.color = gridColor;
                    }
                }
                if (charts.bar.options.scales.x) {
                    if (charts.bar.options.scales.x.title) {
                        charts.bar.options.scales.x.title.color = textColor;
                    }
                    if (charts.bar.options.scales.x.ticks) {
                        charts.bar.options.scales.x.ticks.color = tickColor;
                    }
                    if (charts.bar.options.scales.x.grid) {
                        charts.bar.options.scales.x.grid.color = gridColor;
                    }
                }
            }
            
            charts.bar.update();
        } else {
            // Just update data and options
            charts.bar.data.labels = labels;
            charts.bar.data.datasets = [{
                label: 'Earthquakes',
                data: data,
                backgroundColor: backgroundColor,
                borderColor: borderColor,
                borderWidth: 2
            }];
            
            // Update options for theme
            if (charts.bar.options.plugins) {
                if (charts.bar.options.plugins.legend) {
                    charts.bar.options.plugins.legend.labels.color = textColor;
                }
            }
            
            // Update scales if they exist (bar charts only)
            if (charts.bar.options.scales) {
                if (charts.bar.options.scales.y) {
                    if (charts.bar.options.scales.y.title) {
                        charts.bar.options.scales.y.title.color = textColor;
                    }
                    if (charts.bar.options.scales.y.ticks) {
                        charts.bar.options.scales.y.ticks.color = tickColor;
                    }
                    if (charts.bar.options.scales.y.grid) {
                        charts.bar.options.scales.y.grid.color = gridColor;
                    }
                }
                if (charts.bar.options.scales.x) {
                    if (charts.bar.options.scales.x.title) {
                        charts.bar.options.scales.x.title.color = textColor;
                    }
                    if (charts.bar.options.scales.x.ticks) {
                        charts.bar.options.scales.x.ticks.color = tickColor;
                    }
                    if (charts.bar.options.scales.x.grid) {
                        charts.bar.options.scales.x.grid.color = gridColor;
                    }
                }
            }
            
            charts.bar.update();
        }
    }
    
    // Update bar chart
    window.updateBarChart = function(earthquakes, chartType, solarEvents) {
        // Store data for type switching
        window.lastBarChartData = earthquakes;
        window.lastBarChartSolarEvents = solarEvents || null;
        
        // Use provided chart type or current state
        const currentChartType = chartType || barChartType;
        
        renderBarChartByType(currentChartType, earthquakes, solarEvents || window.lastBarChartSolarEvents || []);
    };
    
    // Set bar chart type and update chart
    window.setBarChartType = function(type) {
        barChartType = type;
        // Trigger update if chart exists and data is available
        if (charts.bar && window.lastBarChartData) {
            window.updateBarChart(window.lastBarChartData, type, window.lastBarChartSolarEvents);
        }
    };
    
    // Update bar chart timeframe display
    window.updateBarChartTimeframe = function(startDate, endDate) {
        const timeframeEl = document.getElementById('bar-chart-timeframe');
        if (!timeframeEl) return;
        
        try {
            const start = new Date(startDate);
            const end = new Date(endDate);
            const startStr = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            const endStr = end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            timeframeEl.innerHTML = `<i class="fas fa-calendar-alt"></i> Data from ${startStr} to ${endStr}`;
        } catch (e) {
            console.error('Error updating bar chart timeframe:', e);
        }
    };
    
    // Update heatmap chart timeframe
    window.updateHeatmapChartTimeframe = function(startDate, endDate) {
        const timeframeEl = document.getElementById('heatmap-chart-timeframe');
        if (!timeframeEl) return;
        
        try {
            const start = new Date(startDate);
            const end = new Date(endDate);
            const startStr = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            const endStr = end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            timeframeEl.innerHTML = `<i class="fas fa-calendar-alt"></i> Data from ${startStr} to ${endStr}`;
        } catch (e) {
            timeframeEl.innerHTML = `<i class="fas fa-calendar-alt"></i> ${startDate} to ${endDate}`;
        }
    };
    
    // Set heatmap chart type
    window.setHeatmapChartType = function(type) {
        heatmapChartType = type;
        // Re-render chart with new type if data is available
        if (window.lastHeatmapEarthquakeData && window.lastHeatmapSpaceWeatherData) {
            window.updateHeatmapChart(window.lastHeatmapEarthquakeData, window.lastHeatmapSpaceWeatherData, type);
        }
    };
    
    // Auto-initialize chart event handlers when in card-view mode or when charts are loaded
    function initializeChartEventHandlers() {
        // Check if we're in card-view mode or if chart elements exist
        const isCardView = document.body.classList.contains('card-view-page');
        const scatterChartExists = document.getElementById('scatter-chart-kp') !== null;
        const barChartExists = document.getElementById('bar-chart') !== null;
        const heatmapChartExists = document.getElementById('heatmap-chart') !== null;
        
        // Initialize scatter chart event handlers
        if (scatterChartExists) {
            const $scatterTypeInputs = $('input[name="chart-type"]');
            if ($scatterTypeInputs.length > 0 && !$scatterTypeInputs.data('handlers-initialized')) {
                $scatterTypeInputs.on('change', function() {
                    const chartType = $(this).val();
                    if (typeof window.setScatterChartType === 'function') {
                        window.setScatterChartType(chartType);
                    }
                });
                $scatterTypeInputs.data('handlers-initialized', true);
                
                // Initialize timeframe display
                if (window.currentDateRange && typeof window.updateScatterChartTimeframe === 'function') {
                    window.updateScatterChartTimeframe(window.currentDateRange.start, window.currentDateRange.end);
                }
                
                // Handle info panel collapse toggle
                $('#scatter-info-content').on('show.bs.collapse', function() {
                    $('[data-bs-target="#scatter-info-content"]').find('.collapse-arrow').removeClass('fa-chevron-down').addClass('fa-chevron-up');
                });
                $('#scatter-info-content').on('hide.bs.collapse', function() {
                    $('[data-bs-target="#scatter-info-content"]').find('.collapse-arrow').removeClass('fa-chevron-up').addClass('fa-chevron-down');
                });
            }
        }
        
        // Initialize bar chart event handlers
        if (barChartExists) {
            const $barTypeInputs = $('input[name="bar-chart-type"]');
            if ($barTypeInputs.length > 0 && !$barTypeInputs.data('handlers-initialized')) {
                $barTypeInputs.on('change', function() {
                    const chartType = $(this).val();
                    if (typeof window.setBarChartType === 'function') {
                        window.setBarChartType(chartType);
                    }
                });
                $barTypeInputs.data('handlers-initialized', true);
                
                // Initialize timeframe display
                if (window.currentDateRange && typeof window.updateBarChartTimeframe === 'function') {
                    window.updateBarChartTimeframe(window.currentDateRange.start, window.currentDateRange.end);
                }
            }
        }
        
        // Initialize heatmap chart event handlers
        if (heatmapChartExists) {
            const $heatmapTypeInputs = $('input[name="heatmap-chart-type"]');
            if ($heatmapTypeInputs.length > 0 && !$heatmapTypeInputs.data('handlers-initialized')) {
                $heatmapTypeInputs.on('change', function() {
                    const chartType = $(this).val();
                    if (typeof window.setHeatmapChartType === 'function') {
                        window.setHeatmapChartType(chartType);
                    }
                });
                $heatmapTypeInputs.data('handlers-initialized', true);
                
                // Initialize timeframe display
                if (window.currentDateRange && typeof window.updateHeatmapChartTimeframe === 'function') {
                    window.updateHeatmapChartTimeframe(window.currentDateRange.start, window.currentDateRange.end);
                }
                
                // Handle info panel collapse toggle
                $('#heatmap-info-content').on('show.bs.collapse', function() {
                    $('[data-bs-target="#heatmap-info-content"]').find('.collapse-arrow').removeClass('fa-chevron-down').addClass('fa-chevron-up');
                });
                $('#heatmap-info-content').on('hide.bs.collapse', function() {
                    $('[data-bs-target="#heatmap-info-content"]').find('.collapse-arrow').removeClass('fa-chevron-up').addClass('fa-chevron-down');
                });
            }
        }
    }
    
    // Auto-initialize when DOM is ready (for card-view mode)
    if (typeof $ !== 'undefined') {
        $(document).ready(function() {
            // Initialize immediately
            initializeChartEventHandlers();
            
            // Also initialize when charts are initialized (in case DOM wasn't ready)
            if (typeof window.initCharts === 'function') {
                const originalInitCharts = window.initCharts;
                window.initCharts = function() {
                    originalInitCharts();
                    setTimeout(initializeChartEventHandlers, 100);
                };
            }
        });
    }
})();

