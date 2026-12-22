(function () {
    'use strict';

    const nb = window.AavsoNotebook;
    const BAND = { Vis: '#e2e8f0', V: '#e29f2d', B: '#60a5fa', Rc: '#f87171', Ic: '#c084fc', R: '#ef4444', I: '#a78bfa' };
    const REACH = { in: '70 mm range', partial: 'bright part only', faint: 'faint for 70 mm', unknown: '' };

    let place = null;
    let campaigns = [];
    let starCampaigns = {};
    let current = null;
    let notebook = { schema: 2, records: [] };
    let settings = { scope70: false, hideFaint: false, observerCode: '' };
    let reach = {};
    let formStatus = 'practice';
    let editId = null;
    let selectedCodes = [];
    let researchStar = '';
    let researchPoints = [];
    let previewKey = '';
    let lastFile = null;
    let finderViewer = null;
    let wheelBound = null;
    let draftTimer = null;
    let chartData = null;
    let chartLoad = 0;

    function esc(value) {
        return $('<div>').text(value == null ? '' : String(value)).html();
    }

    function status(text) {
        const el = document.getElementById('av-toast');
        if (!text) { el.hidden = true; el.textContent = ''; return; }
        el.hidden = false;
        el.textContent = text;
    }

    function openDialog(text, actions) {
        const el = document.getElementById('av-dialog');
        el.hidden = false;
        el.innerHTML = '';
        const p = document.createElement('p');
        p.textContent = text;
        el.appendChild(p);
        actions.forEach(function (action) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'btn btn-sm ' + (action.primary ? 'btn-outline-success' : 'btn-outline-secondary');
            button.textContent = action.label;
            button.addEventListener('click', function () {
                el.hidden = true;
                action.run();
            });
            el.appendChild(button);
        });
    }

    function altAz(ra, dec, lat, lon, date) {
        const jd = date.getTime() / 86400000 + 2440587.5;
        const n = jd - 2451545.0;
        const hours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
        let gmst = (6.697375 + 0.0657098242 * n + hours) % 24;
        if (gmst < 0) gmst += 24;
        let lst = (gmst + lon / 15) % 24;
        if (lst < 0) lst += 24;
        const ha = (lst * 15 - ra) * Math.PI / 180;
        const latR = lat * Math.PI / 180;
        const decR = dec * Math.PI / 180;
        const sinAlt = Math.sin(latR) * Math.sin(decR) + Math.cos(latR) * Math.cos(decR) * Math.cos(ha);
        const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt))) * 180 / Math.PI;
        const cosAz = (Math.sin(decR) - Math.sin(latR) * sinAlt) / (Math.cos(latR) * Math.cos(Math.asin(Math.max(-1, Math.min(1, sinAlt)))));
        let az = Math.acos(Math.max(-1, Math.min(1, cosAz))) * 180 / Math.PI;
        if (Math.sin(ha) > 0) az = 360 - az;
        return { alt: alt, az: az };
    }

    function loadReach() {
        try { reach = JSON.parse(localStorage.getItem(nb.KEYS.reach) || '{}'); }
        catch (error) { reach = {}; }
    }

    function saveReach(name, label) {
        if (!name || !label) return;
        reach[name] = label;
        localStorage.setItem(nb.KEYS.reach, JSON.stringify(reach));
    }

    function showPanel(name) {
        ['observe', 'log', 'review', 'guide'].forEach(function (panel) {
            document.getElementById('av-panel-' + panel).hidden = panel !== name;
            document.getElementById('av-tab-' + panel).classList.toggle('is-on', panel === name);
        });
        if (name === 'review') renderReview();
    }

    function gearPresetRow() {
        const id = $('#av-preset').val();
        return (nb.EQUIPMENT_GEAR || []).find(function (row) { return row.id === id; }) || null;
    }

    function renderScope() {
        document.getElementById('av-scope').checked = !!settings.scope70;
        document.getElementById('av-hide-faint').checked = !!settings.hideFaint;
        document.getElementById('av-scope-note').hidden = !settings.scope70;
        const eyes = document.getElementById('av-eyes');
        eyes.innerHTML = '';
        const row = gearPresetRow();
        const choices = row && row.eyepieces ? row.eyepieces.slice() : ['25 mm', '10 mm', 'Naked eye'];
        choices.forEach(function (label) {
            const option = document.createElement('option');
            option.value = label;
            eyes.appendChild(option);
        });
    }

    function syncGearFromPreset() {
        const preset = $('#av-preset').val();
        document.getElementById('av-other-wrap').hidden = preset !== 'other';
        if (preset !== 'other') $('#av-scope-label').val('');
    }

    function rememberedChart(name) {
        const hit = (notebook.records || []).find(function (row) {
            return row.star === name && row.chartId;
        });
        return hit ? hit : null;
    }

    const TONIGHT_KEY = 'av-tonight-done';
    const TONIGHT_OPEN_KEY = 'av-tonight-open-v2';

    const TONIGHT_STEPS = [
        { id: 'target', label: 'Tap a star on the left' },
        { id: 'chart', label: 'Drag the map. Zoom with + / −' },
        { id: 'identify', label: 'Pick a brighter and a fainter comp' },
        { id: 'estimate', label: 'Type the magnitude you see' },
        { id: 'log', label: 'Offset +02:00, Use clock now, Save' },
        { id: 'backup', label: 'Review, then Backup' }
    ];

    function loadTonightDone() {
        try {
            const raw = JSON.parse(localStorage.getItem(TONIGHT_KEY) || '{}');
            return raw && typeof raw === 'object' ? raw : {};
        } catch (error) {
            return {};
        }
    }

    function saveTonightDone(done) {
        localStorage.setItem(TONIGHT_KEY, JSON.stringify(done));
    }

    function renderTonightChecklist() {
        const list = document.getElementById('av-tonight-list');
        const panel = document.getElementById('av-tonight');
        if (!list || !panel) return;
        const done = loadTonightDone();
        list.innerHTML = '';
        TONIGHT_STEPS.forEach(function (step) {
            const li = document.createElement('li');
            const label = document.createElement('label');
            label.className = 'av-tonight-row';
            const box = document.createElement('input');
            box.type = 'checkbox';
            box.dataset.step = step.id;
            box.checked = !!done[step.id];
            const span = document.createElement('span');
            span.textContent = step.label;
            label.append(box, span);
            li.appendChild(label);
            list.appendChild(li);
        });
        const left = TONIGHT_STEPS.filter(function (s) { return !done[s.id]; }).length;
        const toggle = document.getElementById('av-tonight-toggle');
        if (toggle) toggle.textContent = left ? ('Tonight (' + left + ')') : 'Tonight';
        const open = localStorage.getItem(TONIGHT_OPEN_KEY);
        panel.dataset.open = open === '1' ? '1' : '0';
    }

    function initTonightPanel() {
        renderTonightChecklist();
        const panel = document.getElementById('av-tonight');
        $('#av-tonight-list').on('change', 'input[type=checkbox]', function () {
            const done = loadTonightDone();
            done[this.dataset.step] = this.checked;
            saveTonightDone(done);
            renderTonightChecklist();
        });
        $('#av-tonight-toggle').on('click', function () {
            if (!panel) return;
            const next = panel.dataset.open === '1' ? '0' : '1';
            panel.dataset.open = next;
            localStorage.setItem(TONIGHT_OPEN_KEY, next);
        });
        $('#av-tonight-reset').on('click', function () {
            saveTonightDone({});
            renderTonightChecklist();
        });
    }

    function renderGuidePanel() {
        const box = document.getElementById('av-guide-steps');
        if (!box) return;
        let html = '';
        TONIGHT_STEPS.forEach(function (step, i) {
            html += '<li>' + esc(step.label) + '</li>';
        });
        box.innerHTML = html;
    }

    function renderFirst() {
        const box = document.getElementById('av-first');
        let html = '';
        [['North', nb.FIRST_TARGETS.north], ['South', nb.FIRST_TARGETS.south]].forEach(function (group) {
            html += '<p class="av-note">' + group[0] + '</p>';
            group[1].forEach(function (name) {
                const inCamp = campaignsForStar(name).length ? ' is-campaign' : '';
                const meta = firstTargetMeta(name);
                const firstCls = meta ? ' is-first' : '';
                html += '<button type="button" class="av-target' + inCamp + firstCls + '" data-star="' + esc(name) + '"><span>' + esc(name) + '</span>';
                if (meta) html += '<small class="av-first-type">' + esc(meta.type + ' · V ' + meta.mag) + '</small>';
                html += '</button>';
            });
        });
        box.innerHTML = html;
    }

    function renderCodes() {
        const box = document.getElementById('av-codes');
        box.innerHTML = '';
        nb.CODE_ORDER.forEach(function (code) {
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.code = code;
            button.title = nb.COMMENT_CODES[code];
            button.textContent = code;
            if (selectedCodes.indexOf(code) !== -1) button.classList.add('is-on');
            box.appendChild(button);
        });
    }

    function rebuildCampaignIndex() {
        starCampaigns = {};
        campaigns.forEach(function (row) {
            (row.target || []).forEach(function (name) {
                const key = String(name).trim();
                if (!key) return;
                if (!starCampaigns[key]) starCampaigns[key] = [];
                starCampaigns[key].push(row);
            });
        });
    }

    function campaignsForStar(name) {
        if (!name) return [];
        return starCampaigns[name] || [];
    }

    function campaignStateClass(state) {
        const s = String(state || '').toLowerCase();
        if (s === 'active') return 'av-state-active';
        if (s === 'accepted') return 'av-state-accepted';
        return 'av-state-other';
    }

    function targetButtonHtml(name, campaignTitle) {
        const mark = settings.scope70 ? (REACH[reach[name]] || '') : '';
        if (settings.scope70 && settings.hideFaint && reach[name] === 'faint') return '';
        const on = current && current.name === name ? ' is-on' : '';
        const inCamp = campaignsForStar(name).length ? ' is-campaign' : '';
        const campNote = campaignTitle ? '' : (campaignsForStar(name)[0] ? campaignsForStar(name)[0].title : '');
        const sub = mark || (campNote && !campaignTitle ? 'campaign' : '');
        return '<button type="button" class="av-target' + on + inCamp + '" data-star="' + esc(name) + '"><span>' + esc(name) +
            '</span><small>' + esc(sub) + '</small></button>';
    }

    function renderCampaignNow(starName) {
        const box = document.getElementById('av-campaign-now');
        const hits = campaignsForStar(starName);
        if (!hits.length) {
            box.hidden = true;
            box.innerHTML = '';
            return;
        }
        box.hidden = false;
        let html = '';
        hits.forEach(function (campaign) {
            const stateCls = campaignStateClass(campaign.state);
            html += '<div class="av-campaign-now-row"><span class="av-chip ' + stateCls + '">' + esc(campaign.state || 'Campaign') + '</span>';
            html += '<span class="av-campaign-now-title">' + esc(campaign.title || 'Campaign') + '</span>';
            if (campaign.forum_url) {
                html += '<a class="av-campaign-forum" href="' + esc(nb.safeUrl(campaign.forum_url)) + '" target="_blank" rel="noopener noreferrer">Forum</a>';
            }
            html += '</div>';
            const others = (campaign.target || []).filter(function (n) { return n !== starName; });
            if (others.length) {
                html += '<div class="av-campaign-siblings">';
                others.forEach(function (name) {
                    html += targetButtonHtml(name, campaign.title);
                });
                html += '</div>';
            }
        });
        box.innerHTML = html;
    }

    function renderList() {
        rebuildCampaignIndex();
        const active = campaigns.filter(function (row) { return row.state === 'Active' || row.state === 'Accepted'; });
        const rows = active.length ? active : campaigns.slice(0, 8);
        if (!rows.length) {
            $('#av-list').html('<p class="av-note">No campaign targets yet.</p>');
            return;
        }
        let html = '';
        rows.forEach(function (campaign) {
            const targets = campaign.target || [];
            if (!targets.length) return;
            const stateCls = campaignStateClass(campaign.state);
            html += '<div class="av-campaign-block">';
            html += '<div class="av-campaign-head"><span class="av-chip ' + stateCls + '">' + esc(campaign.state || '') + '</span>';
            html += '<span class="av-campaign-title">' + esc(campaign.title || 'Campaign') + '</span></div>';
            html += '<div class="av-campaign-targets">';
            targets.forEach(function (name) {
                html += targetButtonHtml(name, campaign.title);
            });
            html += '</div></div>';
        });
        $('#av-list').html(html || '<p class="av-note">No campaign targets yet.</p>');
    }

    function drawAlt(pos) {
        const wrap = document.getElementById('av-alt-wrap');
        if (!pos) { wrap.hidden = true; return; }
        wrap.hidden = false;
        const alt = Math.max(-10, Math.min(90, pos.alt));
        const rad = alt * Math.PI / 180;
        const x = 60 + Math.cos(rad) * 46;
        const y = 60 - Math.sin(rad) * 46;
        const hand = document.getElementById('av-alt-hand');
        hand.setAttribute('x2', x.toFixed(1));
        hand.setAttribute('y2', y.toFixed(1));
        const text = pos.alt > 0
            ? 'About ' + Math.abs(pos.alt).toFixed(0) + '° up, azimuth ' + pos.az.toFixed(0) + '°.'
            : 'Below the horizon by about ' + Math.abs(pos.alt).toFixed(0) + '°.';
        document.getElementById('av-alt-text').textContent = text;
    }

    function whenSky(run) {
        if (window.AavsoSky) {
            run();
            return;
        }
        let tries = 0;
        const timer = setInterval(function () {
            tries++;
            if (window.AavsoSky || tries > 200) {
                clearInterval(timer);
                if (window.AavsoSky) run();
            }
        }, 50);
    }

    function chartFov() {
        return 30;
    }

    const SKY_SETTINGS_KEY = 'av-sky-layers-v2';

    function loadSkySettings() {
        try {
            const raw = JSON.parse(localStorage.getItem(SKY_SETTINGS_KEY) || '{}');
            return {
                showComps: raw.showComps !== false,
                showVariables: raw.showVariables !== false,
                showLabels: raw.showLabels !== false,
                variableMode: raw.variableMode || 'named',
            };
        } catch (error) {
            return { showComps: true, showVariables: true, showLabels: true, variableMode: 'named' };
        }
    }

    function saveSkySettingsFromUi() {
        const settingsSky = {
            showComps: document.getElementById('av-show-comps').checked,
            showVariables: document.getElementById('av-show-vars').checked,
            showLabels: document.getElementById('av-show-labels').checked,
            variableMode: $('#av-var-mode').val() || 'named',
        };
        localStorage.setItem(SKY_SETTINGS_KEY, JSON.stringify(settingsSky));
        document.getElementById('av-var-mode').disabled = !settingsSky.showVariables;
        return settingsSky;
    }

    function renderSkyControls() {
        const sky = loadSkySettings();
        document.getElementById('av-show-comps').checked = sky.showComps;
        document.getElementById('av-show-vars').checked = sky.showVariables;
        document.getElementById('av-show-labels').checked = sky.showLabels;
        document.getElementById('av-toggle-comps').setAttribute('aria-pressed', sky.showComps ? 'true' : 'false');
        document.getElementById('av-toggle-vars').setAttribute('aria-pressed', sky.showVariables ? 'true' : 'false');
        document.getElementById('av-toggle-labels').setAttribute('aria-pressed', sky.showLabels ? 'true' : 'false');
        $('#av-var-mode').val(sky.variableMode);
        document.getElementById('av-var-mode').disabled = !sky.showVariables;
    }

    function firstTargetMeta(name) {
        const rows = nb.FIRST_TARGETS.visual || [];
        return rows.find(function (row) { return row.name === name; }) || null;
    }

    function fetchSkyVariables(chart, done) {
        const sky = loadSkySettings();
        if (!sky.showVariables || !chart || !chart.target) {
            done([]);
            return;
        }
        const fov = chart.fov_arcmin || chartFov();
        const radius = (fov / 60 / 2) * 1.2;
        $.getJSON('api/aavso_vsx.php', {
            ra: chart.target.ra,
            dec: chart.target.dec,
            radius: radius,
            mode: sky.variableMode,
        })
            .done(function (data) { done(data.success ? (data.stars || []) : []); })
            .fail(function () { done([]); });
    }

    function openEstimate() {
        const panel = document.getElementById('av-drawer-log');
        if (!panel) return;
        panel.hidden = false;
        const button = document.getElementById('av-open-estimate');
        if (button) button.setAttribute('aria-pressed', 'true');
    }

    function pushSkyChart(chart) {
        const options = loadSkySettings();
        fetchSkyVariables(chart, function (variables) {
            whenSky(function () {
                window.AavsoSky.setSkyPickHandler(offerCompSlot);
                window.AavsoSky.setSkyVariableHandler(function (name) {
                    if (name && (!current || current.name !== name)) loadStar(name);
                    openEstimate();
                });
                window.AavsoSky.setSkyTargetHandler(openEstimate);
                window.AavsoSky.setSkyOptions(options);
                const field = Object.assign({}, chart, { options: options, variables: variables });
                if (current && field.target) {
                    field.target = Object.assign({}, field.target, {
                        name: current.name || field.target.name,
                        maxmag: current.magmax,
                        minmag: current.magmin,
                        type: current.vartype,
                    });
                }
                window.AavsoSky.showSkyField(field);
            });
        });
    }

    function refreshSkyLayers() {
        const options = saveSkySettingsFromUi();
        whenSky(function () {
            window.AavsoSky.setSkyOptions(options);
            if (!options.showVariables || !chartData) {
                window.AavsoSky.setSkyVariables([]);
                return;
            }
            fetchSkyVariables(chartData, function (variables) {
                window.AavsoSky.setSkyVariables(variables);
            });
        });
    }

    function vspImageUrl(chart) {
        if (!chart || !chart.chartid) return '';
        const base = nb.safeUrl(chart.image_uri || '');
        if (base && base.indexOf('.png') !== -1) {
            return base.replace(/\?format=json.*$/, '').replace(/\?.*$/, '');
        }
        return 'https://apps.aavso.org/vsp/chart/' + encodeURIComponent(chart.chartid) + '.png';
    }

    function syncSkyPicks() {
        if (!window.AavsoSky || !window.AavsoSky.setSkyPicks) return;
        window.AavsoSky.setSkyPicks($('#av-comp1').val().trim(), $('#av-comp2').val().trim());
    }

    function setCompRole(role, label) {
        if (!label) return;
        if (role === 'bright') $('#av-comp1').val(label);
        else $('#av-comp2').val(label);
        syncSkyPicks();
        renderCompList();
        updateBracketHint();
        saveDraft();
    }

    function offerCompSlot(label) {
        openDialog('Comparison star ' + label + '. Which slot?', [
            { label: 'Cancel', run: function () {} },
            { label: 'Fainter comp', run: function () { setCompRole('faint', label); } },
            { label: 'Brighter comp', primary: true, run: function () { setCompRole('bright', label); } }
        ]);
    }

    function renderCompList() {
        const box = document.getElementById('av-comp-list');
        if (!chartData || !chartData.comparison || !chartData.comparison.length) {
            box.innerHTML = '<p class="av-note">No comparison stars on this chart.</p>';
            document.getElementById('av-suggest-comps').hidden = true;
            return;
        }
        document.getElementById('av-suggest-comps').hidden = false;
        const c1 = $('#av-comp1').val().trim();
        const c2 = $('#av-comp2').val().trim();
        let html = '';
        chartData.comparison.forEach(function (row) {
            const label = String(row.label);
            const mag = row.vmag != null ? 'V ' + Number(row.vmag).toFixed(2) : 'V unknown';
            const warn = row.comments ? '<span class="av-note">' + esc(row.comments) + '</span>' : '';
            const cls = (label === c1 ? ' is-pick-bright' : '') + (label === c2 ? ' is-pick-faint' : '');
            html += '<div class="av-comp-row' + cls + '"><b>' + esc(label) + '</b><span>' + esc(mag) + warn +
                '</span><span class="av-comp-actions">' +
                '<button type="button" data-comp="' + esc(label) + '" data-role="bright"' + (label === c1 ? ' class="is-on"' : '') + '>Brighter</button>' +
                '<button type="button" data-comp="' + esc(label) + '" data-role="faint"' + (label === c2 ? ' class="is-on"' : '') + '>Fainter</button>' +
                '</span></div>';
        });
        box.innerHTML = html;
    }

    function suggestCompsFromMag() {
        const raw = String($('#av-mag').val() || '').trim();
        const mag = raw === '' || document.getElementById('av-faint').checked ? NaN : Number(raw);
        if (!chartData || !isFinite(mag)) {
            status('Enter your magnitude estimate first.');
            return;
        }
        const comps = chartData.comparison.filter(function (row) { return row.vmag != null; });
        const brighter = comps.filter(function (row) { return row.vmag < mag; }).sort(function (a, b) { return b.vmag - a.vmag; })[0];
        const fainter = comps.filter(function (row) { return row.vmag > mag; }).sort(function (a, b) { return a.vmag - b.vmag; })[0];
        if (!brighter && !fainter) {
            status('No V comps bracket that value on this chart.');
            return;
        }
        if (brighter) setCompRole('bright', brighter.label);
        if (fainter) setCompRole('faint', fainter.label);
        status('Comparison labels filled. Check them at the eyepiece.');
    }

    function updateBracketHint() {
        const el = document.getElementById('av-bracket');
        const raw = String($('#av-mag').val() || '').trim();
        const mag = raw === '' || document.getElementById('av-faint').checked ? NaN : Number(raw);
        if (!chartData || !chartData.comparison || !isFinite(mag)) {
            el.hidden = true;
            return;
        }
        const comps = chartData.comparison.filter(function (row) { return row.vmag != null; });
        const brighter = comps.filter(function (row) { return row.vmag < mag; }).sort(function (a, b) { return b.vmag - a.vmag; })[0];
        const fainter = comps.filter(function (row) { return row.vmag > mag; }).sort(function (a, b) { return a.vmag - b.vmag; })[0];
        if (!brighter && !fainter) {
            el.hidden = true;
            return;
        }
        el.hidden = false;
        let text = 'For magnitude ' + mag.toFixed(1) + ', ';
        if (brighter && fainter) {
            text += 'comps ' + brighter.label + ' (V ' + brighter.vmag.toFixed(2) + ') and ' +
                fainter.label + ' (V ' + fainter.vmag.toFixed(2) + ') bracket it.';
        } else if (brighter) {
            text += 'only ' + brighter.label + ' (V ' + brighter.vmag.toFixed(2) + ') is brighter on this chart.';
        } else {
            text += 'only ' + fainter.label + ' (V ' + fainter.vmag.toFixed(2) + ') is fainter on this chart.';
        }
        el.textContent = text;
    }

    function applyChart(chart) {
        chartData = chart;
        document.getElementById('av-chart-box').hidden = false;
        const meta = document.getElementById('av-chart-meta');
        meta.textContent = 'Chart ID ' + (chart.chartid || '') + ' · ' + (chart.comparison ? chart.comparison.length : 0) +
            ' comps · ' + (chart.fov_arcmin || chartFov()) + '′ field';
        const img = document.getElementById('av-vsp-img');
        img.src = vspImageUrl(chart);
        img.alt = 'VSP chart ' + (chart.chartid || '');
        if (!editId && selectedCodes.indexOf('K') === -1) {
            $('#av-chart').val(chart.chartid || '');
            if (!$('#av-chart-url').val() || String($('#av-chart-url').val()).indexOf('fov=') === -1) {
                $('#av-chart-url').val(nb.safeUrl(chart.vsp_url || nb.vspUrl(chart.star || '', chart.fov_arcmin, chart.maglimit)));
            }
        }
        renderCompList();
        syncSkyPicks();
        updateBracketHint();
        pushSkyChart(chart);
    }

    function loadVspChart(name) {
        if (!name) return;
        const token = ++chartLoad;
        document.getElementById('av-chart-box').hidden = false;
        document.getElementById('av-chart-meta').textContent = 'Loading VSP chart…';
        $.getJSON('api/aavso_vsp.php', { star: name, fov: chartFov(), maglimit: 14 })
            .done(function (data) {
                if (token !== chartLoad) return;
                if (!data.success) {
                    document.getElementById('av-chart-meta').textContent = data.error || 'VSP chart failed';
                    return;
                }
                applyChart(data.chart);
            })
            .fail(function () {
                if (token !== chartLoad) return;
                document.getElementById('av-chart-meta').textContent = 'VSP chart request failed';
            });
    }

    function exifDateFromFile(file) {
        return new Promise(function (resolve) {
            if (!file) { resolve(null); return; }
            const reader = new FileReader();
            reader.onload = function () {
                try {
                    const bytes = new Uint8Array(reader.result);
                    let text = '';
                    const limit = Math.min(bytes.length, 160000);
                    for (let i = 0; i < limit; i++) {
                        if (bytes[i] >= 32 && bytes[i] <= 126) text += String.fromCharCode(bytes[i]);
                    }
                    const match = text.match(/20[0-9]{2}:[0-9]{2}:[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}/);
                    if (!match) { resolve(null); return; }
                    const parts = match[0].split(/[: ]/);
                    resolve(parts[0] + '-' + parts[1] + '-' + parts[2] + 'T' + parts[3] + ':' + parts[4] + ':' + parts[5]);
                } catch (error) { resolve(null); }
            };
            reader.onerror = function () { resolve(null); };
            reader.readAsArrayBuffer(file.slice(0, 160000));
        });
    }

    function resetResearch() {
        researchStar = '';
        researchPoints = [];
        document.getElementById('av-research-warn').hidden = true;
        document.getElementById('av-research-show').hidden = true;
        document.getElementById('av-curve').hidden = true;
        document.getElementById('av-curve-label').hidden = true;
    }

    let vsxToken = 0;

    function loadVsxFacts(name) {
        const line = document.getElementById('av-vsx');
        if (!line || !name) return;
        const token = ++vsxToken;
        line.hidden = true;
        $.getJSON('api/aavso_vsx.php', { action: 'object', name: name })
            .done(function (data) {
                if (token !== vsxToken || !data.success || !data.star) return;
                const row = data.star;
                const bits = [];
                if (row.constellation) bits.push(row.constellation);
                if (row.maxmag || row.minmag) bits.push((row.maxmag || '?') + ' – ' + (row.minmag || '?'));
                if (row.period) bits.push('period ' + row.period + ' d');
                if (row.spectral) bits.push(row.spectral);
                const href = nb.safeUrl(row.vsx_url || '');
                line.innerHTML = esc(bits.join(' · ')) + (href ? ' <a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">VSX page</a>' : '');
                line.hidden = false;
            });
    }

    function showStar(data) {
        const star = data.star || {};
        current = star;
        if (researchStar !== star.name) resetResearch();
        $('#av-title').text(star.name || 'Star');
        $('#av-vsp').attr('href', nb.vspUrl(star.name || '', chartFov(), 14));
        const pos = place && star.ra != null ? altAz(Number(star.ra), Number(star.dec), place.lat, place.lon, new Date()) : null;
        let meta = '<span>' + typeLinks(star.vartype) + '</span>';
        if (settings.scope70 && star.reach70) {
            saveReach(star.name, star.reach70);
            meta += '<span>' + esc(REACH[star.reach70] || '') + '</span>';
        }
        if (star.magmax != null && star.magmin != null) {
            meta += '<span>' + esc(star.magmax) + '–' + esc(star.magmin) + '</span>';
        }
        campaignsForStar(star.name).forEach(function (campaign) {
            meta += '<span class="av-chip ' + campaignStateClass(campaign.state) + '" title="' + esc(campaign.title || '') + '">' +
                esc(campaign.state || 'Campaign') + '</span>';
        });
        $('#av-meta').html(meta);
        loadVsxFacts(star.name || '');
        renderCampaignNow(star.name || '');
        drawAlt(pos);
        document.getElementById('av-research-box').hidden = !star.name;
        if (star.ra != null) {
            const q = 'ra=' + encodeURIComponent(star.ra) + '&dec=' + encodeURIComponent(star.dec) + '&survey=DSS2%20Red';
            $('#av-finders-wrap').prop('hidden', false);
            $('#av-wide').attr('src', 'api/skyview_jpeg.php?' + q + '&size=1.8');
            $('#av-narrow').attr('src', 'api/skyview_jpeg.php?' + q + '&size=0.7');
        }
        if (researchStar === star.name) drawCurve(researchPoints);
        if (!editId && star.name && !$('#av-chart').val()) {
            const prior = rememberedChart(star.name);
            if (prior) {
                $('#av-chart').val(prior.chartId || '');
                if (!$('#av-chart-url').val() && prior.chartUrl) $('#av-chart-url').val(prior.chartUrl);
            }
        }
        renderList();
        renderSaved();
        if (!$('#av-name').is(':focus')) $('#av-name').val(star.name || '');
        if (window.highlightGlossaryTerms) window.highlightGlossaryTerms();
        loadVspChart(star.name || '');
    }

    function typeLinks(raw) {
        return String(raw || 'unknown').split(/([^A-Za-z0-9]+)/).map(function (part) {
            if (!/[A-Za-z]/.test(part)) return esc(part);
            const key = part.toLowerCase();
            return '<span class="glossary-term-highlight" data-glossary-key="' + esc(key) + '">' + esc(part) + '</span>';
        }).join('');
    }

    function loadStar(name) {
        status('Looking up ' + name);
        $('#av-name').val(name);
        resetResearch();
        chartData = null;
        chartLoad++;
        const query = { action: 'star', name: name };
        if (settings.scope70) query.scope = '70';
        $.getJSON('api/aavso.php', query)
            .done(function (data) {
                if (!data.success) { status(data.error || 'Lookup failed'); return; }
                showStar(data);
                history.replaceState(null, '', 'aavso-observer.php?star=' + encodeURIComponent(data.star.name || name));
                status('');
            })
            .fail(function () { status('AAVSO lookup failed'); });
    }

    function drawCurve(points) {
        const canvas = document.getElementById('av-curve');
        const label = document.getElementById('av-curve-label');
        const usable = (points || []).filter(function (point) { return point.jd && point.magnitude != null && !point.fainterthan; });
        label.hidden = false;
        if (!usable.length) {
            canvas.hidden = true;
            label.textContent = 'No recent AAVSO magnitudes on the newest page.';
            return;
        }
        canvas.hidden = false;
        const bands = Array.from(new Set(usable.map(function (point) { return point.band; }).filter(Boolean)));
        label.textContent = 'Other observers. Brighter is higher.' + (bands.length ? ' ' + bands.join(', ') : '');
        const dpr = window.devicePixelRatio || 1;
        const cssH = 180;
        canvas.style.width = '100%';
        canvas.style.height = cssH + 'px';
        const cssW = Math.max(200, Math.floor(canvas.clientWidth || document.getElementById('av-panel-observe').clientWidth || 320));
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const styles = getComputedStyle(document.documentElement);
        const ink = styles.getPropertyValue('--text-muted').trim() || '#94a3b8';
        const line = styles.getPropertyValue('--border-color').trim() || '#334155';
        ctx.clearRect(0, 0, cssW, cssH);
        const jds = usable.map(function (point) { return point.jd; });
        const mags = usable.map(function (point) { return Number(point.magnitude); });
        const j0 = Math.min.apply(null, jds);
        const j1 = Math.max.apply(null, jds);
        let mBright = Math.min.apply(null, mags);
        let mFaint = Math.max.apply(null, mags);
        if (mFaint - mBright < 0.4) {
            const mid = (mBright + mFaint) / 2;
            mBright = mid - 0.2;
            mFaint = mid + 0.2;
        }
        const left = 52;
        const right = cssW - 12;
        const top = 16;
        const bottom = cssH - 28;
        ctx.strokeStyle = line;
        ctx.fillStyle = ink;
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'right';
        for (let i = 0; i <= 4; i++) {
            const mag = mBright + (mFaint - mBright) * (i / 4);
            const y = top + (bottom - top) * (i / 4);
            ctx.beginPath();
            ctx.moveTo(left, y);
            ctx.lineTo(right, y);
            ctx.stroke();
            ctx.fillText(mag.toFixed(2), left - 6, y + 4);
        }
        const span = j1 - j0;
        function xOf(jd) {
            if (span < 1e-6) return (left + right) / 2;
            return left + ((jd - j0) / span) * (right - left);
        }
        function yOf(mag) {
            return top + ((mag - mBright) / (mFaint - mBright)) * (bottom - top);
        }
        ctx.textAlign = 'left';
        ctx.fillText(new Date((j0 - 2440587.5) * 86400000).toISOString().slice(0, 10), left, cssH - 8);
        ctx.textAlign = 'right';
        ctx.fillText(span < 1e-6 ? 'one time' : new Date((j1 - 2440587.5) * 86400000).toISOString().slice(0, 10), right, cssH - 8);
        usable.forEach(function (point) {
            ctx.fillStyle = BAND[point.band] || '#e29f2d';
            ctx.beginPath();
            ctx.arc(xOf(point.jd), yOf(Number(point.magnitude)), 3.5, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    function chip(record) {
        const bits = ['<span class="av-chip ' + (record.status === 'real' ? 'real' : '') + '">' + esc(record.status) + '</span>'];
        if (record.needsReview) bits.push('<span class="av-chip review">review</span>');
        if ((record.exports || []).length) bits.push('<span class="av-chip exported">exported ' + record.exports.length + '</span>');
        if (record.submittedAt) bits.push('<span class="av-chip submitted">submitted</span>');
        return bits.join(' ');
    }

    function whenText(record) {
        if (record.observed) return record.observed.utc + ' JD ' + record.observed.jd;
        if (record.legacy && record.legacy.when) return 'Old clock ' + record.legacy.when + ', not an observation time';
        return 'Time not set';
    }

    function renderSaved() {
        const rows = notebook.records.filter(function (row) { return !current || row.star === current.name; });
        if (!rows.length) { $('#av-saved').html(''); return; }
        let html = '';
        rows.forEach(function (row) {
            const mag = row.fainterThan ? '<' + row.magnitude : row.magnitude;
            const thumb = row.photoId ? '<img class="av-thumb" data-photo="' + esc(row.photoId) + '" alt="Photo note">' : '';
            html += '<div class="av-saved"><div class="av-row">' + thumb +
                '<span>' + esc(whenText(row)) + '</span><b>' + esc(mag || 'no mag') + '</b>' + chip(row) +
                '<button type="button" class="btn btn-sm btn-outline-secondary av-edit" data-id="' + esc(row.id) + '">Edit</button></div></div>';
        });
        $('#av-saved').html(html);
        $('#av-saved .av-thumb').each(function () {
            const el = this;
            photoStore('get', $(this).data('photo')).then(function (blob) {
                if (blob) el.src = URL.createObjectURL(blob);
            });
        });
    }

    function setStatus(next) {
        formStatus = next === 'real' ? 'real' : 'practice';
        document.getElementById('av-status-practice').classList.toggle('is-on', formStatus === 'practice');
        document.getElementById('av-status-real').classList.toggle('is-on', formStatus === 'real');
    }

    function refreshTime() {
        const observed = nb.observeFromParts($('#av-obs-local').val(), nb.parseOffset($('#av-offset').val()));
        document.getElementById('av-utc').textContent = observed ? observed.utc + '  JD ' + observed.jd : 'Time not set';
    }

    function readForm() {
        const star = $('#av-name').val().trim();
        const existing = editId ? notebook.records.find(function (row) { return row.id === editId; }) : null;
        const lookedUp = !!(current && current.name === star);
        const kept = !!(existing && existing.starValidated && existing.star === star);
        return {
            id: editId || undefined,
            star: star,
            starValidated: lookedUp || kept,
            status: formStatus,
            observedLocal: $('#av-obs-local').val(),
            offsetMinutes: nb.parseOffset($('#av-offset').val()),
            magnitude: $('#av-mag').val(),
            fainterThan: document.getElementById('av-faint').checked,
            observerCode: $('#av-obscode').val(),
            comp1: $('#av-comp1').val(),
            comp2: $('#av-comp2').val(),
            chartId: $('#av-chart').val(),
            chartUrl: $('#av-chart-url').val(),
            commentCodes: selectedCodes.slice(),
            notes: $('#av-comment').val(),
            equipment: {
                preset: $('#av-preset').val(),
                label: $('#av-preset').val() === 'other' ? $('#av-scope-label').val().trim() : '',
                eyepiece: $('#av-eye').val(),
                conditions: $('#av-conditions').val()
            },
            photoId: $('#av-photo').data('photoId') || ''
        };
    }

    function fillForm(record) {
        editId = record ? record.id : null;
        setStatus(record ? record.status : 'practice');
        $('#av-obs-local').val(record && record.observed ? record.observed.local : '');
        $('#av-offset').val(record && record.observed ? nb.formatOffset(record.observed.offsetMinutes) : nb.formatOffset(nb.browserOffsetMinutes(new Date())));
        $('#av-mag').val(record ? record.magnitude : '');
        document.getElementById('av-faint').checked = !!(record && record.fainterThan);
        $('#av-obscode').val(record ? record.observerCode : settings.observerCode);
        if (!record && settings.observerCode) $('#av-obscode').val(settings.observerCode);
        $('#av-comp1').val(record ? record.comp1 : '');
        $('#av-comp2').val(record ? record.comp2 : '');
        $('#av-chart').val(record ? record.chartId : '');
        $('#av-chart-url').val(record ? record.chartUrl : '');
        selectedCodes = record ? (record.commentCodes || []).slice() : [];
        $('#av-comment').val(record ? record.notes : '');
        const gear = record && record.equipment ? record.equipment : null;
        const preset = gear && gear.preset ? gear.preset : '';
        $('#av-preset').val(preset);
        $('#av-scope-label').val(preset === 'other' && gear ? gear.label : '');
        $('#av-eye').val(gear && gear.eyepiece ? gear.eyepiece : '');
        $('#av-conditions').val(gear && gear.conditions ? gear.conditions : '');
        if (!$('#av-obscode').val() && settings.observerCode) $('#av-obscode').val(settings.observerCode);
        $('#av-photo').val('').data('photoId', record ? record.photoId : '');
        syncGearFromPreset();
        document.getElementById('av-save').textContent = editId ? 'Save changes' : 'Save estimate';
        renderCodes();
        renderScope();
        refreshTime();
        syncSkyPicks();
        renderCompList();
        updateBracketHint();
    }

    function clearWork() {
        editId = null;
        fillForm(null);
        localStorage.removeItem(nb.KEYS.draft);
        $('#av-photo-preview').attr('hidden', true).attr('src', '');
    }

    function saveDraft() {
        const draft = readForm();
        draft.editId = editId;
        localStorage.setItem(nb.KEYS.draft, JSON.stringify(draft));
    }

    function restoreDraft() {
        const raw = localStorage.getItem(nb.KEYS.draft);
        if (!raw) return;
        try {
            const draft = JSON.parse(raw);
            editId = draft.editId || null;
            fillForm(draft);
            if (draft.observedLocal) $('#av-obs-local').val(draft.observedLocal);
            if (draft.offsetMinutes != null) $('#av-offset').val(nb.formatOffset(draft.offsetMinutes));
            refreshTime();
        } catch (error) {}
    }

    function storeNotebook(next) {
        notebook = next;
        nb.saveNotebook(localStorage, notebook);
        previewKey = '';
        lastFile = null;
        document.getElementById('av-download').disabled = true;
    }

    function renderReview() {
        const box = document.getElementById('av-review-list');
        if (!notebook.records.length) {
            box.innerHTML = '<p class="av-note">No records yet.</p>';
            document.getElementById('av-select-ready').hidden = true;
            document.getElementById('av-preview').hidden = true;
            document.getElementById('av-download').hidden = true;
            return;
        }
        document.getElementById('av-select-ready').hidden = false;
        document.getElementById('av-preview').hidden = false;
        document.getElementById('av-download').hidden = false;
        let html = '';
        notebook.records.forEach(function (record) {
            const reasons = nb.exclusionReasons(record);
            const mag = nb.formatMagnitude(record.magnitude, record.fainterThan) || record.magnitude || 'no mag';
            html += '<div class="av-review-row"><label class="av-row"><input type="checkbox" class="av-pick" data-id="' + esc(record.id) + '"> <b>' +
                esc(record.star) + '</b> ' + esc(mag) + ' ' + chip(record) + '</label><div class="av-note">' + esc(whenText(record)) + '</div>';
            if (reasons.length) html += '<div class="av-note">' + esc(reasons.join(' ')) + '</div>';
            html += '<div class="av-actions"><button type="button" class="btn btn-sm btn-outline-secondary av-edit" data-id="' + esc(record.id) + '">Edit</button>';
            if (record.status === 'real') {
                html += '<button type="button" class="btn btn-sm btn-outline-secondary av-submitted" data-id="' + esc(record.id) + '">I submitted this</button>';
            }
            html += '</div></div>';
        });
        box.innerHTML = html;
    }

    function selectedIds() {
        return $('.av-pick:checked').map(function () { return $(this).data('id'); }).get();
    }

    function selectedRecords() {
        const ids = selectedIds();
        return notebook.records.filter(function (record) { return ids.indexOf(record.id) !== -1; });
    }

    function showFile(file) {
        const summary = document.getElementById('av-export-summary');
        const pre = document.getElementById('av-file');
        let html = '<p class="av-note">' + file.included.length + ' ready. ' + file.excluded.length + ' excluded.</p>';
        file.excluded.forEach(function (row) {
            html += '<p class="av-note">' + esc(row.star || row.id) + ': ' + esc(row.reasons.join(' ')) + '</p>';
        });
        file.warnings.forEach(function (warning) { html += '<p class="av-note">' + esc(warning) + '</p>'; });
        file.duplicateWarnings.forEach(function (warning) { html += '<p class="av-note">' + esc(warning) + '</p>'; });
        if ((file.included || []).some(function (record) { return (record.exports || []).length; })) {
            html += '<p class="av-note">Some selected records were exported before. Downloading again does not submit them.</p>';
        }
        summary.innerHTML = html;
        pre.hidden = !file.text;
        pre.textContent = file.text;
        lastFile = file;
        previewKey = selectedIds().join(',');
        document.getElementById('av-download').disabled = !file.text;
    }

    function download(filename, text, type) {
        const blob = new Blob([text], { type: type });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        link.click();
        setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
    }

    function photoDb() {
        return new Promise(function (resolve, reject) {
            const req = indexedDB.open('aavso-notes', 1);
            req.onupgradeneeded = function () {
                if (!req.result.objectStoreNames.contains('photos')) req.result.createObjectStore('photos');
            };
            req.onsuccess = function () { resolve(req.result); };
            req.onerror = function () { reject(req.error); };
        });
    }

    function photoStore(mode, key, value) {
        return photoDb().then(function (db) {
            return new Promise(function (resolve, reject) {
                const tx = db.transaction('photos', mode === 'get' ? 'readonly' : 'readwrite');
                const store = tx.objectStore('photos');
                const req = mode === 'get' ? store.get(key) : store.put(value, key);
                req.onsuccess = function () { resolve(req.result); };
                req.onerror = function () { reject(req.error); };
            });
        });
    }

    function photoAll() {
        return photoDb().then(function (db) {
            return new Promise(function (resolve, reject) {
                const tx = db.transaction('photos', 'readonly');
                const out = [];
                const req = tx.objectStore('photos').openCursor();
                req.onerror = function () { reject(req.error); };
                req.onsuccess = function () {
                    const cursor = req.result;
                    if (!cursor) { resolve(out); return; }
                    const blob = cursor.value;
                    const reader = new FileReader();
                    reader.onload = function () {
                        out.push({
                            id: String(cursor.key),
                            mime: blob && blob.type ? blob.type : 'application/octet-stream',
                            base64: String(reader.result).split(',')[1] || ''
                        });
                        cursor.continue();
                    };
                    reader.onerror = function () { cursor.continue(); };
                    reader.readAsDataURL(blob);
                };
            });
        });
    }

    function shrinkPhoto(file) {
        return new Promise(function (resolve) {
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = function () {
                const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(img.width * scale));
                canvas.height = Math.max(1, Math.round(img.height * scale));
                canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
                URL.revokeObjectURL(url);
                canvas.toBlob(function (blob) { resolve(blob || file); }, 'image/jpeg', 0.82);
            };
            img.onerror = function () { URL.revokeObjectURL(url); resolve(file); };
            img.src = url;
        });
    }

    function putBase64(photo) {
        const bytes = atob(photo.base64 || '');
        const arr = new Uint8Array(bytes.length);
        for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
        return photoStore('put', photo.id, new Blob([arr], { type: photo.mime || 'image/jpeg' }));
    }

    function fitFinder(viewer) {
        if (!viewer || !viewer.imageData || !viewer.viewerData) return;
        const ratio = Math.min(
            viewer.viewerData.width / viewer.imageData.naturalWidth,
            viewer.viewerData.height / viewer.imageData.naturalHeight
        );
        if (ratio > 0 && isFinite(ratio)) viewer.zoomTo(ratio);
    }

    function openViewer(images, index) {
        const gallery = document.getElementById('av-viewer-gallery');
        const slots = gallery.querySelectorAll('img');
        images.forEach(function (item, i) {
            if (!slots[i]) return;
            slots[i].src = item.src;
            slots[i].alt = item.alt || '';
        });
        if (finderViewer) {
            try { finderViewer.destroy(); } catch (error) {}
        }
        if (wheelBound) document.removeEventListener('wheel', wheelBound, true);
        finderViewer = new Viewer(gallery, {
            inline: false,
            button: true,
            navbar: images.length > 1,
            title: function (image) { return image.alt || ''; },
            zoomOnWheel: true,
            zoomOnTouch: true,
            movable: true,
            zoomable: true,
            rotatable: true,
            scalable: true,
            transition: false,
            keyboard: true,
            toolbar: {
                zoomIn: true, zoomOut: true, oneToOne: true, reset: true,
                rotateLeft: true, rotateRight: true, flipHorizontal: true, flipVertical: true,
                prev: images.length > 1, next: images.length > 1
            },
            viewed: function () { fitFinder(this.viewer); },
            shown: function () {
                const viewer = this.viewer;
                wheelBound = function (event) {
                    if (!event.target.closest('.viewer-container')) return;
                    event.preventDefault();
                    viewer.zoom(event.deltaY < 0 ? 0.2 : -0.2, true);
                };
                document.addEventListener('wheel', wheelBound, { capture: true, passive: false });
            },
            hidden: function () {
                if (wheelBound) document.removeEventListener('wheel', wheelBound, true);
                wheelBound = null;
            }
        });
        finderViewer.view(index || 0);
    }

    function withMark(img) {
        if (!img.naturalWidth) return img.src;
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const r = Math.max(14, Math.round(img.naturalWidth * 0.035));
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(canvas.width / 2, canvas.height / 2, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(226, 159, 45, 0.95)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(canvas.width / 2, canvas.height / 2, r, 0, Math.PI * 2);
        ctx.stroke();
        return canvas.toDataURL('image/jpeg', 0.92);
    }

    function boot() {
        if (!nb) { status('Notebook script failed to load'); return; }
        const loaded = nb.persistMigration(localStorage);
        if (loaded.corrupt) status('The saved notebook could not be read. It was left untouched.');
        else notebook = loaded;
        if (loaded.migrated) status('Older estimates were kept and marked for review.');
        settings = nb.loadSettings(localStorage);
        loadReach();
        renderScope();
        renderFirst();
        renderCodes();
        fillForm(null);
        restoreDraft();
        renderSaved();
        rebuildCampaignIndex();
        renderSkyControls();
        initTonightPanel();
        renderGuidePanel();
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(function (pos) {
                place = { lat: pos.coords.latitude, lon: pos.coords.longitude };
                $('#av-place').text('Site ' + place.lat.toFixed(2) + ', ' + place.lon.toFixed(2));
                if (current) showStar({ star: current });
            }, function () {
                $('#av-place').text('Location is off. Altitude stays hidden.');
            });
        }
        $.getJSON('api/aavso.php', { action: 'overview' }).done(function (data) {
            if (!data.success) { status(data.error || 'Campaigns unavailable'); return; }
            campaigns = data.campaigns || [];
            rebuildCampaignIndex();
            renderList();
            renderFirst();
            if (current) renderCampaignNow(current.name);
        });
        const params = new URLSearchParams(location.search);
        if (params.get('star')) loadStar(params.get('star'));
        else loadStar('bet Dor');
        whenSky(function () {
            window.AavsoSky.setSkyPickHandler(offerCompSlot);
        });
        const tip = document.getElementById('av-tip');
        document.querySelectorAll('#av-sky-wrap [data-tip]').forEach(function (el) {
            el.addEventListener('pointerenter', function (event) {
                tip.textContent = el.getAttribute('data-tip');
                tip.hidden = false;
                const box = tip.getBoundingClientRect();
                let x = event.clientX + 14;
                let y = event.clientY - box.height - 10;
                if (x + box.width > window.innerWidth - 8) x = window.innerWidth - box.width - 8;
                if (y < 8) y = event.clientY + 16;
                tip.style.left = x + 'px';
                tip.style.top = y + 'px';
            });
            el.addEventListener('pointerleave', function () { tip.hidden = true; });
        });
        function toggleDrawer(id, button) {
            const panel = document.getElementById(id);
            panel.hidden = !panel.hidden;
            button.setAttribute('aria-pressed', panel.hidden ? 'false' : 'true');
        }
        $('#av-open-targets').on('click', function () { toggleDrawer('av-drawer-targets', this); });
        $('#av-close-targets').on('click', function () {
            document.getElementById('av-drawer-targets').hidden = true;
            document.getElementById('av-open-targets').setAttribute('aria-pressed', 'false');
        });
        $('#av-open-estimate').on('click', function () { toggleDrawer('av-drawer-log', this); });
        $('#av-close-estimate').on('click', function () {
            document.getElementById('av-drawer-log').hidden = true;
            document.getElementById('av-open-estimate').setAttribute('aria-pressed', 'false');
        });
        $('#av-survey').on('change', function () {
            whenSky(function () { window.AavsoSky.setSkySurvey($('#av-survey').val()); });
        });
        $('#av-blend').on('input', function () {
            const img = document.getElementById('av-photo-layer');
            const value = Number(this.value);
            document.getElementById('av-blend-value').textContent = value + '%';
            if (img) img.style.opacity = String(value / 100);
        });
        $('#av-fov').on('input', function () {
            const minutes = Number(this.value);
            document.getElementById('av-fov-value').textContent = minutes + '′';
            whenSky(function () { window.AavsoSky.setSkyFov(minutes); });
        });
        function pressLayer(button, boxId) {
            const box = document.getElementById(boxId);
            box.checked = !box.checked;
            button.setAttribute('aria-pressed', box.checked ? 'true' : 'false');
            refreshSkyLayers();
        }
        $('#av-toggle-comps').on('click', function () { pressLayer(this, 'av-show-comps'); });
        $('#av-toggle-vars').on('click', function () { pressLayer(this, 'av-show-vars'); });
        $('#av-toggle-labels').on('click', function () { pressLayer(this, 'av-show-labels'); });
        const fxSpec = [
            ['brightness', 'Brightness', 0, 300, 100, '%'],
            ['contrast', 'Contrast', 0, 300, 100, '%'],
            ['saturate', 'Saturation', 0, 300, 100, '%'],
            ['hue', 'Hue', -180, 180, 0, '°'],
            ['invert', 'Invert', 0, 100, 0, '%'],
            ['grayscale', 'Grayscale', 0, 100, 0, '%'],
            ['sepia', 'Sepia', 0, 100, 0, '%'],
            ['blur', 'Blur', 0, 8, 0, 'px']
        ];
        const fx = {};
        const fxRows = document.getElementById('av-fx-rows');
        fxSpec.forEach(function (spec) {
            fx[spec[0]] = spec[4];
            const row = document.createElement('label');
            row.className = 'rg-field rg-blend';
            row.append(document.createTextNode(spec[1] + ' '));
            const input = document.createElement('input');
            input.type = 'range';
            input.min = spec[2];
            input.max = spec[3];
            input.value = spec[4];
            input.dataset.fx = spec[0];
            const out = document.createElement('output');
            out.textContent = spec[4] + spec[5];
            row.append(input, out);
            fxRows.appendChild(row);
            input.addEventListener('input', function () {
                fx[spec[0]] = Number(input.value);
                out.textContent = input.value + spec[5];
                const canvas = document.querySelector('#av-sky canvas');
                if (!canvas) return;
                canvas.style.filter = 'brightness(' + fx.brightness + '%) contrast(' + fx.contrast + '%) saturate(' + fx.saturate + '%) hue-rotate(' + fx.hue + 'deg) invert(' + fx.invert + '%) grayscale(' + fx.grayscale + '%) sepia(' + fx.sepia + '%) blur(' + fx.blur + 'px)';
            });
        });
        $('#av-fx-open').on('click', function () {
            document.getElementById('av-fx').hidden = !document.getElementById('av-fx').hidden;
        });
        $('#av-fx-close').on('click', function () { document.getElementById('av-fx').hidden = true; });
        $('#av-fx-reset').on('click', function () {
            fxRows.querySelectorAll('input').forEach(function (input) {
                const spec = fxSpec.find(function (row) { return row[0] === input.dataset.fx; });
                input.value = spec[4];
                input.dispatchEvent(new Event('input'));
            });
        });
        let comparisonUrl = '';
        $('#av-add-photo').on('click', function () {
            if (!comparisonUrl) {
                document.getElementById('av-photo-map').click();
                return;
            }
            const stage = document.getElementById('av-stage');
            const split = stage.classList.toggle('is-split');
            document.getElementById('av-photo-layer').hidden = split;
            this.textContent = split ? 'Overlay photo' : 'Side by side';
        });
        $('#av-photo-map').on('change', function () {
            const file = this.files && this.files[0];
            if (!file) return;
            comparisonUrl = URL.createObjectURL(file);
            document.getElementById('av-photo-side').src = comparisonUrl;
            document.getElementById('av-stage').classList.add('is-split');
            document.getElementById('av-photo-layer').hidden = true;
            whenSky(function () { window.AavsoSky.setPhotoOverlay(comparisonUrl, Number($('#av-blend').val()) / 100); });
            document.getElementById('av-blend-wrap').hidden = false;
            document.getElementById('av-add-photo').textContent = 'Overlay photo';
        });
    }

    $('#av-suggest-comps').on('click', suggestCompsFromMag);

    $('#av-comp-list').on('click', 'button[data-comp]', function () {
        setCompRole($(this).data('role'), String($(this).data('comp')));
    });

    $('#av-vsp-img').on('click', function () {
        if (!this.src || !window.Viewer) return;
        openViewer([{ src: this.src, alt: this.alt || 'VSP chart' }], 0);
    });

    $('#av-sky-tools').on('change', 'input, select', function () {
        refreshSkyLayers();
    });

    $('#av-list, #av-first, #av-campaign-now').on('click', '.av-target', function () {
        loadStar($(this).data('star'));
    });

    $('#av-search').on('submit', function (event) {
        event.preventDefault();
        loadStar($('#av-name').val().trim());
    });

    $('#av-scope, #av-hide-faint').on('change', function () {
        settings.scope70 = document.getElementById('av-scope').checked;
        settings.hideFaint = document.getElementById('av-hide-faint').checked;
        nb.saveSettings(localStorage, settings);
        renderScope();
        renderList();
        if (current && settings.scope70) loadStar(current.name);
    });

    $('#av-tab-observe').on('click', function () { showPanel('observe'); });
    $('#av-tab-log').on('click', function () { showPanel('log'); });
    $('#av-tab-review').on('click', function () { showPanel('review'); });
    $('#av-tab-guide').on('click', function () { showPanel('guide'); });

    $('#av-status-practice').on('click', function () { setStatus('practice'); saveDraft(); });
    $('#av-status-real').on('click', function () { setStatus('real'); saveDraft(); });

    $('#av-codes').on('click', 'button', function () {
        const code = $(this).data('code');
        const index = selectedCodes.indexOf(code);
        if (index === -1) selectedCodes.push(code);
        else selectedCodes.splice(index, 1);
        renderCodes();
        saveDraft();
    });

    $('#av-now').on('click', function () {
        const offset = nb.parseOffset($('#av-offset').val());
        if (offset == null) { status('Enter the offset as +00:00'); return; }
        const shifted = new Date(Date.now() + offset * 60000);
        $('#av-obs-local').val(shifted.toISOString().slice(0, 19));
        refreshTime();
        saveDraft();
    });

    $('#av-log').on('input change', 'input, select', function () {
        refreshTime();
        updateBracketHint();
        syncSkyPicks();
        clearTimeout(draftTimer);
        draftTimer = setTimeout(saveDraft, 250);
    });

    $('#av-preset').on('change', function () {
        syncGearFromPreset();
        renderScope();
    });

    $('#av-obscode').on('change', function () {
        settings.observerCode = $(this).val().trim();
        nb.saveSettings(localStorage, settings);
    });

    $('#av-cancel').on('click', function () {
        clearWork();
        status('Edits cancelled. Saved records were not changed.');
    });

    $('#av-log').on('submit', function (event) {
        event.preventDefault();
        const input = readForm();
        const file = document.getElementById('av-photo').files[0];
        const finish = function () {
            const result = nb.commitRecord(notebook, input, {});
            if (result.errors.length) { status(result.errors[0]); return; }
            if (input.observerCode) {
                settings.observerCode = input.observerCode;
                nb.saveSettings(localStorage, settings);
            }
            storeNotebook(result.notebook);
            localStorage.removeItem(nb.KEYS.draft);
            const problems = nb.fieldProblems(result.record);
            status(problems.length
                ? 'Saved. Still needs review: ' + problems[0]
                : (result.record.status === 'real' ? 'Real estimate saved. It is not submitted.' : 'Practice estimate saved in this browser.'));
            editId = result.record.id;
            document.getElementById('av-save').textContent = 'Save changes';
            $('#av-photo').val('');
            renderSaved();
        };
        if (!file) { finish(); return; }
        const photoId = input.photoId || ('p' + Date.now());
        input.photoId = photoId;
        shrinkPhoto(file).then(function (blob) {
            return photoStore('put', photoId, blob);
        }).then(finish).catch(function () {
            input.photoId = '';
            finish();
            status('Estimate saved. The photo could not be stored.');
        });
    });

    $('#av-saved, #av-review-list').on('click', '.av-edit', function () {
        const id = $(this).data('id');
        const record = notebook.records.find(function (row) { return row.id === id; });
        if (!record) return;
        showPanel('observe');
        fillForm(record);
        if (record.star) $('#av-name').val(record.star);
        status('Editing this record. Cancel leaves the saved copy as it is.');
    });

    $('#av-research').on('click', function () {
        document.getElementById('av-research-warn').hidden = false;
        document.getElementById('av-research-show').hidden = false;
    });

    $('#av-research-show').on('click', function () {
        if (!current) return;
        status('Loading other observers');
        $.getJSON('api/aavso.php', { action: 'star', name: current.name, history: '1', scope: settings.scope70 ? '70' : undefined })
            .done(function (data) {
                if (!data.success) { status(data.error || 'History failed'); return; }
                researchStar = data.star.name || current.name;
                researchPoints = data.observations || [];
                showStar(data);
                status('Other observers are visible. Finish your own estimate before you rely on them.');
            })
            .fail(function () { status('AAVSO history failed'); });
    });

    $('#av-finders').on('click', 'img', function () {
        if (!this.src || !window.Viewer) return;
        openViewer([
            { src: withMark(document.getElementById('av-wide')), alt: 'Historical DSS, wide field, target circled' },
            { src: withMark(document.getElementById('av-narrow')), alt: 'Historical DSS, narrow field, target circled' }
        ], $('#av-finders img').index(this));
    });

    $('#av-photo').on('change', function () {
        const file = this.files && this.files[0];
        const preview = document.getElementById('av-photo-preview');
        if (!file) { preview.hidden = true; return; }
        preview.hidden = false;
        preview.src = URL.createObjectURL(file);
        status('Photo attached as a note. Type the estimate you made at the eyepiece.');
        exifDateFromFile(file).then(function (isoLocal) {
            if (!isoLocal || $('#av-obs-local').val()) return;
            openDialog('Use the photo clock for observed time? You can still edit it.', [
                { label: 'Keep empty', run: function () {} },
                { label: 'Use photo time', primary: true, run: function () {
                    $('#av-obs-local').val(isoLocal);
                    if (!$('#av-offset').val()) {
                        $('#av-offset').val(nb.formatOffset(nb.browserOffsetMinutes(new Date())));
                    }
                    refreshTime();
                    saveDraft();
                } }
            ]);
        });
    });

    $('#av-photo-preview').on('click', function () {
        if (!this.src || !window.Viewer) return;
        openViewer([{ src: this.src, alt: 'Photo note' }], 0);
    });

    $('#av-saved').on('click', 'img', function () {
        if (!this.src || !window.Viewer) return;
        openViewer([{ src: this.src, alt: 'Photo note' }], 0);
    });

    $('#av-select-ready').on('click', function () {
        $('.av-pick').each(function () {
            const id = $(this).data('id');
            const record = notebook.records.find(function (row) { return row.id === id; });
            this.checked = !!(record && !nb.exclusionReasons(record).length);
        });
        document.getElementById('av-download').disabled = true;
    });

    $('#av-preview').on('click', function () {
        const file = nb.buildVisualFile(selectedRecords());
        showFile(file);
        if (!file.text) status('Nothing ready to export. The list says why.');
    });

    $('#av-review-list').on('change', '.av-pick', function () {
        document.getElementById('av-download').disabled = true;
    });

    $('#av-download').on('click', function () {
        if (!lastFile || selectedIds().join(',') !== previewKey) { status('Preview the file again before download.'); return; }
        if (!lastFile.text) { status('Nothing ready to export.'); return; }
        download('aavso-visual.txt', lastFile.text, 'text/plain');
        storeNotebook(nb.markExported(notebook, lastFile.included.map(function (record) { return record.id; }), new Date().toISOString()));
        renderReview();
        renderSaved();
        status('File downloaded. This does not submit it to AAVSO.');
    });

    $('#av-backup').on('click', function () {
        const include = document.getElementById('av-backup-photos').checked;
        const pack = function (photos) {
            const backup = nb.buildBackup(notebook, settings, photos, new Date().toISOString());
            download('aavso-notebook-backup.json', JSON.stringify(backup, null, 2), 'application/json');
            status(include ? 'Backup downloaded, including photo notes.' : 'Backup downloaded. Photos stayed in this browser.');
        };
        if (!include) { pack([]); return; }
        photoAll().then(pack).catch(function () {
            pack([]);
            status('Backup downloaded without photos. The photo store could not be read.');
        });
    });

    $('#av-import').on('change', function () {
        const file = this.files && this.files[0];
        this.value = '';
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
            let parsed;
            try { parsed = nb.parseBackup(String(reader.result)); }
            catch (error) { status('That file is not a notebook backup.'); return; }
            const plan = nb.planImport(notebook, parsed.notebook);
            const text = 'Add ' + plan.add.length + ', identical ' + plan.identical.length + ', conflicts ' + plan.conflict.length + ', possible duplicates ' + plan.duplicateObs.length + '. Nothing is replaced until you confirm.';
            openDialog(text, [
                { label: 'Cancel', run: function () { status('Import cancelled.'); } },
                { label: 'Skip conflicts', run: function () { applyParsed(parsed, []); } },
                { label: 'Replace conflicts', primary: true, run: function () { applyParsed(parsed, plan.conflict); } }
            ]);
        };
        reader.readAsText(file);
    });

    function applyParsed(parsed, replaceIds) {
        const applied = nb.applyImport(notebook, parsed.notebook, { confirmed: true, replaceIds: replaceIds });
        storeNotebook(applied.notebook);
        if (parsed.settings) {
            settings = Object.assign(settings, {
                scope70: !!parsed.settings.scope70,
                hideFaint: !!parsed.settings.hideFaint,
                observerCode: parsed.settings.observerCode || settings.observerCode
            });
            nb.saveSettings(localStorage, settings);
            renderScope();
        }
        const photos = parsed.photos || [];
        const keep = {};
        (parsed.notebook.records || []).forEach(function (row) {
            const brought = applied.plan.add.indexOf(row.id) !== -1 || replaceIds.indexOf(row.id) !== -1;
            if (brought && row.photoId) keep[row.photoId] = true;
        });
        const wanted = photos.filter(function (photo) { return keep[photo.id]; });
        const jobs = wanted.map(function (photo) { return putBase64(photo); });
        Promise.all(jobs).then(function () {
            renderSaved();
            renderReview();
            renderList();
            status('Import finished. ' + (replaceIds.length ? 'Conflicts were replaced.' : 'Conflicts were kept.'));
        }).catch(function () {
            renderReview();
            status('Records imported. One or more photos could not be restored.');
        });
    }

    $('#av-review-list').on('click', '.av-submitted', function () {
        const id = $(this).data('id');
        openDialog('This only records that you submitted it yourself. It does not send anything to AAVSO.', [
            { label: 'Cancel', run: function () {} },
            { label: 'Mark submitted', primary: true, run: function () {
                storeNotebook(nb.markSubmitted(notebook, id, new Date().toISOString()));
                renderReview();
                renderSaved();
                status('Marked submitted on this browser. AAVSO was not contacted.');
            } }
        ]);
    });

    $('#btn-theme-toggle').on('click', function () {
        const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
        document.documentElement.dataset.theme = next;
        try { localStorage.setItem('theme', next); } catch (error) {}
        if (researchStar) drawCurve(researchPoints);
    });

    window.addEventListener('resize', function () {
        if (researchStar) drawCurve(researchPoints);
    });

    boot();
})();
