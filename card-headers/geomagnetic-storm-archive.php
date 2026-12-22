<div class="card-header collapsible collapsed d-flex justify-content-between align-items-center">
    <h6 class="mb-0">
        <i class="fas fa-archive"></i> <span class="glossary-term-highlight" data-glossary-key="geomagnetic_storm">Geomagnetic Storm Archive</span>
    </h6>
    <div class="d-flex align-items-center gap-2 flex-wrap">
        <div class="d-flex align-items-center gap-2 storm-archive-date-range-container" style="display: none !important;">
            <input type="date" id="storm-archive-date-start" class="form-control form-control-sm storm-archive-date-input" style="width: 140px;" title="Start Date">
            <span class="text-muted small">to</span>
            <input type="date" id="storm-archive-date-end" class="form-control form-control-sm storm-archive-date-input" style="width: 140px;" title="End Date">
        </div>
        <div class="btn-group btn-group-sm" role="group" id="storm-archive-timeframe-buttons">
            <button type="button" class="btn btn-outline-success storm-archive-timeframe-btn" data-months="1">1M</button>
            <button type="button" class="btn btn-outline-success storm-archive-timeframe-btn" data-months="3">3M</button>
            <button type="button" class="btn btn-outline-success storm-archive-timeframe-btn active" data-months="6">6M</button>
            <button type="button" class="btn btn-outline-success storm-archive-timeframe-btn" data-months="12">1Y</button>
            <button type="button" class="btn btn-outline-success storm-archive-timeframe-btn" data-months="60">5Y</button>
            <button type="button" class="btn btn-outline-success storm-archive-timeframe-btn" data-months="132">11Y</button>
            <button type="button" class="btn btn-outline-success storm-archive-timeframe-btn" data-months="396">33Y</button>
            <button type="button" class="btn btn-outline-success storm-archive-timeframe-btn" data-months="0">All</button>
            <button type="button" class="btn btn-outline-success storm-archive-timeframe-btn" data-months="custom">Custom</button>
        </div>
        <div class="btn-group btn-group-sm" role="group" id="storm-archive-level-filter">
            <button type="button" class="btn btn-outline-success storm-level-filter-btn active" data-level="all">All</button>
            <button type="button" class="btn btn-outline-success storm-level-filter-btn storm-level-g1" data-level="G1">G1+</button>
            <button type="button" class="btn btn-outline-success storm-level-filter-btn storm-level-g2" data-level="G2">G2+</button>
            <button type="button" class="btn btn-outline-success storm-level-filter-btn storm-level-g3" data-level="G3">G3+</button>
            <button type="button" class="btn btn-outline-success storm-level-filter-btn storm-level-g4" data-level="G4">G4+</button>
            <button type="button" class="btn btn-outline-success storm-level-filter-btn storm-level-g5" data-level="G5">G5</button>
        </div>
        <button class="btn btn-sm btn-outline-success" id="storm-archive-level-guide" title="Storm Level Guide">
            <i class="fas fa-info-circle"></i> Storm Level Guide
        </button>
        <button class="btn btn-sm btn-outline-success" id="storm-archive-refresh" title="Refresh Data">
            <i class="fas fa-sync-alt"></i> Refresh
        </button>
        <button class="btn btn-sm btn-outline-secondary card-width-toggle" title="Toggle Width" type="button">
            <i class="fas fa-arrows-alt-h"></i>
        </button>
        <i class="fas fa-chevron-down collapse-arrow"></i>
    </div>
</div>

