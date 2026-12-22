/**
 * Solar Damage Report Dashboard JavaScript
 * Handles AJAX data fetching, auto-refresh, tables, maps, and charts
 */

$(document).ready(function() {
    'use strict';
    
    // Utility function for escaping HTML
    function escapeHtml(value) {
        if (value === null || value === undefined) return '';
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }
    
    // Configuration
    const config = {
        apiBase: '',
        refreshIntervals: {
            earthquakes: 60000,       // 1 minute (auto-refresh)
            spaceWeather: 60000,     // 1 minute (auto-refresh)
            solarImages: 3600000,    // 1 hour
            status: 300000,          // 5 minutes (300000 ms = 5 minutes)
            summary: 300000,        // 5 minutes
        },
        defaultDateRange: 7, // days
    };
    
    // Physical constants (verified against NASA/NOAA references)
    const ASTRONOMICAL_UNIT_KM = 149597870.7; // Mean Sun-Earth distance in km
    const SPEED_OF_LIGHT_KM_S = 299792.458;   // Vacuum speed of light in km/s
    const LIGHT_TRAVEL_TIME_MINUTES = (ASTRONOMICAL_UNIT_KM / SPEED_OF_LIGHT_KM_S) / 60; // ≈ 8.3 minutes
    const MIN_CME_SPEED_KM_S = 300;  // Typical slow CME speed (SWPC guidance)
    const MAX_CME_SPEED_KM_S = 3000; // Fast CME upper bound used for clamping
    const PROTON_REST_ENERGY_MEV = 938.272; // Proton rest mass energy in MeV

    function estimateSepTravelTimeHours(energyMeV) {
        if (!energyMeV || !isFinite(energyMeV) || energyMeV <= 0) {
            return null;
        }

        const gamma = 1 + (energyMeV / PROTON_REST_ENERGY_MEV);
        if (!isFinite(gamma) || gamma <= 1) {
            return null;
        }

        const betaSquared = 1 - (1 / (gamma * gamma));
        if (betaSquared <= 0) {
            return null;
        }

        const beta = Math.sqrt(betaSquared);
        if (!isFinite(beta) || beta <= 0) {
            return null;
        }

        const speed = beta * SPEED_OF_LIGHT_KM_S;
        if (!speed || !isFinite(speed) || speed <= 0) {
            return null;
        }

        const travelTimeSeconds = ASTRONOMICAL_UNIT_KM / speed;
        return travelTimeSeconds / 3600;
    }
    window.estimateSepTravelTimeHours = estimateSepTravelTimeHours;

    function formatProtonFluxValue(value) {
        if (value === null || value === undefined) {
            return null;
        }
        const numeric = Number(value);
        if (!Number.isFinite(numeric)) {
            return null;
        }
        const absVal = Math.abs(numeric);
        if (absVal >= 10000) {
            return numeric.toExponential(2);
        }
        if (absVal >= 1000) {
            return numeric.toFixed(0);
        }
        if (absVal >= 100) {
            return numeric.toFixed(1);
        }
        return numeric.toFixed(2);
    }
    window.formatProtonFluxValue = formatProtonFluxValue;

    // State
    // map and mapMarkers moved to components/map.js
    // Access via window.map and window.mapMarkers
    // charts moved to components/charts.js
    // Access via window.charts
    let currentDateRange = {
        start: new Date(Date.now() - config.defaultDateRange * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        end: new Date().toISOString().split('T')[0]
    };
    // countdownInterval, countdownUpdateInterval, predictedImpactTime, currentFlareData,
    // predictedImpactLocation, fixedPredictionLocation, locationMap, locationMarker moved to components/impact-prediction.js
    // Access via window.predictedImpactTime, window.currentFlareData, etc.
    // glossaryData moved to components/glossary.js
    // Access via window.glossaryData
    // Solar event state variables moved to components/solar-events.js
    // (requestedSolarImageTimes, solarEventsReloadScheduled, SOLAR_EVENT_TYPE_LABELS,
    //  solarEventFilters, solarEventFiltersInitialized, lastSolarEventsData)
    // currentSummaryMode and lastSummaryPayload moved to components/summary.js
    // Access via window.currentSummaryMode and window.lastSummaryPayload
    let summaryRefreshTimer = null;
    
    // SWPC Images state
    let swpcImagesData = null;
    let swpcSelectedImages = new Set();
    let swpcCurrentPreview = null;
    let swpcViewMode = 'preview'; // 'preview' or 'grid'
    let swpcSearchFilter = '';
    
    // Card lazy loading state
    const cardLoadedState = {};
    
    // Initialize tooltips with proper event handlers
    function initializeTooltips() {
        if (typeof bootstrap === 'undefined' || !bootstrap.Tooltip) {
            return;
        }
        
        // Initialize all tooltips
        $('[data-bs-toggle="tooltip"]').each(function() {
            // Dispose existing tooltip if any
            const existing = bootstrap.Tooltip.getInstance(this);
            if (existing) {
                existing.dispose();
            }
            
            // Create new tooltip with proper configuration
            try {
                const tooltip = new bootstrap.Tooltip(this, {
                    html: $(this).attr('data-bs-html') === 'true',
                    placement: $(this).attr('data-bs-placement') || 'top',
                    trigger: 'hover focus',
                    container: 'body',
                    delay: { show: 200, hide: 100 }
                });
                
                // Ensure tooltip hides on mouseleave
                $(this).off('mouseleave.tooltip').on('mouseleave.tooltip', function() {
                    const tooltipInstance = bootstrap.Tooltip.getInstance(this);
                    if (tooltipInstance) {
                        tooltipInstance.hide();
                    }
                });
            } catch (e) {
                // Tooltip already exists or error
            }
        });
    }
    
    // Expose globally for use in other components
    window.initializeTooltips = initializeTooltips;
    
    // Initialize
    init();
    
    function init() {
        // Set theme immediately to prevent flash
        const savedTheme = localStorage.getItem('theme') || 'dark';
        document.documentElement.setAttribute('data-theme', savedTheme);
        
        // Set default dates (only if elements exist)
        if ($('#date-start').length) $('#date-start').val(currentDateRange.start);
        if ($('#date-end').length) $('#date-end').val(currentDateRange.end);
        if ($('#map-date-start').length) $('#map-date-start').val(currentDateRange.start);
        if ($('#map-date-end').length) $('#map-date-end').val(currentDateRange.end);
        
        // Initialize tooltips with proper event handlers
        initializeTooltips();
        
        // Initialize map (but don't load data yet) - only if map element exists
        if (document.getElementById('map')) {
            window.initMap();
        }
        
        // Initialize charts (but don't load data yet)
        if (typeof window.initCharts === 'function') {
            window.initCharts();
        } else {
            console.warn('initCharts not available yet, will retry...');
            // Retry after a short delay in case charts.js is still loading
            setTimeout(function() {
                if (typeof window.initCharts === 'function') {
                    window.initCharts();
                } else {
                    console.error('initCharts still not available after retry');
                }
            }, 100);
        }
        
        // Load glossary
        loadGlossary();

        // Initialise summary controls
        window.initSummaryControls();
        
        // Only load essential data on page load (status and summary)
        // All other data will be loaded lazily when cards are expanded
        if (typeof window.loadCurrentStatus === 'function') {
            window.loadCurrentStatus();
        }
        window.loadSummary(window.currentSummaryMode, { skipModeUpdate: true });
        
        // Set up auto-refresh
        setupAutoRefresh();
        
        // Event handlers
        setupEventHandlers();
        
        if (typeof window.startCountdown === 'function') {
            window.startCountdown();
        }
        
        // Update theme icon
        const $icon = $('#theme-icon');
        if (savedTheme === 'dark') {
            $icon.removeClass('fa-sun').addClass('fa-moon');
        } else {
            $icon.removeClass('fa-moon').addClass('fa-sun');
        }
    }
    
    function setupEventHandlers() {
        // Map refresh button
        // Map refresh button - use document.on for dynamic buttons
        $(document).on('click', '#btn-refresh-map', function() {
            // Make sure map is initialized first
            if (!window.map && typeof window.initMap === 'function') {
                const mapContainer = document.getElementById('map');
                if (mapContainer) {
                    window.initMap();
                    setTimeout(function() {
                        if (window.map) {
                            window.map.invalidateSize();
                            window.loadMapData(true);
                        }
                    }, 200);
                }
            } else if (window.map) {
                window.map.invalidateSize();
                window.loadMapData(true);
            }
        });
        
        // Glossary button - use event delegation for dynamic buttons
        $(document).on('click', '#btn-whats-this', function() {
            if (typeof window.loadGlossaryModal === 'function') {
                window.loadGlossaryModal();
                const modalElement = document.getElementById('glossaryModal');
                if (modalElement) {
                    const modal = bootstrap.Modal.getInstance(modalElement) || new bootstrap.Modal(modalElement);
                    modal.show();
                } else {
                    console.error('Glossary modal element not found');
                }
            } else {
                console.error('Glossary modal function not available');
            }
        });
        
        // Glossary search
        $('#glossary-search').on('input', function() {
            window.filterGlossary($(this).val());
        });
        
        // USGS Map button
        $('#btn-view-usgs-map').on('click', function() {
            // USGS map cannot be embedded due to X-Frame-Options, so open in new window
            window.open('https://earthquake.usgs.gov/earthquakes/map/', '_blank');
        });
        
        // Sun-facing earthquakes toggle - use event delegation for dynamically added toggle
        $(document).on('click', '#toggle-sun-facing-earthquakes', function() {
            const $btn = $(this);
            const isActive = $btn.hasClass('active');
            const $iconOff = $btn.find('.sun-facing-icon-off');
            const $iconOn = $btn.find('.sun-facing-icon-on');
            
            if (isActive) {
                $iconOff.show();
                $iconOn.hide();
                $btn.removeClass('active').removeClass('btn-success').addClass('btn-outline-secondary').css({
                    'background-color': 'transparent',
                    'color': 'var(--text-muted)',
                    'border-color': 'var(--border-color)'
                });
            } else {
                $iconOff.hide();
                $iconOn.show();
                $btn.addClass('active').removeClass('btn-outline-secondary').addClass('btn-success').css({
                    'background-color': '#10b981',
                    'color': '#ffffff',
                    'border-color': '#10b981'
                });
            }
            
            // Reload earthquakes table with filter applied
            if (typeof window.loadEarthquakes === 'function') {
                window.loadEarthquakes(false);
            }
        });
        
        // Magnitude filter - click to edit
        $(document).on('click', '#magnitude-filter-display', function(e) {
            e.preventDefault();
            e.stopPropagation();
            const $display = $(this);
            const $input = $('#magnitude-filter-input');
            const currentVal = $display.text().trim();
            $display.hide();
            $input.val(currentVal).show().focus().select();
        });
        
        // Magnitude filter input controls
        $(document).on('blur', '#magnitude-filter-input', function() {
            updateMagnitudeDisplay();
        });
        
        $(document).on('keypress', '#magnitude-filter-input', function(e) {
            if (e.which === 13) { // Enter key
                $(this).blur();
            }
        });
        
        $(document).on('input', '#magnitude-filter-input', function() {
            // Don't format while typing - just update color based on current value
            const rawValue = $(this).val();
            const parsedVal = parseFloat(rawValue);
            
            // Only update color if we have a valid number
            if (!isNaN(parsedVal)) {
                updateMagnitudeColor($(this), parsedVal);
                
                // Update display color too if visible (but don't change the text)
                const $display = $('#magnitude-filter-display');
                if ($display.is(':visible')) {
                    updateMagnitudeColor($display, parsedVal);
                }
            }
        });
        
        // Helper function to update magnitude display
        function updateMagnitudeDisplay() {
            const $input = $('#magnitude-filter-input');
            const $display = $('#magnitude-filter-display');
            let val = parseFloat($input.val()) || 1.0;
            if (val < 0.1) val = 0.1;
            if (val > 9.9) val = 9.9;
            val = parseFloat(val.toFixed(1));
            
            $display.text(val.toFixed(1));
            $input.val(val.toFixed(1)).hide();
            $display.show();
            
            updateMagnitudeColor($display, val);
            
            // Reload earthquakes table
            if (typeof window.loadEarthquakes === 'function') {
                window.loadEarthquakes(false);
            }
        }
        
        // Helper function to update magnitude color based on value
        function updateMagnitudeColor($element, magnitude) {
            if (!magnitude || isNaN(magnitude)) {
                $element.css('color', 'var(--text-primary)');
                return;
            }

            const light = document.documentElement.getAttribute('data-theme') === 'light';
            const mag = parseFloat(magnitude);
            if (mag >= 6.0) {
                $element.css('color', light ? '#b91c1c' : '#f87171');
            } else if (mag >= 5.0) {
                $element.css('color', light ? '#a16207' : '#fbbf24');
            } else if (mag >= 3.0) {
                $element.css('color', light ? '#0369a1' : '#38bdf8');
            } else {
                $element.css('color', light ? '#047857' : '#34d399');
            }
        }
        
        // Initialize magnitude filter display color on page load
        $(document).ready(function() {
            const $display = $('#magnitude-filter-display');
            if ($display.length) {
                const initialVal = parseFloat($display.text()) || 1.0;
                updateMagnitudeColor($display, initialVal);
            }
        });
        
        // Depth filter - click to edit
        $(document).on('click', '#depth-filter-display', function(e) {
            e.preventDefault();
            e.stopPropagation();
            const $display = $(this);
            const $input = $('#depth-filter-input');
            let currentVal = $display.text().trim();
            // Remove "km" suffix if present
            currentVal = currentVal.replace(/\s*km\s*$/i, '').trim();
            // If display shows ∞, use empty value
            const inputVal = (currentVal === '∞' || currentVal === '') ? '' : currentVal;
            $display.hide();
            $input.val(inputVal).show().focus().select();
        });
        
        // Depth filter input controls
        $(document).on('blur', '#depth-filter-input', function() {
            updateDepthDisplay();
        });
        
        $(document).on('keypress', '#depth-filter-input', function(e) {
            if (e.which === 13) { // Enter key
                $(this).blur();
            }
        });
        
        $(document).on('input', '#depth-filter-input', function() {
            // Update color based on current value
            const rawValue = $(this).val();
            const parsedVal = parseFloat(rawValue);
            
            // Only update color if we have a valid number
            if (!isNaN(parsedVal)) {
                updateDepthColor($(this), parsedVal);
                
                // Update display color too if visible (but don't change the text)
                const $display = $('#depth-filter-display');
                if ($display.is(':visible')) {
                    updateDepthColor($display, parsedVal);
                }
            } else if (rawValue === '') {
                // Reset color if empty
                const $display = $('#depth-filter-display');
                $(this).css('color', 'var(--text-muted)');
                if ($display.is(':visible')) {
                    $display.css('color', 'var(--text-muted)');
                }
            }
        });
        
        // Helper function to update depth display
        function updateDepthDisplay() {
            const $input = $('#depth-filter-input');
            const $display = $('#depth-filter-display');
            const rawVal = $input.val().trim();
            
            if (rawVal === '' || isNaN(parseFloat(rawVal))) {
                // No filter - show infinity symbol
                $display.text('∞').css('color', 'var(--text-muted)');
                $input.val('').hide();
                $display.show();
            } else {
                let val = parseFloat(rawVal);
                if (val < 0) val = 0;
                if (val > 700) val = 700;
                val = Math.round(val); // Round to whole number for depth
                
                // Add "km" suffix to display
                $display.text(val.toString() + ' km');
                $input.val(val.toString()).hide();
                $display.show();
                
                updateDepthColor($display, val);
            }
            
            // Reload earthquakes table
            if (typeof window.loadEarthquakes === 'function') {
                window.loadEarthquakes(false);
            }
        }
        
        // Helper function to update depth color based on value
        function updateDepthColor($element, depth) {
            if (!depth || isNaN(depth)) {
                $element.css('color', 'var(--text-muted)');
                return;
            }
            
            const d = parseFloat(depth);
            const light = document.documentElement.getAttribute('data-theme') === 'light';
            // Shallow earthquakes (0-35km) are more significant, deeper ones less so
            if (d <= 35) {
                $element.css('color', light ? '#b91c1c' : '#f87171');
            } else if (d <= 70) {
                $element.css('color', light ? '#c2410c' : '#fb923c');
            } else if (d <= 300) {
                $element.css('color', light ? '#a16207' : '#fbbf24');
            } else {
                $element.css('color', light ? '#0e7490' : '#22d3ee');
            }
        }
        
        // Make updateDepthColor available globally
        window.updateDepthColor = updateDepthColor;
        
        // Initialize depth filter display on page load
        $(document).ready(function() {
            const $display = $('#depth-filter-display');
            if ($display.length) {
                let displayText = $display.text().trim();
                // Remove "km" suffix if present
                displayText = displayText.replace(/\s*km\s*$/i, '').trim();
                if (displayText !== '∞' && displayText !== '') {
                    const initialVal = parseFloat(displayText);
                    if (!isNaN(initialVal)) {
                        updateDepthColor($display, initialVal);
                        // Ensure "km" suffix is present
                        if (!$display.text().includes('km')) {
                            $display.text(initialVal.toString() + ' km');
                        }
                    }
                }
            }
        });
        
        $(document).on('click', '.magnitude-btn', function(e) {
            e.preventDefault();
            const $input = $('#magnitude-filter-input');
            let val = parseFloat($input.val()) || 1.0;
            const step = 0.1;
            const action = $(this).data('action');
            
            if (action === 'up') {
                val = Math.min(9.9, val + step);
            } else if (action === 'down') {
                val = Math.max(0.1, val - step);
            }
            
            $input.val(val.toFixed(1));
            if (typeof window.loadEarthquakes === 'function') {
                window.loadEarthquakes(false);
            }
        });
        
        // Intensity Guide button - use event delegation for dynamically added buttons
        $(document).on('click', '#intensity-guide-btn', function(e) {
            e.preventDefault();
            e.stopPropagation();
            // Show modal using jQuery (consistent with other modals)
            $('#intensityGuideModal').modal('show');
        });
        
        // Magnitude Scales button - use event delegation for dynamically added buttons
        $(document).on('click', '#btn-magnitude-scales', function(e) {
            e.preventDefault();
            e.stopPropagation();
            
            // Initialize modal content if not already done
            if ($('#magnitude-scales-table-container').html() === '' && typeof window.initMagnitudeScalesModal === 'function') {
                window.initMagnitudeScalesModal();
            }
            
            $('#magnitudeScalesModal').modal('show');
            return false;
        });
        
        // Initialize magnitude scales modal when shown
        $(document).on('shown.bs.modal', '#magnitudeScalesModal', function() {
            // Initialize content if not already done
            if ($('#magnitude-scales-table-container').html() === '' && typeof window.initMagnitudeScalesModal === 'function') {
                window.initMagnitudeScalesModal();
            }
            
            // Highlight glossary terms
            setTimeout(() => {
                if (typeof window.highlightGlossaryTerms === 'function') {
                    window.highlightGlossaryTerms();
                }
            }, 100);
        });
        
        // Solar Events refresh button - update database and reload events
        $(document).on('click', '#btn-refresh-solar-events', function(e) {
            e.preventDefault();
            e.stopPropagation();
            
            const $btn = $(this);
            const $icon = $btn.find('i');
            const originalHtml = $btn.html();
            
            // Disable button and show loading state
            $btn.prop('disabled', true);
            $icon.removeClass('fa-sync-alt').addClass('fa-spinner fa-spin');
            
            // Call the update API
            $.ajax({
                url: 'api/update_solar_events.php',
                method: 'GET',
                cache: false,
                dataType: 'json',
                timeout: 60000, // 60 second timeout for long-running updates
                success: function(response) {
                    if (response.success) {
                        // Show success message
                        const message = response.message || 'Database updated successfully';
                        const newEvents = response.new_events_count || 0;
                        const toastMessage = newEvents > 0 
                            ? `Updated: ${newEvents} new event${newEvents !== 1 ? 's' : ''} found`
                            : message;
                        
                        // Show toast notification if available
                        if (typeof window.showToast === 'function') {
                            window.showToast(toastMessage, 'success');
                        } else {
                            console.log('Solar events update:', toastMessage);
                        }
                        
                        // Reload the solar events
                        if (typeof window.loadSolarEvents === 'function') {
                            window.loadSolarEvents(true);
                        }
                    } else {
                        const errorMsg = response.error || 'Update failed';
                        if (typeof window.showToast === 'function') {
                            window.showToast('Update failed: ' + errorMsg, 'error');
                        } else {
                            console.error('Solar events update failed:', errorMsg);
                            alert('Update failed: ' + errorMsg);
                        }
                    }
                },
                error: function(xhr, status, error) {
                    const errorMsg = status === 'timeout' 
                        ? 'Update timed out. The update may still be processing in the background.'
                        : 'Update failed: ' + (error || 'Unknown error');
                    
                    if (typeof window.showToast === 'function') {
                        window.showToast(errorMsg, 'error');
                    } else {
                        console.error('Solar events update error:', errorMsg);
                        alert(errorMsg);
                    }
                },
                complete: function() {
                    // Re-enable button and restore icon
                    $btn.prop('disabled', false);
                    $icon.removeClass('fa-spinner fa-spin').addClass('fa-sync-alt');
                }
            });
        });
        
        // Initialize charts when intensity guide modal is shown
        // Use event delegation in case modal is added dynamically
        // Use a flag to prevent multiple initializations
        let intensityGuideModalInitialized = false;
        $(document).on('shown.bs.modal', '#intensityGuideModal', function() {
            // Prevent multiple initializations
            if (intensityGuideModalInitialized && window.flareIntensityChart && window.kpIndexChart) {
                console.log('Charts already initialized, skipping re-initialization');
                // Just resize existing charts
                setTimeout(() => {
                    if (window.flareIntensityChart && typeof window.flareIntensityChart.resize === 'function') {
                        window.flareIntensityChart.resize();
                    }
                    if (window.kpIndexChart && typeof window.kpIndexChart.resize === 'function') {
                        window.kpIndexChart.resize();
                    }
                }, 100);
                return;
            }
            
            console.log('Intensity Guide modal shown event fired');
            
            // Function to initialize charts with proper timing
            const initializeCharts = () => {
                try {
                    const modal = document.getElementById('intensityGuideModal');
                    const flareCanvas = document.getElementById('flareIntensityChart');
                    const kpCanvas = document.getElementById('kpIndexChart');
                    
                    if (!modal || !modal.classList.contains('show')) {
                        console.warn('Modal is not fully shown yet');
                        return false;
                    }
                    
                    if (!flareCanvas || !kpCanvas) {
                        console.error('Canvas elements not found in modal');
                        return false;
                    }
                    
                    // Check if charts are already initialized
                    if (window.flareIntensityChart && window.kpIndexChart && 
                        typeof window.flareIntensityChart.destroy === 'function' && 
                        typeof window.kpIndexChart.destroy === 'function') {
                        console.log('Charts already exist, skipping initialization');
                        intensityGuideModalInitialized = true;
                        return true;
                    }
                    
                    // Check if canvas elements are visible and have dimensions
                    const flareRect = flareCanvas.getBoundingClientRect();
                    const kpRect = kpCanvas.getBoundingClientRect();
                    
                    console.log('Flare canvas rect:', flareRect);
                    console.log('Kp canvas rect:', kpRect);
                    
                    // Check if canvas containers have dimensions (they should have explicit height set)
                    const flareContainer = flareCanvas.parentElement;
                    const kpContainer = kpCanvas.parentElement;
                    
                    if (flareContainer) {
                        const containerRect = flareContainer.getBoundingClientRect();
                        console.log('Flare container rect:', containerRect);
                        if (containerRect.height < 200) {
                            console.warn('Flare container height is too small:', containerRect.height);
                            // Force container dimensions
                            flareContainer.style.height = '300px';
                            flareContainer.style.minHeight = '300px';
                        }
                    }
                    
                    if (kpContainer) {
                        const containerRect = kpContainer.getBoundingClientRect();
                        console.log('Kp container rect:', containerRect);
                        if (containerRect.height < 200) {
                            console.warn('Kp container height is too small:', containerRect.height);
                            // Force container dimensions
                            kpContainer.style.height = '300px';
                            kpContainer.style.minHeight = '300px';
                        }
                    }
                    
                    console.log('Modal is visible and canvas elements are ready, initializing charts...');
                    if (typeof window.initIntensityGuideModal === 'function') {
                        window.initIntensityGuideModal();
                        intensityGuideModalInitialized = true;
                    } else if (typeof initIntensityGuideModal === 'function') {
                        initIntensityGuideModal();
                        intensityGuideModalInitialized = true;
                    } else {
                        console.error('initIntensityGuideModal function not found');
                        return false;
                    }
                    
                    // Force chart resize after a brief delay to ensure they render
                    setTimeout(() => {
                        if (window.flareIntensityChart && typeof window.flareIntensityChart.resize === 'function') {
                            window.flareIntensityChart.resize();
                        }
                        if (window.kpIndexChart && typeof window.kpIndexChart.resize === 'function') {
                            window.kpIndexChart.resize();
                        }
                    }, 300);
                    
                    // Re-highlight glossary terms in modal
                    setTimeout(() => window.highlightGlossaryTerms(), 100);
                    return true;
                } catch (error) {
                    console.error('Error initializing intensity guide modal:', error);
                    console.error('Error stack:', error.stack);
                    return false;
                }
            };
            
            // Try to initialize immediately
            if (!initializeCharts()) {
                // Retry with increasing delays
                const retries = [200, 400, 600];
                retries.forEach((delay, index) => {
                    setTimeout(() => {
                        if (!initializeCharts() && index === retries.length - 1) {
                            console.error('Failed to initialize charts after all retries');
                            // Show error message in modal
                            const modalBody = document.querySelector('#intensityGuideModal .modal-body');
                            if (modalBody) {
                                modalBody.innerHTML = '<div class="alert alert-warning">Charts could not be initialized. Please refresh the page and try again.</div>';
                            }
                        }
                    }, delay);
                });
            }
        });
        
        // Reset flag when modal is hidden
        $(document).on('hidden.bs.modal', '#intensityGuideModal', function() {
            intensityGuideModalInitialized = false;
        });
        
        // Also handle modal resize to ensure charts render correctly
        $(document).on('resize', '#intensityGuideModal', function() {
            if (window.flareIntensityChart && typeof window.flareIntensityChart.resize === 'function') {
                window.flareIntensityChart.resize();
            }
            if (window.kpIndexChart && typeof window.kpIndexChart.resize === 'function') {
                window.kpIndexChart.resize();
            }
        });
        
        // SWPC Images refresh button
        $('#btn-refresh-swpc-images').on('click', function() {
            refreshSwpcImages();
        });
        
        // SWPC Images view mode buttons
        $('#btn-swpc-view-preview').on('click', function() {
            swpcViewMode = 'preview';
            $(this).addClass('active');
            $('#btn-swpc-view-grid').removeClass('active');
            $('#swpc-images-preview').show();
            $('#swpc-images-grid').hide();
            if (swpcCurrentPreview) {
                renderSwpcImagePreview(swpcCurrentPreview);
            }
        });
        
        $('#btn-swpc-view-grid').on('click', function() {
            swpcViewMode = 'grid';
            $(this).addClass('active');
            $('#btn-swpc-view-preview').removeClass('active');
            $('#swpc-images-preview').hide();
            const $grid = $('#swpc-images-grid');
            $grid.show();
            
            // Grid is already up-to-date since we render it on every selection
            // Images use native browser lazy loading, so they'll load as they come into viewport
        });
        
        // Set Preview view as default (grid hidden, so images won't load)
        swpcViewMode = 'preview';
        $('#btn-swpc-view-preview').addClass('active');
        $('#btn-swpc-view-grid').removeClass('active');
        $('#swpc-images-preview').show();
        $('#swpc-images-grid').hide();
        
        // SWPC Images search
        $('#swpc-images-search').on('input', function() {
            swpcSearchFilter = $(this).val().toLowerCase();
            renderSwpcImageSidebar(swpcImagesData);
        });
        
        // Unselect all button (next to Grid button)
        $('#btn-swpc-unselect-all').on('click', function() {
            if (swpcSelectedImages.size > 0) {
                swpcSelectedImages.clear();
                localStorage.removeItem('swpc_selected_images'); // Also clear localStorage
                updateSwpcSelectedCount();
                renderSwpcImageSidebar(swpcImagesData);
                if (swpcViewMode === 'grid') {
                    renderSwpcImageGrid();
                }
            }
        });
        
        // Space Weather Status - Storm Levels button
        $(document).on('click', '#btn-storm-levels', function() {
            window.openStormLevelsModal();
        });
        
        // Space Weather Status - Refresh button
        $(document).on('click', '#btn-refresh-status', function() {
            const $btn = $(this);
            const $icon = $btn.find('i');
            $btn.prop('disabled', true);
            $icon.addClass('fa-spin');
            
            // Force refresh by passing force=true
            window.loadCurrentStatus(true);
            
            // Re-enable button after a delay
            setTimeout(() => {
                $btn.prop('disabled', false);
                $icon.removeClass('fa-spin');
            }, 3000);
        });
        
        // Close tooltips when clicking anywhere on the page (including on tooltip itself)
        $(document).on('click', function(e) {
            // Hide all tooltips regardless of where clicked
            // This ensures tooltips close when clicking on them or anywhere else
            $('[data-bs-toggle="tooltip"]').each(function() {
                const tooltip = bootstrap.Tooltip.getInstance(this);
                if (tooltip) {
                    tooltip.hide();
                }
            });
            
            // Also hide any visible tooltip elements directly
            $('.tooltip').remove();
        });
        
        // Hide tooltips on mouseleave from tooltip elements
        $(document).on('mouseleave', '[data-bs-toggle="tooltip"]', function() {
            const tooltip = bootstrap.Tooltip.getInstance(this);
            if (tooltip) {
                tooltip.hide();
            }
        });
        
        // Hide tooltips when mouse leaves the tooltip popup itself
        $(document).on('mouseleave', '.tooltip', function() {
            // Find the associated trigger element and hide its tooltip
            const tooltipId = $(this).attr('id');
            if (tooltipId) {
                const triggerSelector = `[aria-describedby="${tooltipId}"]`;
                $(triggerSelector).each(function() {
                    const tooltip = bootstrap.Tooltip.getInstance(this);
                    if (tooltip) {
                        tooltip.hide();
                    }
                });
            }
        });
        
        // Flare name click handler
        $(document).on('click', '.flare-name-link', function(e) {
            e.preventDefault();
            const flareData = $(this).data('flare-data');
            const flareId = $(this).data('flare-id');
            const flareIntensity = $(this).data('flare-intensity');
            
            if (flareData) {
                openFlareDetailsModal(flareData);
            } else if (flareId) {
                // Fetch flare data
                $.ajax({
                    url: 'api/get_flare_details.php',
                    method: 'GET',
                    data: { id: flareId, intensity: flareIntensity },
                    dataType: 'json',
                    success: function(response) {
                        if (response.success && response.data) {
                            openFlareDetailsModal(response.data);
                        } else {
                            console.error('Failed to load flare details:', response.error);
                        }
                    },
                    error: function() {
                        console.error('Error loading flare details');
                    }
                });
            }
        });
        
        // Magnitude click handler
        $(document).on('click', '.magnitude-link', function(e) {
            e.preventDefault();
            const magnitude = $(this).data('magnitude');
            if (magnitude) {
                // Open earthquake modal with predicted magnitude
                window.openEventDetailsModal({ magnitude: magnitude, type: 'earthquake' });
            }
        });
        
        // Flare modal "Open in New Tab" button
        $(document).on('click', '#btn-flare-new-tab', function() {
            const flareData = $('#flareDetailsModal').data('current-flare');
            if (flareData && flareData.id) {
                return;
            }
        });
        
        // Flare card "View Details" button
        $(document).on('click', '#btn-flare-details-card', function() {
            const flareData = $(this).data('flare-data');
            if (flareData) {
                openFlareDetailsModal(flareData);
            }
        });
        
        // USGS map modal removed - USGS blocks iframe embedding with X-Frame-Options
        // Map now opens in new window instead
        
        // Theme toggle - handle both #btn-theme-toggle and #theme-toggle
        $('#btn-theme-toggle, #theme-toggle').on('click', function() {
            const currentTheme = document.documentElement.getAttribute('data-theme');
            const newTheme = currentTheme === 'light' ? 'dark' : 'light';
            document.documentElement.setAttribute('data-theme', newTheme);
            localStorage.setItem('theme', newTheme);
            
            // Update icon (handle both possible locations)
            const $icon = $('#theme-icon');
            if ($icon.length) {
                if (newTheme === 'dark') {
                    $icon.removeClass('fa-sun').addClass('fa-moon');
                } else {
                    $icon.removeClass('fa-moon').addClass('fa-sun');
                }
            }
            
            // Update chart colors for theme change
            if (typeof window.updateChartColorsForTheme === 'function') {
                window.updateChartColorsForTheme(newTheme);
            }

            const $magDisplay = $('#magnitude-filter-display');
            if ($magDisplay.length) {
                updateMagnitudeColor($magDisplay, parseFloat($magDisplay.text()) || 1.0);
            }
            const $depthDisplay = $('#depth-filter-display');
            if ($depthDisplay.length && typeof window.updateDepthColor === 'function') {
                const depthText = $depthDisplay.text().trim();
                if (depthText && depthText !== '∞') {
                    window.updateDepthColor($depthDisplay, parseFloat(depthText));
                } else {
                    $depthDisplay.css('color', 'var(--text-muted)');
                }
            }
        });
        
        // Date range
        $('#btn-apply-dates').on('click', applyDateRange);
        // Timeline mode buttons (replaces old select dropdown)
        $('#timeline-mode-buttons button').on('click', function(e) {
            e.stopPropagation(); // Prevent card collapse
            const hours = parseInt($(this).data('hours'));
            if (!hours) return;
            
            // Update active button
            $('#timeline-mode-buttons button').removeClass('active');
            $(this).addClass('active');
            
            // Update date range
            const end = new Date();
            const start = new Date(end.getTime() - hours * 60 * 60 * 1000);
            currentDateRange.start = start.toISOString().split('T')[0];
            currentDateRange.end = end.toISOString().split('T')[0];
            $('#date-start').val(currentDateRange.start);
            $('#date-end').val(currentDateRange.end);
            
            if (typeof window.updateCharts === 'function') {
                window.updateCharts();
            }
        });
        
        // Legacy support for old select (if it exists)
        $('#timeline-range').on('change', function() {
            if ($(this).val() === 'custom') {
                $('#date-start, #date-end').show();
            } else {
                const days = parseInt($(this).val());
                const end = new Date();
                const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
                currentDateRange.start = start.toISOString().split('T')[0];
                currentDateRange.end = end.toISOString().split('T')[0];
                $('#date-start').val(currentDateRange.start);
                $('#date-end').val(currentDateRange.end);
                applyDateRange();
            }
        });
        
        // Map sun-facing filter - match Recent Earthquakes card style
        $(document).on('click', '#btn-filter-sun-facing-map', function() {
            const $btn = $(this);
            const isActive = $btn.hasClass('active');
            const $iconOff = $btn.find('.sun-facing-icon-off');
            const $iconOn = $btn.find('.sun-facing-icon-on');
            
            if (isActive) {
                $iconOff.show();
                $iconOn.hide();
                $btn.removeClass('active').removeClass('btn-success').addClass('btn-outline-secondary').css({
                    'background-color': 'transparent',
                    'color': 'var(--text-muted)',
                    'border-color': 'var(--border-color)'
                });
            } else {
                $iconOff.hide();
                $iconOn.show();
                $btn.addClass('active').removeClass('btn-outline-secondary').addClass('btn-success').css({
                    'background-color': '#10b981',
                    'color': '#ffffff',
                    'border-color': '#10b981'
                });
            }
            
            // Reload map with filter applied
            window.loadMapData(true);
        });
        
        // Map date filters - update in realtime when dates change
        $(document).on('change', '#map-date-start, #map-date-end', function() {
            const startDate = $('#map-date-start').val();
            const endDate = $('#map-date-end').val();
            if (startDate && endDate) {
                // Update currentDateRange for consistency
                if (window.currentDateRange) {
                    window.currentDateRange.start = startDate;
                    window.currentDateRange.end = endDate;
                }
                window.loadMapDataWithDates(startDate, endDate);
            }
        });
        
        // Map 3D/globe toggle
        $(document).on('click', '#btn-toggle-map-3d', function() {
            if (typeof window.toggleMap3D === 'function') {
                window.toggleMap3D();
            }
        });
        
        // Initialize map date inputs with current date range
        $('#map-date-start').val(currentDateRange.start);
        $('#map-date-end').val(currentDateRange.end);
        
        // Collapsible cards functionality with lazy loading - use document.on for dynamic cards
        $(document).on('click', '.card-header.collapsible', function(e) {
            if ($(this).hasClass('radio-galaxy-grip')) {
                return;
            }
            // Don't collapse if clicking on buttons, links, or other interactive elements
            // Also check if we're in a drag operation
            // Allow clicking on collapse-arrow icon and header text to collapse
            if ($(e.target).is('button, a, input, select, .btn, .btn-group, .nav-link, .card-width-toggle, #intensity-guide-btn') || 
                $(e.target).closest('button, a, input, select, .btn, .btn-group, .nav-link, .card-width-toggle, #intensity-guide-btn').length ||
                $(this).closest('.card-wrapper').hasClass('sortable-drag')) {
                return;
            }
            
            const $header = $(this);
            const $wrapper = $header.closest('.card-wrapper');
            const $card = $wrapper.find('.card');
            const $body = $card.find('.card-body.collapse');
            const cardId = $wrapper.data('card-id');
            
            // Toggle collapsed class
            $header.toggleClass('collapsed');
            
            // Toggle collapse using Bootstrap's collapse functionality
            if ($header.hasClass('collapsed')) {
                $body.removeClass('show');
            } else {
                $body.addClass('show');
                
                // Lazy load card content if not already loaded
                if (cardId && !cardLoadedState[cardId]) {
                    loadCardContent(cardId, $wrapper);
                } else if (cardId === 'earthquake-map' && window.map) {
                    setTimeout(function() {
                        window.map.invalidateSize();
                    }, 50);
                }
            }
        });
        
        // Card visibility control
        initCardVisibility();
        
        // Card width toggle
        initCardWidthToggle();
        
        // Card drag and drop sorting
        initCardSorting();
        
        // Bar chart type toggle
        $(document).on('change', 'input[name="bar-chart-type"]', function() {
            const chartType = $(this).val();
            if (typeof window.setBarChartType === 'function') {
                window.setBarChartType(chartType);
            }
        });
        
        // Scatter chart type toggle
        $(document).on('change', 'input[name="chart-type"]', function() {
            const chartType = $(this).val();
            if (typeof window.setScatterChartType === 'function') {
                window.setScatterChartType(chartType);
            }
        });
        
        // Heatmap chart type toggle
        $(document).on('change', 'input[name="heatmap-chart-type"]', function() {
            const chartType = $(this).val();
            if (typeof window.setHeatmapChartType === 'function') {
                window.setHeatmapChartType(chartType);
            }
        });
        
        // Handle heatmap info panel collapse toggle
        $(document).on('show.bs.collapse', '#heatmap-info-content', function() {
            $('[data-bs-target="#heatmap-info-content"]').find('.collapse-arrow').removeClass('fa-chevron-down').addClass('fa-chevron-up');
        });
        $(document).on('hide.bs.collapse', '#heatmap-info-content', function() {
            $('[data-bs-target="#heatmap-info-content"]').find('.collapse-arrow').removeClass('fa-chevron-up').addClass('fa-chevron-down');
        });
        
        // Handle scatter chart info panel collapse toggle
        $(document).on('show.bs.collapse', '#scatter-info-content', function() {
            $('[data-bs-target="#scatter-info-content"]').find('.collapse-arrow').removeClass('fa-chevron-down').addClass('fa-chevron-up');
        });
        $(document).on('hide.bs.collapse', '#scatter-info-content', function() {
            $('[data-bs-target="#scatter-info-content"]').find('.collapse-arrow').removeClass('fa-chevron-up').addClass('fa-chevron-down');
        });
    }
    
    function applyHomeLayoutDefaults() {
        const layoutVersion = 4;
        const savedVersion = parseInt(localStorage.getItem('cardLayoutVersion') || '0', 10);
        if (savedVersion >= layoutVersion) {
            return;
        }

        let visibility = {};
        try {
            visibility = JSON.parse(localStorage.getItem('cardVisibility') || '{}') || {};
        } catch (e) {
            visibility = {};
        }
        visibility['radio-galaxy'] = true;
        visibility['constellation-map'] = true;
        visibility['world-atlas'] = true;
        localStorage.setItem('cardVisibility', JSON.stringify(visibility));

        try {
            const savedOrder = JSON.parse(localStorage.getItem('cardOrder') || 'null');
            if (Array.isArray(savedOrder) && savedOrder.length) {
                const order = savedOrder.filter(id => id !== 'sun-daily' && id !== 'radio-galaxy' && id !== 'constellation-map' && id !== 'world-atlas');
                const headlinesAt = order.indexOf('noaa-headlines');
                const sunAt = headlinesAt >= 0 ? headlinesAt + 1 : Math.min(2, order.length);
                order.splice(sunAt, 0, 'sun-daily');
                const sohoAt = order.indexOf('soho-hmi');
                const rgPos = sohoAt >= 0 ? sohoAt + 1 : sunAt + 1;
                order.splice(rgPos, 0, 'radio-galaxy', 'constellation-map', 'world-atlas');
                localStorage.setItem('cardOrder', JSON.stringify(order));
            }
        } catch (e) {
            console.warn('Failed to update the default card order:', e);
        }

        localStorage.setItem('cardLayoutVersion', String(layoutVersion));
    }

    function initCardVisibility() {
        applyHomeLayoutDefaults();
        // Card metadata matching cards-index.php
        const cardMetadata = {
            'summary': {
                icon: 'fa-bullhorn',
                iconClass: 'text-warning',
                title: 'Latest Situation Summary',
                description: 'Overview of current space weather conditions and recent events'
            },
            'noaa-headlines': {
                icon: 'fa-newspaper',
                iconClass: '',
                title: 'NOAA Headline Alerts',
                description: 'Latest featured advisories from SWPC'
            },
            'space-weather-status': {
                icon: 'fa-satellite',
                iconClass: '',
                title: 'Current Space Weather Status',
                description: 'Real-time Kp Index, Solar Wind, Bz Component, and Geomagnetic Storm levels'
            },
            'impact-prediction': {
                icon: 'fa-clock',
                iconClass: '',
                title: 'Next Impact Prediction',
                description: 'Estimated time to next solar impact and location prediction'
            },
            'solar-images': {
                icon: 'fa-images',
                iconClass: '',
                title: 'NOAA SWPC Solar Images & Videos',
                description: 'Live and recent solar images, animations, and videos from NOAA Space Weather Prediction Center with preview and grid views'
            },
            'soho-hmi': {
                icon: 'fa-satellite',
                iconClass: '',
                title: 'SOHO & HMI Images',
                description: 'Latest SOHO and HMI frames, kept until a newer image is published'
            },
            'timeline': {
                icon: 'fa-chart-line',
                iconClass: '',
                title: 'Timeline Comparison',
                description: 'Chronological comparison of solar events and earthquakes'
            },
            'solar-events': {
                icon: 'fa-sun',
                iconClass: '',
                title: 'Recent Solar Events',
                description: 'Flares, CMEs, and other solar activity'
            },
            'earthquakes': {
                icon: 'fa-globe',
                iconClass: '',
                title: 'Recent Earthquakes',
                description: 'Latest earthquake data from USGS'
            },
            'earthquake-map': {
                icon: 'fa-map-marked-alt',
                iconClass: '',
                title: 'Earthquake Map',
                description: 'Interactive map showing earthquake locations'
            },
            'comet-atlas': {
                icon: 'fa-rocket',
                iconClass: '',
                title: 'Comet 3I/Atlas',
                description: 'Interstellar visitor tracking data'
            },
            'visible-comets': {
                icon: 'fa-star',
                iconClass: '',
                title: 'Visible Comets',
                description: 'Currently visible comets in the night sky'
            },
            'scatter-chart': {
                icon: 'fa-chart-line',
                iconClass: '',
                title: 'Solar Activity vs Magnitude',
                description: 'Scatter plot analysis of solar activity correlation'
            },
            'bar-chart': {
                icon: 'fa-chart-bar',
                iconClass: '',
                title: 'Sun-Facing Analysis',
                description: 'Bar chart of sun-facing earthquake analysis'
            },
            'heatmap-chart': {
                icon: 'fa-chart-area',
                iconClass: '',
                title: 'Correlation Heat Map',
                description: 'Heat map showing correlations between solar events and earthquakes'
            },
            'swpc-products': {
                icon: 'fa-play-circle',
                iconClass: '',
                title: 'SWPC Products & Animations',
                description: 'NOAA SWPC animation sequences and products'
            },
            'k-index-chart': {
                icon: 'fa-chart-bar',
                iconClass: '',
                title: 'Planetary K-Index Chart',
                description: 'Bar chart of Estimated Planetary K-index (3-hour data) with storm level indicators'
            },
            'geomagnetic-storm-archive': {
                icon: 'fa-archive',
                iconClass: '',
                title: 'Geomagnetic Storm Archive',
                description: 'Historical record of major geomagnetic storms with KP index, Dst deviations, CME events, and solar wind shock data'
            },
            'schumann-resonance': {
                icon: 'fa-wave-square',
                iconClass: '',
                title: 'Schumann Resonance',
                description: 'Schumann Resonance frequency fluctuations around the 7.83 Hz baseline'
            },
            'weather-integration': {
                icon: 'fa-cloud-sun',
                iconClass: '',
                title: 'Local Weather',
                description: 'Current local weather conditions based on your location'
            },
            'sun-daily': {
                icon: 'fa-sun',
                iconClass: '',
                title: 'The Sun Daily',
                description: 'Daily synoptic video and solar data with date selector'
            },
            'radio-galaxy': {
                icon: 'fa-satellite-dish',
                iconClass: '',
                title: 'Radio Galaxy Explorer',
                description: 'Compare optical and radio observations at the same sky position'
            },
            'constellation-map': {
                icon: 'fa-compass',
                iconClass: '',
                title: 'Sky Chart',
                description: 'Live local night sky with mobile gyro aim, grids, and month/year explorer'
            },
            'world-atlas': {
                icon: 'fa-globe-africa',
                iconClass: '',
                title: 'World Atlas',
                description: '2D & 3D Earth map with countries, cities, flags, rivers, peaks, volcanoes & quiz'
            },
            'sun-perspectives': {
                icon: 'fa-images',
                iconClass: '',
                title: 'Sun Perspectives',
                description: 'Synchronized GIF viewer showing multiple solar instrument perspectives'
            },
            'meteor-showers': {
                icon: 'fa-meteor',
                iconClass: '',
                title: 'Meteor Showers',
                description: 'Major meteor showers with telescope viewing details'
            },
            'space-telescope-live': {
                icon: 'fa-satellite',
                iconClass: '',
                title: 'Live Satellite Eyes',
                description: 'What Hubble and Webb Space Telescopes are observing now'
            },
            'astronomy-toolkit': {
                icon: 'fa-star',
                iconClass: '',
                title: 'Astronomy Toolkit',
                description: 'What planets and comets are visible tonight based on your location'
            },
            'astronomers-telegram': {
                icon: 'fa-satellite',
                iconClass: '',
                title: 'Astronomer\'s Telegram',
                description: 'Latest space news and astronomical discoveries from The Astronomer\'s Telegram'
            },
            'aavso': {
                icon: 'fa-star',
                iconClass: '',
                title: 'AAVSO',
                description: 'Variable-star campaigns, notices, and recent photometry'
            }
        };
        
        // Get all card wrappers with data-card-id
        const cardWrappers = $('.card-wrapper[data-card-id]');
        const cardVisibility = {};
        
        // Load saved visibility state from localStorage
        const savedVisibility = localStorage.getItem('cardVisibility');
        if (savedVisibility) {
            try {
                Object.assign(cardVisibility, JSON.parse(savedVisibility));
            } catch (e) {
                console.warn('Failed to parse saved card visibility:', e);
            }
        }
        
        // Build card visibility list
        const $list = $('#card-visibility-list');
        $list.empty();
        
        let hasVisibleCards = false;
        
        cardWrappers.each(function() {
            const $wrapper = $(this);
            const cardId = $wrapper.data('card-id');
            
            // Get metadata for this card
            const metadata = cardMetadata[cardId] || {
                icon: 'fa-square',
                iconClass: '',
                title: cardId,
                description: 'Card description'
            };
            
            // Default to hidden if not in saved state (changed from visible)
            const isVisible = cardVisibility[cardId] === true;
            cardVisibility[cardId] = isVisible;
            
            if (isVisible) {
                hasVisibleCards = true;
            }
            
            // Create card visibility item with icon, title, description, and toggle (matching Card Index page style)
            const $item = $('<div>').addClass('card-visibility-item');
            
            // Left side: Icon and content
            const $itemLeft = $('<div>').addClass('card-visibility-item-left');
            const $icon = $('<div>').addClass('icon').html(`<i class="fas ${metadata.icon} ${metadata.iconClass}"></i>`);
            const $content = $('<div>').addClass('card-visibility-item-content');
            const $title = $('<h5>').text(metadata.title);
            const $description = $('<div>').addClass('description').text(metadata.description);
            
            $content.append($title).append($description);
            $itemLeft.append($icon).append($content);
            
            // Right side: Toggle switch
            const $toggleWrapper = $('<div>').addClass('card-toggle-wrapper');
            const $toggleSwitch = $('<label>').addClass('card-toggle-switch');
            const $checkbox = $('<input>').attr({
                type: 'checkbox',
                id: 'card-vis-' + cardId,
                checked: isVisible
            });
            const $slider = $('<span>').addClass('card-toggle-slider');
            
            $toggleSwitch.append($checkbox).append($slider);
            $toggleWrapper.append($toggleSwitch);
            
            // Make the label area clickable to toggle the switch
            $itemLeft.on('click', function(e) {
                // Don't trigger if clicking directly on a link or button
                if (!$(e.target).closest('a, button, input, select').length) {
                    $checkbox.prop('checked', !$checkbox.prop('checked')).trigger('change');
                }
            }).css('cursor', 'pointer');
            
            $item.append($itemLeft).append($toggleWrapper);
            $list.append($item);
            
            // Apply visibility - show only if explicitly set to visible
            // Cards are hidden by default in CSS, so we only need to add 'visible' class
            if (isVisible) {
                $wrapper.addClass('visible');
            } else {
                $wrapper.removeClass('visible');
            }
            
            // Handle checkbox change
            $checkbox.on('change', function() {
                const visible = $(this).is(':checked');
                cardVisibility[cardId] = visible;
                
                if (visible) {
                    $wrapper.addClass('visible').removeClass('hidden');
                } else {
                    $wrapper.removeClass('visible').addClass('hidden');
                }
                
                // Save to localStorage
                localStorage.setItem('cardVisibility', JSON.stringify(cardVisibility));
                
                // Update panel visibility based on whether any cards are visible
                updatePanelVisibility();
            });
        });
        
        // Show panel by default if no cards are visible
        const $panel = $('#card-visibility-panel');
        if (!hasVisibleCards) {
            $panel.show();
        }
        
        // Function to update panel visibility
        function updatePanelVisibility() {
            let anyVisible = false;
            cardWrappers.each(function() {
                const $wrapper = $(this);
                if ($wrapper.hasClass('visible')) {
                    anyVisible = true;
                    return false; // break
                }
            });
            
            // Show panel when no cards are visible
            if (!anyVisible) {
                $panel.slideDown(200);
            }
        }
        
        // Toggle panel visibility
        $('#btn-toggle-cards').on('click', function() {
            $panel.slideToggle(200);
        });
        
        $('#btn-close-card-visibility').on('click', function() {
            $panel.slideUp(200);
        });
    }
    
    function initCardWidthToggle() {
        // Load saved widths from localStorage
        const savedWidths = localStorage.getItem('cardWidths');
        const cardWidths = savedWidths ? JSON.parse(savedWidths) : {};
        
        // Apply saved widths
        $('.card-wrapper').each(function() {
            const $wrapper = $(this);
            const cardId = $wrapper.data('card-id');
            const savedWidth = cardWidths[cardId];
            
            if (savedWidth) {
                updateCardWidth($wrapper, savedWidth);
            }
        });
        
        // Handle width toggle button clicks
        $(document).on('click', '.card-width-toggle', function(e) {
            e.stopPropagation();
            
            const $wrapper = $(this).closest('.card-wrapper');
            const cardId = $wrapper.data('card-id');
            const currentWidth = $wrapper.data('card-width') || 'col-md-6';
            
            // Cycle through widths: col-md-6 -> col-md-4 -> col-12 -> col-md-6
            let newWidth;
            if (currentWidth === 'col-md-6') {
                newWidth = 'col-md-4';
            } else if (currentWidth === 'col-md-4') {
                newWidth = 'col-12';
            } else {
                newWidth = 'col-md-6';
            }
            
            updateCardWidth($wrapper, newWidth);
            
            // Save to localStorage
            cardWidths[cardId] = newWidth;
            localStorage.setItem('cardWidths', JSON.stringify(cardWidths));
        });
    }
    
    function updateCardWidth($wrapper, width) {
        // Remove all width classes (but keep col-12 for mobile)
        $wrapper.removeClass('col-md-4 col-md-6');
        
        // Always keep col-12 for mobile, add desktop width
        if (width === 'col-12') {
            $wrapper.removeClass('col-md-4 col-md-6');
        } else {
            $wrapper.removeClass('col-md-4 col-md-6').addClass(width);
        }
        
        $wrapper.data('card-width', width);
    }
    
    function initCardSorting() {
        const container = document.getElementById('cards-container');
        if (!container) return;
        
        // Load saved order from localStorage
        const savedOrder = localStorage.getItem('cardOrder');
        if (savedOrder) {
            try {
                const order = JSON.parse(savedOrder);
                const $container = $('#cards-container');
                const $wrappers = $container.children('.card-wrapper');
                
                // Reorder based on saved order
                order.forEach(cardId => {
                    const $wrapper = $wrappers.filter(`[data-card-id="${cardId}"]`);
                    if ($wrapper.length) {
                        $container.append($wrapper);
                    }
                });
            } catch (e) {
                console.warn('Failed to parse saved card order:', e);
            }
        }
        
        // Initialize SortableJS
        new Sortable(container, {
            handle: '.card-header.collapsible',
            filter: '.card-width-toggle, .collapse-arrow, button, a, input, select, .btn-group, .nav-link',
            preventOnFilter: false,
            animation: 150,
            ghostClass: 'sortable-ghost',
            dragClass: 'sortable-drag',
            onStart: function(evt) {
                // Prevent collapse when dragging
                evt.item.style.cursor = 'grabbing';
            },
            onEnd: function(evt) {
                evt.item.style.cursor = '';
                
                // Save new order to localStorage
                const $wrappers = $('#cards-container').children('.card-wrapper');
                const order = [];
                $wrappers.each(function() {
                    order.push($(this).data('card-id'));
                });
                localStorage.setItem('cardOrder', JSON.stringify(order));
            }
        });
    }
    
    function applyDateRange() {
        currentDateRange.start = $('#date-start').val();
        currentDateRange.end = $('#date-end').val();
        loadAllData();
    }
    
    function setupAutoRefresh() {
        // Earthquakes - every minute
        setInterval(() => {
            window.loadEarthquakes(false);
        }, config.refreshIntervals.earthquakes);
        
        // Space weather - every minute
        setInterval(() => {
            window.loadSolarEvents(false);
        }, config.refreshIntervals.spaceWeather);
        
        // Map - every minute (only if map exists)
        if (document.getElementById('map')) {
            setInterval(() => {
                window.loadMapData(false);
            }, config.refreshIntervals.earthquakes);
        }
        
        // Status - every 30 seconds
        if (typeof window.loadCurrentStatus === 'function') {
            setInterval(() => {
                window.loadCurrentStatus();
            }, config.refreshIntervals.status);
        }
        
        if (typeof window.loadSolarImages === 'function') {
            setInterval(() => {
                window.loadSolarImages();
            }, config.refreshIntervals.solarImages);
        }

        if (summaryRefreshTimer) {
            clearInterval(summaryRefreshTimer);
        }
        summaryRefreshTimer = setInterval(() => {
            window.loadSummary(window.currentSummaryMode, {
                skipModeUpdate: true,
                suppressLoadingState: true,
            });
        }, config.refreshIntervals.summary);

        setInterval(() => {
            loadSwpcHeadlines(false);
        }, config.refreshIntervals.solarImages);
    }
    
    // Data Loading Functions
    function loadAllData() {
        window.loadEarthquakes(true);
        window.loadSolarEvents(true);
        loadMapData(true);
        if (typeof window.loadCurrentStatus === 'function') {
            window.loadCurrentStatus();
        }
        if (typeof window.loadSolarImages === 'function') {
            window.loadSolarImages();
        }
        loadSwpcImages();
        loadSwpcHeadlines(true);
        if (typeof window.loadAstronomersTelegram === 'function') {
            window.loadAstronomersTelegram(true);
        }
        if (typeof updateCharts === 'function') {
            updateCharts();
        }
        window.loadSummary(window.currentSummaryMode, { skipModeUpdate: true });
        
        setTimeout(function() {
            if (typeof window.calculateCountdown === 'function') {
                window.calculateCountdown();
            }
        }, 1500);
    }
    
    // Initialize card-specific features (called from card-view.php)
    window.initCardSpecificFeatures = function(cardId) {
        if (cardId === 'space-weather-status') {
            // Load status immediately and set up auto-refresh every 5 minutes
            if (typeof loadCurrentStatus === 'function') {
                window.loadCurrentStatus();
                // Set up auto-refresh every 5 minutes (300000 ms)
                if (window.spaceWeatherRefreshInterval) {
                    clearInterval(window.spaceWeatherRefreshInterval);
                }
                window.spaceWeatherRefreshInterval = setInterval(function() {
                    window.loadCurrentStatus();
                }, 300000);
            }
        }
    };
    
    // Expose loadCardContent globally for card-view.php
    window.loadCardContent = function(cardId, $wrapper) {
        loadCardContentInternal(cardId, $wrapper);
    };
    
    function loadCardContent(cardId, $wrapper) {
        loadCardContentInternal(cardId, $wrapper);
    }
    
    function loadCardContentInternal(cardId, $wrapper) {
        // Check if already loaded or currently loading
        if (cardLoadedState[cardId] === true || cardLoadedState[cardId] === 'loading') {
            return;
        }
        
        // Mark as loading
        cardLoadedState[cardId] = 'loading';
        
        switch(cardId) {
            case 'summary':
            case 'space-weather-status':
                // Already loaded on init, just mark as loaded
                cardLoadedState[cardId] = true;
                break;
                
            case 'noaa-headlines':
                // Load headlines when expanded
                loadSwpcHeadlines(false);
                cardLoadedState[cardId] = true;
                break;
                
            case 'astronomers-telegram':
                // Load Astronomer's Telegram articles when expanded
                if (typeof window.loadAstronomersTelegram === 'function') {
                    window.loadAstronomersTelegram(false);
                }
                cardLoadedState[cardId] = true;
                break;

            case 'aavso':
                if (typeof window.loadAavso === 'function') {
                    window.loadAavso();
                }
                cardLoadedState[cardId] = true;
                break;
                
            case 'solar-images':
                // Load solar images and SWPC images when expanded
                window.loadSolarImages();
                loadSwpcImages();
                cardLoadedState[cardId] = true;
                break;
                
            case 'soho-hmi':
                // Load SOHO and HMI images when expanded
                if (typeof window.loadSohoHmiImages === 'function') {
                    window.loadSohoHmiImages();
                }
                cardLoadedState[cardId] = true;
                break;
                
            case 'solar-events':
                // Ensure currentDateRange is set, then load solar events when expanded
                if (!window.currentDateRange || !window.currentDateRange.start) {
                    const now = new Date();
                    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                    window.currentDateRange = {
                        start: sevenDaysAgo.toISOString().split('T')[0],
                        end: now.toISOString().split('T')[0]  // Just the date - API will normalize to 23:59:59
                    };
                }
                window.loadSolarEvents(true);
                cardLoadedState[cardId] = true;
                break;
                
            case 'earthquakes':
                // Load earthquakes when expanded
                window.loadEarthquakes(false);
                cardLoadedState[cardId] = true;
                break;
                
            case 'earthquake-map':
                // Initialize map if not already done, then load data
                if (typeof window.initMap === 'function' && (!window.map || !document.getElementById('map')?.hasChildNodes())) {
                    // Check if map container exists and is visible
                    const mapContainer = document.getElementById('map');
                    if (mapContainer) {
                        // Initialize map
                        window.initMap();
                        // Wait a bit for map to initialize, then load data and invalidate size
                        setTimeout(function() {
                            if (window.map) {
                                window.map.invalidateSize();
                                window.loadMapData(false);
                            }
                        }, 200);
                    }
                } else if (window.map) {
                    // Map already initialized, just load data and invalidate size
                    setTimeout(function() {
                        window.map.invalidateSize();
                        window.loadMapData(false);
                    }, 100);
                }
                cardLoadedState[cardId] = true;
                break;
                
            case 'swpc-images':
                // Load SWPC images when expanded
                loadSwpcImages();
                cardLoadedState[cardId] = true;
                break;
                
            case 'comet-atlas':
                // Load comet data when expanded
                loadCometData();
                cardLoadedState[cardId] = true;
                break;
                
            case 'visible-comets':
                // Load only visible comets when expanded - force refresh to get real-time data
                if (typeof window.loadVisibleComets === 'function') {
                    window.loadVisibleComets(true); // Force refresh from COBS API
                } else {
                    loadCometData();
                }
                cardLoadedState[cardId] = true;
                break;
                
            case 'impact-prediction':
                // Recalculate countdown when expanded
                setTimeout(function() {
                    window.calculateCountdown();
                }, 100);
                cardLoadedState[cardId] = true;
                break;
                
            case 'timeline':
            case 'scatter-chart':
            case 'bar-chart':
            case 'heatmap-chart':
                // Load and update charts when expanded
                setTimeout(function() {
                    // Set initial date range to 24 hours for timeline card
                    if (cardId === 'timeline') {
                        const end = new Date();
                        const start = new Date(end.getTime() - 24 * 60 * 60 * 1000); // 24 hours
                        currentDateRange.start = start.toISOString().split('T')[0];
                        currentDateRange.end = end.toISOString().split('T')[0];
                        $('#date-start').val(currentDateRange.start);
                        $('#date-end').val(currentDateRange.end);
                        
                        // Ensure 24h button is active
                        $('#timeline-mode-buttons button[data-hours="24"]').addClass('active');
                        $('#timeline-mode-buttons button').not('[data-hours="24"]').removeClass('active');
                    }
                    window.updateCharts();
                    // Initialize glossary tooltips for timeline card description
                    if (cardId === 'timeline' && typeof window.highlightGlossaryTerms === 'function') {
                        setTimeout(function() {
                            window.highlightGlossaryTerms();
                            // Reinitialize tooltips
                            if (typeof window.initializeTooltips === 'function') {
                                window.initializeTooltips();
                            } else {
                                $('[data-bs-toggle="tooltip"]').tooltip();
                            }
                        }, 200);
                    }
                }, 100);
                cardLoadedState[cardId] = true;
                break;
                
            case 'swpc-products':
                // Load SWPC products when expanded
                window.loadSwpcProducts();
                // Mark as loaded after AJAX completes (handled in loadSwpcProducts)
                break;
                
            case 'k-index-chart':
                // Load K-index chart when expanded
                if (typeof window.loadKIndexChart === 'function') {
                    window.loadKIndexChart();
                }
                cardLoadedState[cardId] = true;
                break;
                
            case 'schumann-resonance':
                // Load Schumann Resonance chart when expanded
                if (typeof window.loadSchumannResonance === 'function') {
                    window.loadSchumannResonance();
                }
                cardLoadedState[cardId] = true;
                break;
                
            case 'weather-integration':
                // Load weather data when expanded
                if (typeof window.loadWeather === 'function') {
                    window.loadWeather();
                }
                cardLoadedState[cardId] = true;
                break;
                
            default:
                // Mark as loaded for unknown cards
                cardLoadedState[cardId] = true;
                break;
        }
    }

    // Summary functions moved to components/summary.js
    // Use window.initSummaryControls, window.loadSummary, window.setSummaryMode, etc.

    function parseUtcToDate(value) {
        if (!value) return null;
        let isoString = value;
        if (typeof isoString !== 'string') {
            return null;
        }
        isoString = isoString.trim();
        if (!isoString) {
            return null;
        }
        if (!isoString.includes('T')) {
            isoString = isoString.replace(' ', 'T');
        }
        if (!/[zZ]$/.test(isoString)) {
            isoString += 'Z';
        }
        const date = new Date(isoString);
        return Number.isNaN(date.getTime()) ? null : date;
    }

    function formatSummaryTimestamp(utcString) {
        const date = parseUtcToDate(utcString);
        if (!date) {
            return null;
        }
        const localText = date.toLocaleString();
        const diffMs = Date.now() - date.getTime();
        const diffMinutes = diffMs / 60000;

        let relative = '';
        if (!Number.isFinite(diffMinutes)) {
            relative = '';
        } else {
            const absMinutes = Math.abs(diffMinutes);
            if (absMinutes < 1) {
                relative = 'just now';
            } else if (absMinutes < 60) {
                relative = `${Math.round(absMinutes)} min ${diffMinutes >= 0 ? 'ago' : 'from now'}`;
            } else if (absMinutes < 60 * 24) {
                relative = `${Math.round(absMinutes / 60)} hr ${diffMinutes >= 0 ? 'ago' : 'from now'}`;
            } else {
                relative = `${Math.round(absMinutes / (60 * 24))} day${absMinutes >= 2 * 60 * 24 ? 's' : ''} ${diffMinutes >= 0 ? 'ago' : 'from now'}`;
            }
        }

        return relative ? `${localText} (${relative})` : localText;
    }

    // NOAA Headlines functions moved to components/noaa-headlines.js
    // Use window.loadSwpcHeadlines, window.renderSwpcHeadlines
    
    // Comet functions moved to components/comets.js
    // Use window.loadCometData, window.renderCometAtlas, window.renderVisibleComets
    
    function loadEarthquakes(showLoading = false) {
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
    }
    
    // Solar Events functions moved to components/solar-events.js
    // Use window.loadSolarEvents, window.renderSolarEventsTable, etc.
    
    // Map Functions moved to components/map.js
    // Use window.loadMapData, window.loadMapDataWithDates, window.initMap, window.updateMap
    
    // Status Functions moved to components/status.js
    // Use window.loadCurrentStatus, window.updateCurrentStatus, window.openStormLevelsModal
    
    // Solar Images functions moved to components/solar-images.js
    // Use window.loadSolarImages, window.renderSolarImages, window.renderSOHOGIFs
    
    // renderSOHOGIFs moved to components/solar-images.js
    // Use window.renderSOHOGIFs
    
    // GIF slowdown is now handled via CSS animation class 'soho-gif-slow'
    // The slowGifPlayback function has been removed as we use CSS animations instead
    
    // SWPC Images Functions moved to components/swpc-images.js
    // Use window.loadSwpcImages, window.renderSwpcImageSidebar, etc.
    
    // SWPC Products/Animations Functions moved to components/swpc-products.js
    // Use window.loadSwpcProducts, window.renderSwpcProducts, window.toggleAnimation
    
    function refreshSwpcImages() {
        const $btn = $('#btn-refresh-swpc-images');
        const $icon = $btn.find('i');
        const originalHtml = $btn.html();
        
        $btn.prop('disabled', true);
        $icon.addClass('fa-spin');
        
        $.ajax({
            url: 'api/refresh_swpc_images.php',
            method: 'GET',
            dataType: 'json',
            timeout: 120000,
            success: function(response) {
                $btn.prop('disabled', false);
                $icon.removeClass('fa-spin');
                
                if (response.success) {
                    // Reload images after refresh
                    setTimeout(() => {
                        loadSwpcImages();
                    }, 2000);
                    
                    // Show success message
                    const alert = $('<div class="alert alert-success alert-dismissible fade show position-fixed top-0 start-50 translate-middle-x mt-3" style="z-index: 9999;"><i class="fas fa-check-circle me-2"></i>SWPC images refreshed successfully!<button type="button" class="btn-close" data-bs-dismiss="alert"></button></div>');
                    $('body').append(alert);
                    setTimeout(() => alert.fadeOut(() => alert.remove()), 5000);
                } else {
                    const alert = $('<div class="alert alert-warning alert-dismissible fade show position-fixed top-0 start-50 translate-middle-x mt-3" style="z-index: 9999;"><i class="fas fa-exclamation-triangle me-2"></i>Refresh completed with warnings.<button type="button" class="btn-close" data-bs-dismiss="alert"></button></div>');
                    $('body').append(alert);
                    setTimeout(() => alert.fadeOut(() => alert.remove()), 5000);
                }
            },
            error: function() {
                $btn.prop('disabled', false);
                $icon.removeClass('fa-spin');
                
                const alert = $('<div class="alert alert-danger alert-dismissible fade show position-fixed top-0 start-50 translate-middle-x mt-3" style="z-index: 9999;"><i class="fas fa-times-circle me-2"></i>Failed to refresh SWPC images.<button type="button" class="btn-close" data-bs-dismiss="alert"></button></div>');
                $('body').append(alert);
                setTimeout(() => alert.fadeOut(() => alert.remove()), 5000);
            }
        });
    }
    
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
    
    // Table Rendering
    function renderEarthquakesTable(data, solarEventsData = {}) {
        if (!data || data.length === 0) {
            $('#earthquakes-table').html('<div class="p-3 text-center text-muted">No earthquake data available</div>');
            return;
        }
        
        // Check sun-facing filter
        const sunFacingOnly = $('#toggle-sun-facing-earthquakes').is(':checked');
        let filteredData = data;
        if (sunFacingOnly) {
            filteredData = data.filter(eq => eq.sun_facing_daylight === 1 || eq.sun_facing_subsolar === 1);
        }
        
        if (filteredData.length === 0) {
            $('#earthquakes-table').html('<div class="p-3 text-center text-muted">No ' + (sunFacingOnly ? 'sun-facing ' : '') + 'earthquake data available</div>');
            return;
        }
        
        // Detect entry/exit pairs
        const entryExitPairs = detectEntryExitPairs(filteredData);
        
        // Match earthquakes with flares/CMEs
        const solarEvents = solarEventsData.solar_events || [];
        const matchedFlares = matchEarthquakesWithFlares(filteredData, solarEvents);
        
        let html = '<table class="table table-hover table-sm">';
        html += '<thead><tr>';
        html += '<th>Time</th><th>Magnitude</th><th>Location</th><th>Depth</th><th>Type</th><th>Sun-Facing</th><th>Flare</th>';
        html += '</tr></thead><tbody>';
        
        filteredData.forEach((eq, index) => {
            const colorClass = window.getEarthquakeColorClass ? window.getEarthquakeColorClass(eq.magnitude) : '';
            const eventDate = eq.event_time ? new Date(eq.event_time) : null;
            const time = eventDate && !isNaN(eventDate.getTime()) ? eventDate.toLocaleString() : 'Invalid Date';
            const sunFacing = eq.sun_facing_daylight ? 
                '<span class="badge bg-success" title="Sun-facing (daylight)"><i class="fas fa-sun"></i></span>' : 
                '<span class="badge bg-secondary" title="Not sun-facing"><i class="fas fa-moon"></i></span>';
            
            const depth = eq.depth != null && !isNaN(eq.depth) ? parseFloat(eq.depth).toFixed(1) + ' km' : 'N/A';
            const magnitude = eq.magnitude != null && !isNaN(eq.magnitude) ? parseFloat(eq.magnitude).toFixed(1) : 'N/A';
            
            // Check if this earthquake is part of an entry/exit pair
            const eqId = eq.id || eq.usgs_event_id;
            const pairInfo = entryExitPairs[eqId];
            let typeBadge = '';
            if (pairInfo) {
                if (pairInfo.type === 'entry') {
                    typeBadge = '<span class="badge bg-primary" title="Entry Point - Solar impact entry">ENTRY</span>';
                } else {
                    typeBadge = '<span class="badge bg-info" title="Exit Point - Solar impact exit">EXIT</span>';
                }
            }
            
            // Get matched flare
            const matchedFlare = matchedFlares[eqId] || null;
            let flareBadge = '';
            if (matchedFlare && matchedFlare.intensity) {
                const intensity = matchedFlare.intensity;
                const colorClass = window.getSolarEventColorClass ? window.getSolarEventColorClass(intensity) : '';
                const badgeClass = colorClass === 'table-danger' ? 'danger' : 
                                   colorClass === 'table-warning' ? 'warning' : 
                                   colorClass === 'table-info' ? 'info' : 'secondary';
                const flareDataAttr = escapeHtml(JSON.stringify(matchedFlare));
                flareBadge = `<span class="badge bg-${badgeClass} clickable-flare-badge" data-flare-data='${flareDataAttr}' style="cursor: pointer;" title="Click to view flare details">${intensity}</span>`;
            }
            
            // Location cell with tooltip only on location
            const locationText = escapeHtml(eq.place || 'Unknown');
            const locationCell = `<td class="text-truncate location-cell" style="max-width: 200px;" data-bs-toggle="tooltip" data-bs-placement="top" title="${locationText}">${locationText}</td>`;
            
            html += `<tr class="${colorClass}" data-earthquake-id="${eqId}">`;
            html += `<td>${time}</td>`;
            html += `<td><strong>${magnitude}</strong></td>`;
            html += locationCell;
            html += `<td>${depth}</td>`;
            html += `<td>${typeBadge}</td>`;
            html += `<td>${sunFacing}</td>`;
            html += `<td>${flareBadge}</td>`;
            html += '</tr>';
        });
        
        html += '</tbody></table>';
        $('#earthquakes-table').html(html);
        
        // Reinitialize tooltips for location cells only
        if (typeof window.initializeTooltips === 'function') {
            window.initializeTooltips();
        } else {
            $('.location-cell[data-bs-toggle="tooltip"]').tooltip();
        }
        
        // Handle flare badge clicks
        $('.clickable-flare-badge').off('click.flareBadge').on('click.flareBadge', function(e) {
            e.preventDefault();
            e.stopPropagation();
            let flareData = null;
            
            // Try to get data from attribute (since it's stored as JSON string)
            const dataAttr = $(this).attr('data-flare-data');
            if (dataAttr) {
                try {
                    flareData = JSON.parse(dataAttr);
                } catch (err) {
                    console.error('Error parsing flare data from attribute:', err);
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
                console.error('openFlareDetailsModal function not found');
            } else {
                console.error('No flare data found on badge');
            }
        });
        
        // Re-highlight glossary terms
        setTimeout(() => highlightGlossaryTerms(), 100);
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
    
    // Helper function to calculate impact times - make it global
    window.calculateImpactTimes = function(eventTime, windSpeed) {
        if (!eventTime) return { light: null, plasma: null };
        
        const eventDate = new Date(eventTime);
        if (isNaN(eventDate.getTime())) return { light: null, plasma: null };
        
        // Light/radiation impact: derived from speed of light (≈8.3 minutes for 1 AU)
        const lightImpactTime = new Date(eventDate.getTime() + (LIGHT_TRAVEL_TIME_MINUTES * 60 * 1000));
        
        // Plasma/CME impact: depends on CME speed; clamp to physically plausible range
        const defaultCmeSpeed = 500; // km/s typical CME transit speed
        const parsedSpeed = windSpeed && !isNaN(windSpeed) && windSpeed > 0 ? windSpeed : defaultCmeSpeed;
        const effectiveSpeed = Math.min(Math.max(parsedSpeed, MIN_CME_SPEED_KM_S), MAX_CME_SPEED_KM_S);
        const travelTimeSeconds = ASTRONOMICAL_UNIT_KM / effectiveSpeed;
        const plasmaImpactTime = new Date(eventDate.getTime() + (travelTimeSeconds * 1000));
        const travelTimeHours = travelTimeSeconds / 3600;
        
        const sepEstimates = {};
        [10, 100].forEach(energy => {
            const travelHours = estimateSepTravelTimeHours(energy);
            if (travelHours && isFinite(travelHours) && travelHours > 0) {
                sepEstimates[String(energy)] = {
                    energy: energy,
                    travelTimeHours: travelHours,
                    impactTime: new Date(eventDate.getTime() + (travelHours * 3600 * 1000))
                };
            }
        });
        
        return {
            light: lightImpactTime,
            plasma: plasmaImpactTime,
            travelTimeHours: travelTimeHours,
            sep: sepEstimates
        };
    };
    
    // Helper function to get preferred solar image URL (prefers cached local files)
    function getPreferredSolarImageUrl(image) {
        if (!image) return null;

        let metadata = {};
        if (image.metadata) {
            try {
                metadata = JSON.parse(image.metadata);
            } catch (err) {
                metadata = {};
            }
        }

        if (image.resolved_image_url && (image.local_exists || /^https?:\/\//i.test(image.resolved_image_url))) {
            return image.resolved_image_url;
        }

        if (image.local_exists && image.local_path) {
            const normalized = image.local_path.startsWith('/')
                ? image.local_path
                : '/' + image.local_path.replace(/^\/+/, '');
            return normalized;
        }

        if (metadata.local_image_path) {
            const normalizedMeta = metadata.local_image_path.startsWith('/')
                ? metadata.local_image_path
                : '/' + metadata.local_image_path.replace(/^\/+/, '');
            return normalizedMeta;
        }

        if (metadata.image_url) {
            return String(metadata.image_url).trim();
        }

        if (image.image_url) {
            return String(image.image_url).trim();
        }

        if (metadata.url_full) {
            return String(metadata.url_full).trim();
        }

        if (metadata.original_url) {
            return String(metadata.original_url).trim();
        }

        if (metadata.url_small) {
            return String(metadata.url_small).trim();
        }

        if (metadata.preview_url) {
            return String(metadata.preview_url).trim();
        }

        return null;
    }
    window.getPreferredSolarImageUrl = getPreferredSolarImageUrl;

    // scheduleSolarEventsReload moved to components/solar-events.js
    // Use window.scheduleSolarEventsReload

    // Helper function to format impact time - make it global
    window.formatImpactTime = function(impactTime, isPast) {
        if (!impactTime || isNaN(impactTime.getTime())) return '-';
        
        const now = new Date();
        const diff = impactTime - now; // Positive = future, Negative = past
        const diffMs = Math.abs(diff);
        const diffHours = diffMs / (1000 * 60 * 60);
        const diffDays = diffMs / (1000 * 60 * 60 * 24);
        const diffMinutes = diffMs / (1000 * 60);
        
        let timeStr = impactTime.toLocaleString();
        
        // Determine if it's past or future based on actual diff
        const actuallyPast = diff < 0;
        const timePrefix = actuallyPast ? '' : 'in ';
        const timeSuffix = actuallyPast ? ' ago' : '';
        
        if (diffDays >= 1) {
            timeStr += ` (${timePrefix}${diffDays.toFixed(1)} ${diffDays >= 2 ? 'days' : 'day'}${timeSuffix})`;
        } else if (diffHours >= 1) {
            timeStr += ` (${timePrefix}${diffHours.toFixed(1)} ${diffHours >= 2 ? 'hours' : 'hour'}${timeSuffix})`;
        } else {
            timeStr += ` (${timePrefix}${diffMinutes.toFixed(0)} min${timeSuffix})`;
        }
        
        return timeStr;
    };
    
    // Helper function to generate Helioviewer URL for a specific time
    function generateHelioviewerURL(timestamp, channel = '171') {
        if (!timestamp) return null;
        
        const date = new Date(timestamp);
        if (isNaN(date.getTime())) return null;
        
        // Format: YYYY-MM-DDTHH:MM:SSZ
        const isoString = date.toISOString();
        // Helioviewer API endpoint for AIA images
        // Using Helioviewer web interface with time parameter
        const dateStr = isoString.split('T')[0].replace(/-/g, '/');
        const timeStr = isoString.split('T')[1].split('.')[0];
        
        // Generate Helioviewer web URL (can be embedded)
        return `https://helioviewer.org/?action=play&startTime=${encodeURIComponent(isoString)}&endTime=${encodeURIComponent(isoString)}&imageScale=2&observatory=SDO&instrument=AIA&detector=AIA&measurement=${channel}`;
    }
    window.generateHelioviewerURL = generateHelioviewerURL;
    
    // generateCruiserURL moved to components/solar-events.js
    // Use window.generateCruiserURL
    
    // renderSolarEventsTable moved to components/solar-events.js
    // Use window.renderSolarEventsTable
    // (Large function - ~662 lines removed)
    
    // renderSolarImages moved to components/solar-images.js
    // Use window.renderSolarImages
    
    
    
    // Display prominent probability card
    // displayProbabilityCard and displayProbabilityFormula moved to components/impact-prediction.js
    // These are internal functions, not exposed to window
    
    // Open Flare Details Modal
    function openFlareDetailsModal(flareData, skipFetch = false) {
        flareData = flareData || {};
        $('#flareDetailsModal').data('current-flare', flareData);
        displayFlareDetailsModal(flareData);
        $('#flareDetailsModal').modal('show');

        const hasImages = flareData.images && flareData.images.length > 0;
        if (skipFetch || hasImages || flareData._skipFetch) {
            return;
        }

        const peakTime = flareData.peak_time || flareData.start_time || flareData.max_time || flareData.begin_time;
        $.ajax({
            url: 'api/get_flare_details.php',
            method: 'GET',
            data: {
                id: flareData.id,
                intensity: flareData.intensity || flareData.class,
                peak_time: peakTime
            },
            dataType: 'json'
        }).done(function(response) {
            if (response && response.success && response.data) {
                const merged = Object.assign({}, flareData, response.data);
                $('#flareDetailsModal').data('current-flare', merged);
                displayFlareDetailsModal(merged);
            } else {
                $('#flare-images-grid').html('<p class="text-muted text-center p-4">No images available for this event.</p>');
            }
        }).fail(function() {
            $('#flare-images-grid').html('<p class="text-muted text-center p-4">No images available for this event.</p>');
        });
    }
    
    // Expose openFlareDetailsModal globally
    window.openFlareDetailsModal = openFlareDetailsModal;
    
    // Process flare images for slideshow (must be accessible from displayFlareDetailsModal)
    function processFlareImages(images, peakTime = null) {
        // Helper function to escape HTML
        const escapeHtml = (text) => {
            if (text === null || text === undefined) return '';
            const div = document.createElement('div');
            div.textContent = text;
            return div.innerHTML;
        };
        
        if (!images || images.length === 0) {
            $('#flare-images-grid').html('<p class="text-muted text-center p-4">No images available for this event.</p>');
            return;
        }
        
        // Get peak time from stored flare data if not provided
        if (!peakTime) {
            const flareData = $('#flare-images-grid').data('flare-data');
            peakTime = flareData?.peak_time || flareData?.start_time;
        }
        
        // Sort images by timestamp proximity to peak time (if peak time is available)
        // Don't filter by time window - show all images like the earthquake modal
        const flareFileUrl = (img) => {
            const candidates = [img && img.resolved_image_url, img && img.image_url];
            for (let i = 0; i < candidates.length; i++) {
                const url = candidates[i];
                if (!url || !/^https?:\/\//i.test(url)) continue;
                if (/helioviewer\.org\/\?/i.test(url)) continue;
                if (/\.(jpe?g|png|gif|webp)(\?|$)/i.test(url) || /downloadScreenshot/i.test(url)) return url;
            }
            return '';
        };

        let filteredImages = images.filter(img => flareFileUrl(img));
        
        if (peakTime && filteredImages.length > 0) {
            const peakTimeMs = new Date(peakTime).getTime();
            
            // Sort by proximity to peak time (closest first)
            filteredImages.sort((a, b) => {
                const aTime = new Date(a.timestamp).getTime();
                const bTime = new Date(b.timestamp).getTime();
                const aDiff = Math.abs(aTime - peakTimeMs);
                const bDiff = Math.abs(bTime - peakTimeMs);
                return aDiff - bDiff; // Closest to peak time first
            });
        }
        
        // Store all images for gallery
        $('#flare-images-grid').data('all-images', filteredImages);
        
        if (filteredImages.length > 0) {
            let html = '<div class="solar-event-image-grid">';
            filteredImages.forEach((img, idx) => {
                const imgUrl = flareFileUrl(img);
                if (imgUrl) {
                    const cleanUrl = escapeHtml(imgUrl);
                    const channel = img.channel || img.wavelength || '';
                    const channelLabel = channel === 'magnetogram' ? 'HMI Magnetogram' :
                                        channel === 'lasco' ? 'LASCO C3' :
                                        channel && /^\d+$/.test(channel) ? channel + ' Å' :
                                        img.image_type || img.source || 'Solar Image';
                    html += `<button type="button" class="solar-event-modal-thumb">`;
                    html += `<img src="${cleanUrl}" alt="${escapeHtml(channelLabel)}" class="flare-solar-image" data-image-url="${cleanUrl}" data-image-title="${escapeHtml(channelLabel)}" data-image-index="${idx}">`;
                    const when = img.timestamp ? String(img.timestamp).substring(5, 16) : '';
                    html += `<span>${escapeHtml(String(channelLabel).replace(/_/g, ' '))}${when ? ' ' + escapeHtml(when) : ''}</span>`;
                    html += `</button>`;
                }
            });
            html += '</div>';
            
            $('#flare-images-grid').html(html);
            
            // Attach click handlers for images to open in zoomable lightbox gallery
            $('#flare-images-grid .flare-solar-image').off('click.lightbox').on('click.lightbox', function(e) {
                e.preventDefault();
                e.stopPropagation();
                const clickedIndex = parseInt($(this).attr('data-image-index')) || 0;
                const imgUrl = $(this).attr('data-image-url');
                const imgTitle = $(this).attr('data-image-title') || 'Solar Image';
                
                // Get all images for gallery
                const allImages = $('#flare-images-grid').data('all-images') || filteredImages;
                
                // Prepare gallery images
                const galleryImages = allImages.map((img, idx) => {
                    const url = flareFileUrl(img);
                    const channel = img.channel || img.wavelength || '';
                    const channelLabel = channel === 'magnetogram' ? 'HMI Magnetogram' : 
                                        channel === 'lasco' ? 'LASCO C3' : 
                                        channel && /^\d+$/.test(channel) ? channel + ' Å' : 
                                        img.image_type || img.source || 'Solar Image';
                    return {
                        image_url: url,
                        url: url,
                        image_type: channelLabel,
                        title: channelLabel,
                        channel: channel,
                        timestamp: img.timestamp
                    };
                }).filter(img => img.url);
                
                // Find the clicked image in the gallery array
                const startIndex = galleryImages.findIndex(img => img.url === imgUrl);
                const reorderedGallery = startIndex >= 0 ? galleryImages.slice(startIndex).concat(galleryImages.slice(0, startIndex)) : galleryImages;
                
                if (imgUrl) {
                    if (typeof window.openImageViewerWithGallery === 'function' && reorderedGallery.length > 0) {
                        window.openImageViewerWithGallery(imgUrl, imgTitle, reorderedGallery);
                    } else if (typeof window.openLightbox === 'function') {
                        window.openLightbox(e, 'image', imgUrl, imgTitle);
                    } else {
                        console.error('Image viewer function not available', { imgUrl, openImageViewerWithGallery: typeof window.openImageViewerWithGallery, openLightbox: typeof window.openLightbox });
                    }
                }
            });
        } else {
            $('#flare-images-grid').html('<p class="text-muted text-center p-4">No images available for this event.</p>');
        }
    }
    
    // Display Flare Details in Modal
    function displayFlareDetailsModal(flareData) {
        let intensity = flareData.intensity || flareData.class || 'Unknown';
        let peakTime = flareData.peak_time || flareData.max_time || flareData.start_time || flareData.begin_time;
        const location = flareData.location || 'Unknown';
        let description = flareData.description || '';
        
        // Escape HTML to prevent XSS
        const escapeHtml = (text) => {
            if (!text) return '';
            const div = document.createElement('div');
            div.textContent = text;
            return div.innerHTML;
        };
        
        // Normalize timestamp to UTC Date object for comparison
        const normalizeTimestamp = (timestamp) => {
            if (!timestamp) return null;
            try {
                const date = new Date(timestamp);
                // Return ISO string for comparison (normalized to UTC)
                return date.toISOString();
            } catch (e) {
                return null;
            }
        };
        
        // Format timestamp for display
        const formatTimestamp = (timestamp) => {
            if (!timestamp) return 'Unknown';
            try {
                const date = new Date(timestamp);
                // Ensure we're working with UTC properly
                const utc = date.toISOString().replace('T', ' ').substring(0, 19) + ' UTC';
                const local = date.toLocaleString();
                return `${utc}<br><small class="text-muted" style="font-size: 0.875rem;">${local} local</small>`;
            } catch (e) {
                return escapeHtml(String(timestamp));
            }
        };
        
        // Parse JSON description if it exists
        let parsedDescription = '';
        let descriptionHtml = '';
        let jsonMaxTime = null;
        
        if (description) {
            // Try to parse as JSON
            try {
                // Check if it looks like JSON (starts with { or [)
                const trimmed = description.trim();
                if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || 
                    (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
                    const parsed = JSON.parse(description);
                    
                    // Extract flare details from JSON - use JSON as authoritative source
                    const flareClass = parsed.class || parsed.flare_class;
                    if (flareClass) {
                        intensity = flareClass; // Use class from JSON if available
                    }
                    
                    // If JSON has max_time, use it as the authoritative peak time
                    jsonMaxTime = parsed.max_time || parsed.peak_time;
                    if (jsonMaxTime) {
                        peakTime = jsonMaxTime; // Use JSON max_time as authoritative source
                    }
                    
                    const beginTime = parsed.begin_time || parsed.start_time;
                    const endTime = parsed.end_time;
                    const maxFlux = parsed.max_flux;
                    const activeRegion = parsed.active_region || parsed.ar || location;
                    
                    // Build formatted description
                    descriptionHtml = '<div class="flare-details-parsed">';
                    
                    if (beginTime) {
                        descriptionHtml += `<div class="mb-2"><strong style="color: var(--text-muted);">Begin Time:</strong> <span style="color: var(--text-primary);">${formatTimestamp(beginTime)}</span></div>`;
                    }
                    
                    // Only show Max Time separately if it's different from Peak Time (which now uses JSON max_time)
                    // Since we're using jsonMaxTime as peakTime, we don't need to show it again
                    
                    if (endTime) {
                        descriptionHtml += `<div class="mb-2"><strong style="color: var(--text-muted);">End Time:</strong> <span style="color: var(--text-primary);">${formatTimestamp(endTime)}</span></div>`;
                    }
                    
                    if (maxFlux !== null && maxFlux !== undefined) {
                        const fluxValue = typeof maxFlux === 'number' ? maxFlux.toExponential(2) : maxFlux;
                        descriptionHtml += `<div class="mb-2"><strong style="color: var(--text-muted);">Max Flux:</strong> <span style="color: var(--text-primary);">${escapeHtml(String(fluxValue))} W/m²</span></div>`;
                    }
                    
                    if (activeRegion && activeRegion !== location) {
                        descriptionHtml += `<div class="mb-2"><strong style="color: var(--text-muted);">Active Region:</strong> <span style="color: var(--text-primary);">${escapeHtml(String(activeRegion))}</span></div>`;
                    }
                    
                    descriptionHtml += '</div>';
                } else {
                    // Not JSON, display as plain text
                    descriptionHtml = `<span style="color: var(--text-primary);">${escapeHtml(description)}</span>`;
                }
            } catch (e) {
                // Failed to parse as JSON, display as plain text
                descriptionHtml = `<span style="color: var(--text-primary);">${escapeHtml(description)}</span>`;
            }
        }
        
        let html = `
            <div class="row">
                <div class="col-md-6">
                    <div class="card h-100">
                        <div class="card-header">
                            <h6 class="mb-0" style="color: var(--text-primary);">Flare Information</h6>
                        </div>
                        <div class="card-body" style="color: var(--text-primary);">
                            <div class="mb-3">
                                <strong style="color: var(--text-muted);">Class:</strong> <span class="badge bg-danger">${escapeHtml(intensity)}</span>
                            </div>
                            <div class="mb-3">
                                <strong style="color: var(--text-muted);">Peak Time:</strong> <span style="color: var(--text-primary);">${formatTimestamp(peakTime)}</span>
                            </div>
                            <div class="mb-3">
                                <strong style="color: var(--text-muted);">Location:</strong> <span style="color: var(--text-primary);">${escapeHtml(location)}</span>
                            </div>
                            ${descriptionHtml ? `<div class="mb-3"><strong style="color: var(--text-muted);">Details:</strong><br>${descriptionHtml}</div>` : ''}
                        </div>
                    </div>
                </div>
                <div class="col-md-6">
                    <div class="card h-100">
                        <div class="card-header" style="background-color: var(--bg-header); border-bottom: 2px solid var(--border-color);">
                            <h6 class="mb-0" style="color: var(--text-primary);"><i class="fas fa-images me-2"></i>Solar Images</h6>
                        </div>
                        <div class="card-body" style="max-height: 70vh; overflow-y: auto; background-color: var(--bg-card); color: var(--text-primary);">
                            <div id="flare-images-grid">
                                <div class="text-center p-4">
                                    <div class="spinner-border text-primary" role="status"></div>
                                    <p class="mt-2 mb-0 text-muted">Loading images...</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        $('#flareDetailsModalContent').html(html);
        
        // Store flare data for image grid
        $('#flare-images-grid').data('flare-data', flareData);
        
        // Load solar images for the flare peak time
        // The images should already be in flareData.images from the API response
        if (flareData.images && flareData.images.length > 0) {
            processFlareImages(flareData.images, peakTime);
        }
    }
    
    // Load and display solar images for flare (grid layout)
    function loadFlareImagesSlideshow(peakTime, flareData) {
        // Clear any existing interval (legacy cleanup)
        const existingInterval = $('#flare-images-slideshow').data('slideshow-interval');
        if (existingInterval) {
            clearInterval(existingInterval);
        }
        
        const startTime = new Date(new Date(peakTime).getTime() - 2 * 60 * 60 * 1000).toISOString();
        const endTime = new Date(new Date(peakTime).getTime() + 2 * 60 * 60 * 1000).toISOString();
        
        // Use get_flare_details API which should return images (and fetch in real-time if needed)
        const flareId = flareData?.id || $('#flareDetailsModal').data('current-flare')?.id;
        const intensity = flareData?.intensity || null;
        
        $.ajax({
            url: 'api/get_flare_details.php',
            method: 'GET',
            data: {
                id: flareId || null,
                intensity: intensity || null,
                peak_time: peakTime
            },
            dataType: 'json',
            success: function(response) {
                let images = [];
                
                if (response.success && response.data && response.data.images && response.data.images.length > 0) {
                    images = response.data.images;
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
                                images = eventsResponse.solar_images;
                                processFlareImages(images);
                            } else {
                                $('#flare-images-grid').html('<p class="text-muted text-center p-4">No images available for this time period.</p>');
                            }
                        },
                        error: function() {
                            $('#flare-images-grid').html('<p class="text-muted text-center p-4">Error loading images.</p>');
                        }
                    });
                    return;
                }
                
                processFlareImages(images);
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
                            processFlareImages(eventsResponse.solar_images);
                        } else {
                            $('#flare-images-grid').html('<p class="text-muted text-center p-4">No images available for this time period.</p>');
                        }
                    },
                    error: function() {
                        $('#flare-images-grid').html('<p class="text-muted text-center p-4">Error loading images.</p>');
                    }
                });
            }
        });
    }
    
    // Render slideshow image
    function renderFlareSlideshow(images, index) {
        if (!images || images.length === 0 || index >= images.length) return;
        
        const img = images[index];
        const imgUrl = img.resolved_image_url || img.image_url;
        let channel = img.channel || img.wavelength || 'Unknown';
        
        // Format channel label based on image type
        let channelLabel = channel;
        if (img.image_type && img.image_type.includes('magnetogram')) {
            channelLabel = 'HMI Magnetogram';
        } else if (img.image_type && (img.image_type.includes('lasco') || channel === 'lasco')) {
            channelLabel = 'LASCO C3';
        } else if (channel && /^\d+$/.test(channel)) {
            channelLabel = channel + ' Å';
        }
        
        // Update stored index
        $('#flare-images-slideshow').data('slideshow-index', index);
        
        // Clear any existing content but keep the navigation buttons
        const $container = $('#flare-images-slideshow');
        const $prevBtn = $('#flare-slideshow-prev');
        const $nextBtn = $('#flare-slideshow-next');
        
        // Remove existing image content but keep buttons
        $container.find('img, div:not(#flare-slideshow-prev):not(#flare-slideshow-next)').not('.spinner-border, .loader-text').remove();
        
        const html = `
            <img src="${imgUrl}" alt="Solar Image ${channelLabel}" style="width: 100%; height: 100%; object-fit: contain; display: block; position: absolute; top: 0; left: 0;" onerror="this.onerror=null; this.src='data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'400\' height=\'300\'%3E%3Ctext x=\'50%25\' y=\'50%25\' text-anchor=\'middle\' fill=\'%23fff\'%3EImage not available%3C/text%3E%3C/svg%3E';">
            <div style="position: absolute; bottom: 0; left: 0; right: 0; background: rgba(0,0,0,0.7); color: white; padding: 8px; text-align: center; font-size: 0.85rem; z-index: 10;">
                ${channelLabel} • ${index + 1}/${images.length}
            </div>
        `;
        
        $container.append(html);
    }
    
    // loadFlareCardImages and processFlareCardImages moved to components/impact-prediction.js
    // Use window.loadFlareCardImages
    
    // Get color class for earthquake magnitude
    // Get color class for earthquake magnitude - make it global
    window.getEarthquakeColorClass = function(magnitude) {
        if (!magnitude || isNaN(magnitude)) return '';
        const mag = parseFloat(magnitude);
        if (mag >= 6.0) return 'table-danger'; // Red - Major earthquake
        if (mag >= 5.0) return 'table-warning'; // Orange/Yellow - Moderate
        if (mag >= 3.0) return 'table-info'; // Light blue - Minor
        return ''; // Green/default - Very minor
    };
    
    // Get color class for solar event intensity - make it global
    window.getSolarEventColorClass = function(intensity, kp) {
        if (intensity) {
            // Solar flare classification: X > M > C > B > A
            const flareClass = intensity.charAt(0).toUpperCase();
            const flareValue = parseFloat(intensity.substring(1)) || 0;
            
            if (flareClass === 'X' || (flareClass === 'M' && flareValue >= 5)) {
                return 'table-danger'; // Red - Major flare
            }
            if (flareClass === 'M' || (flareClass === 'C' && flareValue >= 5)) {
                return 'table-warning'; // Orange - Moderate flare
            }
            if (flareClass === 'C') {
                return 'table-info'; // Light blue - Minor flare
            }
        }
        
        // Use Kp index for space weather
        if (kp != null && !isNaN(kp)) {
            const kpValue = parseFloat(kp);
            if (kpValue >= 5) return 'table-danger'; // Red - Geomagnetic storm
            if (kpValue >= 4) return 'table-warning'; // Orange - Active
            if (kpValue >= 3) return 'table-info'; // Light blue - Unsettled
        }
        
        return ''; // Default
    };
    
    function getRowColorClass(value, index) {
        // Legacy function - kept for compatibility but should use specific functions above
        if (value >= 7) return 'row-color-high';
        if (value >= 5) return 'row-color-medium';
        if (value >= 3) return 'row-color-low';
        const colors = ['row-color-1', 'row-color-2', 'row-color-3', 'row-color-4', 'row-color-5'];
        return colors[index % colors.length];
    }
    
    // Map Functions
    // initMap and updateMap moved to components/map.js
    // Use window.initMap, window.updateMap
    
    
    // Chart Functions moved to components/charts.js
    // Use window.initCharts, window.updateCharts, window.updateTimelineChart, etc.
    
    
    // Countdown Functions
    // Impact prediction functions moved to components/impact-prediction.js
    // Use window.startCountdown, window.updateCountdownDisplay, etc.
    
    // DEPRECATED - moved to components/impact-prediction.js
    function updateCountdownDisplay_DEPRECATED() {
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
    }
    
    // Calculate subsolar point (location on Earth directly facing the sun)
    function calculateSubsolarPoint(datetime) {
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
    }
    
    function getJulianDay(date) {
        const time = date.getTime();
        return (time / 86400000) + 2440587.5;
    }
    
    function formatLocation(lat, lon) {
        const latDir = lat >= 0 ? 'N' : 'S';
        const lonDir = lon >= 0 ? 'E' : 'W';
        return `${Math.abs(lat).toFixed(2)}°${latDir}, ${Math.abs(lon).toFixed(2)}°${lonDir}`;
    }
    
    function getLocationName(lat, lon) {
        // Approximate location names based on coordinates
        // This is a simplified version - you could enhance this with reverse geocoding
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
            // Find earthquakes that occurred after similar flares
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
    
    // Reverse geocoding using OpenStreetMap Nominatim API
    async function reverseGeocode(lat, lon) {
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
                // Build location name from address components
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
    }
    
    // Initialize location map
    function initLocationMap(lat, lon, locationName) {
        // Destroy existing map if it exists
        if (locationMap) {
            locationMap.remove();
            locationMap = null;
            locationMarker = null;
        }
        
        // Check if map container exists
        const mapContainer = document.getElementById('location-mini-map');
        if (!mapContainer) {
            console.warn('Map container not found');
            return;
        }
        
        // Create new map
        locationMap = L.map('location-mini-map').setView([lat, lon], 3);
        
        // Add OpenStreetMap tiles
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors',
            maxZoom: 18
        }).addTo(locationMap);
        
        // Add marker
        locationMarker = L.marker([lat, lon]).addTo(locationMap);
        
        // Add popup with location info (avoid duplicate coordinates)
        const coords = formatLocation(lat, lon);
        let popupContent = `<strong>Sun-Facing Location</strong><br>`;
        
        if (locationName && !locationName.includes(coords)) {
            // Location name doesn't include coordinates, show both
            popupContent += `${locationName}<br><small>${coords}</small>`;
        } else if (locationName) {
            // Location name already includes coordinates
            popupContent += locationName;
        } else {
            // No location name, just show coordinates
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
    }
    
    // fetchSolarImageAtTime moved to components/solar-events.js
    // Use window.fetchSolarImageAtTime
    
    // Load solar image
    function loadSolarImage(timestamp, imageUrl, imageMeta = null) {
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
                window.openLightbox(null, 'image', imgUrl, 'Solar Flare Image');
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
            window.currentFlareImage = null;
            return;
        }
        
        // Handle JP2 images (need conversion)
        if (typeof imageUrl === 'object' && imageUrl.format === 'jp2') {
            setMetadata(null);
            // JP2 image - try to fetch and convert using canvas
            // For now, show placeholder with link to Helioviewer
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
                // Direct base64 image from our API
                $img.attr('src', imageUrl);
                $img.attr('alt', 'Solar Flare Image');
                $img.data('image-url', imageUrl);
                $img.css('cursor', 'pointer');
                window.currentFlareImage = imageUrl;
                
                // Attach click handler to open in modal
                $img.off('click').on('click', function() {
                    const url = $(this).data('image-url') || $(this).attr('src');
                    openImageModal(url);
                });
                
                // Set up error handler
                $img.off('error').on('error', function() {
                    console.warn('Image failed to load');
                    // Fallback to Helioviewer link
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
                    console.log('Solar image loaded successfully');
                });
                
                $img.attr('src', imageUrl);
                $img.attr('alt', 'Solar Flare Image');
                $img.data('image-url', imageUrl);
                $img.css('cursor', 'pointer');
                window.currentFlareImage = imageUrl;
                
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
                window.currentFlareImage = null;
            }
        }
    }
    
    // calculateCountdown and predictNextEvent moved to components/impact-prediction.js
    // Use window.calculateCountdown() instead
    // All prediction logic is now in impact-prediction.js component
    
    // Status Updates
    function updateStatus(elementId, status) {
        const $el = $('#' + elementId);
        $el.removeClass('active updating error');
        
        if (status === 'active') {
            $el.addClass('active').attr('title', 'Last updated: ' + new Date().toLocaleTimeString());
        } else if (status === 'updating') {
            $el.addClass('updating');
        } else if (status === 'error') {
            $el.addClass('error');
        }
    }
    
    // Update last update time
    $('#last-update').text(new Date().toLocaleString());
    
    // Glossary Functions
    // Glossary functions moved to components/glossary.js
    // Use window.loadGlossary, window.loadGlossaryModal, window.renderGlossaryModal,
    // window.filterGlossary, window.highlightGlossaryTerms, window.attachGlossaryTooltip

    // buildSolarEventFiltersMarkup, attachSolarEventFilterHandlers, getActiveSolarEventTypes,
    // scoreSolarEventImage, pickBestEventImage moved to components/solar-events.js
    // Use window functions from the component
});

// Global functions for lightbox
let lightboxImages = [];
let lightboxCurrentIndex = 0;
// allSolarImages moved to components/solar-images.js (exposed via window.allSolarImages)
// eventsNeedingImages is now managed by solar-events component

const GIF_PROXY_ENDPOINT = 'api/proxy_solar_image.php';
const GIF_SPEED_SLIDER = {
    min: 0.25,
    max: 2.5,
    step: 0.05
};

function stripQueryAndHash(url) {
    if (!url) return '';
    return url.split('#')[0].split('?')[0];
}

function isAbsoluteUrl(url) {
    return /^https?:\/\//i.test(url || '');
}

function shouldProxyGifSource(url) {
    if (!url) return false;
    const normalized = stripQueryAndHash(url).toLowerCase();
    if (!normalized.endsWith('.gif')) return false;
    if (url.includes(GIF_PROXY_ENDPOINT)) return false;
    // Don't proxy local URLs (relative paths or same origin)
    if (url.startsWith('/') || (!url.includes('://') && !url.startsWith('http'))) {
        return false;
    }
    if (!isAbsoluteUrl(url)) return false;
    try {
        const origin = window.location && window.location.origin ? window.location.origin : '';
        if (origin && url.startsWith(origin)) {
            return false;
        }
    } catch (err) {
        // Ignore origin detection issues and fallback to proxy
    }
    return true;
}

function buildGifProxyUrl(url) {
    if (!url) return url;
    try {
        const base = new URL(window.location.href);
        const proxyUrl = new URL(GIF_PROXY_ENDPOINT, base);
        proxyUrl.searchParams.set('url', url);
        return proxyUrl.toString();
    } catch (err) {
        try {
            const proxyUrl = new URL(GIF_PROXY_ENDPOINT, document.baseURI || '/');
            proxyUrl.searchParams.set('url', url);
            return proxyUrl.toString();
        } catch (fallbackErr) {
            const prefix = GIF_PROXY_ENDPOINT.startsWith('/') ? '' : './';
            return `${prefix}${GIF_PROXY_ENDPOINT}?url=${encodeURIComponent(url)}`;
        }
    }
}

function prepareLightboxImageSource(url) {
    const sanitized = (url || '').trim();
    if (!sanitized) {
        return {
            displayUrl: sanitized,
            originalUrl: sanitized,
            isGif: false
        };
    }
    const shouldProxy = shouldProxyGifSource(sanitized);
    const displayUrl = shouldProxy ? buildGifProxyUrl(sanitized) : sanitized;
    const base = stripQueryAndHash(sanitized).toLowerCase();
    const isGif = base.endsWith('.gif');
    return {
        displayUrl,
        originalUrl: sanitized,
        isGif
    };
}

function applyGifMetadata($img, preparedSource) {
    if (!$img || !$img.length || !preparedSource) return;
    if (preparedSource.originalUrl) {
        $img.attr('data-original-gif-url', preparedSource.originalUrl);
    } else {
        $img.removeAttr('data-original-gif-url');
    }
    if (preparedSource.displayUrl) {
        $img.attr('data-display-gif-url', preparedSource.displayUrl);
    } else {
        $img.removeAttr('data-display-gif-url');
    }
    if (preparedSource.isGif) {
        $img.attr('data-is-gif', 'true');
    } else {
        $img.removeAttr('data-is-gif');
    }
}

function showLightboxLoader(message) {
    const $loader = $('#lightbox-loader');
    if (!$loader.length) {
        return;
    }
    if (message) {
        $loader.find('.loader-text').text(message);
    }
    $loader.addClass('show');
}

function hideLightboxLoader() {
    $('#lightbox-loader').removeClass('show');
}

// Global function for lightbox - ensure it's accessible

// Global function for lightbox - ensure it's accessible
window.openLightbox = function(event, type, imageUrl, title) {
    if (event && event.stopPropagation) {
        event.stopPropagation();
    }
    
    // Clean up imageUrl
    if (imageUrl) {
        imageUrl = String(imageUrl).trim();
        // Remove any HTML tags
        imageUrl = imageUrl.replace(/<[^>]*>/g, '');
        // Extract URL from src="..." if present
        const srcMatch = imageUrl.match(/src=["']([^"']+)["']/i);
        if (srcMatch) {
            imageUrl = srcMatch[1];
        }
        // Remove any trailing quotes or HTML attributes
        imageUrl = imageUrl.split('"')[0].split("'")[0].split('>')[0].split('<')[0].trim();
    }
    
    if (!imageUrl) {
        console.warn('No image URL provided to openLightbox');
        return;
    }
    
    showLightboxLoader('Loading image…');
    
    // Destroy existing viewer
    if (lightboxViewer) {
        lightboxViewer.destroy();
        lightboxViewer = null;
    }
    
    if (type === 'flare' && window.currentFlareImage) {
        const preparedFlare = prepareLightboxImageSource(window.currentFlareImage);
        const $lightboxImg = $('#lightbox-image');
        $lightboxImg.attr('src', preparedFlare.displayUrl);
        applyGifMetadata($lightboxImg, preparedFlare);
        $lightboxImg.off('.loader').on('load.loader error.loader', () => hideLightboxLoader());
        $('#lightboxTitle').text('Solar Flare Image');
        $('#lightbox-slider').hide();
        $('#lightboxModal').modal('show');
        setTimeout(() => {
            initLightboxZoom();
            if (preparedFlare.isGif) {
                setTimeout(() => {
                    if (lightboxViewer && (lightboxViewer.viewer || lightboxViewer)) {
                        const viewerInstance = lightboxViewer.viewer || lightboxViewer;
                        addGifSpeedControls(viewerInstance, preparedFlare.displayUrl, preparedFlare.originalUrl);
                    }
                }, 400);
            }
        }, 300);
    } else if ((type === 'soho' || type === 'image') && imageUrl) {
        const preparedImage = prepareLightboxImageSource(imageUrl);
        const $lightboxImg = $('#lightbox-image');
        $lightboxImg.attr('src', preparedImage.displayUrl);
        applyGifMetadata($lightboxImg, preparedImage);
        $lightboxImg.off('.loader').on('load.loader error.loader', () => hideLightboxLoader());
        $('#lightboxTitle').text(title || 'Solar Image');
        $('#lightbox-slider').hide();
        $('#lightboxModal').modal('show');
        setTimeout(() => {
            initLightboxZoom();
            if (preparedImage.isGif) {
                setTimeout(() => {
                    if (lightboxViewer && (lightboxViewer.viewer || lightboxViewer)) {
                        const viewerInstance = lightboxViewer.viewer || lightboxViewer;
                        addGifSpeedControls(viewerInstance, preparedImage.displayUrl, preparedImage.originalUrl);
                    }
                }, 400);
            }
        }, 300);
    } else {
        hideLightboxLoader();
    }
};

// Initialize viewer.js for smooth image zooming
let lightboxViewer = null;

// Function to open image with gallery support
window.openImageViewerWithGallery = function(imageUrl, title, allImages) {
    // Clean up imageUrl
    if (imageUrl) {
        imageUrl = String(imageUrl).trim();
        // Remove any HTML tags
        imageUrl = imageUrl.replace(/<[^>]*>/g, '');
        // Extract URL from src="..." if present
        const srcMatch = imageUrl.match(/src=["']([^"']+)["']/i);
        if (srcMatch) {
            imageUrl = srcMatch[1];
        }
        // Remove any trailing quotes or HTML attributes
        imageUrl = imageUrl.split('"')[0].split("'")[0].split('>')[0].split('<')[0].trim();
    }
    
    if (!imageUrl) {
        console.warn('No image URL provided to openImageViewerWithGallery');
        return;
    }
    
    const preparedSelected = prepareLightboxImageSource(imageUrl);
    const selectedDisplayUrl = preparedSelected.displayUrl;
    const selectedOriginalUrl = preparedSelected.originalUrl;
    const normalizedSelectedDisplay = (selectedDisplayUrl || '').toLowerCase().replace(/\/$/, '');
    const normalizedSelectedOriginal = (selectedOriginalUrl || '').toLowerCase().replace(/\/$/, '');
    
    // Build gallery array from all images
    const galleryImages = [];
    let currentIndex = 0;
    const seenUrls = new Set(); // Track URLs to prevent duplicates
    
    allImages.forEach(img => {
        let url = getPreferredSolarImageUrl(img) || '';
        let imgTitle = img.image_type || 'Image';
        let smallUrl = url;
        
        if (img.source === 'soho_gif' && img.metadata) {
            try {
                const metadata = JSON.parse(img.metadata);
                imgTitle = metadata.name || imgTitle;
            } catch(e) {
                // Use default
            }
        }
        
        // Normalize URL for comparison (remove trailing slashes, etc.)
        if (!url) {
            url = smallUrl;
        }
        if (!url) {
            return;
        }

        const preparedMain = prepareLightboxImageSource(url);
        const preparedSmall = smallUrl ? prepareLightboxImageSource(smallUrl) : null;
        const normalizedOriginal = (preparedMain.originalUrl || '').toLowerCase().replace(/\/$/, '');
        const normalizedDisplay = (preparedMain.displayUrl || '').toLowerCase().replace(/\/$/, '');
        const normalizedSmallDisplay = preparedSmall ? (preparedSmall.displayUrl || '').toLowerCase().replace(/\/$/, '') : normalizedDisplay;
        const normalizedSmallOriginal = preparedSmall ? (preparedSmall.originalUrl || '').toLowerCase().replace(/\/$/, '') : normalizedOriginal;
        
        // Skip if we've already seen this URL (check full, display, and thumbnails)
        if (
            (normalizedOriginal && seenUrls.has(normalizedOriginal)) ||
            (normalizedDisplay && seenUrls.has(normalizedDisplay)) ||
            (normalizedSmallDisplay && seenUrls.has(normalizedSmallDisplay)) ||
            (normalizedSmallOriginal && seenUrls.has(normalizedSmallOriginal))
        ) {
            return;
        }
        
        if (preparedMain.displayUrl) {
            [normalizedOriginal, normalizedDisplay, normalizedSmallDisplay, normalizedSmallOriginal]
                .filter(Boolean)
                .forEach(val => seenUrls.add(val));
            
            galleryImages.push({
                url: preparedMain.displayUrl,
                displayUrl: preparedMain.displayUrl,
                title: imgTitle,
                smallUrl: preparedSmall ? preparedSmall.displayUrl : (smallUrl || preparedMain.displayUrl),
                originalUrl: preparedMain.originalUrl,
                originalSmallUrl: preparedSmall ? preparedSmall.originalUrl : (smallUrl || preparedMain.originalUrl),
                isGif: preparedMain.isGif
            });
            
            const matchesSelected =
                (normalizedOriginal && (normalizedOriginal === normalizedSelectedOriginal || normalizedOriginal === normalizedSelectedDisplay)) ||
                (normalizedDisplay && (normalizedDisplay === normalizedSelectedOriginal || normalizedDisplay === normalizedSelectedDisplay)) ||
                (normalizedSmallDisplay && (normalizedSmallDisplay === normalizedSelectedDisplay || normalizedSmallDisplay === normalizedSelectedOriginal)) ||
                (normalizedSmallOriginal && (normalizedSmallOriginal === normalizedSelectedOriginal || normalizedSmallOriginal === normalizedSelectedDisplay));
            
            if (matchesSelected) {
                currentIndex = galleryImages.length - 1;
            }
        }
    });
    
    // If no gallery images found, just use the single image
    if (galleryImages.length === 0) {
        galleryImages.push({ url: imageUrl, title: title || 'Image' });
        currentIndex = 0;
    }
    
    // Destroy existing viewer if it exists
    if (lightboxViewer) {
        try {
            lightboxViewer.destroy();
        } catch(e) {
            // Ignore errors if viewer is already destroyed
        }
        lightboxViewer = null;
    }
    
    // Create container for gallery images
    const $galleryContainer = $('#viewer-gallery-container');
    if ($galleryContainer.length === 0) {
        $('<div>').attr('id', 'viewer-gallery-container').css('display', 'none').appendTo('body');
    }
    $('#viewer-gallery-container').empty();
    
    // Create image elements for gallery
    galleryImages.forEach((img, index) => {
        const displaySrc = img.displayUrl || img.url;
        const $img = $('<img>')
            .attr('src', displaySrc)
            .attr('data-index', index)
            .attr('alt', img.title)
            .css('display', 'none');
        applyGifMetadata($img, {
            displayUrl: displaySrc,
            originalUrl: img.originalUrl || displaySrc,
            isGif: !!img.isGif
        });
        $('#viewer-gallery-container').append($img);
    });
    
    // Wait for images to load, then initialize viewer
    const $images = $('#viewer-gallery-container img');
    let loadedCount = 0;
    const totalImages = $images.length;
    
    const initViewer = function() {
        // Initialize Viewer.js with gallery
        lightboxViewer = new Viewer($('#viewer-gallery-container')[0], {
            inline: false,
            backdrop: true, // Enable backdrop
            viewed: function(e) {
                fitLightboxViewer(this.viewer);
                const index = e.detail.index;
                if (galleryImages[index]) {
                    // Update Viewer.js title element directly
                    setTimeout(() => {
                        const titleEl = document.querySelector('.viewer-title');
                        if (titleEl) {
                            titleEl.textContent = galleryImages[index].title;
                        }
                    }, 100);
                    
                    // Update backdrop darkness
                    const backdrop = document.querySelector('.viewer-backdrop');
                    if (backdrop) {
                        backdrop.style.backgroundColor = 'rgba(0, 0, 0, 0.95)';
                    }
                    
                    // Remove GIF controls if switching away from GIF
                    const currentUrl = galleryImages[index]?.url || '';
                    const isGif = currentUrl.toLowerCase().endsWith('.gif');
                    if (!isGif) {
                        // Clean up any existing GIF controls
                        $('.gif-speed-controls').each(function() {
                            const cleanup = $(this).data('cleanup');
                            if (cleanup && typeof cleanup === 'function') {
                                cleanup();
                            }
                        });
                        $('.gif-speed-controls').remove();
                        $('#gif-canvas-wrapper').remove();
                    }
                }
            },
            ready: function() {
                // Make backdrop darker
                const backdrop = document.querySelector('.viewer-backdrop');
                if (backdrop) {
                    backdrop.style.backgroundColor = 'rgba(0, 0, 0, 0.95)';
                }
                
                // View the current image
                if (currentIndex >= 0 && currentIndex < galleryImages.length) {
                    this.viewer.view(currentIndex);
                    
                    // Update title for initial image
                    const titleEl = document.querySelector('.viewer-title');
                    if (titleEl && galleryImages[currentIndex]) {
                        titleEl.textContent = galleryImages[currentIndex].title;
                    }
                }
                
                // Add GIF speed controls if current image is a GIF
                const currentImage = galleryImages[currentIndex] || {};
                const currentDisplayUrl = currentImage.displayUrl || currentImage.url || selectedDisplayUrl || imageUrl;
                const currentOriginalUrl = currentImage.originalUrl || currentDisplayUrl || selectedOriginalUrl || imageUrl;
                const isGif = currentImage.isGif || stripQueryAndHash(currentOriginalUrl).toLowerCase().endsWith('.gif');
                if (isGif) {
                    setTimeout(() => addGifSpeedControls(lightboxViewer.viewer, currentDisplayUrl, currentOriginalUrl), 300);
                }
            },
            navbar: true,
            toolbar: {
                zoomIn: true,
                zoomOut: true,
                oneToOne: true,
                reset: true,
                rotateLeft: true,
                rotateRight: true,
                flipHorizontal: true,
                flipVertical: true,
                prev: galleryImages.length > 1,
                next: galleryImages.length > 1,
                play: false
            },
            title: function(image) {
                const index = $(image).data('index');
                if (galleryImages[index]) {
                    return galleryImages[index].title;
                }
                return 'Solar Image';
            },
            movable: true,
            zoomable: true,
            rotatable: true,
            scalable: true,
            transition: false // Disable zoom/pop animation when switching images
        });
        
        // Show the viewer
        lightboxViewer.show();
        
        // View the current image is handled in the ready callback above
        // No need to call it again here as it may cause errors if viewer isn't ready yet
        
        // Listen for image changes to add/remove GIF controls
        // Wait for viewer to be ready before accessing viewer.element
        setTimeout(() => {
            if (lightboxViewer && lightboxViewer.viewer && lightboxViewer.viewer.element) {
                $(lightboxViewer.viewer.element).on('viewed', function(e) {
                    const index = e.detail.index;
                    const currentImage = galleryImages[index] || {};
                    const currentDisplayUrl = currentImage.displayUrl || currentImage.url || '';
                    const currentOriginalUrl = currentImage.originalUrl || currentDisplayUrl;
                    const isGif = currentImage.isGif || stripQueryAndHash(currentOriginalUrl).toLowerCase().endsWith('.gif');
                    
                    // Update backdrop darkness
                    const backdrop = document.querySelector('.viewer-backdrop');
                    if (backdrop) {
                        backdrop.style.backgroundColor = 'rgba(0, 0, 0, 0.95)';
                    }
                    
                    // Always remove existing controls first
                    $('.gif-speed-controls').remove();
                    // Clean up any existing GIF canvas
                    $('#gif-canvas-wrapper').remove();
                    
                    // Add controls if it's a GIF
                    if (isGif) {
                        setTimeout(() => addGifSpeedControls(lightboxViewer.viewer, currentDisplayUrl, currentOriginalUrl), 300);
                    }
                });
                
                // Clean up when viewer is closed
                $(lightboxViewer.viewer.element).on('hidden', function() {
                    // Clean up GIF controls
                    $('.gif-speed-controls').each(function() {
                        const cleanup = $(this).data('cleanup');
                        if (cleanup && typeof cleanup === 'function') {
                            cleanup();
                        }
                    });
                    $('.gif-speed-controls').remove();
                    $('#gif-canvas-wrapper').remove();
                    
                    if (lightboxViewer) {
                        try {
                            lightboxViewer.destroy();
                        } catch(e) {
                            // Ignore errors
                        }
                        lightboxViewer = null;
                    }
                });
            }
        }, 200);
    };
    
    // Load images
    if (totalImages === 0) {
        initViewer();
    } else {
        $images.each(function() {
            const $img = $(this);
            if ($img[0].complete && $img[0].naturalWidth > 0) {
                loadedCount++;
                if (loadedCount === totalImages) {
                    initViewer();
                }
            } else {
                $img.one('load', function() {
                    loadedCount++;
                    if (loadedCount === totalImages) {
                        initViewer();
                    }
                }).one('error', function() {
                    loadedCount++;
                    if (loadedCount === totalImages) {
                        initViewer();
                    }
                });
            }
        });
        
        // Fallback timeout
        setTimeout(() => {
            if (!lightboxViewer) {
                initViewer();
            }
        }, 3000);
    }
}

// Function to open image directly with Viewer.js zoom capabilities
window.openImageViewer = function(imageUrl, title) {
    // Clean up imageUrl
    if (imageUrl) {
        imageUrl = String(imageUrl).trim();
        // Remove any HTML tags
        imageUrl = imageUrl.replace(/<[^>]*>/g, '');
        // Extract URL from src="..." if present
        const srcMatch = imageUrl.match(/src=["']([^"']+)["']/i);
        if (srcMatch) {
            imageUrl = srcMatch[1];
        }
        // Remove any trailing quotes or HTML attributes
        imageUrl = imageUrl.split('"')[0].split("'")[0].split('>')[0].split('<')[0].trim();
    }
    
    showLightboxLoader('Loading image…');
    
    if (!imageUrl) {
        console.warn('No image URL provided to openImageViewer');
        hideLightboxLoader();
        return;
    }
    
    const preparedSingle = prepareLightboxImageSource(imageUrl);
    const displayUrl = preparedSingle.displayUrl;
    const originalGifUrl = preparedSingle.originalUrl;
    const isGif = preparedSingle.isGif;
    
    // Find or create the image element
    let $img = $('#viewer-temp-img');
    if ($img.length === 0) {
        $img = $('<img>').attr('id', 'viewer-temp-img').css('display', 'none').appendTo('body');
    }
    
    // Destroy existing viewer if it exists
    if (lightboxViewer) {
        try {
            lightboxViewer.destroy();
        } catch(e) {
            // Ignore errors if viewer is already destroyed
        }
        lightboxViewer = null;
    }
    
    // Set image source and wait for it to load
    $img.attr('src', displayUrl);
    applyGifMetadata($img, preparedSingle);
    
    // Wait for image to load before initializing Viewer.js
    const initViewer = function() {
        // Initialize Viewer.js in modal mode with all controls enabled
        lightboxViewer = new Viewer($img[0], {
            inline: false,
            viewed: function() {
                this.viewer.zoomTo(1);
                hideLightboxLoader();
            },
            ready: function() {
                this.viewer.zoomTo(1);
                hideLightboxLoader();
            },
            navbar: true, // Enable navbar for better navigation
            toolbar: {
                zoomIn: true,
                zoomOut: true,
                oneToOne: true,
                reset: true,
                rotateLeft: true,
                rotateRight: true,
                flipHorizontal: true,
                flipVertical: true,
                prev: false,
                next: false,
                play: false
            },
            title: title || 'Solar Image',
            movable: true, // Enable dragging/panning
            zoomable: true, // Enable zooming
            rotatable: true, // Enable rotation
            scalable: true, // Enable scaling
            transition: true // Smooth transitions
        });
        
        // Show the viewer
        lightboxViewer.show();
        
        // Wait for viewer to be ready before accessing viewer.element
        setTimeout(() => {
            if (lightboxViewer && lightboxViewer.viewer && lightboxViewer.viewer.element) {
                // Add custom GIF speed controls if it's a GIF
                if (isGif) {
                    addGifSpeedControls(lightboxViewer.viewer, displayUrl, originalGifUrl);
                }
                
                // Clean up when viewer is closed
                $(lightboxViewer.viewer.element).on('hidden', function() {
                    // Remove GIF speed controls if they exist
                    $('.gif-speed-controls').each(function() {
                        const cleanup = $(this).data('cleanup');
                        if (cleanup && typeof cleanup === 'function') {
                            cleanup();
                        }
                    });
                    $('.gif-speed-controls').remove();
                    $('#gif-canvas-wrapper').remove();
                    
                    if (lightboxViewer) {
                        try {
                            lightboxViewer.destroy();
                        } catch(e) {
                            // Ignore errors
                        }
                        lightboxViewer = null;
                    }
                });
            }
        }, 200);
    };
    
    // If image is already loaded, initialize immediately
    if ($img[0].complete && $img[0].naturalWidth > 0) {
        initViewer();
    } else {
        // Wait for image to load
        $img.one('load', function() {
            initViewer();
        }).one('error', function() {
            console.error('Failed to load image:', imageUrl);
            hideLightboxLoader();
            
            // If proxy failed, try original URL directly
            if (imageUrl.includes(GIF_PROXY_ENDPOINT)) {
                const urlParam = new URLSearchParams(imageUrl.split('?')[1] || '').get('url');
                if (urlParam) {
                    console.log('Proxy failed, trying original URL directly:', urlParam);
                    // Try again with original URL (may fail due to CORS, but worth trying)
                    $img.attr('src', urlParam);
                    $img.one('load', function() {
                        initViewer();
                    }).one('error', function() {
                        alert('Failed to load image. The image may no longer be available.');
                        hideLightboxLoader();
                    });
                } else {
                    alert('Failed to load image. Please try again.');
                }
            } else {
                alert('Failed to load image. Please try again.');
            }
        });
    }
};

// Add GIF speed controls to Viewer.js viewer with libgif.js for true speed control
function addGifSpeedControls(viewer, gifUrl, originalGifUrl) {
    $('.gif-speed-controls').each(function() {
        const cleanupFn = $(this).data('cleanup');
        if (cleanupFn && typeof cleanupFn === 'function') {
            try {
                cleanupFn();
            } catch (err) {
                console.debug('Failed to run GIF control cleanup', err);
            }
        } else {
            $(this).remove();
        }
    });
    $('.gif-speed-controls').remove();
    
    const viewerElement = viewer?.element || viewer?.viewer?.element || viewer?.container || null;
    if (!viewerElement) return;
    
    const $currentImg = $(viewerElement).find('img').filter(function() {
        const $img = $(this);
        const visible = $img.is(':visible') && $img.css('opacity') !== '0';
        return visible && $img.width() > 0 && $img.height() > 0;
    }).first();
    
    if (!$currentImg.length) return;
    
    const originalImg = $currentImg[0];
    const displaySrc = (gifUrl || $currentImg.attr('data-display-gif-url') || originalImg.src || '').trim();
    const originalSrc = (originalGifUrl || $currentImg.attr('data-original-gif-url') || displaySrc || '').trim();
    
    if (!stripQueryAndHash(originalSrc).toLowerCase().endsWith('.gif')) {
        return;
    }
    
    if (typeof SuperGif === 'undefined') {
        console.warn('libgif.js not loaded - GIF speed control unavailable');
        return;
    }
    
    const previousPlayer = $currentImg.data('superGifInstance');
    if (previousPlayer) {
        try {
            if (typeof previousPlayer.pause === 'function') {
                previousPlayer.pause();
            }
            if (typeof previousPlayer.destroy === 'function') {
                previousPlayer.destroy();
            } else if (typeof previousPlayer.dispose === 'function') {
                previousPlayer.dispose();
            }
        } catch (err) {
            console.debug('Failed to dispose previous GIF player', err);
        }
        $currentImg.removeData('superGifInstance');
    }
    
    if (displaySrc && originalImg.src !== displaySrc) {
        originalImg.src = displaySrc;
    }
    try {
        originalImg.setAttribute('crossorigin', 'anonymous');
    } catch (err) {
        // Ignore if we cannot set crossorigin
    }
    
    let gifPlayer;
    try {
        gifPlayer = new SuperGif({
            gif: originalImg,
            auto_play: true,
            show_progress_bar: false,
            loop_mode: true,
            draw_while_loading: false
        });
    } catch (err) {
        console.error('Failed to initialize SuperGif:', err);
        return;
    }
    
    $currentImg.data('superGifInstance', gifPlayer);
    
    let gifLoaded = false;
    let pendingSpeed = 1;
    let isPaused = false;
    let cleanupCalled = false;
    const quickSpeeds = [0.25, 0.5, 1, 1.5, 2];
    
    const $speedControls = $('<div>').addClass('gif-speed-controls').css({
        position: 'fixed',
        bottom: '72px',
        left: '50%',
        transform: 'translateX(-50%)',
        background: 'rgba(15, 23, 42, 0.92)',
        padding: '14px 18px',
        borderRadius: '12px',
        zIndex: 10001,
        color: '#fff',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        boxShadow: '0 18px 40px rgba(0, 0, 0, 0.45)',
        maxWidth: 'min(480px, 92vw)'
    });
    
    const $headerRow = $('<div>').css({
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px'
    });
    const $title = $('<span>').css({
        fontWeight: 600,
        textTransform: 'uppercase',
        fontSize: '12px',
        letterSpacing: '0.08em',
        opacity: 0.85
    }).text('GIF Playback');
    const $speedValue = $('<span>').addClass('gif-speed-value').text('1.00x');
    $headerRow.append($title, $speedValue);
    $speedControls.append($headerRow);
    
    const $slider = $('<input>')
        .attr('type', 'range')
        .attr('min', GIF_SPEED_SLIDER.min)
        .attr('max', GIF_SPEED_SLIDER.max)
        .attr('step', GIF_SPEED_SLIDER.step)
        .val('1')
        .css({
            width: '100%'
        });
    $speedControls.append($slider);
    
    const $quickRow = $('<div>').css({
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: '8px'
    });
    
    const quickButtons = [];
    const formatSpeedLabel = (value) => {
        if (Math.abs(value - Math.round(value)) < 0.001) {
            return `${Math.round(value)}x`;
        }
        return `${value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')}x`;
    };
    
    quickSpeeds.forEach(value => {
        const $btn = $('<button>')
            .attr('type', 'button')
            .css({
                background: 'rgba(255,255,255,0.12)',
                color: '#fff',
                border: 'none',
                padding: '6px 12px',
                borderRadius: '20px',
                cursor: 'pointer',
                fontSize: '12px',
                transition: 'background 0.2s, transform 0.2s'
            })
            .text(formatSpeedLabel(value))
            .on('mouseenter', function() {
                if (!$(this).hasClass('active')) {
                    $(this).css('background', 'rgba(255,255,255,0.2)');
                }
            })
            .on('mouseleave', function() {
                if (!$(this).hasClass('active')) {
                    $(this).css('background', 'rgba(255,255,255,0.12)');
                }
            })
            .on('click', function() {
                changeSpeed(value);
            });
        quickButtons.push({ $btn, value });
        $quickRow.append($btn);
    });
    
    const $pauseBtn = $('<button>')
        .attr('type', 'button')
        .attr('title', 'Pause playback')
        .css({
            background: 'rgba(255,255,255,0.12)',
            color: '#fff',
            border: 'none',
            padding: '6px 12px',
            borderRadius: '20px',
            cursor: 'pointer',
            fontSize: '12px',
            transition: 'background 0.2s, transform 0.2s'
        })
        .html('<i class="fas fa-pause"></i>')
        .on('mouseenter', function() {
            if (isPaused) {
                $(this).css('background', 'rgba(255,255,255,0.2)');
            }
        })
        .on('mouseleave', function() {
            if (!isPaused) {
                $(this).css('background', 'rgba(255,255,255,0.12)');
            }
        })
        .on('click', function() {
            if (!gifPlayer) return;
            if (isPaused) {
                try {
                    gifPlayer.play();
                } catch (err) {
                    console.debug('Failed to resume GIF playback', err);
                }
                isPaused = false;
                $(this).attr('title', 'Pause playback').html('<i class="fas fa-pause"></i>');
                $(this).css('background', 'rgba(255,255,255,0.12)');
            } else {
                try {
                    gifPlayer.pause();
                } catch (err) {
                    console.debug('Failed to pause GIF playback', err);
                }
                isPaused = true;
                $(this).attr('title', 'Play playback').html('<i class="fas fa-play"></i>');
                $(this).css('background', '#007bff');
            }
        });
    $quickRow.append($pauseBtn);
    $speedControls.append($quickRow);
    
    if (originalSrc && stripQueryAndHash(originalSrc) !== stripQueryAndHash(displaySrc)) {
        const $originLink = $('<a>')
            .attr('href', originalSrc)
            .attr('target', '_blank')
            .attr('rel', 'noopener')
            .css({
                color: '#93c5fd',
                fontSize: '11px',
                textAlign: 'center',
                textDecoration: 'none',
                opacity: 0.82
            })
            .text('Open original GIF');
        $originLink.on('mouseenter', function() {
            $(this).css('opacity', 1);
        }).on('mouseleave', function() {
            $(this).css('opacity', 0.82);
        });
        $speedControls.append($originLink);
    }
    
    const viewerContainer = viewer?.viewer?.container || viewer?.container || viewerElement;
    $(viewerContainer).append($speedControls);
    
    function updateQuickButtonStyles(speedValue) {
        quickButtons.forEach(({ $btn, value }) => {
            if (Math.abs(value - speedValue) < 0.01) {
                $btn.addClass('active').css('background', '#007bff');
            } else {
                $btn.removeClass('active').css('background', 'rgba(255,255,255,0.12)');
            }
        });
    }
    
    function changeSpeed(speedValue, options = {}) {
        const clamped = Math.min(GIF_SPEED_SLIDER.max, Math.max(GIF_SPEED_SLIDER.min, speedValue || 1));
        pendingSpeed = clamped;
        $speedValue.text(`${clamped.toFixed(2)}`.replace(/\.00$/, '') + 'x');
        if (!options.fromSlider) {
            $slider.val(clamped);
        }
        updateQuickButtonStyles(clamped);
        
        if (!gifLoaded || !gifPlayer || typeof gifPlayer.get_frames !== 'function') {
            return;
        }
        const frames = gifPlayer.get_frames();
        if (!frames || !frames.length) return;
        
        if (!gifPlayer._originalDelays) {
            gifPlayer._originalDelays = frames.map(frame => frame.delay || 100);
        }
        
        frames.forEach((frame, index) => {
            if (gifPlayer._originalDelays[index] !== undefined) {
                frame.delay = Math.max(1, Math.round(gifPlayer._originalDelays[index] / clamped));
            }
        });
        
        const wasPlaying = gifPlayer.get_playing ? gifPlayer.get_playing() : !isPaused;
        const shouldResume = wasPlaying && !isPaused;
        try {
            gifPlayer.pause();
        } catch (err) {
            // ignore
        }
        if (shouldResume) {
            setTimeout(() => {
                try {
                    gifPlayer.play();
                } catch (err) {
                    console.debug('Failed to resume GIF playback', err);
                }
            }, 60);
        }
    }
    
    $slider.on('input', function() {
        const sliderValue = parseFloat(this.value);
        changeSpeed(sliderValue, { fromSlider: true });
    });
    
    updateQuickButtonStyles(1);
    
    const cleanup = () => {
        if (cleanupCalled) return;
        cleanupCalled = true;
        $slider.off('input');
        quickButtons.length = 0;
        try {
            $pauseBtn.off();
        } catch (err) {
            // ignore
        }
        if (gifPlayer) {
            try {
                gifPlayer.pause();
                if (typeof gifPlayer.destroy === 'function') {
                    gifPlayer.destroy();
                } else if (typeof gifPlayer.dispose === 'function') {
                    gifPlayer.dispose();
                }
            } catch (err) {
                console.debug('Error destroying GIF player', err);
            }
            gifPlayer = null;
        }
        $currentImg.removeData('superGifInstance');
        $speedControls.remove();
    };
    
    $speedControls.data('cleanup', cleanup);
    
    $(viewer?.viewer?.element || viewer?.element || viewerContainer).off('hidden.gifcontrols').on('hidden.gifcontrols', function() {
        cleanup();
    });
    
    try {
        gifPlayer.load(function() {
            gifLoaded = true;
            changeSpeed(pendingSpeed);
        });
    } catch (err) {
        console.error('Error loading GIF frames:', err);
        cleanup();
    }
}

function fitLightboxViewer(viewer) {
    if (!viewer || !viewer.imageData || !viewer.viewerData) return;
    const naturalWidth = viewer.imageData.naturalWidth;
    const naturalHeight = viewer.imageData.naturalHeight;
    const viewWidth = viewer.viewerData.width;
    const viewHeight = viewer.viewerData.height;
    if (!naturalWidth || !naturalHeight || !viewWidth || !viewHeight) return;
    const ratio = Math.min(viewWidth / naturalWidth, viewHeight / naturalHeight);
    if (ratio > 0 && isFinite(ratio)) {
        viewer.zoomTo(ratio);
    }
}

function initLightboxZoom() {
    const $img = $('#lightbox-image');
    if (!$img.length || !$img[0]) return;
    
    // Destroy existing viewer
    if (lightboxViewer) {
        lightboxViewer.destroy();
        lightboxViewer = null;
    }
    
    // Initialize viewer.js
    setTimeout(() => {
        if ($img[0] && $img[0].src) {
            lightboxViewer = new Viewer($img[0], {
                inline: false,
                viewed: function() {
                    fitLightboxViewer(this.viewer);
                    hideLightboxLoader();
                },
                ready: function() {
                    hideLightboxLoader();
                },
                movable: true,
                zoomable: true,
                navbar: false,
                toolbar: {
                    zoomIn: true,
                    zoomOut: true,
                    oneToOne: true,
                    reset: true,
                    rotateLeft: true,
                    rotateRight: true,
                    flipHorizontal: true,
                    flipVertical: true
                }
            });
        }
    }, 100);
    
    // Clean up on modal close
    $('#lightboxModal').off('hidden.bs.modal.viewer').on('hidden.bs.modal.viewer', function() {
        if (lightboxViewer) {
            lightboxViewer.destroy();
            lightboxViewer = null;
        }
        hideLightboxLoader();
    });
}

// openSolarEventModal moved to components/solar-events.js
// Use window.openSolarEventModal

// Global function to open solar image modal
window.openSolarImageModal = async function(imageData, eventData) {
    if (!imageData) return;
    
    let modalContent = '';
    let modalTitle = 'Solar Image';
    
    // Clean up imageData if it's a string (from onclick)
    if (typeof imageData === 'string') {
        try {
            imageData = JSON.parse(imageData.replace(/&quot;/g, '"'));
        } catch (e) {
            console.error('Error parsing imageData:', e);
            return;
        }
    }
    
    if (imageData.url) {
        // Direct image URL
        const imgUrl = imageData.url.replace(/"/g, '&quot;');
        modalContent = `<img src="${imgUrl}" alt="Solar Image" id="solarImageModalImg" class="img-fluid" style="max-width: 100%; max-height: 70vh; object-fit: contain;">`;
        modalTitle = `Solar Image - ${imageData.source || 'Unknown Source'}`;
    } else {
        const helioUrl = imageData.helioviewer_url || (imageData.timestamp ? generateHelioviewerURL(imageData.timestamp, '171') : null);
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
                window.openLightbox(null, 'image', url, imageData.type || 'Solar Image');
            });
        }
    }
    
    // Clear existing buttons and add new ones
    $('#solarImageModal .modal-header .btn-group, #solarImageModal .modal-header .d-flex').remove();
    
    // Add action buttons to header
    let headerButtons = $('<div>').addClass('d-flex gap-2 align-items-center');
    const candidateTimestamp = imageData.timestamp || (eventData && (eventData.time || eventData.peak_time)) || null;
    const helioTarget = imageData.helioviewer_url || (candidateTimestamp ? generateHelioviewerURL(candidateTimestamp, '171') : null);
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

// displaySolarEventModal moved to components/solar-events.js
// Use window.displaySolarEventModal

function updateLightboxImage() {
    if (lightboxImages.length === 0) return;
    const img = lightboxImages[lightboxCurrentIndex];
    const url = getPreferredSolarImageUrl(img);
    if (url) {
        showLightboxLoader('Loading image…');
        const prepared = prepareLightboxImageSource(url);
        const $lightboxImg = $('#lightbox-image');
        $lightboxImg.attr('src', prepared.displayUrl);
        $lightboxImg.off('.loader').on('load.loader error.loader', () => hideLightboxLoader());
        applyGifMetadata($lightboxImg, prepared);
        if (prepared.isGif && lightboxViewer && (lightboxViewer.viewer || lightboxViewer)) {
            setTimeout(() => {
                const viewerInstance = lightboxViewer.viewer || lightboxViewer;
                addGifSpeedControls(viewerInstance, prepared.displayUrl, prepared.originalUrl);
            }, 300);
        }
    } else {
        hideLightboxLoader();
    }
    updateSliderCounter();
}

function updateSliderCounter() {
    $('#slider-counter').text(`${lightboxCurrentIndex + 1} / ${lightboxImages.length}`);
}

// Function to initialize intensity guide modal with charts
window.initIntensityGuideModal = function initIntensityGuideModal() {
    console.log('Initializing intensity guide modal charts...');
    console.log('Chart.js available:', typeof Chart !== 'undefined');
    
    // Check if Chart.js is loaded
    if (typeof Chart === 'undefined') {
        console.error('Chart.js is not loaded. Cannot initialize charts.');
        const modalBody = document.querySelector('#intensityGuideModal .modal-body');
        if (modalBody) {
            modalBody.innerHTML = '<div class="alert alert-danger">Chart.js library is not loaded. Please refresh the page.</div>';
        }
        return;
    }
    
    // Check if modal is visible
    const modal = document.getElementById('intensityGuideModal');
    if (!modal) {
        console.error('Intensity guide modal not found');
        return;
    }
    
    // Check if modal is actually visible (not just in DOM)
    const modalDisplay = window.getComputedStyle(modal).display;
    const modalVisibility = window.getComputedStyle(modal).visibility;
    console.log('Modal display:', modalDisplay, 'visibility:', modalVisibility, 'has show class:', modal.classList.contains('show'));
    
    // Flare Intensity Chart
    const flareCtx = document.getElementById('flareIntensityChart');
    if (!flareCtx) {
        console.error('Flare intensity chart canvas not found');
        return;
    }
    
    // Check if canvas is actually in the DOM and visible
    const flareCanvasDisplay = window.getComputedStyle(flareCtx).display;
    const flareCanvasVisibility = window.getComputedStyle(flareCtx).visibility;
    console.log('Flare canvas display:', flareCanvasDisplay, 'visibility:', flareCanvasVisibility);
    
    console.log('Flare canvas found:', flareCtx);
    console.log('Canvas parent dimensions:', flareCtx.parentElement?.offsetWidth, flareCtx.parentElement?.offsetHeight);
    
    try {
        // Destroy existing chart if it exists and is a Chart instance
        if (window.flareIntensityChart && typeof window.flareIntensityChart.destroy === 'function') {
            console.log('Destroying existing flare intensity chart');
            window.flareIntensityChart.destroy();
            window.flareIntensityChart = null;
        } else if (window.flareIntensityChart) {
            console.warn('flareIntensityChart exists but is not a Chart instance, clearing it');
            window.flareIntensityChart = null;
        }
        
        // Set explicit dimensions on canvas parent to ensure chart renders
        const flareContainer = flareCtx.parentElement;
        if (flareContainer) {
            flareContainer.style.position = 'relative';
            flareContainer.style.height = '300px';
            flareContainer.style.width = '100%';
            flareContainer.style.minHeight = '300px';
        }
        
        // Ensure canvas has explicit dimensions
        if (flareCtx.offsetWidth === 0 || flareCtx.offsetHeight === 0) {
            console.warn('Canvas has no dimensions, setting explicit size');
            flareCtx.style.width = '100%';
            flareCtx.style.height = '300px';
        }
        
        const flareData = [
            { 
                label: 'A-class', 
                value: 1e-8, 
                intensity: '<10⁻⁷', 
                desc: 'Weakest flares - Background level, no significant effects',
                examples: 'A0.1, A1.5, A9.9'
            },
            { 
                label: 'B-class', 
                value: 1e-7, 
                intensity: '10⁻⁷ to 10⁻⁶', 
                desc: 'Minor flares - Very weak, typically no noticeable effects on Earth',
                examples: 'B1.2, B5.0, B9.8'
            },
            { 
                label: 'C-class', 
                value: 1e-6, 
                intensity: '10⁻⁶ to 10⁻⁵', 
                desc: 'Small flares - Minor effects, may cause brief radio blackouts in polar regions',
                examples: 'C1.0, C5.5, C9.9'
            },
            { 
                label: 'M-class', 
                value: 1e-5, 
                intensity: '10⁻⁵ to 10⁻⁴', 
                desc: 'Medium flares - Can cause brief radio blackouts affecting Earth\'s polar regions. Minor radiation storms possible.',
                examples: 'M1.0, M5.2, M9.9'
            },
            { 
                label: 'X-class', 
                value: 1e-4, 
                intensity: '≥10⁻⁴', 
                desc: 'Strongest flares - Can cause planet-wide radio blackouts, radiation storms, and geomagnetic storms. Each X-class flare is 10× stronger than the previous class.',
                examples: 'X1.0, X5.4, X10.0+'
            }
        ];
        
        console.log('Creating flare intensity chart...');
        console.log('Canvas dimensions:', flareCtx.offsetWidth, 'x', flareCtx.offsetHeight);
        
        try {
            window.flareIntensityChart = new Chart(flareCtx, {
                type: 'bar',
                data: {
                    labels: flareData.map(d => d.label),
                    datasets: [{
                        label: 'Flare Intensity (W/m²)',
                        data: flareData.map(d => d.value),
                        backgroundColor: [
                            'rgba(100, 116, 139, 0.8)',  // A-class - gray
                            'rgba(59, 130, 246, 0.8)',   // B-class - blue
                            'rgba(34, 197, 94, 0.8)',    // C-class - green
                            'rgba(251, 191, 36, 0.8)',   // M-class - yellow
                            'rgba(239, 68, 68, 0.8)'     // X-class - red
                        ],
                        borderColor: [
                            'rgb(100, 116, 139)',
                            'rgb(59, 130, 246)',
                            'rgb(34, 197, 94)',
                            'rgb(251, 191, 36)',
                            'rgb(239, 68, 68)'
                        ],
                        borderWidth: 2
                    }]
                },
                options: {
                    indexAxis: 'y',
                    responsive: true,
                    maintainAspectRatio: false,
                    layout: {
                        padding: {
                            left: 20,
                            right: 20,
                            top: 15,
                            bottom: 15
                        }
                    },
                    animation: {
                        duration: 750,
                        onComplete: function() {
                            console.log('Flare intensity chart animation complete');
                        }
                    },
                    plugins: {
                        legend: {
                            display: false
                        },
                        tooltip: {
                            callbacks: {
                                title: function(context) {
                                    return flareData[context[0].dataIndex].label + ' Flare';
                                },
                                label: function(context) {
                                    const data = flareData[context[0].dataIndex];
                                    return [
                                        `X-ray Flux: ${data.intensity} W/m²`,
                                        `Description: ${data.desc}`,
                                        `Examples: ${data.examples}`
                                    ];
                                },
                                footer: function(context) {
                                    return 'Note: Each class has subdivisions 1-9 (e.g., M5.2)';
                                }
                            },
                            padding: 12,
                            titleFont: {
                                size: 14,
                                weight: 'bold'
                            },
                            bodyFont: {
                                size: 12
                            },
                            footerFont: {
                                size: 11,
                                style: 'italic'
                            }
                        }
                    },
                    scales: {
                        x: {
                            type: 'logarithmic',
                            position: 'bottom',
                            title: {
                                display: true,
                                text: 'X-ray Flux (W/m²)',
                                font: {
                                    size: 12,
                                    weight: 'bold'
                                }
                            },
                            ticks: {
                                callback: function(value) {
                                    return value.toExponential(1);
                                }
                            }
                        },
                        y: {
                            title: {
                                display: true,
                                text: 'Flare Class'
                            }
                        }
                    }
                }
            });
            
            // Force chart to resize and update after a short delay to ensure it renders
            setTimeout(() => {
                if (window.flareIntensityChart && typeof window.flareIntensityChart.resize === 'function') {
                    try {
                        window.flareIntensityChart.resize();
                        if (typeof window.flareIntensityChart.update === 'function') {
                            window.flareIntensityChart.update('none'); // Update without animation
                        }
                        console.log('Flare chart resized and updated');
                    } catch (resizeError) {
                        console.error('Error resizing flare chart:', resizeError);
                    }
                }
            }, 150);
            
            console.log('Flare intensity chart created successfully');
        } catch (chartError) {
            console.error('Error creating Chart.js instance:', chartError);
            throw chartError;
        }
    } catch (error) {
        console.error('Error creating flare intensity chart:', error);
        console.error('Error stack:', error.stack);
    }
    
    // Kp Index Chart
    const kpCtx = document.getElementById('kpIndexChart');
    if (!kpCtx) {
        console.error('Kp index chart canvas not found');
        return;
    }
    
    console.log('Kp canvas found:', kpCtx);
    
    try {
        // Destroy existing chart if it exists and is a Chart instance
        if (window.kpIndexChart && typeof window.kpIndexChart.destroy === 'function') {
            console.log('Destroying existing Kp index chart');
            window.kpIndexChart.destroy();
            window.kpIndexChart = null;
        } else if (window.kpIndexChart) {
            console.warn('kpIndexChart exists but is not a Chart instance, clearing it');
            window.kpIndexChart = null;
        }
        
        // Set explicit dimensions on canvas parent to ensure chart renders
        const kpContainer = kpCtx.parentElement;
        if (kpContainer) {
            kpContainer.style.position = 'relative';
            kpContainer.style.height = '300px';
            kpContainer.style.width = '100%';
            kpContainer.style.minHeight = '300px';
        }
        
        // Ensure canvas has explicit dimensions
        if (kpCtx.offsetWidth === 0 || kpCtx.offsetHeight === 0) {
            console.warn('Kp canvas has no dimensions, setting explicit size');
            kpCtx.style.width = '100%';
            kpCtx.style.height = '300px';
        }
        
        const kpData = [
            { 
                label: '0-2', 
                value: 1, 
                level: 'Quiet geomagnetic conditions',
                desc: 'Normal conditions - No significant geomagnetic activity. Aurora visible only at high latitudes (near poles).',
                effects: 'No impacts expected'
            },
            { 
                label: '3-4', 
                value: 3.5, 
                level: 'Unsettled to active',
                desc: 'Minor geomagnetic activity - Aurora may be visible at mid-latitudes during active periods.',
                effects: 'Minimal impacts, possible minor power grid fluctuations'
            },
            { 
                label: '5', 
                value: 5, 
                level: 'G1 (Minor)',
                desc: 'G1 (Minor) - Kp=5. Power systems: Weak power grid fluctuations can occur. Spacecraft operations: Minor impact on satellite operations possible. Other systems: Migratory animals are affected; aurora commonly visible at high latitudes (northern Michigan and Maine).',
                effects: 'Average frequency: 1700 per cycle (900 days per cycle)'
            },
            { 
                label: '6', 
                value: 6, 
                level: 'G2 (Moderate)',
                desc: 'G2 (Moderate) - Kp=6. Power systems: High-latitude power systems may experience voltage alarms; long-duration storms may cause transformer damage. Spacecraft operations: Corrective actions to orientation may be required; possible changes in drag affect orbit predictions. Other systems: HF radio propagation can fade at higher latitudes; aurora visible as low as New York and Idaho (typically 55° geomagnetic lat.).',
                effects: 'Average frequency: 600 per cycle (360 days per cycle)'
            },
            { 
                label: '7', 
                value: 7, 
                level: 'G3 (Strong)',
                desc: 'G3 (Strong) - Kp=7. Power systems: Voltage corrections may be required; false alarms triggered on some protection devices. Spacecraft operations: Surface charging may occur on satellite components; drag may increase on low-Earth-orbit satellites; corrections may be needed for orientation problems. Other systems: Intermittent satellite navigation and low-frequency radio navigation problems may occur; HF radio may be intermittent; aurora visible as low as Illinois and Oregon (typically 50° geomagnetic lat.).',
                effects: 'Average frequency: 200 per cycle (130 days per cycle)'
            },
            { 
                label: '8', 
                value: 8, 
                level: 'G4 (Severe)',
                desc: 'G4 (Severe) - Kp=8, including a 9-. Power systems: Possible widespread voltage control problems; some protective systems will mistakenly trip out key assets from the grid. Spacecraft operations: May experience surface charging and tracking problems; corrections may be needed for orientation problems. Other systems: Induced pipeline currents affect preventive measures; HF radio propagation sporadic; satellite navigation degraded for hours; low-frequency radio navigation disrupted; aurora visible as low as Alabama and northern California (typically 45° geomagnetic lat.).',
                effects: 'Average frequency: 100 per cycle (60 days per cycle)'
            },
            { 
                label: '9', 
                value: 9, 
                level: 'G5 (Extreme)',
                desc: 'G5 (Extreme) - Kp=9. Power systems: Widespread voltage control problems and protective system problems can occur; some grid systems may experience complete collapse or blackouts; transformers may experience damage. Spacecraft operations: May experience extensive surface charging; problems with orientation, uplink/downlink and tracking satellites. Other systems: Pipeline currents can reach hundreds of amps; HF radio propagation may be impossible in many areas for one to two days; satellite navigation may be degraded for days; low-frequency radio navigation can be out for hours; aurora has been seen as low as Florida and southern Texas (typically 40° geomagnetic lat.).',
                effects: 'Average frequency: 4 per cycle (4 days per cycle)'
            }
        ];
        
        console.log('Creating Kp index chart...');
        console.log('Kp canvas dimensions:', kpCtx.offsetWidth, 'x', kpCtx.offsetHeight);
        
        try {
            window.kpIndexChart = new Chart(kpCtx, {
                type: 'bar',
                data: {
                    labels: kpData.map(d => d.label),
                    datasets: [{
                        label: 'Kp Index',
                        data: kpData.map(d => d.value),
                        backgroundColor: [
                            'rgba(34, 197, 94, 0.8)',    // 0-2 - green
                            'rgba(59, 130, 246, 0.8)',   // 3-4 - blue
                            'rgba(251, 191, 36, 0.8)',   // 5 - yellow
                            'rgba(249, 115, 22, 0.8)',   // 6 - orange
                            'rgba(239, 68, 68, 0.8)',    // 7 - red
                            'rgba(147, 51, 234, 0.8)'    // 8-9 - purple
                        ],
                        borderColor: [
                            'rgb(34, 197, 94)',
                            'rgb(59, 130, 246)',
                            'rgb(251, 191, 36)',
                            'rgb(249, 115, 22)',
                            'rgb(239, 68, 68)',
                            'rgb(147, 51, 234)'
                        ],
                        borderWidth: 2
                    }]
                },
                options: {
                    indexAxis: 'y',
                    responsive: true,
                    maintainAspectRatio: false,
                    layout: {
                        padding: {
                            left: 20,
                            right: 20,
                            top: 15,
                            bottom: 15
                        }
                    },
                    animation: {
                        duration: 750,
                        onComplete: function() {
                            console.log('Kp index chart animation complete');
                        }
                    },
                    plugins: {
                        legend: {
                            display: false
                        },
                        tooltip: {
                            callbacks: {
                                title: function(context) {
                                    return `Kp ${kpData[context[0].dataIndex].label} - ${kpData[context[0].dataIndex].level}`;
                                },
                                label: function(context) {
                                    const data = kpData[context[0].dataIndex];
                                    return [
                                        `Description: ${data.desc}`,
                                        `Effects: ${data.effects}`
                                    ];
                                },
                                footer: function(context) {
                                    return 'Note: Kp index ranges from 0 (quiet) to 9 (extreme storm)';
                                }
                            },
                            padding: 12,
                            titleFont: {
                                size: 14,
                                weight: 'bold'
                            },
                            bodyFont: {
                                size: 12
                            },
                            footerFont: {
                                size: 11,
                                style: 'italic'
                            }
                        }
                    },
                    scales: {
                        x: {
                            min: 0,
                            max: 9,
                            title: {
                                display: true,
                                text: 'Kp Index'
                            }
                        },
                        y: {
                            title: {
                                display: true,
                                text: 'Kp Range'
                            }
                        }
                    }
                }
            });
            
            // Force chart to resize and update after a short delay to ensure it renders
            setTimeout(() => {
                if (window.kpIndexChart && typeof window.kpIndexChart.resize === 'function') {
                    try {
                        window.kpIndexChart.resize();
                        if (typeof window.kpIndexChart.update === 'function') {
                            window.kpIndexChart.update('none'); // Update without animation
                        }
                        console.log('Kp chart resized and updated');
                    } catch (resizeError) {
                        console.error('Error resizing Kp chart:', resizeError);
                    }
                }
            }, 150);
            
            console.log('Kp index chart created successfully');
        } catch (chartError) {
            console.error('Error creating Kp Chart.js instance:', chartError);
            throw chartError;
        }
    } catch (error) {
        console.error('Error creating Kp index chart:', error);
        console.error('Error stack:', error.stack);
    }
}


$(document).ready(function() {
    $('#slider-prev').on('click', function() {
        if (lightboxCurrentIndex > 0) {
            lightboxCurrentIndex--;
            $('#slider-range').val(lightboxCurrentIndex);
            updateLightboxImage();
        }
    });
    
    $('#slider-next').on('click', function() {
        if (lightboxCurrentIndex < lightboxImages.length - 1) {
            lightboxCurrentIndex++;
            $('#slider-range').val(lightboxCurrentIndex);
            updateLightboxImage();
        }
    });
    
    $('#slider-range').on('input', function() {
        lightboxCurrentIndex = parseInt($(this).val());
        updateLightboxImage();
    });
    
    $('#lightboxModal').on('hidden.bs.modal.loader', function() {
        hideLightboxLoader();
    });
    
    // Keyboard navigation
    $(document).on('keydown', function(e) {
        if ($('#lightboxModal').hasClass('show')) {
            if (e.key === 'ArrowLeft') {
                $('#slider-prev').click();
            } else if (e.key === 'ArrowRight') {
                $('#slider-next').click();
            } else if (e.key === 'Escape') {
                $('#lightboxModal').modal('hide');
            }
        }
    });
    
    // SOHO & HMI Images functions moved to components/soho-hmi.js
    // Use window.loadSohoHmiImages
});


