/**
 * Meteor Showers Component
 * Displays major meteor showers with viewing details for telescope users
 */
(function() {
    'use strict';
    
    let meteorShowers = [];
    let filteredShowers = [];
    
    // Hardcoded fallback data (used only if API fails)
    const fallbackShowers = [
        {
            name: 'Quadrantids',
            code: 'QUA',
            peakDate: '2025-01-04',
            startDate: '2024-12-28',
            endDate: '2025-01-12',
            zhr: 120,
            velocity: 41,
            parentBody: '2003 EH1',
            constellation: 'Boötes',
            radiant: '15h 20m, +49°',
            bestViewing: 'Northern Hemisphere',
            description: 'One of the best annual meteor showers, known for bright fireballs.',
            viewingTips: [
                'Peak is very narrow (6-8 hours)',
                'Best viewed after midnight',
                'Look toward the northeast',
                'Moon phase can significantly affect visibility',
                'Use wide-field telescope or binoculars for best results'
            ]
        },
        {
            name: 'Lyrids',
            code: 'LYR',
            peakDate: '2025-04-22',
            startDate: '2025-04-16',
            endDate: '2025-04-25',
            zhr: 18,
            velocity: 49,
            parentBody: 'C/1861 G1 (Thatcher)',
            constellation: 'Lyra',
            radiant: '18h 08m, +34°',
            bestViewing: 'Both Hemispheres',
            description: 'One of the oldest recorded meteor showers, known for bright meteors.',
            viewingTips: [
                'Peak around April 22-23',
                'Best after midnight',
                'Look toward the constellation Lyra',
                'Can produce fireballs',
                'Moderate moon interference expected'
            ]
        },
        {
            name: 'Eta Aquariids',
            code: 'ETA',
            peakDate: '2025-05-06',
            startDate: '2025-04-19',
            endDate: '2025-05-28',
            zhr: 50,
            velocity: 66,
            parentBody: '1P/Halley',
            constellation: 'Aquarius',
            radiant: '22h 32m, -1°',
            bestViewing: 'Southern Hemisphere',
            description: 'Fast meteors from Halley\'s Comet, best viewed in Southern Hemisphere.',
            viewingTips: [
                'Better visibility in Southern Hemisphere',
                'Best before dawn',
                'Look toward the eastern horizon',
                'Fast-moving meteors',
                'Long duration shower'
            ]
        },
        {
            name: 'Perseids',
            code: 'PER',
            peakDate: '2025-08-12',
            startDate: '2025-07-17',
            endDate: '2025-08-24',
            zhr: 100,
            velocity: 59,
            parentBody: '109P/Swift-Tuttle',
            constellation: 'Perseus',
            radiant: '03h 04m, +58°',
            bestViewing: 'Northern Hemisphere',
            description: 'The most popular meteor shower, known for bright meteors and fireballs.',
            viewingTips: [
                'Peak around August 12-13',
                'Best after midnight',
                'Look toward Perseus constellation',
                'Favorable moon conditions expected',
                'Great for beginners and experienced observers',
                'Can see 50-100 meteors per hour at peak'
            ]
        },
        {
            name: 'Orionids',
            code: 'ORI',
            peakDate: '2025-10-21',
            startDate: '2025-10-02',
            endDate: '2025-11-07',
            zhr: 20,
            velocity: 66,
            parentBody: '1P/Halley',
            constellation: 'Orion',
            radiant: '06h 20m, +15°',
            bestViewing: 'Both Hemispheres',
            description: 'Fast meteors from Halley\'s Comet, appearing to radiate from Orion.',
            viewingTips: [
                'Peak around October 21-22',
                'Best after midnight',
                'Look toward Orion constellation',
                'Fast-moving meteors',
                'Moon phase may interfere'
            ]
        },
        {
            name: 'Leonids',
            code: 'LEO',
            peakDate: '2025-11-17',
            startDate: '2025-11-06',
            endDate: '2025-11-30',
            zhr: 15,
            velocity: 71,
            parentBody: '55P/Tempel-Tuttle',
            constellation: 'Leo',
            radiant: '10h 08m, +22°',
            bestViewing: 'Both Hemispheres',
            description: 'Famous for producing meteor storms, though regular years show moderate activity.',
            viewingTips: [
                'Peak around November 17-18',
                'Best after midnight',
                'Look toward Leo constellation',
                'Can produce meteor storms every 33 years',
                'Fast-moving meteors'
            ]
        },
        {
            name: 'Geminids',
            code: 'GEM',
            peakDate: '2025-12-14',
            startDate: '2025-12-04',
            endDate: '2025-12-17',
            zhr: 120,
            velocity: 35,
            parentBody: '3200 Phaethon',
            constellation: 'Gemini',
            radiant: '07h 28m, +32°',
            bestViewing: 'Both Hemispheres',
            description: 'One of the best and most reliable meteor showers, producing bright, colorful meteors.',
            viewingTips: [
                'Peak around December 13-14',
                'Best after 10 PM',
                'Look toward Gemini constellation',
                'Slow-moving meteors, easy to observe',
                'Great for photography',
                'Favorable conditions expected'
            ]
        },
        {
            name: 'Ursids',
            code: 'URS',
            peakDate: '2025-12-22',
            startDate: '2025-12-17',
            endDate: '2025-12-26',
            zhr: 10,
            velocity: 33,
            parentBody: '8P/Tuttle',
            constellation: 'Ursa Minor',
            radiant: '14h 28m, +78°',
            bestViewing: 'Northern Hemisphere',
            description: 'Minor shower visible in the Northern Hemisphere, radiating from Ursa Minor.',
            viewingTips: [
                'Peak around December 22-23',
                'Best after midnight',
                'Look toward the Little Dipper',
                'Low activity but consistent',
                'Moon phase may affect visibility'
            ]
        }
    ];
    
    /**
     * Get shower status
     */
    function getShowerStatus(shower) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        const start = new Date(shower.startDate);
        start.setHours(0, 0, 0, 0);
        
        const end = new Date(shower.endDate);
        end.setHours(23, 59, 59, 999);
        
        const peak = new Date(shower.peakDate);
        peak.setHours(0, 0, 0, 0);
        
        if (today >= start && today <= end) {
            return 'active';
        } else if (today < start) {
            return 'upcoming';
        } else {
            return 'past';
        }
    }
    
    /**
     * Format date
     */
    function formatDate(dateString) {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', { 
            month: 'short', 
            day: 'numeric',
            year: 'numeric'
        });
    }
    
    /**
     * Render meteor shower card
     */
    function renderShowerCard(shower) {
        const status = getShowerStatus(shower);
        const statusLabels = {
            'active': 'Currently Active',
            'upcoming': 'Upcoming',
            'past': 'Past'
        };
        const statusClasses = {
            'active': 'badge-active',
            'upcoming': 'badge-upcoming',
            'past': 'badge-past'
        };
        
        const isMajor = shower.zhr >= 50;
        
        return `
            <div class="meteor-shower-card" data-shower-code="${shower.code}" data-status="${status}">
                <div class="meteor-shower-header">
                    <div>
                        <h6 class="meteor-shower-name">
                            ${shower.name}
                            ${isMajor ? ' <span class="meteor-major-star">★</span>' : ''}
                        </h6>
                        <small class="meteor-shower-meta">${shower.code} • ${shower.constellation}</small>
                    </div>
                    <span class="meteor-shower-badge ${statusClasses[status]}">
                        ${statusLabels[status]}
                    </span>
                </div>
                
                <div class="meteor-shower-details">
                    <div class="meteor-detail-item">
                        <span class="meteor-detail-label">Peak Date</span>
                        <span class="meteor-detail-value">${formatDate(shower.peakDate)}</span>
                    </div>
                    <div class="meteor-detail-item">
                        <span class="meteor-detail-label">Duration</span>
                        <span class="meteor-detail-value">${formatDate(shower.startDate)} - ${formatDate(shower.endDate)}</span>
                    </div>
                    <div class="meteor-detail-item">
                        <span class="meteor-detail-label">ZHR (Peak Rate)</span>
                        <span class="meteor-detail-value highlight">${shower.zhr} meteors/hr</span>
                    </div>
                    <div class="meteor-detail-item">
                        <span class="meteor-detail-label">Velocity</span>
                        <span class="meteor-detail-value">${shower.velocity} km/s</span>
                    </div>
                    <div class="meteor-detail-item">
                        <span class="meteor-detail-label">Radiant</span>
                        <span class="meteor-detail-value">${shower.radiant}</span>
                    </div>
                    <div class="meteor-detail-item">
                        <span class="meteor-detail-label">Best Viewing</span>
                        <span class="meteor-detail-value">${shower.bestViewing}</span>
                    </div>
                </div>
                
                ${shower.description ? `<p class="meteor-shower-description">${shower.description}</p>` : ''}
                
                <div class="meteor-viewing-info">
                    <div class="meteor-viewing-title">
                        <i class="fas fa-telescope"></i> Telescope Viewing Tips
                    </div>
                    <ul class="meteor-viewing-tips">
                        ${(Array.isArray(shower.viewingTips) ? shower.viewingTips : []).map(tip => `<li>${tip}</li>`).join('')}
                    </ul>
                </div>
            </div>
        `;
    }
    
    /**
     * Render all showers
     */
    function renderShowers() {
        const $list = $('#meteor-showers-list');
        
        if ($list.length === 0) {
            console.warn('Meteor showers list element not found for rendering');
            return;
        }
        
        console.log('Rendering', filteredShowers.length, 'meteor showers');
        
        if (filteredShowers.length === 0) {
            $list.html('<div class="text-center text-muted py-5"><i class="fas fa-search"></i><br><p>No meteor showers found matching your criteria.</p></div>');
            return;
        }
        
        $list.html(filteredShowers.map(shower => renderShowerCard(shower)).join(''));
    }
    
    /**
     * Filter showers
     */
    function filterShowers() {
        const searchTerm = $('#meteor-search').val().toLowerCase();
        const filterType = $('#meteor-filter').val();
        
        filteredShowers = (meteorShowers.length > 0 ? meteorShowers : fallbackShowers).filter(shower => {
            // Search filter
            const matchesSearch = !searchTerm || 
                shower.name.toLowerCase().includes(searchTerm) ||
                shower.code.toLowerCase().includes(searchTerm) ||
                shower.constellation.toLowerCase().includes(searchTerm);
            
            if (!matchesSearch) return false;
            
            // Type filter
            if (filterType === 'all') return true;
            if (filterType === 'major') return shower.zhr >= 50;
            
            const status = getShowerStatus(shower);
            if (filterType === 'active') return status === 'active';
            if (filterType === 'upcoming') return status === 'upcoming';
            
            return true;
        });
        
        // Sort: active first, then upcoming, then by peak date
        filteredShowers.sort((a, b) => {
            const statusA = getShowerStatus(a);
            const statusB = getShowerStatus(b);
            
            if (statusA === 'active' && statusB !== 'active') return -1;
            if (statusA !== 'active' && statusB === 'active') return 1;
            if (statusA === 'upcoming' && statusB === 'past') return -1;
            if (statusA === 'past' && statusB === 'upcoming') return 1;
            
            return new Date(a.peakDate) - new Date(b.peakDate);
        });
        
        renderShowers();
    }
    
    /**
     * Load meteor showers from API
     */
    function loadMeteorShowers() {
        const $list = $('#meteor-showers-list');
        if ($list.length === 0) {
            console.warn('Meteor showers list element not found');
            return;
        }
        
        console.log('Loading meteor showers from API...');
        $list.html('<div class="text-center text-muted py-5"><i class="fas fa-spinner fa-spin fa-2x mb-3"></i><p>Loading meteor shower data...</p></div>');
        
        // Determine base path - get directory of current page
        let basePath = '';
        const pathname = window.location.pathname;
        if (pathname.includes('/')) {
            basePath = pathname.substring(0, pathname.lastIndexOf('/') + 1);
        }
        
        console.log('Making AJAX request to:', basePath + 'api/get_meteor_showers.php');
        
        $.ajax({
            url: basePath + 'api/get_meteor_showers.php',
            method: 'GET',
            dataType: 'json',
            success: function(response) {
                console.log('Meteor showers API response:', response);
                if (response && response.success && response.data && Array.isArray(response.data) && response.data.length > 0) {
                    console.log('Loaded', response.data.length, 'meteor showers from API');
                    meteorShowers = response.data;
                    filteredShowers = [];
                    filterShowers();
                } else {
                    console.log('No data in API response, using fallback data');
                    // Use fallback data if API returns empty
                    if (fallbackShowers.length > 0) {
                        console.log('Using', fallbackShowers.length, 'fallback meteor showers');
                        meteorShowers = fallbackShowers;
                        filteredShowers = [];
                        filterShowers();
                    } else {
                        console.log('No fallback data available, trying to fetch');
                        // Try to fetch/update
                        fetchMeteorShowers();
                    }
                }
            },
            error: function(xhr, status, error) {
                console.error('Error loading meteor showers:', error, 'Status:', status, 'Response:', xhr.responseText);
                // Use fallback data if API fails
                if (fallbackShowers.length > 0) {
                    console.log('API failed, using', fallbackShowers.length, 'fallback meteor showers');
                    meteorShowers = fallbackShowers;
                    filteredShowers = [];
                    filterShowers();
                } else {
                    console.log('No fallback data, trying to fetch');
                    // Try to fetch/update on error
                    fetchMeteorShowers();
                }
            }
        });
    }
    
    /**
     * Fetch/update meteor shower data
     */
    function fetchMeteorShowers() {
        const $list = $('#meteor-showers-list');
        $list.html('<div class="text-center text-muted py-5"><i class="fas fa-sync fa-spin fa-2x mb-3"></i><p>Fetching meteor shower data...</p></div>');
        
        // Determine base path - get directory of current page
        let basePath = '';
        const pathname = window.location.pathname;
        if (pathname.includes('/')) {
            basePath = pathname.substring(0, pathname.lastIndexOf('/') + 1);
        }
        
        $.ajax({
            url: basePath + 'api/refresh_meteor_showers.php',
            method: 'POST',
            dataType: 'json',
            success: function(response) {
                if (response.success) {
                    // Reload after fetch
                    loadMeteorShowers();
                } else {
                    $list.html('<div class="text-center text-muted py-5"><i class="fas fa-exclamation-triangle"></i><br><p>Could not load meteor shower data</p></div>');
                }
            },
            error: function() {
                $list.html('<div class="text-center text-muted py-5"><i class="fas fa-exclamation-triangle"></i><br><p>Could not fetch meteor shower data</p></div>');
            }
        });
    }
    
    /**
     * Initialize component
     */
    function init() {
        // Set up event handlers
        $('#meteor-search').on('input', filterShowers);
        $('#meteor-filter').on('change', filterShowers);
        
        // Load data from API
        loadMeteorShowers();
    }
    
    // Auto-initialize when document is ready
    $(document).ready(function() {
        console.log('Meteor showers component: document ready');
        
        function tryInit() {
            const $list = $('#meteor-showers-list');
            console.log('Checking for meteor-showers-list:', $list.length);
            if ($list.length > 0) {
                console.log('Initializing meteor showers component');
                // Initialize immediately
                init();
                return true;
            }
            return false;
        }
        
        // Try immediately
        if (!tryInit()) {
            // Wait a bit for DOM to be fully ready
            setTimeout(function() {
                if (!tryInit()) {
                    console.warn('meteor-showers-list element not found after delay');
                }
            }, 200);
        }
        
        // Also initialize when card is expanded (Bootstrap collapse event)
        $(document).on('shown.bs.collapse', function(e) {
            const $target = $(e.target);
            if ($target.find('#meteor-showers-list').length > 0) {
                console.log('Card expanded, initializing meteor showers');
                if (meteorShowers.length === 0) {
                    init();
                }
            }
        });
        
        // Also check if card is already visible (not collapsed)
        setTimeout(function() {
            const $list = $('#meteor-showers-list');
            if ($list.length > 0 && $list.is(':visible') && meteorShowers.length === 0) {
                console.log('Card already visible, initializing meteor showers');
                init();
            }
        }, 500);
    });
    
    // Export for manual initialization
    window.loadMeteorShowers = init;
})();

