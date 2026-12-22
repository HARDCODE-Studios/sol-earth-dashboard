<?php
/**
 * Sun Perspectives Card Content
 * This file contains the card body content for the Sun Perspectives synchronized GIF viewer
 */
?>
<!-- Top Controls Bar -->
<div class="sun-perspectives-controls-bar">
    <!-- Date Selector -->
    <div class="sun-perspectives-date-selector">
        <div class="sun-perspectives-date-wrapper">
            <label class="sun-perspectives-date-label">
                <i class="fas fa-calendar-alt me-2"></i>Date
            </label>
            <div class="sun-perspectives-date-inputs">
                <div class="sun-perspectives-date-field">
                    <input type="number" id="sun-perspectives-year" class="sun-perspectives-date-input" placeholder="YYYY" min="2020" max="2099">
                </div>
                <span class="sun-perspectives-date-separator">/</span>
                <div class="sun-perspectives-date-field">
                    <input type="number" id="sun-perspectives-month" class="sun-perspectives-date-input" placeholder="MM" min="1" max="12">
                </div>
                <span class="sun-perspectives-date-separator">/</span>
                <div class="sun-perspectives-date-field">
                    <input type="number" id="sun-perspectives-day" class="sun-perspectives-date-input" placeholder="DD" min="1" max="31">
                </div>
            </div>
        </div>
    </div>
    
    <!-- Playback Controls -->
    <div class="sun-perspectives-playback-controls">
        <button id="sun-perspectives-play-pause" class="btn btn-sm btn-primary sun-perspectives-play-btn">
            <i class="fas fa-play"></i> Play
        </button>
        <div class="btn-group sun-perspectives-speed-group" role="group">
            <button type="button" class="btn btn-sm btn-outline-secondary sun-perspectives-speed" data-speed="0.5">x0.5</button>
            <button type="button" class="btn btn-sm btn-outline-secondary sun-perspectives-speed active" data-speed="1.0">x1.0</button>
            <button type="button" class="btn btn-sm btn-outline-secondary sun-perspectives-speed" data-speed="2.5">x2.5</button>
        </div>
        <div id="sun-perspectives-time" class="sun-perspectives-time-display">
            <i class="fas fa-clock me-1"></i><span id="sun-perspectives-time-display">--:--:--</span>
        </div>
    </div>
</div>

<!-- GIF Grid Container -->
<div id="sun-perspectives-grid">
    <div style="width: 100%; text-align: center; padding: 3rem 1rem; color: var(--text-muted);">
        <i class="fas fa-spinner fa-spin fa-2x mb-3"></i>
        <p>Loading solar perspectives...</p>
    </div>
</div>

