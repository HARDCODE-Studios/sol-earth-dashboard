/**
 * Solar Images Component
 * Handles loading and rendering of solar images and SOHO GIFs
 */
(function() {
    'use strict';
    
    // State - store all images for gallery
    let allSolarImages = [];
    
    // Helper function to format summary timestamp (copied from dashboard.js)
    function formatSummaryTimestamp(utcString) {
        // Use parseUtcToDate from dashboard.js if available, otherwise create a simple version
        const parseUtcToDate = window.parseUtcToDate || function(utcString) {
            if (!utcString) return null;
            try {
                const date = new Date(utcString);
                return isNaN(date.getTime()) ? null : date;
            } catch (e) {
                return null;
            }
        };
        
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
    
    // Main function to load solar images
    window.loadSolarImages = function() {
        $.ajax({
            url: 'api/get_solar_events.php',
            method: 'GET',
            data: {
                limit: 50, // Increased limit to get more images
                _t: Date.now() // Cache-busting parameter
            },
            cache: false,
            dataType: 'json',
            success: function(response) {
                if (response.success) {
                    const images = response.data.solar_images || [];
                    // Store all images for gallery (metadata only, don't load images yet)
                    allSolarImages = images;
                    
                    // Only render images if the grid containers are visible
                    // For solar-images card, these grids are hidden (d-none), so skip rendering
                    const $solarGrid = $('#solar-images-grid');
                    const $sohoGrid = $('#soho-gifs-grid');
                    
                    // Check if grids are visible (not hidden with d-none or display:none)
                    if ($solarGrid.length && $solarGrid.is(':visible') && !$solarGrid.hasClass('d-none')) {
                        window.renderSolarImages(images);
                    }
                    
                    if ($sohoGrid.length && $sohoGrid.is(':visible') && !$sohoGrid.hasClass('d-none')) {
                        window.renderSOHOGIFs(images);
                    }
                }
            },
            error: function() {
                console.warn('Failed to load solar images');
            }
        });
    };
    
    // Render SOHO GIFs
    window.renderSOHOGIFs = function(images) {
        // Filter for SOHO GIFs from last 24 hours only
        const now = new Date().getTime();
        const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);
        
        const sohoGifs = images.filter(img => {
            if (img.source !== 'soho_gif') return false;
            if (!img.timestamp) return false;
            const imgTime = new Date(img.timestamp).getTime();
            return imgTime >= twentyFourHoursAgo;
        });
        
        if (sohoGifs.length === 0) {
            $('#soho-gifs-grid').html('<div class="col-12 text-center text-muted p-2"><small>No SOHO GIF movies available from the last 24 hours</small></div>');
            return;
        }
        
        // Sort by timestamp (newest first) and take only the latest of each type
        sohoGifs.sort((a, b) => {
            const timeA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
            const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
            return timeB - timeA; // Newest first
        });
        
        // Group GIFs by image_type and keep only the latest (most recent timestamp) of each type
        const latestByType = new Map();
        sohoGifs.forEach(img => {
            const imageType = (img.image_type || '').toLowerCase();
            const typeKey = imageType || 'soho_gif'; // Fallback to 'soho_gif' if no type
            const timestamp = img.timestamp ? new Date(img.timestamp).getTime() : 0;
            
            if (!latestByType.has(typeKey) || timestamp > latestByType.get(typeKey).timestamp) {
                latestByType.set(typeKey, {
                    img: img,
                    timestamp: timestamp
                });
            }
        });
        
        // Extract only the latest GIFs, sorted by timestamp (newest first)
        const latestGifs = Array.from(latestByType.values())
            .map(item => item.img)
            .sort((a, b) => {
                const timeA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
                const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
                return timeB - timeA; // Newest first
            });
        
        if (latestGifs.length === 0) {
            $('#soho-gifs-grid').html('<div class="col-12 text-center text-muted p-2"><small>No SOHO GIF movies available from the last 24 hours</small></div>');
            return;
        }
        
        // Clear and rebuild using jQuery - prevent duplicates
        $('#soho-gifs-grid').empty();
        
        // Track rendered URLs to prevent duplicates (additional safety)
        const renderedGifUrls = new Set();
        
        // Add header
        const $header = $('<div>').addClass('col-12').html('<h6 class="mb-2">Latest SOHO Animated Movies (Last 24 Hours)</h6>');
        $('#soho-gifs-grid').append($header);
        
        latestGifs.forEach((img, index) => {
            let metadata = {};
            if (img.metadata) {
                try {
                    metadata = JSON.parse(img.metadata);
                } catch (err) {
                    metadata = {};
                }
            }
            const name = metadata.name || img.image_type || 'SOHO';
            // For GIFs, always use the full URL to ensure they play
            const fullUrl = window.getPreferredSolarImageUrl ? window.getPreferredSolarImageUrl(img) : (metadata.url_full || metadata.full_url || metadata.original_url || img.image_url || '');
            
            if (!fullUrl) {
                return;
            }
            
            // Skip if already rendered (additional safety check)
            if (renderedGifUrls.has(fullUrl)) {
                return;
            }
            renderedGifUrls.add(fullUrl);
            
            const timestamp = img.timestamp ? new Date(img.timestamp).toLocaleString() : '';
            
            const $card = $('<div>').addClass('col-md-4 col-sm-6 mb-2');
            const $cardInner = $('<div>').addClass('card h-100');
            const $cardBody = $('<div>').addClass('card-body').css({'padding': '0.5rem 0.5rem 0 0.5rem'});
            
            $cardBody.append($('<h6>').addClass('card-title small mb-1').text(name));
            if (timestamp) {
                $cardBody.append($('<small>').addClass('text-muted d-block mb-2').text(timestamp));
            }
            
            const $wrapper = $('<div>').addClass('soho-gif-wrapper').css({
                'position': 'relative',
                'overflow': 'hidden',
                'height': '200px',
                'display': 'flex',
                'align-items': 'center',
                'justify-content': 'center'
            });
            
            // Use fullUrl directly for GIFs to ensure they play
            const $img = $('<img>')
                .attr('src', fullUrl)
                .addClass('img-fluid soho-gif-clickable')
                .css({
                    'width': '100%',
                    'height': '100%',
                    'object-fit': 'contain',
                    'cursor': 'pointer'
                })
                .data('full-url', fullUrl)
                .data('gif-name', name)
                .data('gif-index', index)
                .on('error', function() {
                    $(this).hide();
                });
            
            $wrapper.append($img);
            $cardBody.append($wrapper);
            
            $cardInner.append($cardBody);
            $card.append($cardInner);
            $('#soho-gifs-grid').append($card);
            
            // Attach click handler for GIF - use Viewer.js directly for zoom capabilities
            $img.on('click', function(e) {
                e.stopPropagation();
                e.preventDefault();
                const fullUrl = $(this).data('full-url') || $(this).attr('src');
                const gifName = $(this).data('gif-name') || 'SOHO GIF';
                if (fullUrl) {
                    // Use Viewer.js directly to open GIF with zoom capabilities and gallery
                    if (window.openImageViewerWithGallery) {
                        window.openImageViewerWithGallery(fullUrl, gifName, allSolarImages);
                    }
                }
                return false;
            });
            
            // Also attach to wrapper as backup
            $wrapper.on('click', function(e) {
                if (e.target === $img[0]) return; // Let image handler handle it
                e.stopPropagation();
                e.preventDefault();
                const fullUrl = $img.data('full-url') || $img.attr('src');
                const gifName = $img.data('gif-name') || 'SOHO GIF';
                if (fullUrl) {
                    // Use Viewer.js directly to open GIF with zoom capabilities and gallery
                    if (window.openImageViewerWithGallery) {
                        window.openImageViewerWithGallery(fullUrl, gifName, allSolarImages);
                    }
                }
                return false;
            });
        });
        
        // Re-highlight glossary terms
        if (window.highlightGlossaryTerms) {
            setTimeout(() => window.highlightGlossaryTerms(), 100);
        }

        // Kick off background fetches for missing flare imagery
        // Note: This functionality is now handled by the solar-events component
        // The eventsNeedingImages array is populated by renderSolarEventsTable
        if (window.fetchSolarImageAtTime && window.scheduleSolarEventsReload) {
            // Access eventsNeedingImages from global scope if available
            const eventsNeedingImages = window.eventsNeedingImages || [];
            eventsNeedingImages.forEach(missing => {
                if (!missing.time) return;
                const timeKey = new Date(missing.time).toISOString();
                // Access requestedSolarImageTimes from solar-events component if exposed
                if (window.requestedSolarImageTimes && window.requestedSolarImageTimes.has(timeKey)) return;
                if (window.requestedSolarImageTimes) {
                    window.requestedSolarImageTimes.add(timeKey);
                }

                window.fetchSolarImageAtTime(missing.time).then(imageUrl => {
                    if (imageUrl) {
                        window.scheduleSolarEventsReload(1200);
                    } else if (window.requestedSolarImageTimes) {
                        window.requestedSolarImageTimes.delete(timeKey);
                    }
                }).catch(() => {
                    if (window.requestedSolarImageTimes) {
                        window.requestedSolarImageTimes.delete(timeKey);
                    }
                });
            });
        }
    };
    
    // Render regular solar images
    window.renderSolarImages = function(images) {
        // Filter to only last 24 hours
        const now = new Date().getTime();
        const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);
        
        // Filter out SOHO GIFs (they're displayed separately) and cached helioviewer snapshots
        // Also filter to only last 24 hours
        const regularImages = images.filter(img => {
            const source = (img.source || '').toLowerCase();
            if (source === 'soho_gif') return false;
            if (source === 'helioviewer_api') return false;
            
            // Filter to last 24 hours
            if (!img.timestamp) return false;
            const imgTime = new Date(img.timestamp).getTime();
            if (imgTime < twentyFourHoursAgo) return false;
            
            if (img.metadata) {
                try {
                    const meta = JSON.parse(img.metadata);
                    if (meta && meta.cached) return false;
                } catch (e) {
                    // ignore JSON parse errors
                }
            }
            return true;
        });
        
        if (regularImages.length === 0) {
            $('#solar-images-grid').html('<div class="col-12 text-center text-muted p-3">No solar images available from the last 24 hours</div>');
            return;
        }
        
        // Sort by timestamp (newest first)
        regularImages.sort((a, b) => {
            const timeA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
            const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
            return timeB - timeA; // Newest first
        });
        
        // Group images by source + image_type and keep only the latest (most recent timestamp) of each type
        const latestByType = new Map();
        regularImages.forEach(img => {
            const source = (img.source || '').toLowerCase();
            const imageType = (img.image_type || '').toLowerCase();
            const typeKey = `${source}::${imageType}`;
            const timestamp = img.timestamp ? new Date(img.timestamp).getTime() : 0;
            
            if (!latestByType.has(typeKey) || timestamp > latestByType.get(typeKey).timestamp) {
                latestByType.set(typeKey, {
                    img: img,
                    timestamp: timestamp
                });
            }
        });
        
        // Extract only the latest images, sorted by timestamp (newest first)
        const latestImages = Array.from(latestByType.values())
            .map(item => item.img)
            .sort((a, b) => {
                const timeA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
                const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
                return timeB - timeA; // Newest first
            });
        
        if (latestImages.length === 0) {
            $('#solar-images-grid').html('<div class="col-12 text-center text-muted p-3">No solar images available</div>');
            return;
        }
        
        // Clear and rebuild using jQuery for proper HTML insertion
        $('#solar-images-grid').empty();
        
        // Add header
        const $header = $('<div>').addClass('col-12 mb-3').html('<h6>Latest Solar Images (Last 24 Hours)</h6>');
        $('#solar-images-grid').append($header);
        
        // Track unique images to prevent duplicates
        const renderedUrls = new Set();
        
        const sourceDisplayNames = {
            soho: 'SOHO',
            hmi: 'Stanford HMI',
            noaa_ccor1: 'NOAA CCor1',
            dccor1: 'NOAA CCor1',
            drap: 'NOAA D-RAP',
            noaa_synoptic: 'NOAA Synoptic Map',
            wsa_enlil: 'WSA-Enlil Solar Wind',
            soho_images: 'SOHO',
        };

        latestImages.forEach(img => {
            const sourceName = img.source || 'Unknown';
            const typeName = img.image_type || 'image';
            const timestamp = img.timestamp ? new Date(img.timestamp).toLocaleString() : '';
            let metadata = {};
            if (img.metadata) {
                try {
                    metadata = JSON.parse(img.metadata);
                } catch (e) {
                    metadata = {};
                }
            }

            const imageUrl = window.getPreferredSolarImageUrl ? window.getPreferredSolarImageUrl(img) : null;

            if (!imageUrl || imageUrl.length < 4) {
                console.warn('Invalid image URL:', imageUrl, 'for', sourceName, typeName);
                return;
            }

            if (renderedUrls.has(imageUrl)) {
                return;
            }
            renderedUrls.add(imageUrl);
            
            const $card = $('<div>').addClass('col-xl-3 col-lg-4 col-md-6 col-sm-6 mb-3');
            const $cardInner = $('<div>').addClass('card h-100');
            const $cardBody = $('<div>').addClass('card-body').css({'padding': '0.5rem 0.5rem 0 0.5rem'});
            
            const friendlySource = sourceDisplayNames[sourceName.toLowerCase()] || sourceName;
            const friendlyType = metadata.label || typeName;

            const $title = $('<h6>').addClass('card-title small mb-1').text(`${friendlySource} - ${friendlyType}`);
            $cardBody.append($title);

            const snapshotLabel = formatSummaryTimestamp(metadata.snapshot_time || img.timestamp || null);
            if (snapshotLabel) {
                $cardBody.append($('<div>').addClass('small text-muted mb-2').text(`Snapshot: ${snapshotLabel}`));
            }
            
            if (metadata.original_url) {
                const $linkRow = $('<div>').addClass('mb-2');
                const $link = $('<a>')
                    .attr('href', metadata.original_url)
                    .attr('target', '_blank')
                    .addClass('btn btn-sm btn-outline-secondary')
                    .text('Open NOAA Source');
                $linkRow.append($link);
                $cardBody.append($linkRow);
            }

            const typeNameLower = typeName.toLowerCase();
            const isHmiIntensity = typeNameLower.includes('intensity');
            const isHmiDopplergram = typeNameLower.includes('doppler');
            const isHmiMagnetogram = typeNameLower.includes('magnet');
            const extension = imageUrl.split('?')[0].split('.').pop().toLowerCase();
            const isVideo = ['mp4', 'webm', 'mov'].includes(extension);
            const isGif = extension === 'gif';
            const isHmiGif = isGif && (isHmiIntensity || isHmiDopplergram || isHmiMagnetogram);

            if (isVideo) {
                const $video = $('<video>').attr({
                    src: imageUrl,
                    controls: true,
                    preload: 'metadata'
                }).addClass('solar-video w-100');

                const poster = metadata.poster || metadata.snapshot || metadata.url_small || metadata.preview;
                if (poster) {
                    $video.attr('poster', poster);
                }

                $video.css({
                    'max-height': '320px',
                    'border-radius': '4px',
                    'background-color': '#000'
                });

                $cardBody.append($video);
            } else {
                // Create image element separately to avoid chaining issues
                const $img = $('<img>');
                $img.attr('src', imageUrl);
                $img.addClass('img-fluid solar-image-clickable');
                $img.css({
                    'max-height': 'none',
                    'height': 'auto',
                    'width': '100%',
                    'object-fit': 'contain',
                    'cursor': 'pointer',
                    'display': 'block'
                });
                $img.data('image-url', imageUrl);
                $img.data('image-title', `${friendlySource} - ${friendlyType}`);
                
                $img.on('error', function(e) {
                    e.preventDefault();
                    e.stopPropagation();
                    const $img = $(this);
                    const src = $img.attr('src');
                    
                    // Check if URL is complete
                    if (src && !src.startsWith('http')) {
                        // URL might be incomplete, try to fix it
                        const fixedUrl = src.startsWith('/') ? window.location.origin + src : src;
                        $img.attr('src', fixedUrl);
                        return;
                    }
                    
                    // Replace broken image with placeholder
                    const $placeholder = $('<div>')
                        .addClass('d-flex align-items-center justify-content-center')
                        .css({
                            'height': '150px',
                            'background-color': '#1f2937',
                            'color': '#999',
                            'font-size': '0.875rem',
                            'border-radius': '4px'
                        })
                        .html('<i class="fas fa-image"></i> Image unavailable');
                    $img.replaceWith($placeholder);
                    return false;
                });
                
                $img.on('load', function() {
                    // Ensure image is visible when loaded successfully
                    $(this).show().css('display', 'block');
                });
                
                if (isHmiGif) {
                    // Wrap in container similar to SOHO GIFs
                    const $wrapper = $('<div>').addClass('soho-gif-wrapper').css({
                        'position': 'relative',
                        'overflow': 'visible',
                        'min-height': '150px',
                        'display': 'flex',
                        'align-items': 'center',
                        'justify-content': 'center',
                        'background-color': '#000',
                        'border-radius': '4px'
                    });
                    $img.css({
                        'max-height': 'none',
                        'height': 'auto',
                        'width': '100%',
                        'object-fit': 'contain'
                    });
                    $wrapper.append($img);
                    $cardBody.append($wrapper);
                    
                    // Apply CSS animation for slow playback (half speed)
                    $img.addClass('soho-gif-slow');
                    
                    // Add click handler for GIF - use Viewer.js directly for zooming
                    $img.on('click', function(e) {
                        e.stopPropagation();
                        e.preventDefault();
                        const imgUrl = $(this).data('image-url') || $(this).attr('src');
                        const imageTitle = $(this).data('image-title');
                        if (imgUrl && window.openImageViewerWithGallery) {
                            window.openImageViewerWithGallery(imgUrl, imageTitle, allSolarImages);
                        }
                        return false;
                    });
                } else {
                    // Regular image click handler - use Viewer.js directly for zooming
                    $img.on('click', function(e) {
                        e.stopPropagation();
                        e.preventDefault();
                        const imgUrl = $(this).data('image-url') || $(this).attr('src');
                        const imageTitle = $(this).data('image-title');
                        if (imgUrl && window.openImageViewerWithGallery) {
                            window.openImageViewerWithGallery(imgUrl, imageTitle, allSolarImages);
                        }
                        return false;
                    });
                    $cardBody.append($img);
                }
            }
            
            $cardInner.append($cardBody);
            $card.append($cardInner);
            $('#solar-images-grid').append($card);
        });
        
        // Mark solar images grid as processed to prevent glossary function from affecting it
        $('#solar-images-grid .card-body').addClass('glossary-processed');
        
        // Re-highlight glossary terms (but skip image containers)
        if (window.highlightGlossaryTerms) {
            setTimeout(() => window.highlightGlossaryTerms(), 100);
        }
    };
    
    // Expose allSolarImages to window for compatibility
    Object.defineProperty(window, 'allSolarImages', {
        get: function() { return allSolarImages; },
        set: function(value) { allSolarImages = value; },
        configurable: true
    });
})();

