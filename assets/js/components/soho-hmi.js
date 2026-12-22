/**
 * SOHO & HMI Images Component
 * Shows the latest still from each channel. Local copies refresh when a newer frame is published.
 */
(function() {
    'use strict';

    let sohoHmiData = null;
    let sohoHmiCurrentPreview = null;
    let sohoHmiViewMode = 'grid';
    let sohoHmiChannel = 'all';
    let sohoHmiSearchFilter = '';
    let eventHandlersInitialized = false;

    function escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function addGlossaryTooltipsToImageName(name) {
        if (!name) return '';

        const instrumentMap = {
            'EIT': 'eit',
            'LASCO': 'lasco',
            'HMI': 'hmi',
            'SOHO': 'soho',
            'SDO': 'sdo'
        };

        let result = escapeHtml(name);
        const sortedTerms = Object.keys(instrumentMap).sort((a, b) => b.length - a.length);

        sortedTerms.forEach(term => {
            const glossaryKey = instrumentMap[term];
            const regex = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
            result = result.replace(regex, (match) => {
                return `<span class="glossary-term-highlight" data-glossary-key="${glossaryKey}">${match}</span>`;
            });
        });

        return result;
    }

    function allImages() {
        return sohoHmiData?.images || [];
    }

    function visibleImages() {
        return allImages().filter(img => {
            if (sohoHmiChannel !== 'all' && img.type !== sohoHmiChannel) {
                return false;
            }
            if (!sohoHmiSearchFilter) {
                return true;
            }
            const name = (img.name || '').toLowerCase();
            const type = (img.type || '').toLowerCase();
            const group = (img.group || '').toLowerCase();
            return name.includes(sohoHmiSearchFilter) || type.includes(sohoHmiSearchFilter) || group.includes(sohoHmiSearchFilter);
        });
    }

    function formatObserved(timestamp) {
        if (!timestamp) return 'Latest';
        const date = new Date(timestamp);
        if (isNaN(date.getTime())) return 'Latest';
        return date.toLocaleString();
    }

    function attachGlossary($root) {
        setTimeout(function() {
            if (typeof window.attachGlossaryTooltip !== 'undefined' && window.glossaryData) {
                $root.find('.glossary-term-highlight[data-glossary-key]').each(function() {
                    const key = $(this).data('glossary-key');
                    if (key && window.glossaryData[key] && !$(this).data('tooltip-attached')) {
                        window.attachGlossaryTooltip($(this), window.glossaryData[key]);
                        $(this).data('tooltip-attached', true);
                    }
                });
            } else if (typeof window.highlightGlossaryTerms === 'function') {
                window.highlightGlossaryTerms();
            }
        }, 100);
    }

    function loadSohoHmiImages(fresh) {
        if (!eventHandlersInitialized) {
            initializeEventHandlers();
            eventHandlersInitialized = true;
        }
        const $refresh = $('#btn-refresh-soho-hmi');
        $refresh.prop('disabled', true).find('i').addClass('fa-spin');
        $.ajax({
            url: 'api/get_soho_hmi_images.php' + (fresh ? '?fresh=1' : ''),
            method: 'GET',
            dataType: 'json',
            cache: false,
            success: function(response) {
                if (response.success && response.images) {
                    sohoHmiData = response;
                    renderSohoHmiSidebar();
                    updateSohoHmiCount();
                    showCurrentView();
                } else {
                    $('#soho-hmi-sidebar').html('<div class="text-center text-muted p-3">No latest images available</div>');
                    $('#soho-hmi-grid-content').html('<div class="col-12 text-center text-muted p-3">Latest images are unavailable.</div>');
                }
            },
            error: function() {
                $('#soho-hmi-sidebar').html('<div class="text-center text-danger p-3">Failed to load images</div>');
            },
            complete: function() {
                $refresh.prop('disabled', false).find('i').removeClass('fa-spin');
            }
        });
    }

    function initializeEventHandlers() {
        $('#btn-soho-hmi-view-preview').on('click', function() {
            sohoHmiViewMode = 'preview';
            $(this).addClass('active');
            $('#btn-soho-hmi-view-grid').removeClass('active');
            showCurrentView();
        });

        $('#btn-soho-hmi-view-grid').on('click', function() {
            sohoHmiViewMode = 'grid';
            $(this).addClass('active');
            $('#btn-soho-hmi-view-preview').removeClass('active');
            showCurrentView();
        });

        $('#soho-hmi-search').on('input', function() {
            sohoHmiSearchFilter = $(this).val().toLowerCase();
            renderSohoHmiSidebar();
            showCurrentView();
        });

        $('#btn-refresh-soho-hmi').on('click', function() {
            loadSohoHmiImages(true);
        });
    }

    function showCurrentView() {
        if (sohoHmiViewMode === 'preview') {
            const images = visibleImages();
            if (!sohoHmiCurrentPreview || !images.some(img => img.id === sohoHmiCurrentPreview.id)) {
                sohoHmiCurrentPreview = images[0] || null;
            }
            $('#soho-hmi-preview').show();
            $('#soho-hmi-grid').hide();
            $('#btn-soho-hmi-view-preview').addClass('active');
            $('#btn-soho-hmi-view-grid').removeClass('active');
            renderSohoHmiPreview(sohoHmiCurrentPreview);
            return;
        }

        $('#soho-hmi-preview').hide();
        $('#soho-hmi-grid').show();
        $('#btn-soho-hmi-view-grid').addClass('active');
        $('#btn-soho-hmi-view-preview').removeClass('active');
        renderSohoHmiGrid();
    }

    function renderSohoHmiSidebar() {
        const $sidebar = $('#soho-hmi-sidebar');
        const images = allImages().filter(img => {
            if (!sohoHmiSearchFilter) return true;
            const name = (img.name || '').toLowerCase();
            const type = (img.type || '').toLowerCase();
            return name.includes(sohoHmiSearchFilter) || type.includes(sohoHmiSearchFilter);
        });

        if (!images.length) {
            $sidebar.html('<div class="text-center text-muted p-3">No images match your search</div>');
            return;
        }

        let html = `<button type="button" class="soho-hmi-date-row${sohoHmiChannel === 'all' ? ' active' : ''}" data-channel="all">
            <span>All latest</span>
            <span class="badge bg-secondary">${images.length}</span>
        </button>`;

        ['SOHO', 'HMI'].forEach(group => {
            const groupImages = images.filter(img => img.group === group);
            if (!groupImages.length) return;
            const glossaryKey = group === 'SOHO' ? 'soho' : 'hmi';
            html += `<div class="mb-2 mt-2 p-2" style="background-color: var(--bs-secondary-bg);">
                <strong><span class="glossary-term-highlight" data-glossary-key="${glossaryKey}">${group}</span></strong>
            </div>`;
            groupImages.forEach(img => {
                const active = sohoHmiChannel === img.type ? ' active' : '';
                html += `<button type="button" class="soho-hmi-date-row${active}" data-channel="${escapeHtml(img.type)}">
                    <span>${addGlossaryTooltipsToImageName(img.name)}</span>
                </button>`;
            });
        });

        $sidebar.html(html);
        attachGlossary($sidebar);

        $sidebar.off('click.sohoChannel').on('click.sohoChannel', '.soho-hmi-date-row', function() {
            sohoHmiChannel = String($(this).attr('data-channel'));
            $sidebar.find('.soho-hmi-date-row').removeClass('active');
            $(this).addClass('active');
            const selected = visibleImages();
            sohoHmiCurrentPreview = selected.length === 1 ? selected[0] : null;
            if (selected.length === 1) {
                sohoHmiViewMode = 'preview';
            }
            showCurrentView();
        });
    }

    function renderSohoHmiPreview(image) {
        const $preview = $('#soho-hmi-preview');

        if (!image) {
            $preview.html(`
                <div class="text-center text-muted p-5">
                    <i class="fas fa-image fa-3x mb-3"></i>
                    <p>Latest image unavailable</p>
                </div>
            `);
            return;
        }

        const imageNameWithTooltips = addGlossaryTooltipsToImageName(image.name);
        $preview.html(`
            <div class="text-center mb-3">
                <h6>${imageNameWithTooltips}</h6>
                <small class="text-muted">${escapeHtml(formatObserved(image.timestamp))}</small>
            </div>
            <div class="text-center">
                <img src="${escapeHtml(image.url)}"
                     alt="${escapeHtml(image.name)}"
                     class="img-fluid soho-hmi-preview-image"
                     data-image-url="${escapeHtml(image.url)}"
                     data-image-title="${escapeHtml(image.name)}"
                     style="max-height: 600px; cursor: pointer;"
                     title="Click to open in lightbox">
            </div>
        `);

        attachGlossary($preview);

        $preview.find('.soho-hmi-preview-image').off('click.soho-hmi').on('click.soho-hmi', function(e) {
            e.preventDefault();
            e.stopPropagation();
            let imgUrl = $(this).attr('src') || $(this).data('image-url');
            const imgTitle = $(this).data('image-title');
            if (!imgUrl) return;
            if (!imgUrl.startsWith('http://') && !imgUrl.startsWith('https://') && !imgUrl.startsWith('/')) {
                imgUrl = window.location.origin + '/' + imgUrl;
            }
            if (typeof window.openImageViewer === 'function') {
                window.openImageViewer(imgUrl, imgTitle || 'SOHO/HMI Image');
            } else if (window.openLightbox) {
                window.openLightbox(null, 'image', imgUrl, imgTitle || 'SOHO/HMI Image');
            }
        });
    }

    function renderSohoHmiGrid() {
        const $grid = $('#soho-hmi-grid-content');
        const images = visibleImages();

        if (!images.length) {
            $grid.html('<div class="col-12 text-center text-muted p-3">No latest images match.</div>');
            return;
        }

        let html = '';
        images.forEach(img => {
            html += `
                <div class="col-lg-4 col-sm-6 col-12">
                    <div class="soho-hmi-grid-item" data-image-id="${img.id}" style="cursor: pointer;">
                        <img src="${escapeHtml(img.url)}"
                             alt="${escapeHtml(img.name)}"
                             loading="lazy"
                             onerror="this.parentElement.style.display='none'">
                        <div class="pt-1">
                            <div class="small fw-bold">${addGlossaryTooltipsToImageName(img.name)}</div>
                            <div class="text-muted" style="font-size: 0.7rem;">${escapeHtml(formatObserved(img.timestamp))}</div>
                        </div>
                    </div>
                </div>
            `;
        });

        $grid.html(html);
        attachGlossary($grid);

        $grid.find('.soho-hmi-grid-item').on('click', function() {
            const imageId = parseInt($(this).data('image-id'), 10);
            const image = allImages().find(img => img.id === imageId);
            if (!image) return;
            sohoHmiCurrentPreview = image;
            sohoHmiChannel = image.type;
            sohoHmiViewMode = 'preview';
            renderSohoHmiSidebar();
            showCurrentView();
        });
    }

    function updateSohoHmiCount() {
        $('#soho-hmi-count').text(allImages().length + ' latest');
    }

    window.loadSohoHmiImages = loadSohoHmiImages;
})();
