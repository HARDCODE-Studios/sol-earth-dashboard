/**
 * Status Component
 * Handles loading and rendering of current space weather status
 */
(function() {
    'use strict';

    // Main function to load current status
    window.loadCurrentStatus = function(forceRefresh) {
        $.ajax({
            url: 'api/get_current_status.php',
            method: 'GET',
            data: {
                _t: Date.now(), // Cache-busting parameter
                force: forceRefresh ? '1' : '0' // Force refresh parameter
            },
            cache: false,
            dataType: 'json',
            success: function(response) {
                if (response.success && response.data) {
                    window.updateCurrentStatus(response.data);
                } else {
                    // Fallback to old endpoint if new one fails
                    $.ajax({
                        url: 'api/get_space_weather.php',
                        method: 'GET',
                        data: {
                            limit: 1,
                            _t: Date.now()
                        },
                        cache: false,
                        dataType: 'json',
                        success: function(fallbackResponse) {
                            if (fallbackResponse.success && fallbackResponse.data.length > 0) {
                                const latest = fallbackResponse.data[0];
                                window.updateCurrentStatus(latest);
                            }
                        },
                        error: function() {
                            console.warn('Failed to load current status');
                        }
                    });
                }
            },
            error: function() {
                // Fallback to old endpoint
                $.ajax({
                    url: 'api/get_space_weather.php',
                    method: 'GET',
                    data: {
                        limit: 1,
                        _t: Date.now()
                    },
                    cache: false,
                    dataType: 'json',
                    success: function(fallbackResponse) {
                        if (fallbackResponse.success && fallbackResponse.data.length > 0) {
                            const latest = fallbackResponse.data[0];
                            window.updateCurrentStatus(latest);
                        }
                    },
                    error: function() {
                        console.warn('Failed to load current status');
                    }
                });
            }
        });
    };

    // Function to update current status display
    window.updateCurrentStatus = function(data) {
        const kp = data.kp_index != null && !isNaN(data.kp_index) ? parseFloat(data.kp_index).toFixed(1) : 'N/A';
        const wind = data.solar_wind_speed != null && !isNaN(data.solar_wind_speed) ? parseFloat(data.solar_wind_speed).toFixed(0) + ' km/s' : 'N/A';
        const bz = data.bz_component != null && !isNaN(data.bz_component) ? parseFloat(data.bz_component).toFixed(1) + ' nT' : 'N/A';
        const bt = data.bt != null && !isNaN(data.bt) ? parseFloat(data.bt).toFixed(1) + ' nT' : 'N/A';
        const f107 = data.f107_radio_flux != null && !isNaN(data.f107_radio_flux) ? parseFloat(data.f107_radio_flux).toFixed(0) + ' sfu' : 'N/A';
        
        // Determine geomagnetic storm level from Kp index or direct value
        let stormLevel = null;
        let stormDisplay = '<span class="badge bg-success">None</span>';
        let stormTooltip = 'No geomagnetic storm activity';
        
        // Check solar_g_scale first (most reliable)
        if (data.solar_g_scale) {
            const gScale = String(data.solar_g_scale).toUpperCase().trim();
            if (gScale.match(/^G[1-5]$/)) {
                stormLevel = gScale;
            }
        }
        
        // Check if geomagnetic_storm is a string (G1-G5) or number
        if (!stormLevel && data.geomagnetic_storm) {
            if (typeof data.geomagnetic_storm === 'string') {
                const stormStr = data.geomagnetic_storm.toUpperCase().trim();
                if (stormStr.match(/^G[1-5]$/)) {
                    stormLevel = stormStr;
                }
            } else if (typeof data.geomagnetic_storm === 'number') {
                const stormNum = data.geomagnetic_storm;
                if (stormNum >= 5) stormLevel = 'G' + Math.min(Math.floor((stormNum - 5) / 1) + 1, 5);
            }
        }
        
        // If no direct storm value, derive from Kp index
        if (!stormLevel && kp !== 'N/A') {
            const kpVal = parseFloat(kp);
            if (kpVal >= 9) stormLevel = 'G5';
            else if (kpVal >= 8) stormLevel = 'G4';
            else if (kpVal >= 7) stormLevel = 'G3';
            else if (kpVal >= 6) stormLevel = 'G2';
            else if (kpVal >= 5) stormLevel = 'G1';
        }
        
        // Create storm display with appropriate badge color and tooltip
        if (stormLevel) {
            const stormInfo = {
                'G1': { 
                    class: 'bg-warning text-dark', 
                    label: 'G1 (Minor)', 
                    desc: 'G1 (Minor) - Kp=5. Power systems: Weak power grid fluctuations can occur. Spacecraft operations: Minor impact on satellite operations possible. Other systems: Migratory animals are affected; aurora commonly visible at high latitudes (northern Michigan and Maine). Average frequency: 1700 per cycle (900 days per cycle).'
                },
                'G2': { 
                    class: 'bg-warning', 
                    label: 'G2 (Moderate)', 
                    desc: 'G2 (Moderate) - Kp=6. Power systems: High-latitude power systems may experience voltage alarms; long-duration storms may cause transformer damage. Spacecraft operations: Corrective actions to orientation may be required; possible changes in drag affect orbit predictions. Other systems: HF radio propagation can fade at higher latitudes; aurora visible as low as New York and Idaho (typically 55° geomagnetic lat.). Average frequency: 600 per cycle (360 days per cycle).'
                },
                'G3': { 
                    class: 'bg-danger', 
                    label: 'G3 (Strong)', 
                    desc: 'G3 (Strong) - Kp=7. Power systems: Voltage corrections may be required; false alarms triggered on some protection devices. Spacecraft operations: Surface charging may occur on satellite components; drag may increase on low-Earth-orbit satellites; corrections may be needed for orientation problems. Other systems: Intermittent satellite navigation and low-frequency radio navigation problems may occur; HF radio may be intermittent; aurora visible as low as Illinois and Oregon (typically 50° geomagnetic lat.). Average frequency: 200 per cycle (130 days per cycle).'
                },
                'G4': { 
                    class: 'bg-danger', 
                    label: 'G4 (Severe)', 
                    desc: 'G4 (Severe) - Kp=8, including a 9-. Power systems: Possible widespread voltage control problems; some protective systems will mistakenly trip out key assets from the grid. Spacecraft operations: May experience surface charging and tracking problems; corrections may be needed for orientation problems. Other systems: Induced pipeline currents affect preventive measures; HF radio propagation sporadic; satellite navigation degraded for hours; low-frequency radio navigation disrupted; aurora visible as low as Alabama and northern California (typically 45° geomagnetic lat.). Average frequency: 100 per cycle (60 days per cycle).'
                },
                'G5': { 
                    class: 'bg-danger', 
                    label: 'G5 (Extreme)', 
                    desc: 'G5 (Extreme) - Kp=9. Power systems: Widespread voltage control problems and protective system problems can occur; some grid systems may experience complete collapse or blackouts; transformers may experience damage. Spacecraft operations: May experience extensive surface charging; problems with orientation, uplink/downlink and tracking satellites. Other systems: Pipeline currents can reach hundreds of amps; HF radio propagation may be impossible in many areas for one to two days; satellite navigation may be degraded for days; low-frequency radio navigation can be out for hours; aurora has been seen as low as Florida and southern Texas (typically 40° geomagnetic lat.). Average frequency: 4 per cycle (4 days per cycle).'
                }
            };
            
            const info = stormInfo[stormLevel] || { class: 'bg-danger', label: stormLevel, desc: 'Geomagnetic storm activity detected.' };
            stormDisplay = `<span class="badge ${info.class}" data-bs-toggle="tooltip" data-bs-placement="top" title="${info.desc}">${info.label}</span>`;
            stormTooltip = info.desc;
        }
        
        // Add normal ranges as tooltips/context
        let kpDisplay = kp;
        if (kp !== 'N/A') {
            const kpVal = parseFloat(kp);
            let kpContext = '';
            if (kpVal < 3) kpContext = ' (Quiet)';
            else if (kpVal < 4) kpContext = ' (Unsettled)';
            else if (kpVal < 5) kpContext = ' (Active)';
            else kpContext = ' (Storm)';
            kpDisplay = kp + kpContext;
        }
        
        let windDisplay = wind;
        if (wind !== 'N/A') {
            const windVal = parseFloat(wind);
            let windContext = '';
            if (windVal < 300) windContext = ' (Slow)';
            else if (windVal < 500) windContext = ' (Normal)';
            else if (windVal < 600) windContext = ' (Fast)';
            else windContext = ' (Very Fast)';
            windDisplay = wind + windContext;
        }
        
        let bzDisplay = bz;
        if (bz !== 'N/A') {
            const bzVal = parseFloat(bz);
            let bzContext = '';
            if (bzVal > 0) bzContext = ' (Northward - Stable)';
            else if (bzVal > -5) bzContext = ' (Slightly Southward)';
            else if (bzVal > -10) bzContext = ' (Southward - Active)';
            else bzContext = ' (Strongly Southward - Storm Risk)';
            bzDisplay = bz + bzContext;
        }
        
        let btDisplay = bt;
        if (bt !== 'N/A') {
            const btVal = parseFloat(bt);
            let btContext = '';
            if (btVal < 5) btContext = ' (Weak)';
            else if (btVal < 10) btContext = ' (Moderate)';
            else if (btVal < 15) btContext = ' (Strong)';
            else btContext = ' (Very Strong)';
            btDisplay = bt + btContext;
        }
        
        let f107Display = f107;
        if (f107 !== 'N/A') {
            const f107Val = parseFloat(f107);
            let f107Context = '';
            if (f107Val < 100) f107Context = ' (Low)';
            else if (f107Val < 150) f107Context = ' (Moderate)';
            else if (f107Val < 200) f107Context = ' (High)';
            else f107Context = ' (Very High)';
            f107Display = f107 + f107Context;
        }
        
        $('#status-kp').html(kpDisplay);
        $('#status-wind').html(windDisplay);
        $('#status-bz').html(bzDisplay);
        $('#status-storm').html(stormDisplay);
        $('#status-f107').html(f107Display);
        $('#status-bt').html(btDisplay);
        
        // Update timestamp if available
        if (data.data_timestamp || data.timestamp) {
            const timestamp = data.data_timestamp || data.timestamp;
            const date = new Date(timestamp);
            const now = new Date();
            const diffMs = now - date;
            const diffMins = Math.floor(diffMs / 60000);
            
            let timeAgo = '';
            if (diffMins < 1) {
                timeAgo = 'just now';
            } else if (diffMins < 60) {
                timeAgo = `${diffMins} minute${diffMins !== 1 ? 's' : ''} ago`;
            } else {
                const diffHours = Math.floor(diffMins / 60);
                timeAgo = `${diffHours} hour${diffHours !== 1 ? 's' : ''} ago`;
            }
            
            const formattedDate = date.toLocaleString('en-US', {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                hour12: false
            }).replace(',', '');
            
            $('#status-timestamp').text(`${formattedDate} (${timeAgo})`);
        } else {
            $('#status-timestamp').text('-');
        }
        
        // Initialize tooltip for storm badge
        setTimeout(() => {
            if (typeof window.initializeTooltips === 'function') {
                window.initializeTooltips();
            } else {
                $('#status-storm [data-bs-toggle="tooltip"]').tooltip();
            }
        }, 100);
    };

    // Open Storm Levels Modal with bar chart
    window.openStormLevelsModal = function() {
        const stormLevels = [
            { 
                level: 'None', 
                value: 0, 
                color: '#28a745', 
                kp: '0-4', 
                desc: 'No geomagnetic storm activity. Normal conditions.',
                powerSystems: 'No impacts expected.',
                spacecraft: 'No impacts expected.',
                otherSystems: 'No impacts expected.',
                frequency: 'Normal conditions'
            },
            { 
                level: 'G1 (Minor)', 
                value: 1, 
                color: '#ffc107', 
                kp: '5', 
                desc: 'G1 (Minor) - Kp=5',
                powerSystems: 'Weak power grid fluctuations can occur.',
                spacecraft: 'Minor impact on satellite operations possible.',
                otherSystems: 'Migratory animals are affected at this and higher levels; aurora is commonly visible at high latitudes (northern Michigan and Maine).',
                frequency: '1700 per cycle (900 days per cycle)'
            },
            { 
                level: 'G2 (Moderate)', 
                value: 2, 
                color: '#fd7e14', 
                kp: '6', 
                desc: 'G2 (Moderate) - Kp=6',
                powerSystems: 'High-latitude power systems may experience voltage alarms; long-duration storms may cause transformer damage.',
                spacecraft: 'Corrective actions to orientation may be required by ground control; possible changes in drag affect orbit predictions.',
                otherSystems: 'HF radio propagation can fade at higher latitudes; aurora has been seen as low as New York and Idaho (typically 55° geomagnetic lat.).',
                frequency: '600 per cycle (360 days per cycle)'
            },
            { 
                level: 'G3 (Strong)', 
                value: 3, 
                color: '#dc3545', 
                kp: '7', 
                desc: 'G3 (Strong) - Kp=7',
                powerSystems: 'Voltage corrections may be required; false alarms triggered on some protection devices.',
                spacecraft: 'Surface charging may occur on satellite components; drag may increase on low-Earth-orbit satellites; corrections may be needed for orientation problems.',
                otherSystems: 'Intermittent satellite navigation and low-frequency radio navigation problems may occur; HF radio may be intermittent; aurora has been seen as low as Illinois and Oregon (typically 50° geomagnetic lat.).',
                frequency: '200 per cycle (130 days per cycle)'
            },
            { 
                level: 'G4 (Severe)', 
                value: 4, 
                color: '#c82333', 
                kp: '8, including a 9-', 
                desc: 'G4 (Severe) - Kp=8, including a 9-',
                powerSystems: 'Possible widespread voltage control problems; some protective systems will mistakenly trip out key assets from the grid.',
                spacecraft: 'May experience surface charging and tracking problems; corrections may be needed for orientation problems.',
                otherSystems: 'Induced pipeline currents affect preventive measures; HF radio propagation sporadic; satellite navigation degraded for hours; low-frequency radio navigation disrupted; aurora has been seen as low as Alabama and northern California (typically 45° geomagnetic lat.).',
                frequency: '100 per cycle (60 days per cycle)'
            },
            { 
                level: 'G5 (Extreme)', 
                value: 5, 
                color: '#721c24', 
                kp: '9', 
                desc: 'G5 (Extreme) - Kp=9',
                powerSystems: 'Widespread voltage control problems and protective system problems can occur; some grid systems may experience complete collapse or blackouts; transformers may experience damage.',
                spacecraft: 'May experience extensive surface charging; problems with orientation, uplink/downlink and tracking satellites.',
                otherSystems: 'Pipeline currents can reach hundreds of amps; HF (high frequency) radio propagation may be impossible in many areas for one to two days; satellite navigation may be degraded for days; low-frequency radio navigation can be out for hours; aurora has been seen as low as Florida and southern Texas (typically 40° geomagnetic lat.).',
                frequency: '4 per cycle (4 days per cycle)'
            }
        ];
        
        // Destroy existing chart if it exists
        const existingChart = Chart.getChart('stormLevelsChart');
        if (existingChart) {
            existingChart.destroy();
        }
        
        // Create bar chart
        const ctx = document.getElementById('stormLevelsChart');
        if (ctx) {
            new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: stormLevels.map(s => s.level),
                    datasets: [{
                        label: 'Storm Level',
                        data: stormLevels.map(s => s.value),
                        backgroundColor: stormLevels.map(s => s.color),
                        borderColor: stormLevels.map(s => s.color),
                        borderWidth: 1
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: true,
                    indexAxis: 'y',
                    plugins: {
                        legend: {
                            display: false
                        },
                        tooltip: {
                            enabled: false
                        }
                    },
                    scales: {
                        x: {
                            beginAtZero: true,
                            max: 5,
                            ticks: {
                                stepSize: 1
                            },
                            title: {
                                display: true,
                                text: 'Storm Level'
                            }
                        },
                        y: {
                            title: {
                                display: true,
                                text: 'Storm Classification'
                            }
                        }
                    }
                }
            });
        }
        
        // Add explanations with detailed NOAA Space Weather Scales information
        let explanationsHtml = '<div class="row g-3">';
        stormLevels.forEach(storm => {
            explanationsHtml += `
                <div class="col-12">
                    <div class="d-flex align-items-start">
                        <div style="width: 20px; height: 20px; background-color: ${storm.color}; border-radius: 3px; margin-right: 10px; margin-top: 2px;"></div>
                        <div style="flex: 1;">
                            <strong>${storm.level}</strong> <span class="text-muted">(Kp: ${storm.kp})</span>
                            <p class="mb-2 mt-1" style="font-size: 0.9rem;"><strong>${storm.desc}</strong></p>
                            ${storm.powerSystems ? `<p class="mb-1" style="font-size: 0.85rem;"><strong>Power systems:</strong> ${storm.powerSystems}</p>` : ''}
                            ${storm.spacecraft ? `<p class="mb-1" style="font-size: 0.85rem;"><strong>Spacecraft operations:</strong> ${storm.spacecraft}</p>` : ''}
                            ${storm.otherSystems ? `<p class="mb-1" style="font-size: 0.85rem;"><strong>Other systems:</strong> ${storm.otherSystems}</p>` : ''}
                            ${storm.frequency ? `<p class="mb-0 text-muted" style="font-size: 0.8rem;"><em>Average frequency: ${storm.frequency}</em></p>` : ''}
                        </div>
                    </div>
                </div>
            `;
        });
        explanationsHtml += '</div>';
        
        $('#stormLevelsExplanations').html(explanationsHtml);
        
        // Show modal
        $('#stormLevelsModal').modal('show');
    };
})();

