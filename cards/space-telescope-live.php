<?php
/**
 * Space Telescope Live Card Content
 * Shows what Hubble and Webb Space Telescopes are currently observing
 */
?>
<div class="space-telescope-container" style="padding: 1.5rem;">
    <div class="row g-4">
        <!-- Hubble Space Telescope -->
        <div class="col-12 col-md-6">
            <div class="telescope-card">
                <div class="telescope-header">
                    <div class="telescope-icon hubble-icon">
                        <i class="fas fa-satellite"></i>
                    </div>
                    <div class="telescope-info">
                        <h5 class="telescope-name">Hubble Space Telescope</h5>
                        <p class="telescope-subtitle">What is Hubble observing now?</p>
                    </div>
                </div>
                <div class="telescope-content">
                    <div id="hubble-viewer" class="telescope-viewer">
                        <div class="telescope-loading">
                            <i class="fas fa-spinner fa-spin fa-2x mb-3"></i>
                            <p>Loading Hubble view...</p>
                        </div>
                    </div>
                    <div class="telescope-actions mt-3">
                        <a href="https://spacetelescopelive.org/hubble" target="_blank" class="btn btn-primary btn-sm w-100">
                            <i class="fas fa-external-link-alt"></i> Open Full Hubble View
                        </a>
                    </div>
                </div>
            </div>
        </div>
        
        <!-- Webb Space Telescope -->
        <div class="col-12 col-md-6">
            <div class="telescope-card">
                <div class="telescope-header">
                    <div class="telescope-icon webb-icon">
                        <i class="fas fa-satellite-dish"></i>
                    </div>
                    <div class="telescope-info">
                        <h5 class="telescope-name">Webb Space Telescope</h5>
                        <p class="telescope-subtitle">What is Webb observing now?</p>
                    </div>
                </div>
                <div class="telescope-content">
                    <div id="webb-viewer" class="telescope-viewer">
                        <div class="telescope-loading">
                            <i class="fas fa-spinner fa-spin fa-2x mb-3"></i>
                            <p>Loading Webb view...</p>
                        </div>
                    </div>
                    <div class="telescope-actions mt-3">
                        <a href="https://spacetelescopelive.org/webb" target="_blank" class="btn btn-primary btn-sm w-100" id="webb-full-link">
                            <i class="fas fa-external-link-alt"></i> Open Full Webb View
                        </a>
                    </div>
                </div>
            </div>
        </div>
        
        <!-- Info Section -->
        <div class="col-12">
            <div class="telescope-info-section">
                <h6><i class="fas fa-info-circle"></i> About Live Telescope Views</h6>
                <p>These views show what the Hubble and Webb Space Telescopes are currently observing in real-time. The telescopes are operated by NASA and ESA, providing unprecedented views of the universe.</p>
                <div class="row mt-3">
                    <div class="col-md-6">
                        <strong>Hubble Space Telescope:</strong>
                        <ul>
                            <li>Launched in 1990</li>
                            <li>Visible, ultraviolet, and near-infrared observations</li>
                            <li>Over 1.5 million observations to date</li>
                        </ul>
                    </div>
                    <div class="col-md-6">
                        <strong>Webb Space Telescope:</strong>
                        <ul>
                            <li>Launched in 2021</li>
                            <li>Infrared observations of distant galaxies</li>
                            <li>Successor to Hubble with enhanced capabilities</li>
                        </ul>
                    </div>
                </div>
            </div>
        </div>
    </div>
</div>

