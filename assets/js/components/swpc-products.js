/**
 * SWPC Products Component
 * Handles loading and rendering of SWPC animation products
 */
(function() {
    'use strict';

    // Animation playback state
    const animationPlayers = {};
    
    // Image loading queue management
    const imageLoadingQueue = {
        activeLoads: new Map(), // Track active image loads by animation ID
        maxConcurrent: 10, // Maximum concurrent image loads
        currentLoads: 0,
        queue: []
    };
    
    // Filter state management with localStorage
    const FILTER_STORAGE_KEY = 'swpc_products_filter_state';
    
    /**
     * Save filter state to localStorage
     */
    function saveFilterState() {
        const filterState = {};
        $('#swpc-directory-filters .filter-btn').each(function() {
            const rootDir = $(this).data('root-dir');
            const isActive = $(this).hasClass('active');
            filterState[rootDir] = isActive;
        });
        try {
            localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(filterState));
        } catch (e) {
            console.warn('Failed to save filter state to localStorage:', e);
        }
    }
    
    /**
     * Load filter state from localStorage
     */
    function loadFilterState() {
        try {
            const saved = localStorage.getItem(FILTER_STORAGE_KEY);
            if (saved) {
                return JSON.parse(saved);
            }
        } catch (e) {
            console.warn('Failed to load filter state from localStorage:', e);
        }
        return null;
    }
    
    // Map product names to glossary keys
    function getGlossaryKey(productName) {
        if (!productName) return null;
        
        const nameLower = productName.toLowerCase();
        
        // Map common terms to glossary keys
        const termMap = {
            'ccor': 'ccor',
            'ccor 1': 'ccor',
            'coronagraph': 'coronagraph',
            'lasco': 'lasco',
            'lasco coronagraph': 'lasco',
            'ctipe': 'ctipe',
            'total electron content': 'tec',
            'tec': 'tec',
            'suvi': 'suvi',
            'solar ultraviolet imager': 'suvi',
            'enlil': 'enlil',
            'wsa enlil': 'enlil',
            'aurora': 'aurora',
            'aurora forecast': 'aurora',
            'geospace': 'geospace',
            'magnetosphere': 'magnetosphere',
            'geoelectric': 'geoelectric',
            'geoelectric field': 'geoelectric',
            'wam': 'wam',
            'wam ipe': 'wam',
            'glotec': 'glotec',
            'drap': 'drap',
            'd region absorption': 'drap',
            'k index': 'k-index',
            'planetary k index': 'k-index',
            'ovation': 'ovation',
            'ovation aurora': 'ovation'
        };
        
        // Check for matches
        for (const [key, glossaryKey] of Object.entries(termMap)) {
            if (nameLower.includes(key)) {
                return glossaryKey;
            }
        }
        
        return null;
    }

    // Load SWPC products
    window.loadSwpcProducts = function() {
        const $container = $('#swpc-products-container');
        $container.html('<div class="text-center text-muted py-4"><i class="fas fa-spinner fa-spin"></i> Loading SWPC products and animations...</div>');
        
        $.ajax({
            url: 'api/get_swpc_animations.php',
            method: 'GET',
            dataType: 'json',
            cache: false,
            success: function(response) {
                if (response && response.success && response.animations) {
                    if (response.animations.length > 0) {
                        window.renderSwpcProducts(response.animations);
                    } else {
                        $container.html('<div class="text-center text-muted p-3">No animation sequences available from the last 24 hours</div>');
                    }
                } else {
                    $container.html('<div class="text-center text-muted p-3">No SWPC products available</div>');
                }
                // Mark as loaded after successful render
                if (typeof window.cardLoadedState !== 'undefined') {
                    window.cardLoadedState['swpc-products'] = true;
                }
            },
            error: function(xhr, status, error) {
                console.error('Failed to load SWPC products:', status, error, xhr);
                let errorMsg = 'Failed to load SWPC products.';
                
                if (xhr.status === 0) {
                    errorMsg += ' Network error or API endpoint not found.';
                } else if (xhr.status === 500) {
                    errorMsg += ' Server error. Check server logs.';
                } else if (xhr.responseText) {
                    try {
                        const response = JSON.parse(xhr.responseText);
                        if (response.error) {
                            errorMsg += ' ' + response.error;
                        }
                    } catch (e) {
                        errorMsg += ' ' + xhr.responseText.substring(0, 100);
                    }
                }
                
                $container.html(
                    '<div class="text-center text-danger p-4">' +
                    '<i class="fas fa-exclamation-triangle mb-2" style="font-size: 2rem;"></i>' +
                    '<p class="mb-2">' + errorMsg + '</p>' +
                    '<p class="small mb-3">Try clicking the <strong>Refresh</strong> button to fetch products.</p>' +
                    '<a href="https://www.swpc.noaa.gov/products/animations" target="_blank" class="btn btn-sm btn-outline-success">' +
                    '<i class="fas fa-external-link-alt"></i> View SWPC Animations</a>' +
                    '</div>'
                );
                
                // Mark as loaded even on error
                if (typeof window.cardLoadedState !== 'undefined') {
                    window.cardLoadedState['swpc-products'] = true;
                }
            }
        });
    };

    // Extract root directory from full directory path
    function getRootDirectory(directory) {
        if (!directory) return 'other';
        // Remove 'animations/' prefix if present
        let path = directory.replace(/^animations\//, '');
        // Get first directory component
        const parts = path.split('/');
        return parts[0] || 'other';
    }
    
    // Helper function to construct "latest" file URL from animation directory
    function getLatestFileUrl(anim) {
        if (!anim || !anim.directory) {
            return null;
        }
        
        // Get the directory URL from the first frame if available
        let baseUrl = 'https://services.swpc.noaa.gov/images/';
        if (anim.frames && anim.frames.length > 0) {
            const firstFrame = anim.frames[0];
            const frameUrl = firstFrame.display_url || firstFrame.url || '';
            if (frameUrl) {
                try {
                    const urlObj = new URL(frameUrl);
                    // Extract directory path
                    const pathParts = urlObj.pathname.split('/');
                    // Remove the filename to get directory
                    pathParts.pop();
                    baseUrl = urlObj.origin + pathParts.join('/') + '/';
                } catch (e) {
                    // Fallback to constructing from directory
                    baseUrl = 'https://services.swpc.noaa.gov/images/' + anim.directory + '/';
                }
            } else {
                baseUrl = 'https://services.swpc.noaa.gov/images/' + anim.directory + '/';
            }
        } else {
            baseUrl = 'https://services.swpc.noaa.gov/images/' + anim.directory + '/';
        }
        
        // Return base URL with latest filename - will try extensions in order
        return baseUrl + 'latest';
    }
    
    // Thumbnail loading queue to limit concurrent loads
    const thumbnailLoadingQueue = {
        active: 0,
        maxConcurrent: 3, // Only load 3 thumbnails at a time
        queue: []
    };
    
    function processThumbnailQueue() {
        if (thumbnailLoadingQueue.active >= thumbnailLoadingQueue.maxConcurrent || thumbnailLoadingQueue.queue.length === 0) {
            return;
        }
        
        // Find next visible item in queue
        let item = null;
        let itemIndex = -1;
        for (let i = 0; i < thumbnailLoadingQueue.queue.length; i++) {
            const queuedItem = thumbnailLoadingQueue.queue[i];
            // Check if card is still visible
            if (!queuedItem.$card || queuedItem.$card.is(':visible')) {
                item = queuedItem;
                itemIndex = i;
                break;
            }
        }
        
        // Remove item from queue
        if (itemIndex >= 0) {
            thumbnailLoadingQueue.queue.splice(itemIndex, 1);
        }
        
        // If no visible items, try again later
        if (!item) {
            if (thumbnailLoadingQueue.queue.length > 0) {
                setTimeout(processThumbnailQueue, 100);
            }
            return;
        }
        
        thumbnailLoadingQueue.active++;
        
        loadThumbnailForCard(item.$player, item.anim, function() {
            thumbnailLoadingQueue.active--;
            processThumbnailQueue();
        });
    }
    
    // Helper function to load thumbnail (extracted for reuse)
    function loadThumbnailForCard($player, anim, callback) {
        // Check if thumbnail already exists
        if ($player.find('img.animation-frame').length > 0 || $player.data('thumbnail-loaded')) {
            if (callback) callback();
            return; // Already loaded
        }
        
        // Mark as loading
        $player.data('thumbnail-loading', true);
        
        // First, try to use "latest" file if it exists (only try most common extensions)
        const latestUrl = getLatestFileUrl(anim);
        let latestExtensionIndex = 0;
        const extensions = ['jpg', 'png']; // Only try most common extensions
        
        const tryLatestFile = function() {
            if (!latestUrl || latestExtensionIndex >= extensions.length) {
                // No latest URL or tried all extensions, fall back to frames
                tryNextFrame();
                return;
            }
            
            const currentExtension = extensions[latestExtensionIndex];
            const latestUrlWithExt = latestUrl + '.' + currentExtension;
            latestExtensionIndex++;
            
            const $latestImg = $('<img>')
                .attr('src', latestUrlWithExt)
                .addClass('animation-frame')
                .css({
                    'width': '100%',
                    'height': '100%',
                    'object-fit': 'contain'
                })
                .on('load', function() {
                    // Latest file loaded successfully, use as thumbnail
                    $player.data('thumbnail-loading', false);
                    $player.data('thumbnail-loaded', true);
                    $player.addClass('swpc-thumbnail-loaded');
                    if (callback) callback();
                })
                .on('error', function() {
                    // This extension doesn't exist, try next extension
                    $(this).remove();
                    tryLatestFile();
                });
            
            // Add shorter timeout for latest file (1 second per extension)
            const latestTimeout = setTimeout(function() {
                if (!$latestImg[0].complete) {
                    $latestImg.remove();
                    tryLatestFile(); // Try next extension
                }
            }, 1000);
            
            $latestImg.on('load', function() {
                clearTimeout(latestTimeout);
            });
            
            $player.append($latestImg);
        };
        
        // Find first working frame for thumbnail (fallback if latest doesn't work)
        // Limit to first 20 frames for faster loading
        let thumbnailFrame = null;
        let frameIndex = 0;
        const maxFramesToCheck = 20; // Reduced from 200
        
        const tryNextFrame = function() {
            if (frameIndex >= anim.frames.length || frameIndex >= maxFramesToCheck) {
                // No working frame found, show placeholder
                const $placeholder = $('<div>')
                    .css({
                        'display': 'flex',
                        'flex-direction': 'column',
                        'align-items': 'center',
                        'justify-content': 'center',
                        'height': '100%',
                        'color': '#888',
                        'text-align': 'center',
                        'padding': '1rem'
                    })
                    .html(
                        '<i class="fas fa-image mb-2" style="font-size: 1.5rem;"></i>' +
                        '<div class="small">Thumbnail unavailable</div>'
                    );
                $player.append($placeholder);
                $player.data('thumbnail-loading', false);
                if (callback) callback();
                return;
            }
            
            const frame = anim.frames[frameIndex];
            let frameUrl = frame.display_url || frame.url;
            
            if (!frameUrl) {
                frameIndex++;
                tryNextFrame();
                return;
            }
            
            // Decode URL-encoded filenames (e.g., %5F -> _)
            // Some SUVI images have URL-encoded filenames
            try {
                frameUrl = decodeURIComponent(frameUrl);
            } catch (e) {
                // If decoding fails, use original URL
            }
            
            const $img = $('<img>')
                .attr('src', frameUrl)
                .addClass('animation-frame')
                .on('load', function() {
                    // Frame loaded successfully, use as thumbnail
                    thumbnailFrame = frame;
                    $player.data('thumbnail-loading', false);
                    $player.data('thumbnail-loaded', true);
                    $player.addClass('swpc-thumbnail-loaded');
                    if (callback) callback();
                })
                .on('error', function() {
                    // This frame failed, try next one
                    $(this).remove();
                    frameIndex++;
                    tryNextFrame();
                })
                .css({
                    'width': '100%',
                    'height': '100%',
                    'object-fit': 'contain'
                });
            
            // Add shorter timeout for thumbnail loading (2 seconds per frame)
            const thumbnailTimeout = setTimeout(function() {
                if (!$img[0].complete && !thumbnailFrame) {
                    // Image didn't load in time, try next frame
                    $img.remove();
                    frameIndex++;
                    tryNextFrame();
                }
            }, 2000); // Reduced from 5 seconds
            
            // Clear timeout if image loads
            $img.on('load', function() {
                clearTimeout(thumbnailTimeout);
            });
            
            $player.append($img);
        };
        
        // Start by trying latest file first
        tryLatestFile();
    }
    
    // Render SWPC products
    window.renderSwpcProducts = function(animations) {
        const $container = $('#swpc-products-container');
        $container.empty();
        
        if (!animations || animations.length === 0) {
            $('#swpc-products-filters').hide();
            $container.html(
                '<div class="text-center text-muted p-4">' +
                '<i class="fas fa-info-circle mb-2" style="font-size: 2rem;"></i>' +
                '<p class="mb-2">No animation sequences available from the last 7 days.</p>' +
                '<p class="small mb-3">Click the <strong>Refresh</strong> button above to fetch SWPC products and animations.</p>' +
                '<a href="https://www.swpc.noaa.gov/products/animations" target="_blank" class="btn btn-sm btn-outline-success">' +
                '<i class="fas fa-external-link-alt"></i> View SWPC Animations</a>' +
                '</div>'
            );
            return;
        }
        
        try {
            // Extract all root directories from animations
            const rootDirectories = new Set();
            animations.forEach(function(anim) {
                const rootDir = getRootDirectory(anim.directory);
                rootDirectories.add(rootDir);
            });
            
            // Create compact filter buttons for each root directory
            const $filterContainer = $('#swpc-directory-filters');
            $filterContainer.empty();
            
            // Format directory name for display
            function formatFilterName(rootDir) {
                // Handle special cases
                const nameMap = {
                    'd-rap': 'D-RAP',
                    'wam-ipe': 'WAM-IPE',
                    'lasco-c2': 'LASCO C2',
                    'lasco-c3': 'LASCO C3',
                    'sdo-hmii': 'SDO HMII',
                    'ccor1-diff': 'CCOR1 Diff',
                    'ccor1': 'CCOR1',
                    'natec-dif': 'NATEC Diff',
                    'natec-err': 'NATEC Err',
                    'natec': 'NATEC',
                    'ovation': 'Ovation',
                    'enlil': 'ENLIL',
                    'ctipe': 'CTIPE',
                    'geoelectric': 'Geoelectric',
                    'geospace': 'Geospace',
                    'glotec': 'Glotec',
                    'suvi': 'SUVI'
                };
                
                if (nameMap[rootDir]) {
                    return nameMap[rootDir];
                }
                
                // Default: capitalize and replace hyphens
                return rootDir.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
            }
            
            // Load saved filter state
            const savedFilterState = loadFilterState();
            
            const sortedRootDirs = Array.from(rootDirectories).sort();
            sortedRootDirs.forEach(function(rootDir) {
                // Check if this filter was saved as active/inactive
                const shouldBeActive = savedFilterState && savedFilterState.hasOwnProperty(rootDir) 
                    ? savedFilterState[rootDir] 
                    : true; // Default to active if not saved
                
                const $filterBtn = $('<button>')
                    .attr('type', 'button')
                    .attr('data-root-dir', rootDir)
                    .addClass('btn btn-sm filter-btn')
                    .css({
                        'font-size': '0.75rem',
                        'padding': '0.25rem 0.5rem',
                        'line-height': '1.2',
                        'border-radius': '0.25rem',
                        'flex': '1',
                        'min-width': '0'
                    })
                    .text(formatFilterName(rootDir))
                    .on('click', function() {
                        const $btn = $(this);
                        const isActive = $btn.hasClass('active');
                        
                        if (isActive) {
                            $btn.removeClass('active').removeClass('btn-success').addClass('btn-outline-secondary');
                        } else {
                            $btn.addClass('active').removeClass('btn-outline-secondary').addClass('btn-success');
                        }
                        
                        // Save filter state to localStorage
                        saveFilterState();
                        
                        // Trigger filter change
                        $btn.trigger('change');
                    });
                
                // Set initial state based on saved preference or default to active
                if (shouldBeActive) {
                    $filterBtn.addClass('active').removeClass('btn-outline-secondary').addClass('btn-success');
                } else {
                    $filterBtn.removeClass('active').addClass('btn-outline-secondary');
                }
                
                $filterContainer.append($filterBtn);
            });
            
            // Show filter UI
            $('#swpc-products-filters').show();
            
            // Use the savedFilterState already loaded above (line 335)
            
            // Helper function to check if an animation should be visible based on filter state
            const shouldBeVisible = function(rootDir) {
                if (!savedFilterState || !savedFilterState.hasOwnProperty(rootDir)) {
                    return true; // Default to visible if not in saved state
                }
                return savedFilterState[rootDir];
            };
            
            
            // Create a single grid container for all animations
            const $mainGrid = $('<div>').addClass('row g-3');
            
            // Group by directory for organization (optional - can show section headers)
            const byDirectory = {};
            animations.forEach(function(anim) {
                if (!byDirectory[anim.directory]) {
                    byDirectory[anim.directory] = [];
                }
                byDirectory[anim.directory].push(anim);
            });
            
            // Render all animations in a single grid
            const sortedDirs = Object.keys(byDirectory).sort();
            sortedDirs.forEach(function(directory) {
                const dirAnims = byDirectory[directory];
                const rootDir = getRootDirectory(directory);
                
                // Check if this directory should be visible
                const isVisible = shouldBeVisible(rootDir);
                
                dirAnims.forEach(function(anim) {
                    const $col = $('<div>')
                        .addClass('col-xl-3 col-lg-4 col-md-6 swpc-animation-card')
                        .attr('data-root-dir', rootDir)
                        .attr('data-animation-id', anim.id);
                    
                    // Hide card if filter says it shouldn't be visible
                    if (!isVisible) {
                        $col.hide();
                    }
                    
                    const $card = $('<div>').addClass('card h-100');
                    const $cardBody = $('<div>').addClass('card-body p-2');
                    
                    // Check if this is a placeholder (no frames yet)
                    const isPlaceholder = anim.is_placeholder || anim.frame_count === 0 || !anim.first_frame;
                    
                    // Animation player container
                    const $player = $('<div>')
                        .addClass('swpc-animation-player')
                        .attr('data-animation-id', anim.id)
                        .data('animation-data', anim) // Store animation data for playback
                        .css({
                            'position': 'relative',
                            'width': '100%',
                            'height': '200px',
                            'background-color': '#000',
                            'border-radius': '4px',
                            'overflow': 'hidden',
                            'cursor': isPlaceholder ? 'default' : 'pointer'
                        });
                    
                    // Ensure images have smooth transitions
                    $player.find('img.animation-frame').css({
                        'transition': 'opacity 0.1s ease-in-out'
                    });
                    
                    if (isPlaceholder) {
                        // Show placeholder message
                        const $placeholder = $('<div>')
                            .css({
                                'display': 'flex',
                                'flex-direction': 'column',
                                'align-items': 'center',
                                'justify-content': 'center',
                                'height': '100%',
                                'color': '#888',
                                'text-align': 'center',
                                'padding': '1rem'
                            })
                            .html(
                                '<i class="fas fa-spinner fa-spin mb-2" style="font-size: 2rem;"></i>' +
                                '<div class="small">Frames loading...</div>' +
                                (anim.animation_url ? '<a href="' + anim.animation_url + '" target="_blank" class="btn btn-sm btn-outline-light mt-2"><i class="fas fa-external-link-alt"></i> View Source</a>' : '')
                            );
                        $player.append($placeholder);
                    } else {
                        // Only load thumbnail if card is visible - use queue for controlled loading
                        if (isVisible && $col.is(':visible')) {
                            // Add to queue instead of loading immediately (only if actually visible)
                            thumbnailLoadingQueue.queue.push({
                                $player: $player,
                                anim: anim,
                                $card: $col // Store card reference to check visibility later
                            });
                        } else {
                            // Show placeholder for hidden cards (will load when made visible)
                            const $placeholder = $('<div>')
                                .css({
                                    'display': 'flex',
                                    'flex-direction': 'column',
                                    'align-items': 'center',
                                    'justify-content': 'center',
                                    'height': '100%',
                                    'color': '#888',
                                    'text-align': 'center',
                                    'padding': '1rem'
                                })
                                .html(
                                    '<i class="fas fa-image mb-2" style="font-size: 1.5rem;"></i>' +
                                    '<div class="small">Thumbnail will load when visible</div>'
                                );
                            $player.append($placeholder);
                        }
                    }
                    
                    // Controls overlay (only for non-placeholder animations)
                    if (!isPlaceholder) {
                        const $controls = $('<div>')
                            .addClass('animation-controls')
                            .css({
                                'position': 'absolute',
                                'bottom': '0',
                                'left': '0',
                                'right': '0',
                                'background': 'linear-gradient(to top, rgba(0,0,0,0.8), transparent)',
                                'padding': '0.5rem',
                                'opacity': '0',
                                'transition': 'opacity 0.2s'
                            });
                        
                        const $controlsTop = $('<div>')
                            .css({
                                'display': 'flex',
                                'justify-content': 'space-between',
                                'align-items': 'center',
                                'margin-bottom': '0.5rem'
                            });
                        
                        const $playBtn = $('<button>')
                            .addClass('btn btn-sm btn-light')
                            .html('<i class="fas fa-play"></i>')
                            .on('click', function(e) {
                                e.stopPropagation();
                                window.toggleAnimation(anim.id, $(this));
                            });
                        
                        const $info = $('<span>')
                            .addClass('text-white small')
                            .text(anim.frame_count + ' frames');
                        
                        $controlsTop.append($playBtn).append($info);
                        
                        // Frame slider
                        const $slider = $('<input>')
                            .attr('type', 'range')
                            .attr('min', '0')
                            .attr('max', anim.frame_count - 1)
                            .attr('value', '0')
                            .addClass('form-range')
                            .css({
                                'width': '100%',
                                'height': '4px',
                                'margin': '0'
                            })
                            .on('input', function(e) {
                                e.stopPropagation();
                                const frameIndex = parseInt($(this).val());
                                window.seekAnimation(anim.id, frameIndex);
                            });
                        
                        $controls.append($controlsTop).append($slider);
                        $player.append($controls);
                        
                        // Store slider reference in player data
                        $player.data('slider', $slider);
                        
                        // Show controls on hover
                        $player.on('mouseenter', function() {
                            $controls.css('opacity', '1');
                        }).on('mouseleave', function() {
                            $controls.css('opacity', '0');
                        });
                        
                        // Click to open fullscreen viewer
                        $player.off('click.fullscreen').on('click.fullscreen', function(e) {
                            // Don't trigger if clicking on controls
                            if ($(e.target).closest('.animation-controls').length) {
                                return;
                            }
                            // Get fresh animation data from stored data
                            const storedAnim = $player.data('animation-data');
                            if (storedAnim) {
                                window.openAnimationFullscreen(storedAnim);
                            } else {
                                window.openAnimationFullscreen(anim);
                            }
                        });
                    }
                    
                    $cardBody.append($player);
                    
                    // Animation name with glossary tooltip and source link
                    const $titleContainer = $('<div>')
                        .addClass('small mt-2 text-center d-flex align-items-center justify-content-center gap-2');
                    
                    const $title = $('<span>')
                        .text(anim.name || directory);
                    
                    // Add glossary tooltip if term exists
                    const glossaryKey = getGlossaryKey(anim.name || directory);
                    if (glossaryKey && typeof window.glossaryData !== 'undefined' && window.glossaryData[glossaryKey]) {
                        if (typeof window.attachGlossaryTooltip === 'function') {
                            window.attachGlossaryTooltip($title, window.glossaryData[glossaryKey]);
                        }
                    }
                    
                    $titleContainer.append($title);
                    
                    // Add source link icon
                    // Try to get source URL from animation data
                    let sourceUrl = null;
                    if (anim.animation_url) {
                        sourceUrl = anim.animation_url;
                    } else if (anim.directory) {
                        // Construct URL from directory
                        sourceUrl = 'https://services.swpc.noaa.gov/images/' + anim.directory + '/';
                    } else if (anim.first_frame && anim.first_frame.url) {
                        // Use first frame URL's directory
                        const frameUrl = anim.first_frame.url || anim.first_frame.display_url || anim.first_frame.image_url;
                        if (frameUrl) {
                            try {
                                const urlObj = new URL(frameUrl);
                                sourceUrl = urlObj.origin + urlObj.pathname.substring(0, urlObj.pathname.lastIndexOf('/') + 1);
                            } catch (e) {
                                // If URL parsing fails, use the frame URL as-is
                                sourceUrl = frameUrl.substring(0, frameUrl.lastIndexOf('/') + 1);
                            }
                        }
                    }
                    
                    if (sourceUrl) {
                        const $linkIcon = $('<a>')
                            .attr('href', sourceUrl)
                            .attr('target', '_blank')
                            .attr('rel', 'noopener noreferrer')
                            .attr('title', 'View source')
                            .addClass('text-muted')
                            .css({
                                'text-decoration': 'none',
                                'opacity': '0.7',
                                'transition': 'opacity 0.2s'
                            })
                            .html('<i class="fas fa-external-link-alt"></i>')
                            .on('mouseenter', function() {
                                $(this).css('opacity', '1');
                            })
                            .on('mouseleave', function() {
                                $(this).css('opacity', '0.7');
                            });
                        $titleContainer.append($linkIcon);
                    }
                    
                    $cardBody.append($titleContainer);
                    
                    $card.append($cardBody);
                    $col.append($card);
                    $mainGrid.append($col);
                });
            });
            
            // Append the single grid to container
            $container.append($mainGrid);
            
            // Setup filter functionality (cards are already hidden/shown based on filter state)
            setupDirectoryFilters();
            
            // Setup global play/pause button
            setupGlobalPlayPause();
            
            // Start processing thumbnail queue (loads thumbnails in batches)
            processThumbnailQueue();
        } catch (error) {
            console.error('Error rendering SWPC products:', error);
            $container.html('<div class="text-center text-danger p-3">Error rendering products: ' + error.message + '</div>');
        }
    };
    
    // Setup directory filter functionality
    function setupDirectoryFilters() {
        // Handle filter button changes
        $(document).off('change', '#swpc-directory-filters .filter-btn')
            .on('change', '#swpc-directory-filters .filter-btn', function() {
                const rootDir = $(this).data('root-dir');
                const isActive = $(this).hasClass('active');
                
                // Show/hide all animations with this root directory
                const $cards = $('.swpc-animation-card[data-root-dir="' + rootDir + '"]');
                $cards.toggle(isActive);
                
                // If making cards visible, load thumbnails for any that don't have them yet
                if (isActive) {
                    $cards.each(function() {
                        const $card = $(this);
                        const animId = $card.attr('data-animation-id');
                        const $player = $card.find('.swpc-animation-player');
                        
                        // Check if thumbnail needs to be loaded
                        if ($player.length > 0) {
                            const animData = $player.data('animation-data');
                            const isPlaceholder = animData && (animData.is_placeholder || animData.frame_count === 0 || !animData.first_frame);
                            const hasThumbnail = $player.find('img.animation-frame').length > 0 || $player.data('thumbnail-loaded');
                            const isLoading = $player.data('thumbnail-loading');
                            
                            // Load thumbnail if it's not a placeholder, doesn't have a thumbnail, and isn't already loading
                            if (!isPlaceholder && !hasThumbnail && !isLoading && animData && animData.frames && animData.frames.length > 0) {
                                // Remove placeholder if present
                                $player.find('.small:contains("Thumbnail will load when visible")').parent().remove();
                                
                                // Add to queue instead of loading immediately
                                thumbnailLoadingQueue.queue.push({
                                    $player: $player,
                                    anim: animData
                                });
                                processThumbnailQueue();
                            }
                        }
                    });
                }
                
                // Save filter state to localStorage
                saveFilterState();
            });
    }
    
    // Global play/pause state
    let globalPlayPauseState = {
        allPlaying: false,
        $playAllBtn: null
    };
    
    // Setup global play/pause button
    function setupGlobalPlayPause() {
        const $playAllBtn = $('#btn-play-all-animations');
        globalPlayPauseState.$playAllBtn = $playAllBtn;
        
        $playAllBtn.off('click').on('click', function() {
            const $btn = $(this);
            const $icon = $btn.find('i');
            
            if (globalPlayPauseState.allPlaying) {
                // Pause all visible animations only
                $('.swpc-animation-card:visible').each(function() {
                    const animId = $(this).data('animation-id');
                    if (animId) {
                        const player = animationPlayers[animId];
                        if (player && player.playing && player.interval) {
                            clearInterval(player.interval);
                            player.interval = null;
                            player.playing = false;
                            
                            // Cancel any pending image loads for this animation
                            cancelImageLoads(animId);
                            
                            // Update play button icon for this animation
                            const $player = $('.swpc-animation-player[data-animation-id="' + animId + '"]');
                            const $playBtn = $player.find('.animation-controls .btn');
                            if ($playBtn.length) {
                                $playBtn.find('i').removeClass('fa-pause').addClass('fa-play');
                            }
                        }
                    }
                });
                
                globalPlayPauseState.allPlaying = false;
                $icon.removeClass('fa-pause').addClass('fa-play');
                $btn.html('<i class="fas fa-play"></i> Play All');
            } else {
                // Play all visible animations
                let startedCount = 0;
                $('.swpc-animation-card:visible').each(function() {
                    const animId = $(this).data('animation-id');
                    if (animId) {
                        const $player = $('.swpc-animation-player[data-animation-id="' + animId + '"]');
                        const $playBtn = $player.find('.animation-controls .btn');
                        if ($playBtn.length) {
                            // Check if animation is not already playing
                            if (!animationPlayers[animId] || !animationPlayers[animId].playing) {
                                $playBtn.trigger('click');
                                startedCount++;
                            }
                        }
                    }
                });
                
                if (startedCount > 0 || Object.keys(animationPlayers).some(function(id) {
                    return animationPlayers[id] && animationPlayers[id].playing;
                })) {
                    globalPlayPauseState.allPlaying = true;
                    $icon.removeClass('fa-play').addClass('fa-pause');
                    $btn.html('<i class="fas fa-pause"></i> Pause All');
                }
            }
        });
    }
    
    // Update global play/pause button state
    function updateGlobalPlayPauseButton() {
        if (!globalPlayPauseState.$playAllBtn || !globalPlayPauseState.$playAllBtn.length) {
            return;
        }
        
        // Check if any animations are playing
        let anyPlaying = false;
        Object.keys(animationPlayers).forEach(function(id) {
            if (animationPlayers[id] && animationPlayers[id].playing) {
                anyPlaying = true;
            }
        });
        
        // Update global play/pause button
        if (anyPlaying) {
            globalPlayPauseState.allPlaying = true;
            globalPlayPauseState.$playAllBtn.find('i').removeClass('fa-play').addClass('fa-pause');
            globalPlayPauseState.$playAllBtn.html('<i class="fas fa-pause"></i> Pause All');
        } else {
            globalPlayPauseState.allPlaying = false;
            globalPlayPauseState.$playAllBtn.find('i').removeClass('fa-pause').addClass('fa-play');
            globalPlayPauseState.$playAllBtn.html('<i class="fas fa-play"></i> Play All');
        }
    }

    // Toggle animation playback
    window.toggleAnimation = function(animId, $btn) {
        const $player = $('.swpc-animation-player[data-animation-id="' + animId + '"]');
        const $img = $player.find('.animation-frame');
        const $icon = $btn.find('i');
        
        if (!$player.length) {
            console.error('Animation player not found for ID:', animId);
            return;
        }
        
        if (!$img.length) {
            console.error('Animation frame image not found for ID:', animId);
            return;
        }
        
        if (animationPlayers[animId] && animationPlayers[animId].playing) {
            // Stop animation
            clearInterval(animationPlayers[animId].interval);
            animationPlayers[animId].playing = false;
            
            // Cancel any pending image loads for this animation
            cancelImageLoads(animId);
            
            $icon.removeClass('fa-pause').addClass('fa-play');
            
            // Don't update global play/pause button for individual animations
            // It should only update when "Play All" is used
        } else {
            // Start animation - get frames from the animation data stored during render
            const animData = $player.data('animation-data');
            console.log('Animation data for', animId, ':', animData);
            
            // Get current frame from slider if available
            const $slider = $player.data('slider');
            let startFrame = 0;
            if ($slider && $slider.length) {
                startFrame = parseInt($slider.val()) || 0;
            } else if (animationPlayers[animId] && typeof animationPlayers[animId].currentFrame !== 'undefined') {
                // Use current frame from existing player
                startFrame = animationPlayers[animId].currentFrame;
            }
            
            // Check if we have frames, but if it's only 1 frame, it's likely just a thumbnail
            // Fetch full frames in that case
            if (animData && animData.frames && animData.frames.length > 1) {
                console.log('Playing animation with', animData.frames.length, 'frames, starting at frame', startFrame);
                playAnimation(animId, animData.frames, $img, $icon, startFrame);
            } else {
                console.log('No frames in animation data, fetching full frames from API...');
                // Get directory from animation data to fetch full frames
                const directory = animData ? animData.directory : null;
                
                // Fetch full frames for this directory
                $.ajax({
                    url: 'api/get_swpc_animations.php',
                    method: 'GET',
                    data: directory ? { fetch_directory: directory } : {},
                    dataType: 'json',
                    success: function(response) {
                        console.log('API response:', response);
                        if (response.success && response.animations) {
                            const anim = response.animations.find(function(a) { return a.id === animId; });
                            if (anim && anim.frames && anim.frames.length > 0) {
                                console.log('Found animation with', anim.frames.length, 'frames');
                                // Update stored animation data with full frames
                                $player.data('animation-data', anim);
                                // Get current frame from slider
                                const $slider = $player.data('slider');
                                const startFrame = ($slider && $slider.length) ? (parseInt($slider.val()) || 0) : 0;
                                playAnimation(animId, anim.frames, $img, $icon, startFrame);
                            } else {
                                console.error('Animation not found or has no frames:', anim);
                                alert('Animation frames not available. Please try refreshing.');
                            }
                        } else {
                            console.error('API response not successful:', response);
                            alert('Failed to load animation data.');
                        }
                    },
                    error: function(xhr, status, error) {
                        console.error('Failed to fetch animation:', status, error);
                        alert('Failed to load animation data. Please try refreshing.');
                    }
                });
            }
        }
    };

    // Play animation
    function playAnimation(animId, frames, $img, $icon, startFrame) {
        if (!frames || frames.length === 0) {
            console.error('No frames provided for animation:', animId);
            alert('No frames available for this animation.');
            return;
        }
        
        // Use provided startFrame or default to 0
        startFrame = (typeof startFrame === 'number' && startFrame >= 0) ? startFrame : 0;
        startFrame = Math.min(startFrame, frames.length - 1);
        
        console.log('Starting animation with', frames.length, 'frames, starting at frame', startFrame);
        
        let currentFrame = startFrame;
        const fps = 2; // 2 frames per second (slower for smooth playback and better visibility)
        const frameDelay = 1000 / fps;
        
        $icon.removeClass('fa-play').addClass('fa-pause');
        
        // Extract image URLs from frames - filter out empty/invalid URLs and sort by timestamp
        const frameData = [];
        frames.forEach(function(f) {
            // Handle different frame formats
            let url = null;
            let timestamp = null;
            
            if (typeof f === 'string') {
                url = f;
            } else if (f && typeof f === 'object') {
                url = f.display_url || f.url || f.image_url || f.src;
                timestamp = f.image_timestamp || f.timestamp || f.last_modified || null;
            }
            
            // Only add non-empty, valid URLs
            if (url && typeof url === 'string' && url.trim() !== '' && url !== 'null' && url !== 'undefined') {
                // Basic URL validation
                if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/')) {
                    frameData.push({
                        url: url.trim(),
                        timestamp: timestamp
                    });
                }
            }
        });
        
        // Sort frames by timestamp to ensure chronological order
        frameData.sort(function(a, b) {
            if (!a.timestamp && !b.timestamp) return 0;
            if (!a.timestamp) return 1;
            if (!b.timestamp) return -1;
            const timeA = new Date(a.timestamp).getTime();
            const timeB = new Date(b.timestamp).getTime();
            return timeA - timeB; // Ascending order (oldest first)
        });
        
        // Extract sorted URLs
        const imageUrls = frameData.map(function(f) { return f.url; });
        
        if (imageUrls.length === 0) {
            console.error('No valid image URLs found in frames');
            alert('No valid image URLs found in animation frames.');
            $icon.removeClass('fa-pause').addClass('fa-play');
            return;
        }
        
        console.log('Filtered to', imageUrls.length, 'valid image URLs from', frames.length, 'frames');
        
        console.log('Preloading', imageUrls.length, 'images...');
        
        // Preload all frames - callback receives only valid URLs
        // Pass animId so we can cancel loads if animation is stopped
        preloadImages(imageUrls, function(validUrls) {
            // Use only the valid URLs that successfully loaded
            if (!validUrls || validUrls.length === 0) {
                console.error('No valid images loaded for animation:', animId);
                alert('Failed to load animation frames. Some images may be unavailable.');
                $icon.removeClass('fa-pause').addClass('fa-play');
                return;
            }
            
            // Update imageUrls to only include valid ones
            const originalCount = imageUrls.length;
            imageUrls.length = 0;
            imageUrls.push(...validUrls);
            
            console.log('All images preloaded, starting animation with', validUrls.length, 'valid frames (filtered from', originalCount, 'total)');
            
            // Start with current frame (or first frame if starting fresh)
            const startFrameIndex = Math.min(currentFrame, validUrls.length - 1);
            const startUrl = validUrls[startFrameIndex];
            
            // Ensure image element is valid
            if (!$img || !$img.length) {
                console.error('Image element not found, trying to recover:', animId);
                const $player = $('.swpc-animation-player[data-animation-id="' + animId + '"]');
                $img = $player.find('img.animation-frame');
                if (!$img || !$img.length) {
                    console.error('Could not find image element for animation:', animId);
                    $icon.removeClass('fa-pause').addClass('fa-play');
                    return;
                }
            }
            
            // Set initial image with proper styling for smooth transitions
            const cacheBuster = '?t=' + Date.now() + '&f=0';
            const urlWithCache = startUrl + (startUrl.indexOf('?') === -1 ? cacheBuster : '&' + cacheBuster.substring(2));
            
            // Ensure initial image has proper CSS for smooth transitions
            $img.css({
                'position': 'absolute',
                'top': '0',
                'left': '0',
                'width': '100%',
                'height': '100%',
                'object-fit': 'contain',
                'opacity': '1',
                'z-index': '2',
                'transition': 'opacity 0.1s ease-in-out'
            });
            
            // Set src
            $img.attr('src', urlWithCache).show();
            
            // Initialize image buffer for this player
            if (!animationPlayers[animId]) {
                animationPlayers[animId] = {};
            }
            animationPlayers[animId].imageBuffer = [$img];
            
            // Handle image load errors
            $img.off('error.animation').on('error.animation', function() {
                console.warn('Initial image failed to load, trying original URL:', startUrl);
                const $this = $(this);
                $this.attr('src', '');
                setTimeout(function() {
                    $this.attr('src', startUrl);
                }, 0);
            });
            
            // Update slider to start position and max value
            const $player = $('.swpc-animation-player[data-animation-id="' + animId + '"]');
            const $slider = $player.data('slider');
            if ($slider && $slider.length) {
                $slider.attr('max', validUrls.length - 1).val(startFrameIndex);
            }
            
            // Force image to show and ensure it's ready
            $img.show();
            
            // Start animation
            animationPlayers[animId] = {
                playing: true,
                currentFrame: startFrameIndex,
                imageUrls: validUrls, // Use only valid URLs
                $img: $img,
                animId: animId, // Store animId for debugging
                interval: setInterval(function() {
                    const player = animationPlayers[animId];
                    if (!player || !player.playing || !player.imageUrls || player.imageUrls.length === 0) {
                        console.warn('Animation player state invalid, stopping:', animId);
                        if (player && player.interval) {
                            clearInterval(player.interval);
                            player.interval = null;
                            player.playing = false;
                        }
                        // Cancel any pending image loads
                        cancelImageLoads(animId);
                        return;
                    }
                    
                    // Update frame index
                    player.currentFrame = (player.currentFrame + 1) % player.imageUrls.length;
                    let frameUrl = player.imageUrls[player.currentFrame];
                    
                    // Decode URL-encoded filenames if needed
                    try {
                        frameUrl = decodeURIComponent(frameUrl);
                    } catch (e) {
                        // If decoding fails, use original URL
                    }
                    
                    // Verify image element is still valid
                    if (!player.$img || !player.$img.length) {
                        console.warn('Image element lost, trying to recover:', animId);
                        const $player = $('.swpc-animation-player[data-animation-id="' + animId + '"]');
                        player.$img = $player.find('img.animation-frame');
                        if (!player.$img || !player.$img.length) {
                            console.error('Could not recover image element, stopping animation:', animId);
                            clearInterval(player.interval);
                            player.interval = null;
                            player.playing = false;
                            cancelImageLoads(animId);
                            return;
                        }
                    }
                    
                    // Preload-and-swap approach: preload next frame, then swap it in smoothly
                    // This eliminates flickering by having the next image ready before swapping
                    
                    const cacheBuster = '?t=' + Date.now() + '&f=' + player.currentFrame;
                    const urlWithCache = frameUrl + (frameUrl.indexOf('?') === -1 ? cacheBuster : '&' + cacheBuster.substring(2));
                    
                    // Get the player container
                    const $player = $('.swpc-animation-player[data-animation-id="' + animId + '"]');
                    
                    // Initialize image buffer if not exists
                    if (!player.imageBuffer) {
                        player.imageBuffer = [];
                        player.currentBufferIndex = 0;
                    }
                    
                    // Find or create next image in buffer
                    let $nextImg = null;
                    const bufferSize = 2; // Keep 2 images ahead
                    
                    // Clean up old images beyond buffer size
                    if (player.imageBuffer.length > bufferSize) {
                        const $oldImg = player.imageBuffer.shift();
                        if ($oldImg && $oldImg.length) {
                            $oldImg.remove();
                        }
                    }
                    
                    // Create new image element for this frame
                    $nextImg = $('<img>')
                        .addClass('animation-frame')
                        .css({
                            'position': 'absolute',
                            'top': '0',
                            'left': '0',
                            'width': '100%',
                            'height': '100%',
                            'object-fit': 'contain',
                            'opacity': '0',
                            'z-index': '1',
                            'transition': 'opacity 0.1s ease-in-out'
                        });
                    
                    // Add to buffer
                    player.imageBuffer.push($nextImg);
                    $player.append($nextImg);
                    
                    // Preload the image
                    $nextImg.attr('src', urlWithCache);
                    
                    // When image loads, swap it in
                    $nextImg.one('load', function() {
                        // Hide current image
                        if (player.$img && player.$img.length) {
                            player.$img.css('opacity', '0');
                        }
                        
                        // Show new image
                        $nextImg.css({
                            'opacity': '1',
                            'z-index': '2'
                        });
                        
                        // Update player's main image reference
                        if (player.$img && player.$img.length && player.$img[0] !== $nextImg[0]) {
                            // Remove old image after a short delay (let transition complete)
                            setTimeout(function() {
                                if (player.$img && player.$img.length && player.$img[0] !== $nextImg[0]) {
                                    player.$img.remove();
                                }
                            }, 100);
                        }
                        
                        player.$img = $nextImg;
                        
                        // Update slider
                        const $slider = $player.data('slider');
                        if ($slider && $slider.length) {
                            $slider.val(player.currentFrame);
                        }
                    });
                    
                    // Handle errors
                    $nextImg.one('error', function() {
                        // Remove failed image from buffer
                        const idx = player.imageBuffer.indexOf($nextImg);
                        if (idx >= 0) {
                            player.imageBuffer.splice(idx, 1);
                        }
                        $nextImg.remove();
                    });
                }, frameDelay)
            };
            
            console.log('Animation started successfully for:', animId, 'with', validUrls.length, 'frames');
            
            // Don't update global play/pause button for individual animations
            // It should only update when "Play All" is used
        }, animId);
    }

    /**
     * Cancel all image loads for a specific animation
     */
    function cancelImageLoads(animId) {
        const loads = imageLoadingQueue.activeLoads.get(animId);
        if (loads && loads.length > 0) {
            loads.forEach(function(load) {
                if (load.img) {
                    // Clear src to cancel the request
                    load.img.src = '';
                    load.img.onload = null;
                    load.img.onerror = null;
                }
                if (load.timeout) {
                    clearTimeout(load.timeout);
                }
                imageLoadingQueue.currentLoads = Math.max(0, imageLoadingQueue.currentLoads - 1);
            });
            imageLoadingQueue.activeLoads.delete(animId);
        }
    }
    
    /**
     * Process the next item in the image loading queue
     */
    function processImageQueue() {
        // Don't process if we're at max concurrent loads
        if (imageLoadingQueue.currentLoads >= imageLoadingQueue.maxConcurrent) {
            return;
        }
        
        // Process queued items
        while (imageLoadingQueue.queue.length > 0 && imageLoadingQueue.currentLoads < imageLoadingQueue.maxConcurrent) {
            const item = imageLoadingQueue.queue.shift();
            if (!item) continue;
            
            const { animId, url, index, callback, validUrls, loaded, failed, total } = item;
            
            // Check if this animation was cancelled
            if (!imageLoadingQueue.activeLoads.has(animId)) {
                continue; // Skip if animation was cancelled
            }
            
            imageLoadingQueue.currentLoads++;
            
            const img = new Image();
            const loadId = animId + '_' + index;
            
            // Set a timeout for each image load (5 seconds max)
            const timeout = setTimeout(function() {
                if (!img.complete && imageLoadingQueue.activeLoads.has(animId)) {
                    failed.value++;
                    loaded.value++;
                    imageLoadingQueue.currentLoads = Math.max(0, imageLoadingQueue.currentLoads - 1);
                    
                    // Remove from active loads
                    const loads = imageLoadingQueue.activeLoads.get(animId);
                    if (loads) {
                        const idx = loads.findIndex(l => l.id === loadId);
                        if (idx >= 0) loads.splice(idx, 1);
                    }
                    
                    if (loaded.value === total && callback) {
                        callback(validUrls);
                    } else {
                        // Process next in queue
                        processImageQueue();
                    }
                }
            }, 5000);
            
            img.onload = function() {
                if (!imageLoadingQueue.activeLoads.has(animId)) {
                    // Animation was cancelled, don't process
                    imageLoadingQueue.currentLoads = Math.max(0, imageLoadingQueue.currentLoads - 1);
                    return;
                }
                
                clearTimeout(timeout);
                // Only add to valid URLs if image loaded successfully
                validUrls.push(url);
                loaded.value++;
                imageLoadingQueue.currentLoads = Math.max(0, imageLoadingQueue.currentLoads - 1);
                
                // Remove from active loads
                const loads = imageLoadingQueue.activeLoads.get(animId);
                if (loads) {
                    const idx = loads.findIndex(l => l.id === loadId);
                    if (idx >= 0) loads.splice(idx, 1);
                }
                
                if (loaded.value === total && callback) {
                    callback(validUrls);
                } else {
                    // Process next in queue
                    processImageQueue();
                }
            };
            
            img.onerror = function(e) {
                if (!imageLoadingQueue.activeLoads.has(animId)) {
                    // Animation was cancelled, don't process
                    imageLoadingQueue.currentLoads = Math.max(0, imageLoadingQueue.currentLoads - 1);
                    return;
                }
                
                clearTimeout(timeout);
                failed.value++;
                loaded.value++;
                imageLoadingQueue.currentLoads = Math.max(0, imageLoadingQueue.currentLoads - 1);
                
                // Remove from active loads
                const loads = imageLoadingQueue.activeLoads.get(animId);
                if (loads) {
                    const idx = loads.findIndex(l => l.id === loadId);
                    if (idx >= 0) loads.splice(idx, 1);
                }
                
                if (loaded.value === total && callback) {
                    callback(validUrls);
                } else {
                    // Process next in queue
                    processImageQueue();
                }
            };
            
            // Suppress CORS errors in console (they're harmless for <img> tags)
            img.crossOrigin = 'anonymous';
            
            // Store load info for cancellation
            const loadInfo = {
                id: loadId,
                img: img,
                timeout: timeout
            };
            if (!imageLoadingQueue.activeLoads.has(animId)) {
                imageLoadingQueue.activeLoads.set(animId, []);
            }
            imageLoadingQueue.activeLoads.get(animId).push(loadInfo);
            
            // Start loading
            img.src = url;
        }
    }
    
    // Preload images and filter out invalid ones with queue management
    function preloadImages(urls, callback, animId) {
        if (!animId) {
            animId = 'unknown_' + Date.now();
        }
        
        let loaded = { value: 0 };
        let failed = { value: 0 };
        const total = urls.length;
        const validUrls = []; // Store only URLs that successfully load
        let callbackCalled = false; // Ensure callback is only called once
        
        if (total === 0) {
            if (callback) callback([]);
            return;
        }
        
        // Limit preloading to first 30 frames for better performance
        const urlsToPreload = urls.slice(0, 30);
        const remaining = urls.length - urlsToPreload.length;
        
        console.log('Preloading', urlsToPreload.length, 'of', total, 'frames for animation:', animId);
        
        // Initialize active loads tracking for this animation
        imageLoadingQueue.activeLoads.set(animId, []);
        
        // Single callback function that's only called once
        const finalCallback = function() {
            if (callbackCalled) return;
            callbackCalled = true;
            
            // Add remaining URLs that weren't preloaded
            if (remaining > 0) {
                validUrls.push.apply(validUrls, urls.slice(30));
            }
            
            if (callback) {
                callback(validUrls);
            }
        };
        
        // Add all URLs to queue
        urlsToPreload.forEach(function(url, index) {
            imageLoadingQueue.queue.push({
                animId: animId,
                url: url,
                index: index,
                callback: finalCallback,
                validUrls: validUrls,
                loaded: loaded,
                failed: failed,
                total: urlsToPreload.length
            });
        });
        
        // Start processing queue
        processImageQueue();
        
        // If we have more than 30 frames, start animation anyway after a short delay
        if (remaining > 0) {
            setTimeout(function() {
                if (loaded.value < urlsToPreload.length && !callbackCalled && imageLoadingQueue.activeLoads.has(animId)) {
                    console.log('Starting animation with partial preload. Valid URLs:', validUrls.length);
                    finalCallback();
                }
            }, 2000); // Wait max 2 seconds for preload
        }
    }
    
    // Seek to specific frame
    window.seekAnimation = function(animId, frameIndex) {
        const player = animationPlayers[animId];
        if (!player || !player.imageUrls) {
            return;
        }
        
        // Stop current animation if playing
        if (player.playing && player.interval) {
            clearInterval(player.interval);
            player.playing = false;
            cancelImageLoads(animId);
        }
        
        // Set frame
        frameIndex = Math.max(0, Math.min(frameIndex, player.imageUrls.length - 1));
        player.currentFrame = frameIndex;
        
        // Verify image element is still valid
        if (!player.$img || !player.$img.length) {
            console.warn('Image element lost during seek, trying to recover:', animId);
            const $player = $('.swpc-animation-player[data-animation-id="' + animId + '"]');
            player.$img = $player.find('img.animation-frame');
            if (!player.$img || !player.$img.length) {
                console.error('Could not recover image element during seek:', animId);
                return;
            }
        }
        
        const frameUrl = player.imageUrls[frameIndex];
        // Use cache-busting to force reload
        const cacheBuster = '?t=' + Date.now();
        const urlWithCache = frameUrl + (frameUrl.indexOf('?') === -1 ? cacheBuster : '&' + cacheBuster.substring(2));
        player.$img.attr('src', urlWithCache).show();
        
        // Handle image load errors
        player.$img.off('error.animation').on('error.animation', function() {
            console.warn('Seek image failed to load, trying original URL:', frameUrl);
            $(this).attr('src', frameUrl);
        });
        
        // Update play button icon
        const $player = $('.swpc-animation-player[data-animation-id="' + animId + '"]');
        const $playBtn = $player.find('.animation-controls .btn');
        if ($playBtn.length) {
            $playBtn.find('i').removeClass('fa-pause').addClass('fa-play');
        }
    };
    
    // Helper function to update fullscreen frame display (with preload-and-swap)
    function updateFullscreenFrame(frameIndex, imageUrls, $fsImg, $fsSlider, $fsFrameInfo, fsImageBuffer) {
        frameIndex = Math.max(0, Math.min(frameIndex, imageUrls.length - 1));
        
        let frameUrl = imageUrls[frameIndex];
        
        // Decode URL-encoded filenames if needed
        try {
            frameUrl = decodeURIComponent(frameUrl);
        } catch (e) {
            // If decoding fails, use original URL
        }
        
        // Use cache-busting to force reload
        const cacheBuster = '?t=' + Date.now() + '&f=' + frameIndex;
        const urlWithCache = frameUrl + (frameUrl.indexOf('?') === -1 ? cacheBuster : '&' + cacheBuster.substring(2));
        
        // Initialize buffer if needed
        if (!fsImageBuffer) {
            fsImageBuffer = [];
        }
        
        // Clean up old images beyond buffer size
        const bufferSize = 2;
        if (fsImageBuffer.length > bufferSize) {
            const $oldImg = fsImageBuffer.shift();
            if ($oldImg && $oldImg.length) {
                $oldImg.remove();
            }
        }
        
        // Get container
        const $container = $fsImg.parent();
        
        // Create new image element
        const $nextImg = $('<img>')
            .attr('src', urlWithCache)
            .css({
                'position': 'absolute',
                'top': '0',
                'left': '0',
                'max-width': '100%',
                'max-height': 'calc(100vh - 180px)',
                'object-fit': 'contain',
                'opacity': '0',
                'z-index': '1',
                'margin-bottom': '80px',
                'transition': 'opacity 0.1s ease-in-out'
            });
        
        // Add to buffer
        fsImageBuffer.push($nextImg);
        $container.append($nextImg);
        
        // When image loads, swap it in
        $nextImg.one('load', function() {
            // Hide current image
            $fsImg.css('opacity', '0');
            
            // Show new image
            $nextImg.css({
                'opacity': '1',
                'z-index': '2'
            });
            
            // Update reference and remove old image after transition
            if ($fsImg[0] !== $nextImg[0]) {
                setTimeout(function() {
                    if ($fsImg && $fsImg.length && $fsImg[0] !== $nextImg[0]) {
                        $fsImg.remove();
                    }
                }, 100);
            }
            
            // Update main image reference (we'll need to pass this back)
            $fsImg = $nextImg;
        });
        
        // Handle errors
        $nextImg.one('error', function() {
            const idx = fsImageBuffer.indexOf($nextImg);
            if (idx >= 0) {
                fsImageBuffer.splice(idx, 1);
            }
            $nextImg.remove();
        });
        
        $fsSlider.val(frameIndex);
        $fsFrameInfo.text('Frame ' + (frameIndex + 1) + ' / ' + imageUrls.length);
        
        return { frameIndex: frameIndex, buffer: fsImageBuffer, $img: $fsImg };
    }
    
    // Open animation in fullscreen modal
    window.openAnimationFullscreen = function(anim) {
        if (!anim || !anim.directory) {
            return;
        }
        
        // Fetch fresh data for this animation when opening fullscreen
        const directory = anim.directory;
        const animId = anim.id;
        
        // Show loading indicator
        const $container = $('#swpc-products-container');
        const originalContent = $container.html();
        
        // Fetch fresh animation data
        $.ajax({
            url: 'api/get_swpc_animations.php',
            method: 'GET',
            dataType: 'json',
            data: {
                directory: directory,
                fetchFullFrames: true
            },
            cache: false,
            success: function(response) {
                if (response && response.success && response.animations) {
                    // Find the matching animation
                    let freshAnim = null;
                    for (let i = 0; i < response.animations.length; i++) {
                        if (response.animations[i].directory === directory) {
                            freshAnim = response.animations[i];
                            break;
                        }
                    }
                    
                    // Use fresh animation if found, otherwise fall back to original
                    if (!freshAnim || !freshAnim.frames || freshAnim.frames.length === 0) {
                        freshAnim = anim; // Use original if fresh fetch failed
                    }
                    
                    // Extract image URLs from fresh animation and sort by timestamp
                    const frameData = [];
                    freshAnim.frames.forEach(function(f) {
                        let url = null;
                        let timestamp = null;
                        
                        if (typeof f === 'string') {
                            url = f;
                        } else if (f && typeof f === 'object') {
                            url = f.display_url || f.url || f.image_url || f.src;
                            timestamp = f.image_timestamp || f.timestamp || f.last_modified || null;
                        }
                        
                        if (url) {
                            frameData.push({
                                url: url,
                                timestamp: timestamp
                            });
                        }
                    });
                    
                    // Sort frames by timestamp to ensure chronological order
                    frameData.sort(function(a, b) {
                        if (!a.timestamp && !b.timestamp) return 0;
                        if (!a.timestamp) return 1;
                        if (!b.timestamp) return -1;
                        const timeA = new Date(a.timestamp).getTime();
                        const timeB = new Date(b.timestamp).getTime();
                        return timeA - timeB; // Ascending order (oldest first)
                    });
                    
                    const imageUrls = frameData.map(function(f) { return f.url; });
                    
                    if (imageUrls.length === 0) {
                        alert('No frames available for this animation.');
                        return;
                    }
                    
                    openFullscreenModal(freshAnim, imageUrls);
                } else {
                    // Fall back to original animation data
                    openFullscreenModal(anim, extractImageUrls(anim));
                }
            },
            error: function() {
                // Fall back to original animation data on error
                openFullscreenModal(anim, extractImageUrls(anim));
            }
        });
    };
    
    // Helper function to extract image URLs from animation and sort by timestamp
    function extractImageUrls(anim) {
        const frameData = [];
        if (anim && anim.frames) {
            anim.frames.forEach(function(f) {
                let url = null;
                let timestamp = null;
                
                if (typeof f === 'string') {
                    url = f;
                } else if (f && typeof f === 'object') {
                    url = f.display_url || f.url || f.image_url || f.src;
                    timestamp = f.image_timestamp || f.timestamp || f.last_modified || null;
                }
                
                if (url) {
                    frameData.push({
                        url: url,
                        timestamp: timestamp
                    });
                }
            });
        }
        
        // Sort frames by timestamp to ensure chronological order
        frameData.sort(function(a, b) {
            if (!a.timestamp && !b.timestamp) return 0;
            if (!a.timestamp) return 1;
            if (!b.timestamp) return -1;
            const timeA = new Date(a.timestamp).getTime();
            const timeB = new Date(b.timestamp).getTime();
            return timeA - timeB; // Ascending order (oldest first)
        });
        
        return frameData.map(function(f) { return f.url; });
    }
    
    // Open fullscreen modal with animation data
    function openFullscreenModal(anim, imageUrls) {
        if (!imageUrls || imageUrls.length === 0) {
            alert('No frames available for this animation.');
            return;
        }
        
        // Create or get fullscreen modal
        let $modal = $('#swpc-animation-fullscreen-modal');
        if ($modal.length === 0) {
            $modal = $('<div class="modal fade" id="swpc-animation-fullscreen-modal" tabindex="-1" aria-hidden="true">' +
                '<div class="modal-dialog modal-fullscreen">' +
                '<div class="modal-content" style="background-color: #000;">' +
                '<div class="modal-header border-0" style="background-color: #000;">' +
                '<h5 class="modal-title text-white" id="swpc-animation-title">' + (anim.name || 'Animation') + '</h5>' +
                '<button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>' +
                '</div>' +
                '<div class="modal-body" style="position: relative; min-height: calc(100vh - 120px); padding: 1rem; padding-bottom: 140px; display: flex; align-items: center; justify-content: center; overflow: hidden;">' +
                '<div id="swpc-animation-viewer" style="width: 100%; height: 100%; position: relative; display: flex; align-items: center; justify-content: center;">' +
                '<img id="swpc-animation-fullscreen-img" src="" alt="" style="max-width: 100%; max-height: calc(100vh - 180px); object-fit: contain; margin-bottom: 80px;">' +
                '</div>' +
                '<div id="swpc-animation-fullscreen-controls" style="position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); width: 90%; max-width: 800px; background: rgba(0,0,0,0.85); padding: 1rem; border-radius: 8px; z-index: 1060; opacity: 0.8; transition: opacity 0.3s; box-shadow: 0 -2px 10px rgba(0,0,0,0.5);">' +
                '<div class="d-flex align-items-center gap-3">' +
                '<button id="swpc-fs-play" class="btn btn-sm btn-light"><i class="fas fa-play"></i></button>' +
                '<span id="swpc-fs-frame-info" class="text-white small" style="min-width: 100px;">Frame 1 / ' + imageUrls.length + '</span>' +
                '<input type="range" id="swpc-fs-slider" class="form-range flex-grow-1" min="0" max="' + (imageUrls.length - 1) + '" value="0" style="max-width: 500px; cursor: pointer;">' +
                '<span class="text-white-50 small" style="font-size: 0.7rem; white-space: nowrap;"><i class="fas fa-keyboard"></i> ← →</span>' +
                '</div>' +
                '</div>' +
                '</div>' +
                '</div>' +
                '</div>').appendTo('body');
            
            // Make controls fade on hover over image, show on hover over controls
            $modal.on('mouseenter', '#swpc-animation-viewer', function() {
                $('#swpc-animation-fullscreen-controls').css('opacity', '0.3');
            }).on('mouseleave', '#swpc-animation-viewer', function() {
                $('#swpc-animation-fullscreen-controls').css('opacity', '0.8');
            }).on('mouseenter', '#swpc-animation-fullscreen-controls', function() {
                $(this).css('opacity', '1');
            }).on('mouseleave', '#swpc-animation-fullscreen-controls', function() {
                $(this).css('opacity', '0.8');
            });
        }
        
        // Set title
        $('#swpc-animation-title').text(anim.name || 'Animation');
        
        // Initialize fullscreen animation player
        let fsCurrentFrame = 0;
        let fsPlaying = false;
        let fsInterval = null;
        let fsImageBuffer = [];
        let $fsImg = $('#swpc-animation-fullscreen-img');
        const $fsSlider = $('#swpc-fs-slider');
        const $fsPlayBtn = $('#swpc-fs-play');
        const $fsFrameInfo = $('#swpc-fs-frame-info');
        const $fsContainer = $('#swpc-animation-viewer');
        
        // Ensure container has relative positioning for absolute children
        $fsContainer.css('position', 'relative');
        
        // Set initial frame with cache-busting
        const initialCacheBuster = '?t=' + Date.now();
        const initialUrl = imageUrls[0] + (imageUrls[0].indexOf('?') === -1 ? initialCacheBuster : '&' + initialCacheBuster.substring(2));
        $fsImg.attr('src', initialUrl)
            .css({
                'position': 'absolute',
                'top': '0',
                'left': '0',
                'max-width': '100%',
                'max-height': 'calc(100vh - 180px)',
                'object-fit': 'contain',
                'opacity': '1',
                'z-index': '2',
                'margin-bottom': '80px',
                'transition': 'opacity 0.1s ease-in-out'
            })
            .show();
        $fsSlider.attr('max', imageUrls.length - 1).val(0);
        $fsFrameInfo.text('Frame 1 / ' + imageUrls.length);
        
        // Handle image load errors - prevent infinite retries
        let fsRetryCount = 0;
        const MAX_FS_RETRIES = 1;
        $fsImg.off('error.fullscreen').on('error.fullscreen', function() {
            if (fsRetryCount < MAX_FS_RETRIES) {
                fsRetryCount++;
                console.warn('Fullscreen image failed to load, trying original URL:', imageUrls[fsCurrentFrame]);
                $(this).attr('src', imageUrls[fsCurrentFrame]);
            } else {
                // Stop retrying after max attempts
                fsRetryCount = 0;
                console.error('Fullscreen image failed to load after retries:', imageUrls[fsCurrentFrame]);
            }
        });
        
        // Play/Pause button
        $fsPlayBtn.off('click').on('click', function() {
            if (fsPlaying) {
                // Pause
                if (fsInterval) {
                    clearInterval(fsInterval);
                    fsInterval = null;
                }
                fsPlaying = false;
                $(this).find('i').removeClass('fa-pause').addClass('fa-play');
            } else {
                // Play
                fsPlaying = true;
                $(this).find('i').removeClass('fa-play').addClass('fa-pause');
                fsInterval = setInterval(function() {
                    if (!fsPlaying || !imageUrls || imageUrls.length === 0) {
                        if (fsInterval) {
                            clearInterval(fsInterval);
                            fsInterval = null;
                        }
                        fsPlaying = false;
                        return;
                    }
                    
                    fsCurrentFrame = (fsCurrentFrame + 1) % imageUrls.length;
                    let frameUrl = imageUrls[fsCurrentFrame];
                    
                    // Decode URL-encoded filenames if needed
                    try {
                        frameUrl = decodeURIComponent(frameUrl);
                    } catch (e) {
                        // If decoding fails, use original URL
                    }
                    
                    // Use preload-and-swap approach
                    const cacheBuster = '?t=' + Date.now() + '&f=' + fsCurrentFrame;
                    const urlWithCache = frameUrl + (frameUrl.indexOf('?') === -1 ? cacheBuster : '&' + cacheBuster.substring(2));
                    
                    // Clean up old images beyond buffer size
                    const bufferSize = 2;
                    if (fsImageBuffer.length > bufferSize) {
                        const $oldImg = fsImageBuffer.shift();
                        if ($oldImg && $oldImg.length) {
                            $oldImg.remove();
                        }
                    }
                    
                    // Create new image element
                    const $nextImg = $('<img>')
                        .attr('src', urlWithCache)
                        .css({
                            'position': 'absolute',
                            'top': '0',
                            'left': '0',
                            'max-width': '100%',
                            'max-height': 'calc(100vh - 180px)',
                            'object-fit': 'contain',
                            'opacity': '0',
                            'z-index': '1',
                            'margin-bottom': '80px'
                        });
                    
                    // Add to buffer
                    fsImageBuffer.push($nextImg);
                    $fsContainer.append($nextImg);
                    
                    // When image loads, swap it in
                    $nextImg.one('load', function() {
                        // Hide current image
                        $fsImg.css('opacity', '0');
                        
                        // Show new image
                        $nextImg.css({
                            'opacity': '1',
                            'z-index': '2'
                        });
                        
                        // Remove old image after transition
                        if ($fsImg[0] !== $nextImg[0]) {
                            setTimeout(function() {
                                if ($fsImg && $fsImg.length && $fsImg[0] !== $nextImg[0]) {
                                    $fsImg.remove();
                                }
                            }, 100);
                        }
                        
                        // Update reference
                        $fsImg = $nextImg;
                        
                        $fsSlider.val(fsCurrentFrame);
                        $fsFrameInfo.text('Frame ' + (fsCurrentFrame + 1) + ' / ' + imageUrls.length);
                    });
                    
                    // Handle errors
                    $nextImg.one('error', function() {
                        const idx = fsImageBuffer.indexOf($nextImg);
                        if (idx >= 0) {
                            fsImageBuffer.splice(idx, 1);
                        }
                        $nextImg.remove();
                    });
                }, 500); // 2 fps (slower for smooth playback and better visibility)
            }
        });
        
        // Slider
        $fsSlider.off('input').on('input', function() {
            const newFrame = parseInt($(this).val()) || 0;
            const result = updateFullscreenFrame(
                newFrame,
                imageUrls,
                $fsImg,
                $fsSlider,
                $fsFrameInfo,
                fsImageBuffer
            );
            
            if (result) {
                fsCurrentFrame = result.frameIndex;
                fsImageBuffer = result.buffer;
                $fsImg = result.$img;
            }
            
            // Stop playing if seeking
            if (fsPlaying && fsInterval) {
                clearInterval(fsInterval);
                fsInterval = null;
                fsPlaying = false;
                $fsPlayBtn.find('i').removeClass('fa-pause').addClass('fa-play');
            }
        });
        
        // Keyboard controls: Left/Right arrows for frame navigation
        const keyboardHandler = function(e) {
            // Only handle if modal is visible
            if (!$modal.hasClass('show')) {
                return;
            }
            
            // Don't handle if user is typing in an input field
            if ($(e.target).is('input, textarea, select')) {
                return;
            }
            
            // Handle arrow keys
            if (e.key === 'ArrowLeft' || e.keyCode === 37) {
                e.preventDefault();
                e.stopPropagation();
                
                // Go to previous frame
                fsCurrentFrame = (fsCurrentFrame - 1 + imageUrls.length) % imageUrls.length;
                const result = updateFullscreenFrame(fsCurrentFrame, imageUrls, $fsImg, $fsSlider, $fsFrameInfo, fsImageBuffer);
                if (result) {
                    fsCurrentFrame = result.frameIndex;
                    fsImageBuffer = result.buffer;
                    $fsImg = result.$img;
                }
                
                // Stop playing if navigating manually
                if (fsPlaying && fsInterval) {
                    clearInterval(fsInterval);
                    fsInterval = null;
                    fsPlaying = false;
                    $fsPlayBtn.find('i').removeClass('fa-pause').addClass('fa-play');
                }
                
                console.log('Left arrow: Frame', fsCurrentFrame + 1, 'of', imageUrls.length);
            } else if (e.key === 'ArrowRight' || e.keyCode === 39) {
                e.preventDefault();
                e.stopPropagation();
                
                // Go to next frame
                fsCurrentFrame = (fsCurrentFrame + 1) % imageUrls.length;
                const result = updateFullscreenFrame(fsCurrentFrame, imageUrls, $fsImg, $fsSlider, $fsFrameInfo, fsImageBuffer);
                if (result) {
                    fsCurrentFrame = result.frameIndex;
                    fsImageBuffer = result.buffer;
                    $fsImg = result.$img;
                }
                
                // Stop playing if navigating manually
                if (fsPlaying && fsInterval) {
                    clearInterval(fsInterval);
                    fsInterval = null;
                    fsPlaying = false;
                    $fsPlayBtn.find('i').removeClass('fa-pause').addClass('fa-play');
                }
                
                console.log('Right arrow: Frame', fsCurrentFrame + 1, 'of', imageUrls.length);
            }
        };
        
        // Add keyboard event listener with higher priority
        $(document).off('keydown.swpc-fullscreen').on('keydown.swpc-fullscreen', keyboardHandler);
        
        // Also add to modal for better capture
        $modal.off('keydown.swpc-fullscreen').on('keydown.swpc-fullscreen', keyboardHandler);
        
        // Clean up on modal close
        $modal.off('hidden.bs.modal').on('hidden.bs.modal', function() {
            if (fsInterval) {
                clearInterval(fsInterval);
                fsInterval = null;
            }
            fsPlaying = false;
            // Remove keyboard handlers
            $(document).off('keydown.swpc-fullscreen');
            $modal.off('keydown.swpc-fullscreen');
        });
        
        // Show modal
        $modal.modal('show');
    };
    
    // Initialize refresh button handler
    $(document).ready(function() {
        $(document).on('click', '#btn-refresh-swpc-products', function() {
            const $btn = $(this);
            const $icon = $btn.find('i');
            $btn.prop('disabled', true);
            $icon.addClass('fa-spin');
            
            // Trigger background refresh of products
            $.ajax({
                url: 'api/refresh_swpc_products.php',
                method: 'GET',
                dataType: 'json',
                timeout: 60000, // Increased timeout to 60 seconds for SUVI directory fetching
                success: function(response) {
                    if (response.success) {
                        // Show success message
                        const alert = $('<div class="alert alert-success alert-dismissible fade show position-fixed top-0 start-50 translate-middle-x mt-3" style="z-index: 9999;"><i class="fas fa-check-circle me-2"></i>SWPC products refresh started! This may take a few minutes.<button type="button" class="btn-close" data-bs-dismiss="alert"></button></div>');
                        $('body').append(alert);
                        setTimeout(() => alert.fadeOut(() => alert.remove()), 5000);
                        
                        // Reload products after a delay to show any newly fetched data
                        setTimeout(function() {
                            window.loadSwpcProducts();
                        }, 3000);
                    } else {
                        const alert = $('<div class="alert alert-warning alert-dismissible fade show position-fixed top-0 start-50 translate-middle-x mt-3" style="z-index: 9999;"><i class="fas fa-exclamation-triangle me-2"></i>Refresh started but may have issues.<button type="button" class="btn-close" data-bs-dismiss="alert"></button></div>');
                        $('body').append(alert);
                        setTimeout(() => alert.fadeOut(() => alert.remove()), 5000);
                    }
                },
                error: function(xhr, status, error) {
                    console.error('Failed to trigger SWPC products refresh:', status, error);
                    const alert = $('<div class="alert alert-danger alert-dismissible fade show position-fixed top-0 start-50 translate-middle-x mt-3" style="z-index: 9999;"><i class="fas fa-exclamation-circle me-2"></i>Failed to start refresh. Check console for details.<button type="button" class="btn-close" data-bs-dismiss="alert"></button></div>');
                    $('body').append(alert);
                    setTimeout(() => alert.fadeOut(() => alert.remove()), 5000);
                },
                complete: function() {
                    // Re-enable button after a delay
                    setTimeout(function() {
                        $btn.prop('disabled', false);
                        $icon.removeClass('fa-spin');
                    }, 2000);
                }
            });
        });
    });
})();

