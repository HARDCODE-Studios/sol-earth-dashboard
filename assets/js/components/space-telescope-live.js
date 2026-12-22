/**
 * Space Telescope Live Component
 * Embeds or links to Hubble and Webb Space Telescope live views
 */
(function() {
    'use strict';
    
    /**
     * Load Hubble view (show preview with link)
     */
    function loadHubbleView() {
        const $viewer = $('#hubble-viewer');
        
        // Show preview (iframe embedding is blocked by X-Frame-Options)
        $viewer.html(`
            <div class="telescope-preview">
                <div class="telescope-preview-content">
                    <i class="fas fa-satellite fa-4x mb-3" style="color: #4a90e2;"></i>
                    <h5>Hubble Space Telescope</h5>
                    <p>View what Hubble is observing right now in real-time</p>
                    <p style="font-size: 0.85rem; color: rgba(255,255,255,0.6); margin-top: 1rem;">
                        Click the button below to open the live view in a new window
                    </p>
                </div>
            </div>
        `);
    }
    
    /**
     * Load Webb view (show preview with link)
     */
    function loadWebbView() {
        const $viewer = $('#webb-viewer');
        
        // Show preview (iframe embedding is blocked by X-Frame-Options)
        $viewer.html(`
            <div class="telescope-preview">
                <div class="telescope-preview-content">
                    <i class="fas fa-satellite-dish fa-4x mb-3" style="color: #ff6b35;"></i>
                    <h5>Webb Space Telescope</h5>
                    <p>View what Webb is observing right now in real-time</p>
                    <p style="font-size: 0.85rem; color: rgba(255,255,255,0.6); margin-top: 1rem;">
                        Click the button below to open the live view in a new window
                    </p>
                </div>
            </div>
        `);
        
        // Try to fetch current obsId and update link (via proxy to avoid CORS)
        $.ajax({
            url: 'api/proxy_fetch.php',
            method: 'POST',
            data: {
                url: 'https://spacetelescopelive.org/webb'
            },
            success: function(html) {
                // Try to extract obsId from the page
                const obsIdMatch = html.match(/obsId=([A-Z0-9]+)/);
                if (obsIdMatch && obsIdMatch[1]) {
                    const obsId = obsIdMatch[1];
                    $('#webb-full-link').attr('href', `https://spacetelescopelive.org/webb?obsId=${obsId}`);
                }
            },
            error: function() {
                // Use default link if fetch fails
                console.log('Could not fetch Webb obsId, using default link');
            }
        });
    }
    
    /**
     * Initialize component
     */
    function init() {
        loadHubbleView();
        loadWebbView();
    }
    
    // Auto-initialize when document is ready
    $(document).ready(function() {
        // Wait a bit for DOM to be fully ready
        setTimeout(function() {
            if ($('#hubble-viewer').length > 0 || $('#webb-viewer').length > 0) {
                init();
            }
        }, 100);
        
        // Also initialize when card is expanded (Bootstrap collapse event)
        $(document).on('shown.bs.collapse', function(e) {
            const $target = $(e.target);
            if ($target.find('#hubble-viewer').length > 0 || $target.find('#webb-viewer').length > 0) {
                init();
            }
        });
    });
    
    // Export for manual initialization
    window.loadSpaceTelescopeLive = init;
})();

