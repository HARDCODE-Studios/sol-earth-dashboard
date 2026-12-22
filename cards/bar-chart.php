<?php
/**
 * Bar Chart Card Content
 * This file contains the card body content for the Bar Chart card
 */
?>
<div class="mb-3">
    <div class="d-flex justify-content-center align-items-center mb-2">
        <div class="btn-group btn-group-sm" role="group" aria-label="Chart type selector">
            <input type="radio" class="btn-check" name="bar-chart-type" id="bar-chart-type-bar" value="bar" checked>
            <label class="btn btn-outline-success" for="bar-chart-type-bar" title="Bar Chart - Vertical bars">
                <i class="fas fa-chart-bar"></i> Bar
            </label>
            
            <input type="radio" class="btn-check" name="bar-chart-type" id="bar-chart-type-horizontal" value="horizontal">
            <label class="btn btn-outline-success" for="bar-chart-type-horizontal" title="Horizontal Bar Chart - Horizontal bars">
                <i class="fas fa-chart-bar"></i> Horizontal
            </label>
            
            <input type="radio" class="btn-check" name="bar-chart-type" id="bar-chart-type-pie" value="pie">
            <label class="btn btn-outline-success" for="bar-chart-type-pie" title="Pie Chart - Circular segments">
                <i class="fas fa-chart-pie"></i> Pie
            </label>
            
            <input type="radio" class="btn-check" name="bar-chart-type" id="bar-chart-type-trend" value="trend">
            <label class="btn btn-outline-success" for="bar-chart-type-trend" title="Trend Line - Sun-facing earthquakes over time with flare/CME markers">
                <i class="fas fa-chart-line"></i> Trend
            </label>
        </div>
    </div>
    <div class="text-center mb-2">
        <small class="text-muted" id="bar-chart-timeframe">
            <i class="fas fa-calendar-alt"></i> Loading timeframe...
        </small>
    </div>
</div>
<div class="chart-container">
    <canvas id="bar-chart"></canvas>
</div>

