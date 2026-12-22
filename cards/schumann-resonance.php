<?php
/**
 * Schumann Resonance Card Content
 * Displays a line chart showing Schumann Resonance frequency fluctuations
 */
?>
<div id="schumann-resonance-container">
    <div id="schumann-data-warning" class="alert alert-warning mb-3" style="display: none;">
        <i class="fas fa-exclamation-triangle"></i> 
        <strong>Sample Data:</strong> This is simulated data for demonstration purposes. Real Schumann Resonance measurements require integration with actual data sources. Historical data before 1950 does not exist.
    </div>
    <div class="mb-4">
        <h6 class="text-center mb-2">Schumann Resonances 0-40 Hz (Ez) Spectrogram UTC+7</h6>
        <div class="text-center mb-2">
            <img src="https://sos70.ru/provider.php?file=shm.jpg" alt="Schumann Resonance Live Data (Last 72 Hours)" class="img-fluid rounded" style="max-width: 100%; height: auto;" title="Live Schumann Resonance data from sos70.ru (last 72 hours)">
        </div>
        <div class="small text-muted px-3" style="font-size: 0.85rem; line-height: 1.5;">
            <p class="mb-2">
                Schumann resonances are extremely-low-frequency vibrations in the 0-50 Hz range. This data shows the vertical electric field (Ez) from 0-40 Hz as measured by a T-antenna. It is sensitive to wind vibrations and local atmospheric electrification. Therefore this spectrogram cannot be used exclusively for global observation, local atmospheric effects must be identified as well as microphonic noise from wind-induced vibrations.
            </p>
            <p class="mb-0">
                <strong>Data Source:</strong> Schumann resonances data is provided by the Space Observing System located in Tomsk, Russia (UTC+7).
            </p>
        </div>
    </div>
    <div class="mb-3">
        <div class="text-center mb-2">
            <small class="text-muted" id="schumann-chart-timeframe">
                <i class="fas fa-calendar-alt"></i> Loading Schumann Resonance data...
            </small>
        </div>
        <div class="text-center mb-3">
            <div class="d-inline-block p-2 rounded" style="background-color: var(--bg-light);">
                <strong>Primary Frequency (7.83 Hz baseline): </strong>
                <span id="schumann-current-frequency" class="badge bg-info">- Hz</span>
            </div>
        </div>
    </div>
    <div class="chart-container" style="position: relative; height: 300px;">
        <canvas id="schumann-resonance-chart"></canvas>
    </div>
    <div class="mt-4 schumann-info-section">
        <div class="schumann-info-header">
            <i class="fas fa-wave-square"></i>
            <h6 class="mb-0">About <span class="glossary-term-highlight" data-glossary-key="schumann_resonance">Schumann Resonances</span></h6>
        </div>
        
        <div class="schumann-info-content">
            <div class="schumann-info-item">
                <div class="schumann-info-icon schumann-icon-frequency">
                    <i class="fas fa-chart-line"></i>
                </div>
                <div class="schumann-info-text">
                    <strong class="schumann-label-frequency">Frequency Range:</strong>
                    <span class="glossary-term-highlight" data-glossary-key="schumann_resonance">Schumann Resonances</span> are a set of spectrum peaks in the 
                    <span class="schumann-term-elf">extremely low frequency (ELF)</span> portion of Earth's 
                    <span class="schumann-term-emf glossary-term-highlight" data-glossary-key="geomagnetic_field">electromagnetic field</span> spectrum.
                </div>
            </div>
            
            <div class="schumann-info-item">
                <div class="schumann-info-icon schumann-icon-source">
                    <i class="fas fa-bolt"></i>
                </div>
                <div class="schumann-info-text">
                    <strong class="schumann-label-source">Source:</strong>
                    Generated and excited by <span class="schumann-term-lightning">lightning discharges</span> in the cavity formed by Earth's surface and the 
                    <span class="schumann-term-ionosphere glossary-term-highlight" data-glossary-key="ionosphere">ionosphere</span>.
                </div>
            </div>
            
            <div class="schumann-info-item">
                <div class="schumann-info-icon schumann-icon-baseline">
                    <i class="fas fa-ruler-horizontal"></i>
                </div>
                <div class="schumann-info-text">
                    <strong class="schumann-label-baseline">Primary Resonance:</strong>
                    The primary resonance is typically around <span class="schumann-frequency-value">7.83 Hz</span>, with harmonics at approximately 
                    <span class="schumann-frequency-value">14.3</span>, <span class="schumann-frequency-value">20.8</span>, 
                    <span class="schumann-frequency-value">27.3</span>, and <span class="schumann-frequency-value">33.8 Hz</span>.
                </div>
            </div>
            
            <div class="schumann-info-item">
                <div class="schumann-info-icon schumann-icon-significance">
                    <i class="fas fa-globe"></i>
                </div>
                <div class="schumann-info-text">
                    <strong class="schumann-label-significance">Significance:</strong>
                    These frequencies represent the natural resonant frequency of Earth's atmosphere and can fluctuate based on global lightning activity and atmospheric conditions.
                </div>
            </div>
        </div>
    </div>
    
    <style>
        .schumann-info-section {
            padding: 1.25rem;
            background: linear-gradient(135deg, rgba(59, 130, 246, 0.05) 0%, rgba(107, 114, 128, 0.05) 100%);
            border-radius: 8px;
            border: 1px solid rgba(59, 130, 246, 0.2);
            margin-top: 1.5rem;
        }
        
        .schumann-info-header {
            display: flex;
            align-items: center;
            gap: 0.75rem;
            margin-bottom: 1rem;
            padding-bottom: 0.75rem;
            border-bottom: 2px solid rgba(59, 130, 246, 0.3);
        }
        
        .schumann-info-header i {
            color: rgba(59, 130, 246, 0.8);
            font-size: 1.25rem;
        }
        
        .schumann-info-header h6 {
            color: var(--text-primary);
            font-weight: 600;
            font-size: 1rem;
        }
        
        .schumann-info-content {
            display: flex;
            flex-direction: column;
            gap: 1rem;
        }
        
        .schumann-info-item {
            display: flex;
            gap: 1rem;
            align-items: flex-start;
            padding: 0.75rem;
            background: rgba(255, 255, 255, 0.02);
            border-radius: 6px;
            border-left: 3px solid transparent;
            transition: all 0.3s ease;
        }
        
        .schumann-info-item:hover {
            background: rgba(255, 255, 255, 0.05);
            transform: translateX(3px);
        }
        
        .schumann-info-icon {
            width: 2.5rem;
            height: 2.5rem;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 6px;
            flex-shrink: 0;
            font-size: 1.1rem;
        }
        
        .schumann-icon-frequency {
            background: linear-gradient(135deg, rgba(59, 130, 246, 0.25) 0%, rgba(59, 130, 246, 0.15) 100%);
            color: rgb(59, 130, 246);
            border: 1px solid rgba(59, 130, 246, 0.4);
        }
        
        .schumann-icon-source {
            background: linear-gradient(135deg, rgba(255, 193, 7, 0.25) 0%, rgba(255, 193, 7, 0.15) 100%);
            color: rgb(255, 152, 0);
            border: 1px solid rgba(255, 193, 7, 0.4);
        }
        
        .schumann-icon-baseline {
            background: linear-gradient(135deg, rgba(156, 163, 175, 0.25) 0%, rgba(156, 163, 175, 0.15) 100%);
            color: rgb(107, 114, 128);
            border: 1px solid rgba(156, 163, 175, 0.4);
        }
        
        .schumann-icon-significance {
            background: linear-gradient(135deg, rgba(16, 185, 129, 0.25) 0%, rgba(16, 185, 129, 0.15) 100%);
            color: rgb(16, 185, 129);
            border: 1px solid rgba(16, 185, 129, 0.4);
        }
        
        .schumann-info-item:hover .schumann-icon-frequency {
            border-left-color: rgba(59, 130, 246, 0.6);
        }
        
        .schumann-info-item:hover .schumann-icon-source {
            border-left-color: rgba(255, 193, 7, 0.6);
        }
        
        .schumann-info-item:hover .schumann-icon-baseline {
            border-left-color: rgba(156, 163, 175, 0.6);
        }
        
        .schumann-info-item:hover .schumann-icon-significance {
            border-left-color: rgba(16, 185, 129, 0.6);
        }
        
        .schumann-info-text {
            flex: 1;
            color: var(--text-primary);
            line-height: 1.6;
            font-size: 0.9rem;
        }
        
        .schumann-info-text strong {
            display: inline-block;
            margin-right: 0.5rem;
            font-weight: 600;
        }
        
        .schumann-label-frequency {
            color: rgb(59, 130, 246);
        }
        
        .schumann-label-source {
            color: rgb(255, 152, 0);
        }
        
        .schumann-label-baseline {
            color: rgb(107, 114, 128);
        }
        
        .schumann-label-significance {
            color: rgb(16, 185, 129);
        }
        
        .schumann-term-elf {
            color: rgb(59, 130, 246);
            font-weight: 500;
        }
        
        .schumann-term-emf {
            color: rgb(139, 92, 246);
            font-weight: 500;
        }
        
        .schumann-term-lightning {
            color: rgb(255, 152, 0);
            font-weight: 600;
        }
        
        .schumann-term-ionosphere {
            color: rgb(236, 72, 153);
            font-weight: 500;
        }
        
        .schumann-frequency-value {
            color: rgb(75, 85, 99);
            font-weight: 700;
            font-family: 'Courier New', monospace;
            background: rgba(107, 114, 128, 0.2);
            padding: 0.15rem 0.4rem;
            border-radius: 4px;
            margin: 0 0.2rem;
            border: 1px solid rgba(107, 114, 128, 0.3);
        }
        
        [data-theme="light"] .schumann-frequency-value {
            color: rgb(55, 65, 81);
            background: rgba(107, 114, 128, 0.15);
            border-color: rgba(107, 114, 128, 0.25);
        }
        
        [data-theme="light"] .schumann-info-section {
            background: linear-gradient(135deg, rgba(59, 130, 246, 0.08) 0%, rgba(107, 114, 128, 0.05) 100%);
            border-color: rgba(59, 130, 246, 0.3);
        }
        
        [data-theme="light"] .schumann-info-item {
            background: rgba(0, 0, 0, 0.02);
        }
        
        [data-theme="light"] .schumann-info-item:hover {
            background: rgba(0, 0, 0, 0.05);
        }
        
        @media (max-width: 768px) {
            .schumann-info-item {
                flex-direction: column;
                gap: 0.75rem;
            }
            
            .schumann-info-icon {
                width: 2rem;
                height: 2rem;
                font-size: 0.95rem;
            }
            
            .schumann-info-text {
                font-size: 0.85rem;
            }
        }
    </style>
</div>

