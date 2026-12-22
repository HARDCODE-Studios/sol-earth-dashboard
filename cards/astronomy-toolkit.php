<?php
/**
 * Astronomy Toolkit Card Content
 * Shows what planets, comets, and celestial objects are visible tonight based on location
 */
?>
<div class="astronomy-toolkit-container" style="padding: 1.5rem;">
    <!-- Location and Date/Time Selector (All on one line) -->
    <div class="row mb-4">
        <div class="col-12">
            <div class="toolkit-controls-row">
                <div class="toolkit-control-item toolkit-location-item" style="position: relative;">
                    <label class="toolkit-label-small">
                        <i class="fas fa-map-marker-alt"></i> Location
                    </label>
                    <input type="text" id="toolkit-location" class="form-control form-control-sm" placeholder="Lat, Lon or City" autocomplete="off">
                    <div id="toolkit-location-results" class="location-results-container" style="display: none;"></div>
                </div>
                <div class="toolkit-control-item">
                    <button class="btn toolkit-btn-secondary btn-sm" id="toolkit-use-current-location" type="button">
                        <i class="fas fa-crosshairs"></i> Current
                    </button>
                </div>
                <div class="toolkit-control-item">
                    <label class="toolkit-label-small">
                        <i class="fas fa-calendar"></i> Date
                    </label>
                    <input type="date" id="toolkit-date" class="form-control form-control-sm" value="<?php echo date('Y-m-d'); ?>">
                </div>
                <div class="toolkit-control-item">
                    <label class="toolkit-label-small">
                        <i class="fas fa-clock"></i> Time
                    </label>
                    <input type="time" id="toolkit-time" class="form-control form-control-sm" value="<?php echo date('H:i'); ?>">
                </div>
                <div class="toolkit-control-item">
                    <button class="btn toolkit-btn-primary btn-sm" id="toolkit-calculate" type="button">
                        <i class="fas fa-search"></i> Calculate
                    </button>
                </div>
            </div>
            <div id="toolkit-location-info" class="location-info mt-2" style="display: none;">
                <small class="text-muted">
                    <i class="fas fa-info-circle"></i> 
                    <span id="toolkit-location-text"></span>
                </small>
            </div>
        </div>
    </div>
    
    <!-- Loading State -->
    <div id="toolkit-loading" class="text-center py-5" style="display: none;">
        <i class="fas fa-spinner fa-spin fa-2x mb-3"></i>
        <p>Calculating visible objects...</p>
    </div>
    
    <!-- Results -->
    <div id="toolkit-results" style="display: none;">
        <!-- Moon Phase -->
        <div class="toolkit-section mb-4">
            <h6 class="toolkit-section-title">
                <i class="fas fa-moon"></i> Moon Phase
            </h6>
            <div id="toolkit-moon" class="moon-display">
                <!-- Moon phase will be inserted here -->
            </div>
        </div>
        
        <!-- Visible Planets -->
        <div class="toolkit-section mb-4">
            <h6 class="toolkit-section-title">
                <i class="fas fa-globe"></i> Visible Planets Tonight
            </h6>
            <div id="toolkit-planets" class="planets-grid">
                <!-- Planets will be inserted here -->
            </div>
        </div>
        
        <!-- Visible Comets -->
        <div class="toolkit-section mb-4">
            <h6 class="toolkit-section-title">
                <i class="fas fa-comet"></i> Visible Comets
            </h6>
            <div id="toolkit-comets" class="comets-list">
                <!-- Comets will be inserted here -->
            </div>
        </div>
        
        <!-- Best Viewing Times -->
        <div class="toolkit-section">
            <h6 class="toolkit-section-title">
                <i class="fas fa-star"></i> Best Viewing Times
            </h6>
            <div id="toolkit-viewing-times" class="viewing-times">
                <!-- Viewing times will be inserted here -->
            </div>
        </div>
    </div>
    
    <!-- Error State -->
    <div id="toolkit-error" class="alert alert-danger" style="display: none;">
        <i class="fas fa-exclamation-triangle"></i>
        <span id="toolkit-error-message"></span>
    </div>
</div>

