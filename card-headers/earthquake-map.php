<div class="card-header collapsible collapsed d-flex justify-content-between align-items-center">
    <h5 class="mb-0">
        <i class="fas fa-map-marked-alt"></i> Earthquake Map
    </h5>
    <div class="d-flex align-items-center gap-2 flex-wrap">
        <div class="map-filters d-flex align-items-center gap-2 flex-wrap">
            <div class="d-flex align-items-center gap-1">
                <input type="date" id="map-date-start" class="form-control form-control-sm" style="width: 130px;" title="Start Date">
                <span class="text-muted small">to</span>
                <input type="date" id="map-date-end" class="form-control form-control-sm" style="width: 130px;" title="End Date">
            </div>
            <button class="btn btn-sm btn-outline-success" id="btn-refresh-map" title="Refresh Map">
                <i class="fas fa-sync-alt"></i>
            </button>
            <button class="btn btn-sm btn-outline-secondary" id="btn-toggle-map-3d" title="Toggle 3D/Globe View">
                <i class="fas fa-globe"></i>
            </button>
        </div>
        <div class="d-flex align-items-center gap-2">
            <button class="btn btn-sm btn-outline-secondary card-width-toggle" title="Toggle Width" type="button">
                <i class="fas fa-arrows-alt-h"></i>
            </button>
            <i class="fas fa-chevron-down collapse-arrow"></i>
        </div>
    </div>
</div>

