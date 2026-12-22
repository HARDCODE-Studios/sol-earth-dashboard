<?php
/**
 * Impact Prediction Card Content
 * This file contains the card body content for the Impact Prediction card
 */
?>
<div id="countdown-display" style="display: none;">
    <div class="countdown-value" id="countdown-time">--:--:--</div>
    <div class="countdown-label" id="countdown-label">Estimated Time to Next Impact</div>
    <div class="countdown-probability" id="countdown-probability">Probability: Calculating...</div>
</div>

<!-- Top Row: Impact Time, Chance of Impact, and Probability Calculation -->
<div class="row mt-2 g-2" id="impact-time-probability-row" style="display: none;">
    <!-- Card 1: Impact Time -->
    <div class="col-4">
        <div class="card h-100" style="background-color: var(--bg-secondary); border-color: var(--border-color);">
            <div class="card-body p-2 d-flex flex-column" style="min-height: 140px;">
                <div class="small fw-bold mb-1" style="font-size: 0.65rem; text-transform: uppercase; letter-spacing: 0.5px; color: var(--text-muted);">Impact Time</div>
                <div id="impact-countdown" class="fw-bold mb-1" style="font-size: 1.8rem; color: var(--primary-color); line-height: 1.1;">
                    <!-- Live countdown will be displayed here -->
                </div>
                <div id="impact-time-display" class="fw-bold mb-1" style="font-size: 0.95rem; color: var(--text-color); line-height: 1.2;">
                    <!-- Impact time will be displayed here -->
                </div>
                <div id="impact-flare-info" class="small mt-auto" style="font-size: 0.75rem; color: var(--text-muted); line-height: 1.2;">
                    <!-- "Impact from C4.5 Flare" will be displayed here -->
                </div>
            </div>
        </div>
    </div>
    <!-- Card 2: Chance of Impact -->
    <div class="col-4">
        <div class="card h-100" style="background-color: var(--bg-secondary); border-color: var(--border-color);">
            <div class="card-body p-2 d-flex flex-column align-items-center justify-content-center" style="min-height: 140px;">
                <div class="small fw-bold mb-1" style="font-size: 0.65rem; text-transform: uppercase; letter-spacing: 0.5px; color: var(--text-muted);">Chance of Impact</div>
                <div id="probability-display-content" style="text-align: center;">
                    <!-- Probability will be displayed here -->
                </div>
            </div>
        </div>
    </div>
    <!-- Card 3: Probability Calculation -->
    <div class="col-4">
        <div class="card h-100" style="background-color: var(--bg-secondary); border-color: var(--border-color); position: relative;">
            <div class="card-body p-2" style="min-height: 140px;">
                <div class="d-flex justify-content-between align-items-center mb-1">
                    <div class="small fw-bold" style="font-size: 0.65rem; text-transform: uppercase; letter-spacing: 0.5px; color: var(--text-muted);">Probability Calculation</div>
                    <a href="https://en.wikipedia.org/wiki/Solar_flare" target="_blank" rel="noopener" class="btn btn-sm btn-outline-secondary" title="View on Wikipedia" style="padding: 0.2rem 0.4rem; font-size: 0.7rem;">
                        <i class="fab fa-wikipedia-w"></i>
                    </a>
                </div>
                <div id="probability-formula-content" style="font-size: 0.8rem; color: var(--text-color); line-height: 1.3;">
                    <!-- Formula and variables will be displayed here -->
                </div>
            </div>
        </div>
    </div>
</div>

<!-- Flare Details and Impact Prediction -->
<div class="row mt-2 g-2" id="prediction-details-row" style="display: none;">
    <!-- Left Card: Flare Information -->
    <div class="col-6">
        <div class="card h-100" style="background-color: var(--bg-secondary); border-color: var(--border-color); position: relative;">
            <div class="card-body p-2">
                <div class="d-flex justify-content-between align-items-center mb-2">
                    <div class="small fw-bold" style="font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.5px; color: var(--text-muted);">Flare</div>
                    <button class="btn btn-sm btn-outline-secondary" id="btn-flare-details-card" title="View Flare Details" type="button" style="padding: 0.25rem 0.5rem;">
                        <i class="fas fa-info-circle"></i>
                    </button>
                </div>
                <div class="mb-2">
                    <div class="small" style="font-size: 0.75rem; color: var(--text-muted);">Class:</div>
                    <div id="flare-class" class="fw-bold" style="font-size: 0.85rem; color: var(--primary-color);"></div>
                </div>
                <div class="mb-2">
                    <div class="small" style="font-size: 0.75rem; color: var(--text-muted);">Peak Time:</div>
                    <div id="flare-peak-time" class="fw-bold" style="font-size: 0.8rem; color: var(--text-color);"></div>
                </div>
                <div class="mb-2">
                    <div class="small" style="font-size: 0.75rem; color: var(--text-muted);">Location:</div>
                    <div id="flare-location" class="fw-bold" style="font-size: 0.8rem; color: var(--text-color);"></div>
                </div>
                <div id="flare-card-images" style="height: 150px; border-radius: 4px; overflow: hidden; margin-top: 0.5rem; background: #000; display: none; cursor: pointer; position: relative;">
                    <div class="text-center text-white p-4" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);">
                        <div class="spinner-border text-light spinner-border-sm" role="status"></div>
                        <p class="mt-2 mb-0" style="font-size: 0.75rem;">Loading images...</p>
                    </div>
                </div>
            </div>
        </div>
    </div>
    <!-- Right Card: Impact Prediction -->
    <div class="col-6">
        <div class="card h-100" style="background-color: var(--bg-secondary); border-color: var(--border-color);">
            <div class="card-body p-2">
                <div class="small fw-bold mb-2" style="font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.5px; color: var(--text-muted);">Impact</div>
                <div class="mb-2">
                    <div class="small" style="font-size: 0.75rem; color: var(--text-muted);">Time:</div>
                    <div id="countdown-impact-time" class="fw-bold" style="font-size: 0.85rem; color: var(--primary-color);"></div>
                </div>
                <div class="mb-2">
                    <div class="small" style="font-size: 0.75rem; color: var(--text-muted);">Location:</div>
                    <div id="location-name" class="fw-bold" style="font-size: 0.8rem; color: var(--text-color);"></div>
                    <div id="location-coords" class="small" style="font-size: 0.7rem; color: var(--text-muted);"></div>
                </div>
                <div class="mb-2" id="predicted-magnitude-container" style="display: none;">
                    <div class="small" style="font-size: 0.75rem; color: var(--text-muted);">Predicted Magnitude:</div>
                    <div id="predicted-magnitude" class="fw-bold" style="font-size: 0.85rem; color: var(--secondary-color);"></div>
                </div>
                <div id="location-map-container" style="height: 150px; border-radius: 4px; overflow: hidden; display: none; margin-top: 0.5rem;">
                    <div id="location-mini-map" style="height: 100%;"></div>
                </div>
            </div>
        </div>
    </div>
</div>

