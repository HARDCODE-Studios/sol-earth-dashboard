<?php
/**
 * Solar Images Card Content
 * This file contains the card body content for the Live Solar Images & Videos card
 */
?>
<div class="row g-0" style="min-height: 600px;">
    <!-- Sidebar -->
    <div class="col-md-3 border-end" style="max-height: 800px; overflow-y: auto;">
        <div class="p-3">
            <div class="mb-3">
                <input type="text" id="swpc-images-search" class="form-control form-control-sm" placeholder="Search images...">
            </div>
            <div id="swpc-images-sidebar">
                <div class="text-center text-muted p-3">
                    <i class="fas fa-spinner fa-spin"></i> Loading images...
                </div>
            </div>
        </div>
    </div>
    <!-- Main Content Area -->
    <div class="col-md-9">
        <div class="p-3">
            <div class="d-flex justify-content-between align-items-center mb-3">
                <div class="d-flex align-items-center gap-2">
                    <button id="btn-swpc-view-preview" class="btn btn-sm btn-outline-success active">
                        <i class="fas fa-eye"></i> Preview
                    </button>
                    <button id="btn-swpc-view-grid" class="btn btn-sm btn-outline-success">
                        <i class="fas fa-th"></i> Grid
                    </button>
                    <button id="btn-swpc-unselect-all" class="btn btn-sm btn-outline-secondary" title="Unselect all images" style="padding: 0.25rem 0.5rem;">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
                <div class="text-muted small">
                    <span id="swpc-selected-count">0</span> selected
                </div>
            </div>
            <!-- Preview Area -->
            <div id="swpc-images-preview" class="swpc-preview-area">
                <div class="text-center text-muted p-5">
                    <i class="fas fa-image fa-3x mb-3"></i>
                    <p>Select an image from the sidebar to preview</p>
                </div>
            </div>
            <!-- Grid View -->
            <div id="swpc-images-grid" class="swpc-grid-area" style="display: none;">
                <div class="row g-2" id="swpc-images-grid-content">
                    <!-- Selected images will be displayed here -->
                </div>
            </div>
        </div>
    </div>
</div>
<!-- Legacy solar images grid (kept for backward compatibility) -->
<div id="solar-images-grid" class="row g-2 d-none">
    <!-- Solar images will be loaded here -->
</div>
<div id="soho-gifs-grid" class="row g-2 mt-3 d-none">
    <!-- SOHO GIF movies will be loaded here -->
</div>

