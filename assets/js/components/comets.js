/**
 * Comets Component
 * Handles comet data loading and rendering
 */
(function() {
    'use strict';
    
    // Expose functions to window
    window.loadCometData = function() {
        // Load Comet 3I/Atlas data
        $.ajax({
            url: 'api/get_comet_atlas.php',
            method: 'GET',
            dataType: 'json',
            success: function(response) {
                if (response.success && response.data.comet) {
                    window.renderCometAtlas(response.data.comet, response.data.ephemeris || []);
                } else {
                    $('#comet-atlas-data').html('<div class="text-muted">Comet data not available</div>');
                }
            },
            error: function() {
                $('#comet-atlas-data').html('<div class="text-muted">Error loading comet data</div>');
            }
        });
        
        // Load visible comets
        $.ajax({
            url: 'api/get_visible_comets.php',
            method: 'GET',
            dataType: 'json',
            success: function(response) {
                if (response.success && response.data.length > 0) {
                    window.renderVisibleComets(response.data);
                } else {
                    $('#visible-comets-list').html('<div class="text-muted">No visible comets data available</div>');
                }
            },
            error: function() {
                $('#visible-comets-list').html('<div class="text-muted">Error loading visible comets</div>');
            }
        });
    };
    
    // Load only visible comets (for visible-comets card)
    window.loadVisibleComets = function(forceRefresh = false) {
        const params = forceRefresh ? { refresh: 'true', _t: Date.now() } : { _t: Date.now() };
        
        $.ajax({
            url: 'api/get_visible_comets.php',
            method: 'GET',
            data: params,
            dataType: 'json',
            cache: false,
            success: function(response) {
                if (response.success && response.data.length > 0) {
                    console.log('Loaded visible comets from:', response.source || 'database');
                    window.renderVisibleComets(response.data);
                } else {
                    $('#visible-comets-list').html('<div class="text-muted text-center p-3">No visible comets data available</div>');
                }
            },
            error: function(xhr, status, error) {
                console.error('Error loading visible comets:', status, error);
                $('#visible-comets-list').html('<div class="text-muted text-center p-3">Error loading visible comets. Please try again.</div>');
            }
        });
    };
    
    window.renderCometAtlas = function(comet, ephemeris) {
        // Check if comet data exists
        if (!comet || Object.keys(comet).length === 0) {
            $('#comet-atlas-data').html('<div class="alert alert-warning text-center py-4"><i class="fas fa-exclamation-triangle me-2"></i>Comet data not available. Please check the database.</div>');
            return;
        }
        
        let html = '';
        
        // Header with Comet Name and Designation
        html += '<div class="row mb-4">';
        html += '<div class="col-12">';
        
        // Comet Images Gallery (if available) or placeholder
        const displayImages = comet.display_images || (comet.image_urls ? comet.image_urls.map(url => ({url: url, original_url: url, title: ''})) : []);
        
        if (displayImages.length > 0) {
            html += '<div class="row mb-3">';
            html += '<div class="col-12">';
            html += '<h5 class="mb-2"><i class="fas fa-images me-2"></i>Images & Media</h5>';
            html += '<div class="row g-2" id="comet-images-gallery">';
            
            displayImages.forEach((img, idx) => {
                const imgUrl = img.url || img;
                const imgTitle = img.title || `${comet.name || comet.designation} - Image ${idx + 1}`;
                const imgOriginal = img.original_url || imgUrl;
                const localExists = img.local_exists !== false; // Default to true if not specified
                
                // Only use local URL if file exists, otherwise use original URL
                let displayUrl = imgUrl;
                if (img.local_url && !localExists && imgOriginal && imgOriginal.startsWith('http')) {
                    // Local file doesn't exist, use original remote URL
                    displayUrl = imgOriginal;
                }
                
                // Escape HTML for title
                const escapedTitle = imgTitle.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
                
                html += '<div class="col-6 col-md-3">';
                html += '<div class="comet-gallery-item" style="border: 1px solid var(--border-color); border-radius: 4px; overflow: hidden; cursor: pointer; transition: transform 0.2s, box-shadow 0.2s;" onmouseover="this.style.transform=\'scale(1.02)\'; this.style.boxShadow=\'0 2px 8px rgba(0,0,0,0.2)\'" onmouseout="this.style.transform=\'scale(1)\'; this.style.boxShadow=\'none\'">';
                // Add error handler to fall back to original URL if local image fails
                const escapedOriginal = (imgOriginal || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
                const errorHandler = `(function(img){const original='${escapedOriginal}';if(original&&original.startsWith('http')&&img.src!==original){img.src=original;}else{img.style.display='none';}})(this);`;
                html += `<img src="${displayUrl}" alt="${escapedTitle}" class="comet-gallery-image w-100" data-gallery-index="${idx}" data-img-url="${displayUrl}" data-img-title="${escapedTitle}" data-original-url="${escapedOriginal}" style="height: 180px; object-fit: cover; display: block;" title="Click to view in lightbox" onerror="${errorHandler}">`;
                html += '</div>';
                html += '</div>';
            });
            
            html += '</div>';
            html += '</div>';
            html += '</div>';
        } else {
            // Show placeholder with link to search for images
            html += '<div class="row mb-3">';
            html += '<div class="col-12">';
            html += '<div class="alert alert-info text-center mb-2 py-3">';
            html += '<i class="fas fa-comet fa-2x mb-2 text-muted"></i>';
            html += '<p class="mb-0 small">Comet images will appear here</p>';
            html += '</div>';
            html += '</div>';
            html += '</div>';
        }
        
        html += '<div class="d-flex justify-content-between align-items-start mb-3">';
        html += '<div>';
        html += `<h4 class="mb-1" style="color: var(--text-primary); font-weight: 600;">${comet.name || 'Comet 3I/Atlas'}</h4>`;
        if (comet.designation && comet.designation !== comet.name) {
            html += `<p class="text-muted mb-0"><small>${comet.designation}</small></p>`;
        }
        if (comet.discovery_date) {
            const discDate = new Date(comet.discovery_date);
            html += `<p class="text-muted mb-0"><small><i class="fas fa-calendar me-1"></i>Discovered: ${discDate.toLocaleDateString()}</small></p>`;
        }
        html += '</div>';
        
        // Source Links with styled green buttons
        const sourceUrls = comet.source_urls || {};
        const hasSourceUrls = Object.keys(sourceUrls).length > 0 || comet.source_url;
        
        if (hasSourceUrls) {
            html += '<div class="d-flex flex-wrap gap-2">';
            
            // COBS link
            if (comet.source_url || sourceUrls.cobs) {
                html += `<a href="${comet.source_url || sourceUrls.cobs}" target="_blank" class="btn btn-success btn-sm">`;
                html += '<i class="fas fa-globe me-1"></i>COBS</a>';
            }
            
            // NASA link
            if (sourceUrls.nasa) {
                html += `<a href="${sourceUrls.nasa}" target="_blank" class="btn btn-success btn-sm">`;
                html += '<i class="fas fa-rocket me-1"></i>NASA</a>';
            }
            
            // NASA Multimedia link
            if (sourceUrls.nasa_multimedia) {
                html += `<a href="${sourceUrls.nasa_multimedia}" target="_blank" class="btn btn-success btn-sm">`;
                html += '<i class="fas fa-images me-1"></i>NASA Media</a>';
            }
            
            // TheSkyLive link
            if (sourceUrls.theskylive) {
                html += `<a href="${sourceUrls.theskylive}" target="_blank" class="btn btn-success btn-sm">`;
                html += '<i class="fas fa-star me-1"></i>SkyLive</a>';
            }
            
            html += '</div>';
        }
        
        html += '</div>';
        
        // Key Stats Cards
        html += '<div class="row g-3 mb-4">';
        
        if (comet.perihelion_distance != null) {
            html += '<div class="col-6 col-md-3">';
            html += '<div class="card text-center h-100" style="background: var(--bg-header); border: 1px solid var(--border-color);">';
            html += '<div class="card-body py-3">';
            html += '<div class="small text-muted mb-2"><i class="fas fa-sun me-1"></i><span class="glossary-term-highlight" data-glossary-key="perihelion_distance">Perihelion</span></div>';
            html += `<div class="h5 mb-0 fw-bold">${parseFloat(comet.perihelion_distance).toFixed(3)} <span class="glossary-term-highlight" data-glossary-key="au" style="font-size: 0.7em;">AU</span></div>`;
            html += '</div></div></div>';
        }
        
        if (comet.absolute_magnitude != null) {
            html += '<div class="col-6 col-md-3">';
            html += '<div class="card text-center h-100" style="background: var(--bg-header); border: 1px solid var(--border-color);">';
            html += '<div class="card-body py-3">';
            html += '<div class="small text-muted mb-2"><i class="fas fa-star me-1"></i><span class="glossary-term-highlight" data-glossary-key="magnitude">Absolute Mag</span></div>';
            html += `<div class="h5 mb-0 fw-bold">${parseFloat(comet.absolute_magnitude).toFixed(1)}</div>`;
            html += '</div></div></div>';
        }
        
        if (comet.eccentricity != null) {
            html += '<div class="col-6 col-md-3">';
            html += '<div class="card text-center h-100" style="background: var(--bg-header); border: 1px solid var(--border-color);">';
            html += '<div class="card-body py-3">';
            html += '<div class="small text-muted mb-2"><i class="fas fa-circle-notch me-1"></i><span class="glossary-term-highlight" data-glossary-key="eccentricity">Eccentricity</span></div>';
            html += `<div class="h5 mb-0 fw-bold">${parseFloat(comet.eccentricity).toFixed(4)}</div>`;
            html += '</div></div></div>';
        }
        
        if (comet.orbital_period != null) {
            html += '<div class="col-6 col-md-3">';
            html += '<div class="card text-center h-100" style="background: var(--bg-header); border: 1px solid var(--border-color);">';
            html += '<div class="card-body py-3">';
            html += '<div class="small text-muted mb-2"><i class="fas fa-clock me-1"></i><span class="glossary-term-highlight" data-glossary-key="orbital_period">Period</span></div>';
            html += `<div class="h5 mb-0 fw-bold">${parseFloat(comet.orbital_period).toFixed(1)} <span class="glossary-term-highlight" data-glossary-key="years" style="font-size: 0.7em;">yrs</span></div>`;
            html += '</div></div></div>';
        }
        
        html += '</div>'; // End key stats row
        
        // Perihelion Time
        if (comet.perihelion_time) {
            const periDate = new Date(comet.perihelion_time);
            const now = new Date();
            const daysUntil = Math.ceil((periDate - now) / (1000 * 60 * 60 * 24));
            const isPast = daysUntil < 0;
            const statusClass = isPast ? 'success' : (daysUntil <= 30 ? 'warning' : 'info');
            
            html += '<div class="alert alert-' + statusClass + ' mb-4">';
            html += '<div class="d-flex align-items-center">';
            html += '<i class="fas fa-calendar-alt fa-2x me-3"></i>';
            html += '<div>';
            html += '<strong><span class="glossary-term-highlight" data-glossary-key="perihelion_time">Perihelion Time</span>:</strong> ';
            html += `${periDate.toLocaleString()}`;
            if (isPast) {
                html += ` <span class="badge bg-success ms-2">${Math.abs(daysUntil)} days ago</span>`;
            } else {
                html += ` <span class="badge bg-warning ms-2">in ${daysUntil} days</span>`;
            }
            html += '</div>';
            html += '</div>';
            html += '</div>';
        }
        
        html += '</div>'; // End header row
        
        // Main Content Row
        html += '<div class="row">';
        
        // Orbital Elements
        html += '<div class="col-md-6 mb-4">';
        html += '<div class="card h-100" style="background: var(--bg-header); border: 1px solid var(--border-color);">';
        html += '<div class="card-header">';
        html += '<h6 class="mb-0"><i class="fas fa-chart-line me-2"></i><span class="glossary-term-highlight" data-glossary-key="orbital_elements">Orbital Elements</span></h6>';
        html += '</div>';
        html += '<div class="card-body">';
        html += '<table class="table table-sm table-borderless mb-0">';
        
        if (comet.perihelion_distance) {
            html += `<tr><td style="width: 50%;"><span class="glossary-term-highlight" data-glossary-key="perihelion_distance">Perihelion Distance (q)</span>:</td><td class="text-end fw-bold">${parseFloat(comet.perihelion_distance).toFixed(6)} <span class="glossary-term-highlight" data-glossary-key="au">AU</span></td></tr>`;
        }
        if (comet.semi_major_axis) {
            html += `<tr><td><span class="glossary-term-highlight" data-glossary-key="semi_major_axis">Semi-Major Axis (a)</span>:</td><td class="text-end fw-bold">${parseFloat(comet.semi_major_axis).toFixed(2)} <span class="glossary-term-highlight" data-glossary-key="au">AU</span></td></tr>`;
        }
        if (comet.eccentricity) {
            html += `<tr><td><span class="glossary-term-highlight" data-glossary-key="eccentricity">Eccentricity (e)</span>:</td><td class="text-end fw-bold">${parseFloat(comet.eccentricity).toFixed(6)}</td></tr>`;
        }
        if (comet.inclination) {
            html += `<tr><td><span class="glossary-term-highlight" data-glossary-key="inclination">Inclination (i)</span>:</td><td class="text-end fw-bold">${parseFloat(comet.inclination).toFixed(2)}°</td></tr>`;
        }
        if (comet.orbital_period) {
            html += `<tr><td><span class="glossary-term-highlight" data-glossary-key="orbital_period">Orbital Period</span>:</td><td class="text-end fw-bold">${parseFloat(comet.orbital_period).toFixed(2)} <span class="glossary-term-highlight" data-glossary-key="years">years</span></td></tr>`;
        }
        if (comet.absolute_magnitude) {
            html += `<tr><td><span class="glossary-term-highlight" data-glossary-key="magnitude">Absolute Magnitude</span>:</td><td class="text-end fw-bold">${parseFloat(comet.absolute_magnitude).toFixed(1)}</td></tr>`;
        }
        if (comet.slope_parameter) {
            html += `<tr><td><span class="glossary-term-highlight" data-glossary-key="slope_parameter">Slope Parameter</span>:</td><td class="text-end fw-bold">${parseFloat(comet.slope_parameter).toFixed(1)}</td></tr>`;
        }
        if (comet.argument_of_perihelion != null) {
            html += `<tr><td><span class="glossary-term-highlight" data-glossary-key="argument_of_perihelion">Argument of Perihelion</span>:</td><td class="text-end fw-bold">${parseFloat(comet.argument_of_perihelion).toFixed(2)}°</td></tr>`;
        }
        if (comet.longitude_ascending_node != null) {
            html += `<tr><td><span class="glossary-term-highlight" data-glossary-key="longitude_ascending_node">Longitude of Node</span>:</td><td class="text-end fw-bold">${parseFloat(comet.longitude_ascending_node).toFixed(2)}°</td></tr>`;
        }
        if (comet.epoch) {
            html += `<tr><td><span class="glossary-term-highlight" data-glossary-key="epoch">Epoch</span>:</td><td class="text-end fw-bold">${comet.epoch}</td></tr>`;
        }
        
        html += '</table>';
        html += '</div></div></div>';
        
        // Ephemeris Table
        html += '<div class="col-md-6 mb-4">';
        html += '<div class="card h-100" style="background: var(--bg-header); border: 1px solid var(--border-color);">';
        html += '<div class="card-header">';
        html += '<h6 class="mb-0"><i class="fas fa-table me-2"></i><span class="glossary-term-highlight" data-glossary-key="ephemeris">Ephemeris Data</span></h6>';
        html += '</div>';
        html += '<div class="card-body p-0">';
        
        if (ephemeris.length > 0) {
            // Get current ephemeris (most recent past date)
            const now = new Date();
            const pastEphemeris = ephemeris.filter(eph => new Date(eph.date_utc) <= now).slice(-1)[0];
            const futureEphemeris = ephemeris.filter(eph => new Date(eph.date_utc) > now)[0];
            
            // Show current position if available
            if (pastEphemeris) {
                html += '<div class="p-3 border-bottom">';
                html += '<h6 class="small mb-2"><span class="glossary-term-highlight" data-glossary-key="current_position">Current Position</span></h6>';
                html += '<div class="row g-2 small">';
                html += `<div class="col-6"><strong><span class="glossary-term-highlight" data-glossary-key="ra">RA</span>:</strong> ${parseFloat(pastEphemeris.ra).toFixed(4)}°</div>`;
                html += `<div class="col-6"><strong><span class="glossary-term-highlight" data-glossary-key="dec">Dec</span>:</strong> ${parseFloat(pastEphemeris.dec).toFixed(4)}°</div>`;
                if (pastEphemeris.magnitude != null) {
                    html += `<div class="col-6"><strong><span class="glossary-term-highlight" data-glossary-key="magnitude">Magnitude</span>:</strong> ${parseFloat(pastEphemeris.magnitude).toFixed(1)}</div>`;
                }
                if (pastEphemeris.delta != null) {
                    html += `<div class="col-6"><strong><span class="glossary-term-highlight" data-glossary-key="distance">Distance</span>:</strong> ${parseFloat(pastEphemeris.delta).toFixed(3)} <span class="glossary-term-highlight" data-glossary-key="au">AU</span></div>`;
                }
                html += '</div>';
                html += '</div>';
            }
            
            html += '<div style="max-height: 400px; overflow-y: auto;">';
            html += '<table class="table table-sm table-hover mb-0">';
            html += '<thead class="table-secondary sticky-top">';
            html += '<tr><th style="font-size: 0.85rem;">Date</th><th style="font-size: 0.85rem;"><span class="glossary-term-highlight" data-glossary-key="ra">RA</span></th><th style="font-size: 0.85rem;"><span class="glossary-term-highlight" data-glossary-key="dec">Dec</span></th><th style="font-size: 0.85rem;"><span class="glossary-term-highlight" data-glossary-key="magnitude">Mag</span></th><th style="font-size: 0.85rem;"><span class="glossary-term-highlight" data-glossary-key="distance">Dist</span></th></tr>';
            html += '</thead><tbody>';
            
            ephemeris.forEach(eph => {
                const date = eph.date_utc ? new Date(eph.date_utc) : null;
                const isPast = date && date <= now;
                const rowClass = isPast ? '' : 'table-info';
                const ra = eph.ra != null ? parseFloat(eph.ra).toFixed(2) : 'N/A';
                const dec = eph.dec != null ? parseFloat(eph.dec).toFixed(2) : 'N/A';
                const mag = eph.magnitude != null ? parseFloat(eph.magnitude).toFixed(1) : 'N/A';
                const delta = eph.delta != null ? parseFloat(eph.delta).toFixed(3) + ' <span class="glossary-term-highlight" data-glossary-key="au">AU</span>' : 'N/A';
                
                html += `<tr class="${rowClass}">`;
                html += `<td style="font-size: 0.85rem;">${date ? date.toLocaleDateString() : 'N/A'}</td>`;
                html += `<td style="font-size: 0.85rem;">${ra}</td>`;
                html += `<td style="font-size: 0.85rem;">${dec}</td>`;
                html += `<td style="font-size: 0.85rem;">${mag}</td>`;
                html += `<td style="font-size: 0.85rem;">${delta}</td>`;
                html += `</tr>`;
            });
            
            html += '</tbody></table>';
            html += '</div>';
        } else {
            html += '<div class="p-3 text-center text-muted">';
            html += '<i class="fas fa-info-circle me-2"></i>No ephemeris data available';
            html += '</div>';
        }
        
        html += '</div></div></div>';
        html += '</div>'; // End main content row
        
        // Astronomer's Telegram Articles Section
        html += '<div class="row mt-4">';
        html += '<div class="col-12">';
        html += '<div class="card" style="background: var(--bg-header); border: 1px solid var(--border-color);">';
        html += '<div class="card-header">';
        html += '<h5 class="mb-0"><i class="fas fa-satellite me-2"></i>Astronomer\'s Telegram Articles about 3I/Atlas</h5>';
        html += '<small class="text-muted">Articles from <a href="https://www.astronomerstelegram.org" target="_blank" class="text-decoration-none">The Astronomer\'s Telegram</a> mentioning 3I/Atlas</small>';
        html += '</div>';
        html += '<div class="card-body">';
        html += '<div id="comet-atlas-atel-articles" class="row g-3">';
        html += '<div class="col-12 text-center text-muted py-4">';
        html += '<i class="fas fa-spinner fa-spin me-2"></i>Loading articles...';
        html += '</div>';
        html += '</div>';
        html += '</div>';
        html += '</div>';
        html += '</div>';
        html += '</div>';
        
        $('#comet-atlas-data').html(html);
        
        // Load Astronomer's Telegram articles for 3I/Atlas
        loadCometAtlasAtelArticles();
        
        // Attach lightbox click handlers to comet gallery images
        $('#comet-images-gallery .comet-gallery-image, #comet-images-gallery .comet-gallery-item').off('click.comet-lightbox').on('click.comet-lightbox', function(e) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            
            const $img = $(this).is('img') ? $(this) : $(this).find('.comet-gallery-image');
            // Try multiple ways to get the image URL (data attribute, src attribute)
            const imgUrl = $img.attr('data-img-url') || $img.data('img-url') || $img.attr('src');
            const imgTitle = $img.attr('data-img-title') || $img.data('img-title') || 'Comet Image';
            
            if (!imgUrl) {
                console.warn('No image URL found for comet image');
                return;
            }
            
            // If it's a relative URL, make it absolute
            let absoluteUrl = imgUrl;
            if (imgUrl.startsWith('/')) {
                // Already absolute from root
            } else if (!imgUrl.startsWith('http://') && !imgUrl.startsWith('https://')) {
                // Relative URL, make it absolute
                const base = window.location.origin;
                absoluteUrl = base + (imgUrl.startsWith('/') ? '' : '/') + imgUrl;
            }
            
            // Use openImageViewer for direct zoom capabilities (skip default lightbox)
            if (typeof window.openImageViewer === 'function') {
                try {
                    window.openImageViewer(absoluteUrl, imgTitle);
                } catch (error) {
                    console.error('Error opening image viewer:', error);
                    // Fallback to openLightbox
                    if (window.openLightbox) {
                        window.openLightbox(null, 'image', absoluteUrl, imgTitle);
                    }
                }
            } else if (window.openLightbox) {
                // Fallback to openLightbox
                window.openLightbox(null, 'image', absoluteUrl, imgTitle);
            } else {
                // Last resort: open in new tab
                window.open(absoluteUrl, '_blank');
            }
        });
        
        // Initialize glossary tooltips after a short delay
        setTimeout(() => {
            if (typeof window.loadGlossary === 'function' && (!window.glossaryData || Object.keys(window.glossaryData).length === 0)) {
                window.loadGlossary();
            }
            setTimeout(() => {
                if (typeof window.highlightGlossaryTerms === 'function') {
                    window.highlightGlossaryTerms();
                }
                $('.glossary-term-highlight[data-glossary-key]').each(function() {
                    const key = $(this).data('glossary-key');
                    if (key && window.glossaryData && window.glossaryData[key] && !$(this).data('tooltip-attached')) {
                        if (typeof window.attachGlossaryTooltip === 'function') {
                            window.attachGlossaryTooltip($(this), window.glossaryData[key]);
                            $(this).data('tooltip-attached', true);
                        }
                    }
                });
            }, 200);
        }, 100);
    };
    
    // Load Astronomer's Telegram articles related to 3I/Atlas
    function loadCometAtlasAtelArticles() {
        $.ajax({
            url: 'api/get_astronomers_telegram_atlas.php',
            method: 'GET',
            dataType: 'json',
            cache: false,
            success: function(response) {
                if (response.success && response.data && response.data.length > 0) {
                    renderCometAtlasAtelArticles(response.data);
                } else {
                    $('#comet-atlas-atel-articles').html(
                        '<div class="col-12 text-center text-muted py-4">' +
                        '<i class="fas fa-info-circle me-2"></i>No Astronomer\'s Telegram articles found about 3I/Atlas.' +
                        '</div>'
                    );
                }
            },
            error: function(xhr, status, error) {
                console.error('Error loading Astronomer\'s Telegram articles for 3I/Atlas:', status, error);
                $('#comet-atlas-atel-articles').html(
                    '<div class="col-12 text-center text-danger py-4">' +
                    '<i class="fas fa-exclamation-triangle me-2"></i>Error loading articles. Please try again later.' +
                    '</div>'
                );
            }
        });
    }
    
    // Render Astronomer's Telegram articles for 3I/Atlas
    function renderCometAtlasAtelArticles(articles) {
        const $container = $('#comet-atlas-atel-articles');
        if (!$container.length) {
            return;
        }
        
        if (!articles || articles.length === 0) {
            $container.html(
                '<div class="col-12 text-center text-muted py-4">' +
                '<i class="fas fa-info-circle me-2"></i>No articles found about 3I/Atlas.' +
                '</div>'
            );
            return;
        }
        
        let html = '';
        
        articles.forEach(function(article) {
            const publishedDate = article.published_at ? new Date(article.published_at) : null;
            const dateStr = publishedDate ? publishedDate.toLocaleDateString() : 'Date unknown';
            
            html += '<div class="col-12 col-md-6 col-lg-4">';
            html += '<div class="card h-100 shadow-sm border-0" style="background: var(--bg-secondary); border: 1px solid var(--border-color) !important;">';
            html += '<div class="card-body d-flex flex-column">';
            
            // Telegram number badge
            html += '<div class="mb-2">';
            html += '<span class="badge bg-primary">ATel #' + article.telegram_number + '</span>';
            if (publishedDate) {
                html += '<small class="text-muted ms-2">' + dateStr + '</small>';
            }
            html += '</div>';
            
            // Title
            html += '<h6 class="card-title mb-2" style="font-size: 0.9rem; line-height: 1.3;">';
            html += '<a href="' + (article.link_url || '#') + '" target="_blank" rel="noopener noreferrer" class="text-decoration-none" style="color: var(--text-primary);">';
            html += (article.title || 'Astronomer\'s Telegram Article').substring(0, 150);
            if (article.title && article.title.length > 150) {
                html += '...';
            }
            html += '</a>';
            html += '</h6>';
            
            // Description if available
            if (article.description) {
                html += '<p class="card-text small text-muted mb-2" style="font-size: 0.8rem; line-height: 1.4;">';
                html += article.description.substring(0, 200);
                if (article.description.length > 200) {
                    html += '...';
                }
                html += '</p>';
            }
            
            // Authors if available
            if (article.authors) {
                html += '<p class="small text-muted mb-2" style="font-size: 0.75rem;">';
                html += '<i class="fas fa-user me-1"></i>' + article.authors.substring(0, 100);
                if (article.authors.length > 100) {
                    html += '...';
                }
                html += '</p>';
            }
            
            // Read more link
            html += '<div class="mt-auto pt-2">';
            html += '<a href="' + (article.link_url || '#') + '" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline-primary">';
            html += '<i class="fas fa-external-link-alt me-1"></i>Read Full Article';
            html += '</a>';
            html += '</div>';
            
            html += '</div>'; // card-body
            html += '</div>'; // card
            html += '</div>'; // col
        });
        
        $container.html(html);
    }
    
    window.renderVisibleComets = function(comets) {
        // Inject aggressive CSS overrides to ensure styles apply
        if (!$('#comet-card-styles').length) {
            $('head').append(`
                <style id="comet-card-styles">
                    .comet-card .alert,
                    .comet-card .alert.alert-warning,
                    .comet-card .alert.alert-info,
                    .comet-card .alert.alert-success,
                    .comet-card .alert.alert-secondary {
                        background-color: var(--bg-header) !important;
                        border-color: var(--border-color) !important;
                        color: var(--text-primary) !important;
                    }
                    .comet-card .alert *,
                    .comet-card .alert.alert-warning *,
                    .comet-card .alert.alert-info * {
                        color: var(--text-primary) !important;
                    }
                    .comet-card .alert .glossary-term-highlight {
                        color: var(--text-primary) !important;
                    }
                    .comet-card .alert i,
                    .comet-card .alert .fas,
                    .comet-card .alert .fa {
                        color: var(--text-muted) !important;
                    }
                    .comet-card .d-flex.flex-column .glossary-term-highlight,
                    .comet-card .row .col-6 .glossary-term-highlight {
                        color: var(--text-muted) !important;
                    }
                    .comet-card .d-flex.flex-column .fw-bold,
                    .comet-card .d-flex.flex-column .fw-bold .glossary-term-highlight {
                        color: var(--text-primary) !important;
                    }
                    .comet-card .btn,
                    .comet-card .btn.btn-sm,
                    .comet-card a.btn {
                        color: var(--text-secondary) !important;
                        border-color: var(--border-color) !important;
                        background-color: transparent !important;
                    }
                    .comet-card .btn i,
                    .comet-card .btn .fas,
                    .comet-card .btn .fa {
                        color: var(--text-secondary) !important;
                    }
                    .comet-card .fa-calendar-alt,
                    .comet-card .fa-map-marker-alt,
                    .comet-card .fa-star,
                    .comet-card .fa-ruler {
                        color: var(--text-muted) !important;
                    }
                </style>
            `);
        }
        
        if (comets.length === 0) {
            $('#visible-comets-list').html(`
                <div class="alert alert-info text-center py-5">
                    <i class="fas fa-comet fa-3x mb-3 text-muted"></i>
                    <h5>No visible comets found</h5>
                    <p class="text-muted mb-0">The database is being updated. Check back soon!</p>
                    <small class="text-muted d-block mt-2">Last updated: ${new Date().toLocaleString()}</small>
                </div>
            `);
            return;
        }
        
        let html = `
            <div class="mb-3">
                <div>
                    <h6 class="mb-0"><i class="fas fa-star me-2"></i>Showing ${comets.length} visible comet${comets.length !== 1 ? 's' : ''}</h6>
                    <small class="text-muted">Data updated from COBS and JPL Horizons</small>
                </div>
            </div>
            <div class="comet-list row g-3">
        `;
        
        comets.slice(0, 18).forEach((comet, index) => {
            // Get current ephemeris
            const currentEph = comet.current_ephemeris || {};
            const recentEph = comet.recent_ephemeris || [];
            
            // Calculate perihelion status
            let perihelionInfo = '';
            if (comet.perihelion_time) {
                const periDate = new Date(comet.perihelion_time);
                const now = new Date();
                const daysUntil = Math.ceil((periDate - now) / (1000 * 60 * 60 * 24));
                const isPast = daysUntil < 0;
                const statusClass = isPast ? 'text-success' : (daysUntil <= 30 ? 'text-warning' : 'text-muted');
                perihelionInfo = `<span class="${statusClass}">${periDate.toLocaleDateString()} ${isPast ? `(${Math.abs(daysUntil)} days ago)` : `(in ${daysUntil} days)`}</span>`;
            }
            
            // Only show image if we actually have one
            let cometImageUrl = '';
            let hasImage = false;
            if (comet.image_url) {
                cometImageUrl = comet.image_url;
                hasImage = true;
            }
            
            // Use unique ID for each comet's accordion
            const uniqueId = `comet-accordion-${comet.id || index}`;
            const detailsId = `comet-details-${comet.id || index}`;
            const ephemerisId = `comet-ephemeris-${comet.id || index}`;
            
            html += '<div class="col-12 col-md-6 col-lg-4">';
            html += '<div class="comet-card card h-100" style="border: 1px solid var(--border-color); transition: all 0.3s ease;">';
            
            // Comet Image Section (ONLY if we have an actual image)
            if (hasImage && cometImageUrl) {
                html += `<div class="comet-image-container" style="height: 200px; position: relative; overflow: hidden; cursor: pointer;" onclick="window.open('${comet.source_url || ''}', '_blank')" title="Click to view on COBS">`;
                html += `<img src="${cometImageUrl}" alt="${comet.name || comet.designation}" class="img-fluid" style="width: 100%; height: 100%; object-fit: cover;" onerror="this.style.display='none';">`;
                html += '</div>';
            }
            
            // Card Body
            html += '<div class="card-body">';
            
            // Header
            html += '<div class="d-flex justify-content-between align-items-start mb-2">';
            html += '<div class="flex-grow-1">';
            html += `<h5 class="mb-1" style="color: var(--text-primary); font-weight: 600; font-size: 1.1rem;">${comet.name || comet.designation}</h5>`;
            // Only show designation if it's different from name and not redundant
            // Check if designation is already part of the name to avoid duplication
            const nameLower = (comet.name || '').toLowerCase();
            const designationLower = (comet.designation || '').toLowerCase();
            if (comet.designation && 
                comet.designation !== comet.name && 
                !nameLower.includes(designationLower) &&
                !designationLower.includes(nameLower)) {
                html += `<small class="text-muted d-block" style="font-size: 0.85rem;">${comet.designation}</small>`;
            }
            html += '</div>';
            // Always show link if source_url exists, otherwise show a generic COBS search link
            if (comet.source_url) {
                html += `<a href="${comet.source_url}" target="_blank" class="btn btn-sm" title="View on COBS" style="color: var(--text-secondary) !important; border: 1px solid var(--border-color) !important; background: transparent !important; padding: 0.25rem 0.5rem; text-decoration: none;">`;
                html += '<i class="fas fa-external-link-alt" style="color: var(--text-secondary) !important;"></i>';
                html += '</a>';
            } else if (comet.designation) {
                // Try to construct COBS URL from designation
                const cobsUrl = `https://www.cobs.si/search/?q=${encodeURIComponent(comet.designation)}`;
                html += `<a href="${cobsUrl}" target="_blank" class="btn btn-sm" title="Search on COBS" style="color: var(--text-secondary) !important; border: 1px solid var(--border-color) !important; background: transparent !important; padding: 0.25rem 0.5rem; text-decoration: none;">`;
                html += '<i class="fas fa-external-link-alt" style="color: var(--text-secondary) !important;"></i>';
                html += '</a>';
            }
            html += '</div>';
            
            // Current Position (if available)
            if (currentEph.ra != null && currentEph.dec != null) {
                const magnitude = currentEph.magnitude != null ? parseFloat(currentEph.magnitude) : null;
                let visibilityClass = 'info';
                let visibilityText = 'Faint';
                
                if (magnitude !== null) {
                    if (magnitude <= 6) {
                        visibilityClass = 'success';
                        visibilityText = 'Naked Eye';
                    } else if (magnitude <= 9) {
                        visibilityClass = 'warning';
                        visibilityText = 'Binoculars';
                    } else if (magnitude <= 12) {
                        visibilityClass = 'info';
                        visibilityText = 'Telescope';
                    } else {
                        visibilityClass = 'secondary';
                        visibilityText = 'Large Scope';
                    }
                }
                
                html += `<div class="alert alert-${visibilityClass} py-2 px-3 mb-3" style="font-size: 0.85rem; background-color: var(--bg-header) !important; border: 1px solid var(--border-color) !important; color: var(--text-primary) !important;">`;
                html += '<div class="d-flex justify-content-between align-items-start mb-2">';
                html += '<div><i class="fas fa-map-marker-alt me-1" style="color: var(--text-muted) !important;"></i><strong style="color: var(--text-primary) !important;"><span class="glossary-term-highlight" data-glossary-key="current_position" style="color: var(--text-primary) !important;">Current Position</span>:</strong></div>';
                if (magnitude !== null) {
                    html += `<span class="badge bg-${visibilityClass}">${visibilityText}</span>`;
                }
                html += '</div>';
                html += `<div class="mt-1" style="color: var(--text-primary) !important;"><span class="glossary-term-highlight" data-glossary-key="ra" style="color: var(--text-primary) !important;">RA</span>: <strong style="color: var(--text-primary) !important;">${parseFloat(currentEph.ra).toFixed(2)}°</strong> | <span class="glossary-term-highlight" data-glossary-key="dec" style="color: var(--text-primary) !important;">Dec</span>: <strong style="color: var(--text-primary) !important;">${parseFloat(currentEph.dec).toFixed(2)}°</strong></div>`;
                if (magnitude !== null) {
                    html += `<div style="color: var(--text-primary) !important;"><i class="fas fa-star me-1" style="color: var(--text-muted) !important;"></i><span class="glossary-term-highlight" data-glossary-key="magnitude" style="color: var(--text-primary) !important;">Apparent Magnitude</span>: <strong style="color: var(--text-primary) !important;">${magnitude.toFixed(1)}</strong> <span style="color: var(--text-muted) !important;">(${visibilityText.toLowerCase()})</span></div>`;
                }
                if (currentEph.delta != null) {
                    html += `<div style="color: var(--text-primary) !important;"><i class="fas fa-ruler me-1" style="color: var(--text-muted) !important;"></i><span class="glossary-term-highlight" data-glossary-key="distance" style="color: var(--text-primary) !important;">Distance from Earth</span>: <strong style="color: var(--text-primary) !important;">${parseFloat(currentEph.delta).toFixed(3)}</strong> <span class="glossary-term-highlight" data-glossary-key="au" style="color: var(--text-primary) !important;">AU</span></div>`;
                }
                html += '</div>';
            } else {
                // Show placeholder when ephemeris is not available
                html += '<div class="alert alert-secondary py-2 px-3 mb-3" style="font-size: 0.85rem;">';
                html += '<div><i class="fas fa-info-circle me-1"></i><em>Position data updating...</em></div>';
                html += '<small class="text-muted">Ephemeris data will appear once calculations complete</small>';
                html += '</div>';
            }
            
            // Key Stats Grid
            html += '<div class="row g-2 mb-3">';
            
            // Perihelion Distance
            if (comet.perihelion_distance != null) {
                html += '<div class="col-6">';
                html += '<div class="d-flex flex-column text-center p-2 rounded" style="background-color: var(--bg-header); border: 1px solid var(--border-color); min-height: 70px; justify-content: center;">';
                html += '<div class="small mb-2" style="color: var(--text-muted) !important; min-height: 1.2em; display: flex; align-items: center; justify-content: center;"><span class="glossary-term-highlight" data-glossary-key="perihelion_distance" style="color: var(--text-muted) !important;">Perihelion</span></div>';
                html += `<div class="fw-bold" style="color: var(--text-primary) !important; line-height: 1.2;">${parseFloat(comet.perihelion_distance).toFixed(3)} <span class="glossary-term-highlight" data-glossary-key="au" style="color: var(--text-primary) !important;">AU</span></div>`;
                html += '</div>';
                html += '</div>';
            }
            
            // Absolute Magnitude
            if (comet.absolute_magnitude != null) {
                html += '<div class="col-6">';
                html += '<div class="d-flex flex-column text-center p-2 rounded" style="background-color: var(--bg-header); border: 1px solid var(--border-color); min-height: 70px; justify-content: center;">';
                html += '<div class="small mb-2" style="color: var(--text-muted) !important; min-height: 1.2em; display: flex; align-items: center; justify-content: center;"><span class="glossary-term-highlight" data-glossary-key="magnitude" style="color: var(--text-muted) !important;">Absolute Mag</span></div>';
                html += `<div class="fw-bold" style="color: var(--text-primary) !important; line-height: 1.2;">${parseFloat(comet.absolute_magnitude).toFixed(1)}</div>`;
                html += '</div>';
                html += '</div>';
            }
            
            // Orbital Period
            if (comet.orbital_period != null) {
                html += '<div class="col-6">';
                html += '<div class="d-flex flex-column text-center p-2 rounded" style="background-color: var(--bg-header); border: 1px solid var(--border-color); min-height: 70px; justify-content: center;">';
                html += '<div class="small mb-2" style="color: var(--text-muted) !important; min-height: 1.2em; display: flex; align-items: center; justify-content: center;"><span class="glossary-term-highlight" data-glossary-key="orbital_period" style="color: var(--text-muted) !important;">Orbital Period</span></div>';
                html += `<div class="fw-bold" style="color: var(--text-primary) !important; line-height: 1.2;">${parseFloat(comet.orbital_period).toFixed(1)} <span class="glossary-term-highlight" data-glossary-key="years" style="color: var(--text-primary) !important;">yrs</span></div>`;
                html += '</div>';
                html += '</div>';
            }
            
            // Eccentricity
            if (comet.eccentricity != null) {
                html += '<div class="col-6">';
                html += '<div class="d-flex flex-column text-center p-2 rounded" style="background-color: var(--bg-header); border: 1px solid var(--border-color); min-height: 70px; justify-content: center;">';
                html += '<div class="small mb-2" style="color: var(--text-muted) !important; min-height: 1.2em; display: flex; align-items: center; justify-content: center;"><span class="glossary-term-highlight" data-glossary-key="eccentricity" style="color: var(--text-muted) !important;">Eccentricity</span></div>';
                html += `<div class="fw-bold" style="color: var(--text-primary) !important; line-height: 1.2;">${parseFloat(comet.eccentricity).toFixed(4)}</div>`;
                html += '</div>';
                html += '</div>';
            }
            
            // Show message if no stats available
            if (!comet.perihelion_distance && !comet.absolute_magnitude && !comet.orbital_period && !comet.eccentricity) {
                html += '<div class="col-12">';
                html += '<div class="text-center p-3" style="background-color: var(--bg-header); border-radius: 4px;">';
                html += '<i class="fas fa-hourglass-half fa-2x mb-2 text-muted"></i>';
                html += '<div class="text-muted" style="font-size: 0.85rem;">Orbital data processing...</div>';
                html += '<small class="text-muted">Data will appear after next update cycle</small>';
                html += '</div>';
                html += '</div>';
            }
            
            html += '</div>'; // End row
            
            // Perihelion Time
            if (perihelionInfo) {
                html += '<div class="mb-2" style="color: var(--text-primary) !important;">';
                html += '<i class="fas fa-calendar-alt me-1" style="color: var(--text-muted) !important; display: inline-block;"></i>';
                html += '<small style="color: var(--text-primary) !important;"><span class="glossary-term-highlight" data-glossary-key="perihelion_time" style="color: var(--text-primary) !important;">Perihelion</span>: </small>';
                html += perihelionInfo;
                html += '</div>';
            }
            
            // Collapsible Details Section
            html += `<div class="accordion accordion-flush mt-2" id="${uniqueId}">`;
            html += '<div class="accordion-item" style="background: transparent; border: none;">';
            html += '<h2 class="accordion-header">';
            html += `<button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#${detailsId}" aria-expanded="false" style="font-size: 0.85rem; padding: 0.5rem; background: var(--bg-header);">`;
            html += '<i class="fas fa-info-circle me-2"></i>Additional Details';
            html += '</button>';
            html += '</h2>';
            html += `<div id="${detailsId}" class="accordion-collapse collapse" data-bs-parent="#${uniqueId}">`;
            html += '<div class="accordion-body p-2" style="font-size: 0.85rem;">';
            html += '<table class="table table-sm table-borderless mb-0">';
            
            let hasDetails = false;
            if (comet.inclination != null) {
                html += `<tr><td style="width: 50%;"><span class="glossary-term-highlight" data-glossary-key="inclination">Inclination</span>:</td><td class="text-muted">${parseFloat(comet.inclination).toFixed(2)}°</td></tr>`;
                hasDetails = true;
            }
            if (comet.semi_major_axis != null) {
                html += `<tr><td><span class="glossary-term-highlight" data-glossary-key="semi_major_axis">Semi-Major Axis</span>:</td><td class="text-muted">${parseFloat(comet.semi_major_axis).toFixed(2)} AU</td></tr>`;
                hasDetails = true;
            }
            if (comet.argument_of_perihelion != null) {
                html += `<tr><td><span class="glossary-term-highlight" data-glossary-key="argument_of_perihelion">Argument of Perihelion</span>:</td><td class="text-muted">${parseFloat(comet.argument_of_perihelion).toFixed(2)}°</td></tr>`;
                hasDetails = true;
            }
            if (comet.longitude_ascending_node != null) {
                html += `<tr><td><span class="glossary-term-highlight" data-glossary-key="longitude_ascending_node">Longitude of Node</span>:</td><td class="text-muted">${parseFloat(comet.longitude_ascending_node).toFixed(2)}°</td></tr>`;
                hasDetails = true;
            }
            if (comet.slope_parameter != null) {
                html += `<tr><td><span class="glossary-term-highlight" data-glossary-key="slope_parameter">Slope Parameter</span>:</td><td class="text-muted">${parseFloat(comet.slope_parameter).toFixed(1)}</td></tr>`;
                hasDetails = true;
            }
            if (comet.epoch) {
                html += `<tr><td><span class="glossary-term-highlight" data-glossary-key="epoch">Epoch</span>:</td><td class="text-muted">${comet.epoch}</td></tr>`;
                hasDetails = true;
            }
            
            if (!hasDetails) {
                html += '<tr><td colspan="2" class="text-muted text-center">No additional details available</td></tr>';
            }
            
            html += '</table>';
            html += '</div>';
            html += '</div>';
            html += '</div>';
            
            // Recent Ephemeris (if available)
            if (recentEph.length > 0) {
                // Separate past and future ephemeris
                const now = new Date();
                const pastEph = recentEph.filter(eph => {
                    if (!eph.date_utc) return false;
                    return new Date(eph.date_utc) <= now;
                }).reverse();
                const futureEph = recentEph.filter(eph => {
                    if (!eph.date_utc) return false;
                    return new Date(eph.date_utc) > now;
                });
                
                html += '<div class="accordion-item" style="background: transparent; border: none;">';
                html += '<h2 class="accordion-header">';
                html += `<button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#${ephemerisId}" aria-expanded="false" style="font-size: 0.85rem; padding: 0.5rem; background: var(--bg-header);">`;
                html += `<i class="fas fa-table me-2"></i><span class="glossary-term-highlight" data-glossary-key="ephemeris">Recent Ephemeris</span> <span class="badge bg-secondary ms-2">${recentEph.length}</span>`;
                html += '</button>';
                html += '</h2>';
                html += `<div id="${ephemerisId}" class="accordion-collapse collapse" data-bs-parent="#${uniqueId}">`;
                html += '<div class="accordion-body p-2">';
                
                // Show both past and future in tabs or sections
                if (futureEph.length > 0) {
                    html += '<div class="mb-2">';
                    html += '<small class="text-success"><i class="fas fa-arrow-up me-1"></i><strong>Upcoming:</strong></small>';
                    html += '</div>';
                }
                
                html += '<div style="max-height: 250px; overflow-y: auto;">';
                html += '<table class="table table-sm table-hover mb-0" style="font-size: 0.75rem;">';
                html += '<thead class="sticky-top" style="background-color: var(--bg-header);"><tr>';
                html += '<th>Date</th>';
                html += '<th><span class="glossary-term-highlight" data-glossary-key="ra">RA</span></th>';
                html += '<th><span class="glossary-term-highlight" data-glossary-key="dec">Dec</span></th>';
                html += '<th><span class="glossary-term-highlight" data-glossary-key="magnitude">Mag</span></th>';
                html += '<th><span class="glossary-term-highlight" data-glossary-key="distance">Dist (AU)</span></th>';
                html += '</tr></thead><tbody>';
                
                recentEph.forEach(eph => {
                    const date = eph.date_utc ? new Date(eph.date_utc) : null;
                    const isFuture = date && date > now;
                    const rowClass = isFuture ? 'table-info' : '';
                    const dateStr = date ? date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}) : 'N/A';
                    const ra = eph.ra != null ? parseFloat(eph.ra).toFixed(2) : 'N/A';
                    const dec = eph.dec != null ? parseFloat(eph.dec).toFixed(2) : 'N/A';
                    const mag = eph.magnitude != null ? parseFloat(eph.magnitude).toFixed(1) : 'N/A';
                    const delta = eph.delta != null ? parseFloat(eph.delta).toFixed(3) : 'N/A';
                    const futureBadge = isFuture ? ' <span class="badge bg-info bg-opacity-25">Future</span>' : '';
                    html += `<tr class="${rowClass}"><td>${dateStr}${futureBadge}</td><td>${ra}</td><td>${dec}</td><td>${mag}</td><td>${delta}</td></tr>`;
                });
                
                html += '</tbody></table>';
                html += '</div>';
                
                if (recentEph.length === 0) {
                    html += '<div class="text-center text-muted py-2">';
                    html += '<small>No ephemeris data available yet</small>';
                    html += '</div>';
                }
                
                html += '</div>';
                html += '</div>';
                html += '</div>';
            } else {
                // Show ephemeris section even when empty, but indicate it's loading
                html += '<div class="accordion-item" style="background: transparent; border: none;">';
                html += '<h2 class="accordion-header">';
                html += `<button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#${ephemerisId}" aria-expanded="false" style="font-size: 0.85rem; padding: 0.5rem; background: var(--bg-header);" disabled>`;
                html += '<i class="fas fa-hourglass-half me-2"></i><span class="glossary-term-highlight" data-glossary-key="ephemeris">Ephemeris</span> <span class="badge bg-secondary ms-2">Updating...</span>';
                html += '</button>';
                html += '</h2>';
                html += '</div>';
            }
            
            html += '</div>'; // End accordion
            
            // Last updated indicator
            if (comet.updated_at) {
                const updatedDate = new Date(comet.updated_at);
                const daysSinceUpdate = Math.floor((new Date() - updatedDate) / (1000 * 60 * 60 * 24));
                let freshnessBadge = '';
                if (daysSinceUpdate === 0) {
                    freshnessBadge = '<span class="badge bg-success bg-opacity-50 ms-1">Today</span>';
                } else if (daysSinceUpdate <= 7) {
                    freshnessBadge = `<span class="badge bg-info bg-opacity-50 ms-1">${daysSinceUpdate}d ago</span>`;
                } else {
                    freshnessBadge = `<span class="badge bg-secondary bg-opacity-50 ms-1">${daysSinceUpdate}d ago</span>`;
                }
                html += `<div class="mt-2 text-end"><small class="text-muted">Updated: ${updatedDate.toLocaleDateString()}${freshnessBadge}</small></div>`;
            }
            
            html += '</div>'; // End card-body
            html += '</div>'; // End card
            html += '</div>'; // End col
        });
        
        html += '</div>'; // End comet-list row
        
        // Add footer with data source info
        html += `
            <div class="mt-4 text-center">
                <small class="text-muted">
                    <i class="fas fa-info-circle me-1"></i>
                    Data sources: <a href="https://www.cobs.si" target="_blank" class="text-decoration-none">COBS</a> | 
                    <a href="https://ssd.jpl.nasa.gov/horizons/" target="_blank" class="text-decoration-none">JPL Horizons</a>
                    <br>
                    Magnitude visibility: &lt;6 (Naked Eye), 6-9 (Binoculars), 9-12 (Telescope), &gt;12 (Large Scope)
                </small>
            </div>
        `;
        
        $('#visible-comets-list').html(html);
        
        // Reinitialize tooltips and glossary highlights
        setTimeout(() => {
            // Ensure glossary data is loaded first
            if (typeof window.loadGlossary === 'function' && (!window.glossaryData || Object.keys(window.glossaryData).length === 0)) {
                window.loadGlossary();
            }
            
            // Wait a bit for glossary to load, then attach tooltips
            setTimeout(() => {
                if (typeof window.highlightGlossaryTerms === 'function') {
                    window.highlightGlossaryTerms();
                }
                
                // Also manually attach tooltips to all glossary highlights
                $('.glossary-term-highlight[data-glossary-key]').each(function() {
                    const key = $(this).data('glossary-key');
                    if (key && window.glossaryData && window.glossaryData[key] && !$(this).data('tooltip-attached')) {
                        if (typeof window.attachGlossaryTooltip === 'function') {
                            window.attachGlossaryTooltip($(this), window.glossaryData[key]);
                            $(this).data('tooltip-attached', true);
                        }
                    }
                });
            }, 200);
        }, 100);
        
        // Add hover effects
        $('.comet-card').hover(
            function() {
                $(this).css({
                    'transform': 'translateY(-2px)',
                    'box-shadow': '0 4px 12px rgba(0, 0, 0, 0.15)'
                });
            },
            function() {
                $(this).css({
                    'transform': 'translateY(0)',
                    'box-shadow': 'none'
                });
            }
        );
    };
    
    // Refresh button handler for visible comets
    $(document).on('click', '#btn-refresh-visible-comets', function(e) {
        e.preventDefault();
        e.stopPropagation();
        
        const $btn = $(this);
        const $icon = $btn.find('i');
        
        // Disable button and show loading state
        $btn.prop('disabled', true);
        $icon.addClass('fa-spin');
        
        // Show loading message
        $('#visible-comets-list').html(`
            <div class="text-center text-muted py-4">
                <i class="fas fa-spinner fa-spin fa-2x mb-3"></i>
                <div>Refreshing comet data...</div>
            </div>
        `);
        
        // Force refresh by calling loadVisibleComets with forceRefresh=true
        window.loadVisibleComets(true);
        
        // Re-enable button after a delay
        setTimeout(() => {
            $btn.prop('disabled', false);
            $icon.removeClass('fa-spin');
        }, 3000);
    });
})();

