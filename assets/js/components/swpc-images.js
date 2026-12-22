/**
 * SWPC Images Component
 * Handles loading and rendering of SWPC images with sidebar, preview, and grid views
 */
(function() {
    'use strict';
    
    // State variables
    let swpcImagesData = null;
    let swpcSelectedImages = new Set();
    let swpcCurrentPreview = null;
    let swpcViewMode = 'preview'; // 'preview' or 'grid'
    let swpcSearchFilter = '';
    const failedImageIds = new Set();
    
    // Main function to load SWPC images
    function loadSwpcImages() {
        $.ajax({
            url: 'api/get_swpc_images.php',
            method: 'GET',
            dataType: 'json',
            cache: false,
            success: function(response) {
                if (response.success && response.categories) {
                    swpcImagesData = response.categories;
                    
                    // Don't auto-select anything - start with nothing checked
                    swpcSelectedImages.clear();
                    
                    // Load saved selections from localStorage
                    const savedSelections = localStorage.getItem('swpc_selected_images');
                    if (savedSelections) {
                        try {
                            const ids = JSON.parse(savedSelections);
                            ids.forEach(function(id) {
                                swpcSelectedImages.add(id);
                            });
                        } catch (e) {
                            console.warn('Failed to load saved SWPC image selections');
                        }
                    }
                    
                    updateSwpcSelectedCount();
                    saveSwpcSelections();
                    renderSwpcImageSidebar(response.categories);
                    renderSwpcImageGrid(); // Render grid (will be empty initially)
                    
                    // If there are selected images and preview is showing, show the first one
                    if (swpcSelectedImages.size > 0 && swpcViewMode === 'preview') {
                        // Find first selected image
                        let firstSelected = null;
                        Object.values(response.categories).forEach(categoryImages => {
                            if (!firstSelected) {
                                firstSelected = categoryImages.find(img => swpcSelectedImages.has(img.id));
                            }
                        });
                        if (firstSelected) {
                            swpcCurrentPreview = firstSelected;
                            renderSwpcImagePreview(firstSelected);
                        }
                    }
                } else {
                    $('#swpc-images-sidebar').html('<div class="text-center text-muted p-3">No images available</div>');
                }
            },
            error: function() {
                $('#swpc-images-sidebar').html('<div class="text-center text-danger p-3">Failed to load images</div>');
                console.warn('Failed to load SWPC images');
            }
        });
    }
    
    // Expose functions to window
    window.loadSwpcImages = loadSwpcImages;
    
    function renderSwpcImageSidebar(categories) {
        const $sidebar = $('#swpc-images-sidebar');
        $sidebar.empty();
        
        if (!categories || Object.keys(categories).length === 0) {
            $sidebar.html('<div class="text-center text-muted p-3">No images available</div>');
            return;
        }
        
        // Sort categories
        const sortedCategories = Object.keys(categories).sort();
        
        sortedCategories.forEach(category => {
            const images = categories[category];
            if (!images || images.length === 0) return;
            
            // Filter by search
            let filteredImages = images;
            if (swpcSearchFilter) {
                filteredImages = images.filter(img => 
                    img.name.toLowerCase().includes(swpcSearchFilter) ||
                    category.toLowerCase().includes(swpcSearchFilter)
                );
            }
            
            if (filteredImages.length === 0) return;
            
            // Check if this category needs hierarchical lazy loading (year > month > day > images)
            const needsHierarchicalLoading = category.toLowerCase().includes('animation') || 
                                        category.toLowerCase().includes('movie') ||
                                            category.toLowerCase().includes('gif') ||
                                            category.toLowerCase() === 'aurora' ||
                                            category.toLowerCase() === 'flares' ||
                                            category.toLowerCase().includes('soho') ||
                                            category.toLowerCase().includes('lasco') ||
                                            filteredImages.length > 100;
            
            // Category header (collapsible)
            const categoryId = 'swpc-category-' + category.replace(/[^a-zA-Z0-9]/g, '-');
            // Use all images in category (not filtered) for select/unselect operations
            const allCategoryImageIds = images.map(img => img.id);
            // Use filtered images for display
            const filteredCategoryImageIds = filteredImages.map(img => img.id);
            // Count selected images in entire category (not just filtered)
            const categorySelectedCount = allCategoryImageIds.filter(id => swpcSelectedImages.has(id)).length;
            
            const $categoryHeader = $('<div>')
                .addClass('mb-2 p-2')
                .css({
                    'background-color': 'var(--bs-secondary-bg)',
                    'border-radius': '4px'
                });
            
            // Category header row (title and collapse icon)
            const $categoryHeaderRow = $('<div>')
                .addClass('d-flex align-items-center justify-content-between mb-1')
                .css('cursor', 'pointer')
                .html(`
                    <strong>${category}</strong>
                    <div class="d-flex align-items-center gap-2">
                        <span class="badge bg-secondary">${filteredImages.length}</span>
                        <span class="badge bg-primary" style="display: ${categorySelectedCount > 0 ? 'inline' : 'none'};" id="category-selected-${categoryId}">${categorySelectedCount} selected</span>
                        <i class="fas fa-chevron-down"></i>
                    </div>
                `);
            
            // Category unselect button (small icon only) - add to header row if items are selected
            if (categorySelectedCount > 0) {
                const $btnUnselectCategory = $('<button>')
                    .addClass('btn btn-sm btn-link text-danger p-0 ms-1')
                    .css({
                        'font-size': '0.7rem',
                        'padding': '0.125rem 0.25rem',
                        'min-width': 'auto',
                        'line-height': '1',
                        'opacity': '0.7'
                    })
                    .attr('title', 'Unselect all in category')
                    .html('<i class="fas fa-times"></i>')
                    .on('click', function(e) {
                        e.stopPropagation();
                        // Unselect all images in the category (not just filtered)
                        allCategoryImageIds.forEach(id => {
                            swpcSelectedImages.delete(id);
                        });
                        updateSwpcSelectedCount();
                        saveSwpcSelections();
                        renderSwpcImageSidebar(swpcImagesData); // Re-render to update checkboxes
                        if (swpcViewMode === 'grid') {
                            renderSwpcImageGrid();
                        }
                    })
                    .hover(
                        function() { $(this).css('opacity', '1'); },
                        function() { $(this).css('opacity', '0.7'); }
                    );
                
                // Add unselect icon to header row (before chevron)
                const $headerRight = $categoryHeaderRow.find('.d-flex.align-items-center');
                $headerRight.find('i.fa-chevron-down, i.fa-chevron-up').before($btnUnselectCategory);
            }
            
            $categoryHeader.append($categoryHeaderRow);
            
            const $categoryBody = $('<div>')
                .addClass('swpc-category-body mb-3')
                .attr('id', categoryId)
                .css('display', 'none'); // Hidden by default - only show when expanded
            
            // Track if category has been populated
            let categoryPopulated = false;
            
            // Pre-process images into hierarchical structure for large categories
            let imagesHierarchy = null;
            if (needsHierarchicalLoading) {
                // Group images by date (year/month/day) - but don't render yet
                const yearGroups = new Map();
                
                filteredImages.forEach(function(image) {
                    let year = 'Unknown';
                    let month = '00';
                    let day = '00';
                    
                    const imageTime = image.last_modified ? new Date(image.last_modified) : 
                                   (image.timestamp ? new Date(image.timestamp) : null);
                    
                    if (imageTime && !isNaN(imageTime.getTime())) {
                        year = String(imageTime.getFullYear());
                        month = String(imageTime.getMonth() + 1).padStart(2, '0');
                        day = String(imageTime.getDate()).padStart(2, '0');
                    } else {
                        // Try to extract date from name (e.g., 20250912_233438)
                        const dateMatch = image.name.match(/(\d{4})(\d{2})(\d{2})/);
                        if (dateMatch) {
                            year = dateMatch[1];
                            month = dateMatch[2];
                            day = dateMatch[3];
                        }
                    }
                    
                    if (!yearGroups.has(year)) {
                        yearGroups.set(year, new Map());
                    }
                    const monthMap = yearGroups.get(year);
                    if (!monthMap.has(month)) {
                        monthMap.set(month, new Map());
                    }
                    const dayMap = monthMap.get(month);
                    if (!dayMap.has(day)) {
                        dayMap.set(day, []);
                    }
                    dayMap.get(day).push(image);
                });
                
                imagesHierarchy = yearGroups;
            }
            
            // Function to populate category items (lazy loading)
            function populateCategory() {
                if (categoryPopulated) return; // Already populated
                categoryPopulated = true;
                
                // Clear any loading indicator
                $categoryBody.empty();
                
                // For animations category with hierarchy, only render year headers initially
                if (imagesHierarchy) {
                    const sortedYears = Array.from(imagesHierarchy.keys()).sort((a, b) => {
                        if (a === 'Unknown') return 1;
                        if (b === 'Unknown') return -1;
                        return b.localeCompare(a); // Newest first
                    });
                    
                    sortedYears.forEach(year => {
                        const monthMap = imagesHierarchy.get(year);
                        // Count total images in this year
                        let yearImageCount = 0;
                        monthMap.forEach(dayMap => {
                            dayMap.forEach(images => {
                                yearImageCount += images.length;
                            });
                        });
                        
                        const $yearGroup = $('<div>').addClass('mb-2');
                        const $yearHeader = $('<div>')
                            .addClass('d-flex align-items-center justify-content-between p-1 mb-1')
                            .css({
                                'cursor': 'pointer',
                                'background-color': 'rgba(0,0,0,0.05)',
                                'border-radius': '3px',
                                'font-weight': 'bold',
                                'font-size': '0.9rem'
                            })
                            .html(`
                                <span>${year} <small class="text-muted">(${yearImageCount} items)</small></span>
                                <i class="fas fa-chevron-down fa-xs"></i>
                            `);
                        
                        const $yearBody = $('<div>')
                            .addClass('ms-2')
                            .css('display', 'none'); // Hidden by default
                        
                        let yearPopulated = false;
                        
                        // Function to populate year (show months)
                        function populateYear() {
                            if (yearPopulated) return;
                            yearPopulated = true;
                            
                            $yearBody.empty();
                            
                            const monthMap = imagesHierarchy.get(year);
                            const sortedMonths = Array.from(monthMap.keys()).sort((a, b) => b.localeCompare(a));
                            
                            sortedMonths.forEach(month => {
                                const monthNames = ['', 'January', 'February', 'March', 'April', 'May', 'June', 
                                                 'July', 'August', 'September', 'October', 'November', 'December'];
                                const monthNum = parseInt(month);
                                const monthName = monthNames[monthNum] || month;
                                
                                const dayMap = monthMap.get(month);
                                // Count total images in this month
                                let monthImageCount = 0;
                                dayMap.forEach(images => {
                                    monthImageCount += images.length;
                                });
                                
                                const $monthGroup = $('<div>').addClass('mb-1');
                                const $monthHeader = $('<div>')
                                    .addClass('d-flex align-items-center justify-content-between p-1 mb-1')
                                    .css({
                                        'cursor': 'pointer',
                                        'background-color': 'rgba(0,0,0,0.03)',
                                        'border-radius': '3px',
                                        'font-size': '0.85rem'
                                    })
                                    .html(`
                                        <span>${monthName} <small class="text-muted">(${monthImageCount} items)</small></span>
                                        <i class="fas fa-chevron-down fa-xs"></i>
                                    `);
                                
                                const $monthBody = $('<div>')
                                    .addClass('ms-2')
                                    .css('display', 'none'); // Hidden by default
                                
                                let monthPopulated = false;
                                
                                // Function to populate month (show days)
                                function populateMonth() {
                                    if (monthPopulated) return;
                                    monthPopulated = true;
                                    
                                    $monthBody.empty();
                                    
                                    const dayMap = monthMap.get(month);
                                    const sortedDays = Array.from(dayMap.keys()).sort((a, b) => b.localeCompare(a));
                                    
                                    sortedDays.forEach(day => {
                                        const images = dayMap.get(day);
                                        const $dayGroup = $('<div>').addClass('mb-1');
                                        const $dayHeader = $('<div>')
                                            .addClass('d-flex align-items-center justify-content-between p-1 mb-1')
                                            .css({
                                                'cursor': 'pointer',
                                                'font-size': '0.8rem',
                                                'color': 'var(--text-muted)'
                                            })
                                            .html(`
                                                <span>Day ${day} (${images.length} items)</span>
                                                <i class="fas fa-chevron-down fa-xs"></i>
                                            `);
                                        
                                        const $dayBody = $('<div>')
                                            .addClass('ms-2')
                                            .css('display', 'none'); // Hidden by default
                                        
                                        let dayPopulated = false;
                                        
                                        // Function to populate day (show images)
                                        function populateDay() {
                                            if (dayPopulated) return;
                                            dayPopulated = true;
                                            
                                            $dayBody.empty();
                                            
                                            // Render images for this day
                                            images.forEach(image => {
                                                renderSwpcImageItem(image, $dayBody);
                                            });
                                        }
                                        
                                        $dayHeader.on('click', function(e) {
                                            e.stopPropagation();
                                            const $icon = $(this).find('.fa-chevron-down, .fa-chevron-up');
                                            const isExpanding = $dayBody.is(':hidden');
                                            
                                            if (isExpanding && !dayPopulated) {
                                                // Show loading indicator
                                                $dayBody.html('<div class="text-center text-muted p-2 small"><i class="fas fa-spinner fa-spin"></i> Loading...</div>');
                                                $dayBody.slideDown(150);
                                                $icon.toggleClass('fa-chevron-down fa-chevron-up');
                                                
                                                // Populate after a small delay
                                                setTimeout(function() {
                                                    populateDay();
                                                }, 50);
                                            } else {
                                                $dayBody.slideToggle(150);
                                                $icon.toggleClass('fa-chevron-down fa-chevron-up');
                                            }
                                        });
                                        
                                        $dayGroup.append($dayHeader).append($dayBody);
                                        $monthBody.append($dayGroup);
                                    });
                                }
                                
                                $monthHeader.on('click', function(e) {
                                    e.stopPropagation();
                                    const $icon = $(this).find('.fa-chevron-down, .fa-chevron-up');
                                    const isExpanding = $monthBody.is(':hidden');
                                    
                                    if (isExpanding && !monthPopulated) {
                                        // Show loading indicator
                                        $monthBody.html('<div class="text-center text-muted p-2 small"><i class="fas fa-spinner fa-spin"></i> Loading...</div>');
                                        $monthBody.slideDown(150);
                                        $icon.toggleClass('fa-chevron-down fa-chevron-up');
                                        
                                        // Populate after a small delay
                                        setTimeout(function() {
                                            populateMonth();
                                        }, 50);
                                    } else {
                                        $monthBody.slideToggle(150);
                                        $icon.toggleClass('fa-chevron-down fa-chevron-up');
                                    }
                                });
                                
                                $monthGroup.append($monthHeader).append($monthBody);
                                $yearBody.append($monthGroup);
                            });
                        }
                        
                        $yearHeader.on('click', function(e) {
                            e.stopPropagation();
                            const $icon = $(this).find('.fa-chevron-down, .fa-chevron-up');
                            const isExpanding = $yearBody.is(':hidden');
                            
                            if (isExpanding && !yearPopulated) {
                                // Show loading indicator
                                $yearBody.html('<div class="text-center text-muted p-2 small"><i class="fas fa-spinner fa-spin"></i> Loading...</div>');
                                $yearBody.slideDown(150);
                                $icon.toggleClass('fa-chevron-down fa-chevron-up');
                                
                                // Populate after a small delay
                                setTimeout(function() {
                                    populateYear();
                                }, 50);
                            } else {
                                $yearBody.slideToggle(150);
                                $icon.toggleClass('fa-chevron-down fa-chevron-up');
                            }
                        });
                        
                        $yearGroup.append($yearHeader).append($yearBody);
                        $categoryBody.append($yearGroup);
                    });
                } else {
                    // Regular flat list for smaller categories
                    filteredImages.forEach(image => {
                        renderSwpcImageItem(image, $categoryBody);
                    });
                }
            }
            
            // Toggle collapse - populate on first expand
            $categoryHeaderRow.on('click', function(e) {
                // Don't toggle if clicking the unselect button
                if ($(e.target).closest('.btn-link.text-danger').length > 0) {
                    return;
                }
                const $icon = $(this).find('.fa-chevron-down, .fa-chevron-up');
                const isExpanding = $categoryBody.is(':hidden');
                
                // If expanding for the first time, populate the category
                if (isExpanding && !categoryPopulated) {
                    // Show loading indicator
                    $categoryBody.html('<div class="text-center text-muted p-3"><i class="fas fa-spinner fa-spin"></i> Loading...</div>');
                    $categoryBody.slideDown(200);
                    $icon.toggleClass('fa-chevron-down fa-chevron-up');
                    
                    // Populate after a small delay to allow animation
                    setTimeout(function() {
                        populateCategory();
                    }, 100);
                } else {
                    // Just toggle visibility
                    $categoryBody.slideToggle(200);
                    $icon.toggleClass('fa-chevron-down fa-chevron-up');
                }
            });
            
            $sidebar.append($categoryHeader).append($categoryBody);
        });
        
        // Don't expand any category by default - all collapsed
    }
    
    function renderSwpcImageItem(image, $container) {
        const isSelected = swpcSelectedImages.has(image.id);
        const $item = $('<div>')
            .addClass('d-flex align-items-start mb-1 p-2')
            .css({
                'cursor': 'pointer',
                'border-radius': '4px',
                'transition': 'background-color 0.2s'
            })
            .hover(
                function() { $(this).css('background-color', 'var(--bs-secondary-bg)'); },
                function() { $(this).css('background-color', 'transparent'); }
            );
        
        const $checkbox = $('<input>')
            .attr('type', 'checkbox')
            .addClass('form-check-input me-2 mt-1')
            .css('flex-shrink', '0')
            .prop('checked', isSelected)
            .on('change', function(e) {
                e.stopPropagation();
                const wasChecked = $(this).prop('checked');
                if (wasChecked) {
                    swpcSelectedImages.add(image.id);
                    // If preview is showing, immediately load this image
                    if (swpcViewMode === 'preview') {
                        swpcCurrentPreview = image;
                        renderSwpcImagePreview(image);
                    }
                } else {
                    swpcSelectedImages.delete(image.id);
                    // If this was the current preview and it's being unchecked, clear preview
                    if (swpcCurrentPreview && swpcCurrentPreview.id === image.id && swpcViewMode === 'preview') {
                        // Show placeholder or first selected image
                        const selectedIds = Array.from(swpcSelectedImages);
                        if (selectedIds.length > 0 && swpcImagesData) {
                            // Find first selected image
                            let firstSelected = null;
                            Object.values(swpcImagesData).forEach(categoryImages => {
                                if (!firstSelected) {
                                    firstSelected = categoryImages.find(img => swpcSelectedImages.has(img.id));
                                }
                            });
                            if (firstSelected) {
                                swpcCurrentPreview = firstSelected;
                                renderSwpcImagePreview(firstSelected);
                            } else {
                                swpcCurrentPreview = null;
                                $('#swpc-images-preview').html('<div class="text-center text-muted p-5"><i class="fas fa-image fa-3x mb-3"></i><p>Select an image from the sidebar to preview</p></div>');
                            }
                        } else {
                            swpcCurrentPreview = null;
                            $('#swpc-images-preview').html('<div class="text-center text-muted p-5"><i class="fas fa-image fa-3x mb-3"></i><p>Select an image from the sidebar to preview</p></div>');
                        }
                    }
                }
                updateSwpcSelectedCount();
                saveSwpcSelections();
                
                // Update category selected count badge
                updateCategorySelectedBadge();
                
                // Always update grid, regardless of view mode (keeps it in sync)
                renderSwpcImageGrid();
            });
        
        // Create label with image name and timestamp
        const $labelContainer = $('<div>')
            .addClass('flex-grow-1')
            .css('cursor', 'pointer')
            .css('min-width', '0'); // Allow text truncation
        
        // Image name
        const $name = $('<div>')
            .addClass('text-truncate')
            .css('font-size', '0.875rem')
            .text(image.name || 'Unnamed Image');
        $labelContainer.append($name);
        
        // Timestamp from source
        let timestampText = '';
        if (image.timestamp) {
            try {
                const date = new Date(image.timestamp);
                if (!isNaN(date.getTime())) {
                    timestampText = date.toLocaleString();
                }
            } catch (e) {
                timestampText = image.timestamp;
            }
        } else if (image.last_modified) {
            try {
                const date = new Date(image.last_modified);
                if (!isNaN(date.getTime())) {
                    timestampText = date.toLocaleString();
                }
            } catch (e) {
                timestampText = image.last_modified;
            }
        }
        
        if (timestampText) {
            const $timestamp = $('<div>')
                .addClass('text-muted small text-truncate')
                .css('font-size', '0.75rem')
                .css('margin-top', '0.125rem')
                .text(timestampText);
            $labelContainer.append($timestamp);
        }
        
        $labelContainer.on('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            $checkbox.prop('checked', !$checkbox.prop('checked')).trigger('change');
        });
        
        $item.append($checkbox).append($labelContainer);
        
        // Click to preview (but not on checkbox or label)
        $item.on('click', function(e) {
            if (e.target.type !== 'checkbox' && !$(e.target).closest('.form-check-input, label').length) {
                swpcCurrentPreview = image;
                renderSwpcImagePreview(image);
                if (swpcViewMode === 'grid') {
                    $('#btn-swpc-view-preview').click();
                }
            }
        });
        
        $container.append($item);
    }
    
    function updateCategorySelectedBadge() {
        // Update selected count badges for all categories
        if (!swpcImagesData) return;
        
        Object.keys(swpcImagesData).forEach(category => {
            const images = swpcImagesData[category];
            if (!images || images.length === 0) return;
            
            const categoryImageIds = images.map(img => img.id);
            const categorySelectedCount = categoryImageIds.filter(id => swpcSelectedImages.has(id)).length;
            
            const categoryId = 'swpc-category-' + category.replace(/[^a-zA-Z0-9]/g, '-');
            const $badge = $('#category-selected-' + categoryId);
            
            if (categorySelectedCount > 0) {
                $badge.text(categorySelectedCount + ' selected').show();
                // Show unselect icon if it doesn't exist
                if ($badge.closest('.d-flex').find('.btn-link.text-danger').length === 0) {
                    const $btnUnselectCategory = $('<button>')
                        .addClass('btn btn-sm btn-link text-danger p-0 ms-2')
                        .css({
                            'font-size': '0.75rem',
                            'padding': '0.125rem 0.25rem',
                            'min-width': 'auto',
                            'line-height': '1'
                        })
                        .attr('title', 'Unselect all in category')
                        .html('<i class="fas fa-times"></i>')
                        .on('click', function(e) {
                            e.stopPropagation();
                            categoryImageIds.forEach(id => {
                                swpcSelectedImages.delete(id);
                            });
                            updateSwpcSelectedCount();
                            saveSwpcSelections();
                            renderSwpcImageSidebar(swpcImagesData);
                            if (swpcViewMode === 'grid') {
                                renderSwpcImageGrid();
                            }
                        });
                    $badge.after($btnUnselectCategory);
                }
            } else {
                $badge.hide();
                // Remove unselect icon
                $badge.closest('.d-flex').find('.btn-link.text-danger').remove();
            }
        });
    }
    
    function handleImageLoadError(imageId, imageUrl) {
        // Track failed images
        failedImageIds.add(imageId);
        
        // Remove from selection if it was selected
        if (swpcSelectedImages.has(imageId)) {
            swpcSelectedImages.delete(imageId);
            updateSwpcSelectedCount();
            saveSwpcSelections();
        }
        
        // Optionally report to server for database cleanup (async, non-blocking)
        // This could be implemented later to mark images as inaccessible in the database
        // For now, we just track them client-side and remove from display
    }
    
    function renderSwpcImagePreview(image) {
        const $preview = $('#swpc-images-preview');
        const imageUrl = image.display_url || image.local_path || image.url;
        
        $preview.empty();
        
        const $container = $('<div>').addClass('text-center');
        
        // Image title
        const $title = $('<h5>').addClass('mb-3').text(image.name);
        $container.append($title);
        
        // Image info
        const $info = $('<div>').addClass('text-muted small mb-3');
        const infoParts = [];
        if (image.category) infoParts.push(`Category: ${image.category}`);
        if (image.last_modified) {
            const date = new Date(image.last_modified);
            infoParts.push(`Updated: ${date.toLocaleString()}`);
        }
        if (image.size) {
            const sizeKB = (image.size / 1024).toFixed(1);
            infoParts.push(`Size: ${sizeKB} KB`);
        }
        if (image.cached) infoParts.push('âœ“ Cached');
        $info.html(infoParts.join(' | '));
        $container.append($info);
        
        // Image element
        const $img = $('<img>')
            .attr('src', imageUrl)
            .addClass('img-fluid')
            .css({
                'max-width': '100%',
                'max-height': '600px',
                'border-radius': '4px',
                'cursor': 'pointer',
                'box-shadow': '0 2px 8px rgba(0,0,0,0.2)'
            })
            .on('click', function() {
                openImageViewerWithGallery(imageUrl, image.name, []);
            })
            .on('error', function() {
                // Image failed to load in preview - remove from selection and show next available
                handleImageLoadError(image.id, imageUrl);
                
                // Remove from selection
                swpcSelectedImages.delete(image.id);
                updateSwpcSelectedCount();
                saveSwpcSelections();
                
                // Update sidebar to uncheck this image
                renderSwpcImageSidebar(swpcImagesData);
                
                // Update grid
                renderSwpcImageGrid();
                
                // Find next available selected image
                if (swpcSelectedImages.size > 0 && swpcImagesData) {
                    let nextImage = null;
                    Object.values(swpcImagesData).forEach(categoryImages => {
                        if (!nextImage) {
                            nextImage = categoryImages.find(img => swpcSelectedImages.has(img.id));
                        }
                    });
                    if (nextImage) {
                        swpcCurrentPreview = nextImage;
                        renderSwpcImagePreview(nextImage);
                        return;
                    }
                }
                
                // No other images available - show placeholder
                swpcCurrentPreview = null;
                $preview.html('<div class="text-center text-muted p-5"><i class="fas fa-image fa-3x mb-3"></i><p>Image unavailable</p><p class="text-muted" style="font-size: 0.75rem;">This image is no longer available on the server.</p><p class="small mt-3">Select another image from the sidebar to preview.</p></div>');
            });
        
        $container.append($img);
        
        // Link to original
        if (image.url && image.url !== imageUrl) {
            const $link = $('<a>')
                .attr('href', image.url)
                .attr('target', '_blank')
                .addClass('btn btn-sm btn-outline-primary mt-3')
                .html('<i class="fas fa-external-link-alt"></i> View Original');
            $container.append($link);
        }
        
        $preview.append($container);
    }
    
    function renderSwpcImageGrid() {
        const $grid = $('#swpc-images-grid-content');
        $grid.empty();
        
        if (swpcSelectedImages.size === 0) {
            $grid.html('<div class="col-12 text-center text-muted p-5">No images selected. Check images in the sidebar to view them here.</div>');
            return;
        }
        
        if (!swpcImagesData) return;
        
        // Collect all selected images
        const selectedImages = [];
        Object.values(swpcImagesData).forEach(categoryImages => {
            categoryImages.forEach(image => {
                if (swpcSelectedImages.has(image.id)) {
                    selectedImages.push(image);
                }
            });
        });
        
        selectedImages.forEach(image => {
            const imageUrl = image.display_url || image.local_path || image.url;
            
            const $card = $('<div>').addClass('col-xl-3 col-lg-4 col-md-6 col-sm-6 mb-3');
            const $cardInner = $('<div>').addClass('card h-100');
            const $cardBody = $('<div>').addClass('card-body p-2');
            
            // Card header with checkbox and title
            const $cardHeader = $('<div>')
                .addClass('d-flex align-items-center justify-content-between mb-2');
            
            const $checkbox = $('<input>')
                .attr('type', 'checkbox')
                .addClass('form-check-input me-2')
                .prop('checked', true) // Always checked since it's in the grid
                .css({
                    'flex-shrink': '0',
                    'cursor': 'pointer'
                })
                .on('change', function(e) {
                    e.stopPropagation();
                    if (!$(this).prop('checked')) {
                        // Uncheck - remove from selection
                        swpcSelectedImages.delete(image.id);
                        updateSwpcSelectedCount();
                        saveSwpcSelections();
                        // Remove card from grid
                        $card.fadeOut(200, function() {
                            $(this).remove();
                            // Re-render sidebar to update checkboxes
                            renderSwpcImageSidebar(swpcImagesData);
                            // Update category badges
                            updateCategorySelectedBadge();
                        });
                    }
                });
            
            const $title = $('<h6>')
                .addClass('card-title small mb-0 flex-grow-1 text-truncate')
                .css('cursor', 'pointer')
                .text(image.name || 'Unnamed Image')
                .on('click', function() {
                    swpcCurrentPreview = image;
                    renderSwpcImagePreview(image);
                    $('#btn-swpc-view-preview').click();
                });
            
            $cardHeader.append($checkbox).append($title);
            $cardBody.append($cardHeader);
            
            // Timestamp if available
            let timestampText = '';
            if (image.timestamp) {
                try {
                    const date = new Date(image.timestamp);
                    if (!isNaN(date.getTime())) {
                        timestampText = date.toLocaleString();
                    }
                } catch (e) {
                    timestampText = image.timestamp;
                }
            } else if (image.last_modified) {
                try {
                    const date = new Date(image.last_modified);
                    if (!isNaN(date.getTime())) {
                        timestampText = date.toLocaleString();
                    }
                } catch (e) {
                    timestampText = image.last_modified;
                }
            }
            
            if (timestampText) {
                const $timestamp = $('<div>')
                    .addClass('text-muted small mb-2')
                    .css('font-size', '0.75rem')
                    .text(timestampText);
                $cardBody.append($timestamp);
            }
            
            // Create image with lazy loading and error handling
            const $imgContainer = $('<div>')
                .css({
                    'position': 'relative',
                    'width': '100%',
                    'height': '200px',
                    'background-color': 'var(--bg-secondary)',
                    'border-radius': '4px',
                    'overflow': 'hidden',
                    'display': 'flex',
                    'align-items': 'center',
                    'justify-content': 'center'
                });
            
            const $img = $('<img>')
                .attr('loading', 'lazy')
                .addClass('img-fluid')
                .css({
                    'max-width': '100%',
                    'max-height': '100%',
                    'object-fit': 'contain',
                    'cursor': 'pointer'
                })
                .on('click', function() {
                    swpcCurrentPreview = image;
                    renderSwpcImagePreview(image);
                    $('#btn-swpc-view-preview').click();
                })
                .on('load', function() {
                    // Image loaded successfully
                    $imgContainer.find('.image-loading, .image-error').remove();
                })
                .on('error', function() {
                    // Image failed to load - hide the entire card
                    const $img = $(this);
                    $img.closest('.col-xl-3, .col-lg-4, .col-md-6, .col-sm-6').fadeOut(200, function() {
                        $(this).remove();
                        // Remove from selected images
                        if (swpcSelectedImages.has(image.id)) {
                            swpcSelectedImages.delete(image.id);
                            updateSwpcSelectedCount();
                            saveSwpcSelections();
                            // Update sidebar checkboxes
                            renderSwpcImageSidebar(swpcImagesData);
                        }
                        // Update grid if empty
                        const $grid = $('#swpc-images-grid-content');
                        if ($grid.children().length === 0) {
                            $grid.html('<div class="col-12 text-center text-muted p-5">No images available.</div>');
                        }
                    });
                });
            
            // Always set src - browser lazy loading will handle loading when visible
            // Use native lazy loading so images only load when near viewport
            $img.attr('src', imageUrl).attr('loading', 'lazy');
            
            $imgContainer.append($img);
            $cardBody.append($imgContainer);
            $cardInner.append($cardBody);
            $card.append($cardInner);
            $grid.append($card);
        });
    }
    
    function updateSwpcSelectedCount() {
        $('#swpc-selected-count').text(swpcSelectedImages.size);
    }
    
    function saveSwpcSelections() {
        localStorage.setItem('swpc_selected_images', JSON.stringify(Array.from(swpcSelectedImages)));
    }
    
    // Expose refreshSwpcImages to window
    window.refreshSwpcImages = function refreshSwpcImages() {
        const $btn = $('#btn-refresh-swpc-images');
        const $icon = $btn.find('i');
        const originalHtml = $btn.html();
        
        $btn.prop('disabled', true);
        $icon.addClass('fa-spin');
        
        $.ajax({
            url: 'api/refresh_swpc_images.php',
            method: 'GET',
            dataType: 'json',
            timeout: 120000,
            success: function(response) {
                $btn.prop('disabled', false);
                $icon.removeClass('fa-spin');
                
                if (response.success) {
                    // Reload images after refresh
                    setTimeout(() => {
                        loadSwpcImages();
                    }, 2000);
                    
                    // Show success message
                    const alert = $('<div class="alert alert-success alert-dismissible fade show position-fixed top-0 start-50 translate-middle-x mt-3" style="z-index: 9999;"><i class="fas fa-check-circle me-2"></i>SWPC images refreshed successfully!<button type="button" class="btn-close" data-bs-dismiss="alert"></button></div>');
                    $('body').append(alert);
                    setTimeout(() => alert.fadeOut(() => alert.remove()), 5000);
                } else {
                    const alert = $('<div class="alert alert-warning alert-dismissible fade show position-fixed top-0 start-50 translate-middle-x mt-3" style="z-index: 9999;"><i class="fas fa-exclamation-triangle me-2"></i>Refresh completed with warnings.<button type="button" class="btn-close" data-bs-dismiss="alert"></button></div>');
                    $('body').append(alert);
                    setTimeout(() => alert.fadeOut(() => alert.remove()), 5000);
                }
            },
            error: function() {
                $btn.prop('disabled', false);
                $icon.removeClass('fa-spin');
                
                const alert = $('<div class="alert alert-danger alert-dismissible fade show position-fixed top-0 start-50 translate-middle-x mt-3" style="z-index: 9999;"><i class="fas fa-times-circle me-2"></i>Failed to refresh SWPC images.<button type="button" class="btn-close" data-bs-dismiss="alert"></button></div>');                                                                              
                $('body').append(alert);
                setTimeout(() => alert.fadeOut(() => alert.remove()), 5000);    
            }
        });
    };
    
    // Expose render functions to window for event handlers in dashboard.js
    window.renderSwpcImageSidebar = renderSwpcImageSidebar;
    window.renderSwpcImagePreview = renderSwpcImagePreview;
    window.renderSwpcImageGrid = renderSwpcImageGrid;
    window.updateSwpcSelectedCount = updateSwpcSelectedCount;
    window.saveSwpcSelections = saveSwpcSelections;
    window.updateCategorySelectedBadge = updateCategorySelectedBadge;
    
    // Expose state variables via getters/setters for compatibility
    Object.defineProperty(window, 'swpcImagesData', {
        get: function() { return swpcImagesData; },
        set: function(value) { swpcImagesData = value; },
        configurable: true
    });
    
    Object.defineProperty(window, 'swpcSelectedImages', {
        get: function() { return swpcSelectedImages; },
        set: function(value) { swpcSelectedImages = value; },
        configurable: true
    });
    
    Object.defineProperty(window, 'swpcCurrentPreview', {
        get: function() { return swpcCurrentPreview; },
        set: function(value) { swpcCurrentPreview = value; },
        configurable: true
    });
    
    Object.defineProperty(window, 'swpcViewMode', {
        get: function() { return swpcViewMode; },
        set: function(value) { swpcViewMode = value; },
        configurable: true
    });
    
    Object.defineProperty(window, 'swpcSearchFilter', {
        get: function() { return swpcSearchFilter; },
        set: function(value) { swpcSearchFilter = value; },
        configurable: true
    });
})();