<style>
    .astronomy-toolkit-container {
        min-height: 600px;
    }
    
    .toolkit-controls-row {
        display: flex;
        align-items: flex-end;
        gap: 1rem;
        flex-wrap: wrap;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 8px;
        padding: 1rem;
        width: 100%;
    }
    
    [data-theme="light"] .toolkit-controls-row {
        background: rgba(0, 0, 0, 0.03);
        border-color: rgba(0, 0, 0, 0.15);
    }
    
    .toolkit-control-item {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        flex: 0 0 auto;
    }
    
    .toolkit-location-item {
        flex: 1 1 auto;
        min-width: 200px;
        max-width: none;
    }
    
    .toolkit-label-small {
        display: flex;
        align-items: center;
        gap: 0.375rem;
        font-weight: 500;
        font-size: 0.75rem;
        color: rgba(255, 255, 255, 0.7);
        text-transform: uppercase;
        letter-spacing: 0.5px;
        margin: 0;
    }
    
    [data-theme="light"] .toolkit-label-small {
        color: rgba(0, 0, 0, 0.75);
    }
    
    .toolkit-label-small i {
        color: #ff9800;
        font-size: 0.7rem;
    }
    
    [data-theme="light"] .toolkit-label-small i {
        color: #e29f2d;
    }
    
    .toolkit-label {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-weight: 600;
        font-size: 0.875rem;
        color: #fff;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        margin-bottom: 0.5rem;
    }
    
    [data-theme="light"] .toolkit-label {
        color: #1e293b;
    }
    
    .toolkit-label i {
        color: #ff9800;
    }
    
    [data-theme="light"] .toolkit-label i {
        color: #e29f2d;
    }
    
    .toolkit-btn-primary {
        background: rgba(255, 152, 0, 0.2);
        border: 1px solid rgba(255, 152, 0, 0.4);
        color: #ff9800;
        padding: 0.5rem 1rem;
        border-radius: 6px;
        font-size: 0.875rem;
        transition: all 0.3s ease;
        font-weight: 500;
    }
    
    .toolkit-btn-primary:hover {
        background: rgba(255, 152, 0, 0.3);
        border-color: rgba(255, 152, 0, 0.6);
        color: #ff9800;
        transform: translateY(-1px);
    }
    
    .location-section {
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 8px;
        padding: 1rem;
    }
    
    .location-info {
        color: rgba(255, 255, 255, 0.7);
    }
    
    .toolkit-section {
        background: rgba(255, 255, 255, 0.03);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 8px;
        padding: 1.25rem;
    }
    
    .toolkit-section-title {
        color: #ff9800;
        font-weight: 600;
        margin-bottom: 1rem;
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
    
    .moon-display {
        display: flex;
        align-items: flex-start;
        gap: 2rem;
        flex-wrap: wrap;
    }
    
    .moon-phase-left {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
        flex: 0 0 auto;
    }
    
    .moon-phase-image-container {
        width: 180px;
        height: 180px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        border-radius: 50%;
        background: rgba(0, 0, 0, 0.2);
        border: 3px solid rgba(255, 152, 0, 0.3);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
    }
    
    .moon-phase-image {
        max-width: 100%;
        max-height: 100%;
        object-fit: cover;
        border-radius: 50%;
    }
    
    .moon-phase-bottom {
        display: flex;
        align-items: center;
        gap: 1rem;
        justify-content: center;
    }
    
    .moon-phase-icon {
        font-size: 3.5rem;
        color: #ffd700;
        flex-shrink: 0;
    }
    
    .moon-phase-info {
        flex: 1;
        min-width: 200px;
        text-align: center;
    }
    
    .moon-events-wrapper {
        flex: 1;
        min-width: 300px;
    }
    
    .moon-phase-name-link {
        text-decoration: none;
        color: inherit;
        transition: color 0.2s;
        display: inline-block;
    }
    
    .moon-phase-name-link:hover {
        color: #ff9800;
    }
    
    [data-theme="light"] .moon-phase-name-link:hover {
        color: #e29f2d;
    }
    
    .moon-phase-name {
        font-size: 1.25rem;
        display: inline;
        font-weight: 600;
        color: #fff;
        margin-bottom: 0.5rem;
        transition: color 0.2s;
    }
    
    [data-theme="light"] .moon-phase-name {
        color: #1e293b;
    }
    
    .moon-details {
        color: rgba(255, 255, 255, 0.8);
        font-size: 0.9rem;
    }
    
    [data-theme="light"] .moon-details {
        color: rgba(0, 0, 0, 0.8);
    }
    
    .moon-events-container {
        margin-top: 1.5rem;
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }
    
    .moon-event-card {
        display: flex;
        align-items: flex-start;
        gap: 1.25rem;
        padding: 1.5rem;
        background: linear-gradient(135deg, rgba(255, 152, 0, 0.12) 0%, rgba(255, 152, 0, 0.08) 100%);
        border: 1px solid rgba(255, 152, 0, 0.3);
        border-left: 4px solid #ff9800;
        border-radius: 12px;
        transition: all 0.3s ease;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
    }
    
    .moon-event-card:hover {
        background: linear-gradient(135deg, rgba(255, 152, 0, 0.18) 0%, rgba(255, 152, 0, 0.12) 100%);
        border-color: rgba(255, 152, 0, 0.5);
        transform: translateX(5px);
        box-shadow: 0 4px 12px rgba(255, 152, 0, 0.2);
    }
    
    [data-theme="light"] .moon-event-card {
        background: rgba(255, 152, 0, 0.05);
        border-color: rgba(255, 152, 0, 0.2);
        border-left-color: #e29f2d;
    }
    
    [data-theme="light"] .moon-event-card:hover {
        background: rgba(255, 152, 0, 0.1);
        border-color: rgba(255, 152, 0, 0.3);
    }
    
    .moon-event-image-container {
        width: 100px;
        height: 100px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        border-radius: 50%;
        background: rgba(0, 0, 0, 0.3);
        border: 3px solid rgba(255, 152, 0, 0.4);
        box-shadow: 0 2px 8px rgba(255, 152, 0, 0.2);
    }
    
    .moon-event-image {
        max-width: 100%;
        max-height: 100%;
        object-fit: cover;
        border-radius: 50%;
    }
    
    .moon-event-content {
        flex: 1;
    }
    
    .moon-event-name-link {
        text-decoration: none;
        color: inherit;
        transition: color 0.2s;
        display: inline-block;
    }
    
    .moon-event-name-link:hover {
        color: #ff9800;
    }
    
    [data-theme="light"] .moon-event-name-link:hover {
        color: #e29f2d;
    }
    
    .moon-event-name {
        font-size: 1.3rem;
        font-weight: 700;
        color: #ff9800;
        margin-bottom: 0.75rem;
        transition: color 0.2s;
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
    }
    
    [data-theme="light"] .moon-event-name {
        color: #e29f2d;
    }
    
    .moon-event-description {
        font-size: 0.95rem;
        color: rgba(255, 255, 255, 0.9);
        line-height: 1.6;
        margin-bottom: 1rem;
    }
    
    [data-theme="light"] .moon-event-description {
        color: rgba(0, 0, 0, 0.75);
    }
    
    .moon-event-details {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        margin-top: 0.75rem;
        padding-top: 0.75rem;
        border-top: 1px solid rgba(255, 152, 0, 0.2);
    }
    
    .moon-event-detail-item {
        font-size: 0.85rem;
        color: rgba(255, 255, 255, 0.8);
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
    
    [data-theme="light"] .moon-event-detail-item {
        color: rgba(0, 0, 0, 0.7);
    }
    
    .moon-event-detail-item i {
        color: #ff9800;
        width: 16px;
        text-align: center;
    }
    
    [data-theme="light"] .moon-event-detail-item i {
        color: #e29f2d;
    }
    
    .moon-event-detail-item strong {
        color: rgba(255, 255, 255, 0.95);
        font-weight: 600;
    }
    
    [data-theme="light"] .moon-event-detail-item strong {
        color: rgba(0, 0, 0, 0.85);
    }
    
    .moon-event-relative {
        color: rgba(255, 152, 0, 0.8);
        font-size: 0.8rem;
        font-style: italic;
        margin-left: 0.25rem;
    }
    
    [data-theme="light"] .moon-event-relative {
        color: #e29f2d;
    }
    
    .planets-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
        gap: 1rem;
    }
    
    .planet-card {
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 8px;
        padding: 1rem;
        transition: all 0.3s ease;
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
    }
    
    [data-theme="light"] .planet-card {
        background: rgba(0, 0, 0, 0.02);
        border-color: rgba(0, 0, 0, 0.15);
    }
    
    .planet-card:hover {
        border-color: rgba(255, 152, 0, 0.4);
        transform: translateY(-2px);
    }
    
    [data-theme="light"] .planet-card:hover {
        border-color: rgba(226, 159, 45, 0.5);
    }
    
    .planet-card.visible {
        border-left: 3px solid #4caf50;
    }
    
    .planet-card.not-visible {
        border-left: 3px solid rgba(255, 255, 255, 0.2);
        opacity: 0.6;
    }
    
    [data-theme="light"] .planet-card.not-visible {
        border-left-color: rgba(0, 0, 0, 0.2);
    }
    
    .planet-image-container {
        width: 100%;
        height: 150px;
        margin-bottom: 0.75rem;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        border-radius: 6px;
        background: rgba(0, 0, 0, 0.2);
    }
    
    .planet-image {
        max-width: 100%;
        max-height: 100%;
        object-fit: contain;
        border-radius: 6px;
    }
    
    .planet-name-link {
        text-decoration: none;
        color: inherit;
        transition: color 0.2s;
    }
    
    .planet-name-link:hover {
        color: #ff9800;
    }
    
    [data-theme="light"] .planet-name-link:hover {
        color: #e29f2d;
    }
    
    .planet-name {
        font-size: 1.1rem;
        font-weight: 600;
        color: #fff;
        margin-bottom: 0.5rem;
        transition: color 0.2s;
    }
    
    [data-theme="light"] .planet-name {
        color: #1e293b;
    }
    
    .planet-status {
        display: inline-block;
        padding: 0.25rem 0.75rem;
        border-radius: 12px;
        font-size: 0.8rem;
        font-weight: 500;
        margin-bottom: 0.5rem;
    }
    
    .status-visible {
        background: rgba(76, 175, 80, 0.3);
        color: #4caf50;
    }
    
    .status-not-visible {
        background: rgba(255, 255, 255, 0.1);
        color: rgba(255, 255, 255, 0.6);
    }
    
    [data-theme="light"] .status-not-visible {
        background: rgba(0, 0, 0, 0.1);
        color: rgba(0, 0, 0, 0.6);
    }
    
    .planet-details {
        font-size: 0.85rem;
        color: rgba(255, 255, 255, 0.7);
        line-height: 1.6;
    }
    
    [data-theme="light"] .planet-details {
        color: rgba(0, 0, 0, 0.7);
    }
    
    .planet-details strong {
        color: #fff;
    }
    
    [data-theme="light"] .planet-details strong {
        color: #1e293b;
    }
    
    .comets-list {
        display: flex;
        flex-wrap: wrap;
        gap: 1rem;
    }
    
    .comet-card-toolkit {
        flex: 0 0 calc(25% - 0.75rem);
        min-width: 200px;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-left: 3px solid #ff9800;
        border-radius: 8px;
        padding: 1rem;
        transition: all 0.3s ease;
    }
    
    .comet-card-toolkit:hover {
        transform: translateY(-2px);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
        border-color: rgba(255, 152, 0, 0.4);
    }
    
    [data-theme="light"] .comet-card-toolkit {
        background: rgba(0, 0, 0, 0.02);
        border-color: rgba(0, 0, 0, 0.15);
        border-left-color: #e29f2d;
    }
    
    .comet-image-container-toolkit {
        width: 100%;
        height: 120px;
        margin-bottom: 0.75rem;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        border-radius: 6px;
        background: rgba(0, 0, 0, 0.2);
    }
    
    .comet-image-toolkit {
        max-width: 100%;
        max-height: 100%;
        object-fit: contain;
        border-radius: 6px;
    }
    
    .comet-name-toolkit {
        font-size: 1rem;
        font-weight: 600;
        color: #fff;
        margin-bottom: 0.5rem;
        line-height: 1.3;
    }
    
    [data-theme="light"] .comet-name-toolkit {
        color: #1e293b;
    }
    
    .comet-name-link-toolkit {
        font-size: 1rem;
        font-weight: 600;
        color: #fff;
        margin-bottom: 0.5rem;
        line-height: 1.3;
        text-decoration: none;
        display: block;
        transition: color 0.2s;
    }
    
    .comet-name-link-toolkit:hover {
        color: #ff9800;
    }
    
    [data-theme="light"] .comet-name-link-toolkit {
        color: #1e293b;
    }
    
    [data-theme="light"] .comet-name-link-toolkit:hover {
        color: #e29f2d;
    }
    
    .comet-details-toolkit {
        font-size: 0.85rem;
        color: rgba(255, 255, 255, 0.8);
        line-height: 1.6;
    }
    
    [data-theme="light"] .comet-details-toolkit {
        color: rgba(0, 0, 0, 0.8);
    }
    
    .viewing-times {
        display: flex;
        flex-wrap: wrap;
        gap: 1rem;
    }
    
    .viewing-time-card-toolkit {
        flex: 1;
        min-width: 150px;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        padding: 0;
        background: rgba(0, 0, 0, 0.3);
        border-radius: 8px;
        border-left: 3px solid #ff9800;
        transition: all 0.3s ease;
        overflow: hidden;
    }
    
    .viewing-time-image-container {
        width: 100%;
        height: 120px;
        overflow: hidden;
        flex-shrink: 0;
    }
    
    .viewing-time-image {
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    
    .viewing-time-card-content-wrapper {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        padding: 1rem;
    }
    
    .viewing-time-card-toolkit:hover {
        transform: translateY(-2px);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
        border-color: rgba(255, 152, 0, 0.4);
    }
    
    [data-theme="light"] .viewing-time-card-toolkit {
        background: rgba(0, 0, 0, 0.02);
        border-color: rgba(0, 0, 0, 0.15);
        border-left-color: #e29f2d;
    }
    
    .viewing-time-icon {
        font-size: 1.5rem;
        color: #ff9800;
        flex-shrink: 0;
    }
    
    [data-theme="light"] .viewing-time-icon {
        color: #e29f2d;
    }
    
    .viewing-time-content {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
    }
    
    .viewing-time-label-toolkit {
        color: #fff;
        font-weight: 500;
        font-size: 0.9rem;
    }
    
    [data-theme="light"] .viewing-time-label-toolkit {
        color: #1e293b;
    }
    
    .viewing-time-value-toolkit {
        color: #ff9800;
        font-weight: 600;
        font-size: 0.95rem;
    }
    
    [data-theme="light"] .viewing-time-value-toolkit {
        color: #e29f2d;
    }
    
    @media (max-width: 768px) {
        .comet-card-toolkit {
            flex: 0 0 100%;
        }
        
        .viewing-time-card-toolkit {
            flex: 0 0 100%;
        }
    }
    
    .toolkit-btn-secondary {
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.2);
        color: rgba(255, 255, 255, 0.9);
        padding: 0.5rem 1rem;
        border-radius: 6px;
        font-size: 0.875rem;
        transition: all 0.3s ease;
    }
    
    [data-theme="light"] .toolkit-btn-secondary {
        background: rgba(0, 0, 0, 0.05);
        border-color: rgba(0, 0, 0, 0.2);
        color: rgba(0, 0, 0, 0.9);
    }
    
    .toolkit-btn-secondary:hover {
        background: rgba(255, 152, 0, 0.2);
        border-color: rgba(255, 152, 0, 0.4);
        color: #ff9800;
    }
    
    [data-theme="light"] .toolkit-btn-secondary:hover {
        background: rgba(226, 159, 45, 0.15);
        border-color: rgba(226, 159, 45, 0.4);
        color: #e29f2d;
    }
    
    .toolkit-btn-secondary:focus {
        box-shadow: 0 0 0 3px rgba(255, 152, 0, 0.25);
    }
    
    [data-theme="light"] .toolkit-btn-secondary:focus {
        box-shadow: 0 0 0 3px rgba(226, 159, 45, 0.25);
    }
    
    [data-theme="light"] .toolkit-btn-primary {
        background: rgba(226, 159, 45, 0.15);
        border-color: rgba(226, 159, 45, 0.4);
        color: #e29f2d;
    }
    
    [data-theme="light"] .toolkit-btn-primary:hover {
        background: rgba(226, 159, 45, 0.25);
        border-color: rgba(226, 159, 45, 0.6);
        color: #e29f2d;
    }
    
    .location-results-container {
        position: absolute;
        top: 100%;
        left: 0;
        right: 0;
        z-index: 1000;
        background: var(--bg-secondary);
        border: 1px solid var(--border-color);
        border-radius: 6px;
        margin-top: 0.25rem;
        max-height: 300px;
        overflow-y: auto;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
    }
    
    .location-results-list {
        padding: 0.5rem 0;
    }
    
    .location-result-item {
        padding: 0.75rem 1rem;
        cursor: pointer;
        transition: background-color 0.2s;
        color: var(--text-primary);
        border-bottom: 1px solid var(--border-color);
    }
    
    .location-result-item:last-child {
        border-bottom: none;
    }
    
    .location-result-item:hover {
        background-color: rgba(255, 152, 0, 0.1);
    }
    
    .location-result-item i {
        color: #ff9800;
    }
    
    [data-theme="light"] .location-result-item i {
        color: #e29f2d;
    }
    
    @media (max-width: 768px) {
        .planets-grid {
            grid-template-columns: 1fr;
        }
        
        .moon-display {
            flex-direction: column;
            text-align: center;
        }
        
        .comet-card-toolkit {
            flex: 0 0 calc(50% - 0.5rem);
        }
        
        .viewing-time-card-toolkit {
            flex: 0 0 100%;
        }
        
        .planet-image-container {
            height: 120px;
        }
    }
</style>

