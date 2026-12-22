/** Interactive VSP field map: overlays work before DSS loads. */
let A = null;
let view = null;
let compLayer = null;
let targetLayer = null;
let varLayer = null;
let loadToken = 0;
let labelTimer = null;
let onPick = null;
let onVariable = null;
let onTarget = null;

const defaultOptions = {
    showComps: true,
    showVariables: false,
    showLabels: true,
    variableMode: 'named',
};

let state = {
    comps: [],
    variables: [],
    target: null,
    picks: { bright: '', faint: '' },
    options: { ...defaultOptions },
};

let surveyName = 'DSS2 Red';
let tileToken = 0;
let tileCuts = null;
const placed = new Set();
const inflight = new Set();
const STEP = 0.25;

function collectTiles(ra, dec, fov) {
    const step = STEP;
    const cos = Math.max(0.25, Math.cos(dec * Math.PI / 180));
    const raStep = step / cos;
    const size = Number((Math.max(step, raStep) * 1.15).toFixed(4));
    let i0 = Math.floor((ra - fov / 2) / raStep) - 1;
    let i1 = Math.floor((ra + fov / 2) / raStep) + 1;
    let j0 = Math.floor((dec - fov / 2) / step) - 1;
    let j1 = Math.floor((dec + fov / 2) / step) + 1;
    if (i1 - i0 > 8) { const c = Math.floor(ra / raStep); i0 = c - 4; i1 = c + 4; }
    if (j1 - j0 > 8) { const c = Math.floor(dec / step); j0 = c - 4; j1 = c + 4; }
    const tiles = [];
    for (let j = j0; j <= j1; j++) {
        const tdec = Number(((j + 0.5) * step).toFixed(4));
        if (tdec > 89 || tdec < -89) continue;
        for (let i = i0; i <= i1; i++) {
            let tra = (i + 0.5) * raStep;
            tra = ((tra % 360) + 360) % 360;
            tiles.push({ ra: Number(tra.toFixed(4)), dec: tdec, size });
        }
    }
    tiles.sort((a, b) => (a.ra - ra) ** 2 + (a.dec - dec) ** 2 - ((b.ra - ra) ** 2 + (b.dec - dec) ** 2));
    return tiles;
}

function layerName(tile) {
    return 't:' + surveyName + ':' + tile.ra.toFixed(4) + ':' + tile.dec.toFixed(4) + ':' + tile.size.toFixed(4);
}

function nearView(name, ra, dec, fov) {
    const parts = String(name).split(':');
    const tra = Number(parts[2]);
    const tdec = Number(parts[3]);
    if (!Number.isFinite(tra) || !Number.isFinite(tdec)) return false;
    const reach = fov * 1.6 + STEP;
    let dra = Math.abs(tra - ra);
    if (dra > 180) dra = 360 - dra;
    return dra < reach && Math.abs(tdec - dec) < reach;
}

async function placeTile(tile, token) {
    const name = layerName(tile);
    if (placed.has(name) || inflight.has(name) || token !== tileToken) return;
    inflight.add(name);
    try {
        const blob = await fetchFits(skyviewUrl(tile.ra, tile.dec, tile.size, surveyName));
        if (token !== tileToken || !view) return;
        const before = viewSnapshot();
        const options = { name, imgFormat: 'fits', colormap: 'grayscale', stretch: 'asinh' };
        if (tileCuts) {
            options.minCut = tileCuts[0];
            options.maxCut = tileCuts[1];
        }
        await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('timeout')), 45000);
            const image = A.image(blob, Object.assign(options, {
                successCallback: () => {
                    clearTimeout(timer);
                    if (!tileCuts && typeof image.getCuts === 'function') {
                        const cuts = image.getCuts();
                        if (cuts && Number.isFinite(cuts[0]) && Number.isFinite(cuts[1]) && cuts[1] > cuts[0]) tileCuts = [cuts[0], cuts[1]];
                    }
                    holdView(before);
                    resolve();
                },
                errorCallback: () => { clearTimeout(timer); reject(new Error('nodata')); },
            }));
            view.setOverlayImageLayer(image, name);
            holdView(before);
        });
        placed.add(name);
    } finally {
        inflight.delete(name);
    }
}

