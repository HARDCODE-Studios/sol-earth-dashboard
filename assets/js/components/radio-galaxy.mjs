// Local FITS for the examples. Roman WFI footprints and Gaia DR4 positions come from the public archives through api/roman_field.php. No API key.
const MIN_FOV = 5 / 3600;
const $ = (id) => document.getElementById(id);
function formatFov(deg) {
    const arcsec = deg * 3600;
    if (arcsec < 90) return Math.round(arcsec) + '″';
    const arcmin = arcsec / 60;
    if (arcmin < 10) {
        const tenths = Math.round(arcmin * 10) / 10;
        return (Number.isInteger(tenths) ? String(tenths) : tenths.toFixed(1)) + '′';
    }
    return Math.round(arcmin) + '′';
}
const status = (text, error = false) => { $('rg-status').textContent = text; $('rg-status').dataset.error = String(error); };
const finite = (value, min, max) => Number.isFinite(Number(value)) && value !== null && value !== '' && Number(value) >= min && Number(value) <= max;
const storageKey = (id) => 'sol-radio-notes-v1:' + id;
let A, manifest, source, views = [], radioOverlay, marks = [], selectedId = null, generation = 0, busy = false, imageFailure = false, failureNote = '', markers = [];
let tipText = '';
const pointer = {x: 0, y: 0};
let initialView = null;
const OPTICAL = {
    dss2: {label: 'DSS2 Red', short: 'DSS2 Red', survey: 'DSS2 Red'},
    dss2b: {label: 'DSS2 Blue', short: 'DSS2 Blue', survey: 'DSS2 Blue'},
    dss2ir: {label: 'DSS2 IR', short: 'DSS2 IR', survey: 'DSS2 IR'},
    '2mass': {label: '2MASS J', short: '2MASS', survey: '2MASS-J'},
    '2massh': {label: '2MASS H', short: '2MASS H', survey: '2MASS-H'},
    '2massk': {label: '2MASS K', short: '2MASS K', survey: '2MASS-K'},
    wise: {label: 'WISE 3.4', short: 'WISE', survey: 'WISE 3.4'},
    panstarrs: {label: 'PanSTARRS g', short: 'PanSTARRS', survey: 'PanSTARRS DR1 g', minDec: -30},
    roman: {label: 'Roman WFI', short: 'Roman', survey: 'Roman WFI', roman: true},
};
const RADIO = {
    nvss: {label: 'NVSS 1.4 GHz', short: 'NVSS', survey: 'NVSS', beam: 45, minDec: -40},
    vlass: {label: 'VLASS 3 GHz', short: 'VLASS', survey: 'VLASS', beam: 2.5, minDec: -40},
    sumss: {label: 'SUMSS 843 MHz', short: 'SUMSS', survey: 'SUMSS', beam: 45, maxDec: -30},
    tgss: {label: 'TGSS 150 MHz', short: 'TGSS', survey: 'TGSS ADR1', beam: 25, minDec: -53},
    first: {label: 'VLA FIRST 1.4 GHz', short: 'FIRST', survey: 'VLA FIRST', beam: 5, minDec: -10, maxDec: 65},
};
const ACTION_IDS = ['rg-reset','rg-candidate','rg-link','rg-export','rg-prev','rg-next','rg-name'];
const CURSOR_MODES = [
    {id: 'off', label: 'Off'},
    {id: 'purple', label: 'Purple', color: '#ff54ff'},
    {id: 'black', label: 'Black', color: '#000000'},
    {id: 'white', label: 'White', color: '#ffffff'},
];
function cursorModeFromParam(value) {
    if (value == null || value === '' || value === '1' || value === 'purple') return 'purple';
    if (value === '0' || value === 'off') return 'off';
    if (value === 'black' || value === 'white') return value;
    return 'purple';
}
let catalogueDoc = null, allSources = [];
function setActions(disabled) { for (const id of ACTION_IDS) { const el = $(id); if (el) el.disabled = disabled; } }
function opticalSurvey() { return OPTICAL[$('rg-optical-survey').value] || OPTICAL.dss2; }
function radioSurvey() { return RADIO[$('rg-radio-survey').value] || RADIO.nvss; }
function usesLocalRadio() {
    if (!source || !source.local) return false;
    const cached = source.radio && source.radio.survey ? source.radio.survey : 'NVSS';
    const radio = radioSurvey();
    return radio.survey === cached || radio.short === cached;
}
function chipState(id, ok, text) {
    const el = $(id);
    if (!el) return;
    el.dataset.ok = ok ? '1' : '0';
    el.hidden = !!ok;
    el.textContent = ok ? '' : (text || '');
    const pane = id === 'rg-optical-status' ? $('rg-optical') : id === 'rg-radio-status' ? $('rg-radio') : null;
    if (!pane) return;
    const waiting = !ok && /^(Fetching|Loading)/.test(el.textContent);
    const view = id === 'rg-optical-status' ? 0 : 1;
    const tiled = [...pending.values()].some((hole) => hole.view === view);
    const hasImage = views[view] && [...views[view].getStackLayers()].length > 0;
    pane.classList.toggle('is-wait', waiting && !tiled && !hasImage);
}
function coverageNote(dec) {
    const rad = $('rg-radio-survey').value;
    if ((rad === 'nvss' || rad === 'vlass') && dec < -40) return 'NVSS and VLASS stop at -40°. SUMSS covers the south.';
    if (rad === 'sumss' && dec > -30) return 'SUMSS is south of -30°. This field is north of that.';
    if (rad === 'tgss' && dec < -53) return 'TGSS is mostly north of -53°.';
    if (rad === 'first' && (dec < -10 || dec > 65)) return 'VLA FIRST covers about -10° to +65°. This field is outside it.';
    return '';
}
function sharperSurvey(dec) {
    const currentId = $('rg-radio-survey').value;
    const current = RADIO[currentId] || RADIO.nvss;
    let best = null;
    for (const [id, survey] of Object.entries(RADIO)) {
        if (id === currentId || survey.beam >= current.beam) continue;
        if (!inFootprint(survey, dec) || uncovered.has(coverKey(id, dec))) continue;
        if (!best || survey.beam < best.beam) best = survey;
    }
    return best;
}
function beamHint(dec) {
    if (!source || source.local) return '';
    const radio = radioSurvey();
    if (!radio.beam || radio.beam < 20) return '';
    const better = sharperSurvey(dec);
    if (!better) return '';
    return radio.short + ' beam is ' + radio.beam + '″. ' + better.short + ' is sharper here.';
}
function inFootprint(survey, dec) {
    if (!survey) return true;
    if (survey.minDec != null && dec < survey.minDec) return false;
    if (survey.maxDec != null && dec > survey.maxDec) return false;
    return true;
}
let radioLocked = false;
function skyviewUrl(surveyName, ra, dec, fovDeg) {
    const params = new URLSearchParams({survey: surveyName, ra: String(ra), dec: String(dec), size: String(fovDeg), v: '3'});
    return 'api/skyview_cutout.php?' + params.toString();
}
let liveBlobs = [];
function dropBlobs() {
    for (const url of liveBlobs) URL.revokeObjectURL(url);
    liveBlobs = [];
    tileBlobs.clear();
}
async function fetchFits(url, attempt = 0, onProgress) {
    const response = await fetch(url);
    if (response.status === 429 && attempt < 4) {
        await new Promise((resolve) => setTimeout(resolve, 4000));
        return fetchFits(url, attempt + 1, onProgress);
    }
    if (!response.ok) throw new Error(response.status === 429 ? 'busy' : 'nodata');
    const total = Number(response.headers.get('Content-Length')) || 0;
    const goal = total || 1065600;
    const report = (pct) => { if (onProgress) onProgress(pct); };
    if (!response.body) {
        const buffer = await response.arrayBuffer();
        if (new TextDecoder().decode(buffer.slice(0, 6)) !== 'SIMPLE') throw new Error('nodata');
        report(100);
        return URL.createObjectURL(new Blob([buffer]));
    }
    const reader = response.body.getReader();
    const chunks = [];
    let got = 0;
    let last = 0;
    while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        chunks.push(value);
        got += value.byteLength;
        const pct = Math.max(1, Math.min(99, Math.round(got / goal * 100)));
        if (pct !== last) { last = pct; report(pct); }
    }
    const out = new Uint8Array(got);
    let offset = 0;
    for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.byteLength; }
    if (new TextDecoder().decode(out.slice(0, 6)) !== 'SIMPLE') throw new Error('nodata');
    report(100);
    return URL.createObjectURL(new Blob([out]));
}
function readSaved(id) {
    try { const saved = JSON.parse(localStorage.getItem(storageKey(id)) || '{}'); return typeof saved === 'object' && saved !== null ? saved : {}; }
    catch (_) { return {}; }
}
function validCandidate(c) { return c && finite(c.ra, 0, 360) && finite(c.dec, -90, 90); }
function markId() { return 'm' + Math.random().toString(36).slice(2, 8); }
function coordText(ra, dec) { return 'RA ' + Number(ra).toFixed(4) + '°  Dec ' + Number(dec).toFixed(4) + '°'; }
function cleanMark(raw) {
    if (!validCandidate(raw)) return null;
    return {id: typeof raw.id === 'string' && raw.id ? raw.id : markId(), ra: Number(raw.ra), dec: Number(raw.dec), label: String(raw.label || 'Mark').slice(0, 80), hidden: !!raw.hidden};
}
function loadMarks(restore, saved) {
    const from = (value) => Array.isArray(value) ? value.map(cleanMark).filter(Boolean) : null;
    return from(restore && restore.marks) || (restore && validCandidate(restore.candidate) ? [cleanMark({ra: restore.candidate.ra, dec: restore.candidate.dec, label: 'Mark'})] : null) || from(saved.marks) || (validCandidate(saved.candidate) ? [cleanMark(saved.candidate)] : []);
}
function saveNotes() {
    if (!source) return;
    try {
        localStorage.setItem(storageKey(source.id), JSON.stringify({notes: $('rg-notes').value, marks, updatedAt: new Date().toISOString()}));
        $('rg-save-status').textContent = 'Saved';
    } catch (_) { $('rg-save-status').textContent = 'Storage full'; }
}
function showTip(text, event) {
    if (event && Number.isFinite(event.clientX)) {
        pointer.x = event.clientX;
        pointer.y = event.clientY;
    }
    tipText = text || '';
    const tip = $('rg-tip');
    if (!tip) return;
    if (!tipText) { tip.hidden = true; return; }
    tip.textContent = tipText;
    tip.hidden = false;
    const box = tip.getBoundingClientRect();
    let x = pointer.x + 14;
    let y = pointer.y + 14;
    if (x + box.width > window.innerWidth - 8) x = Math.max(8, pointer.x - box.width - 10);
    if (y + box.height > window.innerHeight - 8) y = Math.max(8, pointer.y - box.height - 10);
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
}
function paintMarkList() {
    const list = $('rg-marks');
    if (!list) return;
    list.replaceChildren();
    for (const mark of marks) {
        const li = document.createElement('li');
        li.className = 'rg-mark-row' + (mark.hidden ? ' is-hidden' : '') + (mark.id === selectedId ? ' is-on' : '');
        li.dataset.id = mark.id;
        const eye = document.createElement('button');
        eye.type = 'button';
        eye.className = 'rg-mini';
        eye.title = mark.hidden ? 'Show' : 'Hide';
        eye.innerHTML = '<i class="fas fa-' + (mark.hidden ? 'eye-slash' : 'eye') + '" aria-hidden="true"></i>';
        eye.addEventListener('click', () => { mark.hidden = !mark.hidden; paintMarks(); saveNotes(); });
        const input = document.createElement('input');
        input.type = 'text';
        input.maxLength = 80;
        input.value = mark.label;
        input.setAttribute('aria-label', 'Mark label');
        input.addEventListener('input', () => { mark.label = input.value.slice(0, 80); saveNotes(); paintCircles(); });
        const co = document.createElement('span');
        co.className = 'rg-co';
        co.textContent = Number(mark.ra).toFixed(3) + '°, ' + Number(mark.dec).toFixed(3) + '°';
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'rg-mini';
        del.title = 'Delete';
        del.innerHTML = '<i class="fas fa-trash" aria-hidden="true"></i>';
        del.addEventListener('click', () => { marks = marks.filter((item) => item.id !== mark.id); if (selectedId === mark.id) selectedId = null; paintMarks(); saveNotes(); });
        li.append(eye, input, co, del);
        list.append(li);
    }
}
function paintCircles() {
    for (const layer of markers) {
        layer.removeAll();
        for (const mark of marks) {
            if (mark.hidden) continue;
            const circle = A.circle(mark.ra, mark.dec, 8 / 3600, {color: '#35d9e8', hoverColor: '#ffffff', lineWidth: 2});
            circle._markId = mark.id;
            circle._tip = (mark.label || 'Mark') + '\n' + coordText(mark.ra, mark.dec);
            layer.addFootprints([circle]);
        }
    }
}
function paintMarks() { paintCircles(); paintMarkList(); }
function currentView() {
    const [ra, dec] = views[0].getRaDec();
    return {source: source.id, ra, dec, fov: views[0].getFov()[0], opacity: Number($('rg-opacity').value), marks};
}
function updateLinks() {
    if (!views.length || !source) return;
    const v = currentView();
    const coords = $('rg-coordinates');
    coords.replaceChildren();
    for (const [key, value] of [['RA', v.ra.toFixed(4) + '°'], ['Dec', v.dec.toFixed(4) + '°'], ['Width', (v.fov * 60).toFixed(1) + '′']]) {
        const item = document.createElement('span');
        const label = document.createElement('span');
        label.className = 'rg-stat-k';
        label.textContent = key;
        item.append(label, value);
        coords.append(item);
    }
    if (document.activeElement !== $('rg-fov')) {
        const minutes = Math.min(Number($('rg-fov').max), Math.max(Number($('rg-fov').min), v.fov * 60));
        $('rg-fov').value = String(minutes);
        $('rg-fov-value').textContent = formatFov(minutes / 60);
    }
    const params = new URLSearchParams({ra: v.ra.toFixed(7), dec: v.dec.toFixed(7), layer: 'ls-dr10', size: '512', pixscale: (v.fov * 3600 / 512).toFixed(5)});
    $('rg-legacy').href = 'https://www.legacysurvey.org/viewer/jpeg-cutout?' + params;
    // SkyView cutouts have a finite footprint. A conservative circle is fully inside it.
    const radians = Math.PI / 180; const a = Math.sin((v.dec - source.dec) * radians / 2) ** 2 + Math.cos(source.dec * radians) * Math.cos(v.dec * radians) * Math.sin((v.ra - source.ra) * radians / 2) ** 2; const separation = 2 * Math.asin(Math.sqrt(Math.min(1, a))) / radians;
    if (imageFailure) status(failureNote || 'An image did not load. No replacement is shown.', true);
    else if (warming) status('Loading the centre tiles…');
    else if (!busy && romanNote) status(romanNote, true);
    else if (!busy && source.local && source.fov && (separation + v.fov / 2 > source.fov / 2)) status('At or beyond a cached image boundary. Black areas may have no loaded pixels. Recenter to the example.', true);
    else if (!busy && !source.local) { const note = coverageNote(v.dec); status(note || beamHint(v.dec), Boolean(note)); }
    else if (!busy) status('');
    const underlay = $('rg-underlay');
    if (underlay) underlay.hidden = !romanSelected();
}
function sync(from, to) {
    trackRomanPhoto();
    if (busy) return;
    const center = from.getRaDec(), other = to.getRaDec(), fov = from.getFov()[0];
    if (Math.abs(center[0] - other[0]) > 1e-7 || Math.abs(center[1] - other[1]) > 1e-7) to.gotoRaDec(...center);
    if (Math.abs(fov - to.getFov()[0]) > 1e-7) to.setFoV(fov);
    if (!loadingTile && !restoring) pinFov(from.getFov()[0]);
    updateLinks();
    scheduleGrid();
    scheduleRoman();
    scheduleLabels();
    paintHoles();
}
function showMetadata() {
    const host = $('rg-metadata'); host.replaceChildren();
    const dl = document.createElement('dl');
    const optical = opticalSurvey(), radio = radioSurvey();
    const rows = source.local ? [
        ['Name', source.name],
        ['Centre', source.ra + '°, ' + source.dec + '°'],
        ['Optical', optical.short],
        ['Radio', 'NVSS · 45″'],
        ['Retrieved', manifest.retrievedAt],
        ['Scale', (source.fov * 3600 / 512).toFixed(3) + '″/px']
    ] : [
        ['ID', source.id],
        ['Field', source.field || ''],
        ['Centre', source.ra + '°, ' + source.dec + '°'],
        ['Rank', (source.rank + 1) + ' / ' + (catalogueDoc ? catalogueDoc.count : allSources.length)],
        ['Peak', source.peakMjy != null ? source.peakMjy + ' mJy/beam' : ''],
        ['Optical', optical.short],
        ['Radio', radio.short + (radio.beam ? ' · ' + radio.beam + '″' : '')],
        ['Cite', catalogueDoc ? catalogueDoc.citation : '']
    ];
    for (const [label, value] of rows) { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = label; dd.textContent = value; dl.append(dt, dd); }
    host.append(dl);
    $('rg-downloads').replaceChildren();
    const links = source.local
        ? [['Optical FITS', source.optical.file], ['Radio FITS', source.radio.file], ['Manifest', 'data/radio-galaxy/manifest.json']]
        : [['Catalogue', 'data/radio-galaxy/mgcls-catalogue.json'], ['DOI', 'https://doi.org/10.5281/zenodo.14440674'], ['MGCLS', 'https://doi.org/10.48479/7epd-w356']];
    for (const [label, file] of links) {
        const a = document.createElement('a'); a.textContent = label; a.href = file; if (source.local) a.download = ''; else { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
        $('rg-downloads').append(a);
    }
    $('rg-simbad').href = source.reference;
    loadNearby();
}
const NED_TYPE = {G: 'Galaxy', GPair: 'Pair', GTrpl: 'Triple', GGroup: 'Group', GClstr: 'Cluster', RadioS: 'Radio', QSO: 'QSO', UvS: 'UV', IrS: 'Infrared'};
let nedToken = 0;
function nearbyText(item) {
    const parts = [NED_TYPE[item.type] || item.type || 'Object'];
    if (item.redshift != null) parts.push('z ' + Number(item.redshift).toFixed(3));
    if (item.separation != null) parts.push(Number(item.separation).toFixed(2) + '′');
    return parts.join(' · ');
}
async function loadNearby() {
    const host = $('rg-nearby');
    if (!host || !source) return;
    const token = ++nedToken;
    host.replaceChildren();
    try {
        const response = await fetch('api/ned_lookup.php?ra=' + encodeURIComponent(source.ra) + '&dec=' + encodeURIComponent(source.dec));
        if (!response.ok) throw new Error('NED unavailable');
        const data = await response.json();
        if (token !== nedToken) return;
        const objects = Array.isArray(data.objects) ? data.objects : [];
        if (!objects.length) return;
        const label = document.createElement('p');
        label.className = 'rg-note';
        label.textContent = 'NED';
        const list = document.createElement('ul');
        list.className = 'rg-nearby';
        for (const item of objects) {
            const li = document.createElement('li');
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = item.name;
            button.title = nearbyText(item);
            button.addEventListener('click', () => {
                if (!Number.isFinite(item.ra) || !Number.isFinite(item.dec)) return;
                for (const view of views) view.gotoRaDec(item.ra, item.dec);
            });
            const meta = document.createElement('span');
            meta.textContent = nearbyText(item);
            li.append(button, meta);
            list.append(li);
        }
        host.append(label, list);
    } catch (_) {
        if (token === nedToken) host.replaceChildren();
    }
}
let romanToken = 0;
let romanEpoch = 0;
let romanTimer = 0;
let romanImage = null;
let romanMiss = null;
let romanNote = '';
let romanUrl = '';
let fieldContext = null;
let gaiaPins = [];
let romanBoxes = [];
const ROMAN_COLOR = {F062: '#7ecbff', F087: '#8fd0c4', F106: '#c6e38a', F129: '#e2d36a', F146: '#e2b15a', F158: '#e29f2d', F184: '#e07a4a', F213: '#e06a5a'};
function fieldRadius(item) {
    return Math.min(30, Math.max(3, (item.fov || 10 / 60) * 60));
}
function skySepArcsec(ra1, dec1, ra2, dec2) {
    const r = Math.PI / 180;
    const a = Math.sin((dec2 - dec1) * r / 2) ** 2 + Math.cos(dec1 * r) * Math.cos(dec2 * r) * Math.sin((ra2 - ra1) * r / 2) ** 2;
    return 2 * Math.asin(Math.sqrt(Math.min(1, a))) / r * 3600;
}
function openRomanBox() {
    const select = $('rg-optical-survey');
    if (!select) return;
    if (select.value !== 'roman') {
        select.value = 'roman';
        select.dispatchEvent(new Event('change', {bubbles: true}));
        return;
    }
    if (!romanPhotos.length && !romanLoading) loadRomanImage(true);
}
function clearRomanPaint() {
    fieldContext = null;
    gaiaPins = [];
    romanBoxes = [];
    const host = $('rg-field');
    if (host) host.replaceChildren();
    for (const view of views) {
        if (view._roman) view._roman.removeAll();
        if (view._gaia) {
            try { view.removeLayer(view._gaia); } catch (_) {}
            view._gaia = null;
        }
    }
}
function paintField(data, here) {
    fieldContext = data;
    const host = $('rg-field');
    host.replaceChildren();
    const products = data.roman && Array.isArray(data.roman.products) ? data.roman.products : [];
    const stars = data.gaia && Array.isArray(data.gaia.sources) ? data.gaia.sources : [];
    gaiaPins = stars.map((star) => ({
        ra: star.ra,
        dec: star.dec,
        pixelRadius: 16,
        kind: 'gaia',
        id: String(star.id),
        g: star.g,
        parallax: star.parallax,
        tip: 'Gaia DR4 ' + star.id + '\nG ' + Number(star.g).toFixed(2) + (star.parallax != null ? '\nparallax ' + star.parallax + ' mas' : '')
    }));
    const heading = document.createElement('p');
    heading.className = 'rg-note';
    heading.textContent = 'Roman WFI · Gaia DR4';
    host.append(heading);
    if (products.length) {
        const list = document.createElement('ul');
        list.className = 'rg-nearby';
        for (const item of products.slice(0, 8)) {
            const li = document.createElement('li');
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = (item.filter || 'WFI') + ' · ' + item.program;
            button.title = item.name || '';
            button.addEventListener('click', () => {
                if (!item.polygon || !item.polygon.length) return;
                const ra = item.polygon.reduce((sum, point) => sum + point[0], 0) / item.polygon.length;
                const dec = item.polygon.reduce((sum, point) => sum + point[1], 0) / item.polygon.length;
                for (const view of views) view.gotoRaDec(ra, dec);
                openRomanBox();
            });
            const meta = document.createElement('span');
            meta.textContent = item.level ? ('L' + item.level) : 'WFI';
            li.append(button, meta);
            list.append(li);
        }
        host.append(list);
    }
    if (stars.length) {
        const list = document.createElement('ul');
        list.className = 'rg-nearby';
        for (const star of stars.slice(0, 8)) {
            const li = document.createElement('li');
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = 'G ' + Number(star.g).toFixed(1);
            const sep = skySepArcsec(here.ra, here.dec, star.ra, star.dec);
            button.title = 'Gaia DR4 ' + star.id;
            button.addEventListener('click', () => { for (const view of views) view.gotoRaDec(star.ra, star.dec); });
            const meta = document.createElement('span');
            meta.textContent = sep < 90 ? sep.toFixed(0) + '″' : (sep / 60).toFixed(1) + '′';
            li.append(button, meta);
            list.append(li);
        }
        host.append(list);
    }

    const groups = new Map();
    for (const item of products) {
        if (!Array.isArray(item.polygon) || item.polygon.length < 3) continue;
        const key = item.polygon.map((point) => point[0].toFixed(3) + ',' + point[1].toFixed(3)).join(';');
        if (!groups.has(key)) groups.set(key, {polygon: item.polygon, filters: [], program: item.program || ''});
        const group = groups.get(key);
        if (item.filter && !group.filters.includes(item.filter)) group.filters.push(item.filter);
        if (!group.program && item.program) group.program = item.program;
    }
    romanBoxes = [];
    const showBox = romanSelected() && !romanPhotos.length;
    const shapes = [];
    if (showBox) {
        for (const group of groups.values()) {
            const tip = 'Roman WFI skycell\nClick to load' + (group.filters.length ? '\n' + group.filters.join(' ') : '') + (group.program ? '\nProgram ' + group.program : '');
            const shape = A.polygon(group.polygon, {color: ROMAN_COLOR[group.filters[0]] || '#e2b15a', fill: false, lineWidth: 1});
            shapes.push(shape);
            romanBoxes.push({polygon: group.polygon, tip});
        }
    }
    for (const view of views) {
        if (!view._roman) {
            view._roman = A.graphicOverlay({name: 'Roman WFI', color: '#e2b15a', lineWidth: 1});
            view.addOverlay(view._roman);
        }
        view._roman.removeAll();
        if (view === views[0] && shapes.length) view._roman.addFootprints(shapes);
        if (view._gaia) {
            try { view.removeLayer(view._gaia); } catch (_) {}
            view._gaia = null;
        }
        const catalog = A.catalog({name: 'Gaia DR4', color: '#7ecbff', sourceSize: 12, shape: 'circle', hoverColor: '#ffffff', onlyFootprints: false, onClick: (source) => {
            const data = source && source.data || {};
            if (!data.gaiaId) return;
            showTip('');
            openStar({ra: source.ra, dec: source.dec, id: data.gaiaId, g: data.g, parallax: data.parallax, kind: 'gaia'});
        }});
        catalog.addSources(stars.map((star) => A.source(star.ra, star.dec, {
            tip: 'Gaia DR4 ' + star.id + '\nG ' + Number(star.g).toFixed(2) + (star.parallax != null ? '\nparallax ' + star.parallax + ' mas' : ''),
            gaia: true,
            gaiaId: String(star.id),
            g: star.g,
            parallax: star.parallax
        })));
        view.addCatalog(catalog);
        view._gaia = catalog;
    }
    paintLabelDom();
}
async function loadRomanField() {
    const token = ++romanToken;
    const here = source;
    if (!labelsOn || !here || !views.length) { clearRomanPaint(); return; }
    const radius = fieldRadius(here);
    try {
        const response = await fetch('api/roman_field.php?ra=' + encodeURIComponent(here.ra) + '&dec=' + encodeURIComponent(here.dec) + '&radius=' + radius.toFixed(1));
        if (!response.ok) throw new Error('unavailable');
        const data = await response.json();
        if (token !== romanToken || source !== here) return;
        paintField(data, here);
    } catch (_) {
        if (token !== romanToken) return;
        clearRomanPaint();
    }
}
let labelsOn = true;
let beamPin = null;
let selectedKey = '';
let objectToken = 0;
let labelTimer = 0;
let labelToken = 0;
let labelObjects = [];
function shortLabel(name) {
    const trimmed = String(name).replace(/^(WISEA|GALEXASC|2MASS|2MASX|NVSS|SUMSS|MRSS|SDSS)\s+/, '');
    return trimmed.length > 22 ? trimmed.slice(0, 22) : trimmed;
}
function pickLabels(objects) {
    const rank = {G: 0, GPair: 0, GTrpl: 0, GGroup: 1, GClstr: 1, EmG: 1, RadioS: 2, QSO: 3, AGN: 2};
    const named = objects.filter((item) => rank[item.type] != null);
    const list = (named.length ? named : objects).slice().sort((a, b) => (rank[a.type] ?? 9) - (rank[b.type] ?? 9) || (a.separation ?? 99) - (b.separation ?? 99));
    return list.slice(0, 24);
}
function nameLayer(index) {
    const parent = views[index].getParentDiv();
    let layer = parent.querySelector(':scope > .rg-names');
    if (!layer) {
        layer = document.createElement('div');
        layer.className = 'rg-names';
    }
    parent.append(layer);
    return layer;
}
function skyPx(index, ra, dec) {
    const view = views[index];
    const parent = view.getParentDiv();
    const canvas = parent.querySelector('canvas');
    const xy = view.world2pix(ra, dec);
    if (!canvas || !xy || !Number.isFinite(xy[0]) || !Number.isFinite(xy[1])) return null;
    // Aladin world2pix is CSS pixels. Canvas backing-store size is larger on high-DPI screens.
    const rect = canvas.getBoundingClientRect();
    const parentRect = parent.getBoundingClientRect();
    const x = xy[0] + rect.left - parentRect.left;
    const y = xy[1] + rect.top - parentRect.top;
    return {x, y, clientX: rect.left + xy[0], clientY: rect.top + xy[1]};
}
function paintLabelDom() {
    if (views.length < 2) return;
    for (let index = 0; index < 2; index++) {
        const layer = nameLayer(index);
        const parent = views[index].getParentDiv();
        layer.replaceChildren();
        if (labelsOn) {
            const used = [];
            for (const item of labelObjects) {
                const pt = skyPx(index, item.ra, item.dec);
                if (!pt) continue;
                let x = pt.x;
                let y = pt.y;
                if (x < 8 || y < 8 || x > parent.clientWidth - 8 || y > parent.clientHeight - 8) continue;
                for (const spot of used) {
                    if (Math.abs(spot.x - x) < 110 && Math.abs(spot.y - y) < 18) y = spot.y + 18;
                }
                used.push({x, y});
                const pin = document.createElement('span');
                pin.className = 'rg-name-pin' + (objectKey(item) === selectedKey ? ' is-on' : '');
                pin.style.left = (x + 8) + 'px';
                pin.style.top = (y - 10) + 'px';
                pin.setAttribute('role', 'button');
                pin.tabIndex = 0;
                const dot = document.createElement('i');
                pin.append(dot, document.createTextNode(shortLabel(item.name)));
                const tip = item.name + '\n' + (NED_TYPE[item.type] || item.type || 'Object') + '\n' + coordText(item.ra, item.dec);
                pin._object = item;
                pin._tip = tip;
                pin.addEventListener('keydown', (event) => {
                    if (event.key !== 'Enter' && event.key !== ' ') return;
                    event.preventDefault();
                    showTip('');
                    openObject(item);
                });
                layer.append(pin);
            }
        }
        if (index === 0 && romanSelected()) {
            let ra = null;
            let dec = null;
            if (romanImage) { ra = romanImage.ra; dec = romanImage.dec; }
            else if (romanPhotos[0]) { ra = romanPhotos[0].ra; dec = romanPhotos[0].dec; }
            else if (romanBoxes[0]) {
                const poly = romanBoxes[0].polygon;
                ra = poly.reduce((sum, point) => sum + point[0], 0) / poly.length;
                dec = poly.reduce((sum, point) => sum + point[1], 0) / poly.length;
            }
            if (ra != null) {
                const pt = skyPx(0, ra, dec);
                if (pt && pt.x >= 8 && pt.y >= 8 && pt.x <= parent.clientWidth - 8 && pt.y <= parent.clientHeight - 8) {
                    const pin = document.createElement('span');
                    pin.className = 'rg-name-pin rg-roman-pin';
                    pin.style.left = (pt.x + 8) + 'px';
                    pin.style.top = (pt.y - 22) + 'px';
                    pin.textContent = 'Roman WFI';
                    layer.append(pin);
                }
            }
        }
        if (beamPin) {
            const pt = skyPx(index, beamPin.ra, beamPin.dec);
            if (pt && pt.x >= 8 && pt.y >= 8 && pt.x <= parent.clientWidth - 8 && pt.y <= parent.clientHeight - 8) {
                const pin = document.createElement('span');
                pin.className = 'rg-name-pin rg-beam-pin';
                pin.style.left = pt.x + 'px';
                pin.style.top = (pt.y - 22) + 'px';
                pin.style.transform = 'translateX(-50%)';
                pin.textContent = beamPin.text;
                layer.append(pin);
            }
        }
    }
}
function ringAt(event) {
    const hits = [];
    if (beamPin) hits.push(beamPin);
    for (const star of gaiaPins) hits.push(star);
    for (const mark of marks) {
        if (!mark.hidden) hits.push({ra: mark.ra, dec: mark.dec, radius: 8 / 3600, tip: (mark.label || 'Mark') + '\n' + coordText(mark.ra, mark.dec), kind: 'mark'});
    }
    let best = null;
    let bestD = Infinity;
    for (let index = 0; index < views.length; index++) {
        const canvas = views[index].getParentDiv().querySelector('canvas');
        if (!canvas) continue;
        const rect = canvas.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) continue;
        for (const hit of hits) {
            const pt = skyPx(index, hit.ra, hit.dec);
            if (!pt) continue;
            let radius = hit.pixelRadius || 16;
            let pad = hit.pixelRadius ? 4 : 8;
            if (hit.radius) {
                const edge = skyPx(index, hit.ra, hit.dec + hit.radius);
                if (edge) radius = Math.max(10, Math.abs(edge.clientY - pt.clientY));
                pad = 8;
            }
            const dist = Math.hypot(event.clientX - pt.clientX, event.clientY - pt.clientY);
            if (dist <= radius + pad && dist < bestD) { best = hit; bestD = dist; }
        }
        if (best) continue;
        let bestArea = Infinity;
        for (const box of romanBoxes) {
            const pts = box.polygon.map((point) => skyPx(index, point[0], point[1])).filter(Boolean);
            if (pts.length < 3 || !pointInScreenPoly(event.clientX, event.clientY, pts)) continue;
            const area = screenPolyArea(pts);
            if (area < bestArea) { best = {tip: box.tip, kind: 'roman'}; bestArea = area; }
        }
    }
    return best;
}
function pointInScreenPoly(x, y, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const yi = pts[i].clientY;
        const yj = pts[j].clientY;
        const xi = pts[i].clientX;
        const xj = pts[j].clientX;
        const cross = (yi > y) !== (yj > y) && (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-9) + xi);
        if (cross) inside = !inside;
    }
    return inside;
}
function screenPolyArea(pts) {
    let area = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) area += pts[j].clientX * pts[i].clientY - pts[i].clientX * pts[j].clientY;
    return Math.abs(area);
}
function objectKey(item) {
    return item.name + '|' + Number(item.ra).toFixed(5) + '|' + Number(item.dec).toFixed(5);
}
function objectFact(list, label, value) {
    if (value == null || value === '') return;
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = value;
    list.append(dt, dd);
}
function showObjectImage(data, token) {
    const img = $('rg-object-img');
    const photo = $('rg-object-photo');
    const credit = $('rg-object-credit');
    const nedHref = $('rg-object-links').querySelector('a')?.href || '';
    const apply = (src, line, page, kind) => {
        img.onload = () => {
            if (token !== objectToken) return;
            img.hidden = false;
            photo.textContent = '';
            credit.textContent = line;
        };
        img.onerror = () => {
            if (token !== objectToken) return;
            if (kind !== 'legacy' && data.fallback && src !== data.fallback) {
                apply(data.fallback, 'Legacy Surveys DR10', data.fallbackPage || page, 'legacy');
                return;
            }
            img.hidden = true;
            photo.textContent = 'No picture for this object.';
            credit.textContent = '';
        };
        img.alt = $('rg-object-name').textContent;
        img.hidden = true;
        img.src = src;
        const links = $('rg-object-links');
        links.replaceChildren();
        const picture = document.createElement('a');
        picture.href = page;
        picture.target = '_blank';
        picture.rel = 'noopener noreferrer';
        picture.textContent = kind === 'commons' ? 'Wikimedia' : 'Legacy DR10';
        links.append(picture);
        if (nedHref) {
            const ned = document.createElement('a');
            ned.href = nedHref;
            ned.target = '_blank';
            ned.rel = 'noopener noreferrer';
            ned.textContent = 'NED';
            links.append(ned);
        }
    };
    photo.textContent = 'Looking up a picture…';
    credit.textContent = '';
    apply(data.image, data.credit || '', data.page, data.kind);
}
function openObject(item) {
    const panel = $('rg-object');
    if (!panel || !item) return;
    selectedKey = objectKey(item);
    paintLabelDom();
    panel.classList.add('is-open');
    panel.setAttribute('aria-hidden', 'false');
    $('rg-object-name').textContent = item.name;
    const blurb = $('rg-object-blurb');
    if (blurb) blurb.textContent = '';
    const facts = $('rg-object-facts');
    facts.replaceChildren();
    objectFact(facts, 'Type', NED_TYPE[item.type] || item.type || 'Object');
    if (item.redshift != null) objectFact(facts, 'Redshift', Number(item.redshift).toFixed(3));
    objectFact(facts, 'RA', Number(item.ra).toFixed(4) + '°');
    objectFact(facts, 'Dec', Number(item.dec).toFixed(4) + '°');
    if (item.separation != null) objectFact(facts, 'Offset', Number(item.separation).toFixed(2) + '′ from the field centre');
    const links = $('rg-object-links');
    links.replaceChildren();
    const ned = document.createElement('a');
    ned.dataset.ned = '1';
    ned.href = 'https://ned.ipac.caltech.edu/byname?objname=' + encodeURIComponent(item.name);
    ned.target = '_blank';
    ned.rel = 'noopener noreferrer';
    ned.textContent = 'NED';
    links.append(ned);
    const token = ++objectToken;
    $('rg-object-img').hidden = true;
    $('rg-object-photo').textContent = 'Looking up a picture…';
    $('rg-object-credit').textContent = '';
    fetch('api/object_image.php?name=' + encodeURIComponent(item.name) + '&ra=' + Number(item.ra).toFixed(5) + '&dec=' + Number(item.dec).toFixed(5))
        .then((response) => { if (!response.ok) throw new Error('lookup failed'); return response.json(); })
        .then((data) => { if (token === objectToken && data && data.image) showObjectImage(data, token); })
        .catch(() => {
            if (token !== objectToken) return;
            $('rg-object-photo').textContent = 'No picture for this object.';
        });
}
const lightbox = {scale: 1, x: 0, y: 0};
function paintLightbox() {
    const img = $('rg-lightbox-img');
    if (!img) return;
    img.style.transform = 'translate(' + lightbox.x + 'px, ' + lightbox.y + 'px) scale(' + lightbox.scale + ')';
}
function fitLightbox() {
    const box = $('rg-lightbox');
    const img = $('rg-lightbox-img');
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!box || !w || !h) return;
    lightbox.scale = Math.min((box.clientWidth - 24) / w, (box.clientHeight - 24) / h, 2);
    lightbox.x = (box.clientWidth - w * lightbox.scale) / 2;
    lightbox.y = (box.clientHeight - h * lightbox.scale) / 2;
    paintLightbox();
}
function zoomLightbox(next, px, py) {
    next = Math.min(12, Math.max(0.2, next));
    const ratio = next / lightbox.scale;
    lightbox.x = px - (px - lightbox.x) * ratio;
    lightbox.y = py - (py - lightbox.y) * ratio;
    lightbox.scale = next;
    paintLightbox();
}
function openLightbox(src, alt) {
    const box = $('rg-lightbox');
    const img = $('rg-lightbox-img');
    if (!box || !img || !src) return;
    img.alt = alt || '';
    img.onload = fitLightbox;
    if (img.getAttribute('src') !== src) img.src = src;
    box.hidden = false;
    if (img.complete && img.naturalWidth) fitLightbox();
    $('rg-lightbox-close').focus();
}
function closeLightbox() {
    const box = $('rg-lightbox');
    if (!box || box.hidden) return;
    box.hidden = true;
    box.classList.remove('is-drag');
}
function starDistance(parallax) {
    const value = Number(parallax);
    if (!Number.isFinite(value) || value <= 0.5) return '';
    const ly = 3261.56 / value;
    if (ly < 100) return ly.toFixed(1) + ' ly';
    if (ly < 10000) return Math.round(ly).toLocaleString() + ' ly';
    return (ly / 1000).toFixed(1) + ' kly';
}
function paintStarFacts(star, extra) {
    const facts = $('rg-object-facts');
    facts.replaceChildren();
    objectFact(facts, 'Type', (extra && extra.type) || 'Star');
    if (Number.isFinite(Number(star.g))) objectFact(facts, 'G', Number(star.g).toFixed(2));
    if (star.parallax != null && star.parallax !== '') objectFact(facts, 'Parallax', star.parallax + ' mas');
    const distance = starDistance(star.parallax);
    if (distance) objectFact(facts, 'Distance', distance);
    objectFact(facts, 'RA', Number(star.ra).toFixed(4) + '°');
    objectFact(facts, 'Dec', Number(star.dec).toFixed(4) + '°');
    objectFact(facts, 'Gaia DR4', star.id);
}
function paintStarPicture(data, token) {
    const img = $('rg-object-img');
    const photo = $('rg-object-photo');
    const credit = $('rg-object-credit');
    const src = data.image || data.cutout;
    if (!src) {
        img.hidden = true;
        photo.textContent = 'No picture for this star.';
        credit.textContent = '';
        return;
    }
    img.onload = () => {
        if (token !== objectToken) return;
        img.hidden = false;
        photo.textContent = '';
    };
    img.onerror = () => {
        if (token !== objectToken) return;
        if (data.cutout && img.src.indexOf(data.cutout) === -1) {
            credit.textContent = 'DSS2 Red';
            img.src = data.cutout;
            return;
        }
        img.hidden = true;
        photo.textContent = 'No picture for this star.';
        credit.textContent = '';
    };
    img.alt = $('rg-object-name').textContent;
    img.hidden = true;
    credit.textContent = data.credit || '';
    photo.textContent = 'Looking up a picture…';
    img.src = src;
}
let lastStarKey = '';
let lastStarAt = 0;
function openStar(star) {
    const panel = $('rg-object');
    if (!panel || !star) return;
    const key = String(star.id || star.ra);
    const now = performance.now();
    if (key === lastStarKey && now - lastStarAt < 500) return;
    lastStarKey = key;
    lastStarAt = now;
    selectedKey = '';
    panel.classList.add('is-open');
    panel.setAttribute('aria-hidden', 'false');
    const named = Number.isFinite(Number(star.g)) ? 'G ' + Number(star.g).toFixed(1) : 'Gaia star';
    $('rg-object-name').textContent = named;
    paintStarFacts(star);
    const links = $('rg-object-links');
    links.replaceChildren();
    const simbad = document.createElement('a');
    simbad.href = 'https://simbad.cfa.harvard.edu/simbad/sim-coo?Coord=' + encodeURIComponent(Number(star.ra).toFixed(5) + ' ' + Number(star.dec).toFixed(5)) + '&Radius=3&Radius.unit=arcsec';
    simbad.target = '_blank';
    simbad.rel = 'noopener noreferrer';
    simbad.textContent = 'SIMBAD';
    links.append(simbad);
    const token = ++objectToken;
    $('rg-object-img').hidden = true;
    $('rg-object-img').removeAttribute('src');
    $('rg-object-photo').textContent = 'Looking up this star…';
    $('rg-object-credit').textContent = '';
    const blurb = $('rg-object-blurb');
    if (blurb) blurb.textContent = '';
    fetch('api/gaia_object.php?id=' + encodeURIComponent(star.id) + '&ra=' + Number(star.ra).toFixed(6) + '&dec=' + Number(star.dec).toFixed(6))
        .then((response) => { if (!response.ok) throw new Error('lookup failed'); return response.json(); })
        .then((data) => {
            if (token !== objectToken || !data) return;
            if (data.name) $('rg-object-name').textContent = data.name;
            if (data.type) paintStarFacts(star, data);
            if (blurb) blurb.textContent = data.extract || '';
            if (data.simbad) simbad.href = data.simbad;
            if (data.page) {
                const page = document.createElement('a');
                page.href = data.page;
                page.target = '_blank';
                page.rel = 'noopener noreferrer';
                page.textContent = 'Wikipedia';
                links.append(page);
            }
            paintStarPicture(data, token);
        })
        .catch(() => {
            if (token !== objectToken) return;
            $('rg-object-photo').textContent = 'No picture for this star.';
        });
}
function closeObject() {
    objectToken++;
    selectedKey = '';
    const panel = $('rg-object');
    if (!panel) return;
    panel.classList.remove('is-open');
    panel.setAttribute('aria-hidden', 'true');
    const img = $('rg-object-img');
    if (img) { img.removeAttribute('src'); img.hidden = true; }
    const blurb = $('rg-object-blurb');
    if (blurb) blurb.textContent = '';
    paintLabelDom();
}
function clearLabels() {
    labelObjects = [];
    paintLabelDom();
}
let labelAbort = null;
let labelKey = '';
async function loadLabels() {
    if (!labelsOn || !views.length) { clearLabels(); labelKey = ''; return; }
    const token = ++labelToken;
    const [ra, dec] = views[0].getRaDec();
    const fov = Math.max(views[0].getFov()[0], views[0].getFov()[1] || 0);
    const radius = Math.min(8, Math.max(1, fov * 60 * 0.5));
    const key = (Math.round(ra * 50) / 50).toFixed(2) + '|' + (Math.round(dec * 50) / 50).toFixed(2) + '|' + radius.toFixed(0);
    if (key === labelKey && labelObjects.length) return;
    if (labelAbort) labelAbort.abort();
    const abort = new AbortController();
    labelAbort = abort;
    try {
        const response = await fetch('api/ned_lookup.php?ra=' + key.split('|')[0] + '&dec=' + key.split('|')[1] + '&radius=' + key.split('|')[2], {signal: abort.signal});
        if (!response.ok) throw new Error('NED unavailable');
        const data = await response.json();
        if (token !== labelToken || !labelsOn) return;
        const objects = Array.isArray(data.objects) ? data.objects : [];
        if (!objects.length && data && data.error) return;
        labelKey = key;
        labelObjects = pickLabels(objects);
        paintLabelDom();
    } catch (error) {
        if (error && error.name === 'AbortError') return;
        if (token === labelToken && !labelObjects.length) clearLabels();
    }
}
function scheduleLabels() {
    paintLabelDom();
    if (!labelsOn) return;
    clearTimeout(labelTimer);
    labelTimer = setTimeout(loadLabels, 1200);
}
function loadImage(view, info, layer, options, token) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timed out loading ' + (info.survey || info.file))), 45000);
        const image = A.image(info.file, {...options, name: layer, imgFormat: 'fits',
            successCallback: () => {
                clearTimeout(timer);
                if (token !== generation) { view.removeImageLayer(layer); reject(new Error('stale')); return; }
                resolve(image);
            },
            errorCallback: () => { clearTimeout(timer); reject(new Error('FITS unavailable: ' + info.file)); }
        });
        view.setOverlayImageLayer(image, layer);
    });
}
function clearImages(view) {
    for (const layer of [...view.getStackLayers()]) view.removeImageLayer(layer);
}
function placeBeam(fov) {
    const beam = usesLocalRadio() ? 45 : (radioSurvey().beam || 45);
    const short = usesLocalRadio() ? 'NVSS' : radioSurvey().short;
    const radius = beam / 2 / 3600;
    const offset = (source.fov || fov) * .32;
    const ra = source.ra;
    const dec = source.dec - offset;
    const tip = short + ' beam  ' + beam + '″\n' + coordText(ra, dec);
    beamPin = {ra, dec, radius, text: short + ' ' + beam + '″', tip, kind: 'beam'};
    const text = $('rg-beam-text');
    if (text) text.textContent = short + ' · ' + beam + '″ beam · ' + Number(ra).toFixed(3) + '°, ' + Number(dec).toFixed(3) + '°';
    for (const view of views) {
        view._radioBeam.removeAll();
        const ring = A.circle(ra, dec, radius, {color: '#ffdc69', hoverColor: '#7dff6a', lineWidth: 2});
        ring._kind = 'beam';
        ring._tip = tip;
        view._radioBeam.addFootprints([ring]);
    }
    paintLabelDom();
}
const jobs = [];
const urgent = [];
const tileBlobs = new Map();
const placed = new Set();
const failed = new Set();
const blends = new Map();
const stretch = {};
let want = new Set();
let pumping = false;
let gridTimer = 0;
let opticalEpoch = 0;
let radioEpoch = 0;
let pinnedFov = null;
let loadingTile = false;
let restoring = false;
let warming = false;
let blendsOn = false;
const centreWait = {optical: false, radio: false};
function pinFov(fov) { pinnedFov = fov; }
function restoreFov() {
    if (pinnedFov == null || !views.length) return;
    restoring = true;
    for (const view of views) {
        if (Math.abs(view.getFov()[0] - pinnedFov) > 1e-3) view.setFoV(pinnedFov);
    }
    restoring = false;
}
function resetTiles() {
    jobs.length = 0;
    urgent.length = 0;
    placed.clear();
    failed.clear();
    blends.clear();
    want = new Set();
    for (const key of Object.keys(stretch)) delete stretch[key];
    clearTimeout(gridTimer);
    radioOverlay = null;
    for (const view of views) clearImages(view);
    dropBlobs();
    holes.clear();
    pending.clear();
    paintHoles();
}
const TILE = 10 / 60;
function layerParts(name) {
    const bits = String(name).split(':');
    if (bits.length < 5) return null;
    const size = Number(bits.pop());
    const dec = Number(bits.pop());
    const ra = Number(bits.pop());
    const kind = bits.shift();
    const survey = bits.join(':');
    if (!Number.isFinite(ra) || !Number.isFinite(dec) || !Number.isFinite(size)) return null;
    return {kind, survey, ra, dec, size};
}
function collectTiles(ra, dec, fov) {
    const step = TILE;
    const size = Number(step.toFixed(6));
    const cos = Math.max(0.25, Math.cos(dec * Math.PI / 180));
    const raWindow = fov / cos;
    let i0 = Math.floor((ra - raWindow / 2) / step) - 1;
    let i1 = Math.floor((ra + raWindow / 2) / step) + 1;
    let j0 = Math.floor((dec - fov / 2) / step) - 1;
    let j1 = Math.floor((dec + fov / 2) / step) + 1;
    if (i1 - i0 > 8) { const c = Math.floor(ra / step); i0 = c - 4; i1 = c + 4; }
    if (j1 - j0 > 8) { const c = Math.floor(dec / step); j0 = c - 4; j1 = c + 4; }
    const tiles = [];
    for (let j = j0; j <= j1; j++) {
        const tdec = Number(((j + 0.5) * step).toFixed(4));
        if (tdec > 89 || tdec < -89) continue;
        for (let i = i0; i <= i1; i++) {
            const tra = Number((((((i + 0.5) * step) % 360) + 360) % 360).toFixed(4));
            tiles.push({ra: tra, dec: tdec, size});
        }
    }
    tiles.sort((a, b) => (a.ra - ra) ** 2 + (a.dec - dec) ** 2 - ((b.ra - ra) ** 2 + (b.dec - dec) ** 2));
    return tiles;
}
function layerName(kind, survey, tile) {
    return kind + ':' + survey + ':' + tile.ra.toFixed(4) + ':' + tile.dec.toFixed(4) + ':' + tile.size.toFixed(6);
}
function coverKey(id, dec) { return id + '@' + Math.round(dec); }
const uncovered = new Set();
const chipMenus = [];
let refreshOpenMenus = () => { for (const item of chipMenus) if (!item.menu.hidden) item.fillMenu(); };
function paneFailed(id) {
    const el = $(id);
    return !!el && el.dataset.ok !== '1' && !/Fetching|Loading/.test(el.textContent);
}
function sideEmpty(prefix) {
    const view = prefix === 'o:' ? views[0] : views[1];
    if (!view) return false;
    if ([...view.getStackLayers()].some((layer) => String(layer).startsWith(prefix))) return false;
    for (const name of want) if (String(name).startsWith(prefix) && !failed.has(name)) return false;
    return true;
}
function noteImages() {
    const opticalOk = !paneFailed('rg-optical-status');
    const radioOk = !paneFailed('rg-radio-status');
    const optical = opticalSurvey(), radio = radioSurvey();
    imageFailure = !opticalOk || !radioOk;
    const opticalBusy = $('rg-optical-status').textContent === 'Busy';
    const radioBusy = $('rg-radio-status').textContent === 'Busy';
    failureNote = opticalBusy || radioBusy
        ? 'SkyView is busy.'
        : !opticalOk && !radioOk
        ? 'Neither survey returned an image for this field.'
        : !opticalOk ? optical.short + ' has no coverage here. The radio view is shown.'
        : !radioOk ? radio.short + ' has no coverage here. The optical view is shown.'
        : '';
    if (!busy) updateLinks();
}
function releaseBlob(name) {
    const url = tileBlobs.get(String(name));
    if (!url) return;
    tileBlobs.delete(String(name));
    const index = liveBlobs.indexOf(url);
    if (index >= 0) liveBlobs.splice(index, 1);
    URL.revokeObjectURL(url);
}
function holdBlob(name, blob) {
    releaseBlob(name);
    liveBlobs.push(blob);
    tileBlobs.set(name, blob);
}
function hasPrefix(index, prefix) {
    return !!(views[index] && [...views[index].getStackLayers()].some((layer) => String(layer).startsWith(prefix)));
}
function armCentre(opticalOn, radioOn) {
    centreWait.optical = opticalOn && !hasPrefix(0, 'o:');
    centreWait.radio = radioOn && !hasPrefix(1, 'r:');
    warming = centreWait.optical || centreWait.radio;
}
function centreDone(side, token) {
    if (token !== generation) return;
    if (urgent.some((job) => job.primary && job.side === side && job.token === generation)) return;
    centreWait[side] = false;
    const was = warming;
    warming = centreWait.optical || centreWait.radio;
    if (was && !warming) updateLinks();
}
function layerAlive(name) {
    const key = String(name);
    return views.some((view) => [...view.getStackLayers()].some((layer) => String(layer) === key));
}
function discardQueue(side) {
    for (const list of [jobs, urgent]) {
        for (let index = list.length - 1; index >= 0; index--) {
            const job = list[index];
            if (side && job.side !== side) continue;
            if (job.name && !layerAlive(job.name)) placed.delete(job.name);
            if (job.name) pending.delete(job.name);
            list.splice(index, 1);
        }
    }
    paintHoles();
}
function shiftSide(list, side) {
    const index = list.findIndex((job) => job.side === side);
    if (index < 0) return null;
    return list.splice(index, 1)[0];
}
function pump() {
    if (pumping) return;
    pumping = true;
    (async () => {
        try {
            while (urgent.length || jobs.length) {
                if (urgent.length) {
                    const burst = urgent.splice(0, urgent.length);
                    await Promise.all(burst.map(async (job) => {
                        if (job.token !== generation) return;
                        try { await job.run(); } catch (_) {}
                    }));
                    continue;
                }
                const optical = shiftSide(jobs, 'optical');
                const radio = shiftSide(jobs, 'radio');
                const batch = [optical, radio].filter(Boolean);
                const run = async (job) => {
                    if (!job || job.token !== generation) return;
                    try { await job.run(); } catch (_) {}
                };
                if (batch.length) await Promise.all(batch.map(run));
                else await run(jobs.shift());
                if (urgent.length || jobs.length) await new Promise((resolve) => setTimeout(resolve, 180));
            }
        } finally {
            pumping = false;
            if (urgent.length || jobs.length) pump();
        }
    })();
}
function rememberCuts(survey, image) {
    if (stretch[survey] || !image || typeof image.getCuts !== 'function') return stretch[survey];
    const cuts = image.getCuts();
    if (cuts && Number.isFinite(cuts[0]) && Number.isFinite(cuts[1]) && cuts[1] > cuts[0]) {
        stretch[survey] = [cuts[0], cuts[1]];
        for (const layer of blends.values()) {
            try { layer.setCuts(cuts[0], cuts[1]); } catch (_) {}
        }
    }
    return stretch[survey];
}
function tileOptions(survey, colormap) {
    const options = {colormap, stretch: 'asinh'};
    const cuts = stretch[survey];
    if (cuts) { options.minCut = cuts[0]; options.maxCut = cuts[1]; }
    return options;
}
async function keepFov(task) {
    loadingTile = true;
    try {
        const image = await task();
        restoreFov();
        setTimeout(restoreFov, 250);
        return image;
    } finally {
        setTimeout(() => { loadingTile = false; }, 400);
    }
}
const holes = new Map();
const pending = new Map();
function holeLayer(index) {
    const parent = views[index].getParentDiv();
    let layer = parent.querySelector(':scope > .rg-holes');
    if (!layer) {
        layer = document.createElement('div');
        layer.className = 'rg-holes';
        parent.append(layer);
    }
    return layer;
}
function noteTileProgress(name, pct) {
    const hole = pending.get(name);
    if (!hole || hole.progress === pct) return;
    hole.progress = pct;
    paintHoles();
}
function holeRect(view, hole) {
    const parent = view.getParentDiv();
    const half = hole.size / 2;
    const pts = [
        [hole.ra - half, hole.dec - half],
        [hole.ra + half, hole.dec - half],
        [hole.ra - half, hole.dec + half],
        [hole.ra + half, hole.dec + half],
    ].map(([ra, dec]) => view.world2pix(ra, dec)).filter((xy) => xy && Number.isFinite(xy[0]) && Number.isFinite(xy[1]));
    if (pts.length < 4) return null;
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const left = Math.round(Math.min(...xs));
    const top = Math.round(Math.min(...ys));
    const width = Math.round(Math.max(...xs) - left) + 1;
    const height = Math.round(Math.max(...ys) - top) + 1;
    if (width < 8 || height < 8 || width > parent.clientWidth * 1.5 || height > parent.clientHeight * 1.5) return null;
    if (left + width < 0 || top + height < 0 || left > parent.clientWidth || top > parent.clientHeight) return null;
    return {left, top, width, height};
}
function paintHoles() {
    if (views.length < 2) return;
    const groups = [[], []];
    for (const hole of holes.values()) groups[hole.view].push({hole, loading: false});
    for (const hole of pending.values()) groups[hole.view].push({hole, loading: true});
    for (let index = 0; index < 2; index++) {
        const layer = holeLayer(index);
        layer.replaceChildren();
        const boundsW = layer.clientWidth;
        const boundsH = layer.clientHeight;
        for (const item of groups[index]) {
            const hole = item.hole;
            const rect = holeRect(views[index], hole);
            if (!rect) continue;
            const el = document.createElement('div');
            const started = item.loading && hole.progress > 0;
            el.className = item.loading ? 'rg-hole is-loading' + (started ? ' has-progress' : '') : 'rg-hole';
            el.style.left = rect.left + 'px';
            el.style.top = rect.top + 'px';
            el.style.width = rect.width + 'px';
            el.style.height = rect.height + 'px';
            if (!item.loading) {
                el.style.fontSize = Math.max(11, Math.min(22, Math.min(rect.width, rect.height) * 0.28)) + 'px';
                const icon = document.createElement('i');
                icon.className = 'fas fa-image';
                icon.setAttribute('aria-hidden', 'true');
                el.append(icon);
            } else if (started) {
                const visLeft = Math.max(0, rect.left);
                const visTop = Math.max(0, rect.top);
                const visRight = Math.min(boundsW, rect.left + rect.width);
                const visBottom = Math.min(boundsH, rect.top + rect.height);
                if (visRight - visLeft >= 48 && visBottom - visTop >= 36) {
                    el.style.fontSize = Math.max(11, Math.min(15, Math.min(visRight - visLeft, visBottom - visTop) * 0.16)) + 'px';
                    const count = document.createElement('span');
                    count.className = 'rg-hole-count';
                    count.style.left = ((visLeft + visRight) / 2 - rect.left) + 'px';
                    count.style.top = ((visTop + visBottom) / 2 - rect.top) + 'px';
                    count.append(document.createTextNode(hole.label || ''));
                    count.append(document.createElement('br'));
                    count.append(document.createTextNode(hole.progress + '%'));
                    el.append(count);
                }
            }
            layer.append(el);
        }
    }
}
function dropPrefix(prefixes) {
    const match = (name) => prefixes.some((prefix) => String(name).startsWith(prefix));
    for (const view of views) {
        for (const name of [...view.getStackLayers()]) {
            if (!match(name)) continue;
            view.removeImageLayer(name);
            releaseBlob(name);
        }
    }
    for (const name of [...placed]) if (match(name)) placed.delete(name);
    for (const name of [...failed]) if (match(name)) failed.delete(name);
    for (const name of [...blends.keys()]) if (match(name)) blends.delete(name);
    for (const name of [...holes.keys()]) if (match(name)) holes.delete(name);
    paintHoles();
}
function enqueueTile(name, token, epoch, side, primary, statusId, hole, fieldDec, run) {
    if (placed.has(name) || failed.has(name) || !want.has(name)) return;
    placed.add(name);
    pending.set(name, hole);
    paintHoles();
    const prefix = statusId === 'rg-optical-status' ? 'o:' : 'r:';
    const live = () => token === generation && epoch === (side === 'optical' ? opticalEpoch : radioEpoch);
    const job = {token, side, primary, name, run: async () => {
        try {
            if (!live()) { placed.delete(name); return; }
            await run();
            if (!live()) { placed.delete(name); return; }
            holes.delete(name);
            paintHoles();
            const view = statusId === 'rg-optical-status' ? views[0] : views[1];
            if ([...view.getStackLayers()].some((layer) => String(layer).startsWith(prefix))) {
                if (!(statusId === 'rg-optical-status' && romanSelected() && romanLoading)) chipState(statusId, true);
                noteImages();
            }
        } catch (error) {
            placed.delete(name);
            if (token !== generation || error.message === 'stale') return;
            failed.add(name);
            holes.set(name, hole);
            paintHoles();
            if ($(statusId).dataset.ok === '1') return;
            const empty = sideEmpty(prefix);
            if (!empty) {
                if (!(statusId === 'rg-optical-status' && romanSelected() && romanLoading)) chipState(statusId, false, 'Fetching…');
                noteImages();
                return;
            }
            const nodata = error.message === 'nodata';
            chipState(statusId, false, nodata ? 'Outside' : 'Busy');
            if (nodata) {
                const id = statusId === 'rg-optical-status' ? $('rg-optical-survey').value : $('rg-radio-survey').value;
                uncovered.add(coverKey(id, fieldDec));
                refreshOpenMenus();
            }
            noteImages();
        } finally {
            pending.delete(name);
            paintHoles();
            if (primary) centreDone(side, token);
        }
    }};
    (primary ? urgent : jobs).push(job);
}
function romanSelected() { return $('rg-optical-survey').value === 'roman'; }
function releaseRomanUrl() {
    if (!romanUrl) return;
    URL.revokeObjectURL(romanUrl);
    romanUrl = '';
}
let romanLoading = false;
function pointInPoly(ra, dec, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const yi = poly[i][1];
        const yj = poly[j][1];
        if ((yi > dec) === (yj > dec)) continue;
        const xi = poly[i][0];
        const xj = poly[j][0];
        if (ra < (xj - xi) * (dec - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
}
function romanCoversView() {
    if (!views.length || !romanPhotos.length) return false;
    const [ra, dec] = views[0].getRaDec();
    if (romanPhotos.some((photo) => pointInPoly(ra, dec, photo.corners || []))) return true;
    if (!romanListAt) return false;
    return skySepArcsec(ra, dec, romanListAt.ra, romanListAt.dec) < romanListAt.radius * 60 * 0.45;
}
let romanPhotos = [];
let romanListAt = null;
function dropRomanLayer() {
    romanPhotos = [];
    romanListAt = null;
    for (const view of views) {
        try { view.removeImageLayer('roman'); } catch (_) {}
        const parent = view.getParentDiv();
        if (!parent) continue;
        for (const img of parent.querySelectorAll(':scope > .rg-roman-img')) img.remove();
    }
}
function romanImageCorners(corners) {
    if (!Array.isArray(corners)) return null;
    let pts = corners.filter((point) => Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1]));
    if (pts.length > 4) {
        const first = pts[0];
        const last = pts[pts.length - 1];
        if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-8) pts = pts.slice(0, -1);
    }
    if (pts.length < 4) return null;
    const use = pts.length === 4 ? pts : pts.slice(0, 4);
    const byDec = use.slice().sort((a, b) => b[1] - a[1] || b[0] - a[0]);
    const north = byDec.slice(0, 2).sort((a, b) => b[0] - a[0]);
    const south = byDec.slice(2, 4).sort((a, b) => b[0] - a[0]);
    // Roman previews are north-up, east-left: image TL, TR, BR, BL.
    return [north[0], north[1], south[1], south[0]];
}
function romanHomography(src, dst) {
    const a = [];
    for (let i = 0; i < 4; i++) {
        const [x, y] = src[i];
        const [u, v] = dst[i];
        a.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
        a.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for (let col = 0; col < 8; col++) {
        let pivot = col;
        for (let row = col + 1; row < 8; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
        if (Math.abs(a[pivot][col]) < 1e-12) return null;
        if (pivot !== col) { const swap = a[col]; a[col] = a[pivot]; a[pivot] = swap; }
        const div = a[col][col];
        for (let k = col; k < 9; k++) a[col][k] /= div;
        for (let row = 0; row < 8; row++) {
            if (row === col) continue;
            const factor = a[row][col];
            for (let k = col; k < 9; k++) a[row][k] -= factor * a[col][k];
        }
    }
    return [a[0][8], a[1][8], a[2][8], a[3][8], a[4][8], a[5][8], a[6][8], a[7][8], 1];
}
function placeRomanPhoto() {
    const parent = views[0] && views[0].getParentDiv();
    if (!parent) return;
    if (!romanPhotos.length || !romanSelected()) {
        for (const img of parent.querySelectorAll(':scope > .rg-roman-img')) img.remove();
        return;
    }
    const keep = new Set(romanPhotos.map((photo) => photo.name));
    for (const img of parent.querySelectorAll(':scope > .rg-roman-img')) {
        if (!keep.has(img.dataset.name)) img.remove();
    }
    const catalog = parent.querySelector('canvas.aladin-catalogCanvas');
    for (const photo of romanPhotos) {
        let img = parent.querySelector(':scope > .rg-roman-img[data-name="' + photo.name + '"]');
        if (!img) {
            img = document.createElement('img');
            img.className = 'rg-roman-img';
            img.alt = '';
            img.dataset.name = photo.name;
            img.style.zIndex = '4';
            img.addEventListener('load', placeRomanPhoto);
            if (catalog) parent.insertBefore(img, catalog);
            else parent.append(img);
        }
        if (img.getAttribute('src') !== photo.url) img.src = photo.url;
        const sky = romanImageCorners(photo.corners);
        const srcW = img.naturalWidth || 0;
        const srcH = img.naturalHeight || 0;
        if (!sky || !srcW || !srcH) { img.hidden = true; continue; }
        const dst = sky.map((point) => skyPx(0, point[0], point[1]));
        if (dst.some((point) => !point)) { img.hidden = true; continue; }
        const matrix = romanHomography([[0, 0], [srcW, 0], [srcW, srcH], [0, srcH]], dst.map((point) => [point.x, point.y]));
        if (!matrix) { img.hidden = true; continue; }
        img.hidden = false;
        img.style.width = srcW + 'px';
        img.style.height = srcH + 'px';
        img.style.transform = 'matrix3d(' + [
            matrix[0], matrix[3], 0, matrix[6],
            matrix[1], matrix[4], 0, matrix[7],
            0, 0, 1, 0,
            matrix[2], matrix[5], 0, matrix[8]
        ].join(',') + ')';
    }
}
let romanPlaceFrame = 0;
function trackRomanPhoto() {
    placeRomanPhoto();
    if (!romanPhotos.length || !romanSelected()) {
        cancelAnimationFrame(romanPlaceFrame);
        romanPlaceFrame = 0;
        return;
    }
    if (romanPlaceFrame) return;
    const step = () => {
        romanPlaceFrame = 0;
        if (!romanPhotos.length || !romanSelected()) return;
        placeRomanPhoto();
        romanPlaceFrame = requestAnimationFrame(step);
    };
    romanPlaceFrame = requestAnimationFrame(step);
}
function romanViewRadius() {
    const fov = views[0].getFov();
    const span = Math.max(fov[0] || 0, fov[1] || 0) * 60;
    return Math.max(8, Math.min(30, span * 0.75));
}
function romanMosaicSpan(cells) {
    const ras = [];
    const decs = [];
    for (const cell of cells) {
        for (const point of cell.corners || []) {
            ras.push(point[0]);
            decs.push(point[1]);
        }
    }
    if (!ras.length) return 0.08;
    const dec = (Math.min(...decs) + Math.max(...decs)) / 2;
    const cos = Math.max(0.2, Math.abs(Math.cos(dec * Math.PI / 180)));
    return Math.max((Math.max(...ras) - Math.min(...ras)) * cos, Math.max(...decs) - Math.min(...decs));
}
function romanPercent(value) {
    chipState('rg-optical-status', false, 'Fetching… ' + Math.max(0, Math.min(99, Math.round(value))) + '%');
}
function romanTicker(from, to, expectMs) {
    const started = performance.now();
    romanPercent(from);
    const timer = setInterval(() => {
        const t = (performance.now() - started) / expectMs;
        romanPercent(from + (to - from) * (1 - Math.exp(-2.2 * t)));
    }, 400);
    return () => clearInterval(timer);
}
async function romanGet(url) {
    let response = await fetch(url, {cache: 'no-store'});
    if (response.status !== 502 && response.status !== 504) return response;
    await new Promise((resolve) => setTimeout(resolve, 1500));
    response = await fetch(url, {cache: 'no-store'});
    return response;
}
async function romanBuffer(response, from, to) {
    const total = Number(response.headers.get('Content-Length')) || 0;
    if (!response.body || !total) return response.arrayBuffer();
    const reader = response.body.getReader();
    const chunks = [];
    let got = 0;
    while (true) {
        const step = await reader.read();
        if (step.done) break;
        chunks.push(step.value);
        got += step.value.byteLength;
        romanPercent(from + (to - from) * got / total);
    }
    const out = new Uint8Array(got);
    let offset = 0;
    for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return out.buffer;
}
function romanPreviewReady(url) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Roman preview unavailable'));
        img.src = url;
    });
}
async function loadRomanImage(fit) {
    if (!views.length || !romanSelected() || romanLoading) return false;
    romanLoading = true;
    const epoch = ++romanEpoch;
    const token = generation;
    const [ra, dec] = views[0].getRaDec();
    const radius = romanViewRadius();
    romanNote = '';
    let stopSearch = () => {};
    try {
        if (fit) dropRomanLayer();
        stopSearch = romanTicker(4, 36, 14000);
        const found = await romanGet('api/roman_image.php?part=list&ra=' + encodeURIComponent(ra) + '&dec=' + encodeURIComponent(dec) + '&radius=' + encodeURIComponent(radius.toFixed(1)));
        stopSearch();
        if (epoch !== romanEpoch || token !== generation || !romanSelected()) return false;
        if (!found.ok) {
            let message = 'No public Roman WFI at this position';
            try {
                const body = await found.json();
                if (body && body.error) message = body.error === 'no Roman WFI skycell' ? 'No public Roman WFI at this position' : body.error;
            } catch (_) {}
            if (found.status === 404) romanMiss = {ra, dec};
            if (!romanPhotos.length) {
                romanNote = message;
                chipState('rg-optical-status', false, found.status === 404 ? 'Outside' : 'Unavailable');
            } else chipState('rg-optical-status', true);
            romanRetryAt = performance.now() + 8000;
            updateLinks();
            return false;
        }
        const listed = await found.json();
        if (epoch !== romanEpoch || token !== generation || !romanSelected()) return false;
        const cells = Array.isArray(listed && listed.cells) ? listed.cells.filter((cell) => cell && cell.name && cell.preview && Array.isArray(cell.corners)) : [];
        if (!cells.length) throw new Error('Roman preview unavailable');
        const pending = cells.filter((cell) => !romanPhotos.some((photo) => photo.name === cell.name));
        const opened = views[0].getFov()[0];
        let loaded = 0;
        let failed = 0;
        const workers = Array.from({length: Math.min(3, pending.length)}, async () => {
            while (pending.length) {
                const cell = pending.shift();
                try {
                    await romanPreviewReady(cell.preview);
                    if (epoch !== romanEpoch || token !== generation || !romanSelected()) return;
                    if (!romanPhotos.some((photo) => photo.name === cell.name)) {
                        romanPhotos.push({
                            name: cell.name,
                            url: cell.preview,
                            corners: cell.corners,
                            ra: Number(cell.ra),
                            dec: Number(cell.dec),
                            width: Number(cell.width) || 0.08
                        });
                        trackRomanPhoto();
                    }
                } catch (_) {
                    failed++;
                }
                loaded++;
                romanPercent(40 + 50 * loaded / Math.max(1, cells.length));
            }
        });
        await Promise.all(workers);
        if (epoch !== romanEpoch || token !== generation || !romanSelected()) return false;
        if (!romanPhotos.length) throw new Error('Roman preview unavailable');
        romanListAt = {ra, dec, radius};
        romanMiss = null;
        romanNote = failed ? 'Some Roman patches did not load' : '';
        const span = romanMosaicSpan(romanPhotos);
        romanImage = {ra, dec, width: span};
        chipState('rg-optical-status', !failed, failed ? 'Partial' : undefined);
        romanRetryAt = 0;
        for (const view of views) if (view._roman) view._roman.removeAll();
        romanBoxes = [];
        paintLabelDom();
        if (fit && opened > span * 1.15) {
            const next = Math.max(2 / 60, span * 0.92);
            for (const view of views) view.setFoV(next);
            pinFov(next);
        }
        updateLinks();
        return true;
    } catch (error) {
        if (epoch !== romanEpoch || token !== generation) return false;
        romanRetryAt = performance.now() + 8000;
        if (!romanPhotos.length) {
            romanNote = 'Roman WFI did not load';
            chipState('rg-optical-status', false, 'Unavailable');
        } else chipState('rg-optical-status', true);
        updateLinks();
        return false;
    } finally {
        stopSearch();
        if (epoch === romanEpoch) {
            romanLoading = false;
            if (romanSelected() && !romanCoversView() && performance.now() >= romanRetryAt) scheduleRoman();
        }
    }
}
let romanRetryAt = 0;
function scheduleRoman() {
    if (!romanSelected() || !views.length || romanLoading) return;
    clearTimeout(romanTimer);
    romanTimer = setTimeout(() => {
        if (romanLoading || !romanSelected() || !views.length) return;
        if (performance.now() < romanRetryAt) return;
        const [ra, dec] = views[0].getRaDec();
        if (romanListAt && skySepArcsec(ra, dec, romanListAt.ra, romanListAt.dec) < 120) return;
        if (romanMiss && skySepArcsec(ra, dec, romanMiss.ra, romanMiss.dec) < 8 * 60) return;
        loadRomanImage(false);
    }, 900);
}
function fillGrid(side = 'both') {
    if (!views.length || !source) return;
    if (source.local && side !== 'radio') return;
    discardQueue(side === 'both' ? null : side);
    const token = generation;
    const opticalStamp = opticalEpoch;
    const radioStamp = radioEpoch;
    const [ra, dec] = views[0].getRaDec();
    const fov = Math.max(views[0].getFov()[0], views[0].getFov()[1] || 0);
    const optical = opticalSurvey();
    const radio = radioSurvey();
    const romanView = romanSelected();
    const base = romanView ? OPTICAL.dss2 : optical;
    const opticalCovered = !uncovered.has(coverKey(romanView ? 'dss2' : $('rg-optical-survey').value, dec));
    const opticalOn = side !== 'radio' && opticalCovered;
    const radioOn = side !== 'optical' && inFootprint(radio, dec) && !uncovered.has(coverKey($('rg-radio-survey').value, dec));
    if (side !== 'radio' && !romanView && !opticalCovered) {
        dropPrefix(['o:']);
        chipState('rg-optical-status', false, 'Outside');
        noteImages();
    }
    if (side !== 'optical' && !inFootprint(radio, dec)) {
        dropPrefix(['r:', 'b:']);
        chipState('rg-radio-status', false, 'Outside');
        status(coverageNote(dec), true);
    }
    const tiles = collectTiles(ra, dec, fov);
    const next = new Set();
    for (const tile of tiles) {
        if (opticalOn) next.add(layerName('o', base.survey, tile));
        if (radioOn) {
            next.add(layerName('r', radio.survey, tile));
            next.add(layerName('b', radio.survey, tile));
        }
    }
    for (const view of views) {
        for (const name of [...view.getStackLayers()]) {
            const part = layerParts(name);
            if (!part || next.has(String(name))) continue;
            view.removeImageLayer(name);
            placed.delete(String(name));
            blends.delete(String(name));
            holes.delete(String(name));
            releaseBlob(name);
        }
    }
    want = next;
    if (opticalOn && !romanView && !views[0].getStackLayers().some((name) => String(name).startsWith('o:'))) chipState('rg-optical-status', false, 'Fetching…');
    if (radioOn && !views[1].getStackLayers().some((name) => String(name).startsWith('r:'))) chipState('rg-radio-status', false, 'Fetching…');
    armCentre(opticalOn, radioOn);
    noteImages();
    tiles.forEach((tile, index) => {
        const primary = index === 0;
        const opticalName = layerName('o', base.survey, tile);
        const radioName = layerName('r', radio.survey, tile);
        const blendName = layerName('b', radio.survey, tile);
        if (opticalOn) enqueueTile(opticalName, token, opticalStamp, 'optical', primary, 'rg-optical-status', {view: 0, ra: tile.ra, dec: tile.dec, size: tile.size, label: base.short, progress: 0}, dec, async () => {
            if (opticalStamp !== opticalEpoch) return;
            const blob = await fetchFits(skyviewUrl(base.survey, tile.ra, tile.dec, tile.size), 0, (pct) => noteTileProgress(opticalName, pct));
            if (token !== generation || opticalStamp !== opticalEpoch) { URL.revokeObjectURL(blob); return; }
            liveBlobs.push(blob);
            const image = await keepFov(() => loadImage(views[0], {file: blob, survey: base.label}, opticalName, tileOptions(base.survey, 'grayscale'), token));
            rememberCuts(base.survey, image);
        });
        if (!radioOn) return;
        enqueueTile(radioName, token, radioStamp, 'radio', primary, 'rg-radio-status', {view: 1, ra: tile.ra, dec: tile.dec, size: tile.size, label: radio.short, progress: 0}, dec, async () => {
            if (radioStamp !== radioEpoch) return;
            const blob = await fetchFits(skyviewUrl(radio.survey, tile.ra, tile.dec, tile.size), 0, (pct) => noteTileProgress(radioName, pct));
            if (token !== generation || radioStamp !== radioEpoch) { URL.revokeObjectURL(blob); return; }
            holdBlob(radioName, blob);
            const image = await keepFov(() => loadImage(views[1], {file: blob, survey: radio.label}, radioName, tileOptions(radio.survey, 'magma'), token));
            rememberCuts(radio.survey, image);
            if (token !== generation || radioStamp !== radioEpoch || Number($('rg-opacity').value) <= 0 || placed.has(blendName)) return;
            placed.add(blendName);
            try {
                const blend = await keepFov(() => loadImage(views[0], {file: blob, survey: radio.label}, blendName, {...tileOptions(radio.survey, 'magma'), opacity: Number($('rg-opacity').value) / 100}, token));
                if (token !== generation || radioStamp !== radioEpoch || Number($('rg-opacity').value) <= 0) {
                    views[0].removeImageLayer(blendName);
                    placed.delete(blendName);
                    return;
                }
                blends.set(blendName, blend);
                blend.setOpacity(Number($('rg-opacity').value) / 100);
            } catch (_) {
                placed.delete(blendName);
                views[0].removeImageLayer(blendName);
            }
        });
    });
    pump();
    if (Number($('rg-opacity').value) > 0) ensureRemoteBlends();
}
function scheduleGrid() {
    if (!source || !views.length || (source.local && usesLocalRadio())) return;
    clearTimeout(gridTimer);
    gridTimer = setTimeout(() => {
        if (!busy && source) fillGrid(source.local ? 'radio' : 'both');
    }, 400);
}
function sourceLabel(item) { return item ? item.name : ''; }
function shortName(item) {
    if (!item) return '';
    if (item.field) return (item.rank != null ? (item.rank + 1) + '. ' : '') + item.field;
    return item.name;
}
function paintName() {
    const label = $('rg-name-label');
    if (!label || !source) return;
    label.textContent = shortName(source);
    $('rg-name').title = sourceLabel(source);
}
function catalogueSources() { return allSources.filter((item) => !item.local); }
function nameParts(item) {
    const raw = item.field || item.name || '';
    const parts = String(raw).split(/\s*\/\s*/).filter(Boolean);
    return {title: parts[0] || raw, alias: parts.slice(1).join(' / ')};
}
function coordLine(item) {
    if (!Number.isFinite(Number(item.ra)) || !Number.isFinite(Number(item.dec))) return '';
    return Number(item.ra).toFixed(3) + '°, ' + Number(item.dec).toFixed(3) + '°';
}
let coverFilter = 'all';
let romanIds = new Set(['fornax-a']);
function coverTags(item) {
    const tags = [];
    const dec = Number(item.dec);
    if (romanIds.has(String(item.id))) tags.push('Roman');
    tags.push('Gaia');
    for (const survey of Object.values(RADIO)) {
        if (inFootprint(survey, dec)) tags.push(survey.short);
    }
    if (inFootprint(OPTICAL.panstarrs, dec)) tags.push('PanSTARRS');
    return tags;
}
function coveredBy(item, filter) {
    if (filter === 'all' || filter === 'gaia' || filter === '2mass' || filter === 'wise') return true;
    if (filter === 'roman') return romanIds.has(String(item.id));
    const survey = RADIO[filter] || OPTICAL[filter];
    return survey ? inFootprint(survey, Number(item.dec)) : false;
}
function activePool(query) {
    const q = (query || '').trim().toLowerCase();
    const filtering = coverFilter !== 'all';
    let pool = !q && !filtering ? catalogueSources() : allSources;
    if (filtering) pool = pool.filter((item) => coveredBy(item, coverFilter));
    if (q) pool = pool.filter((item) => [item.name, item.id, item.field, item.ra, item.dec].join(' ').toLowerCase().includes(q));
    return pool;
}
function filteredSources(query) {
    return activePool(query);
}
function fillOption(el, item) {
    el.replaceChildren();
    const names = nameParts(item);
    const title = document.createElement('span');
    title.className = 'rg-pick-title';
    title.textContent = names.title;
    const meta = document.createElement('span');
    meta.className = 'rg-pick-meta';
    const coord = coordLine(item);
    const tags = coverTags(item);
    tags.forEach((tag, index) => {
        if (index) meta.append(' · ');
        const bit = document.createElement('span');
        if (tag === 'Roman') bit.className = 'is-roman';
        if (tag === 'Gaia') bit.className = 'is-gaia';
        bit.textContent = tag;
        meta.append(bit);
    });
    if (coord) {
        if (tags.length) meta.append(' · ');
        meta.append(coord);
    }
    if (names.alias) {
        meta.append(' · ');
        meta.append(names.alias);
    }
    el.append(title, meta);
    el.title = [names.title, names.alias, tags.join(' · '), coord].filter(Boolean).join(' · ');
}
function paintExamples(show) {
    const host = $('rg-examples');
    const list = $('rg-example-list');
    if (!host || !list) return;
    host.hidden = !show;
    if (!show) return;
    list.replaceChildren();
    const featured = allSources.filter((item) => item.local);
    const live = allSources.find((item) => !item.local);
    if (live) featured.push(live);
    for (const item of featured) {
        const button = document.createElement('button');
        button.type = 'button';
        fillOption(button, item);
        if (source && item.id === source.id) button.classList.add('is-on');
        button.addEventListener('click', () => chooseSource(item.id));
        list.append(button);
    }
}
let pickerItems = [];
let pickerIndex = -1;
const PICKER_ROW = 52;
function pickerCols() {
    if (window.matchMedia('(max-width: 760px)').matches) return 1;
    if (window.matchMedia('(max-width: 1100px)').matches) return 2;
    return 3;
}
function paintPickerWindow() {
    const list = $('rg-suggest');
    const cols = pickerCols();
    const rows = Math.ceil(pickerItems.length / cols);
    const startRow = Math.max(0, Math.floor(list.scrollTop / PICKER_ROW) - 2);
    const endRow = Math.min(rows, Math.ceil((list.scrollTop + list.clientHeight) / PICKER_ROW) + 3);
    const frag = document.createDocumentFragment();
    const pad = document.createElement('li');
    pad.className = 'rg-picker-pad';
    pad.setAttribute('aria-hidden', 'true');
    pad.style.height = (rows * PICKER_ROW) + 'px';
    frag.append(pad);
    const start = startRow * cols;
    const end = Math.min(pickerItems.length, endRow * cols);
    for (let i = start; i < end; i++) {
        const item = pickerItems[i];
        const li = document.createElement('li');
        li.setAttribute('role', 'option');
        li.dataset.id = item.id;
        fillOption(li, item);
        if (i === pickerIndex) li.classList.add('is-active');
        if (source && item.id === source.id) li.setAttribute('aria-selected', 'true');
        const col = i % cols;
        li.style.top = (Math.floor(i / cols) * PICKER_ROW) + 'px';
        li.style.left = 'calc(' + col + ' * (100% / ' + cols + '))';
        li.style.width = 'calc(100% / ' + cols + ' - 6px)';
        frag.append(li);
    }
    list.replaceChildren(frag);
}
function renderPicker(query) {
    const q = (query || '').trim();
    const filtering = coverFilter !== 'all';
    pickerItems = q || filtering ? activePool(query) : catalogueSources();
    paintExamples(!q && !filtering);
    const match = pickerItems.findIndex((item) => source && item.id === source.id);
    pickerIndex = match >= 0 ? match : (pickerItems.length ? 0 : -1);
    $('rg-picker-count').textContent = pickerItems.length.toLocaleString();
    const list = $('rg-suggest');
    if (!q && match >= 0) list.scrollTop = Math.max(0, Math.floor(match / pickerCols()) * PICKER_ROW - list.clientHeight / 2);
    else list.scrollTop = 0;
    paintPickerWindow();
}
function openPicker() {
    if ($('rg-name').disabled) return;
    $('rg-picker').hidden = false;
    $('rg-name').setAttribute('aria-expanded', 'true');
    $('rg-query').value = '';
    renderPicker('');
    loadRomanCoverage();
    $('rg-query').focus();
}
function closePicker() {
    const picker = $('rg-picker');
    if (!picker || picker.hidden) return;
    picker.hidden = true;
    $('rg-name').setAttribute('aria-expanded', 'false');
    $('rg-query').value = '';
}
function chooseSource(id) {
    if (!id) return;
    if (coverFilter === 'roman') $('rg-optical-survey').value = 'roman';
    else if (coverFilter === 'gaia') {
        labelsOn = true;
        $('rg-labels').setAttribute('aria-pressed', 'true');
    } else if (OPTICAL[coverFilter]) $('rg-optical-survey').value = coverFilter;
    else if (RADIO[coverFilter]) {
        $('rg-radio-survey').value = coverFilter;
        radioLocked = true;
    }
    closePicker();
    selectSource(id);
}
async function loadRomanCoverage() {
    try {
        const response = await fetch('data/radio-galaxy/roman-sources.json?v=' + Date.now());
        if (!response.ok) return;
        const data = await response.json();
        if (Array.isArray(data.ids)) romanIds = new Set(data.ids.map(String));
        if ($('rg-picker') && !$('rg-picker').hidden) renderPicker($('rg-query').value);
    } catch (_) {}
}

