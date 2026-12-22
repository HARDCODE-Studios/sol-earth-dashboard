/**
 * The Sun Daily Component
 * Handles daily synoptic video and solar data display with date selector
 */
(function() {
    'use strict';
    
    let currentDate = new Date();
    let isLoading = false;
    
    /**
     * Initialize date inputs with yesterday's date
     */
    function initializeDateInputs() {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        $('#sun-daily-year').val(yesterday.getFullYear());
        $('#sun-daily-month').val(String(yesterday.getMonth() + 1).padStart(2, '0'));
        $('#sun-daily-day').val(String(yesterday.getDate()).padStart(2, '0'));
    }
    
    /**
     * Get selected date
     */
    function getSelectedDate() {
        const year = parseInt($('#sun-daily-year').val()) || null;
        const month = parseInt($('#sun-daily-month').val()) || null;
        const day = parseInt($('#sun-daily-day').val()) || null;
        
        if (!year || !month || !day) {
            return null;
        }
        
        return {
            year: year,
            month: month,
            day: day,
            dateString: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
        };
    }
    
    /**
     * Load video and data for selected date
     */
    function loadSunDaily(dateObj) {
        if (isLoading) return;
        
        isLoading = true;
        const $videoContainer = $('#sun-daily-video-container');
        const $dataContainer = $('#sun-daily-data');
        
        // Show loading
        $videoContainer.html('<div class="text-center text-white p-4"><i class="fas fa-spinner fa-spin fa-2x mb-3"></i><p>Loading video...</p></div>');
        $dataContainer.html('<div class="text-center text-muted py-4"><i class="fas fa-spinner fa-spin"></i> Loading solar data...</div>');
        
        $.ajax({
            url: 'api/get_sun_daily.php',
            method: 'GET',
            data: {
                date: dateObj.dateString,
                year: dateObj.year,
                month: dateObj.month,
                day: dateObj.day
            },
            dataType: 'json',
            cache: false,
            success: function(response) {
                if (response.success) {
                    // Load video
                    if (response.video_url) {
                        const videoHtml = `
                            <div style="position: relative; width: 100%; height: 100%; max-height: 600px;">
                                <video id="sun-daily-video" controls autoplay muted loop 
                                       style="width: 100%; height: 100%; object-fit: contain;">
                                    <source src="${response.video_url}" type="video/mp4">
                                    Your browser does not support the video tag.
                                </video>
                                <div id="sun-daily-speed-controls" class="sun-daily-speed-controls">
                                    <div class="sun-daily-speed-label">Speed:</div>
                                    <div class="sun-daily-speed-buttons">
                                        <button class="sun-daily-speed-btn" data-speed="0.25" title="0.25x (Very Slow)">0.25x</button>
                                        <button class="sun-daily-speed-btn" data-speed="0.5" title="0.5x (Slow)">0.5x</button>
                                        <button class="sun-daily-speed-btn" data-speed="0.75" title="0.75x">0.75x</button>
                                        <button class="sun-daily-speed-btn active" data-speed="1" title="1x (Normal)">1x</button>
                                        <button class="sun-daily-speed-btn" data-speed="1.25" title="1.25x">1.25x</button>
                                        <button class="sun-daily-speed-btn" data-speed="1.5" title="1.5x">1.5x</button>
                                        <button class="sun-daily-speed-btn" data-speed="2" title="2x (Fast)">2x</button>
                                    </div>
                                </div>
                            </div>
                        `;
                        $videoContainer.html(videoHtml);
                        
                        // Initialize video speed controls
                        const $video = $('#sun-daily-video');
                        const $speedControls = $('#sun-daily-speed-controls');
                        const $speedButtons = $('.sun-daily-speed-btn');
                        
                        // Set default speed
                        $video[0].playbackRate = 1;
                        
                        // Handle speed button clicks
                        $speedButtons.on('click', function() {
                            const speed = parseFloat($(this).data('speed'));
                            $video[0].playbackRate = speed;
                            
                            // Update active state
                            $speedButtons.removeClass('active');
                            $(this).addClass('active');
                        });
                        
                        // Show/hide controls on video hover
                        $videoContainer.on('mouseenter', function() {
                            $speedControls.addClass('visible');
                        }).on('mouseleave', function() {
                            // Only hide if not hovering over controls
                            setTimeout(function() {
                                if (!$speedControls.is(':hover') && !$videoContainer.is(':hover')) {
                                    $speedControls.removeClass('visible');
                                }
                            }, 200);
                        });
                        
                        $speedControls.on('mouseenter', function() {
                            $(this).addClass('visible');
                        }).on('mouseleave', function() {
                            $(this).removeClass('visible');
                        });
                        
                        // Handle video errors
                        $video.on('error', function() {
                            $videoContainer.html('<div class="text-center text-white p-4"><i class="fas fa-exclamation-triangle fa-2x mb-3"></i><p>Video not available for this date</p></div>');
                        });
                    } else {
                        $videoContainer.html('<div class="text-center text-white p-4"><i class="fas fa-exclamation-triangle fa-2x mb-3"></i><p>No video available for this date</p></div>');
                    }
                    
                    // Display solar data
                    displaySolarData(response.solar_data || {});
                } else {
                    $videoContainer.html('<div class="text-center text-white p-4"><i class="fas fa-exclamation-triangle fa-2x mb-3"></i><p>Failed to load video</p></div>');
                    $dataContainer.html('<div class="text-center text-danger py-4">Failed to load solar data</div>');
                }
            },
            error: function(xhr, status, error) {
                console.error('Failed to load sun daily data:', error);
                $videoContainer.html('<div class="text-center text-white p-4"><i class="fas fa-exclamation-triangle fa-2x mb-3"></i><p>Error loading video</p></div>');
                $dataContainer.html('<div class="text-center text-danger py-4">Error loading solar data</div>');
            },
            complete: function() {
                isLoading = false;
            }
        });
    }
    
    /**
     * Display solar data for the selected day
     */
    function displaySolarData(data) {
        const $container = $('#sun-daily-data');
        let html = '<div class="solar-data-list">';
        
        if (data.flares && data.flares.length > 0) {
            html += '<div class="sun-daily-section mb-4">';
            html += '<h6 class="sun-daily-section-title mb-3"><i class="fas fa-bolt text-warning me-2"></i><span class="text-orange">Solar Flares</span></h6>';
            html += '<ul class="list-unstyled mb-0 sun-daily-flares">';
            data.flares.slice(0, 5).forEach(function(flare) {
                const intensity = flare.intensity || 'N/A';
                const time = flare.peak_time || flare.start_time || 'Unknown';
                const timeStr = new Date(time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
                const flareId = flare.id || null;
                const clickable = flareId ? 'sun-daily-clickable' : '';
                const dataAttrs = flareId ? `data-flare-id="${flareId}" data-flare-intensity="${intensity}" data-flare-time="${time}"` : '';
                html += `<li class="sun-daily-flare-item mb-2 ${clickable}" ${dataAttrs}>`;
                html += `<span class="badge sun-daily-flare-badge">${intensity}</span> `;
                html += `<span class="sun-daily-flare-time">${timeStr}</span>`;
                html += '</li>';
            });
            html += '</ul></div>';
        }
        
        if (data.kp_index !== null && data.kp_index !== undefined) {
            html += '<div class="sun-daily-section mb-4">';
            html += '<h6 class="sun-daily-section-title mb-2"><i class="fas fa-chart-line text-info me-2"></i> Kp Index</h6>';
            html += `<p class="mb-0"><span class="badge sun-daily-kp-badge">${parseFloat(data.kp_index).toFixed(1)}</span></p>`;
            html += '</div>';
        }
        
        if (data.solar_wind_speed !== null && data.solar_wind_speed !== undefined) {
            html += '<div class="sun-daily-section mb-4">';
            html += '<h6 class="sun-daily-section-title mb-2"><i class="fas fa-wind text-success me-2"></i> Solar Wind</h6>';
            html += `<p class="mb-1">Speed: <strong class="sun-daily-value">${parseFloat(data.solar_wind_speed).toFixed(0)} km/s</strong></p>`;
            if (data.bz_component !== null && data.bz_component !== undefined) {
                html += `<p class="mb-0">Bz: <strong class="sun-daily-value">${parseFloat(data.bz_component).toFixed(1)} nT</strong></p>`;
            }
            html += '</div>';
        }
        
        if (data.cmes && data.cmes.length > 0) {
            html += '<div class="sun-daily-section mb-4">';
            html += '<h6 class="sun-daily-section-title mb-3"><i class="fas fa-cloud text-warning me-2"></i><span class="text-orange">CMEs</span></h6>';
            html += '<ul class="list-unstyled mb-0 sun-daily-cmes">';
            data.cmes.slice(0, 5).forEach(function(cme) {
                const cmeId = cme.id || null;
                const speed = cme.cme_speed_kms ? `${parseFloat(cme.cme_speed_kms).toFixed(0)} km/s` : 'Speed unknown';
                const time = cme.start_time || cme.peak_time || 'Unknown';
                const timeStr = new Date(time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
                const clickable = cmeId ? 'sun-daily-clickable' : '';
                const dataAttrs = cmeId ? `data-cme-id="${cmeId}" data-cme-time="${time}"` : '';
                html += `<li class="sun-daily-cme-item mb-2 ${clickable}" ${dataAttrs}>`;
                html += `<span class="sun-daily-cme-speed">${speed}</span> `;
                html += `<span class="sun-daily-cme-time">${timeStr}</span>`;
                html += '</li>';
            });
            html += '</ul></div>';
        }
        
        if (html === '<div class="solar-data-list">') {
            html += '<div class="text-center text-muted py-4">No solar data available for this date</div>';
        }
        
        html += '</div>';
        $container.html(html);
        
        // Attach click handlers for flares
        $container.find('.sun-daily-flare-item.sun-daily-clickable').on('click', function() {
            const flareId = $(this).data('flare-id');
            const intensity = $(this).data('flare-intensity');
            const peakTime = $(this).data('flare-time');
            
            if (flareId && typeof window.openFlareDetailsModal === 'function') {
                window.openFlareDetailsModal({
                    id: flareId,
                    intensity: intensity,
                    class: intensity,
                    peak_time: peakTime
                });
            }
        });
        
        // Attach click handlers for CMEs
        $container.find('.sun-daily-cme-item.sun-daily-clickable').on('click', function() {
            const cmeId = $(this).data('cme-id');
            const cmeTime = $(this).data('cme-time');
            
            if (cmeId && typeof window.displaySolarEventModal === 'function') {
                // Fetch full CME data - try to get by ID first
                $.ajax({
                    url: 'api/get_solar_events.php',
                    method: 'GET',
                    data: { 
                        event_type: 'cme',
                        limit: 100,
                        start_date: new Date(cmeTime).toISOString().split('T')[0] + ' 00:00:00',
                        end_date: new Date(cmeTime).toISOString().split('T')[0] + ' 23:59:59'
                    },
                    dataType: 'json',
                    success: function(response) {
                        if (response.success && response.data && response.data.solar_events) {
                            const cme = response.data.solar_events.find(e => e.id == cmeId);
                            if (cme) {
                                window.displaySolarEventModal(cme, []);
                            } else {
                                // If not found, try to use the first CME from that day
                                const firstCme = response.data.solar_events.find(e => e.event_type && e.event_type.toLowerCase().includes('cme'));
                                if (firstCme) {
                                    window.displaySolarEventModal(firstCme, []);
                                } else {
                                    console.warn('CME not found for ID:', cmeId);
                                }
                            }
                        } else {
                            console.error('Invalid response format');
                        }
                    },
                    error: function(xhr, status, error) {
                        console.error('Failed to load CME details:', error);
                    }
                });
            }
        });
    }
    
    /**
     * Handle date input changes
     */
    function setupDateInputs() {
        // Use 'change' event (not 'input') as specified
        $('#sun-daily-year, #sun-daily-month, #sun-daily-day').on('change', function() {
            const dateObj = getSelectedDate();
            if (dateObj) {
                loadSunDaily(dateObj);
            }
        });
    }
    
    /**
     * Load Sun Daily data
     */
    window.loadSunDaily = function() {
        initializeDateInputs();
        setupDateInputs();
        
        // Load yesterday's data initially
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const dateObj = {
            year: yesterday.getFullYear(),
            month: yesterday.getMonth() + 1,
            day: yesterday.getDate(),
            dateString: yesterday.toISOString().split('T')[0]
        };
        
        loadSunDaily(dateObj);
    };
    
    // Auto-load when document is ready (if card is visible)
    $(document).ready(function() {
        // Only load if the card container exists
        if ($('#sun-daily-video-container').length > 0) {
            window.loadSunDaily();
        }
    });
})();

