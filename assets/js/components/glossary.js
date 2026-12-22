/**
 * Glossary Component
 * Handles loading and rendering of glossary terms, highlighting, and tooltips
 */
(function() {
    'use strict';

    // State variable
    let glossaryData = {};
    let glossaryLayoutMode = 'grid'; // 'grid' (gallery) or 'list' (detailed cards)

    // Expose glossaryData via window for compatibility
    Object.defineProperty(window, 'glossaryData', {
        get: function() { return glossaryData; },
        set: function(value) { glossaryData = value; },
        configurable: true
    });

    // Load glossary data
    window.loadGlossary = function() {
        $.ajax({
            url: 'api/get_glossary.php',
            method: 'GET',
            dataType: 'json',
            success: function(response) {
                if (response.success) {
                    glossaryData = response.data;
                    window.highlightGlossaryTerms();
                }
            }
        });
    };

    // Load glossary modal
    window.loadGlossaryModal = function() {
        if (Object.keys(glossaryData).length === 0) {
            window.loadGlossary();
            setTimeout(window.loadGlossaryModal, 500);
            return;
        }
        
        window.renderGlossaryModal();
    };

    // Render glossary modal
    window.renderGlossaryModal = function(filter = '') {
        const filtered = filter ? 
            Object.entries(glossaryData).filter(([key, term]) => 
                term.term.toLowerCase().includes(filter.toLowerCase()) ||
                term.definition.toLowerCase().includes(filter.toLowerCase())
            ) :
            Object.entries(glossaryData);
        
        // Group by category
        const byCategory = {};
        filtered.forEach(([key, term]) => {
            const cat = term.category || 'Other';
            if (!byCategory[cat]) byCategory[cat] = [];
            // Store key with term for reference
            term._key = key;
            byCategory[cat].push(term);
        });
        
        // Sort categories
        const categories = Object.keys(byCategory).sort();
        
        // Render sidebar navigation
        let sidebarHtml = '';
        if (categories.length > 0) {
            sidebarHtml = '<ul class="list-unstyled glossary-nav-list">';
            categories.forEach(category => {
                const categoryId = 'glossary-category-' + category.toLowerCase().replace(/\s+/g, '-');
                sidebarHtml += `<li class="glossary-nav-item">`;
                sidebarHtml += `<a href="#${categoryId}" class="glossary-nav-link" data-category="${categoryId}">${category}</a>`;
                sidebarHtml += `</li>`;
            });
            sidebarHtml += '</ul>';
        } else {
            sidebarHtml = '<p class="text-muted small">No categories found</p>';
        }
        $('#glossary-sidebar-nav').html(sidebarHtml);
        
        // Render content based on layout mode
        let html = '';
        const isGrid = glossaryLayoutMode === 'grid';
        const isList = glossaryLayoutMode === 'list';
        
        categories.forEach(category => {
            const categoryId = 'glossary-category-' + category.toLowerCase().replace(/\s+/g, '-');
            const categoryMargin = isGrid ? 'mb-2' : 'mb-2';
            const titleMargin = isGrid ? 'mb-2' : 'mb-2';
            html += `<div class="glossary-category ${categoryMargin}" id="${categoryId}">`;
            html += `<h6 class="glossary-category-title ${titleMargin}">${category}</h6>`;
            
            byCategory[category].forEach(term => {
                if (isGrid) {
                    // Grid layout - full cards (term, definition, CTA) in 4 per row
                    html += `<div class="glossary-term">`;
                    html += `<strong>${term.term}</strong>`;
                    html += `<p class="mb-1">${term.definition}</p>`;
                    if (term.link) {
                        html += `<a href="${term.link}" target="_blank" class="small"><i class="fas fa-external-link-alt"></i> Learn more</a>`;
                    }
                    html += `</div>`;
                } else {
                    // List layout - just title with tooltip in 6 per row
                    const safeDefinition = (term.definition || '').replace(/"/g, '&quot;').replace(/'/g, '&#39;').substring(0, 200);
                    html += `<div class="glossary-term" data-bs-toggle="tooltip" data-bs-placement="top" data-bs-html="true" title="<strong>${term.term}</strong><br>${safeDefinition}${term.link ? '<br><small>Click to learn more</small>' : ''}">`;
                    html += `<strong>${term.term}</strong>`;
                    html += `</div>`;
                }
            });
            
            html += `</div>`;
        });
        
        const $content = $('#glossary-content');
        $content.html(html || '<p class="text-muted">No terms found.</p>');
        
        // Apply layout classes
        $content.removeClass('glossary-grid-layout glossary-list-layout');
        if (isGrid) {
            $content.addClass('glossary-grid-layout');
        } else {
            $content.addClass('glossary-list-layout');
        }
        
        // Initialize tooltips for list layout (titles only)
        if (isList) {
            // Destroy existing tooltips first
            $content.find('.glossary-term[data-bs-toggle="tooltip"]').each(function() {
                const existing = bootstrap.Tooltip.getInstance(this);
                if (existing) existing.dispose();
            });
            
            // Create new tooltips
            $content.find('.glossary-term[data-bs-toggle="tooltip"]').each(function() {
                if (typeof bootstrap !== 'undefined' && bootstrap.Tooltip) {
                    const tooltip = new bootstrap.Tooltip(this, {
                        html: true,
                        placement: 'top',
                        trigger: 'hover focus',
                        container: 'body',
                        delay: { show: 200, hide: 100 }
                    });
                    
                    // Ensure tooltip hides on mouseleave
                    $(this).off('mouseleave.tooltip').on('mouseleave.tooltip', function() {
                        const tooltipInstance = bootstrap.Tooltip.getInstance(this);
                        if (tooltipInstance) {
                            tooltipInstance.hide();
                        }
                    });
                    
                    // Hide tooltip when clicking
                    $(this).off('click.tooltip').on('click.tooltip', function() {
                        const tooltipInstance = bootstrap.Tooltip.getInstance(this);
                        if (tooltipInstance) {
                            tooltipInstance.hide();
                        }
                    });
                }
            });
            
            // Make terms clickable to show full details
            $content.find('.glossary-term').off('click.glossary').on('click.glossary', function() {
                // Switch to grid view (full cards) and scroll to term
                if (glossaryLayoutMode === 'list') {
                    glossaryLayoutMode = 'grid';
                    const termText = $(this).find('strong').text();
                    const currentFilter = $('#glossary-search').val() || '';
                    $('#glossary-layout-icon').removeClass('fa-list').addClass('fa-th');
                    window.renderGlossaryModal(currentFilter);
                    // Find and scroll to the term in grid view
                    setTimeout(() => {
                        const $term = $content.find('.glossary-term').filter(function() {
                            return $(this).find('strong').text() === termText;
                        }).first();
                        if ($term.length) {
                            const scrollTop = $content.scrollTop();
                            const termPosition = $term.position().top;
                            $content.animate({
                                scrollTop: scrollTop + termPosition - 20
                            }, 300);
                        }
                    }, 100);
                }
            });
        }
        
        // Setup sidebar navigation click handlers
        $(document).off('click', '.glossary-nav-link').on('click', '.glossary-nav-link', function(e) {
            e.preventDefault();
            const categoryId = $(this).data('category');
            const $target = $('#' + categoryId);
            const $scrollable = $('#glossary-content');
            
            if ($target.length && $scrollable.length) {
                // Get the position of the target relative to the scrollable container
                const targetPosition = $target.position().top;
                const currentScroll = $scrollable.scrollTop();
                const finalPosition = currentScroll + targetPosition - 20;
                
                // Scroll to the target
                $scrollable.animate({
                    scrollTop: Math.max(0, finalPosition)
                }, 400, function() {
                    // After scrolling, update active state
                    $('.glossary-nav-link').removeClass('active');
                    $(`.glossary-nav-link[data-category="${categoryId}"]`).addClass('active');
                });
            }
        });
        
        // Update active nav item on scroll
        const $scrollable = $('#glossary-content');
        if ($scrollable.length) {
            // Remove any existing scroll handlers to prevent duplicates
            $scrollable.off('scroll.glossary');
            
            $scrollable.on('scroll.glossary', function() {
                const scrollTop = $(this).scrollTop();
                let currentCategory = null;
                let closestDistance = Infinity;
                
                categories.forEach(category => {
                    const categoryId = 'glossary-category-' + category.toLowerCase().replace(/\s+/g, '-');
                    const $category = $('#' + categoryId);
                    if ($category.length) {
                        // Get position relative to scrollable container
                        const categoryPosition = $category.position().top;
                        const distanceFromTop = categoryPosition - scrollTop;
                        
                        // Find the category that's closest to the top but not scrolled past
                        if (distanceFromTop <= 100 && distanceFromTop > -50) {
                            if (Math.abs(distanceFromTop) < closestDistance) {
                                closestDistance = Math.abs(distanceFromTop);
                                currentCategory = categoryId;
                            }
                        }
                    }
                });
                
                if (currentCategory) {
                    $('.glossary-nav-link').removeClass('active');
                    $(`.glossary-nav-link[data-category="${currentCategory}"]`).addClass('active');
                }
            });
        }
    };

    // Filter glossary
    window.filterGlossary = function(searchTerm) {
        window.renderGlossaryModal(searchTerm);
    };
    
    // Toggle glossary layout (cycles: grid -> list -> grid)
    window.toggleGlossaryLayout = function() {
        const $icon = $('#glossary-layout-icon');
        if (glossaryLayoutMode === 'grid') {
            glossaryLayoutMode = 'list';
            $icon.removeClass('fa-th').addClass('fa-list');
        } else {
            glossaryLayoutMode = 'grid';
            $icon.removeClass('fa-list').addClass('fa-th');
        }
        // Re-render with current filter
        const currentFilter = $('#glossary-search').val() || '';
        window.renderGlossaryModal(currentFilter);
    };
    
    // Setup layout toggle handler
    $(document).on('click', '#glossary-layout-toggle', function() {
        window.toggleGlossaryLayout();
    });

    // Highlight glossary terms in the page
    window.highlightGlossaryTerms = function() {
        if (Object.keys(glossaryData).length === 0) return;
        
        // Simple approach: highlight pre-marked terms and find terms in text
        $('.glossary-term-highlight[data-glossary-key]').each(function() {
            const key = $(this).data('glossary-key');
            if (key && glossaryData[key] && !$(this).data('tooltip-attached')) {
                window.attachGlossaryTooltip($(this), glossaryData[key]);
                $(this).data('tooltip-attached', true);
            }
        });
        
        // Also find and highlight terms in text content (simpler regex approach)
        const termKeys = Object.keys(glossaryData);
        termKeys.forEach(key => {
            const termData = glossaryData[key];
            const term = termData.term;
            const pattern = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
            
            // Find in elements that don't already have highlights
            $('h1, h2, h3, h4, h5, h6, p, td, th, .card-body, .card-header').not('.glossary-processed').each(function() {
                const $el = $(this);
                // Skip if contains form elements
                if ($el.find('input, select, textarea, button, a.btn').length > 0) return;
                // Skip if contains images (to prevent converting image elements to text)
                if ($el.find('img, .solar-image-clickable').length > 0) return;
                
                let html = $el.html();
                if (html && pattern.test(html) && !html.includes('glossary-term-highlight')) {
                    html = html.replace(pattern, (match) => {
                        // Don't replace if inside HTML tags
                        const beforeMatch = html.substring(0, html.indexOf(match));
                        const openTags = (beforeMatch.match(/</g) || []).length;
                        const closeTags = (beforeMatch.match(/>/g) || []).length;
                        if (openTags > closeTags) return match;
                        
                        return `<span class="glossary-term-highlight" data-glossary-key="${key}">${match}</span>`;
                    });
                    $el.html(html);
                    $el.addClass('glossary-processed');
                    
                    // Attach tooltips
                    $el.find('.glossary-term-highlight[data-glossary-key="' + key + '"]').each(function() {
                        window.attachGlossaryTooltip($(this), termData);
                    });
                }
            });
        });
    };

    // Attach glossary tooltip to an element
    window.attachGlossaryTooltip = function($element, termData) {
        // Remove existing tooltip if any
        if (typeof bootstrap !== 'undefined' && bootstrap.Tooltip) {
            const existingTooltip = bootstrap.Tooltip.getInstance($element[0]);
            if (existingTooltip) {
                existingTooltip.dispose();
            }
        }
        
        let tooltipContent = `<strong>${termData.term}</strong><br>${termData.definition}`;
        if (termData.link) {
            tooltipContent += `<br><small style="color: #93c5fd;">Click to learn more...</small>`;
        }
        
        $element.attr('data-bs-toggle', 'tooltip');
        $element.attr('data-bs-html', 'true');
        $element.attr('data-bs-placement', 'top');
        $element.attr('title', tooltipContent);
        
        // Make element clickable if there's a link
        if (termData.link) {
            $element.css('cursor', 'pointer');
            $element.css('text-decoration', 'underline');
            $element.css('text-underline-offset', '2px');
            $element.addClass('glossary-clickable');
            $element.off('click.glossary').on('click.glossary', function(e) {
                e.preventDefault();
                e.stopPropagation();
                // Hide tooltip before opening link
                const tooltip = bootstrap.Tooltip.getInstance($element[0]);
                if (tooltip) {
                    tooltip.hide();
                }
                window.open(termData.link, '_blank');
            });
        }
        
        // Initialize Bootstrap tooltip
        try {
            if (typeof bootstrap !== 'undefined' && bootstrap.Tooltip) {
                const tooltip = new bootstrap.Tooltip($element[0], {
                    html: true,
                    placement: 'top',
                    trigger: 'hover focus',
                    container: 'body',
                    delay: { show: 200, hide: 100 }
                });
                
                // Ensure tooltip hides on mouseleave
                $element.off('mouseleave.tooltip').on('mouseleave.tooltip', function() {
                    const tooltipInstance = bootstrap.Tooltip.getInstance($element[0]);
                    if (tooltipInstance) {
                        tooltipInstance.hide();
                    }
                });
                
                // Hide tooltip when clicking anywhere (including on the tooltip itself)
                $element.off('click.tooltip').on('click.tooltip', function(e) {
                    // Only hide if not clicking on a link inside the tooltip
                    if (!$(e.target).closest('a').length) {
                        const tooltipInstance = bootstrap.Tooltip.getInstance($element[0]);
                        if (tooltipInstance) {
                            tooltipInstance.hide();
                        }
                    }
                });
            }
        } catch (e) {
            // Tooltip already exists or error
        }
    };
})();

