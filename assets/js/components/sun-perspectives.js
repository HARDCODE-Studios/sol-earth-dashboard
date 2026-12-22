/**
 * Sun Perspectives Component
 * Synchronized GIF viewer with multiple solar instrument perspectives
 */
(function() {
    'use strict';
    
    let gifSources = [];
    let masterClock = null;
    let isPlaying = false;
    let currentSpeed = 1.0;
    let globalStartTime = null;
    let globalEndTime = null;
    let gifPlayers = [];
    let currentDate = new Date();
    
    // Default FPS
    const DEFAULT_FPS = 4;
    
    /**
     * Initialize date inputs with yesterday's date
     */
    function initializeDateInputs() {
        const today = new Date();
        // Default to yesterday so we avoid partial/current-day data
        const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
        $('#sun-perspectives-year').val(yesterday.getFullYear());
        $('#sun-perspectives-month').val(String(yesterday.getMonth() + 1).padStart(2, '0'));
        $('#sun-perspectives-day').val(String(yesterday.getDate()).padStart(2, '0'));
    }
    
    /**
     * Get selected date
     */
    function getSelectedDate() {
        const year = parseInt($('#sun-perspectives-year').val()) || null;
        const month = parseInt($('#sun-perspectives-month').val()) || null;
        const day = parseInt($('#sun-perspectives-day').val()) || null;
        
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
     * Extract timestamp from frame URL
     */
    function extractTimestampFromUrl(url) {
        // Try various date/time patterns in URLs
        const patterns = [
            /(\d{8})_(\d{6})/,  // YYYYMMDD_HHMMSS
            /(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2}):(\d{2})/,  // ISO format
            /(\d{8})/,  // YYYYMMDD
        ];
        
        for (const pattern of patterns) {
            const match = url.match(pattern);
            if (match) {
                if (match.length >= 3) {
                    // YYYYMMDD_HHMMSS
                    const dateStr = match[1];
                    const timeStr = match[2];
                    const year = dateStr.substring(0, 4);
                    const month = dateStr.substring(4, 6);
                    const day = dateStr.substring(6, 8);
                    const hour = timeStr.substring(0, 2);
                    const minute = timeStr.substring(2, 4);
                    const second = timeStr.substring(4, 6);
                    return new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}Z`);
                } else if (match.length === 2) {
                    // YYYYMMDD
                    const dateStr = match[1];
                    const year = dateStr.substring(0, 4);
                    const month = dateStr.substring(4, 6);
                    const day = dateStr.substring(6, 8);
                    return new Date(`${year}-${month}-${day}T00:00:00Z`);
                }
            }
        }
        
        return null;
    }
    
    /**
     * Load GIF sources from sitemap for selected date
     */
    function loadGifSources(dateObj) {
        $.ajax({
            url: 'api/get_solar_sitemap.php',
            method: 'GET',
            data: {
                date: dateObj.dateString
            },
            dataType: 'json',
            cache: false,
            success: function(response) {
                if (response.success && response.data) {
                    gifSources = [];
                    
                    // Extract media-capable paths from sitemap (GIFs preferred, but also allow videos/images)
                    response.data.forEach(function(source) {
                        if (source.paths) {
                            source.paths.forEach(function(path) {
                                if (path.file_types && path.file_types.length > 0) {
                                    // Determine if this path is suitable for Sun Perspectives (animated / time series)
                                    const types = path.file_types;
                                    const hasGif = types.includes('gif');
                                    const hasVideo = types.includes('mp4') || types.includes('mpg') || types.includes('webm') || types.includes('mov');
                                    const hasImages = types.includes('jpg') || types.includes('jpeg') || types.includes('png');
                                    
                                    // Only consider sources that have some kind of time-varying media
                                    if (!hasGif && !hasVideo && !hasImages) {
                                        return;
                                    }
                                    
                                    const dateStr = dateObj.dateString.replace(/-/g, '');
                                    
                                    // Special handling for SIDC EUI daily synoptics: filenames are YYYYMMDD_FSI###_L1.mp4
                                    // Current year (2025+) files are in root, previous years (2024 and earlier) are in /YYYY/ subdirectories
                                    if (source.source === 'www.sidc.be' && (source.instrument || '').toUpperCase() === 'EUI' &&
                                        Array.isArray(path.filename_patterns) &&
                                        path.filename_patterns.some(function(p) { return p.indexOf('YYYYMMDD') !== -1; })) {
                                        
                                        const year = dateObj.year;
                                        const currentYear = new Date().getFullYear();
                                        const instruments = ['FSI174', 'FSI304'];
                                        
                                        instruments.forEach(function(instCode) {
                                            // Current year (2025+): files are in root, no fallback needed
                                            // Previous years (2024 and earlier): files are in /YYYY/ subdirectories
                                            // Based on working example: https://www.sidc.be/EUI/data/movie/dailySynoptics/20251030_FSI174_L1.mp4
                                            let mediaUrl, fallbackUrl = null;
                                            
                                            if (year >= 2025) {
                                                // Current year (2025+): root only, no year directory
                                                mediaUrl = `${source.base_url}${dateStr}_${instCode}_L1.mp4`;
                                                // No fallback - if root doesn't work, file doesn't exist
                                            } else {
                                                // Previous years (2024 and earlier): use year subdirectory
                                                mediaUrl = `${source.base_url}${year}/${dateStr}_${instCode}_L1.mp4`;
                                                // No fallback to root - older years are always in subdirectories
                                            }
                                            
                                            gifSources.push({
                                                url: mediaUrl,
                                                fallbackUrl: fallbackUrl,
                                                source: source.source,
                                                instrument: instCode,
                                                path: path,
                                                mediaType: 'video',
                                                frames: []
                                            });
                                        });
                                        return;
                                    }
                                    
                                    // Special handling for SOHO LASCO videos - correct URL structure
                                    if (source.source === 'soho.nascom.nasa.gov' && path.path && path.path.includes('/mpeg/')) {
                                        const year = dateObj.year;
                                        const month = String(dateObj.month).padStart(2, '0');
                                        const day = String(dateObj.day).padStart(2, '0');
                                        const dateStr = `${year}${month}${day}`;
                                        
                                        // LASCO videos are in subdirectories: /data/realtime/mpeg/C2/YYYYMMDD/lasco_c2_YYYYMMDD.mpg
                                        // Also try: /data/realtime/mpeg/lasco_c2_YYYYMMDD.mpg (older format)
                                        if (path.filename_patterns) {
                                            path.filename_patterns.forEach(function(pattern) {
                                                if (pattern.includes('lasco_c2') || pattern.includes('lasco_c3')) {
                                                    let instrument = pattern.includes('lasco_c2') ? 'LASCO C2' : 'LASCO C3';
                                                    let instCode = pattern.includes('lasco_c2') ? 'C2' : 'C3';
                                                    
                                                    // Try new format first: /mpeg/C2/YYYYMMDD/lasco_c2_YYYYMMDD.mpg
                                                    let mediaUrl = `https://soho.nascom.nasa.gov/data/realtime/mpeg/${instCode}/${dateStr}/lasco_${instCode.toLowerCase()}_${dateStr}.mpg`;
                                                    
                                                    // Alternative format: /mpeg/lasco_c2_YYYYMMDD.mpg
                                                    let fallbackUrl = `https://soho.nascom.nasa.gov/data/realtime/mpeg/lasco_${instCode.toLowerCase()}_${dateStr}.mpg`;
                                                    
                                                    // Third fallback: Try previous day (data sometimes available next day)
                                                    const prevDate = new Date(dateObj.year, dateObj.month - 1, dateObj.day - 1);
                                                    const prevDateStr = prevDate.getFullYear() + 
                                                        String(prevDate.getMonth() + 1).padStart(2, '0') + 
                                                        String(prevDate.getDate()).padStart(2, '0');
                                                    let secondFallbackUrl = `https://soho.nascom.nasa.gov/data/realtime/mpeg/${instCode}/${prevDateStr}/lasco_${instCode.toLowerCase()}_${prevDateStr}.mpg`;
                                                    
                                                    gifSources.push({
                                                        url: mediaUrl,
                                                        fallbackUrl: fallbackUrl,
                                                        secondFallbackUrl: secondFallbackUrl,
                                                        source: source.source,
                                                        instrument: instrument,
                                                        path: path,
                                                        mediaType: 'video',
                                                        frames: []
                                                    });
                                                } else if (pattern.includes('eit_')) {
                                                    // SOHO EIT GIFs - use static latest GIFs for now
                                                    let instrument = 'Unknown';
                                                    if (pattern.includes('eit_171')) instrument = 'EIT 171';
                                                    else if (pattern.includes('eit_195')) instrument = 'EIT 195';
                                                    else if (pattern.includes('eit_284')) instrument = 'EIT 284';
                                                    else if (pattern.includes('eit_304')) instrument = 'EIT 304';
                                                    
                                                    // Use latest GIF format (static but still useful)
                                                    const eitCode = pattern.match(/eit_(\d+)/);
                                                    if (eitCode) {
                                                        const wavelength = eitCode[1];
                                                        let mediaUrl = `https://soho.nascom.nasa.gov/data/LATEST/current_eit_${wavelength}.gif`;
                                                        
                                                        gifSources.push({
                                                            url: mediaUrl,
                                                            source: source.source,
                                                            instrument: instrument,
                                                            path: path,
                                                            mediaType: 'gif',
                                                            frames: []
                                                        });
                                                    }
                                                }
                                            });
                                        }
                                        return;
                                    }
                                    
                                    // Skip "latest" static paths - these are real-time feeds, not date-specific
                                    if (path.pattern === 'static' && 
                                        (path.sample_url && path.sample_url.toLowerCase().includes('latest') ||
                                         path.filename_patterns.some(function(p) { return p.toLowerCase().includes('latest'); }))) {
                                        return; // Skip these - they don't change with date
                                    }
                                    
                                    // Special handling for SECCHI/JHUAPL date-based paths
                                    if (source.source === 'solar.jhuapl.edu' && path.pattern === 'date_based' && path.date_format) {
                                        const year = dateObj.year;
                                        const month = String(dateObj.month).padStart(2, '0');
                                        const day = String(dateObj.day).padStart(2, '0');
                                        const dateStr = `${year}${month}${day}`;
                                        
                                        // Construct path: /secchi/png/soho/lasco/YYYY/YYYYMMDD/512/
                                        let constructedPath = path.path;
                                        constructedPath = constructedPath.replace(/YYYY\/YYYYMMDD/g, `${year}/${dateStr}`);
                                        constructedPath = constructedPath.replace(/YYYY/g, year);
                                        constructedPath = constructedPath.replace(/YYYYMMDD/g, dateStr);
                                        
                                        // Generate URLs for each instrument (C2, C3)
                                        if (path.filename_patterns) {
                                            path.filename_patterns.forEach(function(pattern) {
                                                if (pattern.includes('lasco_c2')) {
                                                    // Use a representative filename - could be improved to find actual first image
                                                    const filename = `lasco_c2_${dateStr}_000000.png`;
                                                    const mediaUrl = `${source.base_url}${constructedPath}${filename}`;
                                                    
                                                    gifSources.push({
                                                        url: mediaUrl,
                                                        source: source.source,
                                                        instrument: 'LASCO C2',
                                                        path: path,
                                                        mediaType: 'image',
                                                        frames: []
                                                    });
                                                } else if (pattern.includes('lasco_c3')) {
                                                    const filename = `lasco_c3_${dateStr}_000000.png`;
                                                    const mediaUrl = `${source.base_url}${constructedPath}${filename}`;
                                                    
                                                    gifSources.push({
                                                        url: mediaUrl,
                                                        source: source.source,
                                                        instrument: 'LASCO C3',
                                                        path: path,
                                                        mediaType: 'image',
                                                        frames: []
                                                    });
                                                }
                                            });
                                        }
                                        return;
                                    }
                                    
                                    // Special handling for STEREO date-based paths
                                    if (source.source === 'stereo.gsfc.nasa.gov' && path.pattern === 'date_based' && path.date_format) {
                                        const year = dateObj.year;
                                        const month = String(dateObj.month).padStart(2, '0');
                                        const day = String(dateObj.day).padStart(2, '0');
                                        const dateStr = `${year}${month}${day}`;
                                        
                                        // Construct URL using date_format pattern
                                        let constructedPath = path.path;
                                        constructedPath = constructedPath.replace(/YYYY/g, year);
                                        constructedPath = constructedPath.replace(/MM/g, month);
                                        constructedPath = constructedPath.replace(/DD/g, day);
                                        
                                        // Get all filename patterns and create sources for both ahead and behind
                                        if (path.filename_patterns && path.filename_patterns.length > 0) {
                                            path.filename_patterns.forEach(function(pattern) {
                                                // Create sources for both ahead and behind positions
                                                ['ahead', 'behind'].forEach(function(position) {
                                                    // Update path to include position
                                                    let posPath = constructedPath.replace(/ahead|behind/g, position);
                                                    
                                                    // Use sample filename as template if available
                                                    let filename = null;
                                                    if (path.sample_filenames && path.sample_filenames.length > 0) {
                                                        // Find matching sample for this position and pattern
                                                        const matchingSample = path.sample_filenames.find(function(sample) {
                                                            return sample.includes(position);
                                                        });
                                                        if (matchingSample) {
                                                            // Replace date in matching sample filename
                                                            filename = matchingSample.replace(/\d{8}_\d{6}/g, dateStr + '_010530')
                                                                .replace(/\d{8}/g, dateStr)
                                                                .replace(/\d{4}\/\d{2}\/\d{2}/g, `${year}/${month}/${day}`);
                                                        }
                                                    }
                                                    
                                                    // Fallback: construct from pattern
                                                    if (!filename) {
                                                        filename = pattern.replace(/YYYYMMDD/g, dateStr).replace(/YYYY/g, year).replace(/MM/g, month).replace(/DD/g, day);
                                                        // Replace position in pattern if it exists
                                                        filename = filename.replace(/ahead|behind/g, position);
                                                    }
                                                    
                                                    const mediaUrl = `${source.base_url}${posPath}${filename}`;
                                                    
                                                    // Determine instrument from path
                                                    let instrument = position === 'ahead' ? 'STEREO-A' : 'STEREO-B';
                                                    if (posPath.includes('euvi_304')) instrument += ' EUVI 304';
                                                    else if (posPath.includes('euvi_195')) instrument += ' EUVI 195';
                                                    else if (posPath.includes('euvi_284')) instrument += ' EUVI 284';
                                                    else if (posPath.includes('euvi_171')) instrument += ' EUVI 171';
                                                    
                                                    const extMatch = filename.match(/\.([^.]+)$/);
                                                    const ext = extMatch ? extMatch[1].toLowerCase() : '';
                                                    const mediaType = ['mp4', 'mpg', 'mpeg', 'webm', 'mov'].includes(ext) ? 'video' : 'image';
                                                    
                                                    gifSources.push({
                                                        url: mediaUrl,
                                                        source: source.source,
                                                        instrument: instrument,
                                                        path: path,
                                                        mediaType: mediaType,
                                                        frames: []
                                                    });
                                                });
                                            });
                                        }
                                        return;
                                    }
                                    
                                    // Generic handling for other date-based sources
                                    if (path.pattern === 'date_based' && path.sample_url && path.date_format) {
                                        const year = dateObj.year;
                                        const month = String(dateObj.month).padStart(2, '0');
                                        const day = String(dateObj.day).padStart(2, '0');
                                        const dateStr = `${year}${month}${day}`;
                                        
                                        // Try to construct URL by replacing date patterns in sample_url
                                        let mediaUrl = path.sample_url;
                                        mediaUrl = mediaUrl.replace(/\d{4}\/\d{2}\/\d{2}/g, `${year}/${month}/${day}`);
                                        mediaUrl = mediaUrl.replace(/\d{8}/g, dateStr);
                                        
                                        // Infer media type from extension
                                        let mediaType = 'image';
                                        try {
                                            const urlObj = new URL(mediaUrl);
                                            const extMatch = urlObj.pathname.match(/\.([a-zA-Z0-9]+)$/);
                                            const ext = extMatch ? extMatch[1].toLowerCase() : null;
                                            if (ext === 'gif') {
                                                mediaType = 'gif';
                                            } else if (['mp4', 'mpg', 'mpeg', 'webm', 'mov'].includes(ext)) {
                                                mediaType = 'video';
                                            } else if (['jpg', 'jpeg', 'png'].includes(ext)) {
                                                mediaType = 'image';
                                            }
                                        } catch (e) {
                                            // Fallback: use file_types list
                                            if (hasVideo) {
                                                mediaType = 'video';
                                            } else if (hasGif) {
                                                mediaType = 'gif';
                                            }
                                        }
                                        
                                        gifSources.push({
                                            url: mediaUrl,
                                            source: source.source,
                                            instrument: source.instrument || 'Unknown',
                                            path: path,
                                            mediaType: mediaType,
                                            frames: []
                                        });
                                    }
                                    
                                    // Skip static paths without date support (they don't work with date selector)
                                    // Only add static sources if they have special handling above
                                }
                            });
                        }
                    });
                    
                    // Add additional known video sources that may not be in sitemap
                    const dateStr = dateObj.dateString.replace(/-/g, '');
                    const year = dateObj.year;
                    
                    // Add SOHO EIT GIFs (latest available)
                    const eitWavelengths = [
                        { code: '171', name: 'EIT 171' },
                        { code: '195', name: 'EIT 195' },
                        { code: '284', name: 'EIT 284' },
                        { code: '304', name: 'EIT 304' }
                    ];
                    
                    eitWavelengths.forEach(function(eit) {
                        // Check if we already have this source
                        const exists = gifSources.some(function(s) {
                            return s.source === 'soho.nascom.nasa.gov' && s.instrument === eit.name;
                        });
                        
                        if (!exists) {
                            gifSources.push({
                                url: `https://soho.nascom.nasa.gov/data/LATEST/current_eit_${eit.code}.gif`,
                                source: 'soho.nascom.nasa.gov',
                                instrument: eit.name,
                                mediaType: 'gif',
                                frames: []
                            });
                        }
                    });
                    
                    // Add NOAA SWPC WSA-Enlil animation (latest, not date-specific but useful)
                    gifSources.push({
                        url: 'https://services.swpc.noaa.gov/images/animations/enlil/latest.mp4',
                        source: 'services.swpc.noaa.gov',
                        instrument: 'WSA-Enlil Forecast',
                        mediaType: 'video',
                        frames: []
                    });
                    
                    // Add STEREO beacon latest images (real-time, not date-specific) - limit to most important
                    const stereoWavelengths = [
                        { code: '304', name: 'EUVI 304' },
                        { code: '195', name: 'EUVI 195' }
                    ];
                    
                    ['ahead', 'behind'].forEach(function(position) {
                        stereoWavelengths.forEach(function(wl) {
                            gifSources.push({
                                url: `https://stereo-ssc.nascom.nasa.gov/beacon/latest_256/${position}_euvi_${wl.code}_latest.jpg`,
                                source: 'stereo-ssc.nascom.nasa.gov',
                                instrument: `STEREO-${position.charAt(0).toUpperCase() + position.slice(1)} ${wl.name}`,
                                mediaType: 'image',
                                frames: []
                            });
                        });
                    });
                    
                    // Add SOHO LASCO latest GIFs as fallback if date-specific videos fail
                    gifSources.push({
                        url: 'https://soho.nascom.nasa.gov/data/LATEST/current_c2.gif',
                        source: 'soho.nascom.nasa.gov',
                        instrument: 'LASCO C2 (Latest)',
                        mediaType: 'gif',
                        frames: []
                    });
                    
                    gifSources.push({
                        url: 'https://soho.nascom.nasa.gov/data/LATEST/current_c3.gif',
                        source: 'soho.nascom.nasa.gov',
                        instrument: 'LASCO C3 (Latest)',
                        mediaType: 'gif',
                        frames: []
                    });
                    
                    // Add SDO HMI magnetogram and continuum (sunspot revealing) for selected date
                    // dateStr and year are already defined above (line 407-408)
                    const month = String(dateObj.month).padStart(2, '0');
                    const day = String(dateObj.day).padStart(2, '0');
                    
                    // HMI Magnetogram - shows magnetic field (sunspots show up as magnetic regions)
                    // Format: https://sdo.gsfc.nasa.gov/assets/img/daily/YYYY/MM/DD/YYYYMMDD_HHMMSS_1024_HMIIC.jpg
                    // Try multiple times throughout the day for better availability
                    const hmiTimes = ['120000', '180000', '000000', '060000', '030000', '090000', '150000', '210000'];
                    gifSources.push({
                        url: `https://sdo.gsfc.nasa.gov/assets/img/daily/${year}/${month}/${day}/${dateStr}_${hmiTimes[0]}_1024_HMIIC.jpg`,
                        fallbackUrl: `https://sdo.gsfc.nasa.gov/assets/img/daily/${year}/${month}/${day}/${dateStr}_${hmiTimes[1]}_1024_HMIIC.jpg`,
                        secondFallbackUrl: `https://sdo.gsfc.nasa.gov/assets/img/daily/${year}/${month}/${day}/${dateStr}_${hmiTimes[2]}_1024_HMIIC.jpg`,
                        thirdFallbackUrl: `https://sdo.gsfc.nasa.gov/assets/img/daily/${year}/${month}/${day}/${dateStr}_${hmiTimes[3]}_1024_HMIIC.jpg`,
                        source: 'sdo.gsfc.nasa.gov',
                        instrument: 'HMI Magnetogram',
                        mediaType: 'image',
                        frames: []
                    });
                    
                    // HMI Intensitygram - reveals sunspots clearly (better than continuum for SDO)
                    gifSources.push({
                        url: `https://sdo.gsfc.nasa.gov/assets/img/daily/${year}/${month}/${day}/${dateStr}_${hmiTimes[0]}_1024_HMIIF.jpg`,
                        fallbackUrl: `https://sdo.gsfc.nasa.gov/assets/img/daily/${year}/${month}/${day}/${dateStr}_${hmiTimes[1]}_1024_HMIIF.jpg`,
                        secondFallbackUrl: `https://sdo.gsfc.nasa.gov/assets/img/daily/${year}/${month}/${day}/${dateStr}_${hmiTimes[2]}_1024_HMIIF.jpg`,
                        thirdFallbackUrl: `https://sdo.gsfc.nasa.gov/assets/img/daily/${year}/${month}/${day}/${dateStr}_${hmiTimes[3]}_1024_HMIIF.jpg`,
                        source: 'sdo.gsfc.nasa.gov',
                        instrument: 'HMI Intensitygram (Sunspots)',
                        mediaType: 'image',
                        frames: []
                    });
                    
                    // AIA 193 for context (chromosphere activity)
                    gifSources.push({
                        url: `https://sdo.gsfc.nasa.gov/assets/img/daily/${year}/${month}/${day}/${dateStr}_${hmiTimes[0]}_1024_0193.jpg`,
                        fallbackUrl: `https://sdo.gsfc.nasa.gov/assets/img/daily/${year}/${month}/${day}/${dateStr}_${hmiTimes[1]}_1024_0193.jpg`,
                        secondFallbackUrl: `https://sdo.gsfc.nasa.gov/assets/img/daily/${year}/${month}/${day}/${dateStr}_${hmiTimes[2]}_1024_0193.jpg`,
                        thirdFallbackUrl: `https://sdo.gsfc.nasa.gov/assets/img/daily/${year}/${month}/${day}/${dateStr}_${hmiTimes[3]}_1024_0193.jpg`,
                        source: 'sdo.gsfc.nasa.gov',
                        instrument: 'AIA 193',
                        mediaType: 'image',
                        frames: []
                    });
                    
                    initializeGifPlayers();
                } else {
                    $('#sun-perspectives-grid').html('<div class="col-12 text-center text-danger py-5">No GIF sources available for this date</div>');
                }
            },
            error: function(xhr, status, error) {
                console.error('Failed to load GIF sources:', error);
                $('#sun-perspectives-grid').html('<div class="col-12 text-center text-danger py-5">Error loading GIF sources</div>');
            }
        });
    }
    
    /**
     * Extract frame URLs from a GIF source
     * For now, we'll use the GIF URL directly and extract frames on the fly
     */
    function extractGifFrames(gifSource) {
        // For animated GIFs, we'll need to load them and extract frames
        // For now, we'll create a simple frame list from the URL pattern
        const frames = [];
        
        // For now, treat each sitemap source as a single media item;
        // the master clock will still keep all sources in sync via timestamps if we add richer frame data later.
        frames.push({
            url: gifSource.url,
            timestamp: extractTimestampFromUrl(gifSource.url) || new Date()
        });
        
        return frames;
    }
    
    /**
     * Update grid layout after removing unavailable videos
     */
    function updateGridLayoutAfterRemoval() {
        const $grid = $('#sun-perspectives-grid');
        const $visibleItems = $grid.find('.sun-perspective-gif:visible').closest('div[style*="aspect-ratio"]');
        const visibleCount = $visibleItems.length;
        
        if (visibleCount === 0) {
            $grid.html('<div class="col-12 text-center text-muted py-5"><i class="fas fa-exclamation-triangle me-2"></i>No videos available for the selected date</div>');
            return;
        }
        
        // Grid layout is handled by CSS flexbox, no need to recalculate
        // Just ensure items are properly displayed
    }
    
    /**
     * Initialize GIF players in grid
     */
    function initializeGifPlayers() {
        const $grid = $('#sun-perspectives-grid');
        $grid.empty();
        
        gifPlayers = [];
        
        if (gifSources.length === 0) {
            $grid.html('<div class="col-12 text-center text-muted py-5">No GIF sources available</div>');
            return;
        }
        
        // Extract frames and determine time ranges
        globalStartTime = null;
        globalEndTime = null;
        
        gifSources.forEach(function(source, index) {
            const frames = extractGifFrames(source);
            source.frames = frames;
            
            if (frames.length > 0) {
                const startTime = frames[0].timestamp;
                const endTime = frames[frames.length - 1].timestamp;
                
                if (!globalStartTime || startTime < globalStartTime) {
                    globalStartTime = startTime;
                }
                if (!globalEndTime || endTime > globalEndTime) {
                    globalEndTime = endTime;
                }
            }
            
            // Create GIF container with improved styling
            const $col = $('<div>').css({
                'flex': '1 1 calc(33.333% - 1rem)',
                'min-width': '280px',
                'max-width': '100%',
                'aspect-ratio': '16 / 9',
                'position': 'relative',
                'border-radius': '8px',
                'overflow': 'hidden',
                'box-shadow': '0 4px 12px rgba(0, 0, 0, 0.15)',
                'transition': 'all 0.3s ease',
                'background': 'var(--bg-card)',
                'border': '1px solid var(--border-color)'
            });
            
            const $gifContainer = $('<div>').addClass('sun-perspective-gif').attr('data-source-index', index);
            
            // Create appropriate media element based on mediaType
            let $media;
            const firstFrameUrl = frames.length > 0 ? frames[0].url : null;
            
            if (source.mediaType === 'video') {
                const videoUrl = firstFrameUrl || source.url;
                // Use proxy endpoint to bypass CORS issues - use relative path for localhost compatibility
                const proxyUrl = 'api/proxy_solar_video.php?url=' + encodeURIComponent(videoUrl);
                console.log('Loading video via proxy:', videoUrl, 'for', source.instrument || source.source);
                
                $media = $('<video>')
                    .attr({
                        src: proxyUrl,
                        muted: false, // Allow sound for videos
                        loop: true,
                        playsinline: true,
                        preload: 'metadata'
                    })
                    .prop('controls', false) // Hide controls - will be synced by master clock
                    .css({
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain',
                        backgroundColor: '#000'
                    })
                    .on('error', function(e) {
                        const $video = $(this);
                        const video = this;
                        const $container = $video.closest('.sun-perspective-gif');
                        const sourceIndex = parseInt($container.attr('data-source-index'));
                        const sourceInfo = gifSources[sourceIndex];
                        
                        // Check if error is from proxy (404) or actual video error
                        const currentSrc = video.currentSrc || video.src;
                        const isProxyError = currentSrc && currentSrc.includes('proxy_solar_video.php');
                        
                        // Check if we've already tried fallback
                        const hasTriedFallback = $video.data('tried-fallback') === true;
                        const hasTriedSecondFallback = $video.data('tried-second-fallback') === true;
                        
                        // Try fallback URL if available (for LASCO and SIDC files)
                        if (sourceInfo && sourceInfo.fallbackUrl && !hasTriedFallback) {
                            $video.data('tried-fallback', true);
                            // Use proxy for fallback too - use relative path for localhost compatibility
                            const fallbackProxyUrl = 'api/proxy_solar_video.php?url=' + encodeURIComponent(sourceInfo.fallbackUrl);
                            video.src = fallbackProxyUrl;
                            // Retry after a short delay
                            setTimeout(function() {
                                video.load();
                            }, 100);
                        } else if (sourceInfo && sourceInfo.secondFallbackUrl && !hasTriedSecondFallback) {
                            // Try second fallback (previous day)
                            $video.data('tried-second-fallback', true);
                            const secondFallbackProxyUrl = 'api/proxy_solar_video.php?url=' + encodeURIComponent(sourceInfo.secondFallbackUrl);
                            video.src = secondFallbackProxyUrl;
                            setTimeout(function() {
                                video.load();
                            }, 100);
                        } else {
                            // All URLs failed - video doesn't exist for this date
                            // Silently hide (don't log as error - this is expected for unavailable dates)
                            
                            // Hide the entire video tile instead of showing an error
                            // This prevents cluttering the interface with unavailable videos
                            $container.closest('div[style*="aspect-ratio"]').fadeOut(300, function() {
                                $(this).remove();
                                // Update grid layout after removing elements
                                updateGridLayoutAfterRemoval();
                            });
                        }
                    })
                    .on('loadedmetadata', function() {
                        // Video loaded successfully
                        $(this).data('loaded', true);
                        // Auto-play video when metadata is loaded
                        const video = this;
                        // Set muted for autoplay (browser requirement)
                        video.muted = true;
                        video.play().catch(function(e) {
                            console.warn('Video auto-play failed:', e);
                        });
                    })
                    .on('loadeddata', function() {
                        // Auto-play when data is loaded
                        const video = this;
                        if (video.paused) {
                            video.muted = true; // Ensure muted for autoplay
                            video.play().catch(function(e) {
                                console.warn('Video auto-play failed on loadeddata:', e);
                            });
                        }
                    })
                    .on('canplay', function() {
                        // Auto-play when video can start playing
                        const video = this;
                        if (video.paused && isPlaying) {
                            video.muted = true;
                            video.play().catch(function(e) {
                                console.warn('Video auto-play failed on canplay:', e);
                            });
                        }
                    });
            } else if (source.mediaType === 'gif' || source.mediaType === 'image') {
                // Image / GIF - use proxy for CORS issues if needed
                const imageUrl = firstFrameUrl || source.url;
                let finalImageUrl = imageUrl;
                
                // Use proxy for external images to avoid CORS issues - use relative path for localhost compatibility
                if (imageUrl && (imageUrl.startsWith('http://') || imageUrl.startsWith('https://'))) {
                    finalImageUrl = 'api/proxy_solar_image.php?url=' + encodeURIComponent(imageUrl);
                }
                
                $media = $('<img>')
                    .attr('src', finalImageUrl)
                    .css({
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain'
                    })
                    .on('error', function() {
                        const $img = $(this);
                        const $container = $img.closest('.sun-perspective-gif');
                        const sourceIndex = parseInt($container.attr('data-source-index'));
                        const sourceInfo = gifSources[sourceIndex];
                        
                        // Check which fallback we've tried
                        const hasTriedFallback = $img.data('tried-fallback') === true;
                        const hasTriedSecondFallback = $img.data('tried-second-fallback') === true;
                        const hasTriedThirdFallback = $img.data('tried-third-fallback') === true;
                        
                        // Try fallback URLs in order (for HMI and other sources with multiple fallbacks)
                        if (sourceInfo && sourceInfo.fallbackUrl && !hasTriedFallback) {
                            $img.data('tried-fallback', true);
                            const fallbackProxyUrl = 'api/proxy_solar_image.php?url=' + encodeURIComponent(sourceInfo.fallbackUrl);
                            $img.attr('src', fallbackProxyUrl);
                        } else if (sourceInfo && sourceInfo.secondFallbackUrl && !hasTriedSecondFallback) {
                            $img.data('tried-second-fallback', true);
                            const secondFallbackProxyUrl = 'api/proxy_solar_image.php?url=' + encodeURIComponent(sourceInfo.secondFallbackUrl);
                            $img.attr('src', secondFallbackProxyUrl);
                        } else if (sourceInfo && sourceInfo.thirdFallbackUrl && !hasTriedThirdFallback) {
                            $img.data('tried-third-fallback', true);
                            const thirdFallbackProxyUrl = 'api/proxy_solar_image.php?url=' + encodeURIComponent(sourceInfo.thirdFallbackUrl);
                            $img.attr('src', thirdFallbackProxyUrl);
                        } else {
                            // All URLs failed - image doesn't exist for this date
                            // Log for debugging but don't show error to user
                            const currentDate = typeof getSelectedDate === 'function' ? getSelectedDate() : null;
                            const dateString = currentDate ? currentDate.dateString : 'Unknown';
                            console.log('HMI image not available for date:', sourceInfo ? sourceInfo.instrument : 'Unknown', 'Date:', dateString);
                            $container.closest('div[style*="aspect-ratio"]').fadeOut(300, function() {
                                $(this).remove();
                                updateGridLayoutAfterRemoval();
                            });
                        }
                    });
            }
            
            // Add loading overlay
            const $loadingOverlay = $('<div>').addClass('loading-overlay').html(
                '<div class="text-center"><i class="fas fa-spinner fa-spin fa-2x mb-2" style="color: #fff;"></i><div style="color: #fff; font-size: 0.875rem;">Loading...</div></div>'
            );
            $gifContainer.append($loadingOverlay);
            
            $gifContainer.append($media);
            
            // Add source label with improved styling
            const $label = $('<div>').addClass('source-label').html(
                `<span class="source-name">${source.instrument || 'Unknown Instrument'}</span>` +
                `<span class="instrument-name">${source.source}</span>`
            );
            
            $gifContainer.append($label);
            $col.append($gifContainer);
            $grid.append($col);
            
            // Remove loading overlay when media loads
            if (source.mediaType === 'video') {
                $media.on('loadedmetadata', function() {
                    $loadingOverlay.addClass('loaded');
                    setTimeout(function() {
                        $loadingOverlay.remove();
                    }, 300);
                });
            } else {
                $media.on('load', function() {
                    $loadingOverlay.addClass('loaded');
                    setTimeout(function() {
                        $loadingOverlay.remove();
                    }, 300);
                });
            }
            
            // Store player info
            gifPlayers.push({
                source: source,
                frames: frames,
                currentFrameIndex: 0,
                mediaType: source.mediaType || 'image',
                $element: $media,
                $container: $gifContainer,
                startTime: frames.length > 0 ? frames[0].timestamp : null,
                endTime: frames.length > 0 ? frames[frames.length - 1].timestamp : null
            });
        });
        
        // Update time display
        updateTimeDisplay(globalStartTime);
    }
    
    /**
     * Update time display
     */
    function updateTimeDisplay(time) {
        if (!time) return;
        const timeStr = time.toISOString().substring(11, 19);
        $('#sun-perspectives-time-display').text(timeStr);
    }
    
    /**
     * Update playback speed dynamically without restarting
     */
    function updatePlaybackSpeed() {
        // Update master clock interval if it exists
        if (masterClock && isPlaying) {
            clearInterval(masterClock);
            const frameDelay = (1000 / DEFAULT_FPS) / currentSpeed;
            // Restart with new delay - we'll preserve currentTime
            const savedTime = window._savedPlaybackTime || (globalStartTime ? new Date(globalStartTime.getTime()) : new Date());
            window._savedPlaybackTime = savedTime;
            startMasterClock(savedTime);
        }
        
        // Update video playback rates
        gifPlayers.forEach(function(player) {
            if (player.mediaType === 'video' && player.$element && player.$element[0]) {
                const video = player.$element[0];
                // Use native playbackRate for smoother speed control
                try {
                    video.playbackRate = currentSpeed;
                } catch (e) {
                    console.warn('Failed to set playback rate:', e);
                }
            }
        });
    }
    
    /**
     * Start master clock (internal function)
     */
    function startMasterClock(initialTime) {
        let currentTime = initialTime || (globalStartTime ? new Date(globalStartTime.getTime()) : new Date());
        const frameDelay = (1000 / DEFAULT_FPS) / currentSpeed;
        
        masterClock = setInterval(function() {
            if (!isPlaying) {
                clearInterval(masterClock);
                masterClock = null;
                return;
            }
            
            // Save current time for speed changes
            window._savedPlaybackTime = currentTime;
            
            // Update each media player
            gifPlayers.forEach(function(player) {
                if (player.mediaType === 'video' && player.$element && player.$element[0]) {
                    const video = player.$element[0];
                    
                    // Sync video playback to master clock
                    if (!player.startTime || !player.endTime) {
                        // No time range - just play/pause based on master state
                        if (isPlaying && video.paused) {
                            video.play().catch(function(e) {
                                console.warn('Video play failed:', e);
                            });
                        } else if (!isPlaying && !video.paused) {
                            video.pause();
                        }
                        return;
                    }
                    
                    // Check if current time is within this player's range
                    if (currentTime >= player.startTime && currentTime <= player.endTime) {
                        if (video.paused && isPlaying) {
                            video.play().catch(function(e) {
                                console.warn('Video play failed:', e);
                            });
                        }
                        
                        // Sync video currentTime to master clock (scaled to video duration)
                        // But use playbackRate for speed, so sync less frequently
                        if (video.duration && !isNaN(video.duration)) {
                            const totalRange = player.endTime - player.startTime;
                            const elapsedInRange = currentTime - player.startTime;
                            const targetTime = (elapsedInRange / totalRange) * video.duration;
                            
                            // Only sync if significantly out of sync (reduce jitter)
                            if (Math.abs(video.currentTime - targetTime) > 1.0) {
                                video.currentTime = targetTime;
                            }
                        }
                    } else {
                        // Outside range - pause and show first or last frame
                        if (!video.paused) {
                            video.pause();
                        }
                        if (currentTime < player.startTime && video.currentTime > 0) {
                            video.currentTime = 0;
                        } else if (currentTime > player.endTime && video.currentTime < video.duration) {
                            video.currentTime = video.duration;
                        }
                    }
                    return;
                }
                
                if (!player.startTime || !player.endTime) return;
                
                // Check if current time is within this player's range
                if (currentTime >= player.startTime && currentTime <= player.endTime) {
                    // Find closest frame
                    let closestFrame = null;
                    let closestDiff = Infinity;
                    
                    player.frames.forEach(function(frame, idx) {
                        const diff = Math.abs(currentTime - frame.timestamp);
                        if (diff < closestDiff) {
                            closestDiff = diff;
                            closestFrame = { frame: frame, index: idx };
                        }
                    });
                    
                    if (closestFrame && closestFrame.index !== player.currentFrameIndex && player.$element) {
                        player.currentFrameIndex = closestFrame.index;
                        player.$element.attr('src', closestFrame.frame.url + '?t=' + Date.now());
                    }
                } else {
                    // Outside range - show first or last frame
                    if (currentTime < player.startTime) {
                        // Before start - show first frame
                        if (player.currentFrameIndex !== 0 && player.frames.length > 0 && player.$element) {
                            player.currentFrameIndex = 0;
                            player.$element.attr('src', player.frames[0].url);
                        }
                    } else {
                        // After end - show last frame
                        if (player.currentFrameIndex !== player.frames.length - 1 && player.frames.length > 0 && player.$element) {
                            player.currentFrameIndex = player.frames.length - 1;
                            player.$element.attr('src', player.frames[player.frames.length - 1].url);
                        }
                    }
                }
            });
            
            // Update time display
            updateTimeDisplay(currentTime);
            
            // Advance time
            currentTime = new Date(currentTime.getTime() + (1000 / DEFAULT_FPS));
            
            // Check if we've reached the end
            if (globalEndTime && currentTime > globalEndTime) {
                // Loop: restart from beginning
                currentTime = new Date(globalStartTime.getTime());
            }
        }, frameDelay);
    }
    
    /**
     * Start synchronized playback
     */
    function startPlayback() {
        if (isPlaying) return;
        
        isPlaying = true;
        const startTime = window._savedPlaybackTime || (globalStartTime ? new Date(globalStartTime.getTime()) : new Date());
        
        // Start master clock
        startMasterClock(startTime);
        
        // Update play button
        $('#sun-perspectives-play-pause').html('<i class="fas fa-pause"></i> Pause');
        
        // Start all videos if they're ready - autoplay all videos
        gifPlayers.forEach(function(player) {
            if (player.mediaType === 'video' && player.$element && player.$element[0]) {
                const video = player.$element[0];
                // Set muted for autoplay (browser requirement)
                video.muted = true;
                // Set playback rate
                try {
                    video.playbackRate = currentSpeed;
                } catch (e) {
                    console.warn('Failed to set playback rate:', e);
                }
                // Try to play immediately
                video.play().catch(function(e) {
                    console.warn('Video auto-play failed:', e);
                    // If play failed, try again when video is ready
                    video.addEventListener('canplay', function() {
                        video.muted = true;
                        try {
                            video.playbackRate = currentSpeed;
                        } catch (e2) {
                            console.warn('Failed to set playback rate on canplay:', e2);
                        }
                        video.play().catch(function(e3) {
                            console.warn('Video auto-play failed on canplay:', e3);
                        });
                    }, { once: true });
                });
            }
        });
    }
    
    /**
     * Stop playback
     */
    function stopPlayback() {
        isPlaying = false;
        if (masterClock) {
            clearInterval(masterClock);
            masterClock = null;
        }
        $('#sun-perspectives-play-pause').html('<i class="fas fa-play"></i> Play');
        
        // Pause all videos
        gifPlayers.forEach(function(player) {
            if (player.mediaType === 'video' && player.$element && player.$element[0]) {
                const video = player.$element[0];
                video.pause();
                // Save current playback position
                if (player.startTime && player.endTime && video.duration && !isNaN(video.duration)) {
                    const totalRange = player.endTime - player.startTime;
                    const elapsedInRange = (video.currentTime / video.duration) * totalRange;
                    window._savedPlaybackTime = new Date(player.startTime.getTime() + elapsedInRange);
                }
            }
        });
    }
    
    /**
     * Setup event handlers
     */
    function setupEventHandlers() {
        // Play/Pause button
        $('#sun-perspectives-play-pause').on('click', function() {
            if (isPlaying) {
                stopPlayback();
            } else {
                startPlayback();
            }
        });
        
        // Speed controls
        $('.sun-perspectives-speed').on('click', function() {
            $('.sun-perspectives-speed').removeClass('active');
            $(this).addClass('active');
            currentSpeed = parseFloat($(this).data('speed'));
            
            // Update speed dynamically without restarting
            updatePlaybackSpeed();
        });
        
        // Date selector
        $('#sun-perspectives-year, #sun-perspectives-month, #sun-perspectives-day').on('change', function() {
            const dateObj = getSelectedDate();
            if (dateObj) {
                stopPlayback();
                loadGifSources(dateObj);
            }
        });
        
        // Media click to open in viewer with zoom
        $(document).on('click', '.sun-perspective-gif', function(e) {
            // Don't trigger if clicking on label or loading overlay
            if ($(e.target).closest('.source-label, .loading-overlay').length) {
                return;
            }
            
            const $media = $(this).find('img, video');
            if ($media.length === 0) return;
            
            // Get source URL - for videos use original URL, for images use current src
            let src = null;
            const sourceIndex = parseInt($(this).attr('data-source-index'));
            const sourceInfo = gifSources[sourceIndex] || {};
            
            if ($media.is('video')) {
                // For videos, use the original URL (not proxy URL) if available
                src = sourceInfo.url || $media[0].currentSrc || $media.attr('src');
                // Remove proxy wrapper to get original URL (handle both /api/ and api/ paths)
                if (src && (src.includes('proxy_solar_video.php?url=') || src.includes('/proxy_solar_video.php?url='))) {
                    try {
                        const urlParams = new URLSearchParams(src.split('?')[1]);
                        src = decodeURIComponent(urlParams.get('url') || src);
                    } catch (e) {
                        // Keep original if parsing fails
                    }
                }
            } else {
                // For images/GIFs
                src = $media.attr('src');
                // Remove proxy wrapper if present (handle both /api/ and api/ paths)
                if (src && (src.includes('proxy_solar_image.php?url=') || src.includes('/proxy_solar_image.php?url='))) {
                    try {
                        const urlParams = new URLSearchParams(src.split('?')[1]);
                        src = decodeURIComponent(urlParams.get('url') || src);
                    } catch (e) {
                        // Keep original if parsing fails
                    }
                }
            }
            
            if (!src) return;
            
            const title = `${sourceInfo.instrument || 'Unknown Instrument'} - ${sourceInfo.source || 'Unknown Source'}`;
            
            // Use openImageViewer for zoom functionality (works with videos too)
            if (typeof window.openImageViewer === 'function') {
                try {
                    window.openImageViewer(src, title);
                } catch (error) {
                    console.error('Error opening image viewer:', error);
                    // Fallback to opening in new tab
                    window.open(src, '_blank');
                }
            } else if (window.openLightbox) {
                // Fallback to basic lightbox
                const mediaType = $media.is('video') ? 'video' : 'image';
                window.openLightbox(null, mediaType, src, title);
            } else {
                // Last resort: open in new tab
                window.open(src, '_blank');
            }
        });
    }
    
    /**
     * Load Sun Perspectives
     */
    window.loadSunPerspectives = function() {
        initializeDateInputs();
        setupEventHandlers();
        
        // Load yesterday's data initially
        const today = new Date();
        const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
        const dateObj = {
            year: yesterday.getFullYear(),
            month: yesterday.getMonth() + 1,
            day: yesterday.getDate(),
            dateString: yesterday.toISOString().split('T')[0]
        };
        
        loadGifSources(dateObj);
    };
    
    // Auto-load when document is ready
    $(document).ready(function() {
        if ($('#sun-perspectives-grid').length > 0) {
            window.loadSunPerspectives();
        }
    });
})();

