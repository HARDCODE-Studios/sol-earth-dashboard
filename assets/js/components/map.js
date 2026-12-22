/**
 * Map Component
 * Handles map initialization, data loading, and rendering of earthquake markers
 */
(function() {
    'use strict';

    // Map state variables - expose to window for compatibility
    let map = null;
    let mapMarkers = [];
    let currentTileLayer = null;
    let is3DMode = false;
    let isGlobe2Mode = false;
    let globe3D = null;
    let globe2 = null;
    let currentMapData = null;

    // Expose map and mapMarkers via getters/setters for compatibility
    Object.defineProperty(window, 'map', {
        get: function() { return map; },
        set: function(value) { map = value; },
        configurable: true
    });

    Object.defineProperty(window, 'mapMarkers', {
        get: function() { return mapMarkers; },
        set: function(value) { mapMarkers = value; },
        configurable: true
    });

    // Initialize map
    window.initMap = function() {
        map = L.map('map').setView([20, 0], 2);
        
        currentTileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
            maxZoom: 19
        }).addTo(map);
    };

    // Update map with data
    window.updateMap = function(data) {
        // Store data for 3D globe
        currentMapData = data;
        
        // Update the appropriate view based on current mode
        if (isGlobe2Mode) {
            updateGlobe2(data);
        } else if (is3DMode) {
            updateGlobe3D(data);
        } else {
            updateMap2D(data);
        }
    };
    
    // Update 2D Leaflet map
    function updateMap2D(data) {
        // Check if map exists - return early if not
        if (!map) {
            console.warn('Map not initialized, skipping updateMap2D');
            return;
        }
        
        // Clear existing markers and cancel animations
        mapMarkers.forEach(marker => {
            // Cancel animation if it exists
            if (marker._pulseAnimation) {
                cancelAnimationFrame(marker._pulseAnimation);
            }
            map.removeLayer(marker);
        });
        mapMarkers = [];
        
        const sunFacingOnly = $('#btn-filter-sun-facing-map').hasClass('active');
        
        const entryExitPairs = {};
        
        // Store markers by ID for connecting lines
        const markerMap = {};
        
        // Add earthquake markers
        if (data && data.earthquakes && data.earthquakes.length > 0) {
            data.earthquakes.forEach(eq => {
                if (sunFacingOnly && !eq.sun_facing_daylight) return;
                
                const magnitude = eq.magnitude || 0;
                const color = magnitude >= 6 ? 'red' : magnitude >= 5 ? 'orange' : magnitude >= 4 ? 'yellow' : 'blue';
                
                // Check if this earthquake is part of an entry/exit pair
                const eqId = eq.id || eq.usgs_event_id;
                const pairInfo = entryExitPairs[eqId];
                let markerColor = color;
                let markerRadius = Math.max(3, magnitude * 2);
                
                // Make entry/exit markers more distinctive
                if (pairInfo) {
                    if (pairInfo.type === 'entry') {
                        markerColor = '#0066ff'; // Blue for entry
                        markerRadius = Math.max(8, magnitude * 2.5); // Slightly larger
                    } else {
                        markerColor = '#00ccff'; // Cyan for exit
                        markerRadius = Math.max(6, magnitude * 2.2); // Medium size
                    }
                }
                
                const marker = L.circleMarker([eq.latitude, eq.longitude], {
                    radius: markerRadius,
                    fillColor: markerColor,
                    color: '#fff',
                    weight: pairInfo ? 2 : 1,
                    opacity: 1,
                    fillOpacity: 0.7
                }).addTo(map);
                
                const eventDate = eq.event_time ? new Date(eq.event_time) : null;
                const timeStr = eventDate && !isNaN(eventDate.getTime()) ? eventDate.toLocaleString() : 'Invalid Date';
                const depth = eq.depth != null && !isNaN(eq.depth) ? parseFloat(eq.depth).toFixed(1) + ' km' : 'N/A';
                
                // Build popup content
                let popupContent = `
                    <strong>Magnitude ${magnitude}</strong><br>
                    ${eq.place || 'Unknown'}<br>
                    ${timeStr}<br>
                    Depth: ${depth}<br>
                `;
                
                // Add entry/exit badge if applicable
                if (pairInfo) {
                    if (pairInfo.type === 'entry') {
                        popupContent += '<span class="badge bg-primary">ENTRY POINT</span><br>';
                        popupContent += `<small>Exit point: ${pairInfo.timeDiff.toFixed(1)}h later</small><br>`;
                    } else {
                        popupContent += '<span class="badge bg-info">EXIT POINT</span><br>';
                        popupContent += `<small>Entry point: ${pairInfo.timeDiff.toFixed(1)}h earlier</small><br>`;
                    }
                }
                
                marker.bindPopup(popupContent);
                
                mapMarkers.push(marker);
                
                // Store marker for connecting lines
                if (pairInfo) {
                    markerMap[eqId] = {
                        marker: marker,
                        lat: eq.latitude,
                        lon: eq.longitude,
                        pairInfo: pairInfo
                    };
                }
            });
            
            // Draw lines connecting entry/exit pairs (only draw once per pair)
            const drawnPairs = new Set();
            Object.keys(markerMap).forEach(eqId => {
                const markerData = markerMap[eqId];
                const pairId = markerData.pairInfo.pairId;
                
                // Only draw line if we haven't drawn this pair yet, and only for entry points
                if (markerData.pairInfo.type === 'entry' && markerMap[pairId] && !drawnPairs.has(eqId) && !drawnPairs.has(pairId)) {
                    const pairMarkerData = markerMap[pairId];
                    
                    // Create a simple straight line connecting the two points
                    const polyline = L.polyline([
                        [markerData.lat, markerData.lon],
                        [pairMarkerData.lat, pairMarkerData.lon]
                    ], {
                        color: '#0066ff',
                        weight: 2,
                        opacity: 0.5,
                        dashArray: '5, 5',
                        className: 'entry-exit-line'
                    }).addTo(map);
                    
                    // Add tooltip to line (at midpoint)
                    const midLat = (markerData.lat + pairMarkerData.lat) / 2;
                    const midLon = (markerData.lon + pairMarkerData.lon) / 2;
                    polyline.bindTooltip(
                        `Entry → Exit<br>` +
                        `<small>${markerData.pairInfo.timeDiff.toFixed(1)}h apart</small>`,
                        { permanent: false, direction: 'center' }
                    );
                    
                    mapMarkers.push(polyline);
                    
                    // Mark this pair as drawn
                    drawnPairs.add(eqId);
                    drawnPairs.add(pairId);
                }
            });
        }
        
        // Add prediction marker if available - use FIXED location that never changes
        const fixedPredictionLocation = window.fixedPredictionLocation;
        const predictedImpactTime = window.predictedImpactTime;
        const currentFlareData = window.currentFlareData;
        
        if (fixedPredictionLocation && predictedImpactTime) {
            const now = new Date();
            const diff = predictedImpactTime.getTime() - now.getTime();
            
            // Only show if prediction is in the future
            if (diff > 0) {
                // Create a simple fixed marker for the prediction (no pulsing, completely stationary)
                // Use fixedPredictionLocation which NEVER changes once set
                const predictionMarker = L.circleMarker([fixedPredictionLocation.latitude, fixedPredictionLocation.longitude], {
                    radius: 12,
                    fillColor: '#ff00ff',
                    color: '#ffffff',
                    weight: 3,
                    opacity: 1,
                    fillOpacity: 0.9,
                    className: 'prediction-marker'
                }).addTo(map);
                
                // Format prediction time
                const predictionTimeStr = predictedImpactTime.toLocaleString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    timeZoneName: 'short'
                });
                
                // Get location name if available
                const formatLocation = window.formatLocation || function(lat, lon) {
                    const latDir = lat >= 0 ? 'N' : 'S';
                    const lonDir = lon >= 0 ? 'E' : 'W';
                    return `${Math.abs(lat).toFixed(2)}°${latDir}, ${Math.abs(lon).toFixed(2)}°${lonDir}`;
                };
                const locationName = $('#location-name').text() || formatLocation(fixedPredictionLocation.latitude, fixedPredictionLocation.longitude);
                
                // Build popup content
                let popupContent = `
                    <div style="text-align: center;">
                        <strong style="color: #ff00ff; font-size: 1.1em;">🔮 Next Impact Prediction</strong><br>
                        <hr style="margin: 5px 0; border-color: #ff00ff;">
                        <strong>Predicted Time:</strong><br>
                        ${predictionTimeStr}<br><br>
                        <strong>Location:</strong><br>
                        ${locationName}<br>
                        <small>${formatLocation(fixedPredictionLocation.latitude, fixedPredictionLocation.longitude)}</small>
                `;
                
                // Add flare info if available
                if (currentFlareData && currentFlareData.intensity) {
                    popupContent += `<br><strong>Flare:</strong> ${currentFlareData.intensity} Class`;
                }
                
                // Add probability if available
                const probabilityText = $('#countdown-probability').text();
                if (probabilityText && probabilityText !== 'Probability: Calculating...') {
                    popupContent += `<br><small>${probabilityText}</small>`;
                }
                
                popupContent += `</div>`;
                
                predictionMarker.bindPopup(popupContent);
                
                // Store marker for cleanup
                mapMarkers.push(predictionMarker);
            }
        }
    };

    // Load map data
    window.loadMapData = function(showLoading = false) {
        // Check if map container exists - return early if not
        if (!document.getElementById('map')) {
            return;
        }
        
        // Check if map is initialized - return early if not
        if (!map) {
            return;
        }
        
        if (showLoading) {
            const updateStatus = window.updateStatus || function() {};
            updateStatus('map-status', 'updating');
        }
        
        const currentDateRange = window.currentDateRange || {
            start: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
            end: new Date().toISOString().split('T')[0]
        };
        const updateStatus = window.updateStatus || function() {};
        
        $.ajax({
            url: 'api/get_map_data.php',
            method: 'GET',
            data: {
                start_date: currentDateRange.start,
                end_date: currentDateRange.end,
                _t: Date.now() // Cache-busting parameter
            },
            cache: false,
            dataType: 'json',
            success: function(response) {
                if (response.success) {
                    window.updateMap(response.data);
                    updateStatus('map-status', 'active');
                } else {
                    updateStatus('map-status', 'error');
                }
            },
            error: function() {
                updateStatus('map-status', 'error');
            }
        });
    };

    // Load map data with specific dates
    window.loadMapDataWithDates = function(startDate, endDate) {
        // Check if map container exists - return early if not
        if (!document.getElementById('map')) {
            return;
        }
        
        // Check if map is initialized - return early if not
        if (!map) {
            return;
        }
        
        const updateStatus = window.updateStatus || function() {};
        updateStatus('map-status', 'updating');
        
        $.ajax({
            url: 'api/get_map_data.php',
            method: 'GET',
            data: {
                start_date: startDate,
                end_date: endDate,
                _t: Date.now() // Cache-busting parameter
            },
            cache: false,
            dataType: 'json',
            success: function(response) {
                if (response.success) {
                    window.updateMap(response.data);
                    updateStatus('map-status', 'active');
                } else {
                    updateStatus('map-status', 'error');
                }
            },
            error: function() {
                updateStatus('map-status', 'error');
            }
        });
    };

    // Initialize 3D globe using Three.js directly
    function initGlobe3D() {
        const container = document.getElementById('map-3d');
        if (!container) {
            console.error('3D map container not found');
            return;
        }
        
        // Check if Three.js is available
        if (typeof THREE === 'undefined') {
            console.error('Three.js library not loaded.');
            return;
        }
        
        // Clear container
        container.innerHTML = '';
        
        // Ensure container is visible and has dimensions
        container.style.display = 'block';
        container.style.visibility = 'visible';
        container.style.position = 'relative';
        container.style.width = '100%';
        container.style.height = '100%';
        container.style.minHeight = '600px';
        container.style.margin = '0';
        container.style.padding = '0';
        container.style.boxSizing = 'border-box';
        
        // Force reflow
        container.offsetHeight;
        
        // Get actual container dimensions - use computed styles and offset dimensions
        let width = container.offsetWidth || container.clientWidth;
        let height = container.offsetHeight || container.clientHeight;
        
        // If dimensions are 0, try computed style
        if (!width || width === 0) {
            const computedStyle = window.getComputedStyle(container);
            width = parseFloat(computedStyle.width) || 800;
        }
        if (!height || height === 0) {
            const computedStyle = window.getComputedStyle(container);
            height = parseFloat(computedStyle.height) || parseFloat(computedStyle.minHeight) || 600;
        }
        
        // If still 0, try parent
        if (!height || height < 100) {
            const parent = container.parentElement;
            if (parent) {
                height = parent.offsetHeight || parent.clientHeight || parseFloat(window.getComputedStyle(parent).height) || 600;
            }
        }
        
        // Ensure minimum dimensions
        if (width < 100) width = 800;
        if (height < 100) height = 600;
        
        console.log('Initializing Globe with dimensions:', { 
            width, 
            height, 
            containerOffsetHeight: container.offsetHeight,
            containerClientHeight: container.clientHeight,
            containerComputedHeight: window.getComputedStyle(container).height
        });
        
        try {
            // Create Three.js scene, camera, and renderer
            const scene = new THREE.Scene();
            const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
            const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
            // Don't use devicePixelRatio - it can cause scaling issues
            // Set pixel ratio to 1 to ensure exact dimensions
            renderer.setPixelRatio(1);
            renderer.setSize(width, height, false);
            
            // Ensure canvas matches container exactly
            const canvas = renderer.domElement;
            
            // CRITICAL: Set canvas dimensions directly BEFORE appending
            canvas.width = width;
            canvas.height = height;
            
            // Set CSS styles to match
            canvas.style.width = width + 'px';
            canvas.style.height = height + 'px';
            canvas.style.display = 'block';
            canvas.style.position = 'absolute';
            canvas.style.top = '0';
            canvas.style.left = '0';
            canvas.style.margin = '0';
            canvas.style.padding = '0';
            canvas.style.boxSizing = 'border-box';
            canvas.style.maxWidth = 'none';
            canvas.style.maxHeight = 'none';
            canvas.style.minWidth = width + 'px';
            canvas.style.minHeight = height + 'px';
            
            container.appendChild(canvas);
            
            // Verify dimensions after append
            const rendererSize = renderer.getSize(new THREE.Vector2());
            console.log('Canvas initialized:', {
                requestedWidth: width,
                requestedHeight: height,
                containerOffsetHeight: container.offsetHeight,
                containerClientHeight: container.clientHeight,
                containerComputedHeight: window.getComputedStyle(container).height,
                canvasWidth: canvas.width,
                canvasHeight: canvas.height,
                canvasOffsetWidth: canvas.offsetWidth,
                canvasOffsetHeight: canvas.offsetHeight,
                canvasClientWidth: canvas.clientWidth,
                canvasClientHeight: canvas.clientHeight,
                canvasStyleWidth: canvas.style.width,
                canvasStyleHeight: canvas.style.height,
                rendererSizeWidth: rendererSize.x,
                rendererSizeHeight: rendererSize.y
            });
            
            // Force dimensions one more time after append (in case DOM manipulation changed them)
            // Check both offsetHeight and clientHeight to catch scaling issues
            if (canvas.offsetHeight !== height || canvas.clientHeight !== height) {
                console.warn('Canvas height mismatch after append, forcing correction:', {
                    expected: height,
                    offsetHeight: canvas.offsetHeight,
                    clientHeight: canvas.clientHeight,
                    styleHeight: canvas.style.height
                });
                
                // Force multiple times with delays to ensure it sticks
                canvas.width = width;
                canvas.height = height;
                canvas.style.width = width + 'px';
                canvas.style.height = height + 'px';
                renderer.setSize(width, height, false);
                
                // Force again after a short delay
                setTimeout(() => {
                    canvas.width = width;
                    canvas.height = height;
                    canvas.style.width = width + 'px';
                    canvas.style.height = height + 'px';
                    if (canvas.offsetHeight !== height) {
                        console.error('Canvas height still incorrect after multiple attempts:', {
                            expected: height,
                            actual: canvas.offsetHeight,
                            style: canvas.style.height
                        });
                    }
                }, 50);
            }
            
            // Ensure container has proper positioning
            container.style.position = 'relative';
            container.style.overflow = 'hidden';
            
            // Set camera position
            camera.position.z = 2.5;
            
            // Create a group to hold earth and all points (so they rotate together)
            const earthGroup = new THREE.Group();
            scene.add(earthGroup);
            
            // Create Earth sphere
            const geometry = new THREE.SphereGeometry(1, 64, 64);
            const loader = new THREE.TextureLoader();
            
            // Load Earth texture
            const earthTexture = loader.load(
                'https://unpkg.com/three-globe@2.45.0/example/img/earth-blue-marble.jpg',
                () => {
                    console.log('Earth texture loaded');
                },
                undefined,
                (err) => {
                    console.error('Error loading Earth texture:', err);
                }
            );
            
            const material = new THREE.MeshPhongMaterial({ map: earthTexture });
            const earth = new THREE.Mesh(geometry, material);
            earthGroup.add(earth);
            
            // Add ambient light
            const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
            scene.add(ambientLight);
            
            // Add directional light (sun)
            const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
            directionalLight.position.set(5, 3, 5);
            scene.add(directionalLight);
            
            // Add simple rotation and mouse controls (OrbitControls is optional)
            let rotationSpeed = 0.002;
            let autoRotate = true;
            let isDragging = false;
            let previousMousePosition = { x: 0, y: 0 };
            
            // Smooth zoom variables
            let targetZoom = camera.position.z;
            let currentZoom = camera.position.z;
            
            renderer.domElement.addEventListener('mousedown', (e) => {
                isDragging = true;
                autoRotate = false;
                previousMousePosition = { x: e.clientX, y: e.clientY };
            });
            
            renderer.domElement.addEventListener('mousemove', (e) => {
                if (isDragging) {
                    const deltaX = e.clientX - previousMousePosition.x;
                    const deltaY = e.clientY - previousMousePosition.y;
                    
                    earthGroup.rotation.y += deltaX * 0.01;
                    earthGroup.rotation.x += deltaY * 0.01;
                    
                    // Clamp X rotation to prevent flipping
                    earthGroup.rotation.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, earthGroup.rotation.x));
                    
                    previousMousePosition = { x: e.clientX, y: e.clientY };
                }
            });
            
            renderer.domElement.addEventListener('mouseup', () => {
                isDragging = false;
            });
            
            renderer.domElement.addEventListener('mouseleave', () => {
                isDragging = false;
            });
            
            // Smooth wheel zoom - very slow and controlled
            renderer.domElement.addEventListener('wheel', (e) => {
                e.preventDefault();
                // Minimal zoom sensitivity - use very small multiplier for slowest possible zoom
                targetZoom += e.deltaY * 0.0005; // Very slow zoom rate
                // Allow much closer zoom - minimum 0.8 (very close), maximum 5 (far away)
                targetZoom = Math.max(0.8, Math.min(5, targetZoom));
            });
            
            // Try to load OrbitControls if available (optional)
            let controls = null;
            const initControls = () => {
                // Check for OrbitControls in window (ES modules) or THREE.OrbitControls (legacy)
                const OrbitControlsClass = window.OrbitControls || (typeof THREE !== 'undefined' && THREE.OrbitControls);
                if (OrbitControlsClass) {
                    try {
                        controls = new OrbitControlsClass(camera, renderer.domElement);
                        controls.enableDamping = true;
                        controls.dampingFactor = 0.05;
                        controls.autoRotate = true;
                        controls.autoRotateSpeed = 0.5;
                        console.log('OrbitControls initialized');
                        autoRotate = false; // Let OrbitControls handle rotation
                    } catch (e) {
                        console.log('OrbitControls not available, using simple controls');
                    }
                }
            };
            
            // Try to initialize controls, but don't wait for it
            setTimeout(initControls, 500);
            
            // Store globe state
            globe3D = {
                scene: scene,
                camera: camera,
                renderer: renderer,
                earth: earth,
                earthGroup: earthGroup,
                controls: controls,
                points: [],
                pointObjects: []
            };
            
            // Animation loop
            const animate = () => {
                requestAnimationFrame(animate);
                if (controls) {
                    controls.update();
                } else {
                    // Smooth zoom interpolation
                    currentZoom += (targetZoom - currentZoom) * 0.1;
                    camera.position.z = currentZoom;
                    
                    // Simple auto-rotation
                    if (autoRotate && !isDragging) {
                        earthGroup.rotation.y += rotationSpeed;
                    }
                }
                
                // Scale points inversely with camera distance (so they get smaller when zooming in)
                const cameraDistance = camera.position.length();
                // Scale factor: smaller when camera is closer (zoomed in), larger when camera is farther (zoomed out)
                // At distance 2.5 (default), scale is 1.0. At distance 1.5 (zoomed in), scale is ~0.6
                // Scale factor: smaller when camera is closer (zoomed in), larger when camera is farther (zoomed out)
                // At distance 2.5 (default), scale is 1.0. At distance 0.8 (very close), scale is ~0.32
                // Make scale factor more aggressive for closer zoom
                const scaleFactor = Math.max(0.3, Math.min(1.5, 2.5 / cameraDistance));
                
                globe3D.pointObjects.forEach(point => {
                    // Scale shadows and points together
                    if (point.userData.baseSize) {
                        // Apply scale factor directly
                        point.scale.set(scaleFactor, scaleFactor, scaleFactor);
                    } else if (point.userData.isShadow) {
                        // Shadows also scale with camera distance
                        point.scale.set(scaleFactor, scaleFactor, scaleFactor);
                    }
                });
                
                renderer.render(scene, camera);
            };
            animate();
            
            // Handle window resize and ensure proper sizing
            const handleResize = () => {
                // Get actual container dimensions - use multiple methods to ensure accuracy
                let newWidth = container.offsetWidth || container.clientWidth;
                let newHeight = container.offsetHeight || container.clientHeight;
                
                // If dimensions are 0, try computed style
                if (!newWidth || newWidth === 0) {
                    const computedStyle = window.getComputedStyle(container);
                    newWidth = parseFloat(computedStyle.width) || 800;
                }
                if (!newHeight || newHeight === 0) {
                    const computedStyle = window.getComputedStyle(container);
                    newHeight = parseFloat(computedStyle.height) || parseFloat(computedStyle.minHeight) || 600;
                }
                
                // If still 0, try parent
                if (!newHeight || newHeight < 100) {
                    const parent = container.parentElement;
                    if (parent) {
                        newHeight = parent.offsetHeight || parent.clientHeight || parseFloat(window.getComputedStyle(parent).height) || 600;
                    }
                }
                
                // Ensure minimum dimensions
                if (newWidth < 100) newWidth = 800;
                if (newHeight < 100) newHeight = 600;
                
                if (newWidth > 0 && newHeight > 0) {
                    camera.aspect = newWidth / newHeight;
                    camera.updateProjectionMatrix();
                    
                    // Set renderer size - MUST match container exactly
                    const canvas = renderer.domElement;
                    
                    // CRITICAL: Set canvas dimensions BEFORE setSize
                    canvas.width = newWidth;
                    canvas.height = newHeight;
                    
                    // Now set the renderer size
                    renderer.setSize(newWidth, newHeight, false);
                    
                    // Force canvas dimensions again after setSize (in case it was changed)
                    canvas.width = newWidth;
                    canvas.height = newHeight;
                    
                    // Set CSS styles to match - use explicit pixel values
                    canvas.style.width = newWidth + 'px';
                    canvas.style.height = newHeight + 'px';
                    canvas.style.display = 'block';
                    canvas.style.position = 'absolute';
                    canvas.style.top = '0';
                    canvas.style.left = '0';
                    canvas.style.margin = '0';
                    canvas.style.padding = '0';
                    canvas.style.boxSizing = 'border-box';
                    canvas.style.maxWidth = 'none';
                    canvas.style.maxHeight = 'none';
                    canvas.style.minWidth = newWidth + 'px';
                    canvas.style.minHeight = newHeight + 'px';
                    
                    // Verify dimensions match
                    const rendererSize = renderer.getSize(new THREE.Vector2());
                    if (canvas.width !== newWidth || canvas.height !== newHeight || canvas.offsetHeight !== newHeight) {
                        console.warn('Canvas dimensions mismatch! Forcing correction:', {
                            expected: { width: newWidth, height: newHeight },
                            actual: { width: canvas.width, height: canvas.height, offsetHeight: canvas.offsetHeight },
                            rendererSize: { width: rendererSize.x, height: rendererSize.y }
                        });
                        // Force set multiple times to ensure it sticks
                        canvas.width = newWidth;
                        canvas.height = newHeight;
                        canvas.style.width = newWidth + 'px';
                        canvas.style.height = newHeight + 'px';
                        renderer.setSize(newWidth, newHeight, false);
                        // Force one more time
                        setTimeout(() => {
                            canvas.width = newWidth;
                            canvas.height = newHeight;
                            canvas.style.width = newWidth + 'px';
                            canvas.style.height = newHeight + 'px';
                        }, 10);
                    }
                    
                    // Don't override container height - use what it actually is
                    // Just ensure it has proper positioning
                    container.style.position = 'relative';
                    container.style.overflow = 'hidden';
                    container.style.boxSizing = 'border-box';
                    
                    console.log('Globe resized to:', { 
                        width: newWidth, 
                        height: newHeight, 
                        containerOffsetHeight: container.offsetHeight,
                        containerClientHeight: container.clientHeight,
                        containerComputedHeight: window.getComputedStyle(container).height,
                        containerStyleHeight: container.style.height,
                        canvasWidth: canvas.width,
                        canvasHeight: canvas.height,
                        canvasOffsetHeight: canvas.offsetHeight,
                        canvasClientHeight: canvas.clientHeight,
                        canvasStyleHeight: canvas.style.height,
                        canvasStyleWidth: canvas.style.width
                    });
                }
            };
            window.addEventListener('resize', handleResize);
            
            // Initial resize to ensure proper sizing - try multiple times
            setTimeout(handleResize, 50);
            setTimeout(handleResize, 200);
            setTimeout(handleResize, 500);
            
            console.log('✅ Three.js globe initialized successfully');
        } catch (error) {
            console.error('Error initializing 3D globe:', error);
        }
    }
    
    // Convert lat/lng to 3D coordinates on sphere (matching Earth texture orientation)
    function latLngToVector3(lat, lng, radius = 1.01) {
        // Ensure lat/lng are numbers
        lat = parseFloat(lat) || 0;
        lng = parseFloat(lng) || 0;
        
        // Convert lat/lng to radians
        // Latitude: -90 to 90, where 0 is equator, positive is north
        // Longitude: -180 to 180, where 0 is prime meridian, positive is east
        // Standard spherical coordinate conversion for Three.js Y-up system
        // This matches the Earth texture orientation where:
        // - Prime meridian (0° lng) is at center
        // - Equator (0° lat) is at middle vertically
        // - North pole is at top, south pole at bottom
        const phi = (90 - lat) * (Math.PI / 180); // Colatitude (0 at north pole, PI at south pole)
        const theta = (lng + 180) * (Math.PI / 180); // Longitude (0 to 2PI)
        
        // Three.js uses Y-up coordinate system
        // Standard spherical to Cartesian conversion
        const x = -(radius) * Math.sin(phi) * Math.cos(theta);
        const y = (radius) * Math.cos(phi);
        const z = (radius) * Math.sin(phi) * Math.sin(theta);
        
        return new THREE.Vector3(x, y, z);
    }
    
    // Update 3D globe with data
    function updateGlobe3D(data) {
        if (!globe3D || !globe3D.scene) {
            initGlobe3D();
            setTimeout(() => updateGlobe3D(data), 500);
            return;
        }
        
        const sunFacingOnly = $('#btn-filter-sun-facing-map').hasClass('active');
        
        // Remove existing points
        globe3D.pointObjects.forEach(obj => {
            globe3D.earthGroup.remove(obj);
        });
        globe3D.pointObjects = [];
        
        if (data && data.earthquakes && data.earthquakes.length > 0) {
            // Detect entry/exit pairs
            const entryExitPairs = {};
            
            data.earthquakes.forEach(eq => {
                if (sunFacingOnly && !eq.sun_facing_daylight) return;
                
                const magnitude = eq.magnitude || 0;
                const eqId = eq.id || eq.usgs_event_id;
                const pairInfo = entryExitPairs[eqId];
                
                // Determine color based on magnitude and type
                let color = 0x4cc9f0; // Default blue
                if (pairInfo) {
                    if (pairInfo.type === 'entry') {
                        color = 0x0066ff; // Blue for entry
                    } else {
                        color = 0x00ccff; // Cyan for exit
                    }
                } else if (magnitude >= 6) {
                    color = 0xff0000; // Red
                } else if (magnitude >= 5) {
                    color = 0xff8800; // Orange
                } else if (magnitude >= 4) {
                    color = 0xffdd00; // Yellow
                }
                
                // Get depth for shadow visualization
                const depth = parseFloat(eq.depth) || 0;
                
                // Position on globe (relative to earthGroup so it rotates with the earth)
                // Parse lat/lng as floats (they come from DB as strings)
                const lat = parseFloat(eq.latitude || eq.lat || 0);
                const lng = parseFloat(eq.longitude || eq.lng || 0);
                const position = latLngToVector3(lat, lng);
                
                // Base size based on magnitude (will be scaled by camera distance)
                // Make indicators very small for better cluster visibility: Magnitude 3-4: 0.001-0.0015, 4-5: 0.0015-0.002, 5-6: 0.002-0.003, 6+: 0.003-0.0045
                // Still maintains relative sizing - bigger magnitudes = bigger points
                const baseSize = Math.max(0.001, Math.min(0.0045, 0.0005 + magnitude * 0.000625));
                
                // Shadow size based on depth (deeper = larger shadow) - make much smaller proportionally
                // Depth 0-10km: no shadow, 10-50km: 0.0005-0.002, 50-100km: 0.002-0.004, 100km+: 0.004-0.006
                const shadowSize = depth > 10 ? Math.max(0.0005, Math.min(0.006, (depth - 10) * 0.00005)) : 0;
                
                // Create shadow sphere if depth > 10km (behind the main point)
                if (shadowSize > 0) {
                    const shadowGeometry = new THREE.SphereGeometry(baseSize + shadowSize, 16, 16);
                    const shadowMaterial = new THREE.MeshBasicMaterial({ 
                        color: 0x000000, 
                        transparent: true, 
                        opacity: 0.1 // Reduced opacity for less visual clutter in clusters
                    });
                    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
                    shadow.position.copy(position);
                    shadow.userData.isShadow = true;
                    globe3D.earthGroup.add(shadow);
                    globe3D.pointObjects.push(shadow);
                }
                
                // Create main point with base size
                const geometry = new THREE.SphereGeometry(baseSize, 16, 16);
                const material = new THREE.MeshBasicMaterial({ color: color });
                const point = new THREE.Mesh(geometry, material);
                point.position.copy(position);
                
                // Store base size for scaling (before assigning other userData)
                point.userData.baseSize = baseSize;
                
                // Store data for click handling (preserve baseSize)
                point.userData.magnitude = magnitude;
                point.userData.place = eq.place || 'Unknown';
                point.userData.time = eq.event_time;
                point.userData.depth = eq.depth;
                point.userData.pairInfo = pairInfo;
                point.userData.lat = lat;
                point.userData.lng = lng;
                point.userData.eqId = eqId;
                point.userData.eqData = eq; // Store full earthquake data for modal
                
                // Add to earthGroup so it rotates with the earth
                globe3D.earthGroup.add(point);
                globe3D.pointObjects.push(point);
            });
            
            // Add prediction point if available
            const fixedPredictionLocation = window.fixedPredictionLocation;
            const predictedImpactTime = window.predictedImpactTime;
            
            if (fixedPredictionLocation && predictedImpactTime) {
                const now = new Date();
                const diff = predictedImpactTime.getTime() - now.getTime();
                
                if (diff > 0) {
                    const baseSize = 0.015; // Base size for predicted point
                    const geometry = new THREE.SphereGeometry(baseSize, 16, 16);
                    const material = new THREE.MeshBasicMaterial({ color: 0xff00ff });
                    const point = new THREE.Mesh(geometry, material);
                    
                    // Store base size for scaling
                    point.userData.baseSize = baseSize;
                    
                    const position = latLngToVector3(fixedPredictionLocation.latitude, fixedPredictionLocation.longitude);
                    point.position.copy(position);
                    
                    point.userData.magnitude = 'PREDICTED';
                    point.userData.place = 'Next Impact Prediction';
                    point.userData.time = predictedImpactTime.toISOString();
                    point.userData.lat = fixedPredictionLocation.latitude;
                    point.userData.lng = fixedPredictionLocation.longitude;
                    
                    // Add to earthGroup so it rotates with the earth
                    globe3D.earthGroup.add(point);
                    globe3D.pointObjects.push(point);
                }
            }
        }
        
        // Add click handler to renderer
        if (globe3D.renderer && !globe3D.clickHandlerAdded) {
            const raycaster = new THREE.Raycaster();
            const mouse = new THREE.Vector2();
            
            globe3D.renderer.domElement.addEventListener('click', (event) => {
                const rect = globe3D.renderer.domElement.getBoundingClientRect();
                mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
                mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
                
                raycaster.setFromCamera(mouse, globe3D.camera);
                
                // Check for point intersections first (earthquake markers)
                // Filter out shadows - only check actual earthquake points
                const actualPoints = globe3D.pointObjects.filter(p => !p.userData.isShadow);
                
                // For clustered points, check intersections with a small threshold
                // This helps when points are overlapping
                const pointIntersects = raycaster.intersectObjects(actualPoints, false);
                
                // If no direct hit but we have points nearby, try to find the closest one
                let closestPoint = null;
                if (pointIntersects.length === 0 && actualPoints.length > 0) {
                    // Find the closest point to the ray
                    let minDistance = Infinity;
                    const ray = raycaster.ray;
                    actualPoints.forEach(point => {
                        const distance = ray.distanceToPoint(point.position);
                        // Use a threshold based on the point's size (scaled by camera distance)
                        const cameraDistance = globe3D.camera.position.length();
                        const scaleFactor = Math.max(0.3, Math.min(1.5, 2.5 / cameraDistance));
                        const pointSize = (point.userData.baseSize || 0.002) * scaleFactor;
                        const threshold = pointSize * 3; // Allow clicking within 3x the point size
                        
                        if (distance < threshold && distance < minDistance) {
                            minDistance = distance;
                            closestPoint = point;
                        }
                    });
                }
                
                // Use direct intersection or closest point if available
                const clickedPoint = pointIntersects.length > 0 ? pointIntersects[0].object : closestPoint;
                
                if (clickedPoint) {
                    const pointData = clickedPoint.userData;
                    console.log('Clicked on earthquake point:', pointData);
                    if (pointData && pointData.magnitude && !pointData.isShadow) {
                        showEarthquakeNotification(pointData);
                    } else {
                        console.warn('Point data missing magnitude or is shadow:', pointData);
                    }
                } else {
                    // Also check if clicking on the earth itself (for debugging)
                    const earthIntersects = raycaster.intersectObject(globe3D.earth, false);
                    if (earthIntersects.length > 0) {
                        console.log('Clicked on earth at:', earthIntersects[0].point);
                    } else {
                        console.log('No intersection found. Mouse:', mouse, 'Point objects:', globe3D.pointObjects.length);
                    }
                }
            });
            
            globe3D.clickHandlerAdded = true;
        }
    }
    
    // Show custom notification panel for earthquake details
    function showEarthquakeNotification(pointData) {
        console.log('showEarthquakeNotification called with:', pointData);
        
        // Check if jQuery is available
        if (typeof $ === 'undefined') {
            console.error('jQuery not available for notification');
            alert(`Magnitude ${pointData.magnitude}\nLocation: ${pointData.place || 'Unknown'}\nCoordinates: ${pointData.lat}, ${pointData.lng}`);
            return;
        }
        
        // Remove existing notification if any
        $('#globe-earthquake-notification').remove();
        
        const formatLocation = window.formatLocation || function(lat, lon) {
            const latDir = lat >= 0 ? 'N' : 'S';
            const lonDir = lon >= 0 ? 'E' : 'W';
            return `${Math.abs(lat).toFixed(2)}°${latDir}, ${Math.abs(lon).toFixed(2)}°${lonDir}`;
        };
        
        // Get earthquake ID if available
        const eqId = pointData.eqId || pointData.id;
        const isPredicted = pointData.magnitude === 'PREDICTED';
        const eqData = pointData.eqData;
        
        // Build notification HTML
        let html = `
            <div id="globe-earthquake-notification" class="globe-earthquake-notification">
                <div class="globe-notification-header">
                    <h6 class="mb-0">
                        <i class="fas fa-globe"></i> 
                        ${isPredicted ? 'Predicted Earthquake' : `Magnitude ${pointData.magnitude}`}
                    </h6>
                    <button type="button" class="btn-close btn-close-sm" aria-label="Close"></button>
                </div>
                <div class="globe-notification-body">
                    <div class="mb-2">
                        <strong>Location:</strong> 
                        ${eqData && typeof window.openEventDetailsModal === 'function' ? 
                            `<a href="#" class="earthquake-link" style="color: var(--primary-color); text-decoration: underline; cursor: pointer;">${pointData.place || 'Unknown'}</a>` :
                            pointData.place || 'Unknown'
                        }
                    </div>
                    ${pointData.time ? `
                        <div class="mb-2">
                            <strong>Time:</strong> ${new Date(pointData.time).toLocaleString()}
                        </div>
                    ` : ''}
                    ${pointData.depth != null ? `
                        <div class="mb-2">
                            <strong>Depth:</strong> ${parseFloat(pointData.depth).toFixed(1)} km
                        </div>
                    ` : ''}
                    <div class="mb-2">
                        <strong>Coordinates:</strong> <small>${formatLocation(parseFloat(pointData.lat), parseFloat(pointData.lng))}</small>
                    </div>
                    ${pointData.pairInfo ? `
                        <div class="mb-2">
                            ${pointData.pairInfo.type === 'entry' ? 
                                '<span class="badge bg-primary">ENTRY POINT</span>' : 
                                '<span class="badge bg-info">EXIT POINT</span>'
                            }
                        </div>
                    ` : ''}
                </div>
            </div>
        `;
        
        // Append to body
        try {
            $('body').append(html);
            console.log('Notification HTML appended to body');
        } catch (e) {
            console.error('Error appending notification:', e);
            return;
        }
        
        // Add click handlers
        $('#globe-earthquake-notification .btn-close').on('click', function() {
            $('#globe-earthquake-notification').fadeOut(200, function() {
                $(this).remove();
            });
        });
        
        // Click handler for earthquake link
        $('#globe-earthquake-notification .earthquake-link').on('click', function(e) {
            e.preventDefault();
            
            if (eqData && typeof window.openEventDetailsModal === 'function') {
                window.openEventDetailsModal(eqData);
                $('#globe-earthquake-notification').fadeOut(200, function() {
                    $(this).remove();
                });
            }
        });
        
        // Auto-hide after 10 seconds
        setTimeout(() => {
            const $notif = $('#globe-earthquake-notification');
            if ($notif.length) {
                $notif.fadeOut(200, function() {
                    $(this).remove();
                });
            }
        }, 10000);
        
        // Show with animation
        const $notif = $('#globe-earthquake-notification');
        if ($notif.length) {
            $notif.hide().fadeIn(200);
            console.log('Notification should now be visible');
        } else {
            console.error('Notification element not found after append');
        }
    }
    
    // Initialize Globe.gl alternative globe
    function initGlobe2() {
        const container = document.getElementById('map-globe2');
        if (!container) {
            console.error('Globe2 container not found');
            return;
        }
        
        if (typeof Globe === 'undefined') {
            console.error('Globe.gl library not loaded');
            return;
        }
        
        container.innerHTML = '';
        container.style.display = 'block';
        container.style.visibility = 'visible';
        container.style.position = 'relative';
        container.style.width = '100%';
        container.style.height = '100%';
        container.style.minHeight = '600px';
        container.style.margin = '0';
        container.style.padding = '0';
        container.style.boxSizing = 'border-box';
        container.style.overflow = 'hidden';
        container.style.backgroundColor = '#000';
        
        // Force reflow
        container.offsetHeight;
        
        // Get actual container dimensions
        let width = container.offsetWidth || container.clientWidth;
        let height = container.offsetHeight || container.clientHeight;
        
        if (!width || width === 0) {
            const computedStyle = window.getComputedStyle(container);
            width = parseFloat(computedStyle.width) || 800;
        }
        if (!height || height === 0) {
            const computedStyle = window.getComputedStyle(container);
            height = parseFloat(computedStyle.height) || parseFloat(computedStyle.minHeight) || 600;
        }
        
        if (height < 100) height = 600;
        if (width < 100) width = 800;
        
        console.log('Initializing Globe.gl with dimensions:', { width, height, containerHeight: container.offsetHeight });
        
        try {
            // Globe.gl API: Create globe, call it with container, then configure
            // Pattern: Globe()(container).config().config()...
            globe2 = Globe()(container)
                .globeImageUrl('https://unpkg.com/three-globe@2.45.0/example/img/earth-blue-marble.jpg')
                .width(width)
                .height(height)
                .backgroundColor('rgba(0,0,0,1)')
                .showAtmosphere(true)
                .atmosphereColor('#ffffff')
                .atmosphereAltitude(0.15)
                .pointOfView({ lat: 0, lng: 0, altitude: 2.5 })
                .enablePointerInteraction(true);
            
            console.log('Globe.gl initialized and appended to container');
            
            // Verify the globe was created and check for canvas
            setTimeout(() => {
                const canvas = container.querySelector('canvas');
                if (canvas) {
                    // Force canvas to match container dimensions exactly
                    canvas.width = width;
                    canvas.height = height;
                    canvas.style.width = width + 'px';
                    canvas.style.height = height + 'px';
                    canvas.style.display = 'block';
                    canvas.style.visibility = 'visible';
                    canvas.style.position = 'absolute';
                    canvas.style.top = '0';
                    canvas.style.left = '0';
                    canvas.style.margin = '0';
                    canvas.style.padding = '0';
                    canvas.style.boxSizing = 'border-box';
                    
                    console.log('Globe.gl canvas found and sized:', {
                        requestedWidth: width,
                        requestedHeight: height,
                        canvasWidth: canvas.width,
                        canvasHeight: canvas.height,
                        styleWidth: canvas.style.width,
                        styleHeight: canvas.style.height,
                        containerWidth: container.offsetWidth,
                        containerHeight: container.offsetHeight,
                        display: window.getComputedStyle(canvas).display,
                        visibility: window.getComputedStyle(canvas).visibility
                    });
                } else {
                    console.warn('No canvas found in Globe.gl container. Container children:', container.children.length);
                    // Try to find canvas anywhere in the document
                    const allCanvases = document.querySelectorAll('canvas');
                    console.log('Total canvases in document:', allCanvases.length);
                    if (allCanvases.length > 0) {
                        console.log('Found canvases:', Array.from(allCanvases).map(c => ({
                            id: c.id,
                            parent: c.parentElement ? c.parentElement.id : 'none',
                            width: c.width,
                            height: c.height,
                            styleWidth: c.style.width,
                            styleHeight: c.style.height
                        })));
                    }
                }
            }, 200);
            
            // Handle resize - ensure canvas matches container exactly
            const handleResize = () => {
                let newWidth = container.offsetWidth || container.clientWidth;
                let newHeight = container.offsetHeight || container.clientHeight;
                
                if (!newWidth || newWidth === 0) {
                    const computedStyle = window.getComputedStyle(container);
                    newWidth = parseFloat(computedStyle.width) || 800;
                }
                if (!newHeight || newHeight === 0) {
                    const computedStyle = window.getComputedStyle(container);
                    newHeight = parseFloat(computedStyle.height) || parseFloat(computedStyle.minHeight) || 600;
                }
                
                if (newWidth < 100) newWidth = 800;
                if (newHeight < 100) newHeight = 600;
                
                if (newWidth > 0 && newHeight > 0 && globe2) {
                    try {
                        // Set Globe.gl dimensions
                        globe2.width(newWidth);
                        globe2.height(newHeight);
                        
                        // Also ensure the canvas element itself matches
                        const canvas = container.querySelector('canvas');
                        if (canvas) {
                            canvas.width = newWidth;
                            canvas.height = newHeight;
                            canvas.style.width = newWidth + 'px';
                            canvas.style.height = newHeight + 'px';
                        }
                        
                        console.log('Globe.gl resized to:', { 
                            width: newWidth, 
                            height: newHeight, 
                            containerHeight: container.offsetHeight,
                            containerWidth: container.offsetWidth,
                            canvasWidth: canvas ? canvas.width : 'no canvas',
                            canvasHeight: canvas ? canvas.height : 'no canvas'
                        });
                    } catch (e) {
                        console.warn('Error resizing Globe.gl:', e);
                    }
                }
            };
            
            window.addEventListener('resize', handleResize);
            setTimeout(handleResize, 100);
            setTimeout(handleResize, 500);
            
            console.log('✅ Globe.gl initialized successfully');
        } catch (error) {
            console.error('Error initializing Globe.gl:', error);
        }
    }
    
    // Update Globe.gl with data
    function updateGlobe2(data) {
        if (!globe2) {
            initGlobe2();
            setTimeout(() => updateGlobe2(data), 500);
            return;
        }
        
        const sunFacingOnly = $('#btn-filter-sun-facing-map').hasClass('active');
        
        const pointsData = [];
        
        if (data && data.earthquakes && data.earthquakes.length > 0) {
            data.earthquakes.forEach(eq => {
                if (sunFacingOnly && !eq.sun_facing_daylight) return;
                
                const magnitude = parseFloat(eq.magnitude) || 0;
                const depth = parseFloat(eq.depth) || 0;
                const lat = parseFloat(eq.latitude || eq.lat || 0);
                const lng = parseFloat(eq.longitude || eq.lng || 0);
                
                // Determine color based on magnitude
                let color = '#4cc9f0'; // Default blue
                if (magnitude >= 6) {
                    color = '#ff0000'; // Red
                } else if (magnitude >= 5) {
                    color = '#ff8800'; // Orange
                } else if (magnitude >= 4) {
                    color = '#ffdd00'; // Yellow
                }
                
                // Size based on magnitude
                const size = Math.max(0.5, Math.min(3, magnitude * 0.4));
                
                pointsData.push({
                    lat: lat,
                    lng: lng,
                    size: size,
                    color: color,
                    magnitude: magnitude,
                    place: eq.place || 'Unknown',
                    time: eq.event_time,
                    depth: depth,
                    eqId: eq.id || eq.usgs_event_id,
                    eqData: eq
                });
            });
        }
        
        // Add prediction point if available
        const fixedPredictionLocation = window.fixedPredictionLocation;
        const predictedImpactTime = window.predictedImpactTime;
        
        if (fixedPredictionLocation && predictedImpactTime) {
            const now = new Date();
            const diff = predictedImpactTime.getTime() - now.getTime();
            
            if (diff > 0) {
                pointsData.push({
                    lat: fixedPredictionLocation.latitude,
                    lng: fixedPredictionLocation.longitude,
                    size: 2,
                    color: '#ff00ff',
                    magnitude: 'PREDICTED',
                    place: 'Next Impact Prediction',
                    time: predictedImpactTime.toISOString()
                });
            }
        }
        
        // Update globe with data
        globe2.pointsData(pointsData);
        globe2.pointColor('color');
        globe2.pointRadius('size');
        globe2.pointLabel(d => `
            <div style="text-align: center; background: rgba(0,0,0,0.8); color: white; padding: 8px; border-radius: 4px;">
                <strong>${d.magnitude === 'PREDICTED' ? 'Predicted Earthquake' : 'Magnitude ' + d.magnitude}</strong><br>
                ${d.place || 'Unknown'}<br>
                ${d.time ? new Date(d.time).toLocaleString() : ''}
            </div>
        `);
        
        globe2.onPointClick(point => {
            if (point && point.magnitude) {
                showEarthquakeNotification(point);
            }
        });
        
        // Force render
        if (globe2.render) {
            globe2.render();
        }
        
        console.log('Globe.gl updated with', pointsData.length, 'points');
    }
    
    // Toggle alternative Globe.gl mode
    window.toggleMapGlobe2 = function() {
        isGlobe2Mode = !isGlobe2Mode;
        is3DMode = false; // Disable Three.js 3D when toggling Globe2
        
        const map2D = document.getElementById('map');
        const map3D = document.getElementById('map-3d');
        const mapGlobe2 = document.getElementById('map-globe2');
        
        if (isGlobe2Mode) {
            // Hide 2D and Three.js 3D, show Globe.gl
            if (map2D) map2D.style.display = 'none';
            if (map3D) map3D.style.display = 'none';
            if (mapGlobe2) {
                mapGlobe2.style.display = 'block';
                mapGlobe2.style.visibility = 'visible';
                mapGlobe2.style.opacity = '1';
                
                // Ensure container is visible and has dimensions
                const container = document.getElementById('map-globe2');
                if (container) {
                    container.style.display = 'block';
                    container.style.visibility = 'visible';
                    container.style.height = '100%';
                    container.style.minHeight = '600px';
                }
                
                if (!globe2) {
                    initGlobe2();
                    setTimeout(() => {
                        if (currentMapData) {
                            updateGlobe2(currentMapData);
                        } else {
                            window.loadMapData(false);
                        }
                    }, 500);
                } else {
                    // Re-initialize if container was cleared
                    const canvas = container ? container.querySelector('canvas') : null;
                    if (!canvas) {
                        console.log('Globe.gl canvas missing, re-initializing...');
                        initGlobe2();
                        setTimeout(() => {
                            if (currentMapData) {
                                updateGlobe2(currentMapData);
                            }
                        }, 500);
                    } else {
                        if (currentMapData) {
                            updateGlobe2(currentMapData);
                        }
                    }
                }
            }
        } else {
            // Show 2D, hide both 3D modes
            if (map2D) map2D.style.display = 'block';
            if (map3D) map3D.style.display = 'none';
            if (mapGlobe2) {
                mapGlobe2.style.display = 'none';
            }
        }
    };
    
    // Toggle between 2D and 3D/globe mode
    window.toggleMap3D = function() {
        is3DMode = !is3DMode;
        isGlobe2Mode = false; // Disable globe2 when toggling 3D
        const $btn = $('#btn-toggle-map-3d');
        const $map2D = $('#map');
        const $map3D = $('#map-3d');
        const $mapGlobe2 = $('#map-globe2');
        
        if (is3DMode) {
            // Switch to 3D globe mode
            $map2D.hide();
            $map3D.show();
            if ($mapGlobe2) $mapGlobe2.hide();
            
            // Wait a bit for the container to be visible and get proper dimensions
            setTimeout(() => {
                const container = document.getElementById('map-3d');
                if (!container) {
                    console.error('3D map container not found');
                    return;
                }
                
                // Initialize globe if not already done
                if (!globe3D) {
                    initGlobe3D();
                }
                
                // Ensure globe is properly sized after container is visible
                if (globe3D && globe3D.renderer) {
                    const width = container.offsetWidth || container.clientWidth || 800;
                    const height = container.offsetHeight || container.clientHeight || 500;
                    
                    if (width > 0 && height > 0) {
                        globe3D.camera.aspect = width / height;
                        globe3D.camera.updateProjectionMatrix();
                        globe3D.renderer.setSize(width, height);
                    }
                    
                    // Update globe with current data after a short delay to ensure it's initialized
                    setTimeout(() => {
                        if (currentMapData) {
                            updateGlobe3D(currentMapData);
                        }
                    }, 200);
                }
            }, 50);
            
            $btn.addClass('active').removeClass('btn-outline-secondary').addClass('btn-success');
            $btn.find('i').removeClass('fa-globe').addClass('fa-map');
            $btn.attr('title', 'Switch to 2D Map View');
        } else {
            // Switch back to 2D mode
            $map3D.hide();
            $map2D.show();
            if ($mapGlobe2) $mapGlobe2.hide();
            
            // Trigger map resize to ensure proper rendering
            if (map) {
                setTimeout(() => {
                    map.invalidateSize();
                }, 100);
            }
            
            $btn.removeClass('active').removeClass('btn-success').addClass('btn-outline-secondary');
            $btn.find('i').removeClass('fa-map').addClass('fa-globe');
            $btn.attr('title', 'Toggle 3D/Globe View');
        }
    };
})();


