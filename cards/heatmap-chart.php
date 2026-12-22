<?php
/**
 * Heatmap Chart Card Content
 * This file contains the card body content for the Heatmap Chart card
 */
?>
<div class="mb-3">
    <div class="d-flex justify-content-center align-items-center mb-2">
        <div class="btn-group btn-group-sm" role="group" aria-label="Chart type selector">
            <input type="radio" class="btn-check" name="heatmap-chart-type" id="heatmap-chart-type-bubble" value="bubble" checked>
            <label class="btn btn-outline-success" for="heatmap-chart-type-bubble" title="Correlation Heatmap - Shows frequency of earthquakes at different Kp Index and Magnitude combinations">
                <i class="fas fa-chart-area"></i> Correlation
            </label>
            
            <input type="radio" class="btn-check" name="heatmap-chart-type" id="heatmap-chart-type-timeseries" value="timeseries">
            <label class="btn btn-outline-success" for="heatmap-chart-type-timeseries" title="Time Series - Shows Magnitude and Kp Index over time">
                <i class="fas fa-chart-line"></i> Time Series
            </label>
        </div>
    </div>
    <div class="text-center mb-2">
        <small class="text-muted" id="heatmap-chart-timeframe">
            <i class="fas fa-calendar-alt"></i> Loading timeframe...
        </small>
    </div>
</div>
<div class="chart-container">
    <canvas id="heatmap-chart"></canvas>
</div>
<div class="mt-3">
    <div class="alert alert-info mb-0" role="alert">
        <h6 class="alert-heading mb-0 d-flex justify-content-between align-items-center" style="cursor: pointer;" data-bs-toggle="collapse" data-bs-target="#heatmap-info-content" aria-expanded="false" aria-controls="heatmap-info-content">
            <span>
                <i class="fas fa-info-circle"></i> Understanding the Correlation Heat Map
            </span>
            <i class="fas fa-chevron-down collapse-arrow"></i>
        </h6>
        <div class="collapse" id="heatmap-info-content">
            <div class="mt-2">
                <p class="mb-2">
                    <strong>What you're seeing:</strong> This heatmap visualizes the correlation between <span class="glossary-term-highlight" data-glossary-key="kp_index">Kp Index</span> (geomagnetic activity) and earthquake magnitude. The chart shows how frequently earthquakes of different magnitudes occur during periods of varying geomagnetic activity.
                </p>
                <ul class="mb-2">
                    <li>
                        <strong>X-axis (Kp Index):</strong> Measures geomagnetic activity on a scale from 0 (quiet) to 9 (extreme storm). Higher values indicate stronger geomagnetic disturbances caused by solar activity.
                    </li>
                    <li>
                        <strong>Y-axis (Earthquake Magnitude):</strong> The Richter scale magnitude of earthquakes, typically ranging from 2.5 to 5.5+ in this dataset.
                    </li>
                    <li>
                        <strong>Visualization:</strong> The size/intensity of each point represents the frequency of earthquakes occurring at that specific combination of Kp Index and magnitude. Larger or more intense areas indicate more frequent correlations.
                    </li>
                </ul>
                <p class="mb-0 small">
                    <strong>How to interpret:</strong> Patterns in this heatmap may reveal relationships between geomagnetic activity and seismic events. Clusters of high frequency suggest potential correlations between solar activity and earthquake occurrence at specific magnitude levels.
                </p>
            </div>
        </div>
    </div>
</div>

