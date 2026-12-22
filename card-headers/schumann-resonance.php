<div class="card-header collapsible collapsed d-flex justify-content-between align-items-center">
    <h6 class="mb-0">
        <i class="fas fa-wave-square"></i> <span class="glossary-term-highlight" data-glossary-key="schumann_resonance">Schumann Resonance</span>
    </h6>
    <div class="d-flex align-items-center gap-2 flex-wrap">
        <div class="d-flex align-items-center gap-1">
            <input type="date" id="schumann-date-start" class="form-control form-control-sm" style="width: 120px;" title="Start Date">
            <span class="text-muted small" style="font-size: 0.75rem;">to</span>
            <input type="date" id="schumann-date-end" class="form-control form-control-sm" style="width: 120px;" title="End Date">
        </div>
        <div class="btn-group btn-group-sm" role="group" id="schumann-timeframe-buttons">
            <button type="button" class="btn btn-outline-secondary schumann-timeframe-btn" data-hours="24">24h</button>
            <button type="button" class="btn btn-outline-secondary schumann-timeframe-btn" data-hours="72">72h</button>
            <button type="button" class="btn btn-outline-secondary schumann-timeframe-btn active" data-hours="168">7d</button>
        </div>
        <button class="btn btn-sm btn-outline-secondary" id="btn-refresh-schumann" title="Refresh Data" type="button">
            <i class="fas fa-sync-alt"></i>
        </button>
        <button class="btn btn-sm btn-outline-secondary card-width-toggle" title="Toggle Width" type="button">
            <i class="fas fa-arrows-alt-h"></i>
        </button>
        <i class="fas fa-chevron-down collapse-arrow"></i>
    </div>
</div>

