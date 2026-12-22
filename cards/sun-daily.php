<?php
/**
 * The Sun Daily Card Content
 * This file contains the card body content for The Sun Daily card
 */
?>
<div class="row g-0" style="min-height: 600px;">
    <!-- Left: Video Player (50%) -->
    <div class="col-md-6" style="padding: 0;">
        <div id="sun-daily-video-container" style="width: 100%; height: 100%; min-height: 600px; background-color: #000; display: flex; align-items: center; justify-content: center;">
            <div class="text-center text-white p-4">
                <i class="fas fa-spinner fa-spin fa-2x mb-3"></i>
                <p>Loading daily synoptic video...</p>
            </div>
        </div>
    </div>
    
    <!-- Right: Solar Data & Date Selector (50%) -->
    <div class="col-md-6 sun-daily-right-panel" style="padding: 1.5rem;">
        <!-- Date Selector -->
        <div class="sun-daily-date-selector mb-4">
            <label class="sun-daily-label">
                <i class="fas fa-calendar-alt"></i>Select Date
            </label>
            <div class="sun-daily-date-inputs">
                <div class="sun-daily-date-field">
                    <label class="sun-daily-field-label">Year</label>
                    <input type="number" id="sun-daily-year" class="sun-daily-date-input" placeholder="YYYY" min="2020" max="2099">
                </div>
                <span class="sun-daily-date-separator">/</span>
                <div class="sun-daily-date-field">
                    <label class="sun-daily-field-label">Month</label>
                    <input type="number" id="sun-daily-month" class="sun-daily-date-input" placeholder="MM" min="1" max="12">
                </div>
                <span class="sun-daily-date-separator">/</span>
                <div class="sun-daily-date-field">
                    <label class="sun-daily-field-label">Day</label>
                    <input type="number" id="sun-daily-day" class="sun-daily-date-input" placeholder="DD" min="1" max="31">
                </div>
            </div>
        </div>
        
        <!-- Solar Data Display -->
        <div id="sun-daily-data" class="sun-daily-data-container">
            <div class="text-center text-muted py-4">
                <i class="fas fa-spinner fa-spin"></i> Loading solar data...
            </div>
        </div>
    </div>
    
    <style>
        /* Sun Daily Card Styling - Theme-aware */
        .sun-daily-right-panel {
            color: var(--text-primary);
            background: linear-gradient(135deg, var(--bg-card) 0%, var(--bg-secondary) 100%);
        }
        
        /* Date Selector Styling */
        .sun-daily-date-selector {
            padding: 1.25rem;
            background: var(--bg-secondary);
            border-radius: 8px;
            border: 1px solid var(--border-color);
            transition: all 0.3s ease;
        }
        
        .sun-daily-date-selector:hover {
            border-color: var(--warning-color);
            background: var(--bg-light);
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
        }
        
        [data-theme="dark"] .sun-daily-date-selector:hover {
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
        }
        
        .sun-daily-label {
            display: flex;
            align-items: center;
            font-weight: 600;
            font-size: 0.875rem;
            color: var(--text-primary);
            text-transform: uppercase;
            letter-spacing: 0.5px;
            margin-bottom: 1rem;
        }
        
        .sun-daily-label i {
            color: var(--warning-color);
            font-size: 0.9rem;
            margin-right: 0.5rem;
        }
        
        .sun-daily-date-inputs {
            display: flex;
            align-items: flex-end;
            gap: 0.75rem;
        }
        
        .sun-daily-date-field {
            display: flex;
            flex-direction: column;
            gap: 0.375rem;
            flex: 1;
            min-width: 0;
        }
        
        .sun-daily-field-label {
            font-size: 0.75rem;
            font-weight: 500;
            color: var(--text-muted);
            text-transform: uppercase;
            letter-spacing: 0.5px;
            margin: 0;
        }
        
        .sun-daily-date-input {
            width: 100%;
            padding: 0.625rem 0.875rem;
            background: var(--bg-primary);
            border: 2px solid var(--border-color);
            border-radius: 6px;
            color: var(--text-primary);
            font-size: 0.95rem;
            font-weight: 600;
            text-align: center;
            transition: all 0.3s ease;
            appearance: textfield;
            -moz-appearance: textfield;
        }
        
        .sun-daily-date-input::-webkit-outer-spin-button,
        .sun-daily-date-input::-webkit-inner-spin-button {
            -webkit-appearance: none;
            margin: 0;
        }
        
        .sun-daily-date-input:focus {
            outline: none;
            border-color: var(--warning-color);
            background: var(--bg-light);
            box-shadow: 0 0 0 3px rgba(226, 159, 45, 0.25);
        }
        
        .sun-daily-date-input:hover {
            border-color: var(--warning-color);
            background: var(--bg-light);
        }
        
        .sun-daily-date-input::placeholder {
            color: var(--text-muted);
            opacity: 0.6;
            font-weight: 400;
        }
        
        .sun-daily-date-separator {
            color: var(--text-muted);
            font-weight: 600;
            font-size: 1.25rem;
            line-height: 1;
            padding-bottom: 0.625rem;
            opacity: 0.7;
        }
        
        /* Solar Data Section Styling */
        .sun-daily-data-container {
            height: calc(100vh - 250px);
            min-height: 400px;
            overflow-y: auto;
            padding-right: 0.5rem;
        }
        
        .sun-daily-data-container::-webkit-scrollbar {
            width: 6px;
        }
        
        .sun-daily-data-container::-webkit-scrollbar-track {
            background: var(--bg-secondary);
            border-radius: 3px;
        }
        
        .sun-daily-data-container::-webkit-scrollbar-thumb {
            background: var(--warning-color);
            border-radius: 3px;
            opacity: 0.5;
        }
        
        .sun-daily-data-container::-webkit-scrollbar-thumb:hover {
            opacity: 0.7;
        }
        
        .sun-daily-section {
            padding: 1rem;
            background: var(--bg-secondary);
            border-radius: 8px;
            border-left: 3px solid transparent;
            transition: all 0.3s ease;
            margin-bottom: 1rem;
        }
        
        .sun-daily-section:hover {
            background: var(--bg-light);
            border-left-color: var(--warning-color);
        }
        
        .sun-daily-section-title {
            font-size: 0.95rem;
            font-weight: 600;
            color: var(--text-primary);
            text-transform: uppercase;
            letter-spacing: 0.5px;
            margin-bottom: 0.75rem;
        }
        
        .text-orange {
            color: var(--warning-color) !important;
        }
        
        /* Flare Styling */
        .sun-daily-flares {
            margin: 0;
        }
        
        .sun-daily-flare-item {
            display: flex;
            align-items: center;
            gap: 0.75rem;
            padding: 0.5rem 0.75rem;
            border-radius: 6px;
            transition: all 0.2s ease;
        }
        
        .sun-daily-flare-item.sun-daily-clickable {
            cursor: pointer;
        }
        
        .sun-daily-flare-item.sun-daily-clickable:hover {
            background: var(--bg-light);
            transform: translateX(5px);
        }
        
        [data-theme="dark"] .sun-daily-flare-item.sun-daily-clickable:hover {
            background: rgba(226, 159, 45, 0.15);
        }
        
        .sun-daily-flare-badge {
            background: linear-gradient(135deg, #dc3545 0%, #c82333 100%);
            color: #fff;
            font-weight: 600;
            font-size: 0.85rem;
            padding: 0.4rem 0.7rem;
            border-radius: 4px;
            box-shadow: 0 2px 4px rgba(220, 53, 69, 0.3);
        }
        
        .sun-daily-flare-time {
            color: var(--text-primary);
            opacity: 0.9;
            font-size: 0.9rem;
            font-weight: 500;
        }
        
        /* CME Styling */
        .sun-daily-cmes {
            margin: 0;
        }
        
        .sun-daily-cme-item {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 0.5rem 0.75rem;
            border-radius: 6px;
            transition: all 0.2s ease;
        }
        
        .sun-daily-cme-item.sun-daily-clickable {
            cursor: pointer;
        }
        
        .sun-daily-cme-item.sun-daily-clickable:hover {
            background: var(--bg-light);
            transform: translateX(5px);
        }
        
        [data-theme="dark"] .sun-daily-cme-item.sun-daily-clickable:hover {
            background: rgba(226, 159, 45, 0.15);
        }
        
        .sun-daily-cme-speed {
            color: var(--text-primary);
            font-weight: 500;
            font-size: 0.9rem;
        }
        
        .sun-daily-cme-time {
            color: var(--text-muted);
            font-size: 0.85rem;
        }
        
        /* Kp Index Styling */
        .sun-daily-kp-badge {
            background: linear-gradient(135deg, #17a2b8 0%, #138496 100%);
            color: #fff;
            font-weight: 600;
            font-size: 1rem;
            padding: 0.5rem 1rem;
            border-radius: 6px;
            box-shadow: 0 2px 4px rgba(23, 162, 184, 0.3);
        }
        
        /* Solar Wind Styling */
        .sun-daily-value {
            color: var(--success-color);
            font-weight: 600;
        }
        
        /* Video Speed Controls */
        .sun-daily-speed-controls {
            position: absolute;
            bottom: 20px;
            left: 50%;
            transform: translateX(-50%);
            background: rgba(0, 0, 0, 0.85);
            backdrop-filter: blur(10px);
            border-radius: 8px;
            padding: 0.75rem 1rem;
            display: flex;
            align-items: center;
            gap: 0.75rem;
            opacity: 0;
            visibility: hidden;
            transition: all 0.3s ease;
            z-index: 10;
            border: 1px solid rgba(255, 255, 255, 0.1);
        }
        
        [data-theme="light"] .sun-daily-speed-controls {
            background: rgba(255, 255, 255, 0.95);
            border: 1px solid rgba(0, 0, 0, 0.1);
        }
        
        .sun-daily-speed-controls.visible {
            opacity: 1;
            visibility: visible;
        }
        
        .sun-daily-speed-label {
            color: #fff;
            font-size: 0.85rem;
            font-weight: 600;
            white-space: nowrap;
        }
        
        [data-theme="light"] .sun-daily-speed-label {
            color: var(--text-primary);
        }
        
        .sun-daily-speed-buttons {
            display: flex;
            gap: 0.4rem;
            align-items: center;
        }
        
        .sun-daily-speed-btn {
            background: rgba(255, 255, 255, 0.1);
            border: 1px solid rgba(255, 255, 255, 0.2);
            color: #fff;
            padding: 0.4rem 0.7rem;
            border-radius: 4px;
            font-size: 0.8rem;
            font-weight: 500;
            cursor: pointer;
            transition: all 0.2s ease;
            white-space: nowrap;
        }
        
        [data-theme="light"] .sun-daily-speed-btn {
            background: rgba(0, 0, 0, 0.05);
            border: 1px solid rgba(0, 0, 0, 0.1);
            color: var(--text-primary);
        }
        
        .sun-daily-speed-btn:hover {
            background: rgba(255, 152, 0, 0.3);
            border-color: rgba(255, 152, 0, 0.5);
            transform: translateY(-1px);
        }
        
        [data-theme="light"] .sun-daily-speed-btn:hover {
            background: rgba(226, 159, 45, 0.2);
            border-color: var(--warning-color);
        }
        
        .sun-daily-speed-btn.active {
            background: linear-gradient(135deg, #ff9800 0%, #f57c00 100%);
            border-color: #ff9800;
            color: #fff;
            box-shadow: 0 2px 8px rgba(255, 152, 0, 0.4);
        }
        
        [data-theme="light"] .sun-daily-speed-btn.active {
            background: linear-gradient(135deg, var(--warning-color) 0%, #d68910 100%);
        }
        
        .sun-daily-speed-btn:active {
            transform: translateY(0);
        }
        
        /* Responsive adjustments */
        @media (max-width: 768px) {
            .sun-daily-date-inputs {
                gap: 0.5rem;
            }
            
            .sun-daily-date-field {
                flex: 1 1 calc(33.333% - 0.5rem);
                min-width: 70px;
            }
            
            .sun-daily-date-input {
                padding: 0.5rem 0.625rem;
                font-size: 0.875rem;
            }
            
            .sun-daily-date-separator {
                font-size: 1rem;
                padding-bottom: 0.5rem;
            }
            
            .sun-daily-field-label {
                font-size: 0.7rem;
            }
            
            .sun-daily-right-panel {
                padding: 1rem;
            }
            
            .sun-daily-speed-controls {
                bottom: 10px;
                padding: 0.5rem 0.75rem;
                flex-wrap: wrap;
                max-width: 90%;
            }
            
            .sun-daily-speed-label {
                width: 100%;
                text-align: center;
                margin-bottom: 0.25rem;
            }
            
            .sun-daily-speed-buttons {
                justify-content: center;
                flex-wrap: wrap;
            }
            
            .sun-daily-speed-btn {
                padding: 0.3rem 0.5rem;
                font-size: 0.75rem;
            }
        }
    </style>
</div>

