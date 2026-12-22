<?php
/**
 * Planetary K-Index Chart Card Content
 * Displays a bar chart of the Estimated Planetary K-index (3-hour data)
 */
?>
<div id="k-index-chart-container">
    <div class="mb-3">
        <div class="text-center mb-2">
            <small class="text-muted" id="k-index-chart-timeframe">
                <i class="fas fa-calendar-alt"></i> Loading K-index data...
            </small>
        </div>
    </div>
    <div class="chart-container" style="position: relative; height: 300px;">
        <canvas id="k-index-chart"></canvas>
    </div>
    <div class="mt-3">
        <div class="row g-2 mb-3">
            <div class="col-2">
                <button type="button" class="btn btn-link p-0 border-0 w-100 storm-level-btn" data-level="none" style="cursor: pointer; text-decoration: none;">
                    <div class="text-center p-2 rounded text-white storm-level-indicator" style="background-color: #90EE90; transition: all 0.2s;">
                        <i class="fas fa-check-circle mb-1"></i>
                        <div class="small">No Storm</div>
                        <div class="fw-bold">Kp &lt; 5</div>
                    </div>
                </button>
            </div>
            <div class="col-2">
                <button type="button" class="btn btn-link p-0 border-0 w-100 storm-level-btn" data-level="G1" style="cursor: pointer; text-decoration: none;">
                    <div class="text-center p-2 rounded storm-level-indicator" style="background-color: #FFFF00; color: #000000; transition: all 0.2s;">
                        <i class="fas fa-exclamation-triangle mb-1"></i>
                        <div class="small">G1 - Minor</div>
                        <div class="fw-bold">Kp = 5</div>
                    </div>
                </button>
            </div>
            <div class="col-2">
                <button type="button" class="btn btn-link p-0 border-0 w-100 storm-level-btn" data-level="G2" style="cursor: pointer; text-decoration: none;">
                    <div class="text-center p-2 rounded text-white storm-level-indicator" style="background-color: #FFA500; transition: all 0.2s;">
                        <i class="fas fa-exclamation-circle mb-1"></i>
                        <div class="small">G2 - Moderate</div>
                        <div class="fw-bold">Kp = 6</div>
                    </div>
                </button>
            </div>
            <div class="col-2">
                <button type="button" class="btn btn-link p-0 border-0 w-100 storm-level-btn" data-level="G3" style="cursor: pointer; text-decoration: none;">
                    <div class="text-center p-2 rounded text-white storm-level-indicator" style="background-color: #FF8C00; transition: all 0.2s;">
                        <i class="fas fa-bolt mb-1"></i>
                        <div class="small">G3 - Strong</div>
                        <div class="fw-bold">Kp = 7</div>
                    </div>
                </button>
            </div>
            <div class="col-2">
                <button type="button" class="btn btn-link p-0 border-0 w-100 storm-level-btn" data-level="G4" style="cursor: pointer; text-decoration: none;">
                    <div class="text-center p-2 rounded text-white storm-level-indicator" style="background-color: #FF0000; transition: all 0.2s;">
                        <i class="fas fa-radiation-alt mb-1"></i>
                        <div class="small">G4 - Severe</div>
                        <div class="fw-bold">Kp = 8, 9-</div>
                    </div>
                </button>
            </div>
            <div class="col-2">
                <button type="button" class="btn btn-link p-0 border-0 w-100 storm-level-btn" data-level="G5" style="cursor: pointer; text-decoration: none;">
                    <div class="text-center p-2 rounded text-white storm-level-indicator" style="background-color: #8B0000; transition: all 0.2s;">
                        <i class="fas fa-skull-crossbones mb-1"></i>
                        <div class="small">G5 - Extreme</div>
                        <div class="fw-bold">Kp = 9o</div>
                    </div>
                </button>
            </div>
        </div>
        
        <!-- Storm Level Details Section -->
        <div id="storm-level-details" class="mt-3" style="display: none;">
            <div class="card border-0 shadow-sm">
                <div class="card-body">
                    <div id="storm-level-details-content">
                        <!-- Content will be populated by JavaScript -->
                    </div>
                </div>
            </div>
        </div>
    </div>
</div>