async function selectSource(id, restore = null) {
    const token = ++generation;
    busy = true; imageFailure = false; failureNote = '';
    setActions(true);
    if (!restore) { const url = new URL(location.href); url.hash = ''; history.replaceState(null, '', url); }
    $('rg-save-status').textContent = '';
    $('rg-query').disabled = true;
    source = allSources.find((item) => item.id === id) || allSources[0];
    romanImage = null;
    romanMiss = null;
    romanNote = '';
    romanEpoch++;
    dropRomanLayer();
    loadRomanField();
    paintName();
    $('rg-optical-survey').disabled = false;
    $('rg-radio-survey').disabled = false;
    if (source.local && !radioLocked && !restore) {
        const cached = source.radio && source.radio.survey ? source.radio.survey : 'NVSS';
        const match = Object.keys(RADIO).find((id) => RADIO[id].survey === cached || RADIO[id].short === cached);
        if (match) $('rg-radio-survey').value = match;
    }
    const saved = readSaved(source.id);
    $('rg-notes').value = restore && typeof restore.notes === 'string' ? restore.notes.slice(0, 2000) : (typeof saved.notes === 'string' ? saved.notes.slice(0, 10000) : '');
    marks = loadMarks(restore, saved);
    selectedId = null;
    paintMarks(); showMetadata();
    const center = restore ? [restore.ra, restore.dec] : [source.ra, source.dec];
    const maxFov = source.local ? source.fov : 2;
    $('rg-fov').min = '0.08';
    $('rg-fov').max = String(Math.round(maxFov * 60));
    for (const view of views) view.setFoVRange(MIN_FOV, maxFov);
    let fov = restore ? restore.fov : (source.local ? source.fov * .9 : source.fov);
    if (fov > maxFov) fov = maxFov;
    try {
        resetTiles();
        releaseRomanUrl();
        placeBeam(fov);
        if (!source.local) {
            if (!radioLocked && !restore) $('rg-radio-survey').value = source.dec < -40 ? 'sumss' : 'nvss';
            chipState('rg-optical-status', false, 'Fetching…');
            chipState('rg-radio-status', false, 'Fetching…');
            for (const view of views) { view.gotoRaDec(...center); view.setFoV(fov); }
            pinFov(fov);
            fillGrid();
            if (romanSelected()) loadRomanImage(true);
            if (token !== generation) return;
            busy = false;
            updateLinks();
            return;
        }
        radioOverlay = null;
        chipState('rg-optical-status', false, 'Loading…');
        chipState('rg-radio-status', false, 'Loading…');
        status('Loading the local FITS cutouts for ' + source.name + '…');
        for (const view of views) { view.gotoRaDec(...center); view.setFoV(fov); }
        const showBlend = Number($('rg-opacity').value) > 0;
        const wantRoman = romanSelected();
        keepFov(() => loadImage(views[0], source.optical, 'optical', {colormap: 'grayscale', stretch: 'asinh', minCut: source.optical.cuts[0], maxCut: source.optical.cuts[1]}, token))
            .then(() => { if (token === generation && !romanSelected()) chipState('rg-optical-status', true); })
            .catch(() => { if (token === generation && !romanSelected()) { chipState('rg-optical-status', false, 'Unavailable'); imageFailure = true; status('The optical image did not load.', true); } });
        keepFov(() => loadImage(views[1], source.radio, 'radio', {colormap: 'magma', stretch: 'asinh', minCut: source.radio.cuts[0], maxCut: source.radio.cuts[1]}, token))
            .then(() => {
                if (token !== generation) return;
                chipState('rg-radio-status', true);
                if (!showBlend) return;
                keepFov(() => loadImage(views[0], source.radio, 'radio-blend', {colormap: 'magma', stretch: 'asinh', opacity: Number($('rg-opacity').value) / 100, minCut: source.radio.cuts[0], maxCut: source.radio.cuts[1]}, token))
                    .then((image) => { if (token === generation && image) { radioOverlay = image; radioOverlay.setOpacity(Number($('rg-opacity').value) / 100); } })
                    .catch(() => { radioOverlay = null; });
            })
            .catch(() => {
                if (token !== generation) return;
                const up = views[1] && [...views[1].getStackLayers()].some((name) => String(name) === 'radio' || String(name).startsWith('r:'));
                if (up) { chipState('rg-radio-status', true); return; }
                chipState('rg-radio-status', false, 'Unavailable');
                imageFailure = true;
                status('The radio image did not load.', true);
            });
        if (wantRoman) loadRomanImage(true);
        busy = false;
        updateLinks();
    } finally {
        if (token === generation) {
            busy = false;
            $('rg-query').disabled = false;
            paintName();
            setActions(false);
            $('rg-optical-survey').disabled = false;
            $('rg-radio-survey').disabled = false;
            paintLabelDom();
            if (labelsOn) loadLabels();
        }
    }
}
function stepSource(delta) {
    if (busy || !source || !views.length) return;
    const open = $('rg-picker') && !$('rg-picker').hidden;
    const q = open ? $('rg-query').value.trim() : '';
    const pool = open && (q || coverFilter !== 'all') ? activePool(q) : allSources;
    let index = pool.findIndex((item) => source && item.id === source.id);
    if (index < 0) index = delta > 0 ? -1 : pool.length;
    const next = pool[index + delta];
    if (next) chooseSource(next.id);
}
async function init() {
    $('rg-cover').addEventListener('click', (event) => {
        const button = event.target.closest('button[data-cover]');
        if (!button) return;
        coverFilter = button.dataset.cover || 'all';
        for (const item of $('rg-cover').querySelectorAll('button')) item.setAttribute('aria-pressed', item === button ? 'true' : 'false');
        renderPicker($('rg-query').value);
    });
    let pendingShare = null;
    const [manifestRes, catalogueRes] = await Promise.all([
        fetch('data/radio-galaxy/manifest.json').then((r) => { if (!r.ok) throw new Error('Source manifest unavailable'); return r.json(); }),
        fetch('data/radio-galaxy/mgcls-catalogue.json').then((r) => { if (!r.ok) throw new Error('MGCLS catalogue unavailable'); return r.json(); })
    ]);
    manifest = manifestRes;
    catalogueDoc = catalogueRes;
    const local = (manifest.sources || []).map((item) => Object.assign({local: true}, item));
    const remote = (catalogueDoc.sources || []).map((item) => Object.assign({
        local: false,
        name: (item.rank + 1) + '. ' + item.field + ' · ' + item.id,
        fov: 10 / 60,
        context: 'MGCLS extended radio source. Not a confirmed optical host.',
        reference: 'https://simbad.cds.unistra.fr/simbad/sim-coo?Coord=' + item.ra + '%20' + item.dec + '&Radius=1&Radius.unit=arcmin'
    }, item));
    allSources = local.concat(remote);
    if (!allSources.length) throw new Error('No sources available');
    loadRomanCoverage();
    const params = new URLSearchParams(location.hash.slice(1));
    if (OPTICAL[params.get('opt')]) $('rg-optical-survey').value = params.get('opt');
    if (RADIO[params.get('rad')]) { $('rg-radio-survey').value = params.get('rad'); radioLocked = true; }
    if (params.get('labels') === '0' || params.get('roman') === '0') { labelsOn = false; $('rg-labels').setAttribute('aria-pressed', 'false'); }
    pendingShare = {grid: params.get('grid') === '1', cursor: cursorModeFromParam(params.get('cursor')), ofx: params.get('ofx') || '', rfx: params.get('rfx') || ''};
    const initialSource = allSources.find((item) => item.id === params.get('source')) || allSources.find((item) => item.local) || allSources[0];
    $('rg-name-label').textContent = shortName(initialSource);
    $('rg-name').title = sourceLabel(initialSource);
    if (finite(params.get('ra'), 0, 360) && finite(params.get('dec'), -90, 90) && finite(params.get('fov'), 2 / 60, 2)) {
        initialView = {ra: Number(params.get('ra')), dec: Number(params.get('dec')), fov: Number(params.get('fov'))};
        if (params.get('marks')) { try { initialView.marks = JSON.parse(params.get('marks')); } catch (_) {} }
        if (params.get('notes') != null) initialView.notes = params.get('notes').slice(0, 2000);
        if (finite(params.get('cra'), 0, 360) && finite(params.get('cdec'), -90, 90)) initialView.candidate = {ra: Number(params.get('cra')), dec: Number(params.get('cdec'))};
    }
    if (finite(params.get('opacity'), 0, 100)) $('rg-opacity').value = params.get('opacity');
    $('rg-opacity-value').textContent = $('rg-opacity').value + '%';
    A = (await import('../../vendor/aladin-lite/aladin.js')).default;
    await A.init;
    for (const id of ['rg-optical', 'rg-radio']) {
        const view = A.aladin('#' + id, {survey: [], log: false, showFrame: false, showProjectionControl: false, showCooLocation: false, target: initialSource.ra + ' ' + initialSource.dec, fov: initialSource.fov || 10 / 60, projection: 'TAN', cooFrame: 'ICRSd', showLayersControl: false, showGotoControl: false, showShareControl: false, showSettingsControl: false, showSimbadPointerControl: false, showFullscreenControl: false, showCooGridControl: false, showZoomControl: true, showReticle: true, backgroundColor: '#000000'});
        view.setFoVRange(MIN_FOV, 2);
        const marker = A.graphicOverlay({color: '#35d9e8', lineWidth: 2}); view.addOverlay(marker); markers.push(marker);
        view._radioBeam = A.graphicOverlay({color: '#ffdc69', lineWidth: 2}); view.addOverlay(view._radioBeam);
        view.on('footprintHovered', (shape, ev) => {
            if (shape && shape._tip) showTip(shape._tip, ev);
            if (shape && shape._kind === 'beam') $('rg-beam')?.classList.add('is-on');
        });
        view.on('objectHovered', (obj, ev) => { if (obj && obj.data && obj.data.tip) showTip(obj.data.tip, ev); });
        view.on('footprintClicked', (shape) => {
            if (!shape) return;
            if (shape._kind === 'beam') { selectedId = null; setDrawer(true); paintMarkList(); $('rg-beam').classList.add('is-on'); return; }
            $('rg-beam')?.classList.remove('is-on');
            if (!shape._markId) return;
            selectedId = shape._markId;
            setDrawer(true);
            paintMarkList();
            const input = document.querySelector('.rg-mark-row[data-id="' + shape._markId + '"] input');
            if (input) input.focus();
        });
        views.push(view);
    }
    for (let i = 0; i < views.length; i++) {
        views[i].on('positionChanged', () => sync(views[i], views[1 - i]));
        views[i].on('zoomChanged', () => sync(views[i], views[1 - i]));
        views[i].on('rotationChanged', () => sync(views[i], views[1 - i]));
        views[i].on('resizeChanged', () => trackRomanPhoto());
    }
    for (const id of ['rg-query', 'rg-reset', 'rg-candidate', 'rg-notes', 'rg-fov', 'rg-labels', 'rg-grid']) $(id).disabled = false;
    $('rg-name').addEventListener('click', openPicker);
    $('rg-picker-close').addEventListener('click', closePicker);
    $('rg-picker').addEventListener('mousedown', (event) => { if (event.target === $('rg-picker')) closePicker(); });
    $('rg-suggest').addEventListener('mousedown', (event) => {
        const li = event.target.closest('li');
        if (!li || li.classList.contains('rg-picker-pad') || !$('rg-suggest').contains(li)) return;
        event.preventDefault();
        chooseSource(li.dataset.id);
    });
    let pickerFrame = 0;
    $('rg-suggest').addEventListener('scroll', () => {
        if (pickerFrame) return;
        pickerFrame = requestAnimationFrame(() => { pickerFrame = 0; if (!$('rg-picker').hidden) paintPickerWindow(); });
    });
    $('rg-query').addEventListener('input', () => renderPicker($('rg-query').value));
    $('rg-query').addEventListener('keydown', (event) => {
        const list = $('rg-suggest');
        if (event.key === 'Escape') { event.stopPropagation(); closePicker(); return; }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
            event.preventDefault();
            if (!pickerItems.length) return;
            const cols = pickerCols();
            const step = event.key === 'ArrowDown' ? cols : event.key === 'ArrowUp' ? -cols : event.key === 'ArrowRight' ? 1 : -1;
            pickerIndex = pickerIndex < 0 ? 0 : (pickerIndex + step + pickerItems.length) % pickerItems.length;
            const top = Math.floor(pickerIndex / cols) * PICKER_ROW;
            if (top < list.scrollTop) list.scrollTop = top;
            else if (top + PICKER_ROW > list.scrollTop + list.clientHeight) list.scrollTop = top + PICKER_ROW - list.clientHeight;
            paintPickerWindow();
            return;
        }
        if (event.key === 'Enter') {
            const item = pickerItems[pickerIndex >= 0 ? pickerIndex : 0];
            if (item) { event.preventDefault(); chooseSource(item.id); }
        }
    });
    $('rg-prev').addEventListener('click', () => stepSource(-1));
    $('rg-next').addEventListener('click', () => stepSource(1));
    const reloadSide = (side) => {
        if (!source || !views.length) return;
        if (side === 'optical') {
            opticalEpoch++;
            romanImage = null;
            romanMiss = null;
            romanNote = '';
            romanEpoch++;
            dropRomanLayer();
            releaseRomanUrl();
            if (fieldContext) paintField(fieldContext, source);
            if (romanSelected()) {
                if (source.local) {
                    loadImage(views[0], source.optical, 'optical', {colormap: 'grayscale', stretch: 'asinh', minCut: source.optical.cuts[0], maxCut: source.optical.cuts[1]}, generation).catch(() => {});
                } else fillGrid('optical');
                loadRomanImage(true);
                updateLinks();
                return;
            }
            dropPrefix(['o:', 'optical']);
            if (source.local) {
                chipState('rg-optical-status', false, 'Loading…');
                loadImage(views[0], source.optical, 'optical', {colormap: 'grayscale', stretch: 'asinh', minCut: source.optical.cuts[0], maxCut: source.optical.cuts[1]}, generation)
                    .then(() => { if (source && source.local && !romanSelected()) chipState('rg-optical-status', true); })
                    .catch(() => { if (!romanSelected()) chipState('rg-optical-status', false, 'Unavailable'); });
                updateLinks();
                return;
            }
            delete stretch[opticalSurvey().survey];
            fillGrid('optical');
            updateLinks();
            return;
        }
        radioLocked = true;
        radioEpoch++;
        delete stretch[radioSurvey().survey];
        dropPrefix(['r:', 'b:', 'radio', 'radio-blend']);
        radioOverlay = null;
        placeBeam(views[0].getFov()[0]);
        if (source.local && usesLocalRadio()) {
            chipState('rg-radio-status', false, 'Loading…');
            const token = generation;
            keepFov(() => loadImage(views[1], source.radio, 'radio', {colormap: 'magma', stretch: 'asinh', minCut: source.radio.cuts[0], maxCut: source.radio.cuts[1]}, token))
                .then(() => { if (token === generation) chipState('rg-radio-status', true); })
                .catch(() => { if (token === generation) chipState('rg-radio-status', false, 'Unavailable'); });
            if (Number($('rg-opacity').value) > 0) loadLocalBlend();
            updateLinks();
            return;
        }
        chipState('rg-radio-status', false, 'Fetching…');
        fillGrid('radio');
        updateLinks();
    };
    $('rg-optical-survey').addEventListener('change', () => reloadSide('optical'));
    $('rg-radio-survey').addEventListener('change', () => reloadSide('radio'));
    for (const select of [$('rg-optical-survey'), $('rg-radio-survey')]) {
        const chip = select.closest('.rg-chip');
        const menu = document.createElement('ul');
        menu.className = 'rg-chip-menu';
        menu.hidden = true;
        menu.setAttribute('role', 'listbox');
        chip.append(menu);
        const closeMenu = () => { menu.hidden = true; chip.classList.remove('is-open'); };
        const fillMenu = () => {
            menu.replaceChildren();
            const catalog = select.id === 'rg-radio-survey' ? RADIO : OPTICAL;
            const dec = views.length ? views[0].getRaDec()[1] : (source ? source.dec : 0);
            for (const option of select.options) {
                const survey = catalog[option.value];
                if (survey && (!inFootprint(survey, dec) || uncovered.has(coverKey(option.value, dec)))) continue;
                const li = document.createElement('li');
                const button = document.createElement('button');
                button.type = 'button';
                button.textContent = option.textContent;
                button.setAttribute('role', 'option');
                if (option.value === select.value) button.setAttribute('aria-selected', 'true');
                button.addEventListener('click', () => {
                    select.value = option.value;
                    select.dispatchEvent(new Event('change', {bubbles: true}));
                    closeMenu();
                });
                li.append(button);
                menu.append(li);
            }
        };
        const openMenu = () => {
            if (select.disabled) return;
            for (const other of document.querySelectorAll('.rg-chip-menu')) {
                if (other !== menu) { other.hidden = true; other.closest('.rg-chip')?.classList.remove('is-open'); }
            }
            fillMenu();
            menu.hidden = false;
            chip.classList.add('is-open');
        };
        chipMenus.push({menu, fillMenu});
        select.addEventListener('mousedown', (event) => { event.preventDefault(); menu.hidden ? openMenu() : closeMenu(); });
        select.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') { closeMenu(); return; }
            if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') { event.preventDefault(); menu.hidden ? openMenu() : closeMenu(); }
        });
        document.addEventListener('pointerdown', (event) => { if (!chip.contains(event.target)) closeMenu(); });
    }
    $('rg-fov').addEventListener('input', () => {
        const minutes = Number($('rg-fov').value);
        $('rg-fov-value').textContent = formatFov(minutes / 60);
        if (views[0] && !busy) { views[0].setFoV(minutes / 60); pinFov(minutes / 60); }
    });
    $('rg-fov').addEventListener('change', () => {
        if (!views.length || busy || !source) return;
        const minutes = Number($('rg-fov').value);
        if (source.local) {
            views[0].setFoV(Math.min(minutes / 60, source.fov));
            if (!usesLocalRadio()) { clearTimeout(gridTimer); fillGrid('radio'); }
            return;
        }
        clearTimeout(gridTimer);
        fillGrid();
    });
    let cursorId = 'purple';
    const paintCursor = () => {
        const mode = CURSOR_MODES.find((item) => item.id === cursorId) || CURSOR_MODES[1];
        const button = $('rg-reset');
        const on = mode.id !== 'off';
        button.setAttribute('aria-pressed', on ? 'true' : 'false');
        button.title = on ? mode.label + ' cursor' : 'No cursor';
        button.setAttribute('aria-label', button.title);
        const span = button.querySelector('span');
        if (span) span.textContent = mode.label;
        for (const view of views) {
            const reticle = typeof view.getReticle === 'function' ? view.getReticle() : null;
            if (reticle && reticle.el) {
                reticle.el.classList.toggle('is-black', mode.id === 'black');
                reticle.el.classList.toggle('is-white', mode.id === 'white');
            }
            if (reticle && typeof reticle.update === 'function') reticle.update({show: on, color: mode.color || '#ff54ff'});
            else view.showReticle(on);
        }
    };
    $('rg-reset').addEventListener('click', () => {
        const index = CURSOR_MODES.findIndex((item) => item.id === cursorId);
        cursorId = CURSOR_MODES[(index + 1) % CURSOR_MODES.length].id;
        paintCursor();
    });
    $('rg-labels').addEventListener('click', () => {
        labelsOn = !labelsOn;
        $('rg-labels').setAttribute('aria-pressed', labelsOn ? 'true' : 'false');
        if (labelsOn) { loadLabels(); loadRomanField(); }
        else { labelToken++; clearLabels(); romanToken++; clearRomanPaint(); }
    });
    let gridOn = false;
    const applyGrid = () => {
        for (const view of views) view.setCooGrid({enabled: gridOn, color: '#e29f2d', opacity: 0.7, labelSize: 12});
    };
    $('rg-grid').addEventListener('click', () => {
        gridOn = !gridOn;
        $('rg-grid').setAttribute('aria-pressed', gridOn ? 'true' : 'false');
        applyGrid();
    });
    if (pendingShare) {
        if (pendingShare.cursor && pendingShare.cursor !== 'purple') cursorId = pendingShare.cursor;
        paintCursor();
        if (pendingShare.grid) {
            gridOn = true;
            $('rg-grid').setAttribute('aria-pressed', 'true');
            applyGrid();
        }
        applyShareFx(pendingShare.ofx, pendingShare.rfx);
    }
    blendsOn = Number($('rg-opacity').value) > 0;
    $('rg-opacity').addEventListener('input', applyOpacity);
    $('rg-candidate').addEventListener('click', () => {
        const [ra, dec] = views[0].getRaDec();
        const mark = {id: markId(), ra, dec, label: 'Mark ' + (marks.length + 1), hidden: false};
        marks.push(mark);
        selectedId = mark.id;
        paintMarks();
        saveNotes();
        setDrawer(true);
        const input = document.querySelector('.rg-mark-row[data-id="' + mark.id + '"] input');
        if (input) { input.focus(); input.select(); }
    });
    $('rg-notes').addEventListener('input', saveNotes);
    $('rg-link').addEventListener('click', async () => {
        const v = currentView();
        const params = new URLSearchParams({source: v.source, ra: v.ra.toFixed(8), dec: v.dec.toFixed(8), fov: v.fov.toFixed(8), opacity: String(v.opacity), opt: $('rg-optical-survey').value, rad: $('rg-radio-survey').value});
        if (marks.length) params.set('marks', JSON.stringify(marks.map((mark) => ({ra: Number(mark.ra.toFixed(6)), dec: Number(mark.dec.toFixed(6)), label: mark.label, hidden: !!mark.hidden}))));
        const notes = $('rg-notes').value.trim();
        if (notes) params.set('notes', notes.slice(0, 2000));
        const ofx = shareFx('optical');
        const rfx = shareFx('radio');
        if (ofx) params.set('ofx', ofx);
        if (rfx) params.set('rfx', rfx);
        if (gridOn) params.set('grid', '1');
        if (!labelsOn) params.set('labels', '0');
        if (cursorId === 'off') params.set('cursor', '0');
        else if (cursorId !== 'purple') params.set('cursor', cursorId);
        const url = new URL(location.href);
        url.hash = params.toString();
        history.replaceState(null, '', url);
        try { await navigator.clipboard.writeText(url.href); status('Link copied'); }
        catch (_) { status('Link is in the address bar', true); }
    });
    $('rg-export').addEventListener('click', () => {
        const data = {schemaVersion: 1, exportedAt: new Date().toISOString(), question: 'Which optical galaxy is associated with the radio emission?', view: currentView(), opticalSurvey: opticalSurvey().label, radioSurvey: radioSurvey().label, marks, notes: $('rg-notes').value, source, catalogue: catalogueDoc ? catalogueDoc.citation : null, romanGaia: fieldContext, viewer: 'Aladin Lite 3.9.2-beta', limitations: 'Visual comparison of public surveys at an MGCLS position. Not a host identification. Beams and epochs are unmatched. Roman outlines are public MAST commissioning skycells. Gaia points are DR4 catalogue positions, not images.'};
        const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'}));
        const a = document.createElement('a'); a.href = url; a.download = 'radio-evidence-' + source.id + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    await selectSource(initialSource.id, initialView);
}
$('rg-link').disabled = $('rg-export').disabled = true;

function paintThemeIcon() {
    const icon = $('theme-icon');
    if (!icon) return;
    const dark = document.documentElement.dataset.theme !== 'light';
    icon.classList.toggle('fa-moon', dark);
    icon.classList.toggle('fa-sun', !dark);
}
paintThemeIcon();
$('btn-theme-toggle')?.addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('theme', theme); } catch (_) {}
    paintThemeIcon();
});

