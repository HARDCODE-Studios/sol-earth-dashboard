<div class="card-header collapsible collapsed d-flex justify-content-between align-items-center">
    <h5 class="mb-0">
        <i class="fas fa-globe"></i> Recent Earthquakes
    </h5>
    <div class="d-flex align-items-center gap-2">
        <!-- Magnitude Filter -->
        <span id="magnitude-filter-display" class="magnitude-filter-display" 
              data-bs-toggle="tooltip" title="Filter by Magnitude (Minimum)" 
              style="font-size: 1.25rem; font-weight: bold; cursor: pointer; padding: 0.25rem 0.5rem; border-radius: 0.25rem; user-select: none; transition: all 0.2s;">1.0</span>
        <input type="number" id="magnitude-filter-input" min="0.1" max="9.9" step="0.1" value="1.0" 
               style="display: none; width: 4rem; border: 1px solid var(--border-color); background: var(--bg-card); color: var(--text-primary); text-align: center; font-size: 1.25rem; font-weight: bold; padding: 0.25rem; border-radius: 0.25rem;" 
               title="Minimum magnitude filter">
        <!-- Depth Filter -->
        <span id="depth-filter-display" class="depth-filter-display" 
              data-bs-toggle="tooltip" title="Filter by Depth (Maximum km)" 
              style="font-size: 1.25rem; font-weight: bold; cursor: pointer; padding: 0.25rem 0.5rem; border-radius: 0.25rem; user-select: none; transition: all 0.2s; color: var(--text-muted);">∞</span>
        <input type="number" id="depth-filter-input" min="0" max="700" step="1" value="" 
               style="display: none; width: 4rem; border: 1px solid var(--border-color); background: var(--bg-card); color: var(--text-primary); text-align: center; font-size: 1.25rem; font-weight: bold; padding: 0.25rem; border-radius: 0.25rem;" 
               title="Maximum depth filter (km)">
        <button class="btn btn-sm btn-outline-success" id="btn-magnitude-scales" title="Magnitude Scales Guide" type="button">
            <i class="fas fa-info-circle"></i> Magnitude Scales
        </button>
        <button class="btn btn-sm btn-outline-success" id="btn-view-usgs-map" title="View USGS Map">
            <i class="fas fa-map"></i> USGS Map
        </button>
        <button class="btn btn-sm btn-outline-success" id="btn-refresh-earthquakes" title="Reload Stored Earthquake Data" aria-label="Reload stored earthquake data" type="button">
            <i class="fas fa-sync-alt"></i>
        </button>
        <button class="btn btn-sm btn-outline-secondary card-width-toggle" title="Toggle Width" type="button">
            <i class="fas fa-arrows-alt-h"></i>
        </button>
        <i class="fas fa-chevron-down collapse-arrow"></i>
    </div>
</div>