<style>
    .space-telescope-container {
        min-height: 600px;
    }
    
    .telescope-card {
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 12px;
        padding: 1.5rem;
        height: 100%;
        display: flex;
        flex-direction: column;
        transition: all 0.3s ease;
    }
    
    .telescope-card:hover {
        border-color: rgba(255, 152, 0, 0.4);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
    }
    
    .telescope-header {
        display: flex;
        align-items: center;
        gap: 1rem;
        margin-bottom: 1.5rem;
        padding-bottom: 1rem;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    }
    
    .telescope-icon {
        width: 60px;
        height: 60px;
        border-radius: 12px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.5rem;
        color: #fff;
        flex-shrink: 0;
    }
    
    .hubble-icon {
        background: linear-gradient(135deg, #4a90e2 0%, #357abd 100%);
    }
    
    .webb-icon {
        background: linear-gradient(135deg, #ff6b35 0%, #e55a2b 100%);
    }
    
    .telescope-info {
        flex: 1;
    }
    
    .telescope-name {
        color: #fff;
        font-weight: 600;
        margin: 0;
        font-size: 1.25rem;
    }
    
    .telescope-subtitle {
        color: rgba(255, 255, 255, 0.7);
        margin: 0.25rem 0 0 0;
        font-size: 0.9rem;
    }
    
    .telescope-content {
        flex: 1;
        display: flex;
        flex-direction: column;
    }
    
    .telescope-viewer {
        flex: 1;
        min-height: 400px;
        background: #000;
        border-radius: 8px;
        position: relative;
        overflow: hidden;
        border: 2px solid rgba(255, 255, 255, 0.1);
    }
    
    .telescope-viewer iframe {
        width: 100%;
        height: 100%;
        border: none;
    }
    
    .telescope-loading {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        text-align: center;
        color: rgba(255, 255, 255, 0.7);
    }
    
    .telescope-preview {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        background: linear-gradient(135deg, rgba(0, 0, 0, 0.5) 0%, rgba(0, 0, 0, 0.3) 100%);
    }
    
    .telescope-preview-content {
        text-align: center;
        color: rgba(255, 255, 255, 0.9);
        padding: 2rem;
    }
    
    .telescope-preview-content h5 {
        color: #fff;
        margin: 1rem 0 0.5rem 0;
        font-weight: 600;
    }
    
    .telescope-preview-content p {
        margin: 0.5rem 0;
        color: rgba(255, 255, 255, 0.8);
    }
    
    .telescope-actions {
        display: flex;
        gap: 0.5rem;
    }
    
    .telescope-info-section {
        background: rgba(255, 255, 255, 0.03);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 8px;
        padding: 1.5rem;
        color: rgba(255, 255, 255, 0.9);
    }
    
    .telescope-info-section h6 {
        color: #ff9800;
        margin-bottom: 1rem;
        font-weight: 600;
    }
    
    .telescope-info-section ul {
        margin: 0.5rem 0;
        padding-left: 1.5rem;
    }
    
    .telescope-info-section li {
        margin: 0.25rem 0;
    }
    
    /* Light theme styles */
    [data-theme="light"] .telescope-card {
        background: var(--bg-card);
        border: 1px solid var(--border-color);
    }
    
    [data-theme="light"] .telescope-card:hover {
        border-color: var(--primary-color);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
    }
    
    [data-theme="light"] .telescope-header {
        border-bottom: 1px solid var(--border-color);
    }
    
    [data-theme="light"] .telescope-name {
        color: var(--text-primary);
    }
    
    [data-theme="light"] .telescope-subtitle {
        color: var(--text-muted);
    }
    
    [data-theme="light"] .telescope-viewer {
        border: 2px solid var(--border-color);
    }
    
    [data-theme="light"] .telescope-loading {
        color: var(--text-muted);
    }
    
    [data-theme="light"] .telescope-info-section {
        background: var(--bg-light);
        border: 1px solid var(--border-color);
        color: var(--text-primary);
    }
    
    [data-theme="light"] .telescope-info-section h6 {
        color: var(--primary-color);
    }
    
    [data-theme="light"] .telescope-info-section strong {
        color: var(--text-primary);
    }
    
    [data-theme="light"] .telescope-preview-content {
        color: var(--text-primary);
    }
    
    [data-theme="light"] .telescope-preview-content h5 {
        color: var(--text-primary);
    }
    
    [data-theme="light"] .telescope-preview-content p {
        color: var(--text-muted);
    }
    
    @media (max-width: 768px) {
        .telescope-viewer {
            min-height: 300px;
        }
    }
</style>