const stage = $('rg-stage');
function namePinAt(event) {
    const pins = document.querySelectorAll('.rg-name-pin:not(.rg-beam-pin)');
    for (const pin of pins) {
        const box = pin.getBoundingClientRect();
        if (event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom) return pin;
    }
    return null;
}
let namePress = null;
const pressStart = (event) => {
    const pin = namePinAt(event);
    if (pin) { namePress = {x: event.clientX, y: event.clientY, pin}; return; }
    const hit = views.length ? ringAt(event) : null;
    if (hit && hit.kind === 'gaia') namePress = {x: event.clientX, y: event.clientY, star: hit};
    else if (hit && hit.kind === 'roman') namePress = {x: event.clientX, y: event.clientY, roman: true};
    else namePress = null;
};
const pressEnd = (event) => {
    const press = namePress;
    namePress = null;
    if (!press) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 14) return;
    const pin = namePinAt(event);
    if (pin && pin._object) { showTip(''); openObject(pin._object); return; }
    if (press.roman) { showTip(''); openRomanBox(); return; }
    if (press.star) { showTip(''); openStar(press.star); }
};
stage?.addEventListener('pointerdown', pressStart, true);
stage?.addEventListener('pointerup', pressEnd, true);
stage?.addEventListener('pointermove', (event) => {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    const pin = namePinAt(event);
    if (pin) { showTip(pin._tip, event); return; }
    const hit = views.length ? ringAt(event) : null;
    if (hit) {
        showTip(hit.tip, event);
        $('rg-beam')?.classList.toggle('is-on', hit.kind === 'beam');
        return;
    }
    $('rg-beam')?.classList.remove('is-on');
    showTip('');
});
stage?.addEventListener('pointerleave', () => showTip(''));
const fsBtn = $('rg-fullscreen');
const drawer = $('rg-drawer');
const evidenceBtn = $('rg-evidence');