let tychoCat = null;
let nameCat = null;

let catCenter = null;

function loadStarCatalog() {
    if (!view || !A) return;
    const [ra, dec] = view.getRaDec();
    if (catCenter) {
        let dra = Math.abs(ra - catCenter.ra);
        if (dra > 180) dra = 360 - dra;
        if (dra < 0.15 && Math.abs(dec - catCenter.dec) < 0.15) return;
    }
    catCenter = { ra, dec };
    const fov = Math.max(view.getFov()[0], view.getFov()[1] || 0.5);
    const radius = Math.min(1.2, Math.max(0.15, fov * 0.7));
    const labelOn = state.options.showLabels !== false;
    if (typeof A.catalogFromVizieR === 'function') {
        A.catalogFromVizieR('I/259/tyc2', ra + ' ' + dec, radius, {
            limit: 80,
            name: 'Tycho',
            onClick: 'showTable',
            color: '#f8fafc',
            sourceSize: 6,
            labelColumn: 'VTmag',
            labelColor: '#f8fafc',
            labelFont: '11px sans-serif',
        }, (cat) => {
            if (tychoCat && typeof view.removeLayer === 'function') view.removeLayer(tychoCat);
            tychoCat = cat;
            cat.displayLabel = labelOn;
            view.addCatalog(cat);
        });
    }
    if (typeof A.catalogFromSimbad === 'function') {
        A.catalogFromSimbad(ra + ' ' + dec, radius, {
            limit: 30,
            name: 'Names',
            onClick: 'showTable',
            color: '#e29f2d',
            sourceSize: 8,
            labelColumn: 'MAIN_ID',
            labelColor: '#e29f2d',
            labelFont: '12px sans-serif',
        }, (cat) => {
            if (nameCat && typeof view.removeLayer === 'function') view.removeLayer(nameCat);
            nameCat = cat;
            cat.displayLabel = labelOn;
            view.addCatalog(cat);
        });
    }
}
let dragging = false;
let locking = false;
let lastFill = null;

function viewSnapshot() {
    const [ra, dec] = view.getRaDec();
    return { ra, dec, fov: view.getFov()[0] };
}

function holdView(before) {
    if (!view || !before) return;
    const fov = view.getFov()[0];
    if (Math.abs(fov - before.fov) < 0.01) return;
    locking = true;
    view.setFoV(before.fov);
    locking = false;
}

function movedEnough(ra, dec) {
    if (!lastFill) return true;
    let dra = Math.abs(ra - lastFill.ra);
    if (dra > 180) dra = 360 - dra;
    return dra > 0.08 || Math.abs(dec - lastFill.dec) > 0.08;
}

async function fillTiles() {
    if (!view || dragging) return;
    const token = tileToken;
    const [ra, dec] = view.getRaDec();
    const fov = Math.max(view.getFov()[0], view.getFov()[1] || 0);
    const tiles = collectTiles(ra, dec, fov);
    const stack = [...view.getStackLayers()].filter((name) => String(name).startsWith('t:'));
    if (stack.length > 36) {
        for (const name of stack) {
            if (nearView(name, ra, dec, fov)) continue;
            view.removeImageLayer(name);
            placed.delete(String(name));
        }
    }
    const missing = tiles.filter((tile) => {
        const name = layerName(tile);
        return !placed.has(name) && !inflight.has(name);
    });
    const status = document.getElementById('av-sky-status');
    if (!missing.length) {
        if (status) status.textContent = '';
        return;
    }
    if (status) status.textContent = 'Adding ' + missing.length + ' tiles…';
    let failed = 0;
    const first = missing[0];
    const rest = missing.slice(1);
    try { await placeTile(first, token); }
    catch (error) { failed++; placed.delete(layerName(first)); }
    for (let i = 0; i < rest.length; i += 2) {
        if (token !== tileToken || dragging) return;
        const batch = rest.slice(i, i + 2);
        await Promise.all(batch.map(async (tile) => {
            try { await placeTile(tile, token); }
            catch (error) { failed++; placed.delete(layerName(tile)); }
        }));
    }
    if (token !== tileToken) return;
    if (status) status.textContent = failed && failed === tiles.length ? 'No image for this field.' : '';
    lastFill = { ra, dec };
}

