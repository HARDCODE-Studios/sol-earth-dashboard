/**
 * Astronomer's Telegram Component
 * Handles loading and rendering of Astronomer's Telegram articles
 */
(function() {
    'use strict';
    
    // Track pagination state
    let currentOffset = 0;
    let articlesPerPage = 10;
    let hasMoreArticles = false;
    let loadedArticleIds = new Set(); // Track loaded articles to prevent duplicates
    
    // Helper function for formatting timestamps
    function formatTimestamp(utcString) {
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
    
    window.loadAstronomersTelegram = function(showLoading = true, offset = 0) {
        // Reset state if this is a fresh load
        if (showLoading && offset === 0) {
            currentOffset = 0;
            loadedArticleIds.clear();
            $('#astronomers-telegram-grid').html('<div class="col-12 text-center text-muted py-4">Loading Astronomer\'s Telegram articles...</div>');
            $('#astronomers-telegram-load-more-wrapper').hide();
        }

        $.ajax({
            url: 'api/get_astronomers_telegram.php',
            method: 'GET',
            dataType: 'json',
            data: {
                limit: articlesPerPage,
                offset: offset,
                _t: Date.now() // Cache-busting parameter
            },
            cache: false,
            success: function(response) {
                if (response && response.success) {
                    const items = response.data || [];
                    hasMoreArticles = response.hasMore || false;
                    
                    if (offset === 0) {
                        // Initial load - replace content
                        window.renderAstronomersTelegram(items, true);
                    } else {
                        // Load more - append content
                        window.renderAstronomersTelegram(items, false);
                    }
                    
                    // Update offset
                    currentOffset = offset + items.length;
                    
                    // Show/hide Load More button based on hasMore flag
                    const $loadMoreWrapper = $('#astronomers-telegram-load-more-wrapper');
                    const $loadMoreBtn = $('#btn-load-more-astronomers-telegram');
                    
                    console.log('Astronomers Telegram - hasMoreArticles:', hasMoreArticles, 'Wrapper exists:', $loadMoreWrapper.length, 'Total:', response.total, 'Current offset:', currentOffset);
                    
                    if (hasMoreArticles && $loadMoreWrapper.length) {
                        $loadMoreWrapper.show();
                        $loadMoreBtn.prop('disabled', false);
                        $loadMoreBtn.find('i').removeClass('fa-spinner fa-spin').addClass('fa-chevron-down');
                    } else {
                        $loadMoreWrapper.hide();
                    }
                } else {
                    if (offset === 0) {
                        window.renderAstronomersTelegram([], true);
                    }
                    $('#astronomers-telegram-load-more-wrapper').hide();
                }
            },
            error: function() {
                if (offset === 0) {
                    window.renderAstronomersTelegram([], true);
                }
                $('#astronomers-telegram-load-more-wrapper').hide();
            }
        });
    };

    window.renderAstronomersTelegram = function(items, clear = true) {
        const $grid = $('#astronomers-telegram-grid');
        if (!$grid.length) {
            return;
        }
        
        if (!items || items.length === 0) {
            if (clear) {
                $grid.html('<div class="col-12 text-center text-muted py-4">No Astronomer\'s Telegram articles available right now.</div>');
            }
            return;
        }

        // Clear grid if this is a fresh load
        if (clear) {
            $grid.empty();
            loadedArticleIds.clear();
        }
        
        // Filter out already loaded articles to prevent duplicates
        const newItems = items.filter(item => {
            if (loadedArticleIds.has(item.id)) {
                return false;
            }
            loadedArticleIds.add(item.id);
            return true;
        });
        
        if (newItems.length === 0 && !clear) {
            // No new items, try loading next page automatically
            if (hasMoreArticles) {
                window.loadMoreAstronomersTelegram();
            }
            return;
        }
        
        newItems.forEach(item => {
            const published = formatTimestamp(item.published_at || item.created_at || null);
            const $col = $('<div>').addClass('col-xl-6 col-lg-6 col-md-12 mb-2');
            const $card = $('<div>').addClass('card atel-article-card h-100 shadow-sm border-0');
            
            const $body = $('<div>').addClass('card-body d-flex flex-column p-2');
            
            // Telegram number badge and date in compact header
            const $header = $('<div>').addClass('d-flex justify-content-between align-items-center mb-1');
            const $badge = $('<span>')
                .addClass('badge bg-success')
                .css('font-size', '0.7rem')
                .text('ATel #' + item.telegram_number);
            $header.append($badge);
            if (published) {
                $header.append($('<small>').addClass('text-muted').css('font-size', '0.65rem').text(published));
            }
            $body.append($header);
            
            // Title - smaller
            $body.append($('<h6>').addClass('card-title mb-1').css('font-size', '0.85rem', 'line-height', '1.2').text(item.title || 'Astronomer\'s Telegram Article'));
            
            // Description - if available and different from title
            if (item.description && item.description.trim() !== item.title.trim()) {
                $body.append($('<p>').addClass('card-text text-muted mb-1').css('font-size', '0.75rem', 'line-height', '1.3').text(item.description));
            }
            
            // Authors - smaller
            if (item.authors) {
                $body.append($('<p>').addClass('card-text text-muted mb-1').css('font-size', '0.7rem').html('<strong>Authors:</strong> ' + item.authors));
            }
            
            // Link button - smaller
            if (item.link_url) {
                const $link = $('<a>')
                    .attr('href', item.link_url)
                    .attr('target', '_blank')
                    .attr('rel', 'noopener noreferrer')
                    .addClass('btn btn-sm btn-outline-success mt-auto align-self-start')
                    .css('font-size', '0.7rem', 'padding', '0.2rem 0.5rem')
                    .html('<i class="fas fa-external-link-alt me-1"></i> Read');
                $body.append($link);
            }
            
            // Credit footer - smaller
            $body.append($('<div>').addClass('mt-1 pt-1 border-top').css('font-size', '0.65rem').html(
                '<small class="text-muted">Source: <a href="https://www.astronomerstelegram.org" target="_blank" rel="noopener noreferrer" class="text-decoration-none">The Astronomer\'s Telegram</a></small>'
            ));

            $card.append($body);
            $col.append($card);
            $grid.append($col);
        });
        
        // After rendering, check if we need to show the Load More button
        // This ensures it's visible even if render was called before the button wrapper existed
        if (clear && hasMoreArticles) {
            setTimeout(function() {
                const $loadMoreWrapper = $('#astronomers-telegram-load-more-wrapper');
                if ($loadMoreWrapper.length && hasMoreArticles) {
                    $loadMoreWrapper.show();
                }
            }, 100);
        }
    };
    
    // Load More function
    window.loadMoreAstronomersTelegram = function() {
        const $btn = $('#btn-load-more-astronomers-telegram');
        const $icon = $btn.find('i');
        
        // Disable button and show loading state
        $btn.prop('disabled', true);
        $icon.removeClass('fa-chevron-down').addClass('fa-spinner fa-spin');
        
        // Load more articles
        window.loadAstronomersTelegram(false, currentOffset);
        
        // Re-enable button after a delay (will be updated by loadAstronomersTelegram based on hasMore)
        setTimeout(function() {
            if (hasMoreArticles) {
                $btn.prop('disabled', false);
                $icon.removeClass('fa-spinner fa-spin').addClass('fa-chevron-down');
            }
        }, 1000);
    };
    
    // Load More button handler
    $(document).on('click', '#btn-load-more-astronomers-telegram', function(e) {
        e.preventDefault();
        e.stopPropagation();
        window.loadMoreAstronomersTelegram();
    });
    
    // Refresh button handler
    $(document).on('click', '#btn-refresh-astronomers-telegram', function(e) {
        e.preventDefault();
        e.stopPropagation();
        
        const $btn = $(this);
        const $icon = $btn.find('i');
        const originalHtml = $btn.html();
        
        // Disable button and show loading state
        $btn.prop('disabled', true);
        $icon.removeClass('fa-sync-alt').addClass('fa-spinner fa-spin');
        
        // Trigger background refresh
        $.ajax({
            url: 'api/refresh_astronomers_telegram.php',
            method: 'GET',
            dataType: 'json',
            timeout: 60000, // 60 second timeout
            success: function(response) {
                if (response && response.success) {
                    // Reset pagination state and reload data after a short delay to allow database to update
                    setTimeout(function() {
                        window.loadAstronomersTelegram(true, 0);
                    }, 1000);
                    
                    // Re-enable button after loading completes
                    setTimeout(function() {
                        $btn.prop('disabled', false);
                        $icon.removeClass('fa-spinner fa-spin').addClass('fa-sync-alt');
                    }, 2000);
                } else {
                    // Error response
                    $btn.prop('disabled', false);
                    $icon.removeClass('fa-spinner fa-spin').addClass('fa-sync-alt');
                    console.error('Failed to refresh Astronomer\'s Telegram:', response.error || 'Unknown error');
                }
            },
            error: function(xhr, status, error) {
                // Network or server error
                $btn.prop('disabled', false);
                $icon.removeClass('fa-spinner fa-spin').addClass('fa-sync-alt');
                console.error('Error refreshing Astronomer\'s Telegram:', error);
            }
        });
    });
})();

