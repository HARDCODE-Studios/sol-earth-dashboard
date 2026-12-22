<?php
/**
 * Geomagnetic Storm Archive Card Content
 * Displays historical geomagnetic storms with timeline visualization
 */
?>
<div id="geomagnetic-storm-archive-container">
    <div class="mb-3">
        <div class="text-center mb-2">
            <small class="text-muted" id="storm-archive-timeframe">
                <i class="fas fa-calendar-alt"></i> Loading storm archive data...
            </small>
        </div>
    </div>
    
    <!-- Timeline Chart -->
    <div class="chart-container mb-4" style="position: relative; height: 300px;">
        <canvas id="storm-archive-chart"></canvas>
    </div>
    
    <!-- Storm Level Legend -->
    <div class="mt-3 mb-3">
        <div class="row g-2 mb-3">
            <div class="col-2">
                <button type="button" class="btn btn-link p-0 border-0 w-100 storm-level-btn" data-level="none" style="cursor: pointer; text-decoration: none;">
                    <div class="text-center p-2 rounded text-white storm-level-indicator" style="background-color: #90EE90; transition: all 0.2s; border: 2px solid var(--primary-color);">
                        <i class="fas fa-check-circle mb-1"></i>
                        <div class="small">No Storm</div>
                        <div class="fw-bold">Kp &lt; 5</div>
                    </div>
                </button>
            </div>
            <div class="col-2">
                <button type="button" class="btn btn-link p-0 border-0 w-100 storm-level-btn" data-level="G1" style="cursor: pointer; text-decoration: none;">
                    <div class="text-center p-2 rounded storm-level-indicator" style="background-color: #FFFF00; color: #000000; transition: all 0.2s; border: 2px solid var(--primary-color);">
                        <i class="fas fa-exclamation-triangle mb-1"></i>
                        <div class="small">G1 - Minor</div>
                        <div class="fw-bold">Kp = 5</div>
                    </div>
                </button>
            </div>
            <div class="col-2">
                <button type="button" class="btn btn-link p-0 border-0 w-100 storm-level-btn" data-level="G2" style="cursor: pointer; text-decoration: none;">
                    <div class="text-center p-2 rounded text-white storm-level-indicator" style="background-color: #FFA500; transition: all 0.2s; border: 2px solid var(--primary-color);">
                        <i class="fas fa-exclamation-circle mb-1"></i>
                        <div class="small">G2 - Moderate</div>
                        <div class="fw-bold">Kp = 6</div>
                    </div>
                </button>
            </div>
            <div class="col-2">
                <button type="button" class="btn btn-link p-0 border-0 w-100 storm-level-btn" data-level="G3" style="cursor: pointer; text-decoration: none;">
                    <div class="text-center p-2 rounded text-white storm-level-indicator" style="background-color: #FF8C00; transition: all 0.2s; border: 2px solid var(--primary-color);">
                        <i class="fas fa-bolt mb-1"></i>
                        <div class="small">G3 - Strong</div>
                        <div class="fw-bold">Kp = 7</div>
                    </div>
                </button>
            </div>
            <div class="col-2">
                <button type="button" class="btn btn-link p-0 border-0 w-100 storm-level-btn" data-level="G4" style="cursor: pointer; text-decoration: none;">
                    <div class="text-center p-2 rounded text-white storm-level-indicator" style="background-color: #FF0000; transition: all 0.2s; border: 2px solid var(--primary-color);">
                        <i class="fas fa-radiation-alt mb-1"></i>
                        <div class="small">G4 - Severe</div>
                        <div class="fw-bold">Kp = 8, 9-</div>
                    </div>
                </button>
            </div>
            <div class="col-2">
                <button type="button" class="btn btn-link p-0 border-0 w-100 storm-level-btn" data-level="G5" style="cursor: pointer; text-decoration: none;">
                    <div class="text-center p-2 rounded text-white storm-level-indicator" style="background-color: #8B0000; transition: all 0.2s; border: 2px solid var(--primary-color);">
                        <i class="fas fa-skull-crossbones mb-1"></i>
                        <div class="small">G5 - Extreme</div>
                        <div class="fw-bold">Kp = 9o</div>
                    </div>
                </button>
            </div>
        </div>
    </div>
    
    <!-- Storm Events List -->
    <div class="mt-4">
        <h6 class="mb-3"><i class="fas fa-list"></i> Historical Storm Events</h6>
        <div id="storm-events-list" class="table-responsive" style="max-height: 500px; overflow-y: auto;">
            <table class="table table-sm table-hover">
                <thead class="table-dark sticky-top">
                    <tr>
                        <th>Date/Time</th>
                        <th>Storm Level</th>
                        <th>Peak Kp</th>
                        <th>Duration</th>
                        <th>Associated Events</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody id="storm-events-table-body">
                    <tr>
                        <td colspan="6" class="text-center text-muted">
                            <i class="fas fa-spinner fa-spin"></i> Loading storm events...
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
    </div>
    
    <!-- Storm Details Modal (will be shown when clicking on a storm) -->
    <div id="storm-details-container" class="mt-3" style="display: none;">
        <div class="card border-0 shadow-sm" style="border-left: 3px solid var(--primary-color) !important;">
            <div class="card-body">
                <div id="storm-details-content">
                    <!-- Content will be populated by JavaScript -->
                </div>
            </div>
        </div>
    </div>
</div>

