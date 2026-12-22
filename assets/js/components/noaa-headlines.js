/**
 * NOAA Headlines Component
 * Handles SWPC/NOAA headlines loading and rendering
 */
(function() {
    'use strict';
    
    // Helper function for formatting timestamps (if not available globally)
    function formatSummaryTimestamp(utcString) {
        if (typeof window.formatSummaryTimestamp === 'function') {
            return window.formatSummaryTimestamp(utcString);
        }
        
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
    
    window.loadSwpcHeadlines = function(showLoading = true) {
        const $grid = $('#swpc-headlines-grid');
        if (!$grid.length) {
            console.warn('NOAA headlines grid not found');
            return;
        }
        
        if (showLoading) {
            $grid.html('<div class="col-12 text-center text-muted py-4">Loading NOAA headlines...</div>');
        }

        // Always use cache-busting and ensure fresh data
        const cacheBuster = Date.now();
        $.ajax({
            url: 'api/get_swpc_headlines.php',
            method: 'GET',
            dataType: 'json',
            data: {
                limit: 6,
                _t: cacheBuster // Cache-busting parameter
            },
            cache: false,
            headers: {
                'Cache-Control': 'no-cache, no-store, must-revalidate',
                'Pragma': 'no-cache',
                'Expires': '0'
            },
            success: function(response) {
                if (response && response.success) {
                    console.log('NOAA headlines loaded:', response.count, 'items');
                    console.log('Headlines:', response.data.map(h => h.headline));
                    window.renderSwpcHeadlines(response.data || []);
                } else {
                    console.warn('NOAA headlines API returned unsuccessful response:', response);
                    window.renderSwpcHeadlines([]);
                }
            },
            error: function(xhr, status, error) {
                console.error('Error loading NOAA headlines:', status, error);
                $grid.html('<div class="col-12 text-center text-danger py-4">Error loading NOAA headlines. Please try again later.</div>');
            }
        });
    };

    window.renderSwpcHeadlines = function(items) {
        const $grid = $('#swpc-headlines-grid');
        if (!$grid.length) {
            return;
        }
        if (!items || items.length === 0) {
            $grid.html('<div class="col-12 text-center text-muted py-4">No current SWPC alerts.</div>');
            return;
        }

        $grid.empty();
        items.forEach(item => {
            const imageUrl = item.image_url || '';
            const published = formatSummaryTimestamp(item.published_at || item.created_at || null);
            const $col = $('<div>').addClass('col-xl-4 col-lg-4 col-md-6 mb-3');
            const $card = $('<div>').addClass('card swpc-headline-card h-100 shadow-sm border-0');

            if (imageUrl) {
                const $imgWrapper = $('<div>').addClass('headline-image-wrapper');
                const $img = $('<img>')
                    .addClass('headline-image')
                    .attr('src', imageUrl)
                    .attr('alt', item.headline || 'NOAA headline image')
                    .css('cursor', 'pointer')
                    .on('click', function() {
                        if (typeof window.openImageViewerWithGallery === 'function') {
                            window.openImageViewerWithGallery(imageUrl, item.headline || 'NOAA Headline', []);
                        }
                    });
                $img.on('error', function() {
                    $(this).replaceWith($('<div>').addClass('headline-image-placeholder').html('<i class="fas fa-image"></i>'));
                });
                $imgWrapper.append($img);
                $card.append($imgWrapper);
            }

            const $body = $('<div>').addClass('card-body d-flex flex-column');
            $body.append($('<h5>').addClass('card-title').text(item.headline || 'NOAA Headline'));
            if (item.subheadline) {
                $body.append($('<h6>').addClass('card-subtitle text-muted mb-2').text(item.subheadline));
            }
            if (item.description) {
                $body.append($('<p>').addClass('card-text flex-grow-1').text(item.description));
            }
            if (published) {
                $body.append($('<div>').addClass('small text-muted mb-2').text(published));
            }

            if (item.link_url) {
                const $link = $('<a>')
                    .attr('href', item.link_url)
                    .attr('target', '_blank')
                    .addClass('btn btn-sm btn-outline-primary mt-auto align-self-start')
                    .text('View on NOAA');
                $body.append($link);
            }

            $card.append($body);
            $col.append($card);
            $grid.append($col);
        });
    };
    
    // Auto-initialize when component container is present and visible
    // This handles both dashboard and card-view pages
    function autoInitialize() {
        // Wait for jQuery to be available
        if (typeof jQuery === 'undefined') {
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', autoInitialize);
            } else {
                setTimeout(autoInitialize, 100);
            }
            return;
        }
        
        const $grid = $('#swpc-headlines-grid');
        if (!$grid.length) {
            // Retry if grid not found yet (might be loading)
            setTimeout(autoInitialize, 200);
            return;
        }
        
        // Check if we're on card-view page (card body is always visible)
        const isCardViewPage = document.body.classList.contains('card-view-page');
        
        // Check if card is expanded on dashboard
        const $cardBody = $grid.closest('.card-body');
        const isCardExpanded = isCardViewPage || 
                              (!$cardBody.hasClass('collapse') && $cardBody.css('display') !== 'none');
        
        // On card-view page or if card is already expanded, load immediately
        if (isCardViewPage || isCardExpanded) {
            console.log('Auto-initializing NOAA headlines component');
            // Use a small delay to ensure DOM is fully ready and scripts are loaded
            setTimeout(function() {
                window.loadSwpcHeadlines(true);
            }, 300);
        }
    }
    
    // Initialize when DOM is ready - try multiple strategies
    function startInitialization() {
        if (typeof jQuery !== 'undefined') {
            // jQuery is available, use it
            if (jQuery(document).ready) {
                jQuery(document).ready(function() {
                    autoInitialize();
                });
            } else {
                // jQuery loaded but document.ready not available yet
                setTimeout(function() {
                    if (typeof jQuery !== 'undefined' && jQuery(document).ready) {
                        jQuery(document).ready(autoInitialize);
                    } else {
                        autoInitialize();
                    }
                }, 100);
            }
        } else {
            // jQuery not loaded yet, wait for it
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', function() {
                    // Wait a bit more for jQuery
                    setTimeout(autoInitialize, 200);
                });
            } else {
                // DOM already loaded, but jQuery might still be loading
                setTimeout(autoInitialize, 200);
            }
        }
    }
    
    // Start initialization
    startInitialization();
    
    // Refresh button handler
    $(document).on('click', '#btn-refresh-noaa-headlines', function() {
        const $btn = $(this);
        const $icon = $btn.find('i');
        $btn.prop('disabled', true);
        $icon.addClass('fa-spin');
        
        window.loadSwpcHeadlines(true);
        
        // Re-enable button after a delay
        setTimeout(function() {
            $btn.prop('disabled', false);
            $icon.removeClass('fa-spin');
        }, 2000);
    });
})();