let holdCenter = null;
let fitTimer = 0;
let fitOwnsBusy = false;
function restoreCenter() {
    if (!holdCenter) return;
    for (const view of views) {
        view.gotoRaDec(holdCenter.ra, holdCenter.dec);
        view.setFoV(holdCenter.fov);
    }
}
function fitViews() {
    if (views.length && !holdCenter && !busy) {
        const center = views[0].getRaDec();
        const fov = views[0].getFov();
        if (center && fov) {
            holdCenter = {ra: center[0], dec: center[1], fov: pinnedFov != null ? pinnedFov : fov[0]};
            busy = true;
            fitOwnsBusy = true;
        }
    }
    for (const view of views) {
        const inner = view.view || view;
        if (inner && typeof inner.fixLayoutDimensions === 'function') inner.fixLayoutDimensions();
    }
    if (!holdCenter) return;
    requestAnimationFrame(restoreCenter);
    clearTimeout(fitTimer);
    fitTimer = setTimeout(() => {
        restoreCenter();
        holdCenter = null;
        if (fitOwnsBusy) { busy = false; fitOwnsBusy = false; }
        paintLabelDom();
        paintHoles();
        trackRomanPhoto();
    }, 80);
}
function fitSoon() {
    requestAnimationFrame(() => { fitViews(); requestAnimationFrame(fitViews); });
}
let splitRatio = 0.5;
let splitFrame = 0;
function splitStacked() { return window.matchMedia('(max-width: 760px)').matches; }
function applySplit(ratio) {
    const grid = document.querySelector('.rg-view-grid');
    const split = $('rg-split');
    if (!grid || !split) return;
    splitRatio = Math.min(0.82, Math.max(0.18, ratio));
    const a = splitRatio;
    const b = 1 - splitRatio;
    if (splitStacked()) {
        grid.style.gridTemplateColumns = 'minmax(0, 1fr)';
        grid.style.gridTemplateRows = 'minmax(0, ' + a + 'fr) 2px minmax(0, ' + b + 'fr)';
        split.setAttribute('aria-orientation', 'horizontal');
    } else {
        grid.style.gridTemplateRows = 'minmax(0, 1fr)';
        grid.style.gridTemplateColumns = 'minmax(0, ' + a + 'fr) 2px minmax(0, ' + b + 'fr)';
        split.setAttribute('aria-orientation', 'vertical');
    }
    split.setAttribute('aria-valuenow', String(Math.round(splitRatio * 100)));
}
function afterSplit() {
    if (splitFrame) return;
    splitFrame = requestAnimationFrame(() => {
        splitFrame = 0;
        fitViews();
        paintLabelDom();
        paintHoles();
    });
}
(() => {
    const split = $('rg-split');
    const grid = document.querySelector('.rg-view-grid');
    if (!split || !grid) return;
    applySplit(0.5);
    const ratioFromEvent = (event) => {
        const rect = grid.getBoundingClientRect();
        return splitStacked() ? (event.clientY - rect.top) / rect.height : (event.clientX - rect.left) / rect.width;
    };
    split.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || event.target.closest('button')) return;
        event.preventDefault();
        try { split.setPointerCapture(event.pointerId); } catch (_) {}
        split.classList.add('is-drag');
        const move = (e) => { applySplit(ratioFromEvent(e)); afterSplit(); };
        const end = () => {
            split.classList.remove('is-drag');
            split.removeEventListener('pointermove', move);
            split.removeEventListener('pointerup', end);
            split.removeEventListener('pointercancel', end);
            afterSplit();
        };
        split.addEventListener('pointermove', move);
        split.addEventListener('pointerup', end);
        split.addEventListener('pointercancel', end);
        move(event);
    });
    split.addEventListener('keydown', (event) => {
        const step = event.shiftKey ? 0.1 : 0.04;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); applySplit(splitRatio - step); afterSplit(); }
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); applySplit(splitRatio + step); afterSplit(); }
        if (event.key === 'Home') { event.preventDefault(); applySplit(0.5); afterSplit(); }
    });
    $('rg-split-reset')?.addEventListener('click', (event) => {
        event.stopPropagation();
        applySplit(0.5);
        afterSplit();
    });
    window.matchMedia('(max-width: 760px)').addEventListener('change', () => applySplit(splitRatio));
})();
function fsOn() {
    return document.fullscreenElement === stage || stage.classList.contains('is-fs');
}
function syncFsButton() {
    const on = fsOn();
    fsBtn?.setAttribute('aria-pressed', String(on));
    const icon = fsBtn?.querySelector('i');
    if (!icon) return;
    icon.classList.toggle('fa-compress', on);
    icon.classList.toggle('fa-expand', !on);
    const label = fsBtn.querySelector('.rg-fs-label');
    if (label) label.textContent = on ? 'Exit' : 'Fullscreen';
}
function setDrawer(open) {
    drawer.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
    evidenceBtn?.setAttribute('aria-expanded', String(open));
    evidenceBtn?.classList.toggle('is-on', open);
}
async function toggleFs() {
    if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
    }
    if (stage.classList.contains('is-fs')) {
        stage.classList.remove('is-fs');
        document.body.classList.remove('rg-fs-lock');
    syncFsButton();
    fitSoon();
        return;
    }
    if (stage.requestFullscreen) {
        try {
            await stage.requestFullscreen();
            return;
        } catch (_) {}
    }
    stage.classList.add('is-fs');
    document.body.classList.add('rg-fs-lock');
    syncFsButton();
    fitSoon();
}
fsBtn?.addEventListener('click', () => { toggleFs(); });
document.addEventListener('fullscreenchange', () => {
    syncFsButton();
    fitSoon();
});
evidenceBtn?.addEventListener('click', () => setDrawer(!drawer.classList.contains('is-open')));
$('rg-drawer-close')?.addEventListener('click', () => setDrawer(false));
$('rg-object-close')?.addEventListener('click', closeObject);
$('rg-object-img')?.addEventListener('click', () => {
    const img = $('rg-object-img');
    if (!img || img.hidden || !img.getAttribute('src')) return;
    openLightbox(img.currentSrc || img.src, img.alt);
});
$('rg-lightbox-close')?.addEventListener('click', closeLightbox);
(() => {
    const box = $('rg-lightbox');
    if (!box) return;
    let drag = null;
    const pointers = new Map();
    box.addEventListener('wheel', (event) => {
        if (box.hidden) return;
        event.preventDefault();
        const rect = box.getBoundingClientRect();
        const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15;
        zoomLightbox(lightbox.scale * factor, event.clientX - rect.left, event.clientY - rect.top);
    }, {passive: false});
    box.addEventListener('pointerdown', (event) => {
        if (event.target.closest('button')) return;
        pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
        try { box.setPointerCapture(event.pointerId); } catch (_) {}
        if (pointers.size === 1) drag = {x: event.clientX, y: event.clientY, ox: lightbox.x, oy: lightbox.y, scale: lightbox.scale};
        box.classList.add('is-drag');
    });
    box.addEventListener('pointermove', (event) => {
        if (!pointers.has(event.pointerId)) return;
        pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
        if (pointers.size >= 2) {
            const pts = [...pointers.values()];
            const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            if (!box._pinch) box._pinch = {dist, scale: lightbox.scale};
            const rect = box.getBoundingClientRect();
            const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
            const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
            zoomLightbox(box._pinch.scale * (dist / box._pinch.dist), midX, midY);
            return;
        }
        if (!drag) return;
        lightbox.x = drag.ox + (event.clientX - drag.x);
        lightbox.y = drag.oy + (event.clientY - drag.y);
        paintLightbox();
    });
    const endPointer = (event) => {
        pointers.delete(event.pointerId);
        if (pointers.size < 2) box._pinch = null;
        if (!pointers.size) { drag = null; box.classList.remove('is-drag'); }
    };
    box.addEventListener('pointerup', endPointer);
    box.addEventListener('pointercancel', endPointer);
})();
function dropBlends() {
    if (views[0]) {
        for (const name of [...views[0].getStackLayers()]) {
            const key = String(name);
            if (!key.startsWith('b:') && key !== 'radio-blend') continue;
            views[0].removeImageLayer(key);
            placed.delete(key);
        }
    }
    blends.clear();
    radioOverlay = null;
}
async function loadLocalBlend() {
    if (!source || !source.local || !views.length || radioOverlay) return;
    const token = generation;
    const opacity = Number($('rg-opacity').value) / 100;
    if (opacity <= 0) return;
    try {
        const image = await loadImage(views[0], source.radio, 'radio-blend', {colormap: 'magma', stretch: 'asinh', opacity, minCut: source.radio.cuts[0], maxCut: source.radio.cuts[1]}, token);
        if (token !== generation || Number($('rg-opacity').value) <= 0) {
            views[0].removeImageLayer('radio-blend');
            return;
        }
        radioOverlay = image;
        radioOverlay.setOpacity(Number($('rg-opacity').value) / 100);
    } catch (_) {}
}
function ensureRemoteBlends() {
    if (!views.length || !source || usesLocalRadio()) return;
    const token = generation;
    const stamp = radioEpoch;
    const radio = radioSurvey();
    for (const [name, blob] of [...tileBlobs]) {
        const blendName = 'b:' + String(name).slice(2);
        if (!String(name).startsWith('r:') || blends.has(blendName) || placed.has(blendName)) continue;
        if (Number($('rg-opacity').value) <= 0) return;
        placed.add(blendName);
        jobs.push({token, name: blendName, run: async () => {
            try {
                if (token !== generation || stamp !== radioEpoch || Number($('rg-opacity').value) <= 0) {
                    placed.delete(blendName);
                    return;
                }
                const part = layerParts(name);
                const blend = await keepFov(() => loadImage(views[0], {file: blob, survey: radio.label}, blendName, {...tileOptions(part && part.survey ? part.survey : radio.survey, 'magma'), opacity: Number($('rg-opacity').value) / 100}, token));
                if (token !== generation || stamp !== radioEpoch || Number($('rg-opacity').value) <= 0) {
                    views[0].removeImageLayer(blendName);
                    placed.delete(blendName);
                    return;
                }
                blends.set(blendName, blend);
                blend.setOpacity(Number($('rg-opacity').value) / 100);
            } catch (_) {
                placed.delete(blendName);
                try { views[0].removeImageLayer(blendName); } catch (_) {}
            }
        }});
    }
    pump();
}
function applyOpacity() {
    const value = Number($('rg-opacity').value);
    $('rg-opacity-value').textContent = value + '%';
    const opacity = value / 100;
    if (opacity <= 0) {
        blendsOn = false;
        dropBlends();
        return;
    }
    if (radioOverlay) radioOverlay.setOpacity(opacity);
    for (const image of blends.values()) image.setOpacity(opacity);
    const start = !blendsOn;
    blendsOn = true;
    if (!start || !source || !views.length) return;
    if (usesLocalRadio()) loadLocalBlend();
    else ensureRemoteBlends();
}
function nudgeFov(delta) {
    const input = $('rg-fov');
    if (!input || input.disabled || busy || !views.length) return;
    const next = Math.min(Number(input.max), Math.max(Number(input.min), Number(input.value) + delta));
    if (Number(input.value) === next) return;
    input.value = String(next);
    input.dispatchEvent(new Event('input', {bubbles: true}));
    input.dispatchEvent(new Event('change', {bubbles: true}));
}
document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
        if ($('rg-picker') && !$('rg-picker').hidden) { closePicker(); return; }
        if ($('rg-lightbox') && !$('rg-lightbox').hidden) { closeLightbox(); return; }
        if ($('rg-object')?.classList.contains('is-open')) { closeObject(); return; }
        if (drawer.classList.contains('is-open')) {
            setDrawer(false);
            return;
        }
        if (stage.classList.contains('is-fs')) {
            stage.classList.remove('is-fs');
            document.body.classList.remove('rg-fs-lock');
            syncFsButton();
            requestAnimationFrame(fitViews);
        }
        return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target;
    if (target && target.closest && target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if ($('rg-picker') && !$('rg-picker').hidden) return;
    if ($('rg-lightbox') && !$('rg-lightbox').hidden) return;
    if (event.key === 'ArrowLeft') { event.preventDefault(); event.stopPropagation(); stepSource(-1); }
    else if (event.key === 'ArrowRight') { event.preventDefault(); event.stopPropagation(); stepSource(1); }
    else if (event.key === '+' || event.key === '=') { event.preventDefault(); event.stopPropagation(); nudgeFov(1); }
    else if (event.key === '-' || event.key === '_') { event.preventDefault(); event.stopPropagation(); nudgeFov(-1); }
}, true);

