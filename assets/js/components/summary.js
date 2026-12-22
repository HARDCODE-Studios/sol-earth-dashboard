/**
 * Summary Component
 * Handles loading and rendering of space weather summaries
 */
(function() {
    'use strict';

    // State variables
    let currentSummaryMode = 'daily';
    let lastSummaryPayload = null;

    // Expose state variables via window for compatibility
    Object.defineProperty(window, 'currentSummaryMode', {
        get: function() { return currentSummaryMode; },
        set: function(value) { currentSummaryMode = value; },
        configurable: true
    });

    Object.defineProperty(window, 'lastSummaryPayload', {
        get: function() { return lastSummaryPayload; },
        set: function(value) { lastSummaryPayload = value; },
        configurable: true
    });

    // Helper function to get mode label
    function modeLabelFromKey(mode) {
        switch (mode) {
            case '72h':
                return '72 hours';
            case 'weekly':
                return '7 days';
            case 'daily':
            default:
                return '24 hours';
        }
    }

    // Helper function to escape regex special characters
    function escapeRegex(str) {
        return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    // Helper function to get escapeHtml from dashboard.js
    function escapeHtml(value) {
        if (typeof window.escapeHtml === 'function') {
            return window.escapeHtml(value);
        }
        // Fallback implementation
        if (value == null) return '';
        const div = document.createElement('div');
        div.textContent = value;
        return div.innerHTML;
    }

    // Helper function to get formatSummaryTimestamp from dashboard.js
    function formatSummaryTimestamp(utcString) {
        if (typeof window.formatSummaryTimestamp === 'function') {
            return window.formatSummaryTimestamp(utcString);
        }
        // Fallback implementation
        if (!utcString) return null;
        let isoString = utcString;
        if (typeof isoString !== 'string') return null;
        isoString = isoString.trim();
        if (!isoString) return null;
        if (!isoString.includes('T')) {
            isoString = isoString.replace(' ', 'T');
        }
        if (!/[zZ]$/.test(isoString)) {
            isoString += 'Z';
        }
        const date = new Date(isoString);
        if (Number.isNaN(date.getTime())) return null;
        
        const localText = date.toLocaleString();
        const diffMs = Date.now() - date.getTime();
        const diffMinutes = diffMs / 60000;
        
        let relative = '';
        if (Number.isFinite(diffMinutes)) {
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

    // Initialize summary controls
    window.initSummaryControls = function() {
        const $buttons = $('#summary-mode-buttons button');
        $buttons.off('click.summary').on('click.summary', function() {
            const mode = $(this).data('mode');
            if (!mode || mode === currentSummaryMode) {
                return;
            }
            window.setSummaryMode(mode);
        });
        window.setSummaryMode(currentSummaryMode, { silent: true });
    };

    // Set summary mode
    window.setSummaryMode = function(mode, options = {}) {
        const effectiveMode = mode || 'daily';
        currentSummaryMode = effectiveMode;

        const $buttons = $('#summary-mode-buttons button');
        $buttons.removeClass('active');
        $buttons.filter(`[data-mode="${effectiveMode}"]`).addClass('active');
        $('#summary-window-label').text(modeLabelFromKey(effectiveMode));

        if (!options.silent) {
            window.loadSummary(effectiveMode, { skipModeUpdate: true });
        }
    };

    // Load summary
    window.loadSummary = function(mode = currentSummaryMode, options = {}) {
        const effectiveMode = mode || 'daily';
        if (!options.skipModeUpdate) {
            window.setSummaryMode(effectiveMode, { silent: true });
        }

        if (!options.suppressLoadingState) {
            $('#summary-text').attr('hidden', true).hide().empty();
            $('#summary-sentences').empty().hide();
            $('#summary-updated-time').text('Refreshing...');
        }

        $.ajax({
            url: 'api/get_summary.php',
            method: 'GET',
            data: { mode: effectiveMode },
            dataType: 'json',
            cache: false,
            success: function(response) {
                if (response && response.success && response.data) {
                    window.updateSummaryUI(response.data);
                } else {
                    const errorMessage = response && response.error ? response.error : 'Unknown error';
                    window.handleSummaryError(errorMessage);
                }
            },
            error: function(xhr, status, err) {
                window.handleSummaryError(err || status);
            }
        });
    };

    // Update summary UI
    window.updateSummaryUI = function(summaryData) {
        lastSummaryPayload = summaryData;

        const timeframe = summaryData.timeframe || {};
        const label = timeframe.label || modeLabelFromKey(currentSummaryMode);
        $('#summary-window-label').text(label);

        // Process summary text with tooltips and clickable events
        // Hide the summary paragraph, only show bullet points
        $('#summary-text').attr('hidden', true).hide().empty();

        const sentences = Array.isArray(summaryData.sentences) ? summaryData.sentences : [];
        const $list = $('#summary-sentences');
        $list.empty();
        if (sentences.length > 0) {
            sentences.forEach(sentence => {
                if (!sentence) return;
                const $li = $('<li>').html(window.processSummaryText(sentence, summaryData));
                $list.append($li);
            });
            $list.show();
        } else {
            $list.hide();
        }

        // Re-highlight glossary terms after processing
        setTimeout(() => {
            if (typeof window.highlightGlossaryTerms === 'function') {
                window.highlightGlossaryTerms();
            }
            // Reinitialize tooltips
            if (typeof window.initializeTooltips === 'function') {
                window.initializeTooltips();
            } else {
                $('[data-bs-toggle="tooltip"]').tooltip();
            }
            // Attach event link handlers
            $('.event-link').off('click').on('click', function(e) {
                e.preventDefault();
                const eventData = $(this).data('event');
                if (eventData) {
                    window.openEventDetailsModal(eventData);
                }
            });
        }, 100);

        const updatedDisplay = formatSummaryTimestamp(summaryData.generated_at || timeframe.end || null);
        $('#summary-updated-time').text(updatedDisplay || 'just now');
    };

    // Process summary text
    window.processSummaryText = function(text, summaryData) {
        if (!text) return '';
        
        let processed = escapeHtml(text);
        
        // Make event mentions clickable (e.g., M4.7, M5.5, etc.)
        // Pattern: M followed by a number (optionally with decimal)
        processed = processed.replace(/\bM([0-9]+\.[0-9]+|[0-9]+)\b/g, (match, magnitude) => {
            // Try to find matching earthquake from summary data
            const earthquakes = summaryData.earthquakes || {};
            let eventId = null;
            let eventData = null;
            
            // Check strongest earthquake
            if (earthquakes.strongest && Math.abs(parseFloat(earthquakes.strongest.magnitude) - parseFloat(magnitude)) < 0.1) {
                eventId = earthquakes.strongest.id || earthquakes.strongest.usgs_event_id;
                eventData = earthquakes.strongest;
            }
            // Check Japan recent strong
            else if (earthquakes.japan_recent_strong && Math.abs(parseFloat(earthquakes.japan_recent_strong.magnitude) - parseFloat(magnitude)) < 0.1) {
                eventId = earthquakes.japan_recent_strong.id || earthquakes.japan_recent_strong.usgs_event_id;
                eventData = earthquakes.japan_recent_strong;
            }
            
            if (eventId) {
                const dataAttr = escapeHtml(JSON.stringify({ id: eventId, magnitude: magnitude, type: 'earthquake' }));
                return `<a href="#" class="event-link" data-event='${dataAttr}' style="color: var(--primary-color); text-decoration: underline; cursor: pointer;">${match}</a>`;
            } else {
                // Still make it clickable, we'll search by magnitude
                const dataAttr = escapeHtml(JSON.stringify({ magnitude: magnitude, type: 'earthquake' }));
                return `<a href="#" class="event-link" data-event='${dataAttr}' style="color: var(--primary-color); text-decoration: underline; cursor: pointer;">${match}</a>`;
            }
        });
        
        // Add glossary tooltips to keywords
        // Use a more sophisticated approach to avoid overlapping matches
        const glossaryTerms = {
            'Radiation storm levels': 'storm_levels',
            'Radiation storm': 'radiation_storm',
            'solar wind speeds': 'solar_wind',
            'solar wind': 'solar_wind',
            'CMEs': 'cme',
            'CME': 'cme',
            'Active Region': 'active_region',
            'Kp': 'kp_index',
            'Bz': 'bz_component',
            'flares': 'flares',
            'flare': 'solar_flare',
            'storm levels': 'storm_levels',
            'magnitude': 'magnitude',
            'AR': 'ar'
        };
        
        // Sort by length (longest first) to match longer phrases first
        const sortedTerms = Object.keys(glossaryTerms).sort((a, b) => b.length - a.length);
        
        // Track positions that are already inside HTML tags to avoid overlapping
        function isInsideHtmlTag(text, pos) {
            // Find the last opening tag before this position
            const before = text.substring(0, pos);
            const lastOpenTag = before.lastIndexOf('<');
            const lastCloseTag = before.lastIndexOf('>');
            
            // If there's an unclosed tag before this position, we're inside it
            if (lastOpenTag > lastCloseTag) {
                return true;
            }
            
            // Check if we're inside a closing tag
            const after = text.substring(pos);
            const nextCloseTag = after.indexOf('>');
            const nextOpenTag = after.indexOf('<');
            
            // If there's a closing tag before an opening tag, we might be inside a tag
            if (nextCloseTag !== -1 && (nextOpenTag === -1 || nextCloseTag < nextOpenTag)) {
                const tagContent = after.substring(0, nextCloseTag);
                if (tagContent.startsWith('/')) {
                    return true;
                }
            }
            
            return false;
        }
        
        sortedTerms.forEach(term => {
            const key = glossaryTerms[term];
            const regex = new RegExp(`\\b${escapeRegex(term)}\\b`, 'gi');
            let match;
            const matches = [];
            
            // Collect all matches first
            while ((match = regex.exec(processed)) !== null) {
                matches.push({
                    index: match.index,
                    length: match[0].length,
                    text: match[0],
                    key: key
                });
            }
            
            // Process matches in reverse order to maintain indices
            matches.reverse().forEach(matchInfo => {
                const start = matchInfo.index;
                const end = start + matchInfo.length;
                
                // Check if this position is already inside an HTML tag
                if (!isInsideHtmlTag(processed, start) && !isInsideHtmlTag(processed, end - 1)) {
                    const before = processed.substring(0, start);
                    const after = processed.substring(end);
                    const matchText = processed.substring(start, end);
                    
                    // Check if already wrapped in a span or link
                    const isAlreadyWrapped = 
                        before.match(/<span[^>]*class="[^"]*glossary-term-highlight[^"]*"[^>]*>$/i) ||
                        before.match(/<a[^>]*class="[^"]*event-link[^"]*"[^>]*>$/i) ||
                        after.match(/^<\/span>/i) ||
                        after.match(/^<\/a>/i);
                    
                    if (!isAlreadyWrapped) {
                        const replacement = `<span class="glossary-term-highlight" data-glossary-key="${matchInfo.key}">${matchText}</span>`;
                        processed = before + replacement + after;
                    }
                }
            });
        });
        
        return processed;
    };

    // Open event details modal
    window.openEventDetailsModal = function(eventData) {
        // Show loading state
        $('#solarEventModalContent').html('<div class="text-center p-4"><div class="spinner-border" role="status"></div><p class="mt-2">Loading event details...</p></div>');
        $('#solarEventModal').modal('show');
        
        // Determine if we have an ID or need to search
        const hasId = eventData.id || eventData.usgs_event_id;
        const searchParams = hasId 
            ? { id: eventData.id || eventData.usgs_event_id, type: eventData.type }
            : { magnitude: eventData.magnitude, type: eventData.type };
        
        $.ajax({
            url: 'api/get_event_details.php',
            method: 'GET',
            data: searchParams,
            dataType: 'json',
            cache: false,
            success: function(response) {
                if (response && response.success && response.data) {
                    window.displayEventDetailsModal(response.data);
                } else {
                    $('#solarEventModalContent').html('<div class="alert alert-warning">Event details not found.</div>');
                }
            },
            error: function(xhr, status, err) {
                $('#solarEventModalContent').html('<div class="alert alert-danger">Error loading event details: ' + (err || status) + '</div>');
            }
        });
    };

    // Display event details modal
    window.displayEventDetailsModal = function(eventData) {
        let html = '<div class="row g-3">';
        
        if (eventData.type === 'earthquake') {
            // Earthquake details
            html += '<div class="col-md-6">';
            html += '<div class="card h-100">';
            html += '<div class="card-header" style="background-color: var(--bg-header); border-bottom: 2px solid var(--border-color);">';
            html += '<h5 class="mb-0" style="color: var(--text-primary);"><i class="fas fa-globe me-2"></i>Earthquake Information</h5>';
            html += '</div>';
            html += '<div class="card-body" style="max-height: 70vh; overflow-y: auto; background-color: var(--bg-card); color: var(--text-primary);">';
            
            html += '<dl class="row mb-0">';
            if (eventData.magnitude) {
                const mag = parseFloat(eventData.magnitude);
                const magClass = mag >= 7 ? 'bg-danger' : mag >= 6 ? 'bg-warning' : mag >= 5 ? 'bg-info' : 'bg-secondary';
                html += `<dt class="col-sm-4" style="color: var(--text-muted);">Magnitude:</dt><dd class="col-sm-8"><span class="badge ${magClass} fs-5">M${mag.toFixed(1)}</span></dd>`;
            }
            if (eventData.place) {
                html += `<dt class="col-sm-4" style="color: var(--text-muted);">Location:</dt><dd class="col-sm-8" style="color: var(--text-primary);">${escapeHtml(eventData.place)}</dd>`;
            }
            if (eventData.location_description) {
                html += `<dt class="col-sm-4" style="color: var(--text-muted);">Description:</dt><dd class="col-sm-8" style="color: var(--text-primary);">${escapeHtml(eventData.location_description)}</dd>`;
            }
            if (eventData.event_time) {
                const eventDate = new Date(eventData.event_time);
                const eventUtc = eventDate.toISOString().replace('T', ' ').substring(0, 19) + ' UTC';
                const eventLocal = eventDate.toLocaleString();
                html += `<dt class="col-sm-4" style="color: var(--text-muted);">Time:</dt><dd class="col-sm-8" style="color: var(--text-primary);"><strong>${eventUtc}</strong><br><small class="text-muted" style="font-size: 0.875rem;">${eventLocal} local</small></dd>`;
            }
            if (eventData.latitude && eventData.longitude) {
                html += `<dt class="col-sm-4" style="color: var(--text-muted);">Coordinates:</dt><dd class="col-sm-8" style="color: var(--text-primary);">${parseFloat(eventData.latitude).toFixed(4)}°N, ${parseFloat(eventData.longitude).toFixed(4)}°E</dd>`;
            }
            if (eventData.depth) {
                html += `<dt class="col-sm-4" style="color: var(--text-muted);">Depth:</dt><dd class="col-sm-8" style="color: var(--text-primary);">${parseFloat(eventData.depth).toFixed(1)} km</dd>`;
            }
            if (eventData.significance) {
                html += `<dt class="col-sm-4" style="color: var(--text-muted);">Significance:</dt><dd class="col-sm-8" style="color: var(--text-primary);"><span class="glossary-term-highlight" data-glossary-key="significance">${eventData.significance}</span></dd>`;
            }
            if (eventData.alert) {
                const alertClass = eventData.alert === 'green' ? 'bg-success' : eventData.alert === 'yellow' ? 'bg-warning' : eventData.alert === 'orange' ? 'bg-warning' : 'bg-danger';
                html += `<dt class="col-sm-4" style="color: var(--text-muted);">Alert:</dt><dd class="col-sm-8"><span class="badge ${alertClass} glossary-term-highlight" data-glossary-key="alert">${escapeHtml(eventData.alert.toUpperCase())}</span></dd>`;
            }
            if (eventData.tsunami) {
                html += `<dt class="col-sm-4" style="color: var(--text-muted);">Tsunami:</dt><dd class="col-sm-8"><span class="badge bg-info">Possible</span></dd>`;
            }
            if (eventData.url) {
                html += `<dt class="col-sm-4" style="color: var(--text-muted);">USGS Link:</dt><dd class="col-sm-8"><a href="${escapeHtml(eventData.url)}" target="_blank" style="color: var(--primary-color);">View on USGS <i class="fas fa-external-link-alt"></i></a></dd>`;
            }
            html += '</dl>';
            html += '</div></div></div>';
            
            // Right side: Images
            html += '<div class="col-md-6">';
            html += '<div class="card h-100">';
            html += '<div class="card-header" style="background-color: var(--bg-header); border-bottom: 2px solid var(--border-color);">';
            html += '<h5 class="mb-0" style="color: var(--text-primary);"><i class="fas fa-images me-2"></i>Related Solar Images</h5>';
            html += '</div>';
            html += '<div class="card-body" style="max-height: 70vh; overflow-y: auto; background-color: var(--bg-card); color: var(--text-primary);">';
            
            if (eventData.images && eventData.images.length > 0) {
                // Create grid of 3-4 images with no gaps
                html += '<div class="row g-0" style="margin: 0;">';
                eventData.images.forEach((img, idx) => {
                    const imgUrl = img.resolved_image_url || img.image_url || img.local_path;
                    if (imgUrl) {
                        const cleanUrl = escapeHtml(imgUrl);
                        const imgTitle = img.image_type || img.source || 'Solar Image';
                        const channel = img.channel || img.wavelength || '';
                        const channelLabel = channel === 'magnetogram' ? 'HMI Magnetogram' : 
                                            channel === 'lasco' ? 'LASCO C3' : 
                                            channel && /^\d+$/.test(channel) ? channel + ' Å' : 
                                            imgTitle;
                        
                        // Calculate column width (3-4 images per row)
                        const colsPerRow = eventData.images.length <= 4 ? eventData.images.length : 4;
                        const colWidth = Math.floor(12 / colsPerRow);
                        
                        html += `<div class="col-${colWidth}" style="padding: 0; margin: 0;">`;
                        html += `<img src="${cleanUrl}" alt="Solar Image" class="img-fluid event-solar-image" style="cursor: pointer; width: 100%; height: auto; display: block; object-fit: cover;" data-image-url="${cleanUrl}" data-image-title="${escapeHtml(channelLabel)}" data-image-index="${idx}">`;
                        html += `</div>`;
                    }
                });
                html += '</div>';
            } else {
                html += '<p class="text-muted">No images available for this event.</p>';
            }
            
            html += '</div></div></div>';
        } else {
            // Solar event - reuse existing display function
            if (typeof window.displaySolarEventModal === 'function') {
                window.displaySolarEventModal(eventData, []);
            } else {
                html += '<div class="col-12"><div class="alert alert-warning">Solar event display not available.</div></div>';
            }
            html += '</div>';
            $('#solarEventModalContent').html(html);
            $('#solarEventModal .modal-title').html('<i class="fas fa-sun"></i> Solar Event Details');
            return;
        }
        
        html += '</div>';
        $('#solarEventModalContent').html(html);
        $('#solarEventModal .modal-title').html('<i class="fas fa-' + (eventData.type === 'earthquake' ? 'globe' : 'sun') + '"></i> ' + (eventData.type === 'earthquake' ? 'Earthquake' : 'Solar Event') + ' Details');
        
        // Attach click handlers for images to open in zoomable lightbox gallery AFTER HTML is inserted
        // Also initialize glossary tooltips
        setTimeout(() => {
            $('#solarEventModalContent .event-solar-image').off('click.lightbox').on('click.lightbox', function(e) {
                e.preventDefault();
                e.stopPropagation();
                const clickedIndex = parseInt($(this).attr('data-image-index')) || 0;
                const imgUrl = $(this).attr('data-image-url');
                const imgTitle = $(this).attr('data-image-title') || 'Solar Image';
                
                // Prepare all images for gallery
                const allImages = [];
                $('#solarEventModalContent .event-solar-image').each(function() {
                    const url = $(this).attr('data-image-url');
                    const title = $(this).attr('data-image-title') || 'Solar Image';
                    if (url) {
                        allImages.push({
                            image_url: url,
                            url: url,
                            image_type: title,
                            title: title
                        });
                    }
                });
                
                // Find the clicked image in the gallery array
                const startIndex = allImages.findIndex(img => img.url === imgUrl);
                const galleryImages = startIndex >= 0 ? allImages.slice(startIndex).concat(allImages.slice(0, startIndex)) : allImages;
                
                if (imgUrl) {
                    if (typeof window.openImageViewerWithGallery === 'function' && galleryImages.length > 0) {
                        window.openImageViewerWithGallery(imgUrl, imgTitle, galleryImages);
                    } else if (typeof window.openLightbox === 'function') {
                        window.openLightbox(e, 'image', imgUrl, imgTitle);
                    } else {
                        console.error('Image viewer function not available', { imgUrl, openImageViewerWithGallery: typeof window.openImageViewerWithGallery, openLightbox: typeof window.openLightbox });
                    }
                }
            });
            
            // Initialize glossary tooltips in the modal
            if (typeof window.attachGlossaryTooltip === 'function' && typeof window.glossaryData !== 'undefined') {
                $('#solarEventModalContent .glossary-term-highlight[data-glossary-key]').each(function() {
                    const key = $(this).data('glossary-key');
                    if (key && window.glossaryData[key] && !$(this).data('tooltip-attached')) {
                        window.attachGlossaryTooltip($(this), window.glossaryData[key]);
                        $(this).data('tooltip-attached', true);
                    }
                });
            }
        }, 100);
    };

    // Handle summary error
    window.handleSummaryError = function(message) {
        $('#summary-window-label').text(modeLabelFromKey(currentSummaryMode));
        if (!lastSummaryPayload) {
            $('#summary-text').removeAttr('hidden').show().text('Latest summary unavailable. Please try again shortly.');
            $('#summary-sentences').empty().hide();
            $('#summary-updated-time').text('unavailable');
        } else {
            $('#summary-updated-time').text('refresh delayed');
        }
        console.warn('Summary fetch error:', message);
    };
})();

