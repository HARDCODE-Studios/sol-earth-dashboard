<?php
/**
 * SOHO & HMI Images Card Content
 * This file contains the card body content for the SOHO & HMI Images card
 */
?>
<div class="row g-0" style="min-height: 600px;">
    <!-- Sidebar -->
    <div class="col-md-3 border-end" style="max-height: 800px; overflow-y: auto;">
        <div class="p-3">
            <div class="mb-3">
                <input type="text" id="soho-hmi-search" class="form-control form-control-sm" placeholder="Search latest images...">
            </div>
            <div id="soho-hmi-sidebar">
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
                    <button id="btn-soho-hmi-view-preview" class="btn btn-sm btn-outline-success active">
                        <i class="fas fa-eye"></i> Preview
                    </button>
                    <button id="btn-soho-hmi-view-grid" class="btn btn-sm btn-outline-success">
                        <i class="fas fa-th"></i> Grid
                    </button>
                </div>
                <div class="text-muted small">
                    <span id="soho-hmi-count">0</span>
                </div>
            </div>
            <!-- Preview Area -->
            <div id="soho-hmi-preview" class="soho-hmi-preview-area">
                <div class="text-center text-muted p-5">
                    <i class="fas fa-image fa-3x mb-3"></i>
                    <p>Latest frames appear here</p>
                </div>
            </div>
            <!-- Grid View -->
            <div id="soho-hmi-grid" class="soho-hmi-grid-area" style="display: none;">
                <div class="row g-2" id="soho-hmi-grid-content">
                    <!-- Images will be displayed here -->
                </div>
            </div>
        </div>
    </div>
</div>


