<?php
/**
 * Weather Integration Card Content
 * Displays local weather information based on user's location
 */
?>
<div id="weather-integration-container">
    <div id="weather-loading" class="text-center py-4">
        <i class="fas fa-spinner fa-spin fa-2x text-muted"></i>
        <p class="text-muted mt-2">Loading weather data...</p>
    </div>
    
    <div id="weather-content" style="display: none;">
        <div class="row">
            <div class="col-md-6">
                <div class="text-center mb-4">
                    <h4 id="weather-location" class="mb-3">-</h4>
                    <div class="d-flex align-items-center justify-content-center mb-3">
                        <div id="weather-icon-container" class="me-3">
                            <i class="fas fa-sun fa-4x text-warning"></i>
                        </div>
                        <div>
                            <h2 id="weather-temperature" class="mb-0">-°</h2>
                            <small id="weather-description" class="text-muted">-</small>
                        </div>
                    </div>
                    <div id="weather-feels-like" class="text-muted mb-2">
                        <small><span class="glossary-term-highlight" data-glossary-key="temperature">Feels like</span>: <span id="weather-feels-like-value">-°</span></small>
                    </div>
                </div>
            </div>
            
            <div class="col-md-6">
                <div class="row g-2">
                    <div class="col-6">
                        <div class="p-3 rounded text-center" style="background-color: var(--bg-light);">
                            <div class="text-muted small mb-1">
                                <i class="fas fa-tint"></i> <span class="glossary-term-highlight" data-glossary-key="humidity">Humidity</span>
                            </div>
                            <div class="fw-bold" id="weather-humidity">-</div>
                        </div>
                    </div>
                    <div class="col-6">
                        <div class="p-3 rounded text-center" style="background-color: var(--bg-light);">
                            <div class="text-muted small mb-1">
                                <i class="fas fa-wind"></i> <span class="glossary-term-highlight" data-glossary-key="wind_speed">Wind</span>
                            </div>
                            <div class="fw-bold" id="weather-wind">-</div>
                        </div>
                    </div>
                    <div class="col-6">
                        <div class="p-3 rounded text-center" style="background-color: var(--bg-light);">
                            <div class="text-muted small mb-1">
                                <i class="fas fa-eye"></i> <span class="glossary-term-highlight" data-glossary-key="visibility">Visibility</span>
                            </div>
                            <div class="fw-bold" id="weather-visibility">-</div>
                        </div>
                    </div>
                    <div class="col-6">
                        <div class="p-3 rounded text-center" style="background-color: var(--bg-light);">
                            <div class="text-muted small mb-1">
                                <i class="fas fa-thermometer-half"></i> <span class="glossary-term-highlight" data-glossary-key="atmospheric_pressure">Pressure</span>
                            </div>
                            <div class="fw-bold" id="weather-pressure">-</div>
                        </div>
                    </div>
                </div>
                
                <div class="mt-3">
                    <small class="text-muted">
                        <i class="fas fa-clock"></i> Updated: <span id="weather-updated">-</span>
                    </small>
                </div>
            </div>
        </div>
        
        <div class="mt-3 alert alert-info mb-0">
            <small>
                <i class="fas fa-info-circle"></i> Weather data is automatically fetched based on your device's location. 
                Click "Location" to refresh and get your current location again.
            </small>
        </div>
    </div>
    
    <div id="weather-error" class="alert alert-warning text-center py-4" style="display: none;">
        <p id="weather-error-message">Failed to load weather data.</p>
        <div id="weather-error-details" class="mt-2 small text-muted" style="display: none;"></div>
        <button class="btn btn-sm btn-primary mt-2" id="btn-retry-weather">Retry</button>
    </div>
</div>