function skyviewUrl(ra, dec, sizeDeg, survey) {
    const size = Math.min(2, Math.max(0.08, sizeDeg));
    const params = new URLSearchParams({
        survey: survey || surveyName,
        ra: String(ra),
        dec: String(dec),
        size: String(size),
        v: '1',
    });
    return 'api/skyview_cutout.php?' + params.toString();
}

function tileStore() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open('av-sky-tiles', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('tiles');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function cachedFits(url) {
    try {
        const db = await tileStore();
        const row = await new Promise((resolve) => {
            const req = db.transaction('tiles').objectStore('tiles').get(url);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => resolve(null);
        });
        db.close();
        if (!row || Date.now() - row.at > 86400000) return null;
        return row.buf;
    } catch (error) {
        return null;
    }
}

function saveFits(url, buf) {
    tileStore().then((db) => {
        const tx = db.transaction('tiles', 'readwrite');
        tx.objectStore('tiles').put({ at: Date.now(), buf: buf }, url);
        tx.oncomplete = () => db.close();
    }).catch(() => {});
}

async function fetchFits(url, attempt = 0) {
    if (attempt === 0) {
        const cached = await cachedFits(url);
        if (cached && new TextDecoder().decode(cached.slice(0, 6)) === 'SIMPLE') {
            return URL.createObjectURL(new Blob([cached]));
        }
    }
    const response = await fetch(url);
    if (response.status === 429 && attempt < 4) {
        await new Promise((resolve) => setTimeout(resolve, 4000));
        return fetchFits(url, attempt + 1);
    }
    if (!response.ok) throw new Error(response.status === 429 ? 'busy' : 'nodata');
    const buffer = await response.arrayBuffer();
    if (new TextDecoder().decode(buffer.slice(0, 6)) !== 'SIMPLE') throw new Error('nodata');
    saveFits(url, buffer);
    return URL.createObjectURL(new Blob([buffer]));
}

function tipForComp(comp) {
    const bits = ['Comp ' + comp.label];
    if (comp.vmag != null) bits.push('V ' + Number(comp.vmag).toFixed(2));
    if (comp.comments) bits.push(comp.comments);
    return bits.join('\n');
}

function tipForVariable(star) {
    const bits = [star.name || 'Variable'];
    if (star.type) bits.push(star.type);
    if (star.maxmag) bits.push(star.maxmag + (star.minmag ? ' – ' + star.minmag : ''));
    if (star.firstTarget) bits.push('AAVSO first target');
    return bits.join('\n');
}

function shortName(name) {
    const text = String(name || '');
    return text.length > 18 ? text.slice(0, 16) + '…' : text;
}

function magBit(star) {
    if (star.maxmag == null && star.minmag == null && star.vmag == null) return '';
    if (star.vmag != null) return ' ' + Number(star.vmag).toFixed(1);
    if (star.maxmag != null && star.minmag != null) return ' ' + star.maxmag + '–' + star.minmag;
    return ' ' + (star.maxmag || star.minmag);
}

function paintReadout() {
    const box = document.getElementById('av-sky-readout');
    if (!box || !view) return;
    const [ra, dec] = view.getRaDec();
    const fov = view.getFov();
    const hours = ra / 15;
    const h = Math.floor(hours);
    const m = Math.floor((hours - h) * 60);
    const sign = dec < 0 ? '−' : '+';
    const ad = Math.abs(dec);
    const d = Math.floor(ad);
    const dm = Math.floor((ad - d) * 60);
    const arcmin = Math.max(fov[0], fov[1] || 0) * 60;
    const width = arcmin >= 10 ? arcmin.toFixed(0) + '′' : arcmin.toFixed(1) + '′';
    box.textContent = 'RA ' + h + 'h ' + String(m).padStart(2, '0') + 'm   Dec ' + sign + d + '° ' + String(dm).padStart(2, '0') + '′   Field ' + width;
}

function skyPx(ra, dec) {
    if (!view) return null;
    const parent = view.getParentDiv();
    const canvas = parent && parent.querySelector('canvas');
    const xy = view.world2pix(ra, dec);
    if (!canvas || !xy || !Number.isFinite(xy[0]) || !Number.isFinite(xy[1])) return null;
    const scaleX = canvas.width ? canvas.clientWidth / canvas.width : 1;
    const scaleY = canvas.height ? canvas.clientHeight / canvas.height : 1;
    const x = xy[0] * scaleX;
    const y = xy[1] * scaleY;
    if (x < -40 || y < -40 || x > canvas.clientWidth + 40 || y > canvas.clientHeight + 40) return null;
    return { x, y };
}

function labelLayer() {
    const parent = view && view.getParentDiv();
    if (!parent) return null;
    parent.style.position = 'relative';
    let layer = parent.querySelector(':scope > .av-sky-labels');
    if (!layer) {
        layer = document.createElement('div');
        layer.className = 'av-sky-labels';
        parent.appendChild(layer);
    }
    return layer;
}

function paintLabels() {
    const layer = labelLayer();
    if (!layer || !view) return;
    layer.replaceChildren();
    if (!state.options.showLabels) { paintReadout(); return; }
    const parent = view.getParentDiv();
    const used = [];
    const items = [];
    if (state.target && state.target.ra != null) {
        items.push({
            ra: state.target.ra,
            dec: state.target.dec,
            text: shortName(state.target.name || 'Target') + magBit(state.target),
            className: 'av-lbl-target',
        });
    }
    if (state.options.showComps) {
        for (const comp of state.comps) {
            if (comp.ra == null) continue;
            items.push({
                ra: comp.ra,
                dec: comp.dec,
                text: String(comp.label) + magBit(comp),
                className: 'av-lbl-comp' + (comp.label === state.picks.bright || comp.label === state.picks.faint ? ' is-pick' : ''),
            });
        }
    }
    if (state.options.showVariables) {
        for (const star of state.variables) {
            if (star.ra == null) continue;
            if (state.target && star.name === state.target.name) continue;
            const type = star.type ? ' ' + star.type : '';
            items.push({
                ra: star.ra,
                dec: star.dec,
                text: shortName(star.name) + type + magBit(star),
            className: 'av-lbl-var' + (star.firstTarget ? ' is-first' : ''),
        });
    }
    for (const poi of pois) {
        items.push({ ra: poi.ra, dec: poi.dec, text: poi.name, className: 'av-lbl-target' });
    }
    }
    for (const item of items) {
        const pt = skyPx(item.ra, item.dec);
        if (!pt || !parent) continue;
        let x = pt.x + 10;
        let y = pt.y - 14;
        if (x < 4 || y < 4 || x > parent.clientWidth - 8 || y > parent.clientHeight - 12) continue;
        for (const spot of used) {
            if (Math.abs(spot.x - x) < 88 && Math.abs(spot.y - y) < 16) y = spot.y + 16;
        }
        used.push({ x, y });
        const pin = document.createElement('span');
        pin.className = 'av-sky-pin ' + item.className;
        pin.style.left = x + 'px';
        pin.style.top = y + 'px';
        pin.textContent = item.text;
        layer.appendChild(pin);
    }
    paintReadout();
}

function scheduleLabels() {
    clearTimeout(labelTimer);
    labelTimer = setTimeout(paintLabels, 30);
}

function paintOverlays() {
    if (!compLayer || !targetLayer || !varLayer) return;
    compLayer.removeAll();
    targetLayer.removeAll();
    varLayer.removeAll();
    if (state.target && state.target.ra != null && state.target.dec != null) {
        const t = A.circle(state.target.ra, state.target.dec, 14 / 3600, {
            color: '#e29f2d',
            hoverColor: '#ffffff',
            lineWidth: 3,
        });
        t._kind = 'target';
        t._tip = tipForVariable({ name: state.target.name, type: 'Your target' });
        targetLayer.addFootprints([t]);
    }
    if (state.options.showComps) {
        for (const comp of state.comps) {
            if (comp.ra == null || comp.dec == null) continue;
            const picked = comp.label === state.picks.bright || comp.label === state.picks.faint;
            const circle = A.circle(comp.ra, comp.dec, picked ? 10 / 3600 : 7 / 3600, {
                color: picked ? '#4ade80' : '#60a5fa',
                hoverColor: '#ffffff',
                lineWidth: picked ? 2.5 : 1.5,
            });
            circle._kind = 'comp';
            circle._label = comp.label;
            circle._tip = tipForComp(comp);
            compLayer.addFootprints([circle]);
        }
    }
    if (state.options.showVariables) {
        for (const star of state.variables) {
            if (star.ra == null || star.dec == null) continue;
            if (state.target && star.name === state.target.name) continue;
            const circle = A.circle(star.ra, star.dec, star.firstTarget ? 11 / 3600 : 8 / 3600, {
                color: star.firstTarget ? '#f472b6' : '#c084fc',
                hoverColor: '#ffffff',
                lineWidth: star.firstTarget ? 2.5 : 1.5,
            });
            circle._kind = 'variable';
            circle._name = star.name;
            circle._tip = tipForVariable(star);
            varLayer.addFootprints([circle]);
        }
    }
    paintLabels();
}

let poiLayer = null;
let pois = [];
let markMode = false;
let clickUsed = false;
const POI_KEY = 'av-sky-poi';

function loadPois() {
    try { pois = JSON.parse(localStorage.getItem(POI_KEY) || '[]'); }
    catch (error) { pois = []; }
    if (!Array.isArray(pois)) pois = [];
}

function savePois() {
    localStorage.setItem(POI_KEY, JSON.stringify(pois));
}

function renderPoiList() {
    const box = document.getElementById('av-poi');
    const list = document.getElementById('av-poi-list');
    if (!box || !list) return;
    list.replaceChildren();
    box.hidden = pois.length === 0;
    for (const poi of pois) {
        const row = document.createElement('div');
        row.className = 'av-poi-row';
        const name = document.createElement('span');
        name.textContent = poi.name;
        const go = document.createElement('button');
        go.type = 'button';
        go.textContent = 'Go';
        go.addEventListener('click', () => {
            if (view) view.gotoRaDec(poi.ra, poi.dec);
        });
        const del = document.createElement('button');
        del.type = 'button';
        del.textContent = 'Remove';
        del.addEventListener('click', () => {
            pois = pois.filter((item) => item.id !== poi.id);
            savePois();
            paintPois();
            renderPoiList();
            paintLabels();
        });
        row.append(name, go, del);
        list.appendChild(row);
    }
}

function paintPois() {
    if (!poiLayer || !A) return;
    poiLayer.removeAll();
    for (const poi of pois) {
        const mark = A.circle(poi.ra, poi.dec, 10 / 3600, { color: '#f472b6', hoverColor: '#ffffff', lineWidth: 2 });
        mark._kind = 'poi';
        mark._id = poi.id;
        mark._tip = poi.name;
        poiLayer.addFootprints([mark]);
    }
}

function skyFromClick(ev) {
    const canvas = view.getParentDiv().querySelector('canvas:not(.aladin-catalogCanvas)');
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    if (typeof view.pix2world !== 'function') return null;
    const world = view.pix2world(x, y);
    if (!world || !Number.isFinite(world[0]) || !Number.isFinite(world[1])) return null;
    return world;
}

function addPoi(ra, dec) {
    const poi = {
        id: Date.now().toString(36),
        name: 'Point ' + (pois.length + 1),
        ra: ra,
        dec: dec,
    };
    pois.push(poi);
    savePois();
    paintPois();
    renderPoiList();
    paintLabels();
}

function bindMark() {
    const button = document.getElementById('av-mark');
    if (!button || !view) return;
    button.addEventListener('click', () => {
        markMode = button.getAttribute('aria-pressed') !== 'true';
        button.setAttribute('aria-pressed', markMode ? 'true' : 'false');
        const status = document.getElementById('av-sky-status');
        if (status) status.textContent = markMode ? 'Click the sky to save this point.' : '';
    });
    view.getParentDiv().addEventListener('click', (ev) => {
        if (!markMode || clickUsed) { clickUsed = false; return; }
        const world = skyFromClick(ev);
        if (!world) return;
        addPoi(world[0], world[1]);
        markMode = false;
        button.setAttribute('aria-pressed', 'false');
        const status = document.getElementById('av-sky-status');
        if (status) status.textContent = '';
    });
}

function wireClicks() {
    if (!view) return;
    view.on('footprintClicked', (shape) => {
        if (!shape) return;
        if (shape._kind === 'comp' && shape._label && typeof onPick === 'function') onPick(shape._label);
        if (shape._kind === 'variable' && shape._name && typeof onVariable === 'function') onVariable(shape._name);
        if (shape._kind === 'target' && typeof onTarget === 'function') onTarget();
        if (shape._kind === 'poi') clickUsed = true;
    });
    view.on('footprintHovered', (shape, ev) => {
        const tip = document.getElementById('av-sky-tip');
        if (!tip) return;
        if (!shape || !shape._tip) {
            tip.hidden = true;
            return;
        }
        tip.hidden = false;
        tip.textContent = shape._tip.replace(/\n/g, ' · ');
        const x = (ev && ev.clientX) || 0;
        const y = (ev && ev.clientY) || 0;
        tip.style.left = Math.min(window.innerWidth - 220, x + 12) + 'px';
        tip.style.top = Math.min(window.innerHeight - 40, y + 12) + 'px';
    });
    view.on('positionChanged', () => {
        scheduleLabels();
        if (locking || dragging) return;
        const [ra, dec] = view.getRaDec();
        if (!movedEnough(ra, dec)) return;
        scheduleTiles();
        loadStarCatalog();
    });
    view.on('zoomChanged', () => {
        scheduleLabels();
        if (!locking) scheduleTiles();
    });
    const host = view.getParentDiv();
    host.addEventListener('pointerdown', () => {
        dragging = true;
        clearTimeout(tileTimer);
    }, true);
    host.addEventListener('pointerup', () => {
        dragging = false;
        scheduleTiles();
    }, true);
    host.addEventListener('pointercancel', () => {
        dragging = false;
        scheduleTiles();
    }, true);
}

export async function initAavsoSky() {
    const host = document.getElementById('av-sky');
    if (!host || view) return view;
    A = (await import('../../vendor/aladin-lite/aladin.js')).default;
    await A.init;
    view = A.aladin('#av-sky', {
        survey: [],
        log: false,
        showFrame: false,
        showProjectionControl: false,
        showCooLocation: false,
        showLayersControl: false,
        showGotoControl: false,
        showShareControl: false,
        showSettingsControl: false,
        showSimbadPointerControl: false,
        showFullscreenControl: false,
        showCooGridControl: false,
        showZoomControl: true,
        showReticle: true,
        target: '0 0',
        fov: 0.5,
        projection: 'TAN',
        cooFrame: 'ICRSd',
        backgroundColor: '#000000',
    });
    view.setFoVRange(2 / 60, 8);
    view.setCooGrid({ enabled: true, color: '#e29f2d', opacity: 0.7, labelSize: 12 });
    const gridBtn = document.getElementById('av-grid');
    if (gridBtn) {
        gridBtn.addEventListener('click', () => {
            const on = gridBtn.getAttribute('aria-pressed') !== 'true';
            gridBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
            view.setCooGrid({ enabled: on, color: '#e29f2d', opacity: 0.7, labelSize: 12 });
        });
    }
    const fit = () => {
        const wrap = document.getElementById('av-sky-wrap');
        const host = document.getElementById('av-sky');
        if (!wrap || !host || !view) return;
        const width = wrap.clientWidth;
        const height = wrap.clientHeight;
        host.style.width = width + 'px';
        host.style.height = height + 'px';
        const inner = view.view || view;
        if (typeof inner.fixLayoutDimensions === 'function') inner.fixLayoutDimensions();
        else if (typeof view.resize === 'function') view.resize();
        paintLabels();
    };
    requestAnimationFrame(fit);
    window.addEventListener('resize', fit);
    varLayer = A.graphicOverlay({ color: '#c084fc', lineWidth: 1.5 });
    compLayer = A.graphicOverlay({ color: '#60a5fa', lineWidth: 1.5 });
    targetLayer = A.graphicOverlay({ color: '#e29f2d', lineWidth: 2 });
    view.addOverlay(varLayer);
    view.addOverlay(compLayer);
    view.addOverlay(targetLayer);
    poiLayer = A.graphicOverlay({ color: '#f472b6', lineWidth: 2 });
    view.addOverlay(poiLayer);
    loadPois();
    paintPois();
    renderPoiList();
    wireClicks();
    bindMark();
    return view;
}

export function setSkyPickHandler(fn) {
    onPick = fn;
}

export function setSkyVariableHandler(fn) {
    onVariable = fn;
}

export function setSkyTargetHandler(fn) {
    onTarget = fn;
}

export function setSkyOptions(opts) {
    state.options = Object.assign({}, state.options, opts || {});
    const on = state.options.showLabels !== false;
    if (tychoCat) tychoCat.displayLabel = on;
    if (nameCat) nameCat.displayLabel = on;
    paintOverlays();
}

export function setSkyVariables(rows) {
    state.variables = Array.isArray(rows) ? rows : [];
    paintOverlays();
}

export function setSkyPicks(bright, faint) {
    state.picks.bright = bright || '';
    state.picks.faint = faint || '';
    paintOverlays();
}

export async function showSkyField(payload) {
    if (!payload || !payload.target || payload.target.ra == null) return;
    await initAavsoSky();
    const token = ++loadToken;
    const ra = Number(payload.target.ra);
    const dec = Number(payload.target.dec);
    const fovArcmin = payload.fov_arcmin || 30;
    const fovDeg = fovArcmin / 60;
    state.comps = payload.comparison || [];
    state.target = payload.target;
    state.variables = payload.variables || state.variables;
    if (payload.options) state.options = Object.assign({}, state.options, payload.options);
    view.gotoRaDec(ra, dec);
    view.setFoV(fovDeg);
    paintOverlays();
    scheduleTiles();
    loadStarCatalog();
}

let tileTimer = null;
function scheduleTiles() {
    clearTimeout(tileTimer);
    tileTimer = setTimeout(() => { fillTiles(); }, 700);
}

export function setSkyFov(arcmin) {
    if (!view) return;
    const deg = Math.min(8, Math.max(2 / 60, Number(arcmin) / 60));
    view.setFoV(deg);
    scheduleTiles();
}

export function setSkySurvey(name) {
    surveyName = name || 'DSS2 Red';
    tileToken++;
    tileCuts = null;
    placed.clear();
    inflight.clear();
    if (!view) return;
    for (const layer of [...view.getStackLayers()]) {
        if (String(layer).startsWith('t:')) view.removeImageLayer(layer);
    }
    fillTiles();
}

export function setPhotoOverlay(url, opacity) {
    const img = document.getElementById('av-photo-layer');
    if (!img) return;
    if (!url) { img.hidden = true; img.removeAttribute('src'); return; }
    img.hidden = false;
    img.src = url;
    img.style.opacity = String(opacity == null ? 0.5 : opacity);
}

export function destroyAavsoSky() {
    loadToken++;
    view = null;
    compLayer = null;
    targetLayer = null;
    varLayer = null;
}

window.AavsoSky = {
    initAavsoSky: initAavsoSky,
    showSkyField: showSkyField,
    setSkyPickHandler: setSkyPickHandler,
    setSkyVariableHandler: setSkyVariableHandler,
    setSkyTargetHandler: setSkyTargetHandler,
    setSkyOptions: setSkyOptions,
    setSkyVariables: setSkyVariables,
    setSkyPicks: setSkyPicks,
    setSkySurvey: setSkySurvey,
    setSkyFov: setSkyFov,
    setPhotoOverlay: setPhotoOverlay,
};
