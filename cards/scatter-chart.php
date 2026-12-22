<?php
/**
 * Scatter Chart Card Content
 * This file contains the card body content for the Scatter Chart card
 */
?>
<div class="mb-3">
    <div class="d-flex justify-content-center align-items-center mb-2">
        <div class="btn-group btn-group-sm" role="group" aria-label="Chart type selector">
            <input type="radio" class="btn-check" name="chart-type" id="chart-type-scatter" value="scatter" checked>
            <label class="btn btn-outline-success" for="chart-type-scatter" title="Scatter Plot - Individual data points">
                <i class="fas fa-circle"></i> Scatter
            </label>
            
            <input type="radio" class="btn-check" name="chart-type" id="chart-type-density" value="density">
            <label class="btn btn-outline-success" for="chart-type-density" title="Density Heatmap - Shows data density">
                <i class="fas fa-chart-area"></i> Density
            </label>
            
            <input type="radio" class="btn-check" name="chart-type" id="chart-type-box" value="box">
            <label class="btn btn-outline-success" for="chart-type-box" title="Box Plot - Distribution by ranges">
                <i class="fas fa-chart-bar"></i> Box Plot
            </label>
            
            <input type="radio" class="btn-check" name="chart-type" id="chart-type-trend" value="trend">
            <label class="btn btn-outline-success" for="chart-type-trend" title="Trend Line - Shows correlation with regression line">
                <i class="fas fa-chart-line"></i> Trend
            </label>
        </div>
    </div>
    <div class="text-center mb-2">
        <small class="text-muted" id="scatter-chart-timeframe">
            <i class="fas fa-calendar-alt"></i> Loading timeframe...
        </small>
    </div>
</div>
<div class="row g-3 mb-0">
    <div class="col-md-6">
        <h6 class="mb-2 text-center">
            <span style="color: #ef4444;"><i class="fas fa-chart-scatter"></i> <span class="glossary-term-highlight" data-glossary-key="kp_index">Kp Index</span> vs <span class="glossary-term-highlight" data-glossary-key="magnitude">Magnitude</span></span>
        </h6>
        <div class="chart-container" style="position: relative; height: 250px;">
            <canvas id="scatter-chart-kp"></canvas>
        </div>
        <p class="small text-muted text-center mt-1 mb-0">
            <span class="glossary-term-highlight" data-glossary-key="kp_index">Kp Index</span> measures geomagnetic activity on a scale from 0 (quiet) to 9 (extreme storm)
        </p>
    </div>
    <div class="col-md-6">
        <h6 class="mb-2 text-center">
            <span style="color: #2563eb;"><i class="fas fa-wind"></i> <span class="glossary-term-highlight" data-glossary-key="solar_wind">Solar Wind Speed</span> vs <span class="glossary-term-highlight" data-glossary-key="magnitude">Magnitude</span></span>
        </h6>
        <div class="chart-container" style="position: relative; height: 250px;">
            <canvas id="scatter-chart-wind"></canvas>
        </div>
        <p class="small text-muted text-center mt-1 mb-0">
            <span class="glossary-term-highlight" data-glossary-key="solar_wind">Solar wind speed</span> is measured in km/s, typically ranging from 300-1000 km/s
        </p>
    </div>
</div>
<div class="mt-3">
    <div class="alert alert-info mb-0" role="alert">
        <h6 class="alert-heading mb-0 d-flex justify-content-between align-items-center" style="cursor: pointer;" data-bs-toggle="collapse" data-bs-target="#scatter-info-content" aria-expanded="false" aria-controls="scatter-info-content">
            <span>
                <i class="fas fa-info-circle"></i> Understanding These Charts
            </span>
            <i class="fas fa-chevron-down collapse-arrow"></i>
        </h6>
        <div class="collapse" id="scatter-info-content">
            <div class="mt-2">
                <p class="mb-2">
                    <strong>What you're seeing:</strong> These charts show correlations between solar activity and earthquake magnitude. 
                    Each chart displays a separate relationship:
                </p>
                <ul class="mb-2">
                    <li>
                        <strong>Kp Index vs Magnitude:</strong> 
                        Shows the relationship between geomagnetic activity (Kp Index, scale 0-9) and earthquake magnitude. 
                        The Kp Index measures geomagnetic storm intensity, with higher values indicating stronger geomagnetic disturbances.
                    </li>
                    <li>
                        <strong><span class="glossary-term-highlight" data-glossary-key="solar_wind">Solar Wind Speed</span> vs Magnitude:</strong> 
                        Shows the relationship between solar wind speed (typically 300-1000 km/s) and earthquake magnitude. 
                        Solar wind speed is measured in kilometers per second and represents the velocity of particles streaming from the Sun.
                    </li>
                </ul>
                <p class="mb-0 small">
                    <strong>How to interpret:</strong> Each point represents an earthquake at a specific magnitude (Y-axis) that occurred during a period with specific solar activity (X-axis). 
                    The patterns in these charts may reveal correlations between solar activity and seismic events.
                </p>
            </div>
        </div>
    </div>
</div>