const dock = $('rg-dock');
const grip = $('rg-grip');
let hudX = null;
let hudY = null;
function placeDock() {
    if (!dock) return;
    if (hudX == null) {
        dock.classList.remove('is-placed');
        dock.style.left = '';
        dock.style.top = '';
        dock.style.bottom = '';
        return;
    }
    const bounds = stage.getBoundingClientRect();
    const x = Math.max(0, Math.min(hudX, bounds.width - dock.offsetWidth));
    const y = Math.max(0, Math.min(hudY, bounds.height - dock.offsetHeight));
    hudX = x;
    hudY = y;
    dock.classList.add('is-placed');
    dock.style.left = x + 'px';
    dock.style.top = y + 'px';
    dock.style.bottom = 'auto';
}
let gripPin = 0;
function pinGrip(left, top) {
    const bounds = stage.getBoundingClientRect();
    const gripBox = grip.getBoundingClientRect();
    const dockBox = dock.getBoundingClientRect();
    hudX = dockBox.left - bounds.left + (left - gripBox.left);
    hudY = dockBox.top - bounds.top + (top - gripBox.top);
    placeDock();
}
function holdGrip(left, top) {
    const start = performance.now();
    const step = () => {
        pinGrip(left, top);
        if (performance.now() - start < 360) gripPin = requestAnimationFrame(step);
    };
    cancelAnimationFrame(gripPin);
    gripPin = requestAnimationFrame(step);
}
function toggleHud() {
    if (!dock || !grip) return;
    const bounds = stage.getBoundingClientRect();
    const gripBox = grip.getBoundingClientRect();
    const left = gripBox.left - bounds.left;
    const top = gripBox.top - bounds.top;
    const sides = [...dock.querySelectorAll('.rg-hud-side')];
    const collapsing = !dock.classList.contains('is-collapsed');
    if (collapsing) {
        sides.forEach((side) => {
            side.style.transition = 'none';
            side.style.maxWidth = side.scrollWidth + 'px';
            side.offsetWidth;
            side.style.transition = '';
        });
        dock.classList.add('is-collapsed');
        sides.forEach((side) => { side.style.maxWidth = '0px'; });
    } else {
        dock.classList.remove('is-collapsed');
        sides.forEach((side) => {
            side.style.transition = 'none';
            side.style.maxWidth = 'none';
            const width = side.scrollWidth;
            side.style.maxWidth = '0px';
            side.offsetWidth;
            side.style.transition = '';
            requestAnimationFrame(() => { side.style.maxWidth = width + 'px'; });
        });
    }
    paintFold();
    holdGrip(left, top);
}
function paintFold() {
    const fold = $('rg-hud-fold');
    if (!fold || !dock) return;
    const collapsed = dock.classList.contains('is-collapsed');
    fold.setAttribute('aria-pressed', String(collapsed));
    fold.setAttribute('aria-label', collapsed ? 'Expand toolbar' : 'Collapse toolbar');
    fold.title = collapsed ? 'Expand' : 'Collapse';
    const icon = fold.querySelector('i');
    if (!icon) return;
    icon.classList.toggle('fa-chevron-down', !collapsed);
    icon.classList.toggle('fa-chevron-up', collapsed);
}
$('rg-hud-fold')?.addEventListener('click', () => toggleHud());
grip?.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const bounds = stage.getBoundingClientRect();
    const box = dock.getBoundingClientRect();
    const originX = box.left - bounds.left;
    const originY = box.top - bounds.top;
    const startX = event.clientX;
    const startY = event.clientY;
    let dragged = false;
    grip.setPointerCapture(event.pointerId);
    const move = (e) => {
        if (!dragged && Math.hypot(e.clientX - startX, e.clientY - startY) < 4) return;
        dragged = true;
        cancelAnimationFrame(gripPin);
        hudX = originX + (e.clientX - startX);
        hudY = originY + (e.clientY - startY);
        placeDock();
    };
    const up = () => {
        grip.removeEventListener('pointermove', move);
        grip.removeEventListener('pointerup', up);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
});
if (stage && typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { placeDock(); fitSoon(); }).observe(stage);

init().then(() => {
    $('rg-link').disabled = $('rg-export').disabled = false;
    requestAnimationFrame(fitViews);
}).catch((error) => status('The sky viewer could not start: ' + error.message + '. Serve this page through local PHP and use a WebGL2-capable browser. The source FITS files remain available from Evidence.', true));

const FX = [
    {key: 'brightness', label: 'Brightness', min: 0, max: 300, value: 100, unit: '%'},
    {key: 'contrast', label: 'Contrast', min: 0, max: 300, value: 100, unit: '%'},
    {key: 'exposure', label: 'Exposure', min: -100, max: 100, value: 0, unit: ''},
    {key: 'gamma', label: 'Gamma', min: 20, max: 300, value: 100, unit: '%'},
    {key: 'saturate', label: 'Saturation', min: 0, max: 300, value: 100, unit: '%'},
    {key: 'hue', label: 'Hue', min: -180, max: 180, value: 0, unit: '°'},
    {key: 'temperature', label: 'Temperature', min: -100, max: 100, value: 0, unit: ''},
    {key: 'clarity', label: 'Clarity', min: 0, max: 100, value: 0, unit: ''},
    {key: 'sharp', label: 'Sharpness', min: 0, max: 100, value: 0, unit: ''},
    {key: 'invert', label: 'Invert', min: 0, max: 100, value: 0, unit: '%'},
    {key: 'grayscale', label: 'Grayscale', min: 0, max: 100, value: 0, unit: '%'},
    {key: 'sepia', label: 'Sepia', min: 0, max: 100, value: 0, unit: '%'},
    {key: 'blur', label: 'Blur', min: 0, max: 20, value: 0, step: 0.5, unit: 'px'},
    {key: 'opacity', label: 'Opacity', min: 0, max: 100, value: 100, unit: '%'}
];
const fx = {optical: {}, radio: {}};
for (const spec of FX) { fx.optical[spec.key] = spec.value; fx.radio[spec.key] = spec.value; }
function shareFx(side) {
    return FX.filter((spec) => fx[side][spec.key] !== spec.value).map((spec) => spec.key + ':' + fx[side][spec.key]).join(',');
}
function applyShareFx(ofx, rfx) {
    const read = (text, side) => {
        if (!text) return;
        for (const part of text.split(',')) {
            const cut = part.indexOf(':');
            if (cut < 0) continue;
            const spec = FX.find((item) => item.key === part.slice(0, cut));
            if (!spec) continue;
            let n = Number(part.slice(cut + 1));
            if (!Number.isFinite(n)) continue;
            const step = spec.step || 1;
            n = Math.round(n / step) * step;
            fx[side][spec.key] = Math.min(spec.max, Math.max(spec.min, n));
        }
        applyFx(side);
    };
    read(ofx, 'optical');
    read(rfx, 'radio');
}
let fxSide = null;
function formatFx(n, spec) {
    const text = spec.step && spec.step < 1 ? Number(n).toFixed(1) : String(Math.round(Number(n)));
    return text + (spec.unit || '');
}
function writeFxSvg(side) {
    const filter = document.getElementById('rg-fx-' + side);
    const v = fx[side];
    if (!filter || !v) return;
    const transfers = filter.querySelectorAll(':scope > feComponentTransfer');
    const exp = String(v.gamma / 100);
    transfers[0]?.querySelectorAll('feFuncR, feFuncG, feFuncB').forEach((fn) => fn.setAttribute('exponent', exp));
    const t = v.clarity / 100;
    const table = [0, 0.25 - 0.14 * t, 0.5, 0.75 + 0.14 * t, 1].map((n) => Math.min(1, Math.max(0, n)).toFixed(3)).join(' ');
    transfers[1]?.querySelectorAll('feFuncR, feFuncG, feFuncB').forEach((fn) => fn.setAttribute('tableValues', table));
    const k = (v.sharp / 100) * 0.85;
    const kernel = [0, -k, 0, -k, 1 + 4 * k, -k, 0, -k, 0].map((n) => n.toFixed(3)).join(' ');
    filter.querySelector('feConvolveMatrix')?.setAttribute('kernelMatrix', kernel);
}
function fxNeutral(side) { return FX.every((spec) => fx[side][spec.key] === spec.value); }
function applyFx(side) {
    const v = fx[side];
    const sky = side === 'optical' ? 'rg-optical' : 'rg-radio';
    const canvas = document.querySelector('#' + sky + ' canvas.aladin-imageCanvas');
    document.querySelector('.rg-fx[data-side="' + side + '"]')?.classList.toggle('is-on', !fxNeutral(side));
    writeFxSvg(side);
    if (!canvas) return;
    if (fxNeutral(side)) { canvas.style.filter = ''; return; }
    const parts = [
        'brightness(' + v.brightness + '%)',
        'brightness(' + (100 + v.exposure) + '%)',
        'contrast(' + v.contrast + '%)',
        'saturate(' + v.saturate + '%)',
        'hue-rotate(' + (v.hue + v.temperature * -0.35) + 'deg)',
        'sepia(' + (v.sepia + Math.max(0, v.temperature)) + '%)',
        'invert(' + v.invert + '%)',
        'grayscale(' + v.grayscale + '%)',
        v.blur ? 'blur(' + v.blur + 'px)' : '',
        'opacity(' + v.opacity + '%)'
    ];
    if (v.gamma !== 100 || v.clarity || v.sharp) parts.push('url(#rg-fx-' + side + ')');
    canvas.style.filter = parts.filter(Boolean).join(' ');
}
function renderFx() {
    const host = $('rg-fx-rows');
    if (!host || !fxSide) return;
    $('rg-fx-title').textContent = fxSide === 'optical' ? 'Optical' : 'Radio';
    host.replaceChildren();
    const v = fx[fxSide];
    for (const spec of FX) {
        const row = document.createElement('div');
        row.className = 'rg-fx-row';
        const name = document.createElement('span');
        name.textContent = spec.label;
        const range = document.createElement('input');
        range.type = 'range';
        range.min = String(spec.min);
        range.max = String(spec.max);
        range.step = String(spec.step || 1);
        range.value = String(v[spec.key]);
        range.setAttribute('aria-label', spec.label);
        const val = document.createElement('button');
        val.type = 'button';
        val.title = 'Type a value';
        const show = () => { val.textContent = formatFx(v[spec.key], spec); };
        show();
        range.addEventListener('input', () => {
            v[spec.key] = Number(range.value);
            show();
            applyFx(fxSide);
        });
        val.addEventListener('click', () => {
            const input = document.createElement('input');
            input.type = 'number';
            input.min = String(spec.min);
            input.max = String(spec.max);
            input.step = String(spec.step || 1);
            input.value = String(v[spec.key]);
            input.setAttribute('aria-label', spec.label);
            val.replaceWith(input);
            input.focus();
            input.select();
            const commit = (cancel) => {
                if (!cancel) {
                    let n = Number(input.value);
                    if (!Number.isFinite(n)) n = spec.value;
                    const step = spec.step || 1;
                    n = Math.round(n / step) * step;
                    n = Math.min(spec.max, Math.max(spec.min, n));
                    v[spec.key] = n;
                    applyFx(fxSide);
                }
                renderFx();
            };
            input.addEventListener('keydown', (event) => {
                if (event.key === 'Enter') { event.preventDefault(); input.blur(); }
                if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); input.dataset.cancel = '1'; input.blur(); }
            });
            input.addEventListener('blur', () => commit(input.dataset.cancel === '1'));
        });
        row.append(name, range, val);
        host.append(row);
    }
}
const FX_STORE = 'rg-fx-presets';
const FX_BUILTINS = [
    {name: 'High contrast', values: {contrast: 190, clarity: 45, saturate: 130}},
    {name: 'Low contrast', values: {contrast: 55, brightness: 110}},
    {name: 'Inverted', values: {invert: 100}},
    {name: 'Bright', values: {brightness: 170, exposure: 25}},
    {name: 'Dim', values: {brightness: 55, exposure: -25}},
    {name: 'Sharp', values: {sharp: 80, clarity: 55, contrast: 125}},
    {name: 'Soft', values: {blur: 2, contrast: 85}},
    {name: 'Warm', values: {temperature: 55, saturate: 125}},
    {name: 'Cool', values: {temperature: -50, saturate: 110}},
    {name: 'Mono', values: {grayscale: 100, contrast: 140}}
];
function fxBlank() {
    const values = {};
    for (const spec of FX) values[spec.key] = spec.value;
    return values;
}
function readFxPresets() {
    try {
        const list = JSON.parse(localStorage.getItem(FX_STORE) || '[]');
        return Array.isArray(list) ? list.filter((item) => item && typeof item.name === 'string' && item.values) : [];
    } catch (_) { return []; }
}
function writeFxPresets(list) {
    try { localStorage.setItem(FX_STORE, JSON.stringify(list)); } catch (_) {}
}
function applyFxValues(values) {
    if (!fxSide) return;
    const next = fxBlank();
    for (const spec of FX) {
        if (values[spec.key] == null) continue;
        let n = Number(values[spec.key]);
        if (!Number.isFinite(n)) continue;
        const step = spec.step || 1;
        n = Math.round(n / step) * step;
        next[spec.key] = Math.min(spec.max, Math.max(spec.min, n));
    }
    fx[fxSide] = next;
    applyFx(fxSide);
    renderFx();
}
function paintFxPresets() {
    const host = $('rg-fx-list');
    if (!host) return;
    host.replaceChildren();
    const add = (name, values, savedIndex) => {
        const li = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = name;
        button.addEventListener('click', () => applyFxValues(values));
        li.append(button);
        if (savedIndex != null) {
            const del = document.createElement('button');
            del.type = 'button';
            del.className = 'rg-fx-del';
            del.title = 'Delete';
            del.setAttribute('aria-label', 'Delete ' + name);
            const icon = document.createElement('i');
            icon.className = 'fas fa-trash';
            icon.setAttribute('aria-hidden', 'true');
            del.append(icon);
            del.addEventListener('click', () => {
                const list = readFxPresets();
                list.splice(savedIndex, 1);
                writeFxPresets(list);
                paintFxPresets();
            });
            li.append(del);
        }
        host.append(li);
    };
    for (const preset of FX_BUILTINS) add(preset.name, preset.values);
    readFxPresets().forEach((preset, index) => add(preset.name, preset.values, index));
}
function saveFxPreset() {
    if (!fxSide) return;
    const input = $('rg-fx-name');
    const name = input.value.trim().slice(0, 32);
    if (!name) { input.focus(); return; }
    const values = {};
    for (const spec of FX) values[spec.key] = fx[fxSide][spec.key];
    const list = readFxPresets().filter((item) => item.name !== name);
    list.push({name, values});
    writeFxPresets(list);
    input.value = '';
    $('rg-fx-save-row').hidden = true;
    $('rg-fx-list').hidden = false;
    $('rg-fx-presets').setAttribute('aria-expanded', 'true');
    paintFxPresets();
}
function closeFx() {
    const panel = $('rg-fx');
    if (panel) panel.hidden = true;
    const saveRow = $('rg-fx-save-row');
    const list = $('rg-fx-list');
    if (saveRow) saveRow.hidden = true;
    if (list) list.hidden = true;
    $('rg-fx-presets')?.setAttribute('aria-expanded', 'false');
    fxSide = null;
    document.querySelectorAll('.rg-fx').forEach((btn) => btn.setAttribute('aria-expanded', 'false'));
}
function openFx(side) {
    const panel = $('rg-fx');
    if (!panel) return;
    if (fxSide === side && !panel.hidden) { closeFx(); return; }
    fxSide = side;
    document.querySelectorAll('.rg-chip-menu').forEach((menu) => { menu.hidden = true; menu.closest('.rg-chip')?.classList.remove('is-open'); });
    const sky = $(side === 'optical' ? 'rg-optical' : 'rg-radio');
    sky?.parentElement?.append(panel);
    panel.hidden = false;
    document.querySelectorAll('.rg-fx').forEach((btn) => btn.setAttribute('aria-expanded', btn.dataset.side === side ? 'true' : 'false'));
    renderFx();
}
document.querySelectorAll('.rg-fx').forEach((btn) => btn.addEventListener('click', () => openFx(btn.dataset.side)));
$('rg-fx-close')?.addEventListener('click', closeFx);
$('rg-fx-save')?.addEventListener('click', () => {
    const row = $('rg-fx-save-row');
    if (!row) return;
    row.hidden = !row.hidden;
    if (!row.hidden) $('rg-fx-name')?.focus();
});
$('rg-fx-save-ok')?.addEventListener('click', saveFxPreset);
$('rg-fx-name')?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') { event.preventDefault(); saveFxPreset(); }
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); $('rg-fx-save-row').hidden = true; }
});
$('rg-fx-presets')?.addEventListener('click', () => {
    const list = $('rg-fx-list');
    if (!list) return;
    const open = list.hidden;
    list.hidden = !open;
    $('rg-fx-presets').setAttribute('aria-expanded', String(open));
    if (open) paintFxPresets();
});
$('rg-fx-reset')?.addEventListener('click', () => {
    if (!fxSide) return;
    for (const spec of FX) fx[fxSide][spec.key] = spec.value;
    applyFx(fxSide);
    renderFx();
});
document.addEventListener('pointerdown', (event) => {
    const panel = $('rg-fx');
    if (!panel || panel.hidden) return;
    if (panel.contains(event.target) || event.target.closest('.rg-fx')) return;
    closeFx();
});
for (const side of ['optical', 'radio']) {
    const node = $(side === 'optical' ? 'rg-optical' : 'rg-radio');
    if (!node) continue;
    let frame = 0;
    new MutationObserver(() => {
        if (frame) return;
        frame = requestAnimationFrame(() => { frame = 0; applyFx(side); });
    }).observe(node, {childList: true, subtree: true});
}
