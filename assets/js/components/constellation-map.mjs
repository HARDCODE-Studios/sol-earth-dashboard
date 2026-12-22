import {
    DEG,
    RAD,
    wrap360,
    wrap180,
    clamp,
    julianDate,
    lstDegrees,
    formatRA,
    formatDec,
    compassLabel,
    raDecToVec,
    mat3Mul,
    j2000ToEnuMatrix,
    eqToEnuMatrix,
    enuToAzAlt,
    transformVec,
    cameraMatrixFromAzAlt,
    cameraBasisFromDeviceOrientation,
    vecNorm,
    vecCross,
    bvToColor,
    obliquityDeg,
    eclipticToEquatorial,
    computeSolarSystem,
    hoursToCulmination,
} from './constellation-astro.mjs';
import { createSolarGlobeController } from './solar-globe.mjs';

const STORAGE_LOC_KEY = 'cm_observer_location_v1';
const STORAGE_LAYERS_KEY = 'cm_layers_v1';
const STORAGE_STYLE_KEY = 'cm_style_v1';
const STORAGE_TRIM_KEY = 'cm_compass_trim_v1';
const STORAGE_PHOTO_KEY = 'cm_photo_v1';
const STORAGE_SPOTTED_KEY = 'cm_spotted_v1';

const MIN_FOV = 0.25; // 15 arcminutes (deep telescope zoom)
const MAX_FOV = 125;

function formatFovLabel(fov) {
    if (fov >= 10) return `${Math.round(fov)}°`;
    if (fov >= 1) return `${fov.toFixed(1)}°`;
    return `${Math.max(1, Math.round(fov * 60))}′`;
}

const PHOTO_SURVEY_LABELS = {
    mellinger: 'Mellinger Optical',
    dss2_color: 'DSS2 Color',
    dss2_red: 'DSS2 Red',
    '2mass': '2MASS Infrared',
    wise: 'WISE Satellite IR',
};

const DEFAULT_LAYERS = {
    photos: false,
    camera: false,
    lines: true,
    art: false,
    conLabels: true,
    stars: true,
    bgStars: true,
    starLabels: true,
    planets: true,
    altAzGrid: true,
    eqGrid: false,
    ecliptic: true,
    bounds: false,
    dsos: true,
    milkyWay: true,
    horizon: true,
    daylight: false,
};

const DEFAULT_STYLE = {
    lineColor: '#38bdf8',
    lineWidth: 1.2,
    lineOpacity: 45,
    labelColor: '#e29f2d',
    labelSize: 11,
    labelFormat: 'name', // 'name' | 'meaning' | 'code'
    starScale: 1.0,
    magLimit: 6.0,
    artOpacity: 38,
};

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// DOM elements
const stageEl = document.getElementById('cm-stage');
const cameraVideoEl = document.getElementById('cm-camera-video');
const canvas = document.getElementById('cm-canvas');
const ctx = canvas.getContext('2d');
const compassCanvas = document.getElementById('cm-compass-canvas');
const compassCtx = compassCanvas.getContext('2d');

const toastEl = document.getElementById('cm-toast');
const toastMsgEl = document.getElementById('cm-toast-msg');
const toastIconEl = document.getElementById('cm-toast-icon');

const locLabelEl = document.getElementById('cm-loc-label');
const azValEl = document.getElementById('cm-az-val');
const altValEl = document.getElementById('cm-alt-val');
const lstValEl = document.getElementById('cm-lst-val');
const fovValEl = document.getElementById('cm-fov-val');

const btnGyro = document.getElementById('cm-btn-gyro');
const gyroLabelEl = document.getElementById('cm-gyro-label');
const gyroBarEl = document.getElementById('cm-gyro-bar');
const trimSlider = document.getElementById('cm-trim-slider');
const trimValEl = document.getElementById('cm-trim-val');

const btnNight = document.getElementById('cm-btn-night');
const btnHideUi = document.getElementById('cm-btn-hide-ui');
const btnFullscreen = document.getElementById('cm-btn-fullscreen');
const btnSearch = document.getElementById('cm-btn-search');
const btnLocation = document.getElementById('cm-btn-location');

const guidePillEl = document.getElementById('cm-guide-pill');
const guideIcoEl = document.getElementById('cm-guide-ico');
const guideTextEl = document.getElementById('cm-guide-text');
const guideSubEl = document.getElementById('cm-guide-sub');
const guideModeBtn = document.getElementById('cm-guide-mode');
const guideModeLabelEl = document.getElementById('cm-guide-mode-label');
const guideConfirmBtn = document.getElementById('cm-guide-confirm');
const guideConfirmLabelEl = document.getElementById('cm-guide-confirm-label');
const guideClearBtn = document.getElementById('cm-guide-clear');

const liveDotEl = document.getElementById('cm-live-dot');
const datetimeLabelEl = document.getElementById('cm-datetime-label');
const dateInput = document.getElementById('cm-date-input');
const timeSlider = document.getElementById('cm-time-slider');
const timeValEl = document.getElementById('cm-time-val');
const monthSelectEl = document.getElementById('cm-month-select');
const monthPrevBtn = document.getElementById('cm-month-prev');
const monthNextBtn = document.getElementById('cm-month-next');
const playNightBtn = document.getElementById('cm-play-night');
const playYearBtn = document.getElementById('cm-play-year');

// Popovers & style controls
const toolboxEl = document.getElementById('cm-toolbox');
const toolboxToggleBtn = document.getElementById('cm-toolbox-toggle');
const toolboxTrayEl = document.getElementById('cm-toolbox-tray');
const toolboxDotEl = document.getElementById('cm-toolbox-dot');

const popovers = {
    time: document.getElementById('cm-pop-time'),
    layers: document.getElementById('cm-pop-layers'),
    mag: document.getElementById('cm-pop-mag'),
    style: document.getElementById('cm-pop-style'),
};
const lineColorInput = document.getElementById('cm-line-color');
const lineWidthInput = document.getElementById('cm-line-width');
const lineWidthVal = document.getElementById('cm-line-width-val');
const lineOpacityInput = document.getElementById('cm-line-opacity');
const lineOpacityVal = document.getElementById('cm-line-opacity-val');
const labelColorInput = document.getElementById('cm-label-color');
const labelSizeInput = document.getElementById('cm-label-size');
const labelSizeVal = document.getElementById('cm-label-size-val');
const starScaleInput = document.getElementById('cm-star-scale');
const starScaleVal = document.getElementById('cm-star-scale-val');
const onlyConstStarsBtn = document.getElementById('cm-only-const-stars');

const magOptsEl = document.getElementById('cm-mag-opts');
const magLimitInput = document.getElementById('cm-mag-limit');
const magLimitVal = document.getElementById('cm-mag-limit-val');
const magSkyTagEl = document.getElementById('cm-mag-sky-tag');
const magResetBtn = document.getElementById('cm-mag-reset');
const magTicksEl = document.getElementById('cm-mag-ticks');
const barMagPillEl = document.getElementById('cm-bar-mag-pill');

const artOptsEl = document.getElementById('cm-art-opts');
const artOpacityInput = document.getElementById('cm-art-opacity');
const artOpacityVal = document.getElementById('cm-art-opacity-val');

const cameraOptsEl = document.getElementById('cm-camera-opts');
const cameraOpacityInput = document.getElementById('cm-camera-opacity');
const cameraOpacityVal = document.getElementById('cm-camera-opacity-val');
const cameraFlipBtn = document.getElementById('cm-camera-flip');

const photoOptsEl = document.getElementById('cm-photo-opts');
const photoStatusEl = document.getElementById('cm-photo-status');
const photoSurveysEl = document.getElementById('cm-photo-surveys');
const photoOpacityInput = document.getElementById('cm-photo-opacity');
const photoOpacityVal = document.getElementById('cm-photo-opacity-val');

const searchDrawer = document.getElementById('cm-search-drawer');
const searchInput = document.getElementById('cm-search-input');
const searchClearBtn = document.getElementById('cm-search-clear');
const searchCountEl = document.getElementById('cm-search-count');
const searchTabsEl = document.getElementById('cm-search-tabs');
const searchResultsEl = document.getElementById('cm-search-results');

const locationDrawer = document.getElementById('cm-location-drawer');
const cityForm = document.getElementById('cm-city-form');
const cityInput = document.getElementById('cm-city-input');
const cityResultsEl = document.getElementById('cm-city-results');
const coordsForm = document.getElementById('cm-coords-form');
const latInput = document.getElementById('cm-lat-input');
const lonInput = document.getElementById('cm-lon-input');

const inspectorEl = document.getElementById('cm-inspector');
const inspTitleEl = document.getElementById('cm-insp-title');
const inspSubEl = document.getElementById('cm-insp-sub');
const inspStatusEl = document.getElementById('cm-insp-status');
const inspPhotoStatusEl = document.getElementById('cm-insp-photo-status');
const inspImgEl = document.getElementById('cm-insp-img');
const inspCreditEl = document.getElementById('cm-insp-credit');
const inspAzEl = document.getElementById('cm-insp-az');
const inspAltEl = document.getElementById('cm-insp-alt');
const inspRaEl = document.getElementById('cm-insp-ra');
const inspDecEl = document.getElementById('cm-insp-dec');
const inspObsEl = document.getElementById('cm-insp-obs');
const inspTipEl = document.getElementById('cm-insp-tip');
const inspBlurbEl = document.getElementById('cm-insp-blurb');
const inspStarsWrap = document.getElementById('cm-insp-stars-wrap');
const inspStarsEl = document.getElementById('cm-insp-stars');
const inspFindCamBtn = document.getElementById('cm-insp-find-cam');
const inspGlobeBtn = document.getElementById('cm-insp-globe');
const inspGuideBtn = document.getElementById('cm-insp-guide');
const inspCulminateBtn = document.getElementById('cm-insp-culminate');
const inspLinksEl = document.getElementById('cm-insp-links');

const lightboxEl = document.getElementById('cm-lightbox');
const lightboxStageEl = document.getElementById('cm-lightbox-stage');
const lightboxImgEl = document.getElementById('cm-lightbox-img');
const lightboxCaptionEl = document.getElementById('cm-lightbox-caption');
const lightboxCloseBtn = document.getElementById('cm-lightbox-close');
const lbGlobeBtn = document.getElementById('cm-lb-globe');
const lbZoomInBtn = document.getElementById('cm-lb-zoom-in');
const lbZoomOutBtn = document.getElementById('cm-lb-zoom-out');
const lbOneToOneBtn = document.getElementById('cm-lb-one-to-one');
const lbResetBtn = document.getElementById('cm-lb-reset');
const lbRotLeftBtn = document.getElementById('cm-lb-rot-left');
const lbRotRightBtn = document.getElementById('cm-lb-rot-right');
const lbFlipXBtn = document.getElementById('cm-lb-flip-x');
const lbFlipYBtn = document.getElementById('cm-lb-flip-y');
const lbZoomValEl = document.getElementById('cm-lb-zoom-val');
const lbStyleSelect = document.getElementById('cm-lb-style-select');
const lbFxToggleBtn = document.getElementById('cm-lb-fx-toggle');
const lbFxPanelEl = document.getElementById('cm-lb-fx-panel');
const lbFxRowsEl = document.getElementById('cm-lb-fx-rows');
const lbFxSaveBtn = document.getElementById('cm-lb-fx-save');
const lbFxDelBtn = document.getElementById('cm-lb-fx-del');
const lbFxResetBtn = document.getElementById('cm-lb-fx-reset');
const lbFxCloseBtn = document.getElementById('cm-lb-fx-close');
const lbFxSaveRowEl = document.getElementById('cm-lb-fx-save-row');
const lbFxNameInput = document.getElementById('cm-lb-fx-name');
const lbFxSaveOkBtn = document.getElementById('cm-lb-fx-save-ok');

const camBarEl = document.getElementById('cm-cam-bar');
const camEditOverlayEl = document.getElementById('cm-cam-edit-overlay');
const camFocusRingEl = document.getElementById('cm-cam-focus-ring');
const camEditBtn = document.getElementById('cm-cam-edit-btn');
const camRefocusBtn = document.getElementById('cm-cam-refocus');
const camSwitchLensBtn = document.getElementById('cm-cam-switch-lens');
const camZoomInBtn = document.getElementById('cm-cam-zoom-in');
const camZoomOutBtn = document.getElementById('cm-cam-zoom-out');
const camOneToOneBtn = document.getElementById('cm-cam-one-to-one');
const camResetBtn = document.getElementById('cm-cam-reset');
const camRotLeftBtn = document.getElementById('cm-cam-rot-left');
const camRotRightBtn = document.getElementById('cm-cam-rot-right');
const camFlipXBtn = document.getElementById('cm-cam-flip-x');
const camFlipYBtn = document.getElementById('cm-cam-flip-y');
const camZoomValEl = document.getElementById('cm-cam-zoom-val');
const camStyleSelect = document.getElementById('cm-cam-style-select');
const camFxToggleBtn = document.getElementById('cm-cam-fx-toggle');
const camFxPanelEl = document.getElementById('cm-cam-fx-panel');
const camOpticsEl = document.getElementById('cm-cam-optics');
const camFxRowsEl = document.getElementById('cm-cam-fx-rows');
const camFxSaveBtn = document.getElementById('cm-cam-fx-save');
const camFxDelBtn = document.getElementById('cm-cam-fx-del');
const camFxResetBtn = document.getElementById('cm-cam-fx-reset');
const camFxCloseBtn = document.getElementById('cm-cam-fx-close');
const camFxSaveRowEl = document.getElementById('cm-cam-fx-save-row');
const camFxNameInput = document.getElementById('cm-cam-fx-name');
const camFxSaveOkBtn = document.getElementById('cm-cam-fx-save-ok');

const starPopEl = document.getElementById('cm-star-pop');
const popDotEl = document.getElementById('cm-pop-dot');
const popNameEl = document.getElementById('cm-pop-name');
const popCloseBtn = document.getElementById('cm-pop-close');
const popMediaEl = document.getElementById('cm-pop-media');
const popImgStatusEl = document.getElementById('cm-pop-img-status');
const popImgEl = document.getElementById('cm-pop-img');
const popCoordsEl = document.getElementById('cm-pop-coords');
const popDescEl = document.getElementById('cm-pop-desc');
const popFindBtn = document.getElementById('cm-pop-find');
const popMoreBtn = document.getElementById('cm-pop-more');

const btnLearn = document.getElementById('cm-btn-learn');
const quizPanelEl = document.getElementById('cm-quiz-panel');
const quizModeBtns = [...document.querySelectorAll('.cm-quiz-tab')];
const quizPoolBtn = document.getElementById('cm-quiz-pool');
const quizScoreEl = document.getElementById('cm-quiz-score');
const quizResetBtn = document.getElementById('cm-quiz-reset');
const quizCloseBtn = document.getElementById('cm-quiz-close');
const quizTargetEl = document.getElementById('cm-quiz-target');
const quizSubEl = document.getElementById('cm-quiz-sub');
const quizHintBtn = document.getElementById('cm-quiz-hint');
const quizInspectBtn = document.getElementById('cm-quiz-inspect');
const quizNextBtn = document.getElementById('cm-quiz-next');
const quizChoicesEl = document.getElementById('cm-quiz-choices');
const quizFeedbackEl = document.getElementById('cm-quiz-feedback');

const objectInfoCache = new Map();
let inspFetchToken = 0;
let quickPopToken = 0;
let activeLightboxUrl = '';
let activeLightboxCaption = '';

// Application state
const state = {
    catalogLoaded: false,
    stars: [],
    fallbackConstellationVertices: [],
    constellations: [],
    dsos: [],
    milkyWay: [],
    solarSystem: [],
    lastSolarJd: 0,
    comets: [],
    lookupObjects: [],

    // Observer location (smart initial guess from timezone until GPS/saved loads)
    lat: -26.2041,
    lon: 28.0473,
    placeName: 'Johannesburg (default)',

    // Time state
    isLive: true,
    viewDate: new Date(),
    playMode: null, // null | 'night' | 'year'
    lastFrameMs: performance.now(),

    // Camera state (Manual mode)
    az: 180,
    alt: 32,
    fov: 75, // degrees across min(width, height)
    velAz: 0,
    velAlt: 0,
    panTarget: null, // { az, alt } smooth pan animation
    fovTarget: null,

    // Learn / Quiz state
    quiz: {
        active: false,
        mode: 'find', // 'find' | 'name'
        pool: 'visible', // 'visible' | 'all'
        target: null,
        choices: [],
        answered: false,
        hadWrong: false,
        usedHint: false,
        hintStep: 0,
        wrongId: null,
        wrongUntilMs: 0,
        boardComplete: false,
        queue: [],
        savedLayers: null,
    },

    // Gyroscope state
    gyroActive: false,
    gyroReceived: false,
    gyroTimeoutId: null,
    gyroHasAbsolute: false,
    iosYawOffset: null,
    compassTrimDeg: 0,
    camRight: [1, 0, 0],
    camUp: [0, 0, 1],
    camForward: [0, 1, 0],

    // Live Phone Camera AR layer & Find Star confirmation state
    camera: {
        active: false,
        starting: false,
        stream: null,
        facing: 'environment',
        opacity: 85,
        startedByFind: false,
    },
    findMode: {
        active: false,
        confirmed: false,
        confirmedUntilMs: 0,
    },

    // UI state
    nightRed: false,
    uiHidden: false,
    toolboxOpen: false,
    openPop: null, // null | 'time' | 'layers' | 'mag' | 'style'
    searchFilter: 'all',
    searchIndex: [],
    searchKbdIdx: -1,
    searchRenderedItems: [],
    searchLookupPending: false,
    searchLookupTimer: 0,
    searchLookupQuery: '',
    selectedObject: null,
    guideTarget: null,
    quickPop: null,

    // Layer visibility
    layers: { ...DEFAULT_LAYERS },

    // Optical / satellite photo layer settings
    photo: {
        survey: 'mellinger',
        opacity: 80,
    },

    // Constellation styling
    style: { ...DEFAULT_STYLE },

    // Canvas metrics
    width: 0,
    height: 0,
    dpr: 1,

    // Cached current frame matrices & screen hits
    mJ2000ToEnu: null,
    mEqDateToEnu: null,
    mEnuToCam: null,
    mJ2000ToCam: null,
    mEqDateToCam: null,
    screenScale: 1,
    hitTargets: [], // populated during render for crisp tap-to-inspect
};

// Toast helper (fixed overlay, never pushes layout)
let toastTimer = null;
function showToast(message, type = 'info', duration = 3200) {
    toastMsgEl.textContent = message;
    toastEl.className = 'cm-toast is-show';
    if (type === 'ok') {
        toastEl.classList.add('is-ok');
        toastIconEl.className = 'fas fa-check-circle';
    } else if (type === 'err') {
        toastEl.classList.add('is-err');
        toastIconEl.className = 'fas fa-exclamation-triangle';
    } else {
        toastIconEl.className = 'fas fa-info-circle';
    }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toastEl.classList.remove('is-show');
    }, duration);
}

// Theme toggle sync (matches main dashboard)
(function initThemeToggle() {
    const btn = document.getElementById('btn-theme-toggle');
    const icon = document.getElementById('theme-icon');
    const syncIcon = () => {
        const theme = document.documentElement.getAttribute('data-theme') || 'dark';
        if (icon) {
            icon.classList.toggle('fa-moon', theme === 'dark');
            icon.classList.toggle('fa-sun', theme !== 'dark');
        }
    };
    syncIcon();
    if (btn) {
        btn.addEventListener('click', () => {
            const cur = document.documentElement.getAttribute('data-theme') || 'dark';
            const next = cur === 'dark' ? 'light' : 'dark';
            document.documentElement.setAttribute('data-theme', next);
            try { localStorage.setItem('theme', next); } catch (e) {}
            syncIcon();
        });
    }
})();

// Load persisted preferences
function loadSavedSettings() {
    try {
        const savedLayers = JSON.parse(localStorage.getItem(STORAGE_LAYERS_KEY) || 'null');
        if (savedLayers && typeof savedLayers === 'object') {
            Object.assign(state.layers, savedLayers);
        }
    } catch (e) {}
    // Never auto-start hardware camera on fresh page load
    state.layers.camera = false;

    try {
        const savedStyle = JSON.parse(localStorage.getItem(STORAGE_STYLE_KEY) || 'null');
        if (savedStyle && typeof savedStyle === 'object') {
            Object.assign(state.style, savedStyle);
            if (!Number.isFinite(Number(state.style.magLimit))) {
                state.style.magLimit = DEFAULT_STYLE.magLimit;
            } else {
                state.style.magLimit = clamp(Number(state.style.magLimit), 0.0, 6.0);
            }
            if (!Number.isFinite(Number(state.style.artOpacity))) {
                state.style.artOpacity = DEFAULT_STYLE.artOpacity;
            } else {
                state.style.artOpacity = clamp(Math.round(Number(state.style.artOpacity)), 10, 85);
            }
        }
    } catch (e) {}

    try {
        const savedPhoto = JSON.parse(localStorage.getItem(STORAGE_PHOTO_KEY) || 'null');
        if (savedPhoto && typeof savedPhoto === 'object') {
            if (savedPhoto.survey && PHOTO_SURVEY_LABELS[savedPhoto.survey]) {
                state.photo.survey = savedPhoto.survey;
            }
            if (Number.isFinite(savedPhoto.opacity)) {
                state.photo.opacity = clamp(Math.round(savedPhoto.opacity), 20, 100);
            }
        }
    } catch (e) {}

    try {
        const savedTrim = parseFloat(localStorage.getItem(STORAGE_TRIM_KEY) || '0');
        if (Number.isFinite(savedTrim)) {
            state.compassTrimDeg = clamp(savedTrim, -90, 90);
            trimSlider.value = String(state.compassTrimDeg);
            trimValEl.textContent = `${state.compassTrimDeg > 0 ? '+' : ''}${state.compassTrimDeg}°`;
        }
    } catch (e) {}

    let hasSavedLoc = false;
    try {
        const savedLoc = JSON.parse(localStorage.getItem(STORAGE_LOC_KEY) || 'null');
        if (savedLoc && Number.isFinite(savedLoc.lat) && Number.isFinite(savedLoc.lon)) {
            state.lat = savedLoc.lat;
            state.lon = savedLoc.lon;
            state.placeName = savedLoc.name || `${savedLoc.lat.toFixed(2)}, ${savedLoc.lon.toFixed(2)}`;
            hasSavedLoc = true;
        }
    } catch (e) {}

    // If no saved location, initialize default hemisphere sensibly and request live GPS
    if (!hasSavedLoc) {
        const tzOffsetHrs = -new Date().getTimezoneOffset() / 60;
        if (Math.abs(tzOffsetHrs - 2) < 0.6) {
            state.lat = -26.2041;
            state.lon = 28.0473;
            state.placeName = 'Johannesburg (default)';
        } else {
            state.lat = 0;
            state.lon = clamp(tzOffsetHrs * 15, -180, 180);
            state.placeName = `Est. ${state.lat.toFixed(1)}°, ${state.lon.toFixed(1)}°`;
        }
        state.az = 180;
        updateLocationUI();
        requestGPS(true);
    } else {
        updateLocationUI();
    }

    syncLayerButtons();
    syncStyleUI();
}

function saveStyle() {
    try {
        localStorage.setItem(STORAGE_STYLE_KEY, JSON.stringify(state.style));
    } catch (e) {}
}

function savePhotoSettings() {
    try {
        localStorage.setItem(STORAGE_PHOTO_KEY, JSON.stringify(state.photo));
    } catch (e) {}
}

function hexToRgba(hex, alpha) {
    const clean = String(hex || '#38bdf8').replace('#', '');
    if (clean.length !== 6) return `rgba(56, 189, 248, ${alpha})`;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getMagSkyClass(limit) {
    if (limit >= 5.8) return { text: 'B1-3 Dark', cls: 'is-dark' };
    if (limit >= 5.1) return { text: 'B4-5 Rural', cls: 'is-rural' };
    if (limit >= 4.3) return { text: 'B6 Suburban', cls: 'is-suburb' };
    if (limit >= 3.3) return { text: 'B7-8 City', cls: 'is-city' };
    return { text: 'B9 Inner City', cls: 'is-inner' };
}

function getStarMagFade(mag, limit) {
    const eff = limit >= 5.98 ? 6.45 : limit;
    if (mag > eff + 0.15) return 0;
    if (mag <= eff - 0.85) return 1;
    const t = eff + 0.15 - mag;
    return t * t * (3 - 2 * t);
}

function syncStyleUI() {
    const st = state.style;
    lineColorInput.value = st.lineColor;
    lineWidthInput.value = String(st.lineWidth);
    lineWidthVal.textContent = `${Number(st.lineWidth).toFixed(1)}px`;
    lineOpacityInput.value = String(st.lineOpacity);
    lineOpacityVal.textContent = `${Math.round(st.lineOpacity)}%`;

    labelColorInput.value = st.labelColor;
    labelSizeInput.value = String(st.labelSize);
    labelSizeVal.textContent = `${Math.round(st.labelSize)}px`;

    starScaleInput.value = String(st.starScale);
    starScaleVal.textContent = `${Number(st.starScale).toFixed(1)}x`;

    const magLimit = clamp(Number(st.magLimit ?? DEFAULT_STYLE.magLimit), 0.0, 6.0);
    const magChanged = magLimit < DEFAULT_STYLE.magLimit - 0.05;
    if (magLimitInput) magLimitInput.value = magLimit.toFixed(1);
    if (magLimitVal) magLimitVal.textContent = `≤ ${magLimit.toFixed(1)}`;
    if (magOptsEl) magOptsEl.classList.toggle('is-modified', magChanged);
    if (popovers.mag) popovers.mag.classList.toggle('is-modified', magChanged);
    if (magResetBtn) {
        magResetBtn.tabIndex = magChanged ? 0 : -1;
        magResetBtn.setAttribute('aria-hidden', magChanged ? 'false' : 'true');
    }
    if (magSkyTagEl) {
        const sky = getMagSkyClass(magLimit);
        magSkyTagEl.textContent = sky.text;
        magSkyTagEl.className = `cm-mag-badge ${sky.cls}`;
    }
    if (magTicksEl) {
        magTicksEl.querySelectorAll('.cm-mag-tick').forEach((btn) => {
            const v = parseFloat(btn.dataset.mag);
            btn.classList.toggle('is-active', Math.abs(v - magLimit) < 0.06);
        });
    }
    if (barMagPillEl) {
        barMagPillEl.hidden = !magChanged;
        if (magChanged) barMagPillEl.textContent = `≤${magLimit.toFixed(1)}`;
    }
    if (toolboxDotEl) {
        toolboxDotEl.hidden = !(magChanged || state.gyroActive || state.camera.active);
    }

    const artOp = clamp(Math.round(Number(st.artOpacity ?? DEFAULT_STYLE.artOpacity)), 10, 85);
    if (artOptsEl) artOptsEl.hidden = !state.layers.art;
    if (artOpacityInput) artOpacityInput.value = String(artOp);
    if (artOpacityVal) artOpacityVal.textContent = `${artOp}%`;

    if (cameraOptsEl) cameraOptsEl.hidden = !state.camera.active;
    if (cameraOpacityInput) cameraOpacityInput.value = String(state.camera.opacity);
    if (cameraOpacityVal) cameraOpacityVal.textContent = `${state.camera.opacity}%`;

    document.querySelectorAll('#cm-line-swatches .cm-color-dot').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.color.toLowerCase() === st.lineColor.toLowerCase());
    });
    document.querySelectorAll('#cm-label-swatches .cm-color-dot').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.color.toLowerCase() === st.labelColor.toLowerCase());
    });
    document.querySelectorAll('#cm-label-format .cm-tab-btn').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.format === st.labelFormat);
    });

    const constOnly = !state.layers.bgStars;
    onlyConstStarsBtn.classList.toggle('is-active', constOnly);
    onlyConstStarsBtn.setAttribute('aria-pressed', String(constOnly));
    onlyConstStarsBtn.textContent = constOnly ? 'On (Lines + Stars)' : 'Off (All Stars)';
}

function saveLocation() {
    try {
        localStorage.setItem(STORAGE_LOC_KEY, JSON.stringify({
            lat: state.lat,
            lon: state.lon,
            name: state.placeName,
        }));
    } catch (e) {}
}

function saveLayers() {
    try {
        localStorage.setItem(STORAGE_LAYERS_KEY, JSON.stringify(state.layers));
    } catch (e) {}
}

function updateLocationUI() {
    if (locLabelEl) locLabelEl.textContent = state.placeName;
    if (btnLocation) btnLocation.title = `Observer Location: ${state.placeName}`;
    latInput.value = state.lat.toFixed(4);
    lonInput.value = state.lon.toFixed(4);
}

function setObserverLocation(lat, lon, name, announce = true) {
    state.lat = clamp(lat, -90, 90);
    state.lon = clamp(lon, -180, 180);
    state.placeName = name || `${state.lat.toFixed(2)}°, ${state.lon.toFixed(2)}°`;
    saveLocation();
    updateLocationUI();
    if (announce) {
        showToast(`Location set to ${state.placeName}`, 'ok', 2500);
    }
    if (searchDrawer.classList.contains('is-open')) {
        renderSearchList();
    }
}

function requestGPS(silentOnFail = false) {
    if (!navigator.geolocation) {
        if (!silentOnFail) {
            showToast('Geolocation is not supported by this browser. Enter your city or coordinates.', 'err', 4000);
        }
        return;
    }
    if (!silentOnFail) {
        showToast('Getting live GPS coordinates...', 'info', 2500);
    }
    navigator.geolocation.getCurrentPosition(
        (pos) => {
            const lat = pos.coords.latitude;
            const lon = pos.coords.longitude;
            const fallbackName = `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;
            setObserverLocation(lat, lon, fallbackName, !silentOnFail);
            reverseGeocode(lat, lon);
        },
        (err) => {
            if (!silentOnFail) {
                const msg = err.code === 1
                    ? 'Location permission denied. Set your city or coordinates manually.'
                    : 'Could not lock GPS signal. Set your city or coordinates manually.';
                showToast(msg, 'err', 4200);
            }
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
}

async function reverseGeocode(lat, lon) {
    try {
        const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=10`,
            { headers: { Accept: 'application/json' } }
        );
        if (!resp.ok) return;
        const data = await resp.json();
        const a = data.address || {};
        const city = a.city || a.town || a.village || a.suburb || a.county || a.state || '';
        const country = a.country_code ? a.country_code.toUpperCase() : '';
        if (city) {
            const label = country ? `${city}, ${country}` : city;
            state.placeName = label;
            saveLocation();
            updateLocationUI();
        }
    } catch (e) {
        // Coordinates already shown; silent fallback
    }
}

async function searchCity(query) {
    if (!query.trim()) return;
    cityResultsEl.innerHTML = '<li class="cm-list-item"><span class="cm-item-sub">Searching...</span></li>';
    try {
        const resp = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&limit=6&q=${encodeURIComponent(query.trim())}`,
            { headers: { Accept: 'application/json' } }
        );
        const items = await resp.json();
        cityResultsEl.innerHTML = '';
        if (!Array.isArray(items) || !items.length) {
            cityResultsEl.innerHTML = '<li class="cm-list-item"><span class="cm-item-sub">No matching places found.</span></li>';
            return;
        }
        for (const item of items) {
            const li = document.createElement('li');
            li.className = 'cm-list-item';
            const shortName = item.display_name.split(',').slice(0, 2).join(',').trim();
            li.innerHTML = `
                <div class="cm-item-main">
                    <span class="cm-item-title">${escapeHtml(shortName)}</span>
                    <span class="cm-item-sub">${Number(item.lat).toFixed(3)}°, ${Number(item.lon).toFixed(3)}°</span>
                </div>
            `;
            li.addEventListener('click', () => {
                setObserverLocation(parseFloat(item.lat), parseFloat(item.lon), shortName, true);
                closeDrawers();
            });
            cityResultsEl.appendChild(li);
        }
    } catch (e) {
        cityResultsEl.innerHTML = '<li class="cm-list-item"><span class="cm-item-sub">City lookup unavailable offline. Enter Lat/Lon below.</span></li>';
    }
}

function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[m]));
}

// Load and pre-project static astronomical catalog into J2000 3D unit vectors
async function loadCatalog() {
    try {
        const resp = await fetch('data/constellations/sky-catalog.json');
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();

        // Precompute star unit vectors and colors
        state.stars = data.stars.map((s, idx) => {
            const [ra, dec, mag, bv] = s;
            const name = s[4] || '';
            const bayer = s[5] || '';
            const con = s[6] || '';
            const vec = raDecToVec(ra, dec);
            return {
                idx,
                ra,
                dec,
                mag,
                bv,
                name,
                bayer,
                con,
                inConstellation: false,
                x: vec[0],
                y: vec[1],
                z: vec[2],
                colorNormal: bvToColor(bv, false),
                colorRed: bvToColor(bv, true),
            };
        });

        // Precompute constellation line, boundary, and centroid vectors
        // Also tag stars belonging to any constellation stick figure so background stars can be hidden cleanly
        const fallbackVerts = [];
        const matchThreshold = Math.cos(0.06 * DEG);
        state.constellations = data.constellations.map((c) => {
            const cVec = raDecToVec(c.ra, c.dec);
            const linesVec = c.lines.map((poly) =>
                poly.map(([ra, dec]) => {
                    const v = raDecToVec(ra, dec);
                    let bestStar = null;
                    let bestDot = matchThreshold;
                    for (let i = 0; i < state.stars.length; i++) {
                        const st = state.stars[i];
                        if (Math.abs(st.dec - dec) > 0.15) continue;
                        const dot = st.x * v[0] + st.y * v[1] + st.z * v[2];
                        if (dot > bestDot) {
                            bestDot = dot;
                            bestStar = st;
                        }
                    }
                    if (bestStar) {
                        bestStar.inConstellation = true;
                    } else {
                        fallbackVerts.push(v);
                    }
                    return v;
                })
            );
            const boundsVec = c.bounds.map((ring) => ring.map(([ra, dec]) => raDecToVec(ra, dec)));
            return {
                ...c,
                type: 'constellation',
                x: cVec[0],
                y: cVec[1],
                z: cVec[2],
                linesVec,
                boundsVec,
            };
        });
        state.fallbackConstellationVertices = fallbackVerts;

        // Precompute DSOs
        state.dsos = data.dsos.map((d) => {
            const [ra, dec, mag, kind, id, name, ngc] = d;
            const vec = raDecToVec(ra, dec);
            return {
                id,
                name,
                ngc: ngc || '',
                kind,
                type: 'dso',
                ra,
                dec,
                mag,
                x: vec[0],
                y: vec[1],
                z: vec[2],
            };
        });

        // Precompute Milky Way contour polygons
        state.milkyWay = data.milkyWay.map((layer) => ({
            id: layer.id,
            polys: layer.polys.map((ring) => ring.map(([ra, dec]) => raDecToVec(ra, dec))),
        }));

        state.catalogLoaded = true;
        buildSearchIndex();
        loadComets();
        if (searchDrawer && !searchDrawer.hidden) {
            renderSearchList();
        }
    } catch (err) {
        console.error('Failed to load sky catalog:', err);
        showToast('Failed to load sky catalog.', 'err', 6000);
    }
}

async function loadComets() {
    try {
        const resp = await fetch('api/sky_comets.php?limit=24');
        if (!resp.ok) return;
        const data = await resp.json();
        state.comets = (data.comets || []).map((c) => {
            const vec = raDecToVec(c.ra, c.dec);
            return {
                id: `comet-${c.id}`,
                name: c.name || c.designation,
                designation: c.designation || '',
                type: 'comet',
                ra: c.ra,
                dec: c.dec,
                mag: Number.isFinite(c.mag) ? c.mag : 99,
                epoch: c.epoch || '',
                x: vec[0],
                y: vec[1],
                z: vec[2],
            };
        });
        if (searchDrawer && !searchDrawer.hidden) renderSearchList();
    } catch (err) {
        console.error('Failed to load comets:', err);
    }
}

function lookupToObject(row, query = '') {
    const vec = raDecToVec(row.ra, row.dec);
    const kind = row.kind === 'dso' ? 'dso' : 'star';
    return {
        id: row.id,
        name: row.name || row.id,
        type: kind,
        lookup: true,
        query,
        ra: row.ra,
        dec: row.dec,
        mag: Number.isFinite(row.mag) ? row.mag : 12,
        otype: row.otype || '',
        x: vec[0],
        y: vec[1],
        z: vec[2],
        hasProperName: true,
    };
}

// Resize handling (Retina sharp)
function handleResize() {
    const rect = stageEl.getBoundingClientRect();
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = Math.max(1, Math.floor(rect.width));
    state.height = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);

    const cRect = compassCanvas.getBoundingClientRect();
    compassCanvas.width = Math.max(1, Math.floor(cRect.width * state.dpr));
    compassCanvas.height = Math.max(1, Math.floor(cRect.height * state.dpr));
    drawCompassRibbon(state.az, state.nightRed);
}

// Sync date/time controls with state.viewDate
function syncTimeUI() {
    const d = state.viewDate;
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');

    const isoDate = `${yyyy}-${mm}-${dd}`;
    if (document.activeElement !== dateInput) {
        dateInput.value = isoDate;
    }
    const totalMins = d.getHours() * 60 + d.getMinutes();
    if (document.activeElement !== timeSlider) {
        timeSlider.value = String(totalMins);
    }
    timeValEl.textContent = `${hh}:${min}`;

    const playTag = state.playMode === 'night'
        ? ' · Night'
        : state.playMode === 'year'
            ? ' · Year'
            : '';
    datetimeLabelEl.textContent = `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}, ${yyyy} · ${hh}:${min}${playTag}`;
    liveDotEl.classList.toggle('is-paused', !state.isLive);

    // Sync active month selector
    if (monthSelectEl && document.activeElement !== monthSelectEl) {
        monthSelectEl.value = String(d.getMonth());
    }
}

function setCustomDate(newDate) {
    state.isLive = false;
    state.viewDate = newDate;
    syncTimeUI();
}

function stopPlayback() {
    state.playMode = null;
    playNightBtn.setAttribute('aria-pressed', 'false');
    playNightBtn.classList.remove('is-active');
    playYearBtn.setAttribute('aria-pressed', 'false');
    playYearBtn.classList.remove('is-active');
}

// Projection helper: camera-space [cx, cy, cz] -> screen [x, y] or null if behind antipode
function projectCam(cx, cy, cz) {
    if (cz < -0.55) return null;
    const denom = 1 + cz;
    if (denom <= 0.05) return null;
    const k = (2 / denom) * state.screenScale;
    const x = state.width * 0.5 + k * cx;
    const y = state.height * 0.5 - k * cy;
    return [x, y];
}

function projectJ2000(x, y, z) {
    const m = state.mJ2000ToCam;
    const cx = m[0] * x + m[1] * y + m[2] * z;
    const cy = m[3] * x + m[4] * y + m[5] * z;
    const cz = m[6] * x + m[7] * y + m[8] * z;
    return projectCam(cx, cy, cz);
}

function projectEqDate(x, y, z) {
    const m = state.mEqDateToCam;
    const cx = m[0] * x + m[1] * y + m[2] * z;
    const cy = m[3] * x + m[4] * y + m[5] * z;
    const cz = m[6] * x + m[7] * y + m[8] * z;
    return projectCam(cx, cy, cz);
}

function projectEnu(e, n, u) {
    const m = state.mEnuToCam;
    const cx = m[0] * e + m[1] * n + m[2] * u;
    const cy = m[3] * e + m[4] * n + m[5] * u;
    const cz = m[6] * e + m[7] * n + m[8] * u;
    return projectCam(cx, cy, cz);
}

// Draw a sampled spherical polyline cleanly without wrap-around streaks
function drawSphericalPath(points, projectFn, closed = false) {
    const maxSeg = Math.max(Math.max(state.width, state.height) * 1.15, state.screenScale * 1.8);
    let started = false;
    let prev = null;
    const count = closed ? points.length + 1 : points.length;

    ctx.beginPath();
    for (let i = 0; i < count; i++) {
        const pt = points[i % points.length];
        const p = projectFn(pt[0], pt[1], pt[2]);
        if (!p) {
            started = false;
            prev = null;
            continue;
        }
        if (started && prev) {
            const dx = p[0] - prev[0];
            const dy = p[1] - prev[1];
            if (dx * dx + dy * dy > maxSeg * maxSeg) {
                ctx.moveTo(p[0], p[1]);
            } else {
                ctx.lineTo(p[0], p[1]);
            }
        } else {
            ctx.moveTo(p[0], p[1]);
            started = true;
        }
        prev = p;
    }
    ctx.stroke();
}

// Exact analytic stereographic ground mask (below Alt = 0 deg)
function drawGroundMaskAndHorizon(redMode) {
    if (!state.layers.horizon) return;
    const m = state.mEnuToCam;
    // World Up [0, 0, 1] in camera space is third column of mEnuToCam: (a, b, c)
    const a = m[2];
    const b = m[5];
    const c = m[8];
    const halfW = state.width * 0.5;
    const halfH = state.height * 0.5;
    const S = state.screenScale;

    if (state.layers.horizon) {
        ctx.save();
        const groundAlpha = state.camera.active ? 0.26 : 0.72;
        ctx.fillStyle = redMode ? `rgba(26, 4, 4, ${groundAlpha})` : `rgba(8, 17, 30, ${groundAlpha})`;

        const maxDim = Math.max(state.width, state.height);
        const hugeRadius = Math.abs(c) < 1e-4 || (2 / Math.abs(c)) * S > maxDim * 40;
        if (hugeRadius) {
            // Horizon is locally a straight line on screen (exact at c=0 and numerically crisp at deep zoom)
            const len = Math.hypot(a, b);
            if (len < 1e-6) {
                if (c < 0) ctx.fillRect(0, 0, state.width, state.height);
            } else {
                const ux = a / len;
                const uy = -b / len; // screen-space normal pointing UP into sky
                const tx = -uy;
                const ty = ux;
                const offsetPx = (-c / len) * S;
                const ox = halfW + ux * offsetPx;
                const oy = halfH + uy * offsetPx;
                const big = maxDim * 4;
                ctx.beginPath();
                ctx.moveTo(ox - tx * big, oy - ty * big);
                ctx.lineTo(ox + tx * big, oy + ty * big);
                ctx.lineTo(ox + tx * big - ux * big, oy + ty * big - uy * big);
                ctx.lineTo(ox - tx * big - ux * big, oy - ty * big - uy * big);
                ctx.closePath();
                ctx.fill();
            }
        } else {
            const cxNorm = (2 * a) / c;
            const cyNorm = (2 * b) / c;
            const radPx = (2 / Math.abs(c)) * S;
            const cxPx = halfW + cxNorm * S;
            const cyPx = halfH - cyNorm * S;

            if (c > 0) {
                // Sky is INSIDE circle, ground is OUTSIDE circle
                ctx.beginPath();
                ctx.rect(0, 0, state.width, state.height);
                ctx.arc(cxPx, cyPx, radPx, 0, Math.PI * 2, true);
                ctx.fill('evenodd');
            } else {
                // Ground is INSIDE circle
                ctx.beginPath();
                ctx.arc(cxPx, cyPx, radPx, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();
    }

    // Crisp horizon line at Alt = 0 deg
    const horizonPts = [];
    for (let az = 0; az < 360; az += 4) {
        const rad = az * DEG;
        horizonPts.push([Math.sin(rad), Math.cos(rad), 0]);
    }
    ctx.save();
    ctx.strokeStyle = redMode ? 'rgba(217, 56, 41, 0.72)' : 'rgba(45, 212, 191, 0.65)';
    ctx.lineWidth = 1.5;
    drawSphericalPath(horizonPts, projectEnu, true);

    // Cardinal & intercardinal horizon markers
    const cardinals = [
        [0, 'N', true], [45, 'NE', false], [90, 'E', true], [135, 'SE', false],
        [180, 'S', true], [225, 'SW', false], [270, 'W', true], [315, 'NW', false],
    ];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [az, label, major] of cardinals) {
        const rad = az * DEG;
        const p = projectEnu(Math.sin(rad), Math.cos(rad), 0.015);
        if (!p || p[0] < -20 || p[0] > state.width + 20 || p[1] < -20 || p[1] > state.height + 20) continue;
        const px = p[0];
        const py = p[1];
        ctx.font = major ? '700 13px system-ui, sans-serif' : '600 10px system-ui, sans-serif';
        const w = major ? 22 : 24;
        const h = major ? 18 : 15;
        ctx.fillStyle = redMode ? 'rgba(20, 3, 3, 0.88)' : 'rgba(10, 22, 38, 0.88)';
        ctx.fillRect(px - w * 0.5, py - h * 0.5, w, h);
        ctx.strokeStyle = major
            ? (redMode ? '#e04e3d' : '#e29f2d')
            : (redMode ? 'rgba(217, 56, 41, 0.45)' : 'rgba(45, 212, 191, 0.45)');
        ctx.lineWidth = 1;
        ctx.strokeRect(px - w * 0.5, py - h * 0.5, w, h);
        ctx.fillStyle = major
            ? (redMode ? '#ff6a57' : '#e29f2d')
            : (redMode ? '#c84234' : '#5eead4');
        ctx.fillText(label, px, py + 0.5);
    }
    ctx.restore();
}

// Draw Alt-Az Grid (emerald)
function drawAltAzGrid(redMode) {
    ctx.save();
    ctx.strokeStyle = redMode ? 'rgba(190, 42, 30, 0.24)' : 'rgba(16, 185, 129, 0.22)';
    ctx.lineWidth = 1;

    const altStep = state.fov < 3 ? 0.5 : state.fov < 10 ? 2 : state.fov < 28 ? 5 : 15;
    const azStep = state.fov < 3 ? 1 : state.fov < 10 ? 5 : state.fov < 28 ? 10 : 30;
    const viewSpan = state.fov * 1.35;
    const minAlt = Math.max(altStep, Math.floor((state.alt - viewSpan) / altStep) * altStep);
    const maxAlt = Math.min(85, Math.ceil((state.alt + viewSpan) / altStep) * altStep);

    // Altitude rings (adaptive density when zoomed in)
    for (let alt = minAlt; alt <= maxAlt + 1e-6; alt += altStep) {
        const altRad = alt * DEG;
        const ca = Math.cos(altRad), sa = Math.sin(altRad);
        const pts = [];
        const azSample = state.fov < 15 ? 2 : 6;
        for (let az = 0; az < 360; az += azSample) {
            const rad = az * DEG;
            pts.push([ca * Math.sin(rad), ca * Math.cos(rad), sa]);
        }
        drawSphericalPath(pts, projectEnu, true);

        // Label altitude near camera azimuth
        const pLbl = projectEnu(ca * Math.sin(state.az * DEG), ca * Math.cos(state.az * DEG), sa);
        if (pLbl && pLbl[0] > 30 && pLbl[0] < state.width - 30 && pLbl[1] > 50 && pLbl[1] < state.height - 90) {
            ctx.fillStyle = redMode ? 'rgba(217, 68, 52, 0.62)' : 'rgba(52, 211, 153, 0.65)';
            ctx.font = '10px system-ui, sans-serif';
            ctx.textAlign = 'left';
            const altTxt = Number.isInteger(alt) ? `+${alt}°` : `+${alt.toFixed(1)}°`;
            ctx.fillText(altTxt, pLbl[0] + 4, pLbl[1] - 3);
        }
    }

    // Azimuth spokes (adaptive density, filtered to nearby azimuths at deep zoom)
    const cosCamAlt = Math.max(0.12, Math.cos(state.alt * DEG));
    const azHalfWindow = Math.min(180, (viewSpan / cosCamAlt) + azStep * 2);
    for (let az = 0; az < 360; az += azStep) {
        if (azHalfWindow < 175 && Math.abs(wrap180(az - state.az)) > azHalfWindow) continue;
        const azRad = az * DEG;
        const sa = Math.sin(azRad), ca = Math.cos(azRad);
        const pts = [];
        const altStart = Math.max(0, Math.floor((state.alt - viewSpan) / 5) * 5);
        const altEnd = Math.min(85, Math.ceil((state.alt + viewSpan) / 5) * 5);
        const sampleStep = state.fov < 12 ? 1 : 5;
        for (let alt = altStart; alt <= altEnd; alt += sampleStep) {
            const r = alt * DEG;
            pts.push([Math.cos(r) * sa, Math.cos(r) * ca, Math.sin(r)]);
        }
        drawSphericalPath(pts, projectEnu, false);
    }

    // Zenith marker
    const zp = projectEnu(0, 0, 1);
    if (zp && zp[0] > 0 && zp[0] < state.width && zp[1] > 0 && zp[1] < state.height) {
        ctx.strokeStyle = redMode ? '#e04e3d' : '#34d399';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(zp[0] - 6, zp[1]);
        ctx.lineTo(zp[0] + 6, zp[1]);
        ctx.moveTo(zp[0], zp[1] - 6);
        ctx.lineTo(zp[0], zp[1] + 6);
        ctx.stroke();
        ctx.fillStyle = redMode ? '#e04e3d' : '#34d399';
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('ZENITH', zp[0] + 8, zp[1] + 3);
    }
    ctx.restore();
}

// Draw Equatorial RA/Dec Grid (violet)
function drawEquatorialGrid(redMode) {
    ctx.save();
    ctx.lineWidth = 1;

    // Camera center in equatorial-of-date coordinates for fast culling at deep zoom
    const m = state.mEqDateToCam;
    const camRa = wrap360(Math.atan2(m[7], m[6]) * RAD);
    const camDec = Math.asin(clamp(m[8], -1, 1)) * RAD;
    const viewSpan = state.fov * 1.4;

    const decStep = state.fov < 3 ? 0.5 : state.fov < 10 ? 2 : state.fov < 28 ? 5 : 15;
    const raStepDeg = state.fov < 3 ? 1.25 : state.fov < 10 ? 3.75 : state.fov < 28 ? 7.5 : state.fov < 55 ? 15 : 30;
    const minDec = Math.max(-85, Math.floor((camDec - viewSpan) / decStep) * decStep);
    const maxDec = Math.min(85, Math.ceil((camDec + viewSpan) / decStep) * decStep);

    // Declination parallels
    for (let dec = minDec; dec <= maxDec + 1e-6; dec += decStep) {
        const isEq = Math.abs(dec) < 1e-6;
        ctx.strokeStyle = isEq
            ? (redMode ? 'rgba(220, 62, 46, 0.45)' : 'rgba(167, 139, 250, 0.48)')
            : (redMode ? 'rgba(180, 40, 30, 0.2)' : 'rgba(167, 139, 250, 0.2)');
        const pts = [];
        const raSample = state.fov < 15 ? 2 : 6;
        for (let ra = 0; ra < 360; ra += raSample) {
            pts.push(raDecToVec(ra, dec));
        }
        drawSphericalPath(pts, projectEqDate, true);
    }

    // RA meridians (adaptive density when zoomed in)
    const cosCamDec = Math.max(0.12, Math.cos(camDec * DEG));
    const raHalfWindow = Math.min(180, (viewSpan / cosCamDec) + raStepDeg * 2);
    ctx.strokeStyle = redMode ? 'rgba(180, 40, 30, 0.2)' : 'rgba(167, 139, 250, 0.2)';
    for (let ra = 0; ra < 360; ra += raStepDeg) {
        if (raHalfWindow < 175 && Math.abs(wrap180(ra - camRa)) > raHalfWindow) continue;
        const pts = [];
        const dStart = Math.max(-85, Math.floor((camDec - viewSpan) / 5) * 5);
        const dEnd = Math.min(85, Math.ceil((camDec + viewSpan) / 5) * 5);
        const sampleStep = state.fov < 12 ? 1 : 5;
        for (let dec = dStart; dec <= dEnd; dec += sampleStep) {
            pts.push(raDecToVec(ra, dec));
        }
        drawSphericalPath(pts, projectEqDate, false);

        // Label RA along celestial equator (or near camera dec at deep zoom)
        const labelDec = Math.abs(camDec) < viewSpan ? 0 : Math.round(camDec / decStep) * decStep;
        const pEq = projectEqDate(...raDecToVec(ra, clamp(labelDec, -80, 80)));
        if (pEq && pEq[0] > 20 && pEq[0] < state.width - 20 && pEq[1] > 40 && pEq[1] < state.height - 90) {
            const totalMin = Math.round((ra / 15) * 60);
            const h = Math.floor(totalMin / 60) % 24;
            const mm = totalMin % 60;
            const raTxt = mm === 0 ? `${h}h` : `${h}h${String(mm).padStart(2, '0')}m`;
            ctx.fillStyle = redMode ? 'rgba(217, 68, 52, 0.65)' : 'rgba(196, 181, 253, 0.72)';
            ctx.font = '10px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(raTxt, pEq[0], pEq[1] - 4);
        }
    }

    // North & South Celestial Pole markers
    for (const [dec, label] of [[90, 'NCP'], [-90, 'SCP']]) {
        const p = projectEqDate(0, 0, dec > 0 ? 1 : -1);
        if (p && p[0] > 0 && p[0] < state.width && p[1] > 0 && p[1] < state.height) {
            ctx.strokeStyle = redMode ? '#e04e3d' : '#c4b5fd';
            ctx.beginPath();
            ctx.arc(p[0], p[1], 5, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = redMode ? '#e04e3d' : '#c4b5fd';
            ctx.font = '700 10px system-ui, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(label, p[0] + 8, p[1] + 3);
        }
    }
    ctx.restore();
}

// Draw Ecliptic line (orange dashed)
function drawEcliptic(jd, redMode) {
    const eps = obliquityDeg(jd);
    const pts = [];
    for (let lon = 0; lon < 360; lon += 5) {
        const { ra, dec } = eclipticToEquatorial(lon, 0, eps);
        pts.push(raDecToVec(ra, dec));
    }
    ctx.save();
    ctx.strokeStyle = redMode ? 'rgba(217, 64, 48, 0.45)' : 'rgba(251, 146, 60, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 5]);
    drawSphericalPath(pts, projectEqDate, true);
    ctx.setLineDash([]);
    ctx.restore();
}

// Draw Milky Way contour band
function drawMilkyWay(redMode) {
    if (!state.milkyWay.length) return;
    ctx.save();
    const fills = redMode
        ? ['rgba(120, 20, 16, 0.08)', 'rgba(150, 28, 22, 0.07)', 'rgba(180, 36, 28, 0.06)']
        : ['rgba(110, 155, 225, 0.065)', 'rgba(135, 178, 240, 0.065)', 'rgba(165, 200, 250, 0.06)'];
    const maxSeg = Math.max(Math.max(state.width, state.height) * 0.9, state.screenScale * 1.6);

    state.milkyWay.forEach((layer, idx) => {
        ctx.fillStyle = fills[idx] || fills[0];
        for (const ring of layer.polys) {
            const projected = [];
            let valid = true;
            for (const v of ring) {
                const p = projectJ2000(v[0], v[1], v[2]);
                if (!p) {
                    valid = false;
                    break;
                }
                projected.push(p);
            }
            if (!valid || projected.length < 3) continue;
            // Skip polygons that explode across stereographic edge
            let jump = false;
            for (let i = 0; i < projected.length; i++) {
                const a = projected[i];
                const b = projected[(i + 1) % projected.length];
                if (Math.hypot(a[0] - b[0], a[1] - b[1]) > maxSeg) {
                    jump = true;
                    break;
                }
            }
            if (jump) continue;

            ctx.beginPath();
            ctx.moveTo(projected[0][0], projected[0][1]);
            for (let i = 1; i < projected.length; i++) {
                ctx.lineTo(projected[i][0], projected[i][1]);
            }
            ctx.closePath();
            ctx.fill();
        }
    });
    ctx.restore();
}

// =====================================================================
// Constellation Artwork Overlay (Stellarium Modern / Western 3-Star Warped)
// =====================================================================
const constArt = {
    metaLoaded: false,
    metaLoading: false,
    items: [],
};

function createTintedArtCanvas(img, tintHex) {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, c.width, c.height);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = tintHex;
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-over';
    return c;
}

function buildArtMeshItem(raw) {
    const [a0, a1, a2] = raw.anchors;
    const p0 = raDecToVec(a0[2], a0[3]);
    const p1 = raDecToVec(a1[2], a1[3]);
    const p2 = raDecToVec(a2[2], a2[3]);

    const du1 = a1[0] - a0[0];
    const dv1 = a1[1] - a0[1];
    const du2 = a2[0] - a0[0];
    const dv2 = a2[1] - a0[1];
    const det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-6) return null;

    const ang = (u, v) => Math.acos(clamp(u[0] * v[0] + u[1] * v[1] + u[2] * v[2], -1, 1)) * RAD;
    const maxSpanDeg = Math.max(ang(p0, p1), ang(p1, p2), ang(p0, p2));

    // Precompute 3x3 spherical grid (4x4 = 16 vertices) for curved/large constellations
    const N = 3;
    const gridU = [];
    const gridV = [];
    const gridVec = [];
    for (let r = 0; r <= N; r++) {
        const v = (r / N) * raw.h;
        for (let col = 0; col <= N; col++) {
            const u = (col / N) * raw.w;
            const du = u - a0[0];
            const dv = v - a0[1];
            const al = (du * dv2 - du2 * dv) / det;
            const be = (du1 * dv - du * dv1) / det;
            const w0 = 1 - al - be;
            gridU.push(u);
            gridV.push(v);
            gridVec.push(vecNorm([
                w0 * p0[0] + al * p1[0] + be * p2[0],
                w0 * p0[1] + al * p1[1] + be * p2[1],
                w0 * p0[2] + al * p1[2] + be * p2[2],
            ]));
        }
    }

    // Center & bounding cos-radius for fast frustum culling
    const centerVec = gridVec[5]; // inner grid point near image center
    let minDot = 1;
    for (const gv of gridVec) {
        const d = centerVec[0] * gv[0] + centerVec[1] * gv[1] + centerVec[2] * gv[2];
        if (d < minDot) minDot = d;
    }

    return {
        code: raw.code,
        file: raw.file,
        w: raw.w,
        h: raw.h,
        u0: a0[0], v0: a0[1], p0,
        u1: a1[0], v1: a1[1], p1,
        u2: a2[0], v2: a2[1], p2,
        du1, dv1, du2, dv2, det,
        large: maxSpanDeg > 34,
        centerVec,
        boundSin: Math.sqrt(Math.max(0, 1 - minDot * minDot)),
        boundCos: minDot,
        gridN: N,
        gridU,
        gridV,
        gridVec,
        img: null,
        tintNormal: null,
        tintRed: null,
        loading: false,
        error: false,
    };
}

async function ensureConstellationArtMeta() {
    if (constArt.metaLoaded || constArt.metaLoading) return;
    constArt.metaLoading = true;
    try {
        const resp = await fetch('data/constellations/constellation-art.json');
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const list = await resp.json();
        constArt.items = list.map(buildArtMeshItem).filter(Boolean);
        constArt.metaLoaded = true;
    } catch (err) {
        console.error('Failed to load constellation art metadata:', err);
    } finally {
        constArt.metaLoading = false;
    }
}

function loadConstArtImage(art) {
    if (art.img || art.loading || art.error) return;
    art.loading = true;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
        art.img = img;
        art.tintNormal = createTintedArtCanvas(img, '#79b8f2');
        art.tintRed = createTintedArtCanvas(img, '#cc3022');
        art.loading = false;
    };
    img.onerror = () => {
        art.loading = false;
        art.error = true;
    };
    img.src = `assets/images/constellations/${art.file}`;
}

function drawTexturedTriangle(src, w, h, u0, v0, u1, v1, u2, v2, x0, y0, x1, y1, x2, y2, padPx) {
    const du1 = u1 - u0;
    const dv1 = v1 - v0;
    const du2 = u2 - u0;
    const dv2 = v2 - v0;
    const det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-6) return;

    const dx1 = x1 - x0;
    const dy1 = y1 - y0;
    const dx2 = x2 - x0;
    const dy2 = y2 - y0;

    // Skip degenerate or hugely stretched triangles
    const screenArea2 = Math.abs(dx1 * dy2 - dx2 * dy1);
    if (screenArea2 < 2 || screenArea2 > 1.8e7) return;

    const a = (dx1 * dv2 - dx2 * dv1) / det;
    const c = (du1 * dx2 - du2 * dx1) / det;
    const b = (dy1 * dv2 - dy2 * dv1) / det;
    const d = (du1 * dy2 - du2 * dy1) / det;
    const e = x0 - a * u0 - c * v0;
    const f = y0 - b * u0 - d * v0;

    ctx.save();
    if (padPx > 0) {
        const cx = (x0 + x1 + x2) / 3;
        const cy = (y0 + y1 + y2) / 3;
        const expand = (px, py) => {
            const vx = px - cx;
            const vy = py - cy;
            const len = Math.hypot(vx, vy) || 1;
            return [px + (vx / len) * padPx, py + (vy / len) * padPx];
        };
        const [ex0, ey0] = expand(x0, y0);
        const [ex1, ey1] = expand(x1, y1);
        const [ex2, ey2] = expand(x2, y2);
        ctx.beginPath();
        ctx.moveTo(ex0, ey0);
        ctx.lineTo(ex1, ey1);
        ctx.lineTo(ex2, ey2);
        ctx.closePath();
        ctx.clip();
    }
    ctx.transform(a, b, c, d, e, f);
    ctx.drawImage(src, 0, 0, w, h);
    ctx.restore();
}

function drawConstellationArt(redMode) {
    if (!constArt.metaLoaded) {
        ensureConstellationArtMeta();
        return;
    }

    const baseAlpha = clamp((Number(state.style.artOpacity ?? DEFAULT_STYLE.artOpacity)) / 100, 0.08, 0.9);
    const m = state.mJ2000ToCam;
    const S = state.screenScale;
    const hw = state.width * 0.5;
    const hh = state.height * 0.5;
    const W = state.width;
    const H = state.height;

    let selCode = state.selectedObject?.type === 'constellation' ? state.selectedObject.code : null;
    if (selCode === 'Pup' || selCode === 'Vel') selCode = 'Car';
    else if (selCode === 'Ser') selCode = 'Oph';

    // Half-diagonal view cone cos for quick spherical culling
    const viewHalfRad = Math.min(Math.PI * 0.85, Math.atan(Math.hypot(hw, hh) / (2 * S)) * 2 + 0.12);
    const viewCos = Math.cos(viewHalfRad);
    const viewSin = Math.sin(viewHalfRad);

    const projectVec = (v) => {
        const cz = m[6] * v[0] + m[7] * v[1] + m[8] * v[2];
        if (cz < -0.25) return null;
        const cx = m[0] * v[0] + m[1] * v[1] + m[2] * v[2];
        const cy = m[3] * v[0] + m[4] * v[1] + m[5] * v[2];
        const k = (2 / (1 + cz)) * S;
        return [hw + k * cx, hh - k * cy, cz];
    };

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    for (const art of constArt.items) {
        // Fast spherical cone cull: cos(view + bound) = viewCos*boundCos - viewSin*boundSin
        const cDot = m[6] * art.centerVec[0] + m[7] * art.centerVec[1] + m[8] * art.centerVec[2];
        const minVisibleDot = viewCos * art.boundCos - viewSin * art.boundSin;
        if (cDot < minVisibleDot - 0.08) continue;

        const p0 = projectVec(art.p0);
        const p1 = projectVec(art.p1);
        const p2 = projectVec(art.p2);
        const canSingleAffine = !art.large && p0 && p1 && p2 && p0[2] > -0.1 && p1[2] > -0.1 && p2[2] > -0.1;

        if (canSingleAffine) {
            const dx1 = p1[0] - p0[0];
            const dy1 = p1[1] - p0[1];
            const dx2 = p2[0] - p0[0];
            const dy2 = p2[1] - p0[1];
            const a = (dx1 * art.dv2 - dx2 * art.dv1) / art.det;
            const c = (art.du1 * dx2 - art.du2 * dx1) / art.det;
            const b = (dy1 * art.dv2 - dy2 * art.dv1) / art.det;
            const d = (art.du1 * dy2 - art.du2 * dy1) / art.det;
            const e = p0[0] - a * art.u0 - c * art.v0;
            const f = p0[1] - b * art.u0 - d * art.v0;

            // Check 4 transformed image corners against viewport
            const xA = e, yA = f;
            const xB = a * art.w + e, yB = b * art.w + f;
            const xC = a * art.w + c * art.h + e, yC = b * art.w + d * art.h + f;
            const xD = c * art.h + e, yD = d * art.h + f;
            const minX = Math.min(xA, xB, xC, xD);
            const maxX = Math.max(xA, xB, xC, xD);
            const minY = Math.min(yA, yB, yC, yD);
            const maxY = Math.max(yA, yB, yC, yD);
            if (maxX < 0 || minX > W || maxY < 0 || minY > H) continue;

            if (!art.img) {
                loadConstArtImage(art);
                continue;
            }
            const src = redMode ? art.tintRed : art.tintNormal;
            if (!src) continue;

            const isSel = selCode && art.code === selCode;
            ctx.globalAlpha = selCode
                ? (isSel ? Math.min(0.88, baseAlpha * 1.45) : baseAlpha * 0.55)
                : baseAlpha;

            ctx.save();
            ctx.transform(a, b, c, d, e, f);
            ctx.drawImage(src, 0, 0, art.w, art.h);
            ctx.restore();
            continue;
        }

        // Subdivided 3x3 spherical triangle mesh for huge constellations or horizon/back-edge straddlers
        const N = art.gridN;
        const stride = N + 1;
        const proj = new Array(art.gridVec.length);
        let anyOnScreen = false;
        for (let i = 0; i < art.gridVec.length; i++) {
            const pt = projectVec(art.gridVec[i]);
            proj[i] = pt;
            if (pt && pt[0] >= -80 && pt[0] <= W + 80 && pt[1] >= -80 && pt[1] <= H + 80) {
                anyOnScreen = true;
            }
        }
        if (!anyOnScreen) continue;

        if (!art.img) {
            loadConstArtImage(art);
            continue;
        }
        const src = redMode ? art.tintRed : art.tintNormal;
        if (!src) continue;

        const isSel = selCode && art.code === selCode;
        ctx.globalAlpha = selCode
            ? (isSel ? Math.min(0.88, baseAlpha * 1.45) : baseAlpha * 0.55)
            : baseAlpha;

        for (let r = 0; r < N; r++) {
            for (let col = 0; col < N; col++) {
                const i00 = r * stride + col;
                const i10 = i00 + 1;
                const i01 = i00 + stride;
                const i11 = i01 + 1;
                const q00 = proj[i00], q10 = proj[i10], q01 = proj[i01], q11 = proj[i11];

                if (q00 && q10 && q11) {
                    const mx0 = Math.min(q00[0], q10[0], q11[0]);
                    const mx1 = Math.max(q00[0], q10[0], q11[0]);
                    const my0 = Math.min(q00[1], q10[1], q11[1]);
                    const my1 = Math.max(q00[1], q10[1], q11[1]);
                    if (mx1 >= 0 && mx0 <= W && my1 >= 0 && my0 <= H) {
                        drawTexturedTriangle(
                            src, art.w, art.h,
                            art.gridU[i00], art.gridV[i00],
                            art.gridU[i10], art.gridV[i10],
                            art.gridU[i11], art.gridV[i11],
                            q00[0], q00[1], q10[0], q10[1], q11[0], q11[1],
                            0.55
                        );
                    }
                }
                if (q00 && q11 && q01) {
                    const mx0 = Math.min(q00[0], q11[0], q01[0]);
                    const mx1 = Math.max(q00[0], q11[0], q01[0]);
                    const my0 = Math.min(q00[1], q11[1], q01[1]);
                    const my1 = Math.max(q00[1], q11[1], q01[1]);
                    if (mx1 >= 0 && mx0 <= W && my1 >= 0 && my0 <= H) {
                        drawTexturedTriangle(
                            src, art.w, art.h,
                            art.gridU[i00], art.gridV[i00],
                            art.gridU[i11], art.gridV[i11],
                            art.gridU[i01], art.gridV[i01],
                            q00[0], q00[1], q11[0], q11[1], q01[0], q01[1],
                            0.55
                        );
                    }
                }
            }
        }
    }

    ctx.restore();
}

// Draw IAU Constellation Boundaries
function drawConstellationBounds(redMode) {
    ctx.save();
    ctx.strokeStyle = redMode ? 'rgba(160, 38, 28, 0.3)' : 'rgba(100, 116, 139, 0.32)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    for (const c of state.constellations) {
        for (const ring of c.boundsVec) {
            drawSphericalPath(ring, projectJ2000, true);
        }
    }
    ctx.setLineDash([]);
    ctx.restore();
}

// Draw Constellation Stick Figures
function drawConstellationLines(redMode, nowMs = performance.now()) {
    const selId = state.selectedObject?.type === 'constellation' ? state.selectedObject.id : null;
    const guideId = state.guideTarget?.type === 'constellation' ? state.guideTarget.id : null;
    const q = state.quiz;
    const qActive = q.active && Boolean(q.target);
    const qTargetId = qActive ? q.target.id : null;
    const qWrongId = (qActive && q.wrongId && nowMs < q.wrongUntilMs) ? q.wrongId : null;
    const masteredSet = q.active ? getSkyMasteredSet() : null;

    const st = state.style;
    const alpha = clamp(st.lineOpacity / 100, 0.1, 1);
    const normalStroke = redMode ? `rgba(205, 52, 38, ${alpha})` : hexToRgba(st.lineColor, alpha);
    const dimStroke = redMode ? `rgba(180, 42, 32, ${alpha * 0.35})` : hexToRgba(st.lineColor, alpha * 0.32);
    const hiStroke = redMode ? '#ff6a57' : '#e29f2d';
    const okStroke = redMode ? '#ff8b7a' : '#34d399';
    const masteredStroke = redMode ? 'rgba(255, 139, 122, 0.78)' : 'rgba(52, 211, 153, 0.78)';
    const errStroke = '#f87171';
    const baseWidth = clamp(Number(st.lineWidth) || 1.2, 0.5, 4);

    ctx.save();
    for (const c of state.constellations) {
        let stroke = normalStroke;
        let width = baseWidth;

        if (q.active) {
            const isMastered = masteredSet && masteredSet.has(c.id);
            if (qActive && c.id === qWrongId) {
                stroke = errStroke;
                width = Math.max(baseWidth + 1.4, 2.6);
            } else if (qActive && c.id === qTargetId && q.answered && !q.hadWrong && !q.usedHint) {
                stroke = okStroke;
                width = Math.max(baseWidth + 1.6, 2.8);
            } else if (qActive && c.id === qTargetId && (q.mode === 'name' || q.hintStep >= 2 || q.answered)) {
                stroke = hiStroke;
                width = Math.max(baseWidth + 1.6, 2.8);
            } else if (isMastered) {
                stroke = masteredStroke;
                width = Math.max(baseWidth + 0.8, 2.0);
            } else if (q.mode === 'name') {
                stroke = dimStroke;
                width = Math.max(0.7, baseWidth * 0.75);
            }
        } else if (c.id === selId || c.id === guideId) {
            stroke = hiStroke;
            width = Math.max(baseWidth + 1.5, 2.6);
        } else if (selId) {
            stroke = dimStroke;
            width = Math.max(0.6, baseWidth * 0.72);
        }

        // Subtle outer glow on the active/highlighted constellation
        if (!q.active && (c.id === selId || c.id === guideId)) {
            ctx.strokeStyle = redMode ? 'rgba(255, 106, 87, 0.28)' : 'rgba(226, 159, 45, 0.28)';
            ctx.lineWidth = width + 4;
            for (const poly of c.linesVec) {
                drawSphericalPath(poly, projectJ2000, false);
            }
        }

        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;

        for (const poly of c.linesVec) {
            drawSphericalPath(poly, projectJ2000, false);
        }
    }
    ctx.restore();
}

// Draw Quiz Highlight Ring & Reveal Labels
function drawQuizOverlay(redMode, nowMs, placedBoxes) {
    const q = state.quiz;
    if (!q.active || !q.target) return;

    const c = q.target;
    const p = projectJ2000(c.x, c.y, c.z);
    const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.006);

    ctx.save();
    // Subtle pulse around target vertices in Name Pattern (before answer) or Find Hint Step 2
    if (q.mode === 'name' && !q.answered) {
        ctx.strokeStyle = redMode ? 'rgba(255, 110, 90, 0.75)' : 'rgba(226, 159, 45, 0.75)';
        ctx.lineWidth = 1.4;
        for (const poly of c.linesVec) {
            for (const v of poly) {
                const vp = projectJ2000(v[0], v[1], v[2]);
                if (!vp || vp[0] < -20 || vp[0] > state.width + 20 || vp[1] < -20 || vp[1] > state.height + 20) continue;
                ctx.beginPath();
                ctx.arc(vp[0], vp[1], 5 + pulse * 2.5, 0, Math.PI * 2);
                ctx.stroke();
            }
        }
    } else if (q.mode === 'find' && !q.answered && q.hintStep >= 2 && p) {
        ctx.strokeStyle = redMode ? '#ff6a57' : '#e29f2d';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p[0], p[1], 22 + pulse * 10, 0, Math.PI * 2);
        ctx.stroke();
    }

    // Draw soft green labels on already-mastered constellations during Learn Mode
    const masteredSet = getSkyMasteredSet();
    if (masteredSet.size) {
        const mCol = redMode ? 'rgba(255, 145, 130, 0.85)' : 'rgba(110, 231, 183, 0.88)';
        for (const mc of state.constellations) {
            if (!masteredSet.has(mc.id) || (q.target && mc.id === q.target.id)) continue;
            const mp = projectJ2000(mc.x, mc.y, mc.z);
            if (!mp || mp[0] < -30 || mp[0] > state.width + 30 || mp[1] < -20 || mp[1] > state.height + 20) continue;
            drawNonOverlappingLabel(mc.name.toUpperCase(), mp[0], mp[1], '600 10px system-ui, sans-serif', mCol, 'center', placedBoxes, false);
        }
    }

    // Wrongly-tapped constellation label flash (so user learns what they clicked)
    if (q.wrongId && nowMs < q.wrongUntilMs) {
        const wrongCon = state.constellations.find((x) => x.id === q.wrongId);
        if (wrongCon) {
            const wp = projectJ2000(wrongCon.x, wrongCon.y, wrongCon.z);
            if (wp && wp[0] > -40 && wp[0] < state.width + 40 && wp[1] > -20 && wp[1] < state.height + 20) {
                const lbl = wrongCon.en && wrongCon.en.toLowerCase() !== wrongCon.name.toLowerCase()
                    ? `${wrongCon.name.toUpperCase()} (${wrongCon.en})`
                    : wrongCon.name.toUpperCase();
                drawNonOverlappingLabel(lbl, wp[0], wp[1], '700 12px system-ui, sans-serif', '#fca5a5', 'center', placedBoxes, true);
            }
        }
    }

    // Revealed target label after answering
    if (q.answered && p && p[0] > -40 && p[0] < state.width + 40 && p[1] > -20 && p[1] < state.height + 20) {
        const lbl = c.en && c.en.toLowerCase() !== c.name.toLowerCase()
            ? `${c.name.toUpperCase()} (${c.en})`
            : c.name.toUpperCase();
        drawNonOverlappingLabel(lbl, p[0], p[1], '700 13px system-ui, sans-serif', redMode ? '#ff8b7a' : '#34d399', 'center', placedBoxes, true);
    }
    ctx.restore();
}

// Draw Deep Sky Objects
function drawDSOs(redMode, placedBoxes) {
    ctx.save();
    const dsoColor = redMode ? '#e04e3d' : '#f472b6';
    const dsoLabelColor = redMode ? 'rgba(235, 87, 70, 0.85)' : 'rgba(249, 168, 212, 0.88)';

    for (const d of state.dsos) {
        const isSel = state.selectedObject?.type === 'dso' && state.selectedObject.id === d.id;
        // Hide faint DSOs when zoomed far out
        if (state.fov > 85 && d.mag > 4.5 && !isSel) continue;
        const p = projectJ2000(d.x, d.y, d.z);
        if (!p || p[0] < -20 || p[0] > state.width + 20 || p[1] < -20 || p[1] > state.height + 20) continue;

        const [x, y] = p;
        ctx.strokeStyle = isSel ? (redMode ? '#ff7c6b' : '#e29f2d') : dsoColor;
        ctx.lineWidth = isSel ? 1.8 : 1.1;

        if (d.kind === 'gal') {
            ctx.beginPath();
            ctx.ellipse(x, y, 6.5, 3.6, -0.45, 0, Math.PI * 2);
            ctx.stroke();
        } else if (d.kind === 'gc') {
            ctx.beginPath();
            ctx.arc(x, y, 5, 0, Math.PI * 2);
            ctx.moveTo(x - 5, y); ctx.lineTo(x + 5, y);
            ctx.moveTo(x, y - 5); ctx.lineTo(x, y + 5);
            ctx.stroke();
        } else if (d.kind === 'neb' || d.kind === 'pn' || d.kind === 'dn') {
            ctx.strokeRect(x - 4.5, y - 4.5, 9, 9);
        } else {
            ctx.setLineDash([2, 2]);
            ctx.beginPath();
            ctx.arc(x, y, 5, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
        }

        state.hitTargets.push({ x, y, r: 16, obj: d, priority: 2 });

        if (state.fov < 70 || d.mag < 3.5 || isSel) {
            const label = d.id === d.name ? d.name : `${d.id} ${d.name}`;
            drawNonOverlappingLabel(label, x + 8, y + 3, '10px system-ui, sans-serif', dsoLabelColor, 'left', placedBoxes);
        }
    }
    ctx.restore();
}

function drawSkyMarkers(list, redMode, placedBoxes, color, labelColor) {
    ctx.save();
    for (const obj of list) {
        if (!Number.isFinite(obj.x)) continue;
        const p = projectJ2000(obj.x, obj.y, obj.z);
        if (!p || p[0] < -20 || p[0] > state.width + 20 || p[1] < -20 || p[1] > state.height + 20) continue;
        const [x, y] = p;
        const isSel = state.selectedObject && state.selectedObject.type === obj.type && state.selectedObject.id === obj.id;
        ctx.strokeStyle = isSel ? (redMode ? '#ff7c6b' : '#e29f2d') : color;
        ctx.lineWidth = isSel ? 1.8 : 1.2;
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, y - 7);
        ctx.lineTo(x, y + 7);
        ctx.moveTo(x - 7, y);
        ctx.lineTo(x + 7, y);
        ctx.stroke();
        state.hitTargets.push({ x, y, r: 16, obj, priority: 1 });
        if (state.fov < 90 || isSel) {
            drawNonOverlappingLabel(obj.name, x + 8, y + 3, '10px system-ui, sans-serif', labelColor, 'left', placedBoxes);
        }
    }
    ctx.restore();
}

// Compute star display radius consistently for both star points and star label offsets
function getStarPointRadius(mag, starScale, showBg, inSelCon) {
    const zoomBoost = clamp((85 - state.fov) / 90, 0, 0.95);
    const minR = showBg ? 0.65 : 1.45;
    const baseR = clamp((5.4 - mag) * 0.58 + 0.65 + zoomBoost, minR, 4.9);
    return clamp(baseR * starScale * (inSelCon ? 1.15 : 1.0), 0.6, 8.0);
}

// Layer: Star Points (constellation stars & background field stars, separate from Star Labels)
function drawStarPoints(redMode) {
    const showMain = state.layers.stars || state.quiz.active;
    const showBg = state.layers.bgStars;
    if (!showMain && !showBg) return;

    const magLimit = state.quiz.active
        ? DEFAULT_STYLE.magLimit
        : clamp(Number(state.style.magLimit ?? DEFAULT_STYLE.magLimit), 0.0, 6.0);
    const starScale = clamp(Number(state.style.starScale) || 1.0, 0.6, 2.0);
    const m = state.mJ2000ToCam;
    const S = state.screenScale;
    const hw = state.width * 0.5;
    const hh = state.height * 0.5;
    const W = state.width;
    const H = state.height;

    const selConCode = (!state.quiz.active && state.selectedObject?.type === 'constellation')
        ? state.selectedObject.code
        : null;

    for (let i = 0; i < state.stars.length; i++) {
        const s = state.stars[i];
        if (s.inConstellation) {
            if (!showMain && !showBg) continue;
        } else {
            if (!showBg) continue;
        }

        const magFade = getStarMagFade(s.mag, magLimit);
        if (magFade <= 0.01) continue;

        const cz = m[6] * s.x + m[7] * s.y + m[8] * s.z;
        if (cz < -0.45) continue;
        const cx = m[0] * s.x + m[1] * s.y + m[2] * s.z;
        const cy = m[3] * s.x + m[4] * s.y + m[5] * s.z;
        const k = (2 / (1 + cz)) * S;
        const x = hw + k * cx;
        const y = hh - k * cy;
        if (x < -12 || x > W + 12 || y < -12 || y > H + 12) continue;

        const inSelCon = Boolean(selConCode && s.con === selConCode && s.inConstellation);
        const starAlpha = (selConCode ? (inSelCon ? 1.0 : 0.42) : 1.0) * magFade;
        const radius = getStarPointRadius(s.mag, starScale, showBg, inSelCon) * (0.72 + 0.28 * magFade);

        ctx.globalAlpha = starAlpha;

        if (s.mag < 1.35 || inSelCon) {
            const haloR = radius * (inSelCon ? 2.8 : 3.1);
            const grad = ctx.createRadialGradient(x, y, radius * 0.4, x, y, haloR);
            grad.addColorStop(0, inSelCon
                ? (redMode ? 'rgba(255, 110, 90, 0.42)' : 'rgba(226, 159, 45, 0.45)')
                : (redMode ? 'rgba(255, 80, 64, 0.35)' : 'rgba(255, 255, 255, 0.32)'));
            grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(x, y, haloR, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.fillStyle = redMode ? s.colorRed : s.colorNormal;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();

        if (magFade >= 0.14 && (s.name || s.inConstellation || s.mag <= 4.5 || state.fov < 20)) {
            const label = s.name
                || (s.bayer && s.con ? `${s.bayer} ${s.con}` : '')
                || (s.con ? `Star in ${s.con}` : `Star (${s.mag.toFixed(1)}m)`);
            const prio = s.name ? 3 : (s.inConstellation ? 3.4 : 4.2);
            state.hitTargets.push({ x, y, r: s.name || s.inConstellation ? 15 : 11, obj: { ...s, name: label, hasProperName: Boolean(s.name), type: 'star' }, priority: prio });
        }
    }
    ctx.globalAlpha = 1;

    // Draw any constellation stick vertex fainter than catalog mag 6.0 so no stick figure ends in empty space
    const fbFade = getStarMagFade(6.2, magLimit);
    if (showMain && fbFade > 0.05 && state.fallbackConstellationVertices.length) {
        ctx.globalAlpha = (selConCode ? 0.5 : 1) * fbFade;
        ctx.fillStyle = redMode ? '#e05040' : '#dbeafe';
        const r = clamp(1.5 * starScale, 1, 3.2);
        for (const v of state.fallbackConstellationVertices) {
            const p = projectJ2000(v[0], v[1], v[2]);
            if (!p || p[0] < -10 || p[0] > W + 10 || p[1] < -10 || p[1] > H + 10) continue;
            ctx.beginPath();
            ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }
}

// Layer: Star Labels (independent of Star Points & Bg Stars so labels work over Photos or alone)
function drawStarLabels(redMode, placedBoxes) {
    if (!state.layers.starLabels || state.quiz.active) return;

    const userMagLimit = clamp(Number(state.style.magLimit ?? DEFAULT_STYLE.magLimit), 0.0, 6.0);
    const labelMagLimit = state.fov > 90 ? 1.6
        : state.fov > 60 ? 2.3
            : state.fov > 38 ? 3.2
                : state.fov > 20 ? 4.2
                    : state.fov > 10 ? 5.0
                        : 6.5;
    const bayerMagLimit = state.fov < 6 ? 6.2 : state.fov < 14 ? 4.6 : -99;
    const starScale = clamp(Number(state.style.starScale) || 1.0, 0.6, 2.0);
    const showMain = state.layers.stars;
    const showBg = state.layers.bgStars;
    const m = state.mJ2000ToCam;
    const S = state.screenScale;
    const hw = state.width * 0.5;
    const hh = state.height * 0.5;
    const W = state.width;
    const H = state.height;

    const selConCode = state.selectedObject?.type === 'constellation'
        ? state.selectedObject.code
        : null;

    ctx.save();
    for (let i = 0; i < state.stars.length; i++) {
        const s = state.stars[i];
        let text = '';
        let isProper = false;
        if (s.name && s.mag <= labelMagLimit) {
            text = s.name;
            isProper = true;
        } else if (s.bayer && s.mag <= bayerMagLimit) {
            text = s.con ? `${s.bayer} ${s.con}` : s.bayer;
        } else {
            continue;
        }

        const magFade = getStarMagFade(s.mag, userMagLimit);
        if (magFade < 0.12) continue;

        const cz = m[6] * s.x + m[7] * s.y + m[8] * s.z;
        if (cz < -0.45) continue;
        const cx = m[0] * s.x + m[1] * s.y + m[2] * s.z;
        const cy = m[3] * s.x + m[4] * s.y + m[5] * s.z;
        const k = (2 / (1 + cz)) * S;
        const x = hw + k * cx;
        const y = hh - k * cy;
        if (x < -12 || x > W + 12 || y < -12 || y > H + 12) continue;

        const inSelCon = Boolean(selConCode && s.con === selConCode && s.inConstellation);
        const pointDrawn = s.inConstellation ? (showMain || showBg) : showBg;
        const offsetX = pointDrawn
            ? getStarPointRadius(s.mag, starScale, showBg, inSelCon) + 4
            : 5;

        // If star points are off, still allow clicking the star's label position to inspect it
        if (!pointDrawn) {
            const fullLabel = s.name || (s.bayer && s.con ? `${s.bayer} ${s.con}` : text);
            state.hitTargets.push({
                x,
                y,
                r: 15,
                obj: { ...s, name: fullLabel, hasProperName: Boolean(s.name), type: 'star' },
                priority: isProper ? 3 : 3.8,
            });
        }

        ctx.globalAlpha = (selConCode ? (inSelCon ? 1.0 : 0.42) : 1.0) * magFade;
        const font = isProper
            ? (s.mag < 1.0 ? '600 11px system-ui, sans-serif' : '10px system-ui, sans-serif')
            : '9.5px system-ui, sans-serif';
        const color = isProper
            ? (redMode ? 'rgba(255, 118, 102, 0.92)' : 'rgba(226, 232, 240, 0.92)')
            : (redMode ? 'rgba(225, 92, 78, 0.78)' : 'rgba(148, 197, 235, 0.82)');
        drawNonOverlappingLabel(text, x + offsetX, y + 3, font, color, 'left', placedBoxes);
    }
    ctx.restore();
}

// ============================================================================
// Solar System Photographic Cutouts & Real-Time 3D Phase / Orientation Engine
// ============================================================================
const SOLAR_SPRITE_IDS = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
const solarSprites = Object.create(null);

const PLANET_VISUALS = {
    mercury: { baseR: 5.5, glowRgb: '203, 213, 225', labelColor: '#d7e0ec', phaseCapable: true,  softAtmo: false },
    venus:   { baseR: 7.4, glowRgb: '254, 240, 195', labelColor: '#fef0c3', phaseCapable: true,  softAtmo: true  },
    mars:    { baseR: 6.4, glowRgb: '251, 146, 86',  labelColor: '#fdba8c', phaseCapable: true,  softAtmo: false },
    jupiter: { baseR: 7.8, glowRgb: '248, 216, 152', labelColor: '#fde6b2', phaseCapable: false, softAtmo: false },
    saturn:  { baseR: 6.3, glowRgb: '242, 206, 128', labelColor: '#f8df9d', phaseCapable: false, softAtmo: false, isRinged: true },
    uranus:  { baseR: 5.4, glowRgb: '140, 228, 245', labelColor: '#9cecf8', phaseCapable: false, softAtmo: false, iceGiant: true },
    neptune: { baseR: 5.4, glowRgb: '96, 156, 255',  labelColor: '#93c5fd', phaseCapable: false, softAtmo: false, iceGiant: true },
};

// Fixed J2000 spin pole of Saturn (RA 40.59 deg, Dec +83.54 deg) for true ring tilt
const SATURN_POLE_VEC = raDecToVec(40.59, 83.54);
const NCP_VEC = [0, 0, 1];

function initSolarSprites() {
    for (const id of SOLAR_SPRITE_IDS) {
        const entry = {
            img: new Image(),
            loaded: false,
            // Cached source pixel buffer for phase-lit bodies (Moon, Venus, Mercury, Mars)
            srcCanvas: null,
            srcData: null,
            srcSize: id === 'moon' ? 320 : 128,
            // Cached rendered phase output
            phaseCanvas: null,
            phaseKey: '',
            // Cached Night-Vision red tinted sprite (for non-phase planets)
            redCanvas: null,
        };
        entry.img.decoding = 'async';
        entry.img.onload = () => {
            entry.loaded = true;
            if (id === 'moon' || PLANET_VISUALS[id]?.phaseCapable) {
                const sz = entry.srcSize;
                const sc = document.createElement('canvas');
                sc.width = sz;
                sc.height = sz;
                const sctx = sc.getContext('2d', { willReadFrequently: true });
                sctx.drawImage(entry.img, 0, 0, sz, sz);
                entry.srcCanvas = sc;
                entry.srcData = sctx.getImageData(0, 0, sz, sz).data;
                entry.phaseCanvas = document.createElement('canvas');
                entry.phaseCanvas.width = sz;
                entry.phaseCanvas.height = sz;
                entry.phaseKey = '';
            }
        };
        entry.img.src = `assets/images/solar-system/${id}.png`;
        solarSprites[id] = entry;
    }
}
initSolarSprites();

function getRedTintedSprite(entry) {
    if (!entry.loaded) return null;
    if (entry.redCanvas) return entry.redCanvas;
    const w = entry.img.naturalWidth || 256;
    const h = entry.img.naturalHeight || 256;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const cctx = c.getContext('2d');
    cctx.drawImage(entry.img, 0, 0, w, h);
    const idata = cctx.getImageData(0, 0, w, h);
    const d = idata.data;
    for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        d[i] = Math.min(255, Math.round(lum * 1.05));
        d[i + 1] = Math.round(lum * 0.24);
        d[i + 2] = Math.round(lum * 0.19);
    }
    cctx.putImageData(idata, 0, 0);
    entry.redCanvas = c;
    return c;
}

/**
 * Project a tiny spherical tangent step from bodyVec toward targetVec to obtain
 * the exact screen-space direction angle (radians, canvas coords) at (x, y).
 */
function projectSkyTangentAngle(bodyVec, targetVec, x, y) {
    const dot = bodyVec[0] * targetVec[0] + bodyVec[1] * targetVec[1] + bodyVec[2] * targetVec[2];
    let tx = targetVec[0] - dot * bodyVec[0];
    let ty = targetVec[1] - dot * bodyVec[1];
    let tz = targetVec[2] - dot * bodyVec[2];
    const len = Math.hypot(tx, ty, tz);
    if (len < 1e-4) return null;
    tx /= len;
    ty /= len;
    tz /= len;
    const step = 0.003; // ~0.17 deg tangent step
    const p2 = projectEqDate(bodyVec[0] + tx * step, bodyVec[1] + ty * step, bodyVec[2] + tz * step);
    if (!p2) return null;
    const dx = p2[0] - x;
    const dy = p2[1] - y;
    if (dx * dx + dy * dy < 1e-6) return null;
    return Math.atan2(dy, dx);
}

/**
 * Render physically accurate 3D spherical illumination onto a real NASA cutout
 * (used for the Moon with Lommel-Seeliger + terminator crater micro-relief + earthshine,
 * and for Mercury / Venus / Mars live phases).
 */
function getPhasedBodyCanvas(id, phaseAngleRad, localSunAngle, illumination, redMode) {
    const entry = solarSprites[id];
    if (!entry || !entry.loaded || !entry.srcData || !entry.phaseCanvas) return null;

    const isMoon = id === 'moon';
    const softAtmo = Boolean(PLANET_VISUALS[id]?.softAtmo);
    // Quantize cache key to ~0.4 deg so panning/zooming/gyro stays 100% cached at 60fps
    const qPhase = Math.round(phaseAngleRad * 140);
    const qSun = Math.round(localSunAngle * 140);
    const key = `${qPhase}_${qSun}_${redMode ? 1 : 0}`;
    if (entry.phaseKey === key) return entry.phaseCanvas;

    const sz = entry.srcSize;
    const half = sz * 0.5;
    const diskR = sz * 0.48; // Matches 96% disk diameter in our cutouts
    const invR = 1 / diskR;

    const sx = Math.sin(phaseAngleRad) * Math.cos(localSunAngle);
    const sy = Math.sin(phaseAngleRad) * Math.sin(localSunAngle);
    const szDir = Math.cos(phaseAngleRad);

    // 1-pixel step toward the Sun inside local image coords for grazing crater relief
    const reliefDx = Math.round(Math.cos(localSunAngle));
    const reliefDy = Math.round(Math.sin(localSunAngle));
    const useRelief = isMoon && phaseAngleRad > 0.12 && phaseAngleRad < Math.PI - 0.08;

    const src = entry.srcData;
    const pctx = entry.phaseCanvas.getContext('2d');
    const outImg = pctx.createImageData(sz, sz);
    const dst = outImg.data;

    // Earthshine: faint slate-blue reflected Earthlight visible on dark side of Moon
    const moonEarthshine = isMoon ? (0.048 + 0.052 * (1 - illumination)) : 0.035;
    const termLow = softAtmo ? -0.10 : -0.04;
    const termSpan = softAtmo ? 0.24 : 0.11;
    const invTermSpan = 1 / termSpan;

    for (let py = 0; py < sz; py++) {
        const ny = (py - half + 0.5) * invR;
        const ny2 = ny * ny;
        const rowOff = py * sz;
        for (let px = 0; px < sz; px++) {
            const idx = (rowOff + px) << 2;
            const alpha = src[idx + 3];
            if (alpha === 0) continue;

            const nx = (px - half + 0.5) * invR;
            const r2 = nx * nx + ny2;
            const nz = r2 < 1 ? Math.sqrt(1 - r2) : 0;

            const mu0 = nx * sx + ny * sy + nz * szDir;
            const mu = nz;

            let r = src[idx];
            let g = src[idx + 1];
            let b = src[idx + 2];

            let light;
            let darkBlend = 0;
            if (mu0 <= termLow) {
                light = moonEarthshine * (0.72 + 0.28 * mu);
                darkBlend = 1;
            } else {
                const t = clamp((mu0 - termLow) * invTermSpan, 0, 1);
                const smoothT = t * t * (3 - 2 * t);
                const posMu0 = Math.max(0.001, mu0);
                let lit;
                if (softAtmo) {
                    // Venus thick sulfuric cloud scattering (soft limb wrap)
                    lit = clamp(0.28 + 0.84 * Math.pow(posMu0, 0.55) * (0.82 + 0.18 * mu), 0, 1.08);
                } else {
                    // Lommel-Seeliger rocky regolith backscatter (real lunar/Mercurian photometry)
                    const ls = (posMu0 / (posMu0 + mu * 0.52)) * 1.20;
                    lit = clamp(ls * (0.64 + 0.36 * Math.pow(posMu0, 0.34)), 0, 1.14);
                }

                // Subtle grazing-angle crater micro-relief right along the lunar terminator
                if (useRelief && mu0 < 0.45) {
                    const nPx = px + reliefDx;
                    const nPy = py + reliefDy;
                    if (nPx >= 0 && nPx < sz && nPy >= 0 && nPy < sz) {
                        const nIdx = ((nPy * sz) + nPx) << 2;
                        if (src[nIdx + 3] > 200) {
                            const lumHere = (r + g + b) * 0.001307; // / (3*255)
                            const lumSun = (src[nIdx] + src[nIdx + 1] + src[nIdx + 2]) * 0.001307;
                            const termWeight = Math.exp(-((mu0 - 0.08) * (mu0 - 0.08)) / 0.045);
                            lit = clamp(lit + (lumHere - lumSun) * 0.85 * termWeight, 0.02, 1.22);
                        }
                    }
                }

                const es = moonEarthshine * (0.72 + 0.28 * mu);
                light = es + (lit - es) * smoothT;
                darkBlend = 1 - smoothT;
            }

            if (redMode) {
                const lum = (0.299 * r + 0.587 * g + 0.114 * b) * light;
                dst[idx] = Math.min(255, Math.round(lum * 1.06));
                dst[idx + 1] = Math.round(lum * 0.22);
                dst[idx + 2] = Math.round(lum * 0.17);
            } else if (isMoon && darkBlend > 0.02) {
                // Cool slate-blue Earthshine tint on unlit lunar hemisphere
                const esR = r * light * (1 - darkBlend * 0.22);
                const esG = g * light * (1 - darkBlend * 0.06);
                const esB = b * light * (1 + darkBlend * 0.34);
                dst[idx] = Math.min(255, Math.round(esR));
                dst[idx + 1] = Math.min(255, Math.round(esG));
                dst[idx + 2] = Math.min(255, Math.round(esB));
            } else {
                dst[idx] = Math.min(255, Math.round(r * light));
                dst[idx + 1] = Math.min(255, Math.round(g * light));
                dst[idx + 2] = Math.min(255, Math.round(b * light));
            }
            dst[idx + 3] = alpha;
        }
    }

    pctx.putImageData(outImg, 0, 0);
    entry.phaseKey = key;
    return entry.phaseCanvas;
}

// Subtle 4-point observatory diffraction glints for bright planets at wide FOV
function drawPlanetGlints(x, y, armLen, rgbaCore, rgbaFade) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.9;
    const dirs = [
        [1, 0], [-1, 0], [0, 1], [0, -1],
    ];
    for (const [dx, dy] of dirs) {
        const grad = ctx.createLinearGradient(x, y, x + dx * armLen, y + dy * armLen);
        grad.addColorStop(0, rgbaCore);
        grad.addColorStop(1, rgbaFade);
        ctx.strokeStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x + dx * 2, y + dy * 2);
        ctx.lineTo(x + dx * armLen, y + dy * armLen);
        ctx.stroke();
    }
    ctx.restore();
}

// Draw Sun, Moon (real NASA LRO cutout + continuous 3D phase + true sky orientation + distance size), and Planets
function drawSolarSystem(redMode, placedBoxes) {
    ctx.save();
    const sunBody = state.solarSystem[0];
    const sunVec = sunBody ? raDecToVec(sunBody.ra, sunBody.dec) : null;
    const maxDiskR = Math.min(state.width, state.height) * 0.42;
    const wideWeight = clamp((state.fov - 10) / 38, 0, 1);
    const isMobileW = state.width < 520;

    for (const body of state.solarSystem) {
        const vec = raDecToVec(body.ra, body.dec);
        const p = projectEqDate(vec[0], vec[1], vec[2]);
        if (!p || p[0] < -60 || p[0] > state.width + 60 || p[1] < -60 || p[1] > state.height + 60) continue;

        const [x, y] = p;
        let displayR = body.radius;
        let labelOffsetExtra = 0;

        if (body.id === 'sun') {
            // Distance-aware true angular radius (Earth perihelion vs aphelion ~3.3% swing)
            const sunSizeRatio = 1 / (body.distAU || 1);
            const trueSunR = (body.angularRadiusDeg || 0.2666) * DEG * state.screenScale;
            const minSunR = (isMobileW ? 11 : 12.5) * sunSizeRatio;
            displayR = clamp(Math.max(minSunR, trueSunR), 9, maxDiskR);

            // Soft multi-layer warm solar corona behind the burning SDO cutout
            const haloR = Math.max(28, displayR * (2.15 + wideWeight * 0.75));
            const grad = ctx.createRadialGradient(x, y, displayR * 0.55, x, y, haloR);
            grad.addColorStop(0, redMode ? 'rgba(255, 92, 70, 0.75)' : 'rgba(255, 168, 52, 0.68)');
            grad.addColorStop(0.38, redMode ? 'rgba(215, 52, 36, 0.34)' : 'rgba(249, 115, 22, 0.34)');
            grad.addColorStop(0.72, redMode ? 'rgba(165, 32, 22, 0.12)' : 'rgba(234, 88, 12, 0.12)');
            grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(x, y, haloR, 0, Math.PI * 2);
            ctx.fill();

            if (wideWeight > 0.12) {
                drawPlanetGlints(
                    x,
                    y,
                    Math.max(20, displayR * 2.4),
                    redMode
                        ? `rgba(255, 118, 102, ${(0.46 * wideWeight).toFixed(2)})`
                        : `rgba(253, 186, 116, ${(0.52 * wideWeight).toFixed(2)})`,
                    'rgba(0, 0, 0, 0)'
                );
            }

            const sunEntry = solarSprites.sun;
            if (sunEntry?.loaded) {
                // Orient solar north naturally with the live sky's ecliptic north pole
                const nepVec = raDecToVec(270, 66.56);
                const sunNorth = projectSkyTangentAngle(vec, nepVec, x, y)
                    ?? projectSkyTangentAngle(vec, NCP_VEC, x, y)
                    ?? (-Math.PI / 2);
                const sunRot = sunNorth + Math.PI / 2;
                const drawD = (displayR * 2) / 0.84; // Photosphere fills 84%, outer 16% holds real solar prominences
                const sprite = redMode ? (getRedTintedSprite(sunEntry) || sunEntry.img) : sunEntry.img;
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(sunRot);
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(sprite, -drawD * 0.5, -drawD * 0.5, drawD, drawD);
                ctx.restore();
            } else {
                const diskGrad = ctx.createRadialGradient(x - displayR * 0.2, y - displayR * 0.2, displayR * 0.1, x, y, displayR);
                diskGrad.addColorStop(0, redMode ? '#ff9988' : '#fffef0');
                diskGrad.addColorStop(0.78, redMode ? '#ff6a57' : '#fb923c');
                diskGrad.addColorStop(1, redMode ? '#d93829' : '#ea580c');
                ctx.fillStyle = diskGrad;
                ctx.beginPath();
                ctx.arc(x, y, displayR, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (body.id === 'moon') {
            // Distance-aware angular size (perigee Supermoon ~14% larger than apogee Micromoon)
            const sizeRatio = body.sizeRatio || 1;
            const trueMoonR = (body.angularRadiusDeg || 0.259) * DEG * state.screenScale;
            const minMoonR = (isMobileW ? 9.5 : 11) * sizeRatio;
            const r = clamp(Math.max(minMoonR, trueMoonR), 8, maxDiskR);
            displayR = r;

            // Exact real-sky orientation:
            // 1. Lunar spin axis is within 1.5 deg of North Ecliptic Pole (RA 270 deg, Dec 90 - eps)
            const nepVec = raDecToVec(270, 90 - (body.epsDeg || 23.439));
            const northAngle = projectSkyTangentAngle(vec, nepVec, x, y)
                ?? projectSkyTangentAngle(vec, NCP_VEC, x, y)
                ?? (-Math.PI / 2);
            const imgRot = northAngle + Math.PI / 2;

            // 2. Exact direction from Moon center toward the Sun on screen
            const sunScreenAngle = sunVec ? projectSkyTangentAngle(vec, sunVec, x, y) : null;
            const localSunAngle = sunScreenAngle !== null
                ? (sunScreenAngle - imgRot)
                : (body.waxing ? 0 : Math.PI);

            // Soft moonlight atmospheric halo scaled by live illumination fullness
            if (body.illumination > 0.06) {
                const glowAlpha = clamp(0.12 + body.illumination * 0.34, 0, 0.46);
                const haloR = r * (1.85 + body.illumination * 0.95);
                const halo = ctx.createRadialGradient(x, y, r * 0.75, x, y, haloR);
                halo.addColorStop(0, redMode
                    ? `rgba(240, 82, 66, ${glowAlpha.toFixed(2)})`
                    : `rgba(218, 232, 252, ${glowAlpha.toFixed(2)})`);
                halo.addColorStop(0.55, redMode
                    ? `rgba(180, 46, 36, ${(glowAlpha * 0.32).toFixed(2)})`
                    : `rgba(148, 184, 230, ${(glowAlpha * 0.3).toFixed(2)})`);
                halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
                ctx.fillStyle = halo;
                ctx.beginPath();
                ctx.arc(x, y, haloR, 0, Math.PI * 2);
                ctx.fill();
            }

            const moonCanvas = getPhasedBodyCanvas(
                'moon',
                body.phaseAngleRad ?? ((1 - body.illumination) * Math.PI),
                localSunAngle,
                body.illumination,
                redMode
            );

            if (moonCanvas) {
                const drawD = (r * 2) / 0.96; // Cutout disk fills 96% of square canvas
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(imgRot);
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(moonCanvas, -drawD * 0.5, -drawD * 0.5, drawD, drawD);
                ctx.restore();
            } else {
                // Clean vector fallback before PNG finishes loading
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(sunScreenAngle !== null ? sunScreenAngle : (body.waxing ? 0 : Math.PI));
                ctx.fillStyle = redMode ? '#2b0907' : '#162032';
                ctx.beginPath();
                ctx.arc(0, 0, r, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = redMode ? '#f05a48' : '#e8eef7';
                ctx.beginPath();
                ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
                const termX = Math.cos(body.phaseAngleRad ?? 0) * r;
                ctx.ellipse(0, 0, Math.abs(termX), r, 0, Math.PI / 2, -Math.PI / 2, body.illumination > 0.5);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
            }

            // Ultra-subtle rim on very thin crescent / New Moon so the dark disk stays legible
            if (body.illumination < 0.35) {
                const rimAlpha = clamp((0.35 - body.illumination) * 0.85, 0.06, 0.3);
                ctx.strokeStyle = redMode
                    ? `rgba(217, 56, 41, ${rimAlpha.toFixed(2)})`
                    : `rgba(148, 178, 220, ${rimAlpha.toFixed(2)})`;
                ctx.lineWidth = 0.85;
                ctx.beginPath();
                ctx.arc(x, y, r + 0.3, 0, Math.PI * 2);
                ctx.stroke();
            }
        } else {
            // Creative Photographic Planet Points (Mercury..Neptune)
            const vis = PLANET_VISUALS[body.id] || { baseR: 5.5, glowRgb: '226, 232, 240', labelColor: '#fde68a' };
            // Brightness boost (e.g., Mars swells slightly near opposition, Venus/Jupiter stand out)
            const magBoost = clamp((1.5 - (body.mag ?? 1)) * 0.22, -0.35, 1.05);
            const baseR = (vis.baseR + magBoost) * (isMobileW ? 0.92 : 1.0);
            const zoomScale = state.fov < 45 ? Math.pow(45 / state.fov, 0.56) : 1;
            const trueR = (body.angularRadiusDeg || 0) * DEG * state.screenScale;
            const r = clamp(Math.max(baseR * zoomScale, trueR), baseR, maxDiskR * 0.65);
            displayR = r;

            // 1. Magnitude-driven soft planetary atmospheric aura
            const auraStrength = clamp(0.42 - (body.mag ?? 1) * 0.038, 0.16, 0.56);
            const auraR = r * (vis.isRinged ? 3.1 : 2.55);
            const aura = ctx.createRadialGradient(x, y, r * 0.45, x, y, auraR);
            const rgbStr = redMode ? '240, 82, 66' : vis.glowRgb;
            aura.addColorStop(0, `rgba(${rgbStr}, ${auraStrength.toFixed(2)})`);
            aura.addColorStop(0.55, `rgba(${rgbStr}, ${(auraStrength * 0.26).toFixed(2)})`);
            aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = aura;
            ctx.beginPath();
            ctx.arc(x, y, auraR, 0, Math.PI * 2);
            ctx.fill();

            // 2. Delicate 4-point observatory diffraction glints on bright naked-eye planets (wide FOV)
            if (wideWeight > 0.08 && (body.mag ?? 5) < 2.2) {
                const brightFactor = clamp((2.4 - body.mag) / 6.5, 0.2, 1.0);
                const armLen = r * (1.85 + brightFactor * 1.65);
                const glintAlpha = (0.24 + brightFactor * 0.42) * wideWeight;
                drawPlanetGlints(
                    x,
                    y,
                    armLen,
                    `rgba(${rgbStr}, ${glintAlpha.toFixed(2)})`,
                    `rgba(${rgbStr}, 0)`
                );
            }

            // 3. Real sky orientation for planet globe & rings
            const northAngle = projectSkyTangentAngle(vec, NCP_VEC, x, y) ?? (-Math.PI / 2);
            const imgRot = northAngle + Math.PI / 2;
            const entry = solarSprites[body.id];

            if (vis.isRinged && entry?.loaded) {
                // Saturn: align spin pole to Saturn's true J2000 pole (rings in saturn.png sit at -25 deg)
                const satPoleAngle = projectSkyTangentAngle(vec, SATURN_POLE_VEC, x, y) ?? northAngle;
                const satRot = satPoleAngle + Math.PI / 2 + 0.436;
                const drawW = r * 4.75;
                const drawH = drawW * (256 / 448);
                const sprite = redMode ? (getRedTintedSprite(entry) || entry.img) : entry.img;
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(satRot);
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(sprite, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
                ctx.restore();
                labelOffsetExtra = r * 1.25;
            } else if (entry?.loaded) {
                // Use live 3D spherical phase cutout for Mercury, Venus, and gibbous Mars!
                let sprite = null;
                if (vis.phaseCapable && (body.phaseAngleDeg || 0) > 10) {
                    const sunScreenAngle = sunVec ? projectSkyTangentAngle(vec, sunVec, x, y) : null;
                    const localSunAngle = sunScreenAngle !== null ? (sunScreenAngle - imgRot) : 0;
                    sprite = getPhasedBodyCanvas(body.id, body.phaseAngleRad, localSunAngle, body.illumination, redMode);
                }
                if (!sprite) {
                    sprite = redMode ? (getRedTintedSprite(entry) || entry.img) : entry.img;
                }
                const drawD = (r * 2) / 0.96;
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(imgRot);
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(sprite, -drawD * 0.5, -drawD * 0.5, drawD, drawD);

                // Uranus delicate tilted ring hairline (iconic 98 deg axial tilt)
                if (body.id === 'uranus') {
                    ctx.strokeStyle = redMode ? 'rgba(255, 118, 102, 0.34)' : 'rgba(165, 243, 252, 0.38)';
                    ctx.lineWidth = Math.max(0.75, r * 0.06);
                    ctx.beginPath();
                    ctx.ellipse(0, 0, r * 1.65, r * 0.36, 1.38, 0, Math.PI * 2);
                    ctx.stroke();
                }
                ctx.restore();
            } else {
                // Clean fallback while image loads
                ctx.fillStyle = redMode ? '#ff6a57' : body.color;
                ctx.beginPath();
                ctx.arc(x, y, r, 0, Math.PI * 2);
                ctx.fill();
            }

            // 4. Delicate broken orbital arcs for faint ice giants (Uranus & Neptune) at wide FOV
            if (vis.iceGiant && wideWeight > 0.1) {
                const arcR = r + 4.2;
                ctx.strokeStyle = `rgba(${rgbStr}, ${(0.42 * wideWeight).toFixed(2)})`;
                ctx.lineWidth = 0.85;
                for (let k = 0; k < 4; k++) {
                    const a0 = k * (Math.PI / 2) + 0.52;
                    ctx.beginPath();
                    ctx.arc(x, y, arcR, a0, a0 + 0.52);
                    ctx.stroke();
                }
            }
        }

        body._displayR = displayR + labelOffsetExtra * 0.55;
        state.hitTargets.push({ x, y, r: Math.max(20, displayR + labelOffsetExtra * 0.4 + 6), obj: body, priority: 1 });

        const moonPct = Math.round((body.illumination || 0) * 100);
        const label = body.id === 'moon'
            ? (body.distanceNote === 'Supermoon' ? `Supermoon · ${moonPct}%` : `Moon · ${moonPct}%`)
            : body.name;
        const lblColor = redMode
            ? '#ff7c6b'
            : (body.id === 'moon'
                ? '#e8f0fa'
                : (body.id === 'sun' ? '#fbbf24' : (PLANET_VISUALS[body.id]?.labelColor || '#fde68a')));
        drawNonOverlappingLabel(label, x + displayR + labelOffsetExtra + 7, y + 3.5, '700 11px system-ui, sans-serif', lblColor, 'left', placedBoxes);
    }
    ctx.restore();
}

// Draw Constellation Labels
function drawConstellationLabels(redMode, placedBoxes) {
    const selId = state.selectedObject?.type === 'constellation' ? state.selectedObject.id : null;
    const guideId = state.guideTarget?.type === 'constellation' ? state.guideTarget.id : null;
    const st = state.style;
    const basePx = clamp(Number(st.labelSize) || 11, 9, 18);
    const labelNormal = redMode ? 'rgba(225, 78, 62, 0.88)' : hexToRgba(st.labelColor, 0.92);
    const labelDim = redMode ? 'rgba(180, 52, 40, 0.28)' : hexToRgba(st.labelColor, 0.28);
    const labelHi = redMode ? '#ff8b7a' : '#ffd37a';

    ctx.save();
    const skipQuizTargetId = (state.quiz.active && state.quiz.answered && state.quiz.target) ? state.quiz.target.id : null;
    for (const c of state.constellations) {
        if (c.id === skipQuizTargetId) continue;
        const p = projectJ2000(c.x, c.y, c.z);
        if (!p || p[0] < -30 || p[0] > state.width + 30 || p[1] < -20 || p[1] > state.height + 20) continue;

        const [x, y] = p;
        state.hitTargets.push({ x, y, r: 34, obj: c, priority: 3.6 });

        const isSel = c.id === selId || c.id === guideId;
        const size = isSel ? basePx + 2 : (c.rank === 1 ? basePx : Math.max(9, basePx - 1));
        const font = `${isSel ? 700 : (c.rank === 1 ? 600 : 500)} ${size}px system-ui, sans-serif`;
        const color = isSel ? labelHi : (selId ? labelDim : labelNormal);

        let text = c.name.toUpperCase();
        if (st.labelFormat === 'code') {
            text = c.code.toUpperCase();
        } else if (st.labelFormat === 'meaning' && c.en && c.en.toLowerCase() !== c.name.toLowerCase()) {
            text = `${c.name.toUpperCase()} (${c.en})`;
        }

        drawNonOverlappingLabel(text, x, y, font, color, 'center', placedBoxes, isSel);
    }
    ctx.restore();
}

// Simple bounding-box collision avoidance for clean labels
function drawNonOverlappingLabel(text, x, y, font, color, align, placedBoxes, force = false) {
    ctx.font = font;
    const w = ctx.measureText(text).width + 6;
    const h = 13;
    const left = align === 'center' ? x - w * 0.5 : x;
    const top = y - h * 0.7;
    const box = [left, top, left + w, top + h];

    if (!force) {
        for (let i = 0; i < placedBoxes.length; i++) {
            const b = placedBoxes[i];
            if (box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]) {
                return;
            }
        }
    }
    placedBoxes.push(box);

    ctx.textAlign = align;
    ctx.fillStyle = 'rgba(4, 10, 20, 0.65)';
    ctx.fillText(text, x + 1, y + 1);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
}

// Draw center aim crosshair (subtle in manual, clearer in gyro or Camera/Find mode)
function drawCenterReticle(redMode) {
    const cx = state.width * 0.5;
    const cy = state.height * 0.5;
    const arMode = state.findMode.active || state.camera.active;
    ctx.save();
    ctx.strokeStyle = (state.gyroActive || arMode)
        ? (redMode ? 'rgba(255, 95, 75, 0.72)' : 'rgba(226, 159, 45, 0.72)')
        : (redMode ? 'rgba(217, 56, 41, 0.25)' : 'rgba(148, 163, 184, 0.25)');
    ctx.lineWidth = (state.gyroActive || arMode) ? 1.4 : 1;
    const r = arMode ? 20 : (state.gyroActive ? 12 : 8);
    ctx.beginPath();
    ctx.moveTo(cx - r - 6, cy); ctx.lineTo(cx - r + 4, cy);
    ctx.moveTo(cx + r - 4, cy); ctx.lineTo(cx + r + 6, cy);
    ctx.moveTo(cx, cy - r - 6); ctx.lineTo(cx, cy - r + 4);
    ctx.moveTo(cx, cy + r - 4); ctx.lineTo(cx, cy + r + 6);
    ctx.stroke();
    if (arMode) {
        ctx.strokeStyle = redMode ? 'rgba(255, 95, 75, 0.35)' : 'rgba(226, 159, 45, 0.32)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.restore();
}

// Draw target guide ring, steering cue, confirmation pulse, or off-screen edge arrow
function drawTargetGuide(redMode, nowMs) {
    if (!state.guideTarget) return;
    const obj = state.guideTarget;
    const isSolar = obj.type === 'solar' || obj.type === 'moon' || obj.type === 'planet';
    const vec = isSolar ? raDecToVec(obj.ra, obj.dec) : [obj.x, obj.y, obj.z];
    const m = isSolar ? state.mEqDateToCam : state.mJ2000ToCam;

    const cx = m[0] * vec[0] + m[1] * vec[1] + m[2] * vec[2];
    const cy = m[3] * vec[0] + m[4] * vec[1] + m[5] * vec[2];
    const cz = m[6] * vec[0] + m[7] * vec[1] + m[8] * vec[2];
    const angDistDeg = Math.acos(clamp(cz, -1, 1)) * RAD;

    const p = projectCam(cx, cy, cz);
    const pad = 42;
    const onScreen = p && p[0] > pad && p[0] < state.width - pad && p[1] > pad + 35 && p[1] < state.height - pad - 95;
    const isAligned = angDistDeg <= 4.5;
    const isConfirmed = state.findMode.active && state.findMode.confirmed;
    const col = (isAligned || isConfirmed)
        ? (redMode ? '#ff8b7a' : '#34d399')
        : (redMode ? '#ff6a57' : '#e29f2d');
    const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.006);

    ctx.save();
    if (onScreen) {
        // Dashed alignment tether from screen center to target when using Find / Camera mode
        if ((state.findMode.active || state.camera.active) && !isAligned) {
            const hx = state.width * 0.5;
            const hy = state.height * 0.5;
            const distPx = Math.hypot(p[0] - hx, p[1] - hy);
            if (distPx > 32) {
                ctx.save();
                ctx.strokeStyle = redMode ? 'rgba(255, 106, 87, 0.4)' : 'rgba(226, 159, 45, 0.42)';
                ctx.lineWidth = 1.2;
                ctx.setLineDash([4, 5]);
                ctx.beginPath();
                ctx.moveTo(hx, hy);
                ctx.lineTo(p[0], p[1]);
                ctx.stroke();
                ctx.restore();
            }
        }

        const baseGuideR = Math.max(isAligned ? 19 : 16, (obj._displayR || 0) + 8);
        ctx.strokeStyle = col;
        ctx.lineWidth = isAligned ? 2.4 : 2;
        ctx.beginPath();
        ctx.arc(p[0], p[1], baseGuideR + pulse * 5, 0, Math.PI * 2);
        ctx.stroke();

        // Confirmation ripple pulse
        if (state.findMode.confirmedUntilMs > nowMs) {
            const prog = 1 - (state.findMode.confirmedUntilMs - nowMs) / 1600;
            ctx.strokeStyle = redMode
                ? `rgba(255, 139, 122, ${(1 - prog) * 0.85})`
                : `rgba(52, 211, 153, ${(1 - prog) * 0.9})`;
            ctx.lineWidth = 2.5 * (1 - prog * 0.6);
            ctx.beginPath();
            ctx.arc(p[0], p[1], 18 + prog * 54, 0, Math.PI * 2);
            ctx.stroke();
        }
    } else {
        // Draw directional pointer around center toward off-screen target
        const dirAngle = Math.atan2(-cy, cx);
        const rx = state.width * 0.5 - 38;
        const ry = state.height * 0.5 - 110;
        const ax = state.width * 0.5 + Math.cos(dirAngle) * Math.min(rx, 240);
        const ay = state.height * 0.5 + Math.sin(dirAngle) * Math.min(ry, 180);

        ctx.translate(ax, ay);
        ctx.rotate(dirAngle);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(-8, -8);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-8, 8);
        ctx.closePath();
        ctx.fill();
        ctx.rotate(-dirAngle);

        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = col;
        ctx.fillText(`${obj.name} · ${Math.round(angDistDeg)}°`, 0, -14);
    }
    ctx.restore();

    if (state.findMode.active) {
        guidePillEl.classList.toggle('is-aligned', isAligned && !isConfirmed);
        guidePillEl.classList.toggle('is-confirmed', isConfirmed);
        guideTextEl.textContent = isConfirmed ? `${obj.name} · Confirmed` : obj.name;
        if (guideSubEl) {
            guideSubEl.hidden = false;
            if (isConfirmed) {
                guideSubEl.textContent = `Spotted · ${angDistDeg.toFixed(1)}° from center`;
            } else if (isAligned) {
                guideSubEl.textContent = `Centered (${angDistDeg.toFixed(1)}°) · Tap Confirm`;
            } else if (state.gyroActive) {
                const dxDeg = Math.round(Math.asin(clamp(cx, -1, 1)) * RAD);
                const dyDeg = Math.round(Math.asin(clamp(cy, -1, 1)) * RAD);
                const parts = [];
                if (Math.abs(dxDeg) >= 2) parts.push(`${dxDeg > 0 ? 'right' : 'left'} ${Math.abs(dxDeg)}°`);
                if (Math.abs(dyDeg) >= 2) parts.push(`${dyDeg > 0 ? 'up' : 'down'} ${Math.abs(dyDeg)}°`);
                guideSubEl.textContent = parts.length
                    ? `Pan ${parts.join(' · ')}`
                    : `Turn around · ${Math.round(angDistDeg)}° away`;
            } else {
                guideSubEl.textContent = state.camera.active
                    ? `Line up sky stars · ${Math.round(angDistDeg)}° off center`
                    : `${Math.round(angDistDeg)}° away · Tap Confirm when spotted`;
            }
        }
    } else {
        guidePillEl.classList.remove('is-aligned', 'is-confirmed');
        guideTextEl.textContent = `${obj.name} · ${Math.round(angDistDeg)}° away`;
        if (guideSubEl) guideSubEl.hidden = true;
    }
}

// Render full-width top Compass Ribbon
function drawCompassRibbon(azDeg, redMode) {
    const W = compassCanvas.width / state.dpr;
    const H = compassCanvas.height / state.dpr;
    compassCtx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    compassCtx.clearRect(0, 0, W, H);

    const spanDeg = clamp(W / 6.2, 110, 220);
    const halfSpan = spanDeg * 0.5 + 8;
    const pxPerDeg = W / spanDeg;
    const center = W * 0.5;
    const marks = [
        [0, 'N', true], [45, 'NE', false], [90, 'E', true], [135, 'SE', false],
        [180, 'S', true], [225, 'SW', false], [270, 'W', true], [315, 'NW', false],
    ];

    // Fine 5 deg ticks & medium 15 deg ticks across the full ribbon
    for (let deg = 0; deg < 360; deg += 5) {
        const diff = wrap180(deg - azDeg);
        if (Math.abs(diff) > halfSpan) continue;
        const x = center + diff * pxPerDeg;
        const isMajor = deg % 45 === 0;
        const isMid = deg % 15 === 0;
        if (!isMid && W < 620) continue;
        compassCtx.strokeStyle = isMajor
            ? (redMode ? 'rgba(235, 87, 70, 0.55)' : 'rgba(226, 159, 45, 0.55)')
            : isMid
                ? (redMode ? 'rgba(217, 56, 41, 0.35)' : 'rgba(148, 163, 184, 0.36)')
                : (redMode ? 'rgba(217, 56, 41, 0.2)' : 'rgba(148, 163, 184, 0.18)');
        compassCtx.lineWidth = 1;
        const tickH = isMajor ? 7 : isMid ? 5 : 3;
        compassCtx.beginPath();
        compassCtx.moveTo(x, H - tickH);
        compassCtx.lineTo(x, H);
        compassCtx.stroke();

        // Subtle 30 deg numeric bearings on wider screens
        if (W >= 720 && deg % 30 === 0 && deg % 90 !== 0 && deg % 45 !== 0) {
            compassCtx.textAlign = 'center';
            compassCtx.textBaseline = 'middle';
            compassCtx.font = '500 9.5px system-ui, sans-serif';
            compassCtx.fillStyle = redMode ? 'rgba(185, 60, 46, 0.7)' : 'rgba(148, 163, 184, 0.65)';
            compassCtx.fillText(`${deg}°`, x, H * 0.42);
        }
    }

    compassCtx.textAlign = 'center';
    compassCtx.textBaseline = 'middle';
    for (const [deg, lbl, major] of marks) {
        const diff = wrap180(deg - azDeg);
        if (Math.abs(diff) > halfSpan - 2) continue;
        const x = center + diff * pxPerDeg;
        compassCtx.font = major ? '700 11px system-ui, sans-serif' : '600 10px system-ui, sans-serif';
        compassCtx.fillStyle = major
            ? (redMode ? '#ff6a57' : '#e29f2d')
            : (redMode ? '#b93c2e' : '#cbd5e1');
        compassCtx.fillText(lbl, x, H * 0.42);
    }
}

// Compute live Alt/Az of any catalog/solar object at current frame
function getObjectHorizontal(obj) {
    const isSolar = obj.type === 'solar' || obj.type === 'moon' || obj.type === 'planet';
    const vec = isSolar ? raDecToVec(obj.ra, obj.dec) : [obj.x, obj.y, obj.z];
    const m = isSolar ? state.mEqDateToEnu : state.mJ2000ToEnu;
    if (!m) return { az: 0, alt: 0 };
    const enu = transformVec(m, vec[0], vec[1], vec[2]);
    return enuToAzAlt(enu[0], enu[1], enu[2]);
}

function projectObjectScreen(obj) {
    const isSolar = obj.type === 'solar' || obj.type === 'moon' || obj.type === 'planet';
    if (isSolar) {
        const vec = raDecToVec(obj.ra, obj.dec);
        return projectEqDate(vec[0], vec[1], vec[2]);
    }
    return projectJ2000(obj.x, obj.y, obj.z);
}

// =====================================================================
// WebGL All-Sky Optical & Satellite Photo Layer (Inverse Stereographic)
// =====================================================================
const skyPhoto = {
    canvas: null,
    gl: null,
    program: null,
    uniforms: null,
    failed: false,
    maxTex: 2048,
    textures: new Map(),   // surveyKey -> WebGLTexture
    loading: new Set(),    // surveyKey currently downloading
    errors: new Set(),
};

function initSkyPhotoGL() {
    if (skyPhoto.gl) return true;
    if (skyPhoto.failed) return false;

    const glCanvas = document.createElement('canvas');
    const gl = glCanvas.getContext('webgl', {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
    }) || glCanvas.getContext('experimental-webgl', { alpha: true, depth: false });

    if (!gl) {
        skyPhoto.failed = true;
        return false;
    }

    const vsSrc = `
        attribute vec2 a_pos;
        void main() {
            gl_Position = vec4(a_pos, 0.0, 1.0);
        }
    `;
    const fsSrc = `
        precision highp float;
        uniform sampler2D u_tex;
        uniform mat3 u_mat;
        uniform vec2 u_res;
        uniform float u_scale;
        uniform float u_opacity;
        uniform float u_red;

        void main() {
            vec2 p = (gl_FragCoord.xy - u_res * 0.5) / u_scale;
            float r2 = dot(p, p);
            float denom = 4.0 + r2;
            vec3 vc = vec3((4.0 * p) / denom, (4.0 - r2) / denom);
            vec3 vj = u_mat * vc;

            float ra = atan(vj.y, vj.x);
            if (ra < 0.0) ra += 6.28318530718;
            float dec = asin(clamp(vj.z, -1.0, 1.0));

            vec2 uv = vec2(1.0 - ra / 6.28318530718, 0.5 - dec / 3.14159265359);
            vec3 col = texture2D(u_tex, uv).rgb;

            if (u_red > 0.5) {
                float lum = dot(col, vec3(0.30, 0.59, 0.11));
                col = vec3(lum * 0.92, lum * 0.13, lum * 0.09);
            }

            gl_FragColor = vec4(col * u_opacity, u_opacity);
        }
    `;

    const compile = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
            gl.deleteShader(s);
            return null;
        }
        return s;
    };

    const vs = compile(gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) {
        skyPhoto.failed = true;
        return false;
    }

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        skyPhoto.failed = true;
        return false;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1, -1, 1, -1, -1, 1,
        -1, 1, 1, -1, 1, 1,
    ]), gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    skyPhoto.canvas = glCanvas;
    skyPhoto.gl = gl;
    skyPhoto.program = prog;
    skyPhoto.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
    skyPhoto.uniforms = {
        tex: gl.getUniformLocation(prog, 'u_tex'),
        mat: gl.getUniformLocation(prog, 'u_mat'),
        res: gl.getUniformLocation(prog, 'u_res'),
        scale: gl.getUniformLocation(prog, 'u_scale'),
        opacity: gl.getUniformLocation(prog, 'u_opacity'),
        red: gl.getUniformLocation(prog, 'u_red'),
    };
    return true;
}

function updatePhotoStatusLabel() {
    if (!photoStatusEl) return;
    if (!state.layers.photos) {
        photoStatusEl.textContent = '';
        return;
    }
    const key = state.photo.survey;
    if (skyPhoto.failed) {
        photoStatusEl.textContent = 'WebGL unavailable';
    } else if (skyPhoto.loading.has(key)) {
        photoStatusEl.textContent = 'Loading survey...';
    } else if (skyPhoto.textures.has(key)) {
        photoStatusEl.textContent = PHOTO_SURVEY_LABELS[key] || key;
    } else if (skyPhoto.errors.has(key)) {
        photoStatusEl.textContent = 'Load failed';
    } else {
        photoStatusEl.textContent = '';
    }
}

function ensureSkyPhotoTexture(surveyKey = state.photo.survey) {
    if (!state.layers.photos) return;
    if (!initSkyPhotoGL()) {
        updatePhotoStatusLabel();
        return;
    }
    if (skyPhoto.textures.has(surveyKey) || skyPhoto.loading.has(surveyKey)) {
        updatePhotoStatusLabel();
        return;
    }

    skyPhoto.errors.delete(surveyKey);
    skyPhoto.loading.add(surveyKey);
    updatePhotoStatusLabel();

    const targetW = skyPhoto.maxTex >= 4096 ? 4096 : 2048;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
        skyPhoto.loading.delete(surveyKey);
        const gl = skyPhoto.gl;
        if (!gl) return;
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        skyPhoto.textures.set(surveyKey, tex);
        updatePhotoStatusLabel();
    };
    img.onerror = () => {
        skyPhoto.loading.delete(surveyKey);
        skyPhoto.errors.add(surveyKey);
        updatePhotoStatusLabel();
        showToast('Could not load optical sky survey image.', 'err', 3200);
    };
    img.src = `api/sky_panorama.php?survey=${encodeURIComponent(surveyKey)}&w=${targetW}`;
}

function drawSkyPhotoLayer(redMode) {
    if (!state.layers.photos || !state.mJ2000ToCam) return;
    const key = state.photo.survey;
    const tex = skyPhoto.textures.get(key);
    if (!tex) {
        if (!skyPhoto.loading.has(key) && !skyPhoto.errors.has(key)) {
            ensureSkyPhotoTexture(key);
        }
        return;
    }
    const gl = skyPhoto.gl;
    const glCanvas = skyPhoto.canvas;
    if (!gl || !glCanvas) return;

    // Render photo layer at crisp 1x CSS resolution (fast 60fps even on 4K displays)
    const pw = Math.max(1, Math.floor(state.width));
    const ph = Math.max(1, Math.floor(state.height));
    if (glCanvas.width !== pw || glCanvas.height !== ph) {
        glCanvas.width = pw;
        glCanvas.height = ph;
    }

    gl.viewport(0, 0, pw, ph);
    gl.useProgram(skyPhoto.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(skyPhoto.uniforms.tex, 0);
    gl.uniformMatrix3fv(skyPhoto.uniforms.mat, false, state.mJ2000ToCam);
    gl.uniform2f(skyPhoto.uniforms.res, pw, ph);
    gl.uniform1f(skyPhoto.uniforms.scale, state.screenScale);
    gl.uniform1f(skyPhoto.uniforms.opacity, clamp(state.photo.opacity / 100, 0.1, 1.0));
    gl.uniform1f(skyPhoto.uniforms.red, redMode ? 1.0 : 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    ctx.drawImage(glCanvas, 0, 0, state.width, state.height);
}

// Main 60fps animation & render loop
function frame(nowMs) {
    const dt = clamp((nowMs - state.lastFrameMs) / 1000, 0, 0.1);
    state.lastFrameMs = nowMs;

    // Advance time if Live or Timelapse
    if (state.isLive) {
        state.viewDate = new Date();
    } else if (state.playMode === 'night') {
        // 1.5 simulated hours per real second
        state.viewDate = new Date(state.viewDate.getTime() + dt * 5400000);
    } else if (state.playMode === 'year') {
        // ~28 days per real second at the SAME local clock hour
        const stepDays = dt * 28;
        const next = new Date(state.viewDate.getTime() + stepDays * 86400000);
        // Preserve local hour & minute to clearly show seasonal drift
        next.setHours(state.viewDate.getHours(), state.viewDate.getMinutes(), 0, 0);
        state.viewDate = next;
    }

    // Update manual camera inertia or smooth pan/zoom-to-target
    if (state.fovTarget !== null) {
        const dFov = state.fovTarget - state.fov;
        const step = 1 - Math.exp(-8 * dt);
        state.fov = clamp(state.fov + dFov * step, MIN_FOV, MAX_FOV);
        if (Math.abs(dFov) < Math.max(0.008, state.fov * 0.005)) {
            state.fov = clamp(state.fovTarget, MIN_FOV, MAX_FOV);
            state.fovTarget = null;
        }
    }
    if (!state.gyroActive) {
        if (state.panTarget) {
            const dAz = wrap180(state.panTarget.az - state.az);
            const dAlt = state.panTarget.alt - state.alt;
            const step = 1 - Math.exp(-8 * dt);
            state.az = wrap360(state.az + dAz * step);
            state.alt = clamp(state.alt + dAlt * step, -85, 89.5);
            if (Math.abs(dAz) < 0.15 && Math.abs(dAlt) < 0.15) {
                state.panTarget = null;
            }
        } else if (!pointerState.dragging && (Math.abs(state.velAz) > 0.01 || Math.abs(state.velAlt) > 0.01)) {
            state.az = wrap360(state.az + state.velAz * dt);
            state.alt = clamp(state.alt + state.velAlt * dt, -85, 89.5);
            const damp = Math.exp(-6.5 * dt);
            state.velAz *= damp;
            state.velAlt *= damp;
        }
    }

    // Compute astronomical transforms for current date & location
    const jd = julianDate(state.viewDate);
    const lst = lstDegrees(jd, state.lon);
    state.mJ2000ToEnu = j2000ToEnuMatrix(jd, state.lat, state.lon);
    state.mEqDateToEnu = eqToEnuMatrix(lst, state.lat);

    // Recompute solar system positions when JD changes noticeably (~1 min)
    if (!state.solarSystem.length || Math.abs(jd - state.lastSolarJd) > 0.0005) {
        state.solarSystem = computeSolarSystem(jd);
        state.lastSolarJd = jd;
    }

    // Build ENU -> Camera matrix
    if (state.gyroActive) {
        state.mEnuToCam = [
            state.camRight[0], state.camRight[1], state.camRight[2],
            state.camUp[0], state.camUp[1], state.camUp[2],
            state.camForward[0], state.camForward[1], state.camForward[2],
        ];
    } else {
        state.mEnuToCam = cameraMatrixFromAzAlt(state.az, state.alt, 0);
    }

    state.mJ2000ToCam = mat3Mul(state.mEnuToCam, state.mJ2000ToEnu);
    state.mEqDateToCam = mat3Mul(state.mEnuToCam, state.mEqDateToEnu);

    const minDim = Math.min(state.width, state.height);
    state.screenScale = (minDim * 0.5) / (2 * Math.tan((state.fov * DEG) / 4));

    // Render Canvas
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    const redMode = state.nightRed;

    // Sky background (live camera AR transparency vs night/daylight gradient)
    if (state.camera.active) {
        ctx.clearRect(0, 0, state.width, state.height);
        const veilAlpha = clamp(1 - (state.camera.opacity / 100) * 0.92, 0.08, 0.85);
        ctx.fillStyle = redMode ? `rgba(14, 2, 2, ${veilAlpha})` : `rgba(3, 8, 18, ${veilAlpha})`;
        ctx.fillRect(0, 0, state.width, state.height);
    } else {
        const sunObj = state.solarSystem[0];
        let skyTop = redMode ? '#090101' : '#030812';
        let skyBot = redMode ? '#140303' : '#0b182c';
        if (state.layers.daylight && !redMode && sunObj) {
            const sunAA = getObjectHorizontal(sunObj);
            if (sunAA.alt > 2) {
                skyTop = '#123e73';
                skyBot = '#3d7bb8';
            } else if (sunAA.alt > -6) {
                skyTop = '#0e2245';
                skyBot = '#57415c';
            } else if (sunAA.alt > -15) {
                skyTop = '#071226';
                skyBot = '#1a2f52';
            }
        }
        const bgGrad = ctx.createLinearGradient(0, 0, 0, state.height);
        bgGrad.addColorStop(0, skyTop);
        bgGrad.addColorStop(1, skyBot);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, state.width, state.height);
    }

    if (state.layers.photos) {
        drawSkyPhotoLayer(redMode);
    }

    state.hitTargets = [];
    const placedBoxes = [];

    if (state.catalogLoaded) {
        const quizMask = state.quiz.active;
        if (state.layers.milkyWay) drawMilkyWay(redMode);
        if (state.layers.art && !quizMask) drawConstellationArt(redMode);
        if (state.layers.eqGrid) drawEquatorialGrid(redMode);
        if (state.layers.altAzGrid) drawAltAzGrid(redMode);
        if (state.layers.ecliptic) drawEcliptic(jd, redMode);
        if (state.layers.bounds) drawConstellationBounds(redMode);
        if (state.layers.lines || state.quiz.active) drawConstellationLines(redMode, nowMs);
        if (state.layers.dsos && !quizMask) drawDSOs(redMode, placedBoxes);
        if (state.layers.stars || state.layers.bgStars || state.quiz.active) drawStarPoints(redMode);
        if (state.layers.planets) drawSolarSystem(redMode, placedBoxes);
        if (state.layers.planets && !quizMask) {
            drawSkyMarkers(state.comets, redMode, placedBoxes, redMode ? '#e04e3d' : '#67e8f9', redMode ? 'rgba(235, 87, 70, 0.85)' : 'rgba(165, 243, 252, 0.9)');
        }
        if (state.lookupObjects.length && !quizMask) {
            drawSkyMarkers(state.lookupObjects, redMode, placedBoxes, redMode ? '#e04e3d' : '#fbbf24', redMode ? 'rgba(235, 87, 70, 0.85)' : 'rgba(253, 230, 138, 0.92)');
        }
        if (state.layers.conLabels && !quizMask) drawConstellationLabels(redMode, placedBoxes);
        if (state.layers.starLabels && !quizMask) drawStarLabels(redMode, placedBoxes);
        if (state.quiz.active) drawQuizOverlay(redMode, nowMs, placedBoxes);
    }

    drawGroundMaskAndHorizon(redMode);
    drawCenterReticle(redMode);
    drawTargetGuide(redMode, nowMs);

    if (state.quickPop) {
        updateQuickPopupPosition();
    }

    // Update live HUD readouts (~10Hz to avoid DOM thrash)
    if (!state._lastHudMs || nowMs - state._lastHudMs > 100) {
        state._lastHudMs = nowMs;
        azValEl.textContent = `${Math.round(state.az)}° ${compassLabel(state.az)}`;
        altValEl.textContent = `${state.alt >= 0 ? '+' : ''}${Math.round(state.alt)}°`;
        lstValEl.textContent = formatRA(lst);
        fovValEl.textContent = formatFovLabel(state.fov);
        drawCompassRibbon(state.az, redMode);
        syncTimeUI();
        if (state.selectedObject && inspectorEl.classList.contains('is-open')) {
            updateInspectorLiveCoords();
        }
        if (state.quickPop) {
            popCoordsEl.textContent = formatQuickCoords(state.quickPop.obj);
        }
    }

    requestAnimationFrame(frame);
}

// =====================================================================
// Gyroscope / DeviceOrientation Live Sky Aiming
// =====================================================================
function onDeviceOrientation(event) {
    if (!state.gyroActive) return;
    if (event.alpha == null || event.beta == null || event.gamma == null) return;

    // Prefer deviceorientationabsolute when available so duplicate events don't conflict
    if (event.type === 'deviceorientationabsolute' || event.absolute === true) {
        state.gyroHasAbsolute = true;
    } else if (state.gyroHasAbsolute && event.type === 'deviceorientation') {
        return;
    }

    if (!state.gyroReceived) {
        state.gyroReceived = true;
        clearTimeout(state.gyroTimeoutId);
        showToast('Gyroscope locked. Point your phone at the sky.', 'ok', 2600);
    }

    const screenAngle =
        (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === 'number')
            ? window.screen.orientation.angle
            : (typeof window.orientation === 'number' ? window.orientation : 0);

    let alphaUse = event.alpha;

    // iOS Safari true compass heading calibration (webkitCompassHeading is clockwise from North)
    if (typeof event.webkitCompassHeading === 'number' && !Number.isNaN(event.webkitCompassHeading)) {
        const rawBasis = cameraBasisFromDeviceOrientation(event.alpha, event.beta, event.gamma, screenAngle, 0);
        // Only update yaw offset when not pointed straight at Zenith/Nadir (where compass az is noisy)
        if (Math.abs(rawBasis.alt) < 72) {
            const desiredAz = event.webkitCompassHeading;
            // In our formula, increasing yawOffset shifts az clockwise by yawOffset
            const err = wrap180(desiredAz - rawBasis.az);
            if (state.iosYawOffset === null) {
                state.iosYawOffset = err;
            } else {
                const delta = wrap180(err - state.iosYawOffset);
                state.iosYawOffset = wrap180(state.iosYawOffset + delta * 0.08);
            }
        }
        alphaUse = event.alpha - (state.iosYawOffset || 0);
    }

    const basis = cameraBasisFromDeviceOrientation(
        alphaUse,
        event.beta,
        event.gamma,
        screenAngle,
        state.compassTrimDeg
    );

    // Smooth 3D basis vectors exponentially (zero angle-wrapping discontinuities!)
    const s = 0.24;
    const nf = vecNorm([
        state.camForward[0] + (basis.forward[0] - state.camForward[0]) * s,
        state.camForward[1] + (basis.forward[1] - state.camForward[1]) * s,
        state.camForward[2] + (basis.forward[2] - state.camForward[2]) * s,
    ]);
    const nuRaw = vecNorm([
        state.camUp[0] + (basis.up[0] - state.camUp[0]) * s,
        state.camUp[1] + (basis.up[1] - state.camUp[1]) * s,
        state.camUp[2] + (basis.up[2] - state.camUp[2]) * s,
    ]);
    const nr = vecNorm(vecCross(nf, nuRaw));
    const nu = vecNorm(vecCross(nr, nf));

    state.camForward = nf;
    state.camRight = nr;
    state.camUp = nu;

    const aa = enuToAzAlt(nf[0], nf[1], nf[2]);
    state.az = aa.az;
    state.alt = aa.alt;
}

async function enableGyro() {
    if (typeof window.DeviceOrientationEvent === 'undefined') {
        showToast('This device does not expose gyroscope sensors. Use manual panning.', 'err', 4000);
        return;
    }

    // iOS 13+ requires explicit permission gesture
    if (typeof window.DeviceOrientationEvent.requestPermission === 'function') {
        try {
            const res = await window.DeviceOrientationEvent.requestPermission();
            if (res !== 'granted') {
                showToast('Motion sensor permission denied. Staying in Manual mode.', 'err', 4000);
                return;
            }
        } catch (err) {
            showToast('Motion sensor permission requires HTTPS on mobile.', 'err', 4200);
            return;
        }
    }

    // Seed smoothed vectors from current manual view
    const curM = cameraMatrixFromAzAlt(state.az, state.alt, 0);
    state.camRight = [curM[0], curM[1], curM[2]];
    state.camUp = [curM[3], curM[4], curM[5]];
    state.camForward = [curM[6], curM[7], curM[8]];

    state.gyroActive = true;
    state.gyroReceived = false;
    state.gyroHasAbsolute = false;
    state.iosYawOffset = null;
    state.panTarget = null;

    btnGyro.classList.add('is-active');
    btnGyro.setAttribute('aria-pressed', 'true');
    gyroLabelEl.textContent = 'Gyro Live';
    canvas.classList.add('is-gyro');
    gyroBarEl.hidden = false;
    syncFindModeControls();
    syncStyleUI();

    window.addEventListener('deviceorientationabsolute', onDeviceOrientation, true);
    window.addEventListener('deviceorientation', onDeviceOrientation, true);

    clearTimeout(state.gyroTimeoutId);
    state.gyroTimeoutId = setTimeout(() => {
        if (state.gyroActive && !state.gyroReceived) {
            disableGyro(false);
            showToast('No compass/gyro sensor data detected (use on a phone over HTTPS). Switched back to Manual.', 'err', 4500);
        }
    }, 1800);
}

function disableGyro(announce = true) {
    state.gyroActive = false;
    clearTimeout(state.gyroTimeoutId);
    window.removeEventListener('deviceorientationabsolute', onDeviceOrientation, true);
    window.removeEventListener('deviceorientation', onDeviceOrientation, true);

    btnGyro.classList.remove('is-active');
    btnGyro.setAttribute('aria-pressed', 'false');
    gyroLabelEl.textContent = 'Manual';
    canvas.classList.remove('is-gyro');
    gyroBarEl.hidden = true;
    syncFindModeControls();
    syncStyleUI();

    if (announce) {
        showToast('Manual panning enabled. Drag to explore the sky.', 'info', 2200);
    }
}

// =====================================================================
// Pointer / Touch Manual Panning, Pinch Zoom & Tap-to-Inspect
// =====================================================================
const pointerState = {
    activePointers: new Map(),
    dragging: false,
    didMultiTouch: false,
    suppressTapUntil: 0,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    movedDist: 0,
    pinchStartDist: 0,
    pinchStartFov: 75,
    lastHiddenTapTime: 0,
    lastHiddenTapX: 0,
    lastHiddenTapY: 0,
};

canvas.addEventListener('pointerdown', (e) => {
    closePopovers();
    setToolboxOpen(false);
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    pointerState.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointerState.activePointers.size === 1) {
        pointerState.didMultiTouch = false;
        pointerState.dragging = true;
        pointerState.startX = e.clientX;
        pointerState.startY = e.clientY;
        pointerState.lastX = e.clientX;
        pointerState.lastY = e.clientY;
        pointerState.lastTime = performance.now();
        pointerState.movedDist = 0;
        state.velAz = 0;
        state.velAlt = 0;
        state.panTarget = null;
        if (!state.gyroActive) canvas.classList.add('is-dragging');
    } else if (pointerState.activePointers.size >= 2) {
        pointerState.didMultiTouch = true;
        const pts = [...pointerState.activePointers.values()];
        pointerState.pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        pointerState.pinchStartFov = state.fov;
        pointerState.dragging = false;
    }
});

canvas.addEventListener('pointermove', (e) => {
    if (!pointerState.activePointers.has(e.pointerId)) return;
    pointerState.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointerState.activePointers.size >= 2) {
        pointerState.didMultiTouch = true;
        const pts = [...pointerState.activePointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (pointerState.pinchStartDist > 10 && dist > 10) {
            const ratio = pointerState.pinchStartDist / dist;
            state.fovTarget = null;
            state.fov = clamp(pointerState.pinchStartFov * ratio, MIN_FOV, MAX_FOV);
        }
        return;
    }

    if (!pointerState.dragging || state.gyroActive) return;

    const dx = e.clientX - pointerState.lastX;
    const dy = e.clientY - pointerState.lastY;
    const now = performance.now();
    const dt = Math.max(0.004, (now - pointerState.lastTime) / 1000);
    pointerState.movedDist += Math.hypot(dx, dy);

    const degPerPx = state.fov / Math.min(state.width, state.height);
    // Scale azimuth speed smoothly near zenith so panning feels natural
    const cosAlt = Math.max(0.22, Math.cos(state.alt * DEG));
    const dAz = -(dx * degPerPx) / cosAlt;
    const dAlt = dy * degPerPx;

    state.az = wrap360(state.az + dAz);
    state.alt = clamp(state.alt + dAlt, -85, 89.5);
    state.velAz = clamp(dAz / dt, -260, 260);
    state.velAlt = clamp(dAlt / dt, -200, 200);

    pointerState.lastX = e.clientX;
    pointerState.lastY = e.clientY;
    pointerState.lastTime = now;
});

function handlePointerEnd(e) {
    const now = performance.now();
    const wasSingleTap =
        !pointerState.didMultiTouch &&
        now >= pointerState.suppressTapUntil &&
        pointerState.activePointers.size === 1 &&
        pointerState.movedDist < 9 &&
        e.type === 'pointerup';

    pointerState.activePointers.delete(e.pointerId);

    if (pointerState.activePointers.size === 0) {
        if (pointerState.didMultiTouch) {
            pointerState.suppressTapUntil = now + 260;
        }
        pointerState.didMultiTouch = false;
        pointerState.dragging = false;
        canvas.classList.remove('is-dragging');
    } else if (pointerState.activePointers.size === 1) {
        // Re-anchor remaining finger so continuing to pan after pinch does not jump
        const rem = [...pointerState.activePointers.values()][0];
        pointerState.lastX = rem.x;
        pointerState.lastY = rem.y;
        pointerState.lastTime = now;
        pointerState.dragging = true;
    }

    if (wasSingleTap) {
        if (state.uiHidden) {
            const dtTap = now - pointerState.lastHiddenTapTime;
            const dTap = Math.hypot(e.clientX - pointerState.lastHiddenTapX, e.clientY - pointerState.lastHiddenTapY);
            if (dtTap > 0 && dtTap <= 360 && dTap <= 52) {
                pointerState.lastHiddenTapTime = 0;
                setUiHidden(false);
            } else {
                pointerState.lastHiddenTapTime = now;
                pointerState.lastHiddenTapX = e.clientX;
                pointerState.lastHiddenTapY = e.clientY;
            }
            return;
        }
        const rect = canvas.getBoundingClientRect();
        inspectAtPoint(e.clientX - rect.left, e.clientY - rect.top);
    }
}

canvas.addEventListener('pointerup', handlePointerEnd);
canvas.addEventListener('pointercancel', handlePointerEnd);
canvas.addEventListener('dblclick', () => {
    if (state.uiHidden) {
        pointerState.lastHiddenTapTime = 0;
        setUiHidden(false, false);
    }
});

// Mouse wheel zoom
canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    state.fovTarget = null;
    const factor = e.deltaY > 0 ? 1.14 : 0.88;
    state.fov = clamp(state.fov * factor, MIN_FOV, MAX_FOV);
}, { passive: false });

// =====================================================================
// Tap-to-Inspect, Search Drawer & Guiding
// =====================================================================
function inspectAtPoint(x, y) {
    if (state.quiz.active) {
        if (state.quiz.mode === 'find' && !state.quiz.answered) {
            handleQuizFindTap(x, y);
        }
        return;
    }

    let best = null;
    let bestScore = Infinity;

    for (const hit of state.hitTargets) {
        const d = Math.hypot(hit.x - x, hit.y - y);
        if (d <= hit.r) {
            // Lower priority number wins ties (planets -> DSOs -> stars -> constellations)
            const score = d + hit.priority * 4;
            if (score < bestScore) {
                bestScore = score;
                best = hit.obj;
            }
        }
    }

    // If no direct star/DSO/planet/label hit, check constellation stick-figure lines & centroids
    if (!best && (state.layers.lines || state.layers.conLabels)) {
        const conHit = findConstellationAtPoint(x, y);
        if (conHit) {
            best = conHit;
        }
    }

    if (best) {
        openQuickPopup(best, x, y);
    } else {
        closeQuickPopup();
        if (inspectorEl.classList.contains('is-open')) {
            inspectorEl.classList.remove('is-open');
            inspectorEl.setAttribute('aria-hidden', 'true');
            state.selectedObject = null;
        }
    }
}

// =====================================================================
// Learn / Quiz Mode ("Find on Sky" & "Name Pattern")
// =====================================================================
function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function findConstellationAtPoint(x, y) {
    let bestCon = null;
    let bestDist = Infinity;
    const maxSegJump = Math.max(Math.max(state.width, state.height) * 0.75, state.screenScale * 1.8);

    for (const c of state.constellations) {
        // 1. Check every stick-figure line segment
        for (const poly of c.linesVec) {
            let prev = null;
            for (const v of poly) {
                const p = projectJ2000(v[0], v[1], v[2]);
                if (p && prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) < maxSegJump) {
                    const d = pointToSegmentDist(x, y, prev[0], prev[1], p[0], p[1]);
                    if (d <= 24 && d < bestDist) {
                        bestDist = d;
                        bestCon = c;
                    }
                }
                prev = p;
            }
        }

        // 2. Check constellation centroid
        const cp = projectJ2000(c.x, c.y, c.z);
        if (cp && cp[0] > -30 && cp[0] < state.width + 30 && cp[1] > -30 && cp[1] < state.height + 30) {
            const cd = Math.hypot(cp[0] - x, cp[1] - y);
            if (cd <= 30 && cd + 4 < bestDist) {
                bestDist = cd + 4;
                bestCon = c;
            }
        }
    }

    // 3. Also check stars belonging to a constellation
    if (!bestCon || bestDist > 12) {
        for (const s of state.stars) {
            if (!s.con || (!s.inConstellation && s.mag > 4.5)) continue;
            const p = projectJ2000(s.x, s.y, s.z);
            if (!p) continue;
            const sd = Math.hypot(p[0] - x, p[1] - y);
            if (sd <= 18 && sd < bestDist) {
                const con = state.constellations.find((c) => c.code === s.con);
                if (con) {
                    bestDist = sd;
                    bestCon = con;
                }
            }
        }
    }

    return bestCon;
}

function getQuizPool() {
    const withLines = state.constellations.filter((c) => c.linesVec && c.linesVec.length > 0);
    if (state.quiz.pool === 'visible') {
        const up = withLines.filter((c) => getObjectHorizontal(c).alt >= 8);
        if (up.length >= 6) return up;
        const above0 = withLines.filter((c) => getObjectHorizontal(c).alt >= 0);
        if (above0.length >= 6) return above0;
    }
    return withLines;
}

function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

const SKY_MASTERY_KEY = 'sol-earth-sky-mastery-v1';
let skyMasteryStore = {};
let skyQuizAutoTimer = null;
let skyResetTimer = null;
let skyResetArmed = false;

function loadSkyMasteryStore() {
    try {
        const raw = localStorage.getItem(SKY_MASTERY_KEY);
        if (raw) skyMasteryStore = JSON.parse(raw) || {};
    } catch { skyMasteryStore = {}; }
}
loadSkyMasteryStore();

function saveSkyMasteryStore() {
    try { localStorage.setItem(SKY_MASTERY_KEY, JSON.stringify(skyMasteryStore)); } catch {}
}

function getSkyMasteryBucket() {
    const k = state.quiz.mode;
    if (!skyMasteryStore[k]) skyMasteryStore[k] = { mastered: [], missed: [] };
    return skyMasteryStore[k];
}

function getSkyMasteredSet() {
    return new Set(getSkyMasteryBucket().mastered);
}

function recordSkyMastery(id, passed) {
    const b = getSkyMasteryBucket();
    if (passed) {
        if (!b.mastered.includes(id)) b.mastered.push(id);
        b.missed = b.missed.filter((x) => x !== id);
    } else {
        b.mastered = b.mastered.filter((x) => x !== id);
        if (!b.missed.includes(id)) b.missed.push(id);
    }
    saveSkyMasteryStore();
}

function disarmSkyResetBtn() {
    skyResetArmed = false;
    clearTimeout(skyResetTimer);
    quizResetBtn.classList.remove('is-confirm');
    quizResetBtn.innerHTML = '<i class="fas fa-undo" aria-hidden="true"></i>';
}

function handleSkyQuizReset() {
    if (!skyResetArmed) {
        skyResetArmed = true;
        quizResetBtn.classList.add('is-confirm');
        quizResetBtn.textContent = 'Reset?';
        clearTimeout(skyResetTimer);
        skyResetTimer = setTimeout(disarmSkyResetBtn, 3200);
        return;
    }
    disarmSkyResetBtn();
    const poolIds = new Set(getQuizPool().map((c) => c.id));
    const b = getSkyMasteryBucket();
    b.mastered = b.mastered.filter((id) => !poolIds.has(id));
    b.missed = b.missed.filter((id) => !poolIds.has(id));
    saveSkyMasteryStore();
    state.quiz.queue = [];
    state.quiz.boardComplete = false;
    showToast('Sky board reset.', 'ok', 2000);
    nextQuizQuestion();
}

function pickNextQuizTarget() {
    const pool = getQuizPool();
    if (!pool.length) return null;
    const mastered = getSkyMasteredSet();
    const remaining = pool.filter((c) => !mastered.has(c.id));
    if (!remaining.length) return null;

    const remIds = new Set(remaining.map((c) => c.id));
    state.quiz.queue = state.quiz.queue.filter((id) => remIds.has(id));
    if (!state.quiz.queue.length) {
        state.quiz.queue = shuffleArray(remaining.map((c) => c.id));
        if (state.quiz.target && state.quiz.queue.length > 1 && state.quiz.queue[0] === state.quiz.target.id) {
            state.quiz.queue.push(state.quiz.queue.shift());
        }
    }
    const nextId = state.quiz.queue.shift();
    return remaining.find((c) => c.id === nextId) || remaining[0];
}

function buildQuizChoices(target) {
    const pool = getQuizPool();
    const candidates = pool.filter((c) => c.id !== target.id);
    // Prefer nearby or same-hemisphere distractors for better learning
    const scored = candidates.map((c) => {
        const dot = clamp(c.x * target.x + c.y * target.y + c.z * target.z, -1, 1);
        const angDeg = Math.acos(dot) * RAD;
        return { c, score: angDeg + Math.random() * 55 };
    });
    scored.sort((a, b) => a.score - b.score);
    const distractors = scored.slice(0, 3).map((x) => x.c);
    return shuffleArray([target, ...distractors]);
}

function frameConstellationForQuiz(c) {
    if (state.gyroActive) {
        disableGyro(false);
    }
    // Compute angular span of the constellation's stick figure
    let maxAng = 6;
    for (const poly of c.linesVec) {
        for (const v of poly) {
            const dot = clamp(v[0] * c.x + v[1] * c.y + v[2] * c.z, -1, 1);
            const ang = Math.acos(dot) * RAD;
            if (ang > maxAng) maxAng = ang;
        }
    }
    const desiredFov = clamp(maxAng * 2.5 + 18, 42, 78);
    const aa = getObjectHorizontal(c);
    // Offset pitch slightly downward so the constellation sits cleanly above the quiz panel
    const altOffset = clamp(aa.alt - desiredFov * 0.14, -75, 85);
    state.panTarget = { az: aa.az, alt: altOffset };
    state.fovTarget = desiredFov;
}

function updateQuizScoreUI() {
    const pool = getQuizPool();
    const m = getSkyMasteredSet();
    let done = 0;
    for (const c of pool) if (m.has(c.id)) done += 1;
    quizScoreEl.textContent = `${done}/${pool.length}`;
}

function setQuizFeedback(msg = '', tone = '') {
    quizFeedbackEl.textContent = msg;
    quizFeedbackEl.hidden = !msg;
    quizFeedbackEl.className = `cm-quiz-feedback${tone ? ` is-${tone}` : ''}`;
}

function renderQuizQuestion() {
    const q = state.quiz;

    quizModeBtns.forEach((b) => {
        const active = b.dataset.qmode === q.mode;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    quizPoolBtn.textContent = q.pool === 'visible' ? 'Visible Sky' : 'All 88';
    updateQuizScoreUI();

    if (q.boardComplete) {
        quizTargetEl.hidden = false;
        quizTargetEl.textContent = 'Board complete';
        quizSubEl.hidden = false;
        quizSubEl.textContent = `All ${getQuizPool().length} mastered`;
        quizHintBtn.hidden = true;
        quizInspectBtn.hidden = true;
        quizNextBtn.innerHTML = '<i class="fas fa-undo" aria-hidden="true"></i> Reset';
        quizChoicesEl.hidden = true;
        quizChoicesEl.innerHTML = '';
        setQuizFeedback('');
        return;
    }

    const c = q.target;
    if (!c) return;

    quizNextBtn.innerHTML = 'Next <i class="fas fa-arrow-right" aria-hidden="true"></i>';
    quizInspectBtn.hidden = !q.answered;
    quizHintBtn.hidden = q.mode !== 'find' || q.answered;
    quizHintBtn.innerHTML = q.hintStep === 0
        ? '<i class="fas fa-lightbulb" aria-hidden="true"></i> Hint'
        : '<i class="fas fa-crosshairs" aria-hidden="true"></i> Reveal';

    const meaning = c.en && c.en.toLowerCase() !== c.name.toLowerCase() ? c.en : '';

    if (q.mode === 'find') {
        quizTargetEl.hidden = false;
        quizTargetEl.textContent = c.name;
        quizSubEl.textContent = meaning;
        quizSubEl.hidden = !meaning;
        quizChoicesEl.hidden = true;
        quizChoicesEl.innerHTML = '';
        if (!q.answered && q.hintStep === 0) setQuizFeedback('');
    } else {
        quizTargetEl.hidden = !q.answered;
        quizTargetEl.textContent = q.answered ? c.name : '';
        quizSubEl.textContent = q.answered ? meaning : '';
        quizSubEl.hidden = !q.answered || !meaning;
        quizChoicesEl.hidden = false;
        quizChoicesEl.innerHTML = '';
        q.choices.forEach((choice, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cm-quiz-choice';
            btn.dataset.choiceId = choice.id;
            const keySpan = document.createElement('span');
            keySpan.className = 'cm-choice-key';
            keySpan.textContent = String(idx + 1);
            const nameSpan = document.createElement('span');
            nameSpan.style.flex = '1';
            nameSpan.textContent = choice.name;
            btn.appendChild(nameSpan);
            btn.appendChild(keySpan);
            btn.addEventListener('click', () => handleQuizChoice(choice.id));
            quizChoicesEl.appendChild(btn);
        });
        if (!q.answered) setQuizFeedback('');
    }
}

function nextQuizQuestion() {
    if (!state.catalogLoaded) return;
    clearTimeout(skyQuizAutoTimer);
    disarmSkyResetBtn();
    const q = state.quiz;
    const pool = getQuizPool();
    if (!pool.length) {
        showToast('No constellations available for quiz.', 'err', 3000);
        return;
    }

    const target = pickNextQuizTarget();
    if (!target) {
        q.target = null;
        q.boardComplete = true;
        q.answered = true;
        renderQuizQuestion();
        return;
    }

    q.boardComplete = false;
    q.target = target;
    q.answered = false;
    q.hadWrong = false;
    q.usedHint = false;
    q.hintStep = 0;
    q.wrongId = null;
    q.wrongUntilMs = 0;

    if (inspectorEl.classList.contains('is-open')) {
        inspectorEl.classList.remove('is-open');
        inspectorEl.setAttribute('aria-hidden', 'true');
        state.selectedObject = null;
    }

    if (q.mode === 'name') {
        q.choices = buildQuizChoices(target);
        frameConstellationForQuiz(target);
    } else {
        q.choices = [];
        if (q.pool === 'visible' && state.alt < 5 && !state.gyroActive) {
            state.panTarget = { az: state.az, alt: 35 };
        }
    }

    renderQuizQuestion();
}

function handleQuizFindTap(x, y) {
    const q = state.quiz;
    if (!q.target || q.answered) return;

    const tapped = findConstellationAtPoint(x, y);
    if (!tapped) return;

    if (tapped.id === q.target.id) {
        q.answered = true;
        q.wrongId = null;
        const cleanPass = !q.hadWrong && !q.usedHint;
        recordSkyMastery(q.target.id, cleanPass);
        quizInspectBtn.hidden = false;
        quizHintBtn.hidden = true;
        updateQuizScoreUI();
        if (cleanPass) {
            setQuizFeedback(q.target.name, 'ok');
            skyQuizAutoTimer = setTimeout(nextQuizQuestion, 850);
        } else {
            q.queue.push(q.target.id);
            setQuizFeedback(q.usedHint ? 'Revealed - will ask again' : 'Missed earlier - will ask again', 'hint');
        }
    } else {
        q.hadWrong = true;
        recordSkyMastery(q.target.id, false);
        q.wrongId = tapped.id;
        q.wrongUntilMs = performance.now() + 2200;
        setQuizFeedback(`That is ${tapped.name}`, 'err');
    }
}

function handleQuizChoice(choiceId) {
    const q = state.quiz;
    if (!q.target || q.answered) return;

    q.answered = true;
    const isRight = choiceId === q.target.id;
    q.hadWrong = !isRight;
    recordSkyMastery(q.target.id, isRight);

    const buttons = quizChoicesEl.querySelectorAll('.cm-quiz-choice');
    buttons.forEach((btn) => {
        btn.disabled = true;
        if (btn.dataset.choiceId === q.target.id) {
            btn.classList.add('is-correct');
        } else if (btn.dataset.choiceId === choiceId && !isRight) {
            btn.classList.add('is-wrong');
        }
    });

    quizTargetEl.hidden = false;
    quizTargetEl.textContent = q.target.name;
    const meaning = q.target.en && q.target.en.toLowerCase() !== q.target.name.toLowerCase() ? q.target.en : '';
    quizSubEl.textContent = meaning;
    quizSubEl.hidden = !meaning;
    quizInspectBtn.hidden = false;
    updateQuizScoreUI();

    if (isRight) {
        setQuizFeedback('');
        skyQuizAutoTimer = setTimeout(nextQuizQuestion, 850);
    } else {
        q.queue.push(q.target.id);
        setQuizFeedback('Not mastered yet - will ask again later', 'err');
    }
}

function handleQuizHint() {
    const q = state.quiz;
    if (!q.target || q.answered || q.mode !== 'find') return;

    const aa = getObjectHorizontal(q.target);
    if (q.hintStep === 0) {
        q.hintStep = 1;
        const altStr = aa.alt >= 0
            ? `${Math.round(aa.alt)}° up`
            : `${Math.abs(Math.round(aa.alt))}° below horizon`;
        setQuizFeedback(`${compassLabel(aa.az)} · ${altStr}`, 'hint');
        quizHintBtn.innerHTML = '<i class="fas fa-crosshairs" aria-hidden="true"></i> Reveal';
    } else {
        q.hintStep = 2;
        q.usedHint = true;
        recordSkyMastery(q.target.id, false);
        frameConstellationForQuiz(q.target);
        setQuizFeedback('Revealed - will ask again later', 'hint');
    }
}

function startQuiz(mode = null) {
    if (!state.catalogLoaded) {
        showToast('Star catalog still loading...', 'info', 2000);
        return;
    }
    closePopovers();
    closeDrawers();
    clearGuideTarget();

    const q = state.quiz;
    if (!q.active) {
        q.active = true;
        q.savedLayers = { ...state.layers };
        if (!state.layers.lines) {
            state.layers.lines = true;
            syncLayerButtons();
        }
    }
    if (mode) q.mode = mode;

    btnLearn.classList.add('is-active');
    btnLearn.setAttribute('aria-pressed', 'true');
    quizPanelEl.hidden = false;
    nextQuizQuestion();
}

function stopQuiz() {
    const q = state.quiz;
    if (!q.active) return;
    clearTimeout(skyQuizAutoTimer);
    disarmSkyResetBtn();
    q.active = false;
    q.target = null;
    q.answered = false;
    q.wrongId = null;

    if (q.savedLayers) {
        state.layers = { ...state.layers, ...q.savedLayers };
        q.savedLayers = null;
        syncLayerButtons();
    }

    btnLearn.classList.remove('is-active');
    btnLearn.setAttribute('aria-pressed', 'false');
    quizPanelEl.hidden = true;
    quizPanelEl.style.left = '';
    quizPanelEl.style.top = '';
    quizPanelEl.style.right = '';
    quizPanelEl.style.bottom = '';
    quizPanelEl.style.transform = '';
}

// =====================================================================
// Interactive Image Lightbox (Zoom, Pan, Rotate, Flip & Image Style FX)
// =====================================================================
const LB_FX_SPECS = [
    { key: 'brightness', label: 'Brightness', min: 0, max: 300, value: 100, unit: '%' },
    { key: 'contrast', label: 'Contrast', min: 0, max: 300, value: 100, unit: '%' },
    { key: 'exposure', label: 'Exposure', min: -100, max: 100, value: 0, unit: '' },
    { key: 'gamma', label: 'Gamma', min: 20, max: 300, value: 100, unit: '%' },
    { key: 'saturate', label: 'Saturation', min: 0, max: 300, value: 100, unit: '%' },
    { key: 'hue', label: 'Hue', min: -180, max: 180, value: 0, unit: '°' },
    { key: 'temperature', label: 'Temperature', min: -100, max: 100, value: 0, unit: '' },
    { key: 'clarity', label: 'Clarity', min: 0, max: 100, value: 0, unit: '' },
    { key: 'sharp', label: 'Sharpness', min: 0, max: 100, value: 0, unit: '' },
    { key: 'invert', label: 'Invert', min: 0, max: 100, value: 0, unit: '%' },
    { key: 'grayscale', label: 'Grayscale', min: 0, max: 100, value: 0, unit: '%' },
    { key: 'sepia', label: 'Sepia', min: 0, max: 100, value: 0, unit: '%' },
    { key: 'blur', label: 'Blur', min: 0, max: 20, value: 0, step: 0.5, unit: 'px' },
    { key: 'opacity', label: 'Opacity', min: 0, max: 100, value: 100, unit: '%' },
];

const LB_FX_STORE = 'rg-fx-presets';
const LB_FX_BUILTINS = [
    { name: 'High contrast', values: { contrast: 190, clarity: 45, saturate: 130 } },
    { name: 'Low contrast', values: { contrast: 55, brightness: 110 } },
    { name: 'Inverted', values: { invert: 100 } },
    { name: 'Bright', values: { brightness: 170, exposure: 25 } },
    { name: 'Dim', values: { brightness: 55, exposure: -25 } },
    { name: 'Sharp', values: { sharp: 80, clarity: 55, contrast: 125 } },
    { name: 'Soft', values: { blur: 2, contrast: 85 } },
    { name: 'Warm', values: { temperature: 55, saturate: 125 } },
    { name: 'Cool', values: { temperature: -50, saturate: 110 } },
    { name: 'Mono', values: { grayscale: 100, contrast: 140 } },
];

const lbView = { scale: 1, fitScale: 1, x: 0, y: 0, rot: 0, flipX: 1, flipY: 1 };
let lbFx = {};
let lbActivePreset = 'default';
let quickPopLightboxUrl = '';
let quickPopLightboxCaption = '';

function lbFxBlank() {
    const out = {};
    for (const spec of LB_FX_SPECS) out[spec.key] = spec.value;
    return out;
}
lbFx = lbFxBlank();

function lbFxIsNeutral() {
    return LB_FX_SPECS.every((spec) => lbFx[spec.key] === spec.value);
}

function formatLbFxVal(n, spec) {
    const text = spec.step && spec.step < 1 ? Number(n).toFixed(1) : String(Math.round(Number(n)));
    return text + (spec.unit || '');
}

function readSavedFxPresets() {
    try {
        const list = JSON.parse(localStorage.getItem(LB_FX_STORE) || '[]');
        return Array.isArray(list) ? list.filter((item) => item && typeof item.name === 'string' && item.values) : [];
    } catch (_) {
        return [];
    }
}

function writeSavedFxPresets(list) {
    try { localStorage.setItem(LB_FX_STORE, JSON.stringify(list)); } catch (_) {}
}

function updateLbFxSvg() {
    const filter = document.getElementById('cm-lb-fx');
    if (!filter) return;
    const transfers = filter.querySelectorAll(':scope > feComponentTransfer');
    const exp = String(lbFx.gamma / 100);
    transfers[0]?.querySelectorAll('feFuncR, feFuncG, feFuncB').forEach((fn) => fn.setAttribute('exponent', exp));
    const t = lbFx.clarity / 100;
    const table = [0, 0.25 - 0.14 * t, 0.5, 0.75 + 0.14 * t, 1].map((n) => clamp(n, 0, 1).toFixed(3)).join(' ');
    transfers[1]?.querySelectorAll('feFuncR, feFuncG, feFuncB').forEach((fn) => fn.setAttribute('tableValues', table));
    const k = (lbFx.sharp / 100) * 0.85;
    const kernel = [0, -k, 0, -k, 1 + 4 * k, -k, 0, -k, 0].map((n) => n.toFixed(3)).join(' ');
    filter.querySelector('feConvolveMatrix')?.setAttribute('kernelMatrix', kernel);
}

function applyLbFx() {
    updateLbFxSvg();
    const neutral = lbFxIsNeutral();
    if (lbFxToggleBtn) {
        lbFxToggleBtn.classList.toggle('is-active', !neutral || (lbFxPanelEl && !lbFxPanelEl.hidden));
    }
    if (!lightboxImgEl) return;
    const redBase = state.nightRed ? 'brightness(0.65) sepia(1) hue-rotate(-52deg) saturate(4.5)' : '';
    if (neutral) {
        lightboxImgEl.style.filter = redBase;
        return;
    }
    const parts = [
        `brightness(${lbFx.brightness}%)`,
        `brightness(${100 + lbFx.exposure}%)`,
        `contrast(${lbFx.contrast}%)`,
        `saturate(${lbFx.saturate}%)`,
        `hue-rotate(${lbFx.hue + lbFx.temperature * -0.35}deg)`,
        `sepia(${lbFx.sepia + Math.max(0, lbFx.temperature)}%)`,
        `invert(${lbFx.invert}%)`,
        `grayscale(${lbFx.grayscale}%)`,
        lbFx.blur ? `blur(${lbFx.blur}px)` : '',
        `opacity(${lbFx.opacity}%)`,
    ];
    if (lbFx.gamma !== 100 || lbFx.clarity || lbFx.sharp) parts.push('url(#cm-lb-fx)');
    if (redBase) parts.push(redBase);
    lightboxImgEl.style.filter = parts.filter(Boolean).join(' ');
}

function syncLbStyleDropdown() {
    if (!lbStyleSelect) return;
    const saved = readSavedFxPresets();
    lbStyleSelect.replaceChildren();

    const addOpt = (value, label) => {
        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = label;
        lbStyleSelect.appendChild(opt);
    };

    addOpt('default', 'Style: Default');
    LB_FX_BUILTINS.forEach((p, idx) => addOpt(`builtin:${idx}`, p.name));
    if (saved.length) {
        const grp = document.createElement('optgroup');
        grp.label = 'Saved Presets';
        saved.forEach((p, idx) => {
            const opt = document.createElement('option');
            opt.value = `saved:${idx}`;
            opt.textContent = p.name;
            grp.appendChild(opt);
        });
        lbStyleSelect.appendChild(grp);
    }
    if (lbActivePreset === 'custom') {
        addOpt('custom', 'Style: Custom');
    }
    lbStyleSelect.value = lbActivePreset;
    if (lbFxDelBtn) {
        lbFxDelBtn.hidden = !lbActivePreset.startsWith('saved:');
    }
}

function renderLbFxRows() {
    if (!lbFxRowsEl) return;
    lbFxRowsEl.replaceChildren();
    for (const spec of LB_FX_SPECS) {
        const row = document.createElement('div');
        row.className = 'cm-lb-fx-row';

        const label = document.createElement('span');
        label.className = 'cm-lb-fx-lbl';
        label.textContent = spec.label;

        const range = document.createElement('input');
        range.type = 'range';
        range.min = String(spec.min);
        range.max = String(spec.max);
        range.step = String(spec.step || 1);
        range.value = String(lbFx[spec.key]);
        range.setAttribute('aria-label', spec.label);

        const valBtn = document.createElement('button');
        valBtn.type = 'button';
        valBtn.className = 'cm-lb-fx-val';
        valBtn.title = 'Click to type a value';

        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'cm-lb-fx-reset';
        resetBtn.title = `Reset ${spec.label} to ${formatLbFxVal(spec.value, spec)}`;
        resetBtn.setAttribute('aria-label', `Reset ${spec.label}`);
        resetBtn.innerHTML = '<i class="fas fa-rotate-left" aria-hidden="true"></i>';

        const syncRowState = () => {
            valBtn.textContent = formatLbFxVal(lbFx[spec.key], spec);
            const changed = Math.abs(lbFx[spec.key] - spec.value) > 1e-6;
            row.classList.toggle('is-modified', changed);
            resetBtn.tabIndex = changed ? 0 : -1;
            resetBtn.setAttribute('aria-hidden', changed ? 'false' : 'true');
        };
        syncRowState();

        const resetSingle = () => {
            if (Math.abs(lbFx[spec.key] - spec.value) <= 1e-6) return;
            lbFx[spec.key] = spec.value;
            range.value = String(spec.value);
            syncRowState();
            lbActivePreset = lbFxIsNeutral() ? 'default' : 'custom';
            syncLbStyleDropdown();
            applyLbFx();
        };

        resetBtn.addEventListener('click', resetSingle);
        label.addEventListener('dblclick', resetSingle);
        range.addEventListener('dblclick', resetSingle);

        range.addEventListener('input', () => {
            lbFx[spec.key] = Number(range.value);
            syncRowState();
            lbActivePreset = lbFxIsNeutral() ? 'default' : 'custom';
            syncLbStyleDropdown();
            applyLbFx();
        });

        valBtn.addEventListener('click', () => {
            const input = document.createElement('input');
            input.type = 'number';
            input.min = String(spec.min);
            input.max = String(spec.max);
            input.step = String(spec.step || 1);
            input.value = String(lbFx[spec.key]);
            input.setAttribute('aria-label', spec.label);
            valBtn.replaceWith(input);
            input.focus();
            input.select();
            const commit = (cancel) => {
                if (!cancel) {
                    let n = Number(input.value);
                    if (!Number.isFinite(n)) n = spec.value;
                    const step = spec.step || 1;
                    n = Math.round(n / step) * step;
                    lbFx[spec.key] = clamp(n, spec.min, spec.max);
                    lbActivePreset = lbFxIsNeutral() ? 'default' : 'custom';
                    syncLbStyleDropdown();
                    applyLbFx();
                }
                renderLbFxRows();
            };
            input.addEventListener('keydown', (ev) => {
                if (ev.key === 'Enter') { ev.preventDefault(); input.blur(); }
                if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); input.dataset.cancel = '1'; input.blur(); }
            });
            input.addEventListener('blur', () => commit(input.dataset.cancel === '1'));
        });

        row.append(label, range, valBtn, resetBtn);
        lbFxRowsEl.appendChild(row);
    }
}

function applyLbFxPresetValues(values, presetKey = 'custom') {
    const next = lbFxBlank();
    if (values) {
        for (const spec of LB_FX_SPECS) {
            if (values[spec.key] == null) continue;
            let n = Number(values[spec.key]);
            if (!Number.isFinite(n)) continue;
            const step = spec.step || 1;
            n = Math.round(n / step) * step;
            next[spec.key] = clamp(n, spec.min, spec.max);
        }
    }
    lbFx = next;
    lbActivePreset = presetKey;
    syncLbStyleDropdown();
    renderLbFxRows();
    applyLbFx();
}

function paintLightboxTransform() {
    if (!lightboxImgEl) return;
    lightboxImgEl.style.transform = `translate3d(${lbView.x}px, ${lbView.y}px, 0) rotate(${lbView.rot}deg) scale(${lbView.scale * lbView.flipX}, ${lbView.scale * lbView.flipY}) translate(-50%, -50%)`;
    if (lbZoomValEl) {
        lbZoomValEl.textContent = `${Math.round(lbView.scale * 100)}%`;
    }
}

function fitLightbox(resetOrient = true) {
    if (!lightboxStageEl || !lightboxImgEl) return;
    const nw = lightboxImgEl.naturalWidth;
    const nh = lightboxImgEl.naturalHeight;
    if (!nw || !nh) return;
    if (resetOrient) {
        lbView.rot = 0;
        lbView.flipX = 1;
        lbView.flipY = 1;
    }
    const sw = lightboxStageEl.clientWidth || window.innerWidth;
    const sh = lightboxStageEl.clientHeight || window.innerHeight;
    const swapped = (Math.abs(lbView.rot) % 180) === 90;
    const ew = swapped ? nh : nw;
    const eh = swapped ? nw : nh;
    const fit = Math.min((sw - 40) / ew, (sh - 124) / eh, 3);
    lbView.scale = Math.max(0.15, fit);
    lbView.fitScale = lbView.scale;
    lbView.x = sw * 0.5;
    lbView.y = sh * 0.5;
    paintLightboxTransform();
}

function zoomLightboxAt(nextScale, px, py) {
    const clamped = clamp(nextScale, 0.15, 16);
    const ratio = clamped / lbView.scale;
    lbView.x = px - (px - lbView.x) * ratio;
    lbView.y = py - (py - lbView.y) * ratio;
    lbView.scale = clamped;
    paintLightboxTransform();
}

function setLbFxPanelOpen(open) {
    if (!lbFxPanelEl || !lbFxToggleBtn) return;
    lbFxPanelEl.hidden = !open;
    lbFxToggleBtn.setAttribute('aria-expanded', String(open));
    lbFxToggleBtn.classList.toggle('is-active', open || !lbFxIsNeutral());
    if (open) {
        renderLbFxRows();
        syncLbStyleDropdown();
    } else if (lbFxSaveRowEl) {
        lbFxSaveRowEl.hidden = true;
    }
}

function openLightbox(url, caption) {
    if (!url) return;
    lightboxCaptionEl.textContent = caption || '';
    lightboxImgEl.alt = caption || 'Sky object image';
    const selObj = state.selectedObject;
    const canGlobe = Boolean(selObj && solarGlobeCtrl && solarGlobeCtrl.supports(selObj.id));
    if (lbGlobeBtn) lbGlobeBtn.hidden = !canGlobe;
    lightboxEl.hidden = false;
    setLbFxPanelOpen(false);
    syncLbStyleDropdown();
    applyLbFx();
    lightboxImgEl.onload = () => fitLightbox(true);
    if (lightboxImgEl.getAttribute('src') !== url) {
        lightboxImgEl.src = url;
    }
    if (lightboxImgEl.complete && lightboxImgEl.naturalWidth) {
        fitLightbox(true);
    }
}

function closeLightbox() {
    if (lightboxEl.hidden) return;
    lightboxEl.hidden = true;
    setLbFxPanelOpen(false);
    lightboxStageEl?.classList.remove('is-drag');
    lightboxImgEl.removeAttribute('src');
}

// =====================================================================
// Camera Layer Image Controls (Zoom, Pan, Rotate, Flip, Focus & JS Filters)
// =====================================================================
const camView = { scale: 1, x: 0, y: 0, rot: 0, flipX: 1, flipY: 1, editMode: false };
let camFx = lbFxBlank();
let camActivePreset = 'default';
const camOptics = {
    caps: null,
    focusMode: 'continuous',
    focusDistance: null,
    hwZoom: null,
    exposureComp: null,
    torch: false,
};

function camFxIsNeutral() {
    return LB_FX_SPECS.every((spec) => camFx[spec.key] === spec.value);
}

function getCameraVideoTrack() {
    if (!state.camera.stream) return null;
    const tracks = state.camera.stream.getVideoTracks();
    return tracks && tracks.length ? tracks[0] : null;
}

function paintCamTransform() {
    if (!cameraVideoEl) return;
    const mirror = state.camera.facing === 'user' ? -1 : 1;
    const sx = camView.scale * camView.flipX * mirror;
    const sy = camView.scale * camView.flipY;
    cameraVideoEl.style.transform = `translate3d(${Math.round(camView.x)}px, ${Math.round(camView.y)}px, 0) rotate(${camView.rot}deg) scale(${sx}, ${sy})`;
    if (camZoomValEl) {
        camZoomValEl.textContent = `${Math.round(camView.scale * 100)}%`;
    }
}

function resetCamView(resetOrient = true) {
    camView.scale = 1;
    camView.x = 0;
    camView.y = 0;
    if (resetOrient) {
        camView.rot = 0;
        camView.flipX = 1;
        camView.flipY = 1;
    }
    paintCamTransform();
}

function zoomCamAt(nextScale, clientX, clientY) {
    const clamped = clamp(nextScale, 0.5, 16);
    const rect = stageEl.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const px = Number.isFinite(clientX) ? clientX - cx : 0;
    const py = Number.isFinite(clientY) ? clientY - cy : 0;
    const ratio = clamped / camView.scale;
    camView.x = px - (px - camView.x) * ratio;
    camView.y = py - (py - camView.y) * ratio;
    camView.scale = clamped;
    paintCamTransform();
}

function setCamEditMode(on) {
    const next = Boolean(on) && state.camera.active;
    camView.editMode = next;
    if (camEditOverlayEl) {
        camEditOverlayEl.hidden = !next;
        camEditOverlayEl.classList.remove('is-dragging');
    }
    if (camEditBtn) {
        camEditBtn.classList.toggle('is-active', next);
        camEditBtn.setAttribute('aria-pressed', String(next));
    }
}

function pulseFocusRing(clientX, clientY) {
    if (!camFocusRingEl) return;
    const rect = stageEl.getBoundingClientRect();
    const rx = Number.isFinite(clientX) ? clamp(clientX - rect.left, 28, rect.width - 28) : rect.width * 0.5;
    const ry = Number.isFinite(clientY) ? clamp(clientY - rect.top, 28, rect.height - 28) : rect.height * 0.5;
    camFocusRingEl.style.left = `${Math.round(rx)}px`;
    camFocusRingEl.style.top = `${Math.round(ry)}px`;
    camFocusRingEl.classList.remove('is-pulsing');
    void camFocusRingEl.offsetWidth;
    camFocusRingEl.classList.add('is-pulsing');
}

async function applyCamTrackConstraint(constraintObj) {
    const track = getCameraVideoTrack();
    if (!track || typeof track.applyConstraints !== 'function') return false;
    try {
        await track.applyConstraints({ advanced: [constraintObj] });
        return true;
    } catch (_) {
        try {
            await track.applyConstraints(constraintObj);
            return true;
        } catch (__) {
            return false;
        }
    }
}

async function triggerCamRefocus(clientX, clientY, silent = false) {
    if (!state.camera.active) return;
    pulseFocusRing(clientX, clientY);
    const caps = camOptics.caps || {};
    const modes = Array.isArray(caps.focusMode) ? caps.focusMode : [];
    let applied = false;
    if (modes.includes('single-shot')) {
        applied = await applyCamTrackConstraint({ focusMode: 'single-shot' });
        if (modes.includes('continuous')) {
            setTimeout(() => {
                if (state.camera.active && camOptics.focusMode !== 'manual') {
                    applyCamTrackConstraint({ focusMode: 'continuous' });
                }
            }, 650);
        }
    } else if (modes.includes('continuous')) {
        applied = await applyCamTrackConstraint({ focusMode: 'continuous' });
    }
    if (!silent) {
        if (applied) {
            camOptics.focusMode = 'continuous';
            renderCamOptics();
            showToast('Camera refocused.', 'ok', 1600);
        } else {
            showToast('Autofocus is managed by this browser/camera. Use Sharpness in Style for fine focus.', 'info', 2600);
        }
    }
}

function readCamTrackOptics() {
    const track = getCameraVideoTrack();
    let caps = null;
    let settings = {};
    if (track) {
        try {
            if (typeof track.getCapabilities === 'function') caps = track.getCapabilities() || null;
        } catch (_) {}
        try {
            if (typeof track.getSettings === 'function') settings = track.getSettings() || {};
        } catch (_) {}
    }
    camOptics.caps = caps;
    camOptics.focusMode = settings.focusMode || 'continuous';
    camOptics.focusDistance = Number.isFinite(settings.focusDistance)
        ? settings.focusDistance
        : (caps?.focusDistance ? (caps.focusDistance.min + caps.focusDistance.max) * 0.5 : null);
    camOptics.hwZoom = Number.isFinite(settings.zoom)
        ? settings.zoom
        : (caps?.zoom ? caps.zoom.min : null);
    camOptics.exposureComp = Number.isFinite(settings.exposureCompensation) ? settings.exposureCompensation : 0;
    camOptics.torch = Boolean(settings.torch);
    renderCamOptics();
}

function renderCamOptics() {
    if (!camOpticsEl) return;
    camOpticsEl.replaceChildren();
    const caps = camOptics.caps || {};
    const modes = Array.isArray(caps.focusMode) ? caps.focusMode : [];
    const hasManualFocus = Boolean(caps.focusDistance && Number.isFinite(caps.focusDistance.min) && Number.isFinite(caps.focusDistance.max));
    const hasAutoFocus = modes.includes('continuous') || modes.includes('single-shot');
    const hasHwZoom = Boolean(caps.zoom && Number.isFinite(caps.zoom.min) && Number.isFinite(caps.zoom.max) && caps.zoom.max > caps.zoom.min);
    const hasExpComp = Boolean(caps.exposureCompensation && Number.isFinite(caps.exposureCompensation.min) && Number.isFinite(caps.exposureCompensation.max));
    const hasTorch = Boolean(caps.torch);

    const top = document.createElement('div');
    top.className = 'cm-cam-optics-top';
    const title = document.createElement('span');
    title.className = 'cm-cam-optics-title';
    title.textContent = 'Focus & Lens';
    const status = document.createElement('span');
    status.className = 'cm-cam-optics-status';
    status.textContent = hasManualFocus
        ? (camOptics.focusMode === 'manual' ? 'Manual Focus' : 'Auto Focus')
        : (hasAutoFocus ? 'Auto Focus' : 'Browser AF');
    top.append(title, status);
    camOpticsEl.appendChild(top);

    const btns = document.createElement('div');
    btns.className = 'cm-cam-optics-btns';

    const autoBtn = document.createElement('button');
    autoBtn.type = 'button';
    autoBtn.className = 'cm-cam-opt-btn' + (camOptics.focusMode !== 'manual' ? ' is-active' : '');
    autoBtn.textContent = 'Auto AF';
    autoBtn.addEventListener('click', () => triggerCamRefocus(undefined, undefined, false));
    btns.appendChild(autoBtn);

    if (hasManualFocus) {
        const manBtn = document.createElement('button');
        manBtn.type = 'button';
        manBtn.className = 'cm-cam-opt-btn' + (camOptics.focusMode === 'manual' ? ' is-active' : '');
        manBtn.textContent = 'Manual';
        manBtn.addEventListener('click', async () => {
            const dist = camOptics.focusDistance ?? caps.focusDistance.max;
            const ok = await applyCamTrackConstraint({ focusMode: 'manual', focusDistance: dist });
            if (ok) {
                camOptics.focusMode = 'manual';
                renderCamOptics();
            }
        });
        btns.appendChild(manBtn);

        const infBtn = document.createElement('button');
        infBtn.type = 'button';
        infBtn.className = 'cm-cam-opt-btn';
        infBtn.title = 'Focus to infinity for stars, Moon & planets';
        infBtn.textContent = 'Infinity';
        infBtn.addEventListener('click', async () => {
            const dist = caps.focusDistance.max;
            const ok = await applyCamTrackConstraint({ focusMode: 'manual', focusDistance: dist });
            if (ok) {
                camOptics.focusMode = 'manual';
                camOptics.focusDistance = dist;
                renderCamOptics();
                showToast('Camera focus locked to infinity.', 'ok', 1800);
            }
        });
        btns.appendChild(infBtn);
    }

    if (hasTorch) {
        const torchBtn = document.createElement('button');
        torchBtn.type = 'button';
        torchBtn.className = 'cm-cam-opt-btn' + (camOptics.torch ? ' is-active' : '');
        torchBtn.innerHTML = '<i class="fas fa-bolt" aria-hidden="true"></i> Torch';
        torchBtn.addEventListener('click', async () => {
            const nextTorch = !camOptics.torch;
            const ok = await applyCamTrackConstraint({ torch: nextTorch });
            if (ok) {
                camOptics.torch = nextTorch;
                renderCamOptics();
            }
        });
        btns.appendChild(torchBtn);
    }
    camOpticsEl.appendChild(btns);

    const addOptRow = (labelText, min, max, step, val, fmt, onChange, onReset) => {
        const row = document.createElement('div');
        row.className = 'cm-lb-fx-row';
        const lbl = document.createElement('span');
        lbl.className = 'cm-lb-fx-lbl';
        lbl.textContent = labelText;
        const range = document.createElement('input');
        range.type = 'range';
        range.min = String(min);
        range.max = String(max);
        range.step = String(step);
        range.value = String(val);
        range.setAttribute('aria-label', labelText);
        const valEl = document.createElement('span');
        valEl.className = 'cm-lb-fx-val';
        valEl.textContent = fmt(val);
        const rst = document.createElement('button');
        rst.type = 'button';
        rst.className = 'cm-lb-fx-reset';
        rst.innerHTML = '<i class="fas fa-rotate-left" aria-hidden="true"></i>';
        rst.title = `Reset ${labelText}`;
        if (onReset) {
            row.classList.add('is-modified');
            rst.addEventListener('click', () => onReset(range, valEl));
        } else {
            rst.tabIndex = -1;
            rst.setAttribute('aria-hidden', 'true');
        }
        range.addEventListener('input', () => {
            const n = Number(range.value);
            valEl.textContent = fmt(n);
            onChange(n);
        });
        row.append(lbl, range, valEl, rst);
        camOpticsEl.appendChild(row);
    };

    if (hasManualFocus) {
        const fMin = caps.focusDistance.min;
        const fMax = caps.focusDistance.max;
        const fStep = caps.focusDistance.step || (fMax - fMin) / 100 || 0.01;
        const cur = clamp(camOptics.focusDistance ?? fMax, fMin, fMax);
        addOptRow('Focus Dist', fMin, fMax, fStep, cur, (n) => (n >= fMax - fStep ? '∞' : `${n.toFixed(2)}m`), (n) => {
            camOptics.focusMode = 'manual';
            camOptics.focusDistance = n;
            status.textContent = 'Manual Focus';
            applyCamTrackConstraint({ focusMode: 'manual', focusDistance: n });
        }, (range, valEl) => {
            camOptics.focusMode = 'continuous';
            range.value = String(fMax);
            valEl.textContent = '∞';
            triggerCamRefocus(undefined, undefined, true);
        });
    }

    if (hasHwZoom) {
        const zMin = caps.zoom.min;
        const zMax = caps.zoom.max;
        const zStep = caps.zoom.step || 0.1;
        const cur = clamp(camOptics.hwZoom ?? zMin, zMin, zMax);
        addOptRow('Lens Zoom', zMin, zMax, zStep, cur, (n) => `${n.toFixed(1)}x`, (n) => {
            camOptics.hwZoom = n;
            applyCamTrackConstraint({ zoom: n });
        }, (range, valEl) => {
            camOptics.hwZoom = zMin;
            range.value = String(zMin);
            valEl.textContent = `${zMin.toFixed(1)}x`;
            applyCamTrackConstraint({ zoom: zMin });
        });
    }

    if (hasExpComp) {
        const eMin = caps.exposureCompensation.min;
        const eMax = caps.exposureCompensation.max;
        const eStep = caps.exposureCompensation.step || 0.1;
        const cur = clamp(camOptics.exposureComp ?? 0, eMin, eMax);
        addOptRow('Lens EV', eMin, eMax, eStep, cur, (n) => `${n > 0 ? '+' : ''}${n.toFixed(1)}`, (n) => {
            camOptics.exposureComp = n;
            applyCamTrackConstraint({ exposureCompensation: n });
        }, (range, valEl) => {
            camOptics.exposureComp = 0;
            range.value = '0';
            valEl.textContent = '0.0';
            applyCamTrackConstraint({ exposureCompensation: 0 });
        });
    }

    addOptRow('Feed Mix', 20, 100, 5, state.camera.opacity, (n) => `${Math.round(n)}%`, (n) => {
        state.camera.opacity = clamp(Math.round(n), 20, 100);
        if (cameraOpacityInput) cameraOpacityInput.value = String(state.camera.opacity);
        if (cameraOpacityVal) cameraOpacityVal.textContent = `${state.camera.opacity}%`;
    }, (range, valEl) => {
        state.camera.opacity = 85;
        range.value = '85';
        valEl.textContent = '85%';
        if (cameraOpacityInput) cameraOpacityInput.value = '85';
        if (cameraOpacityVal) cameraOpacityVal.textContent = '85%';
    });
}

function updateCamFxSvg() {
    const filter = document.getElementById('cm-cam-fx');
    if (!filter) return;
    const transfers = filter.querySelectorAll(':scope > feComponentTransfer');
    const exp = String(camFx.gamma / 100);
    transfers[0]?.querySelectorAll('feFuncR, feFuncG, feFuncB').forEach((fn) => fn.setAttribute('exponent', exp));
    const t = camFx.clarity / 100;
    const table = [0, 0.25 - 0.14 * t, 0.5, 0.75 + 0.14 * t, 1].map((n) => clamp(n, 0, 1).toFixed(3)).join(' ');
    transfers[1]?.querySelectorAll('feFuncR, feFuncG, feFuncB').forEach((fn) => fn.setAttribute('tableValues', table));
    const k = (camFx.sharp / 100) * 0.85;
    const kernel = [0, -k, 0, -k, 1 + 4 * k, -k, 0, -k, 0].map((n) => n.toFixed(3)).join(' ');
    filter.querySelector('feConvolveMatrix')?.setAttribute('kernelMatrix', kernel);
}

function applyCamFx() {
    updateCamFxSvg();
    const neutral = camFxIsNeutral();
    if (camFxToggleBtn) {
        camFxToggleBtn.classList.toggle('is-active', !neutral || (camFxPanelEl && !camFxPanelEl.hidden));
    }
    if (!cameraVideoEl) return;
    const redBase = state.nightRed ? 'grayscale(1) sepia(1) hue-rotate(-52deg) saturate(4.2) brightness(0.62)' : '';
    if (neutral) {
        cameraVideoEl.style.filter = redBase;
        return;
    }
    const parts = [
        `brightness(${camFx.brightness}%)`,
        `brightness(${100 + camFx.exposure}%)`,
        `contrast(${camFx.contrast}%)`,
        `saturate(${camFx.saturate}%)`,
        `hue-rotate(${camFx.hue + camFx.temperature * -0.35}deg)`,
        `sepia(${camFx.sepia + Math.max(0, camFx.temperature)}%)`,
        `invert(${camFx.invert}%)`,
        `grayscale(${camFx.grayscale}%)`,
        camFx.blur ? `blur(${camFx.blur}px)` : '',
        `opacity(${camFx.opacity}%)`,
    ];
    if (camFx.gamma !== 100 || camFx.clarity || camFx.sharp) parts.push('url(#cm-cam-fx)');
    if (redBase) parts.push(redBase);
    cameraVideoEl.style.filter = parts.filter(Boolean).join(' ');
}

function syncCamStyleDropdown() {
    if (!camStyleSelect) return;
    const saved = readSavedFxPresets();
    camStyleSelect.replaceChildren();

    const addOpt = (value, label) => {
        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = label;
        camStyleSelect.appendChild(opt);
    };

    addOpt('default', 'Style: Default');
    LB_FX_BUILTINS.forEach((p, idx) => addOpt(`builtin:${idx}`, p.name));
    if (saved.length) {
        const grp = document.createElement('optgroup');
        grp.label = 'Saved Presets';
        saved.forEach((p, idx) => {
            const opt = document.createElement('option');
            opt.value = `saved:${idx}`;
            opt.textContent = p.name;
            grp.appendChild(opt);
        });
        camStyleSelect.appendChild(grp);
    }
    if (camActivePreset === 'custom') {
        addOpt('custom', 'Style: Custom');
    }
    camStyleSelect.value = camActivePreset;
    if (camFxDelBtn) {
        camFxDelBtn.hidden = !camActivePreset.startsWith('saved:');
    }
}

function renderCamFxRows() {
    if (!camFxRowsEl) return;
    camFxRowsEl.replaceChildren();
    for (const spec of LB_FX_SPECS) {
        const row = document.createElement('div');
        row.className = 'cm-lb-fx-row';

        const label = document.createElement('span');
        label.className = 'cm-lb-fx-lbl';
        label.textContent = spec.label;

        const range = document.createElement('input');
        range.type = 'range';
        range.min = String(spec.min);
        range.max = String(spec.max);
        range.step = String(spec.step || 1);
        range.value = String(camFx[spec.key]);
        range.setAttribute('aria-label', spec.label);

        const valBtn = document.createElement('button');
        valBtn.type = 'button';
        valBtn.className = 'cm-lb-fx-val';
        valBtn.title = 'Click to type a value';

        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'cm-lb-fx-reset';
        resetBtn.title = `Reset ${spec.label} to ${formatLbFxVal(spec.value, spec)}`;
        resetBtn.setAttribute('aria-label', `Reset ${spec.label}`);
        resetBtn.innerHTML = '<i class="fas fa-rotate-left" aria-hidden="true"></i>';

        const syncRowState = () => {
            valBtn.textContent = formatLbFxVal(camFx[spec.key], spec);
            const changed = Math.abs(camFx[spec.key] - spec.value) > 1e-6;
            row.classList.toggle('is-modified', changed);
            resetBtn.tabIndex = changed ? 0 : -1;
            resetBtn.setAttribute('aria-hidden', changed ? 'false' : 'true');
        };
        syncRowState();

        const resetSingle = () => {
            if (Math.abs(camFx[spec.key] - spec.value) <= 1e-6) return;
            camFx[spec.key] = spec.value;
            range.value = String(spec.value);
            syncRowState();
            camActivePreset = camFxIsNeutral() ? 'default' : 'custom';
            syncCamStyleDropdown();
            applyCamFx();
        };

        resetBtn.addEventListener('click', resetSingle);
        label.addEventListener('dblclick', resetSingle);
        range.addEventListener('dblclick', resetSingle);

        range.addEventListener('input', () => {
            camFx[spec.key] = Number(range.value);
            syncRowState();
            camActivePreset = camFxIsNeutral() ? 'default' : 'custom';
            syncCamStyleDropdown();
            applyCamFx();
        });

        valBtn.addEventListener('click', () => {
            const input = document.createElement('input');
            input.type = 'number';
            input.min = String(spec.min);
            input.max = String(spec.max);
            input.step = String(spec.step || 1);
            input.value = String(camFx[spec.key]);
            input.setAttribute('aria-label', spec.label);
            valBtn.replaceWith(input);
            input.focus();
            input.select();
            const commit = (cancel) => {
                if (!cancel) {
                    let n = Number(input.value);
                    if (!Number.isFinite(n)) n = spec.value;
                    const step = spec.step || 1;
                    n = Math.round(n / step) * step;
                    camFx[spec.key] = clamp(n, spec.min, spec.max);
                    camActivePreset = camFxIsNeutral() ? 'default' : 'custom';
                    syncCamStyleDropdown();
                    applyCamFx();
                }
                renderCamFxRows();
            };
            input.addEventListener('keydown', (ev) => {
                if (ev.key === 'Enter') { ev.preventDefault(); input.blur(); }
                if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); input.dataset.cancel = '1'; input.blur(); }
            });
            input.addEventListener('blur', () => commit(input.dataset.cancel === '1'));
        });

        row.append(label, range, valBtn, resetBtn);
        camFxRowsEl.appendChild(row);
    }
}

function applyCamFxPresetValues(values, presetKey = 'custom') {
    const next = lbFxBlank();
    if (values) {
        for (const spec of LB_FX_SPECS) {
            if (values[spec.key] == null) continue;
            let n = Number(values[spec.key]);
            if (!Number.isFinite(n)) continue;
            const step = spec.step || 1;
            n = Math.round(n / step) * step;
            next[spec.key] = clamp(n, spec.min, spec.max);
        }
    }
    camFx = next;
    camActivePreset = presetKey;
    syncCamStyleDropdown();
    renderCamFxRows();
    applyCamFx();
}

function setCamFxPanelOpen(open) {
    if (!camFxPanelEl || !camFxToggleBtn) return;
    const show = Boolean(open) && state.camera.active;
    camFxPanelEl.hidden = !show;
    camFxToggleBtn.setAttribute('aria-expanded', String(show));
    camFxToggleBtn.classList.toggle('is-active', show || !camFxIsNeutral());
    if (show) {
        renderCamOptics();
        renderCamFxRows();
        syncCamStyleDropdown();
    } else if (camFxSaveRowEl) {
        camFxSaveRowEl.hidden = true;
    }
}

function syncCameraControlsVisibility() {
    const active = Boolean(state.camera.active);
    if (camBarEl) camBarEl.hidden = !active;
    if (active) {
        syncCamStyleDropdown();
        paintCamTransform();
        applyCamFx();
    } else {
        setCamEditMode(false);
        setCamFxPanelOpen(false);
    }
}

function getSkyCutoutUrl(obj) {
    if (!obj || (obj.type !== 'star' && obj.type !== 'dso' && obj.type !== 'constellation')) return '';
    if (!Number.isFinite(obj.ra) || !Number.isFinite(obj.dec)) return '';
    const params = new URLSearchParams({
        v: '3',
        cutout: '1',
        kind: obj.type,
        ra: obj.ra.toFixed(4),
        dec: obj.dec.toFixed(4),
    });
    return `api/sky_object.php?${params.toString()}`;
}

function getQuickDotColor(obj) {
    if (obj.type === 'star') return bvToColor(obj.bv ?? 0.35, false);
    if (obj.type === 'dso') return '#f472b6';
    if (obj.type === 'comet') return '#67e8f9';
    if (obj.type === 'planet') return obj.color || '#e29f2d';
    if (obj.type === 'moon') return '#e2e8f0';
    if (obj.type === 'solar') return '#fbbf24';
    return '#e29f2d';
}

function formatQuickCoords(obj) {
    const aa = getObjectHorizontal(obj);
    if (obj.type === 'constellation') {
        const parts = [];
        if (obj.en) parts.push(obj.en);
        if (obj.code) parts.push(`IAU ${obj.code}`);
        parts.push(`Alt ${aa.alt >= 0 ? '+' : ''}${Math.round(aa.alt)}°`);
        return parts.join(' · ');
    }
    const parts = [];
    if (Number.isFinite(obj.ra) && Number.isFinite(obj.dec)) {
        parts.push(`RA ${formatRA(obj.ra)}`);
        parts.push(`Dec ${formatDec(obj.dec)}`);
    }
    parts.push(`Alt ${aa.alt >= 0 ? '+' : ''}${Math.round(aa.alt)}°`);
    return parts.join(' · ');
}

function formatQuickDesc(obj, data = null) {
    const obs = data?.obs || {};
    if (obj.type === 'constellation') {
        if (data?.summary) {
            const clean = data.summary.replace(/\s+/g, ' ').trim();
            if (clean.length <= 270) return clean;
            const cut = clean.slice(0, 267);
            const lastSpace = cut.lastIndexOf(' ');
            return `${(lastSpace > 180 ? cut.slice(0, lastSpace) : cut).trimEnd()}...`;
        }
        return obj.tip || (obj.en ? `Constellation representing ${obj.en}. Loading origin & history...` : 'Loading constellation origin & history...');
    }
    if (obj.type === 'star') {
        const bits = [];
        if (obs.objectType) bits.push(obs.objectType);
        else bits.push(obj.bayer ? `${obj.bayer} ${obj.con || ''}`.trim() : 'Catalog star');
        if (obs.spectralType) bits.push(obs.spectralType);
        if (obs.distance) bits.push(obs.distance);
        else if (Number.isFinite(obj.mag)) bits.push(`Mag ${obj.mag.toFixed(1)}`);
        return bits.join(' · ');
    }
    if (data?.summary) {
        const firstSentence = data.summary.split(/(?<=[.!?])\s+/)[0] || data.summary;
        return firstSentence.length > 92 ? `${firstSentence.slice(0, 89).trimEnd()}...` : firstSentence;
    }
    if (obj.type === 'dso') {
        const kindMap = { gal: 'Galaxy', gc: 'Globular Cluster', oc: 'Open Cluster', neb: 'Nebula', pn: 'Planetary Nebula', dn: 'Dark Nebula' };
        return `${kindMap[obj.kind] || 'Deep Sky'} · ${obj.id} · Mag ${obj.mag.toFixed(1)}`;
    }
    if (obj.type === 'planet') {
        const sizeStr = Number.isFinite(obj.angularDiameterArcsec) ? ` · ${obj.angularDiameterArcsec.toFixed(1)}"` : '';
        const phaseStr = (obj.id === 'mercury' || obj.id === 'venus' || obj.id === 'mars') && Number.isFinite(obj.illumination)
            ? ` · ${Math.round(obj.illumination * 100)}% lit`
            : '';
        const kind = obj.dwarf ? 'Dwarf planet' : 'Planet';
        return `${kind} · ${obj.distAU.toFixed(2)} AU · Mag ${obj.mag.toFixed(1)}${sizeStr}${phaseStr}`;
    }
    if (obj.type === 'comet') {
        const magStr = Number.isFinite(obj.mag) ? ` · Mag ${obj.mag.toFixed(1)}` : '';
        return `Comet${magStr}`;
    }
    if (obj.type === 'moon') {
        const distStr = Number.isFinite(obj.distKm) ? ` · ${Math.round(obj.distKm).toLocaleString()} km` : '';
        const noteStr = obj.distanceNote ? ` · ${obj.distanceNote}` : '';
        return `${obj.phaseName} · ${Math.round(obj.illumination * 100)}%${distStr}${noteStr}`;
    }
    if (obj.type === 'solar') {
        const distStr = Number.isFinite(obj.distAU) ? ` · ${obj.distAU.toFixed(3)} AU` : '';
        return `Local G-type main-sequence star${distStr}`;
    }
    return '';
}

function getConstellationScreenData(con) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const pts = [];
    const maxSeg = Math.max(Math.max(state.width, state.height) * 1.15, state.screenScale * 1.8);
    const W = state.width;
    const H = state.height;

    for (const poly of (con.linesVec || [])) {
        let prev = null;
        for (const v of poly) {
            const p = projectJ2000(v[0], v[1], v[2]);
            if (p) {
                pts.push(p);
                if (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) < maxSeg) {
                    pts.push([prev[0] * 0.75 + p[0] * 0.25, prev[1] * 0.75 + p[1] * 0.25]);
                    pts.push([(prev[0] + p[0]) * 0.5, (prev[1] + p[1]) * 0.5]);
                    pts.push([prev[0] * 0.25 + p[0] * 0.75, prev[1] * 0.25 + p[1] * 0.75]);
                }
            }
            prev = p;
        }
    }
    const cp = projectJ2000(con.x, con.y, con.z);
    if (cp) pts.push(cp);

    let anyVisible = false;
    for (const [px, py] of pts) {
        if (px >= -40 && px <= W + 40 && py >= -40 && py <= H + 40) {
            anyVisible = true;
            const cx = clamp(px, 0, W);
            const cy = clamp(py, 0, H);
            if (cx < minX) minX = cx;
            if (cy < minY) minY = cy;
            if (cx > maxX) maxX = cx;
            if (cy > maxY) maxY = cy;
        }
    }
    if (!anyVisible) return null;
    return { minX, minY, maxX, maxY, pts };
}

function positionConstellationPopup(con) {
    if (!starPopEl || starPopEl.hidden) return false;
    const data = getConstellationScreenData(con);
    if (!data) return false;

    const w = starPopEl.offsetWidth || 278;
    const h = starPopEl.offsetHeight || 310;
    const pad = 12;
    const gap = 18;
    const topBound = 108;
    const rightBound = Math.max(pad + w, state.width - 58);
    const bottomBound = Math.max(topBound + h, state.height - (state.width <= 768 ? 60 : 14));
    const maxLeft = Math.max(pad, rightBound - w);
    const maxTop = Math.max(topBound, bottomBound - h);

    const midX = (data.minX + data.maxX) * 0.5;
    const midY = (data.minY + data.maxY) * 0.5;

    const candidates = [
        { side: 'right',  left: data.maxX + gap,     top: midY - h * 0.5 },
        { side: 'left',   left: data.minX - w - gap, top: midY - h * 0.5 },
        { side: 'bottom', left: midX - w * 0.5,      top: data.maxY + gap },
        { side: 'top',    left: midX - w * 0.5,      top: data.minY - h - gap },
        { side: 'bl',     left: pad,                 top: maxTop },
        { side: 'tl',     left: pad,                 top: topBound },
        { side: 'br',     left: maxLeft,             top: maxTop },
        { side: 'tr',     left: maxLeft,             top: topBound },
    ];

    const bx1 = data.minX - 8;
    const by1 = data.minY - 8;
    const bx2 = data.maxX + 8;
    const by2 = data.maxY + 8;
    const prevSide = state.quickPop?.lastSide || null;

    let best = null;
    let bestScore = Infinity;

    for (let i = 0; i < candidates.length; i++) {
        const c = candidates[i];
        const left = clamp(c.left, pad, maxLeft);
        const top = clamp(c.top, topBound, maxTop);
        const right = left + w;
        const bottom = top + h;

        let lineHits = 0;
        for (const [px, py] of data.pts) {
            if (px >= left - 8 && px <= right + 8 && py >= top - 8 && py <= bottom + 8) {
                lineHits += 1;
            }
        }

        const ox = Math.max(0, Math.min(right, bx2) - Math.max(left, bx1));
        const oy = Math.max(0, Math.min(bottom, by2) - Math.max(top, by1));
        const overlapRatio = (ox * oy) / Math.max(1, w * h);

        const pcx = left + w * 0.5;
        const pcy = top + h * 0.5;
        const distNorm = Math.hypot(pcx - midX, pcy - midY) / Math.max(state.width, state.height);
        const sideOrderPenalty = i >= 4 ? 0.08 : i * 0.005;
        const hysteresisBonus = (c.side === prevSide) ? -0.025 : 0;

        const score = lineHits * 10 + overlapRatio * 4 + distNorm * 0.15 + sideOrderPenalty + hysteresisBonus;
        if (score < bestScore) {
            bestScore = score;
            best = { left, top, side: c.side };
        }
    }

    if (best) {
        if (state.quickPop) state.quickPop.lastSide = best.side;
        starPopEl.style.transform = `translate3d(${Math.round(best.left)}px, ${Math.round(best.top)}px, 0)`;
    }
    return true;
}

function positionQuickPopup(x, y) {
    if (!starPopEl || starPopEl.hidden) return;
    const w = starPopEl.offsetWidth || 244;
    const h = starPopEl.offsetHeight || 228;
    const pad = 10;
    const offset = 16;
    const topBound = 108;
    const rightBound = Math.max(pad + w, state.width - 58);
    const bottomBound = Math.max(topBound + h, state.height - (state.width <= 768 ? 60 : 14));

    let left = x + offset;
    if (left + w > rightBound) {
        left = x - w - offset;
    }
    left = clamp(left, pad, Math.max(pad, rightBound - w));

    let top = y - h * 0.45;
    top = clamp(top, topBound, Math.max(topBound, bottomBound - h));

    starPopEl.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
}

function updateQuickPopupPosition() {
    if (!state.quickPop || !starPopEl) return;
    if (state.quickPop.pinned) {
        const w = starPopEl.offsetWidth || 244;
        const h = starPopEl.offsetHeight || 228;
        const pad = 8;
        const topBound = 64;
        const left = clamp(state.quickPop.pinned.left, pad, Math.max(pad, state.width - w - pad));
        const top = clamp(state.quickPop.pinned.top, topBound, Math.max(topBound, state.height - h - pad));
        state.quickPop.pinned.left = left;
        state.quickPop.pinned.top = top;
        starPopEl.style.visibility = '';
        starPopEl.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
        return;
    }
    const obj = state.quickPop.obj;
    if (obj.type === 'constellation') {
        const placed = positionConstellationPopup(obj);
        starPopEl.style.visibility = placed ? '' : 'hidden';
        return;
    }
    const p = projectObjectScreen(obj);
    if (!p || p[0] < -30 || p[0] > state.width + 30 || p[1] < -30 || p[1] > state.height + 30) {
        starPopEl.style.visibility = 'hidden';
        return;
    }
    starPopEl.style.visibility = '';
    positionQuickPopup(p[0], p[1]);
}

function makeDraggableByHeader(panelEl, handleEl, opts = {}) {
    if (!panelEl || !handleEl) return;
    const mode = opts.mode || 'position';
    const boundsEl = opts.boundsEl || stageEl;
    const pad = opts.pad ?? 8;
    const topPad = opts.topPad ?? 64;

    let activePointerId = null;
    let startClientX = 0;
    let startClientY = 0;
    let originLeft = 0;
    let originTop = 0;
    let moved = false;

    handleEl.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (e.target.closest('button, a, input, select, textarea, label')) return;
        e.preventDefault();
        e.stopPropagation();

        const panelRect = panelEl.getBoundingClientRect();
        const boundsRect = boundsEl.getBoundingClientRect();
        activePointerId = e.pointerId;
        startClientX = e.clientX;
        startClientY = e.clientY;
        originLeft = panelRect.left - boundsRect.left;
        originTop = panelRect.top - boundsRect.top;
        moved = false;

        panelEl.classList.add('cm-is-dragging-panel');
        try { handleEl.setPointerCapture(e.pointerId); } catch (err) {}
    });

    handleEl.addEventListener('pointermove', (e) => {
        if (activePointerId !== e.pointerId) return;
        const dx = e.clientX - startClientX;
        const dy = e.clientY - startClientY;
        if (!moved && Math.hypot(dx, dy) < 3) return;
        moved = true;

        const boundsRect = boundsEl.getBoundingClientRect();
        const w = panelEl.offsetWidth || 240;
        const h = panelEl.offsetHeight || 160;
        const maxLeft = Math.max(pad, boundsRect.width - w - pad);
        const maxTop = Math.max(topPad, boundsRect.height - h - pad);
        const nextLeft = clamp(originLeft + dx, pad, maxLeft);
        const nextTop = clamp(originTop + dy, topPad, maxTop);

        if (mode === 'transform') {
            panelEl.style.transform = `translate3d(${Math.round(nextLeft)}px, ${Math.round(nextTop)}px, 0)`;
        } else {
            panelEl.style.left = `${Math.round(nextLeft)}px`;
            panelEl.style.top = `${Math.round(nextTop)}px`;
            panelEl.style.right = 'auto';
            panelEl.style.bottom = 'auto';
            panelEl.style.transform = 'none';
        }
        if (typeof opts.onDrag === 'function') {
            opts.onDrag(nextLeft, nextTop);
        }
    });

    const endDrag = (e) => {
        if (activePointerId !== e.pointerId) return;
        activePointerId = null;
        panelEl.classList.remove('cm-is-dragging-panel');
        try {
            if (handleEl.hasPointerCapture(e.pointerId)) {
                handleEl.releasePointerCapture(e.pointerId);
            }
        } catch (err) {}
    };

    handleEl.addEventListener('pointerup', endDrag);
    handleEl.addEventListener('pointercancel', endDrag);
}

function closeQuickPopup(keepSelection = false) {
    state.quickPop = null;
    quickPopToken += 1;
    if (starPopEl) {
        starPopEl.hidden = true;
        starPopEl.style.visibility = '';
    }
    if (!keepSelection && !inspectorEl.classList.contains('is-open')) {
        state.selectedObject = null;
    }
}

async function loadSkyObjectInfo(obj) {
    const kind = obj.type === 'solar' ? 'solar' : obj.type;
    const code = obj.type === 'dso' ? (obj.id || '') : (obj.code || obj.con || '');
    const queryName = (obj.type === 'star' && obj.hasProperName === false && obj.bayer && obj.con)
        ? `${obj.bayer} ${obj.con}`
        : obj.name;

    const params = new URLSearchParams({
        v: '3',
        kind,
        name: queryName || '',
        code,
        ra: Number.isFinite(obj.ra) ? obj.ra.toFixed(4) : '',
        dec: Number.isFinite(obj.dec) ? obj.dec.toFixed(4) : '',
    });
    const cacheKey = params.toString();

    if (objectInfoCache.has(cacheKey)) {
        return objectInfoCache.get(cacheKey);
    }

    const res = await fetch(`api/sky_object.php?${cacheKey}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    objectInfoCache.set(cacheKey, data);
    return data;
}

function renderQuickPopupImage(obj, imageUrl, fullUrl = '', credit = '') {
    const fallbackCutout = getSkyCutoutUrl(obj);
    const initialUrl = imageUrl || fallbackCutout;
    quickPopLightboxUrl = '';
    quickPopLightboxCaption = '';

    if (!initialUrl) {
        popMediaEl.hidden = true;
        return;
    }

    const isCutoutPrimary = initialUrl === fallbackCutout && !imageUrl;
    const creditText = isCutoutPrimary ? 'DSS2 Color (CDS Aladin / SIMBAD)' : (credit || 'Wikimedia Commons');
    const displayName = popNameEl.textContent || obj.name;
    quickPopLightboxUrl = (!isCutoutPrimary && fullUrl) ? fullUrl : initialUrl;
    quickPopLightboxCaption = creditText ? `${displayName} - ${creditText}` : displayName;

    popMediaEl.hidden = false;
    popImgEl.hidden = true;
    popImgStatusEl.hidden = false;
    popImgStatusEl.textContent = 'Loading sky image...';

    let triedFallback = initialUrl === fallbackCutout;
    popImgEl.onload = () => {
        popImgStatusEl.hidden = true;
        popImgEl.hidden = false;
        updateQuickPopupPosition();
    };
    popImgEl.onerror = () => {
        if (!triedFallback && fallbackCutout) {
            triedFallback = true;
            quickPopLightboxUrl = fallbackCutout;
            quickPopLightboxCaption = `${popNameEl.textContent || obj.name} - DSS2 Color (CDS Aladin / SIMBAD)`;
            popImgEl.src = fallbackCutout;
            return;
        }
        quickPopLightboxUrl = '';
        popImgEl.hidden = true;
        popMediaEl.hidden = true;
        updateQuickPopupPosition();
    };
    popImgEl.alt = obj.name;
    popImgEl.title = 'Click to expand image';
    popImgEl.src = initialUrl;
}

function openQuickPopup(obj, screenX, screenY) {
    closePopovers();
    closeLeftDrawers();
    if (inspectorEl.classList.contains('is-open')) {
        inspectorEl.classList.remove('is-open');
        inspectorEl.setAttribute('aria-hidden', 'true');
    }

    const token = ++quickPopToken;
    state.selectedObject = obj;
    state.quickPop = { obj, token };

    starPopEl.classList.toggle('is-constellation', obj.type === 'constellation');
    popDotEl.style.background = getQuickDotColor(obj);
    popNameEl.textContent = obj.name;
    popCoordsEl.textContent = formatQuickCoords(obj);
    popDescEl.textContent = formatQuickDesc(obj, null);

    // Show immediate sky survey cutout for stars/DSOs or loading indicator for other objects
    const instantCutout = getSkyCutoutUrl(obj);
    if (instantCutout) {
        popMediaEl.hidden = false;
        popImgEl.hidden = true;
        popImgStatusEl.hidden = false;
        popImgStatusEl.textContent = 'Loading sky image...';
    } else {
        popMediaEl.hidden = false;
        popImgEl.hidden = true;
        popImgStatusEl.hidden = false;
        popImgStatusEl.textContent = 'Loading image...';
    }

    starPopEl.hidden = false;
    starPopEl.style.visibility = '';
    if (obj.type === 'constellation') {
        positionConstellationPopup(obj);
    } else {
        positionQuickPopup(screenX, screenY);
    }

    loadSkyObjectInfo(obj)
        .then((data) => {
            if (token !== quickPopToken || !state.quickPop) return;
            if (obj.type === 'star' && obj.hasProperName === false && data?.obs?.catalogId) {
                popNameEl.textContent = data.obs.catalogId.replace(/^\*\s*/, '');
            }
            popDescEl.textContent = formatQuickDesc(obj, data);
            renderQuickPopupImage(obj, data?.image || '', data?.imageFull || '', data?.credit || '');
        })
        .catch(() => {
            if (token !== quickPopToken || !state.quickPop) return;
            renderQuickPopupImage(obj, '', '', '');
        });
}

function renderObjectMediaAndObs(obj, data) {
    activeLightboxUrl = '';
    activeLightboxCaption = '';

    // Upgrade generic unnamed-star title if SIMBAD returned an official catalog ID
    if (obj.type === 'star' && obj.hasProperName === false && data?.obs?.catalogId) {
        inspTitleEl.textContent = data.obs.catalogId.replace(/^\*\s*/, '');
    }

    // Image + credit (with automatic DSS2 Color SIMBAD/Aladin fallback for stars & DSOs)
    const fallbackCutout = getSkyCutoutUrl(obj);
    const primaryImage = data?.image || fallbackCutout;
    if (primaryImage) {
        const isCutoutPrimary = primaryImage === fallbackCutout && !data?.image;
        const creditText = isCutoutPrimary ? 'DSS2 Color (CDS Aladin / SIMBAD)' : (data?.credit || 'Wikimedia Commons');
        const caption = creditText ? `${obj.name} - ${creditText}` : obj.name;
        activeLightboxUrl = (!isCutoutPrimary && data?.imageFull) ? data.imageFull : primaryImage;
        activeLightboxCaption = caption;

        let triedFallback = primaryImage === fallbackCutout;
        inspImgEl.onload = () => {
            inspPhotoStatusEl.hidden = true;
            inspImgEl.hidden = false;
        };
        inspImgEl.onerror = () => {
            if (!triedFallback && fallbackCutout) {
                triedFallback = true;
                activeLightboxUrl = fallbackCutout;
                activeLightboxCaption = `${obj.name} - DSS2 Color (CDS Aladin / SIMBAD)`;
                inspCreditEl.textContent = 'DSS2 Color (CDS Aladin / SIMBAD)';
                inspImgEl.src = fallbackCutout;
                return;
            }
            inspImgEl.hidden = true;
            inspPhotoStatusEl.hidden = false;
            inspPhotoStatusEl.textContent = 'Image preview could not be loaded.';
        };
        inspImgEl.src = primaryImage;
        inspImgEl.alt = obj.name;
        inspCreditEl.textContent = creditText;
        inspCreditEl.hidden = false;
    } else {
        inspImgEl.hidden = true;
        inspCreditEl.hidden = true;
        inspPhotoStatusEl.hidden = false;
        inspPhotoStatusEl.textContent = 'No image available for this object.';
    }

    // SIMBAD observation data facts
    inspObsEl.innerHTML = '';
    const obs = data?.obs || {};
    const obsRows = [
        ['Catalog ID', obs.catalogId],
        ['Object Class', obs.objectType],
        ['Spectral Type', obs.spectralType],
        ['Distance', obs.distance],
        ['Parallax', obs.parallax],
        ['Radial Vel.', obs.radialVel],
        ['V Magnitude', obs.vMag],
    ].filter(([, val]) => val && String(val).trim() !== '');

    if (obsRows.length) {
        for (const [label, val] of obsRows) {
            const div = document.createElement('div');
            const dt = document.createElement('dt');
            dt.textContent = label;
            const dd = document.createElement('dd');
            dd.textContent = val;
            div.appendChild(dt);
            div.appendChild(dd);
            inspObsEl.appendChild(div);
        }
        inspObsEl.hidden = false;
    } else {
        inspObsEl.hidden = true;
    }

    // Wikipedia summary blurb
    if (data && data.summary) {
        inspBlurbEl.textContent = data.summary;
        inspBlurbEl.hidden = false;
    } else {
        inspBlurbEl.hidden = true;
    }

    // Research links
    inspLinksEl.innerHTML = '';
    const links = [
        [data?.wikiUrl, 'Wikipedia', 'fas fa-book-open'],
        [data?.commonsUrl, 'Wikimedia', 'fas fa-images'],
        [data?.simbadUrl, 'SIMBAD', 'fas fa-satellite-dish'],
    ].filter(([href]) => Boolean(href));

    if (links.length) {
        for (const [href, label, icon] of links) {
            const a = document.createElement('a');
            a.className = 'cm-ext-link';
            a.href = href;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.innerHTML = `<i class="${icon}" aria-hidden="true"></i> ${label}`;
            inspLinksEl.appendChild(a);
        }
        inspLinksEl.hidden = false;
    } else {
        inspLinksEl.hidden = true;
    }
}

async function fetchObjectDetails(obj, token) {
    try {
        const data = await loadSkyObjectInfo(obj);
        if (token === inspFetchToken) {
            renderObjectMediaAndObs(obj, data);
        }
    } catch (err) {
        if (token === inspFetchToken) {
            const fallbackCutout = getSkyCutoutUrl(obj);
            if (fallbackCutout) {
                renderObjectMediaAndObs(obj, { image: fallbackCutout, credit: 'DSS2 Color (CDS Aladin / SIMBAD)' });
                return;
            }
            inspPhotoStatusEl.hidden = false;
            inspPhotoStatusEl.textContent = 'Could not load image or observation data.';
            inspImgEl.hidden = true;
            inspCreditEl.hidden = true;
            inspObsEl.hidden = true;
            inspBlurbEl.hidden = true;
            inspLinksEl.hidden = true;
        }
    }
}

function openInspector(obj) {
    closeQuickPopup(true);
    state.selectedObject = obj;
    closeLeftDrawers();

    inspTitleEl.textContent = obj.name;
    inspStarsWrap.hidden = true;
    inspStarsEl.innerHTML = '';

    // Reset media & observation slots while loading
    const token = ++inspFetchToken;
    activeLightboxUrl = '';
    activeLightboxCaption = '';
    inspImgEl.hidden = true;
    inspImgEl.removeAttribute('src');
    inspCreditEl.hidden = true;
    inspPhotoStatusEl.hidden = false;
    inspPhotoStatusEl.textContent = 'Loading Wikimedia image & observation data...';
    inspObsEl.hidden = true;
    inspObsEl.innerHTML = '';
    inspBlurbEl.hidden = true;
    inspBlurbEl.textContent = '';
    inspLinksEl.hidden = true;
    inspLinksEl.innerHTML = '';
    if (inspGlobeBtn) {
        const canGlobe = Boolean(solarGlobeCtrl && solarGlobeCtrl.supports(obj.id));
        inspGlobeBtn.hidden = !canGlobe;
        if (canGlobe) {
            inspGlobeBtn.innerHTML = `<i class="fas fa-globe" aria-hidden="true"></i> Explore ${obj.name} 3D Globe &amp; Landmarks`;
        }
    }

    if (obj.type === 'constellation') {
        inspSubEl.textContent = `${obj.en} · IAU ${obj.code}`;
        inspTipEl.textContent = obj.tip || `One of the 88 official IAU constellations (${obj.en}). Look for its main star pattern near ${formatRA(obj.ra)}, ${formatDec(obj.dec)}.`;
        if (obj.stars && obj.stars.length) {
            inspStarsWrap.hidden = false;
            for (const [starName, mag] of obj.stars) {
                const matchStar = state.stars.find((s) => s.name === starName);
                const tag = document.createElement(matchStar ? 'button' : 'span');
                tag.className = 'cm-star-tag';
                if (matchStar) {
                    tag.type = 'button';
                    tag.style.cursor = 'pointer';
                    tag.addEventListener('click', () => {
                        const starObj = { ...matchStar, hasProperName: true, type: 'star' };
                        openInspector(starObj);
                        if (!state.gyroActive) {
                            const aa = getObjectHorizontal(starObj);
                            state.panTarget = { az: aa.az, alt: clamp(aa.alt, -80, 88) };
                        }
                    });
                }
                tag.textContent = `${starName} (${mag.toFixed(1)}m)`;
                inspStarsEl.appendChild(tag);
            }
        }
    } else if (obj.type === 'star') {
        const conObj = state.constellations.find((c) => c.code === obj.con);
        inspSubEl.textContent = `Star · Mag ${obj.mag.toFixed(2)}${conObj ? ` · in ${conObj.name}` : ''}`;
        inspTipEl.textContent = obj.bayer
            ? `Bayer designation: ${obj.bayer} ${obj.con}. B-V color index ${obj.bv >= 0 ? '+' : ''}${obj.bv.toFixed(2)}.`
            : `Naked-eye star with apparent magnitude ${obj.mag.toFixed(2)}.`;
    } else if (obj.type === 'dso') {
        const kindMap = { gal: 'Galaxy', gc: 'Globular Cluster', oc: 'Open Cluster', neb: 'Nebula', pn: 'Planetary Nebula', dn: 'Dark Nebula' };
        inspSubEl.textContent = `${kindMap[obj.kind] || 'Deep Sky'} · ${obj.id} · Mag ${obj.mag.toFixed(1)}`;
        inspTipEl.textContent = obj.mag <= 4.5
            ? 'Visible to the naked eye under dark skies, and striking through binoculars.'
            : 'Best viewed with binoculars or a small telescope from a dark site.';
    } else if (obj.type === 'moon') {
        const pct = (obj.illumination * 100).toFixed(1);
        const distStr = Number.isFinite(obj.distKm) ? `${Math.round(obj.distKm).toLocaleString()} km` : '';
        const noteStr = obj.distanceNote ? ` · ${obj.distanceNote}` : '';
        inspSubEl.textContent = `${obj.phaseName} · ${pct}% Lit${distStr ? ` · ${distStr}` : ''}${noteStr}`;
        const diamStr = Number.isFinite(obj.angularDiameterArcmin) ? `${obj.angularDiameterArcmin.toFixed(1)}' (${(obj.angularDiameterArcmin / 60).toFixed(2)}°)` : '0.52°';
        const ageStr = Number.isFinite(obj.ageDays) ? `${obj.ageDays.toFixed(1)}d` : '';
        const relPct = Number.isFinite(obj.sizeRatio) ? ((obj.sizeRatio - 1) * 100) : 0;
        const relStr = Math.abs(relPct) >= 0.4 ? ` (${relPct > 0 ? '+' : ''}${relPct.toFixed(1)}% vs mean size)` : ' (near mean apparent size)';
        inspTipEl.textContent = `Apparent diameter ${diamStr}${relStr}${ageStr ? ` · Lunar age ${ageStr}` : ''}. Oriented to your live sky and illuminated toward the Sun.`;
    } else if (obj.type === 'solar') {
        const distStr = Number.isFinite(obj.distAU) ? ` · ${obj.distAU.toFixed(4)} AU` : '';
        inspSubEl.textContent = `Local Star · Daylight Reference${distStr}`;
        inspTipEl.textContent = 'Never look directly at the Sun without certified solar filters.';
    } else if (obj.type === 'planet') {
        const sizeStr = Number.isFinite(obj.angularDiameterArcsec) ? ` · ${obj.angularDiameterArcsec.toFixed(1)}"` : '';
        const phaseStr = (obj.id === 'mercury' || obj.id === 'venus' || obj.id === 'mars') && Number.isFinite(obj.illumination)
            ? ` · ${Math.round(obj.illumination * 100)}% Lit`
            : '';
        inspSubEl.textContent = `${obj.dwarf ? 'Dwarf planet' : 'Planet'} · ${obj.distAU.toFixed(2)} AU · Mag ${obj.mag.toFixed(1)}${sizeStr}${phaseStr}`;
        inspTipEl.textContent = obj.dwarf
            ? 'Dwarf planets follow their own orbits and are usually faint except Ceres near opposition.'
            : 'Planets wander along the Ecliptic band across the Zodiac constellations over weeks and years.';
    } else if (obj.type === 'comet') {
        const magStr = Number.isFinite(obj.mag) ? ` · Mag ${obj.mag.toFixed(1)}` : '';
        inspSubEl.textContent = `Comet · ${obj.designation || obj.name}${magStr}`;
        inspTipEl.textContent = obj.epoch
            ? `Position from the dashboard comet ephemeris dated ${obj.epoch}.`
            : 'Comet position from the dashboard comet catalog.';
    }

    updateInspectorLiveCoords();
    inspectorEl.classList.add('is-open');
    inspectorEl.setAttribute('aria-hidden', 'false');

    fetchObjectDetails(obj, token);
}

function updateInspectorLiveCoords() {
    const obj = state.selectedObject;
    if (!obj) return;
    const aa = getObjectHorizontal(obj);
    inspAzEl.textContent = `${Math.round(aa.az)}° ${compassLabel(aa.az)}`;
    inspAltEl.textContent = `${aa.alt >= 0 ? '+' : ''}${aa.alt.toFixed(1)}°`;
    inspRaEl.textContent = formatRA(obj.ra);
    inspDecEl.textContent = formatDec(obj.dec);

    const isUp = aa.alt >= 0;
    inspStatusEl.textContent = isUp ? 'Above Horizon' : 'Below Horizon';
    inspStatusEl.className = `cm-item-alt ${isUp ? 'is-up' : 'is-down'}`;
}

function getSpottedSet() {
    try {
        const arr = JSON.parse(localStorage.getItem(STORAGE_SPOTTED_KEY) || '[]');
        return new Set(Array.isArray(arr) ? arr : []);
    } catch (e) {
        return new Set();
    }
}

function getSpottedKey(obj) {
    if (!obj) return '';
    return `${obj.type || 'obj'}:${obj.code || obj.id || obj.name || ''}`;
}

function isObjectSpotted(obj) {
    const k = getSpottedKey(obj);
    return k ? getSpottedSet().has(k) : false;
}

function markObjectSpotted(obj) {
    const k = getSpottedKey(obj);
    if (!k) return;
    const set = getSpottedSet();
    set.add(k);
    try {
        localStorage.setItem(STORAGE_SPOTTED_KEY, JSON.stringify([...set]));
    } catch (e) {}
}

async function startCameraLayer(facing = state.camera.facing) {
    if (!cameraVideoEl) return false;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        state.layers.camera = false;
        syncLayerButtons();
        showToast('Live camera requires HTTPS and a camera-enabled browser.', 'err', 3800);
        return false;
    }
    if (state.camera.starting) return false;
    state.camera.starting = true;

    // Release any previous camera stream before opening a new one
    if (state.camera.stream) {
        state.camera.stream.getTracks().forEach((t) => t.stop());
        state.camera.stream = null;
    }

    try {
        let stream;
        try {
            stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
                audio: false,
            });
        } catch (firstErr) {
            if (firstErr && (firstErr.name === 'NotAllowedError' || firstErr.name === 'PermissionDeniedError')) {
                throw firstErr;
            }
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        state.camera.stream = stream;
        state.camera.facing = facing;
        state.camera.active = true;
        state.layers.camera = true;

        cameraVideoEl.srcObject = stream;
        cameraVideoEl.hidden = false;
        await cameraVideoEl.play().catch(() => {});

        readCamTrackOptics();
        syncCameraControlsVisibility();
        syncLayerButtons();
        return true;
    } catch (err) {
        state.camera.active = false;
        state.layers.camera = false;
        if (cameraVideoEl) {
            cameraVideoEl.srcObject = null;
            cameraVideoEl.hidden = true;
        }
        syncLayerButtons();
        const denied = err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
        let msg = 'Could not access device camera.';
        if (denied) {
            let permState = '';
            try {
                if (navigator.permissions && typeof navigator.permissions.query === 'function') {
                    const st = await navigator.permissions.query({ name: 'camera' });
                    permState = st?.state || '';
                }
            } catch (e) {}
            msg = permState === 'denied'
                ? 'Camera blocked in site/app settings. Enable Camera permission and retry.'
                : 'Camera permission denied. Allow camera access and try again.';
        }
        showToast(msg, 'err', 4200);
        return false;
    } finally {
        state.camera.starting = false;
    }
}

function stopCameraLayer(syncUi = true) {
    if (state.camera.stream) {
        state.camera.stream.getTracks().forEach((t) => t.stop());
        state.camera.stream = null;
    }
    if (cameraVideoEl) {
        cameraVideoEl.srcObject = null;
        cameraVideoEl.hidden = true;
    }
    state.camera.active = false;
    state.camera.startedByFind = false;
    state.layers.camera = false;
    syncCameraControlsVisibility();
    if (syncUi) syncLayerButtons();
}

window.addEventListener('pagehide', () => stopCameraLayer(false));

function syncFindModeControls() {
    const active = state.findMode.active && Boolean(state.guideTarget);
    if (guideModeBtn) {
        guideModeBtn.hidden = !active;
        guideModeBtn.classList.toggle('is-gyro', state.gyroActive);
    }
    if (guideModeLabelEl) {
        guideModeLabelEl.textContent = state.gyroActive ? 'Gyro' : 'Manual';
    }
    if (guideConfirmBtn) {
        guideConfirmBtn.hidden = !active;
    }
    if (guideConfirmLabelEl) {
        guideConfirmLabelEl.textContent = state.findMode.confirmed ? 'Confirmed' : 'Confirm';
    }
    if (guideIcoEl) {
        guideIcoEl.className = active
            ? (state.findMode.confirmed ? 'fas fa-check-circle cm-guide-ico' : 'fas fa-camera cm-guide-ico')
            : 'fas fa-crosshairs cm-guide-ico';
    }
}

function setGuideTarget(obj, panNow = true) {
    state.guideTarget = obj;
    state.findMode.active = false;
    state.findMode.confirmed = false;
    guidePillEl.hidden = false;
    syncFindModeControls();
    const aa = getObjectHorizontal(obj);
    if (panNow && !state.gyroActive) {
        state.panTarget = { az: aa.az, alt: clamp(aa.alt, -80, 88) };
    }
    if (aa.alt < 0) {
        showToast(`${obj.name} is currently below your horizon (${Math.round(aa.alt)}°). Tap "Best Time" to see when it rises.`, 'info', 4000);
    }
}

function startFindWithCamera(obj) {
    if (!obj) return;
    closeQuickPopup(true);
    closePopovers();
    closeLeftDrawers();
    if (inspectorEl.classList.contains('is-open')) {
        inspectorEl.classList.remove('is-open');
        inspectorEl.setAttribute('aria-hidden', 'true');
    }

    state.selectedObject = obj;
    state.guideTarget = obj;
    state.findMode.active = true;
    state.findMode.confirmed = isObjectSpotted(obj);
    state.findMode.confirmedUntilMs = 0;
    guidePillEl.hidden = false;

    // Match typical phone rear-camera FOV (~58 deg) when far outside normal lens range
    if (state.fov > 74 || state.fov < 26) {
        state.fovTarget = 58;
    }

    const aa = getObjectHorizontal(obj);
    if (!state.gyroActive) {
        state.panTarget = { az: aa.az, alt: clamp(aa.alt, -80, 88) };
    }

    // On mobile phones, also request Gyro Live inside this user gesture (auto-falls back to Manual if unavailable)
    const isMobileTouch = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    if (isMobileTouch && !state.gyroActive && typeof window.DeviceOrientationEvent !== 'undefined') {
        enableGyro();
    }

    syncFindModeControls();

    if (!state.camera.active) {
        state.camera.startedByFind = true;
        startCameraLayer('environment').then((ok) => {
            if (!ok) state.camera.startedByFind = false;
            syncFindModeControls();
        });
    }

    if (aa.alt < 0) {
        showToast(`${obj.name} is currently below your horizon (${Math.round(aa.alt)}°).`, 'info', 3800);
    }
}

function confirmFindTarget() {
    const obj = state.guideTarget;
    if (!obj) return;
    markObjectSpotted(obj);
    state.findMode.confirmed = true;
    state.findMode.confirmedUntilMs = performance.now() + 1600;
    syncFindModeControls();
    const aa = getObjectHorizontal(obj);
    showToast(
        `Confirmed ${obj.name} (Az ${Math.round(aa.az)}° ${compassLabel(aa.az)}, Alt ${aa.alt >= 0 ? '+' : ''}${aa.alt.toFixed(1)}°)`,
        'ok',
        3200
    );
}

function clearGuideTarget() {
    const shouldStopCam = state.findMode.active && state.camera.startedByFind;
    state.guideTarget = null;
    state.findMode.active = false;
    state.findMode.confirmed = false;
    state.findMode.confirmedUntilMs = 0;
    guidePillEl.hidden = true;
    guidePillEl.classList.remove('is-aligned', 'is-confirmed');
    syncFindModeControls();
    if (shouldStopCam) {
        stopCameraLayer(true);
    }
}

function closeLeftDrawers() {
    searchDrawer.classList.remove('is-open');
    searchDrawer.hidden = true;
    searchDrawer.setAttribute('aria-hidden', 'true');
    searchDrawer.style.left = '';
    searchDrawer.style.top = '';
    searchDrawer.style.right = '';
    searchDrawer.style.bottom = '';
    searchDrawer.style.transform = '';
    if (btnSearch) {
        btnSearch.classList.remove('is-active');
        btnSearch.setAttribute('aria-pressed', 'false');
    }
    locationDrawer.classList.remove('is-open');
    locationDrawer.setAttribute('aria-hidden', 'true');
    if (btnLocation) {
        btnLocation.classList.remove('is-active');
        btnLocation.setAttribute('aria-pressed', 'false');
    }
}

function closeDrawers(keepSelection = false) {
    closeLeftDrawers();
    closeQuickPopup(keepSelection);
    inspectorEl.classList.remove('is-open');
    inspectorEl.setAttribute('aria-hidden', 'true');
}

// Greek Bayer symbol -> [Full Name, SIMBAD 3-letter, extra aliases]
const GREEK_BAYER_MAP = {
    'α': ['Alpha', 'alf', 'alp'],
    'β': ['Beta', 'bet'],
    'γ': ['Gamma', 'gam'],
    'δ': ['Delta', 'del'],
    'ε': ['Epsilon', 'eps'],
    'ζ': ['Zeta', 'zet'],
    'η': ['Eta', 'eta'],
    'θ': ['Theta', 'tet', 'the'],
    'ι': ['Iota', 'iot'],
    'κ': ['Kappa', 'kap'],
    'λ': ['Lambda', 'lam'],
    'μ': ['Mu', 'miu'],
    'ν': ['Nu', 'niu'],
    'ξ': ['Xi', 'ksi'],
    'ο': ['Omicron', 'omi'],
    'π': ['Pi', 'pi'],
    'ρ': ['Rho', 'rho'],
    'σ': ['Sigma', 'sig'],
    'τ': ['Tau', 'tau'],
    'υ': ['Upsilon', 'ups'],
    'φ': ['Phi', 'phi'],
    'χ': ['Chi', 'chi'],
    'ψ': ['Psi', 'psi'],
    'ω': ['Omega', 'ome'],
};

const CON_GENITIVES = {
    And: 'Andromedae', Ant: 'Antliae', Aps: 'Apodis', Aqr: 'Aquarii', Aql: 'Aquilae',
    Ara: 'Arae', Ari: 'Arietis', Aur: 'Aurigae', Boo: 'Bootis', Cae: 'Caeli',
    Cam: 'Camelopardalis', Cnc: 'Cancri', CVn: 'Canum Venaticorum', CMa: 'Canis Majoris', CMi: 'Canis Minoris',
    Cap: 'Capricorni', Car: 'Carinae', Cas: 'Cassiopeiae', Cen: 'Centauri', Cep: 'Cephei',
    Cet: 'Ceti', Cha: 'Chamaeleontis', Cir: 'Circini', Col: 'Columbae', Com: 'Comae Berenices',
    CrA: 'Coronae Australis', CrB: 'Coronae Borealis', Crv: 'Corvi', Crt: 'Crateris', Cru: 'Crucis',
    Cyg: 'Cygni', Del: 'Delphini', Dor: 'Doradus', Dra: 'Draconis', Equ: 'Equulei',
    Eri: 'Eridani', For: 'Fornacis', Gem: 'Geminorum', Gru: 'Gruis', Her: 'Herculis',
    Hor: 'Horologii', Hya: 'Hydrae', Hyi: 'Hydri', Ind: 'Indi', Lac: 'Lacertae',
    Leo: 'Leonis', LMi: 'Leonis Minoris', Lep: 'Leporis', Lib: 'Librae', Lup: 'Lupi',
    Lyn: 'Lyncis', Lyr: 'Lyrae', Men: 'Mensae', Mic: 'Microscopii', Mon: 'Monocerotis',
    Mus: 'Muscae', Nor: 'Normae', Oct: 'Octantis', Oph: 'Ophiuchi', Ori: 'Orionis',
    Pav: 'Pavonis', Peg: 'Pegasi', Per: 'Persei', Phe: 'Phoenicis', Pic: 'Pictoris',
    Psc: 'Piscium', PsA: 'Piscis Austrini', Pup: 'Puppis', Pyx: 'Pyxidis', Ret: 'Reticuli',
    Sge: 'Sagittae', Sgr: 'Sagittarii', Sco: 'Scorpii', Scl: 'Sculptoris', Sct: 'Scuti',
    Ser: 'Serpentis', Sex: 'Sextantis', Tau: 'Tauri', Tel: 'Telescopii', Tri: 'Trianguli',
    TrA: 'Trianguli Australis', Tuc: 'Tucanae', UMa: 'Ursae Majoris', UMi: 'Ursae Minoris', Vel: 'Velorum',
    Vir: 'Virginis', Vol: 'Volantis', Vul: 'Vulpeculae',
};

function normalizeSearchText(str) {
    return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]/g, (ch) => '1234567890'['¹²³⁴⁵⁶⁷⁸⁹⁰'.indexOf(ch)])
        .toLowerCase()
        .replace(/[^a-z0-9α-ω\s]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function parseBayerDesignation(bayer) {
    if (!bayer) return null;
    const raw = String(bayer).trim();
    const first = raw[0];
    const num = raw.slice(1).replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]/g, (ch) => '1234567890'['¹²³⁴⁵⁶⁷⁸⁹⁰'.indexOf(ch)]);
    const greek = GREEK_BAYER_MAP[first];
    if (greek) {
        return {
            symbol: raw,
            full: num ? `${greek[0]}${num}` : greek[0],
            fullBase: greek[0],
            simbad: num ? `${greek[1]}${num}` : greek[1],
            simbadBase: greek[1],
            aliases: [raw, ...greek.map((g) => (num ? `${g}${num}` : g)), ...greek],
        };
    }
    return {
        symbol: raw,
        full: raw,
        fullBase: raw,
        simbad: raw,
        simbadBase: raw,
        aliases: [raw],
    };
}

function levenshteinWithin(a, b, maxDist) {
    if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
    const m = a.length;
    const n = b.length;
    let prev = new Array(n + 1);
    let curr = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
        curr[0] = i;
        let rowMin = curr[0];
        const ca = a.charCodeAt(i - 1);
        for (let j = 1; j <= n; j++) {
            const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
            const v = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
            curr[j] = v;
            if (v < rowMin) rowMin = v;
        }
        if (rowMin > maxDist) return maxDist + 1;
        const tmp = prev;
        prev = curr;
        curr = tmp;
    }
    return prev[n];
}

function makeSearchEntry(kind, tag, title, sub, phrases, obj, mag = 0) {
    const normPhrases = [];
    const wordSet = new Set();
    for (const ph of phrases) {
        const n = normalizeSearchText(ph);
        if (!n) continue;
        if (!normPhrases.includes(n)) normPhrases.push(n);
        for (const w of n.split(' ')) {
            if (w) wordSet.add(w);
        }
    }
    return {
        kind,
        tag,
        title,
        sub,
        phrases: normPhrases,
        words: [...wordSet],
        obj,
        mag,
    };
}

function buildSearchIndex() {
    const entries = [];
    const conMap = new Map();

    // 1. All 88 constellations
    for (const c of state.constellations) {
        const gen = CON_GENITIVES[c.code] || '';
        conMap.set(c.code, { name: c.name, en: c.en, gen });
        entries.push(makeSearchEntry(
            'constellations',
            'CON',
            c.name,
            `${c.en} · IAU ${c.code}`,
            [c.name, c.en, c.code, gen, `${c.name} constellation`],
            c,
            c.rank === 1 ? -1 : 1,
        ));
    }

    // 2. All named AND Bayer-designated stars (~2,000+ stars)
    for (const s of state.stars) {
        if (!s.name && !s.bayer) continue;
        const conInfo = conMap.get(s.con) || { name: s.con || '', en: '', gen: CON_GENITIVES[s.con] || '' };
        const parsed = parseBayerDesignation(s.bayer);
        const bayerCode = s.bayer && s.con ? `${s.bayer} ${s.con}` : (s.bayer || '');
        const simbadCode = parsed && s.con ? `${parsed.simbad} ${s.con}` : '';
        const fullGen = parsed && conInfo.gen ? `${parsed.full} ${conInfo.gen}` : '';
        const fullNom = parsed && conInfo.name ? `${parsed.full} ${conInfo.name}` : '';

        const title = s.name
            ? (bayerCode ? `${s.name} · ${bayerCode}` : s.name)
            : (bayerCode || `Star (${s.mag.toFixed(1)}m)`);

        const subParts = [];
        if (fullGen) subParts.push(fullGen);
        else if (conInfo.name) subParts.push(conInfo.name);
        if (simbadCode && simbadCode.toLowerCase() !== bayerCode.toLowerCase()) subParts.push(simbadCode);
        subParts.push(`Mag ${s.mag.toFixed(1)}`);

        const phrases = [];
        if (s.name) phrases.push(s.name);
        if (bayerCode) phrases.push(bayerCode);
        if (simbadCode) phrases.push(simbadCode);
        if (fullGen) phrases.push(fullGen);
        if (fullNom) phrases.push(fullNom);
        if (parsed && s.con) {
            for (const al of parsed.aliases) {
                phrases.push(`${al} ${s.con}`);
                if (conInfo.gen) phrases.push(`${al} ${conInfo.gen}`);
                if (conInfo.name) phrases.push(`${al} ${conInfo.name}`);
            }
        }
        if (conInfo.name) phrases.push(conInfo.name);
        if (conInfo.gen) phrases.push(conInfo.gen);
        if (s.con) phrases.push(s.con);

        const starObj = {
            ...s,
            name: s.name || bayerCode || simbadCode || `Star (${s.mag.toFixed(1)}m)`,
            hasProperName: Boolean(s.name),
            type: 'star',
        };

        entries.push(makeSearchEntry('stars', 'STAR', title, subParts.join(' · '), phrases, starObj, s.mag));
    }

    // 3. Deep Sky Objects
    for (const d of state.dsos) {
        const compactId = String(d.id || '').replace(/\s+/g, '');
        const spacedId = String(d.id || '').replace(/^([A-Za-z]+)(\d+)/, '$1 $2');
        const phrases = [d.name, d.id, compactId, spacedId, `${d.id} ${d.name}`, d.ngc || ''];
        entries.push(makeSearchEntry(
            'dsos',
            'DSO',
            d.id === d.name ? d.name : `${d.id} · ${d.name}`,
            `Deep Sky · Mag ${d.mag.toFixed(1)}`,
            phrases,
            d,
            d.mag,
        ));
    }

    state.searchIndex = entries;
}

function scoreSearchEntry(qNorm, qTokens, entry) {
    let bestPhraseBonus = 0;
    for (const ph of entry.phrases) {
        if (ph === qNorm) {
            bestPhraseBonus = Math.max(bestPhraseBonus, 320);
        } else if (ph.startsWith(qNorm)) {
            bestPhraseBonus = Math.max(bestPhraseBonus, 200);
        } else if (qNorm.length >= 3 && ph.includes(qNorm)) {
            bestPhraseBonus = Math.max(bestPhraseBonus, 110);
        }
    }

    let tokenScore = 0;
    for (const tok of qTokens) {
        let bestTok = 0;
        const maxDist = tok.length >= 7 ? 2 : tok.length >= 4 ? 1 : 0;
        for (const w of entry.words) {
            if (w === tok) {
                bestTok = 100;
                break;
            }
            if (w.startsWith(tok)) {
                if (80 > bestTok) bestTok = 80;
            } else if (tok.length >= 3 && w.includes(tok)) {
                if (55 > bestTok) bestTok = 55;
            } else if (maxDist > 0 && w.length >= 3) {
                const dist = levenshteinWithin(tok, w, maxDist);
                if (dist <= maxDist) {
                    const fScore = dist === 1 ? 42 : 26;
                    if (fScore > bestTok) bestTok = fScore;
                }
            }
        }
        if (bestTok === 0) return 0;
        tokenScore += bestTok;
    }

    // Prefer bright / primary objects on equal text match
    const magBonus = clamp((6 - (Number.isFinite(entry.mag) ? entry.mag : 3)) * 1.5, 0, 14);
    return bestPhraseBonus + tokenScore + magBonus;
}

function selectSearchItem(item) {
    if (!item) return;
    if (item.obj?.lookup) {
        const exists = state.lookupObjects.some((o) => o.id === item.obj.id);
        if (!exists) state.lookupObjects.push(item.obj);
    }
    closeLeftDrawers();
    openInspector(item.obj);
    setGuideTarget(item.obj, true);
}

function scheduleCatalogLookup() {
    const q = searchInput.value.trim();
    if (state.searchLookupTimer) {
        clearTimeout(state.searchLookupTimer);
        state.searchLookupTimer = 0;
    }
    if (q.length < 3) {
        state.searchLookupPending = false;
        return;
    }
    const localHits = state.searchRenderedItems.length;
    if (localHits >= 3 && !/^j\s*\d{4}/i.test(q)) {
        state.searchLookupPending = false;
        return;
    }
    state.searchLookupPending = true;
    state.searchLookupTimer = setTimeout(() => runCatalogLookup(q), 380);
}

async function runCatalogLookup(q) {
    if (searchInput.value.trim() !== q) return;
    state.searchLookupQuery = q;
    try {
        const resp = await fetch(`api/sky_search.php?q=${encodeURIComponent(q)}`);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();
        if (searchInput.value.trim() !== q) return;
        const rows = Array.isArray(data.results) ? data.results : [];
        const next = [];
        for (const row of rows) {
            if (!Number.isFinite(row.ra) || !Number.isFinite(row.dec)) continue;
            next.push(lookupToObject(row, q));
        }
        const selected = state.selectedObject?.lookup ? state.selectedObject : null;
        state.lookupObjects = next;
        if (selected && !state.lookupObjects.some((o) => o.id === selected.id)) {
            state.lookupObjects.push(selected);
        }
    } catch (err) {
        console.error('Catalog lookup failed:', err);
    } finally {
        if (searchInput.value.trim() === q) {
            state.searchLookupPending = false;
            renderSearchList();
        }
    }
}

function updateSearchKbdHighlight() {
    const rows = searchResultsEl.querySelectorAll('.cm-srow');
    rows.forEach((row, idx) => {
        row.classList.toggle('is-kbd', idx === state.searchKbdIdx);
        if (idx === state.searchKbdIdx) {
            row.scrollIntoView({ block: 'nearest' });
        }
    });
}

function renderSearchList() {
    const rawQ = searchInput.value.trim();
    const qNorm = normalizeSearchText(rawQ);
    const qTokens = qNorm ? qNorm.split(' ').filter(Boolean) : [];
    const filter = state.searchFilter;

    if (searchClearBtn) {
        searchClearBtn.hidden = !rawQ;
    }

    // Combine static catalog index with live Solar System bodies
    const solarEntries = state.solarSystem.map((b) => makeSearchEntry(
        'planets',
        'PLANET',
        b.name,
        b.type === 'moon'
            ? `${b.phaseName} (${Math.round(b.illumination * 100)}%)${b.distanceNote ? ` · ${b.distanceNote}` : ''}`
            : (b.type === 'solar' ? 'Star · Solar System' : `${b.dwarf ? 'Dwarf planet' : 'Planet'} · Mag ${b.mag.toFixed(1)}`),
        [b.name, b.type === 'solar' ? 'sun sol' : (b.dwarf ? 'dwarf planet' : 'planet solar system'), b.phaseName || ''],
        b,
        b.type === 'solar' ? -26 : (b.type === 'moon' ? -12 : -2),
    ));

    const cometEntries = state.comets.map((c) => makeSearchEntry(
        'comets',
        'COMET',
        c.name,
        `Comet${Number.isFinite(c.mag) && c.mag < 90 ? ` · Mag ${c.mag.toFixed(1)}` : ''}`,
        [c.name, c.designation, 'comet'],
        c,
        Number.isFinite(c.mag) ? c.mag : 8,
    ));

    const lookupEntries = state.lookupObjects.map((o) => makeSearchEntry(
        o.type === 'dso' ? 'dsos' : 'stars',
        'FIND',
        o.name,
        `${o.otype || 'Catalog object'} · SIMBAD`,
        [o.name, o.id, o.query || '', String(o.name || '').replace(/\s+/g, '')],
        o,
        Number.isFinite(o.mag) ? o.mag : 10,
    ));

    const pool = [...solarEntries, ...cometEntries, ...lookupEntries, ...state.searchIndex];
    let scored = [];

    for (const entry of pool) {
        if (filter !== 'all' && filter !== 'visible' && entry.kind !== filter) continue;

        let score = 0;
        if (qTokens.length) {
            score = scoreSearchEntry(qNorm, qTokens, entry);
            if (score <= 0) continue;
        }

        const aa = getObjectHorizontal(entry.obj);
        if (filter === 'visible' && aa.alt < 5) continue;

        scored.push({
            ...entry,
            alt: aa.alt,
            az: aa.az,
            score,
        });
    }

    if (qTokens.length) {
        scored.sort((a, b) => {
            if (Math.abs(b.score - a.score) > 0.5) return b.score - a.score;
            if ((b.alt >= 0) !== (a.alt >= 0)) return b.alt >= 0 ? 1 : -1;
            return b.alt - a.alt;
        });
    } else if (filter === 'constellations') {
        scored.sort((a, b) => a.title.localeCompare(b.title));
    } else if (filter === 'stars') {
        scored.sort((a, b) => a.mag - b.mag);
    } else if (filter === 'planets') {
        // Keep natural Solar System order (Sun, Moon, Mercury..Neptune)
    } else if (filter === 'dsos') {
        scored.sort((a, b) => b.alt - a.alt);
    } else if (filter === 'visible') {
        scored.sort((a, b) => b.alt - a.alt);
    } else {
        // 'all' with empty query: show visible highlights first (planets, bright constellations, top stars, DSOs)
        const kindWeight = { planets: 3, comets: 3, constellations: 2, dsos: 1, stars: 0 };
        scored.sort((a, b) => {
            const aUp = a.alt >= 5 ? 1 : 0;
            const bUp = b.alt >= 5 ? 1 : 0;
            if (bUp !== aUp) return bUp - aUp;
            if (kindWeight[b.kind] !== kindWeight[a.kind]) return kindWeight[b.kind] - kindWeight[a.kind];
            if (a.kind === 'stars') return a.mag - b.mag;
            return b.alt - a.alt;
        });
    }

    const totalMatches = scored.length;
    const shown = scored.slice(0, 80);
    state.searchRenderedItems = shown;
    state.searchKbdIdx = qTokens.length && shown.length ? 0 : -1;

    if (searchCountEl) {
        searchCountEl.textContent = totalMatches ? `${totalMatches}` : '';
    }

    searchResultsEl.innerHTML = '';
    if (!shown.length) {
        searchResultsEl.innerHTML = state.searchLookupPending
            ? '<li class="cm-srow-empty">Looking up catalog name...</li>'
            : '<li class="cm-srow-empty">No matching sky objects. Try a constellation, star, M42, comet, or catalog name such as J1407 B.</li>';
        return;
    }

    const tagClass = {
        constellations: 'is-con',
        stars: 'is-star',
        planets: 'is-planet',
        dsos: 'is-dso',
        comets: 'is-comet',
    };

    const frag = document.createDocumentFragment();
    shown.forEach((item, idx) => {
        const li = document.createElement('li');
        li.className = `cm-srow${idx === state.searchKbdIdx ? ' is-kbd' : ''}`;
        li.setAttribute('role', 'option');
        const isUp = item.alt >= 0;
        li.innerHTML = `
            <span class="cm-kind-tag ${tagClass[item.kind] || 'is-star'}">${item.tag}</span>
            <div class="cm-srow-main">
                <span class="cm-srow-title">${escapeHtml(item.title)}</span>
                <span class="cm-srow-sub">${escapeHtml(item.sub)}</span>
            </div>
            <span class="cm-srow-alt ${isUp ? 'is-up' : 'is-down'}">${isUp ? '+' : ''}${Math.round(item.alt)}° ${compassLabel(item.az)}</span>
        `;
        li.addEventListener('click', () => selectSearchItem(item));
        frag.appendChild(li);
    });
    searchResultsEl.appendChild(frag);
}

// =====================================================================
// Wire Up Controls & Event Listeners
// =====================================================================
function syncPhotoUI() {
    if (photoOptsEl) {
        photoOptsEl.hidden = !state.layers.photos;
    }
    if (photoSurveysEl) {
        photoSurveysEl.querySelectorAll('.cm-survey-btn').forEach((btn) => {
            btn.classList.toggle('is-active', btn.dataset.survey === state.photo.survey);
        });
    }
    if (photoOpacityInput) {
        photoOpacityInput.value = String(state.photo.opacity);
    }
    if (photoOpacityVal) {
        photoOpacityVal.textContent = `${Math.round(state.photo.opacity)}%`;
    }
    if (state.layers.photos) {
        ensureSkyPhotoTexture(state.photo.survey);
    } else {
        updatePhotoStatusLabel();
    }
}

function syncLayerButtons() {
    document.querySelectorAll('#cm-layers-row .cm-layer-btn').forEach((btn) => {
        const key = btn.dataset.layer;
        const on = Boolean(state.layers[key]);
        btn.classList.toggle('is-on', on);
        btn.setAttribute('aria-pressed', String(on));
    });
    syncPhotoUI();
    syncStyleUI();
}

function closePopovers() {
    state.openPop = null;
    Object.values(popovers).forEach((el) => {
        if (el) {
            el.hidden = true;
            el.style.left = '';
            el.style.top = '';
            el.style.right = '';
            el.style.bottom = '';
            el.style.transform = '';
        }
    });
    document.querySelectorAll('[data-pop]').forEach((btn) => {
        btn.classList.remove('is-active');
        btn.setAttribute('aria-expanded', 'false');
    });
}

const STORAGE_TOOLBOX_POS_KEY = 'cm_toolbox_pos_v1';
let toolboxSuppressClick = false;

function getToolboxBounds() {
    const sw = stageEl ? stageEl.clientWidth : window.innerWidth;
    const sh = stageEl ? stageEl.clientHeight : window.innerHeight;
    const bw = toolboxEl ? (toolboxEl.offsetWidth || 38) : 38;
    const bh = toolboxEl ? (toolboxEl.offsetHeight || 38) : 38;
    return {
        minX: 8,
        maxX: Math.max(8, sw - bw - 8),
        minY: 30,
        maxY: Math.max(30, sh - bh - 12),
        sw,
        sh,
        bw,
        bh,
    };
}

function updateToolboxQuadrant(x, y, b) {
    if (!toolboxEl) return;
    const centerX = x + b.bw * 0.5;
    const openLeft = centerX < b.sw * 0.5;
    const trayW = toolboxTrayEl ? (toolboxTrayEl.offsetWidth || 224) : 224;
    const trayH = toolboxTrayEl ? (toolboxTrayEl.offsetHeight || 255) : 255;
    const spaceBelow = b.sh - (y + b.bh + 14);
    const openUp = spaceBelow < trayH && y > trayH * 0.6;
    toolboxEl.classList.toggle('is-left', openLeft);
    toolboxEl.classList.toggle('is-bottom', openUp);

    if (toolboxTrayEl) {
        if (openLeft) {
            const overflowR = (x + trayW) - (b.sw - 8);
            toolboxTrayEl.style.left = overflowR > 0 ? `${Math.round(-overflowR)}px` : '0px';
            toolboxTrayEl.style.right = 'auto';
        } else {
            const overflowL = 8 - (x + b.bw - trayW);
            toolboxTrayEl.style.right = overflowL > 0 ? `${Math.round(-overflowL)}px` : '0px';
            toolboxTrayEl.style.left = 'auto';
        }
    }
}

function applyToolboxPosition(x, y, persist = false) {
    if (!toolboxEl) return;
    const b = getToolboxBounds();
    const cx = clamp(x, b.minX, b.maxX);
    const cy = clamp(y, b.minY, b.maxY);
    toolboxEl.classList.add('is-positioned');
    toolboxEl.style.left = `${Math.round(cx)}px`;
    toolboxEl.style.top = `${Math.round(cy)}px`;
    updateToolboxQuadrant(cx, cy, b);

    if (persist) {
        const spanX = Math.max(1, b.maxX - b.minX);
        const spanY = Math.max(1, b.maxY - b.minY);
        const rx = clamp((cx - b.minX) / spanX, 0, 1);
        const ry = clamp((cy - b.minY) / spanY, 0, 1);
        try {
            localStorage.setItem(STORAGE_TOOLBOX_POS_KEY, JSON.stringify({ rx, ry }));
        } catch (e) {}
    }
}

function restoreToolboxPosition() {
    if (!toolboxEl) return;
    try {
        const raw = localStorage.getItem(STORAGE_TOOLBOX_POS_KEY);
        if (!raw) return;
        const pos = JSON.parse(raw);
        if (!pos || !Number.isFinite(pos.rx) || !Number.isFinite(pos.ry)) return;
        const b = getToolboxBounds();
        const x = b.minX + clamp(pos.rx, 0, 1) * (b.maxX - b.minX);
        const y = b.minY + clamp(pos.ry, 0, 1) * (b.maxY - b.minY);
        applyToolboxPosition(x, y, false);
    } catch (e) {}
}

function setToolboxOpen(open) {
    state.toolboxOpen = Boolean(open);
    if (toolboxEl) {
        if (state.toolboxOpen && toolboxEl.classList.contains('is-positioned')) {
            const b = getToolboxBounds();
            const curX = parseFloat(toolboxEl.style.left) || b.maxX;
            const curY = parseFloat(toolboxEl.style.top) || b.minY;
            updateToolboxQuadrant(curX, curY, b);
        }
        toolboxEl.classList.toggle('is-open', state.toolboxOpen);
    }
    if (toolboxToggleBtn) toolboxToggleBtn.setAttribute('aria-expanded', String(state.toolboxOpen));
    if (toolboxTrayEl) toolboxTrayEl.setAttribute('aria-hidden', String(!state.toolboxOpen));
}

if (toolboxToggleBtn && toolboxEl) {
    const drag = {
        active: false,
        moved: false,
        pointerId: null,
        startClientX: 0,
        startClientY: 0,
        originX: 0,
        originY: 0,
        lastX: 0,
        lastY: 0,
    };

    toolboxToggleBtn.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        e.stopPropagation();
        const stageRect = (stageEl || document.body).getBoundingClientRect();
        const btnRect = toolboxEl.getBoundingClientRect();
        drag.active = true;
        drag.moved = false;
        drag.pointerId = e.pointerId;
        drag.startClientX = e.clientX;
        drag.startClientY = e.clientY;
        drag.originX = btnRect.left - stageRect.left;
        drag.originY = btnRect.top - stageRect.top;
        drag.lastX = drag.originX;
        drag.lastY = drag.originY;
        try { toolboxToggleBtn.setPointerCapture(e.pointerId); } catch (err) {}
    });

    toolboxToggleBtn.addEventListener('pointermove', (e) => {
        if (!drag.active || e.pointerId !== drag.pointerId) return;
        const dx = e.clientX - drag.startClientX;
        const dy = e.clientY - drag.startClientY;
        if (!drag.moved && Math.hypot(dx, dy) > 5) {
            drag.moved = true;
            toolboxEl.classList.add('is-dragging');
            if (state.toolboxOpen) setToolboxOpen(false);
        }
        if (drag.moved) {
            e.preventDefault();
            e.stopPropagation();
            drag.lastX = drag.originX + dx;
            drag.lastY = drag.originY + dy;
            applyToolboxPosition(drag.lastX, drag.lastY, false);
        }
    });

    const finishToolboxDrag = (e) => {
        if (!drag.active || e.pointerId !== drag.pointerId) return;
        drag.active = false;
        try { toolboxToggleBtn.releasePointerCapture(e.pointerId); } catch (err) {}
        toolboxEl.classList.remove('is-dragging');
        if (drag.moved) {
            applyToolboxPosition(drag.lastX, drag.lastY, true);
            toolboxSuppressClick = true;
            setTimeout(() => { toolboxSuppressClick = false; }, 120);
        }
    };

    toolboxToggleBtn.addEventListener('pointerup', finishToolboxDrag);
    toolboxToggleBtn.addEventListener('pointercancel', finishToolboxDrag);

    toolboxToggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (toolboxSuppressClick) {
            toolboxSuppressClick = false;
            return;
        }
        if (!state.toolboxOpen) closePopovers();
        setToolboxOpen(!state.toolboxOpen);
    });

    window.addEventListener('resize', () => {
        if (toolboxEl.classList.contains('is-positioned')) {
            restoreToolboxPosition();
        }
    });

    restoreToolboxPosition();
}

function togglePopover(name) {
    if (state.openPop === name) {
        closePopovers();
        return;
    }
    closePopovers();
    closeDrawers(true);
    setToolboxOpen(false);
    const target = popovers[name];
    if (!target) return;
    target.hidden = false;
    state.openPop = name;
    document.querySelectorAll(`[data-pop="${name}"]`).forEach((btn) => {
        btn.classList.add('is-active');
        btn.setAttribute('aria-expanded', 'true');
    });
}

document.querySelectorAll('[data-pop]').forEach((btn) => {
    btn.addEventListener('click', () => togglePopover(btn.dataset.pop));
});
document.querySelectorAll('[data-close-pop]').forEach((btn) => {
    btn.addEventListener('click', closePopovers);
});

document.querySelectorAll('#cm-layers-row .cm-layer-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
        const key = btn.dataset.layer;
        if (key === 'camera') {
            if (state.camera.active) {
                stopCameraLayer(true);
            } else {
                state.camera.startedByFind = false;
                startCameraLayer(state.camera.facing);
            }
            return;
        }
        state.layers[key] = !state.layers[key];
        if (key === 'art' && state.layers.art) ensureConstellationArtMeta();
        saveLayers();
        syncLayerButtons();
    });
});

document.getElementById('cm-layers-none')?.addEventListener('click', () => {
    if (state.camera.active) stopCameraLayer(false);
    for (const key of Object.keys(state.layers)) {
        state.layers[key] = false;
    }
    saveLayers();
    syncLayerButtons();
});

document.getElementById('cm-layers-default')?.addEventListener('click', () => {
    if (state.camera.active) stopCameraLayer(false);
    Object.assign(state.layers, DEFAULT_LAYERS);
    state.style.magLimit = DEFAULT_STYLE.magLimit;
    saveLayers();
    saveStyle();
    syncLayerButtons();
});

if (cameraOpacityInput) {
    cameraOpacityInput.addEventListener('input', () => {
        state.camera.opacity = clamp(parseInt(cameraOpacityInput.value, 10) || 85, 20, 100);
        if (cameraOpacityVal) cameraOpacityVal.textContent = `${state.camera.opacity}%`;
    });
}
if (cameraFlipBtn) {
    cameraFlipBtn.addEventListener('click', () => {
        if (!state.camera.active) return;
        const nextFacing = state.camera.facing === 'environment' ? 'user' : 'environment';
        startCameraLayer(nextFacing);
    });
}

if (magLimitInput) {
    magLimitInput.addEventListener('input', () => {
        updateStyle({ magLimit: clamp(parseFloat(magLimitInput.value), 0.0, 6.0) });
    });
    magLimitInput.addEventListener('dblclick', () => {
        updateStyle({ magLimit: DEFAULT_STYLE.magLimit });
    });
}
if (magResetBtn) {
    magResetBtn.addEventListener('click', () => {
        updateStyle({ magLimit: DEFAULT_STYLE.magLimit });
    });
}
if (magTicksEl) {
    magTicksEl.querySelectorAll('.cm-mag-tick').forEach((btn) => {
        btn.addEventListener('click', () => {
            const val = parseFloat(btn.dataset.mag);
            if (Number.isFinite(val)) {
                updateStyle({ magLimit: clamp(val, 0.0, 6.0) });
            }
        });
    });
}

if (photoSurveysEl) {
    photoSurveysEl.querySelectorAll('.cm-survey-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const key = btn.dataset.survey;
            if (!key || !PHOTO_SURVEY_LABELS[key]) return;
            state.photo.survey = key;
            savePhotoSettings();
            syncPhotoUI();
        });
    });
}

if (artOpacityInput) {
    artOpacityInput.addEventListener('input', () => {
        updateStyle({ artOpacity: clamp(parseInt(artOpacityInput.value, 10) || DEFAULT_STYLE.artOpacity, 10, 85) });
    });
}

if (photoOpacityInput) {
    photoOpacityInput.addEventListener('input', () => {
        state.photo.opacity = clamp(parseInt(photoOpacityInput.value, 10) || 80, 20, 100);
        savePhotoSettings();
        if (photoOpacityVal) photoOpacityVal.textContent = `${state.photo.opacity}%`;
    });
}

// Constellation styling controls
function updateStyle(patch) {
    Object.assign(state.style, patch);
    saveStyle();
    syncStyleUI();
}

document.querySelectorAll('#cm-line-swatches .cm-color-dot').forEach((btn) => {
    btn.addEventListener('click', () => updateStyle({ lineColor: btn.dataset.color }));
});
lineColorInput.addEventListener('input', () => updateStyle({ lineColor: lineColorInput.value }));
lineWidthInput.addEventListener('input', () => updateStyle({ lineWidth: parseFloat(lineWidthInput.value) }));
lineOpacityInput.addEventListener('input', () => updateStyle({ lineOpacity: parseInt(lineOpacityInput.value, 10) }));

document.querySelectorAll('#cm-label-swatches .cm-color-dot').forEach((btn) => {
    btn.addEventListener('click', () => updateStyle({ labelColor: btn.dataset.color }));
});
labelColorInput.addEventListener('input', () => updateStyle({ labelColor: labelColorInput.value }));
labelSizeInput.addEventListener('input', () => updateStyle({ labelSize: parseInt(labelSizeInput.value, 10) }));

document.querySelectorAll('#cm-label-format .cm-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => updateStyle({ labelFormat: btn.dataset.format }));
});
starScaleInput.addEventListener('input', () => updateStyle({ starScale: parseFloat(starScaleInput.value) }));

onlyConstStarsBtn.addEventListener('click', () => {
    state.layers.bgStars = !state.layers.bgStars;
    saveLayers();
    syncLayerButtons();
});

document.getElementById('cm-style-reset').addEventListener('click', () => {
    state.style = { ...DEFAULT_STYLE };
    saveStyle();
    syncStyleUI();
    showToast('Constellation styling reset to defaults.', 'ok', 2000);
});

btnGyro.addEventListener('click', () => {
    if (state.gyroActive) {
        disableGyro(true);
    } else {
        enableGyro();
    }
});

// Compass trim calibration controls
function setTrim(val) {
    state.compassTrimDeg = clamp(Math.round(val), -90, 90);
    trimSlider.value = String(state.compassTrimDeg);
    trimValEl.textContent = `${state.compassTrimDeg > 0 ? '+' : ''}${state.compassTrimDeg}°`;
    try { localStorage.setItem(STORAGE_TRIM_KEY, String(state.compassTrimDeg)); } catch (e) {}
}
trimSlider.addEventListener('input', () => setTrim(Number(trimSlider.value)));
document.getElementById('cm-trim-minus').addEventListener('click', () => setTrim(state.compassTrimDeg - 5));
document.getElementById('cm-trim-plus').addEventListener('click', () => setTrim(state.compassTrimDeg + 5));
document.getElementById('cm-trim-reset').addEventListener('click', () => setTrim(0));

// Night vision red light mode
btnNight.addEventListener('click', () => {
    state.nightRed = !state.nightRed;
    document.body.classList.toggle('cm-night-red', state.nightRed);
    btnNight.classList.toggle('is-active', state.nightRed);
    btnNight.setAttribute('aria-pressed', String(state.nightRed));
    applyCamFx();
    applyLbFx();
});

// Hide UI / Clean Sky mode (fade out all HUD overlays until double-tap)
function setUiHidden(hidden, announce = true) {
    state.uiHidden = Boolean(hidden);
    stageEl.classList.toggle('is-ui-hidden', state.uiHidden);
    if (btnHideUi) {
        btnHideUi.classList.toggle('is-active', state.uiHidden);
        btnHideUi.setAttribute('aria-pressed', String(state.uiHidden));
    }
    if (state.uiHidden) {
        closePopovers();
        closeDrawers(true);
        setToolboxOpen(false);
        if (announce) {
            showToast('UI hidden · Double-tap sky to restore', 'info', 2600);
        }
    }
}

if (btnHideUi) {
    btnHideUi.addEventListener('click', () => setUiHidden(!state.uiHidden, true));
}

function settleViewportAfterFullscreen() {
    try { window.scrollTo(0, 0); } catch (e) {}
    handleResize();
    if (toolboxEl && toolboxEl.classList.contains('is-positioned')) {
        restoreToolboxPosition();
    }
    setTimeout(() => {
        try { window.scrollTo(0, 0); } catch (e) {}
        handleResize();
        if (toolboxEl && toolboxEl.classList.contains('is-positioned')) {
            restoreToolboxPosition();
        }
    }, 160);
    setTimeout(() => {
        try { window.scrollTo(0, 0); } catch (e) {}
        handleResize();
        if (toolboxEl && toolboxEl.classList.contains('is-positioned')) {
            restoreToolboxPosition();
        }
    }, 380);
}

// Fullscreen toggle
btnFullscreen.addEventListener('click', () => {
    const isFs = Boolean(document.fullscreenElement || stageEl.classList.contains('is-fs'));
    if (!isFs) {
        if (stageEl.requestFullscreen) {
            stageEl.requestFullscreen().catch(() => stageEl.classList.add('is-fs'));
        } else {
            stageEl.classList.add('is-fs');
        }
        btnFullscreen.setAttribute('aria-pressed', 'true');
    } else {
        if (document.fullscreenElement && document.exitFullscreen) {
            document.exitFullscreen().catch(() => {});
        }
        stageEl.classList.remove('is-fs');
        btnFullscreen.setAttribute('aria-pressed', 'false');
    }
    settleViewportAfterFullscreen();
});
document.addEventListener('fullscreenchange', () => {
    const on = Boolean(document.fullscreenElement);
    if (!on) stageEl.classList.remove('is-fs');
    btnFullscreen.setAttribute('aria-pressed', String(on));
    settleViewportAfterFullscreen();
});
if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
        handleResize();
        if (toolboxEl && toolboxEl.classList.contains('is-positioned')) {
            restoreToolboxPosition();
        }
    });
}

// Zoom & Zenith buttons
document.getElementById('cm-zoom-in').addEventListener('click', () => {
    state.fovTarget = null;
    state.fov = clamp(state.fov * 0.72, MIN_FOV, MAX_FOV);
});
document.getElementById('cm-zoom-out').addEventListener('click', () => {
    state.fovTarget = null;
    state.fov = clamp(state.fov * 1.38, MIN_FOV, MAX_FOV);
});
document.getElementById('cm-aim-zenith').addEventListener('click', () => {
    if (state.gyroActive) disableGyro(false);
    state.panTarget = { az: state.az, alt: 85 };
});

// Month stepper (< Month >)
function stepMonth(delta) {
    stopPlayback();
    const d = new Date(state.viewDate.getTime());
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + delta);
    const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, maxDay));
    setCustomDate(d);
}

monthPrevBtn?.addEventListener('click', () => stepMonth(-1));
monthNextBtn?.addEventListener('click', () => stepMonth(1));
monthSelectEl?.addEventListener('change', () => {
    stopPlayback();
    const targetMonth = Number(monthSelectEl.value);
    if (!Number.isFinite(targetMonth)) return;
    const d = new Date(state.viewDate.getTime());
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(targetMonth);
    const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, maxDay));
    setCustomDate(d);
});

// Date input & year steppers
dateInput.addEventListener('change', () => {
    if (!dateInput.value) return;
    stopPlayback();
    const [y, m, day] = dateInput.value.split('-').map(Number);
    if (!y || !m || !day) return;
    const d = new Date(state.viewDate.getTime());
    d.setFullYear(y, m - 1, day);
    setCustomDate(d);
});

document.getElementById('cm-year-prev').addEventListener('click', () => {
    stopPlayback();
    const d = new Date(state.viewDate.getTime());
    d.setFullYear(d.getFullYear() - 1);
    setCustomDate(d);
});

document.getElementById('cm-year-next').addEventListener('click', () => {
    stopPlayback();
    const d = new Date(state.viewDate.getTime());
    d.setFullYear(d.getFullYear() + 1);
    setCustomDate(d);
});

// Time slider
timeSlider.addEventListener('input', () => {
    stopPlayback();
    const mins = Number(timeSlider.value);
    const d = new Date(state.viewDate.getTime());
    d.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
    setCustomDate(d);
});

// Quick 21:00 night & Live Now buttons
document.getElementById('cm-btn-night-hour').addEventListener('click', () => {
    stopPlayback();
    const d = new Date(state.viewDate.getTime());
    d.setHours(21, 0, 0, 0);
    setCustomDate(d);
});

document.getElementById('cm-btn-live').addEventListener('click', () => {
    stopPlayback();
    state.isLive = true;
    state.viewDate = new Date();
    syncTimeUI();
    showToast('Synced to live local time.', 'ok', 2000);
});

// Timelapse play buttons
playNightBtn.addEventListener('click', () => {
    if (state.playMode === 'night') {
        stopPlayback();
    } else {
        stopPlayback();
        state.isLive = false;
        state.playMode = 'night';
        playNightBtn.setAttribute('aria-pressed', 'true');
        playNightBtn.classList.add('is-active');
    }
    syncTimeUI();
});

playYearBtn.addEventListener('click', () => {
    if (state.playMode === 'year') {
        stopPlayback();
    } else {
        stopPlayback();
        state.isLive = false;
        state.playMode = 'year';
        playYearBtn.setAttribute('aria-pressed', 'true');
        playYearBtn.classList.add('is-active');
    }
    syncTimeUI();
});

// Search palette events (draggable by header + keyboard navigation)
if (searchDrawer) {
    makeDraggableByHeader(searchDrawer, searchDrawer.querySelector('.cm-search-head'), {
        mode: 'position',
        boundsEl: stageEl,
        topPad: 64,
    });
}
btnSearch.addEventListener('click', () => {
    const opening = !searchDrawer.classList.contains('is-open');
    closePopovers();
    closeLeftDrawers();
    setToolboxOpen(false);
    if (opening) {
        searchDrawer.hidden = false;
        searchDrawer.classList.add('is-open');
        searchDrawer.setAttribute('aria-hidden', 'false');
        btnSearch.classList.add('is-active');
        btnSearch.setAttribute('aria-pressed', 'true');
        renderSearchList();
        searchInput.focus();
        searchInput.select();
    }
});
document.getElementById('cm-search-close').addEventListener('click', closeLeftDrawers);
if (searchClearBtn) {
    searchClearBtn.addEventListener('click', () => {
        searchInput.value = '';
        renderSearchList();
        searchInput.focus();
    });
}
searchInput.addEventListener('input', () => {
    renderSearchList();
    scheduleCatalogLookup();
});
searchInput.addEventListener('keydown', (e) => {
    const count = state.searchRenderedItems.length;
    if (e.key === 'ArrowDown' && count) {
        e.preventDefault();
        state.searchKbdIdx = (state.searchKbdIdx + 1) % count;
        updateSearchKbdHighlight();
    } else if (e.key === 'ArrowUp' && count) {
        e.preventDefault();
        state.searchKbdIdx = (state.searchKbdIdx - 1 + count) % count;
        updateSearchKbdHighlight();
    } else if (e.key === 'Enter' && count) {
        e.preventDefault();
        const pick = state.searchRenderedItems[Math.max(0, state.searchKbdIdx)];
        if (pick) selectSearchItem(pick);
    } else if (e.key === 'Escape') {
        e.preventDefault();
        closeLeftDrawers();
    }
});
searchTabsEl.querySelectorAll('.cm-stab').forEach((btn) => {
    btn.addEventListener('click', () => {
        state.searchFilter = btn.dataset.filter;
        searchTabsEl.querySelectorAll('.cm-stab').forEach((b) => {
            const on = b === btn;
            b.classList.toggle('is-active', on);
            b.setAttribute('aria-selected', String(on));
        });
        renderSearchList();
    });
});

// Location drawer events
btnLocation.addEventListener('click', () => {
    const opening = !locationDrawer.classList.contains('is-open');
    closePopovers();
    closeLeftDrawers();
    setToolboxOpen(false);
    if (opening) {
        locationDrawer.classList.add('is-open');
        locationDrawer.setAttribute('aria-hidden', 'false');
        btnLocation.classList.add('is-active');
        btnLocation.setAttribute('aria-pressed', 'true');
    }
});
document.getElementById('cm-location-close').addEventListener('click', closeLeftDrawers);
document.getElementById('cm-gps-refresh').addEventListener('click', () => {
    requestGPS(false);
    closeLeftDrawers();
});
cityForm.addEventListener('submit', (e) => {
    e.preventDefault();
    searchCity(cityInput.value);
});
coordsForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const lat = parseFloat(latInput.value);
    const lon = parseFloat(lonInput.value);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        showToast('Enter valid latitude (-90 to 90) and longitude (-180 to 180).', 'err', 3500);
        return;
    }
    setObserverLocation(lat, lon, `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`, true);
    closeLeftDrawers();
});
document.querySelectorAll('#cm-presets button').forEach((btn) => {
    btn.addEventListener('click', () => {
        setObserverLocation(parseFloat(btn.dataset.lat), parseFloat(btn.dataset.lon), btn.dataset.name, true);
        closeLeftDrawers();
    });
});

// Quick Popup, Inspector & Lightbox events
if (starPopEl) {
    makeDraggableByHeader(starPopEl, starPopEl.querySelector('.cm-star-pop-head'), {
        mode: 'transform',
        boundsEl: stageEl,
        topPad: 64,
        onDrag: (left, top) => {
            if (state.quickPop) {
                state.quickPop.pinned = { left, top };
            }
        },
    });
}
Object.values(popovers).forEach((popEl) => {
    if (popEl && !popEl.classList.contains('cm-popover-left-rail')) {
        makeDraggableByHeader(popEl, popEl.querySelector('.cm-pop-head'), {
            mode: 'position',
            boundsEl: stageEl,
            topPad: 64,
        });
    }
});
if (quizPanelEl) {
    makeDraggableByHeader(quizPanelEl, quizPanelEl.querySelector('.cm-quiz-head'), {
        mode: 'position',
        boundsEl: stageEl,
        topPad: 64,
    });
}
if (lbFxPanelEl && lightboxEl) {
    makeDraggableByHeader(lbFxPanelEl, lbFxPanelEl.querySelector('.cm-lb-fx-head'), {
        mode: 'position',
        boundsEl: lightboxEl,
        topPad: 12,
    });
}
if (camFxPanelEl && stageEl) {
    makeDraggableByHeader(camFxPanelEl, camFxPanelEl.querySelector('.cm-lb-fx-head'), {
        mode: 'position',
        boundsEl: stageEl,
        topPad: 44,
    });
}
if (popCloseBtn) {
    popCloseBtn.addEventListener('click', () => closeQuickPopup(true));
}
if (popFindBtn) {
    popFindBtn.addEventListener('click', () => {
        if (state.quickPop?.obj) {
            startFindWithCamera(state.quickPop.obj);
        }
    });
}
if (popMoreBtn) {
    popMoreBtn.addEventListener('click', () => {
        if (state.quickPop?.obj) {
            openInspector(state.quickPop.obj);
        }
    });
}
if (popImgEl) {
    popImgEl.addEventListener('click', () => {
        if (quickPopLightboxUrl) {
            openLightbox(quickPopLightboxUrl, quickPopLightboxCaption);
        } else if (state.quickPop?.obj) {
            openInspector(state.quickPop.obj);
        }
    });
}

inspImgEl.addEventListener('click', () => {
    if (activeLightboxUrl) openLightbox(activeLightboxUrl, activeLightboxCaption);
});
lightboxCloseBtn.addEventListener('click', closeLightbox);

// Lightbox wheel zoom, drag pan, pinch zoom & double-click zoom
const lbPointers = new Map();
let lbPinchStartDist = 0;
let lbPinchStartScale = 1;
let lbLastDragX = 0;
let lbLastDragY = 0;
let lbDragged = false;

if (lightboxStageEl) {
    lightboxStageEl.addEventListener('wheel', (e) => {
        if (lightboxEl.hidden) return;
        e.preventDefault();
        const rect = lightboxStageEl.getBoundingClientRect();
        const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
        zoomLightboxAt(lbView.scale * factor, e.clientX - rect.left, e.clientY - rect.top);
    }, { passive: false });

    lightboxStageEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        lightboxStageEl.setPointerCapture(e.pointerId);
        lbPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (lbPointers.size === 1) {
            lbLastDragX = e.clientX;
            lbLastDragY = e.clientY;
            lbDragged = false;
            lightboxStageEl.classList.add('is-drag');
        } else if (lbPointers.size === 2) {
            const pts = [...lbPointers.values()];
            lbPinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
            lbPinchStartScale = lbView.scale;
            lbDragged = true;
        }
    });

    lightboxStageEl.addEventListener('pointermove', (e) => {
        if (!lbPointers.has(e.pointerId)) return;
        const prev = lbPointers.get(e.pointerId);
        lbPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (lbPointers.size === 2) {
            const pts = [...lbPointers.values()];
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
            const rect = lightboxStageEl.getBoundingClientRect();
            const midX = (pts[0].x + pts[1].x) * 0.5 - rect.left;
            const midY = (pts[0].y + pts[1].y) * 0.5 - rect.top;
            zoomLightboxAt(lbPinchStartScale * (dist / lbPinchStartDist), midX, midY);
        } else if (lbPointers.size === 1) {
            const dx = e.clientX - lbLastDragX;
            const dy = e.clientY - lbLastDragY;
            if (Math.hypot(e.clientX - prev.x, e.clientY - prev.y) > 2) lbDragged = true;
            lbLastDragX = e.clientX;
            lbLastDragY = e.clientY;
            lbView.x += dx;
            lbView.y += dy;
            paintLightboxTransform();
        }
    });

    const endLbPointer = (e) => {
        lbPointers.delete(e.pointerId);
        if (lbPointers.size === 1) {
            const rem = [...lbPointers.values()][0];
            lbLastDragX = rem.x;
            lbLastDragY = rem.y;
        } else if (lbPointers.size === 0) {
            lightboxStageEl.classList.remove('is-drag');
        }
    };
    lightboxStageEl.addEventListener('pointerup', endLbPointer);
    lightboxStageEl.addEventListener('pointercancel', endLbPointer);

    lightboxStageEl.addEventListener('dblclick', (e) => {
        const rect = lightboxStageEl.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        if (Math.abs(lbView.scale - lbView.fitScale) < 0.08) {
            zoomLightboxAt(Math.max(2.2, lbView.fitScale * 2.2), px, py);
        } else {
            fitLightbox(false);
        }
    });

    // Click empty backdrop (without dragging) closes lightbox
    lightboxStageEl.addEventListener('click', (e) => {
        if (!lbDragged && e.target === lightboxStageEl) {
            closeLightbox();
        }
    });
}

// Persistent Dashboard Lightbox Toolbar Controls
const lbCenter = () => ({
    x: (lightboxStageEl?.clientWidth || window.innerWidth) * 0.5,
    y: (lightboxStageEl?.clientHeight || window.innerHeight) * 0.5,
});

lbZoomInBtn?.addEventListener('click', () => {
    const c = lbCenter();
    zoomLightboxAt(lbView.scale * 1.3, c.x, c.y);
});
lbZoomOutBtn?.addEventListener('click', () => {
    const c = lbCenter();
    zoomLightboxAt(lbView.scale / 1.3, c.x, c.y);
});
lbOneToOneBtn?.addEventListener('click', () => {
    const c = lbCenter();
    zoomLightboxAt(1, c.x, c.y);
});
lbResetBtn?.addEventListener('click', () => fitLightbox(true));
lbRotLeftBtn?.addEventListener('click', () => {
    lbView.rot = (lbView.rot - 90) % 360;
    paintLightboxTransform();
});
lbRotRightBtn?.addEventListener('click', () => {
    lbView.rot = (lbView.rot + 90) % 360;
    paintLightboxTransform();
});
lbFlipXBtn?.addEventListener('click', () => {
    lbView.flipX *= -1;
    paintLightboxTransform();
});
lbFlipYBtn?.addEventListener('click', () => {
    lbView.flipY *= -1;
    paintLightboxTransform();
});

// Radio Galaxy Explorer Image Style Dropdown & FX Panel Controls
lbStyleSelect?.addEventListener('change', () => {
    const val = lbStyleSelect.value;
    if (val === 'default') {
        applyLbFxPresetValues(null, 'default');
    } else if (val.startsWith('builtin:')) {
        const preset = LB_FX_BUILTINS[Number(val.slice(8))];
        if (preset) applyLbFxPresetValues(preset.values, val);
    } else if (val.startsWith('saved:')) {
        const saved = readSavedFxPresets();
        const preset = saved[Number(val.slice(6))];
        if (preset) applyLbFxPresetValues(preset.values, val);
    }
});

lbFxToggleBtn?.addEventListener('click', () => {
    setLbFxPanelOpen(lbFxPanelEl.hidden);
});
lbFxCloseBtn?.addEventListener('click', () => setLbFxPanelOpen(false));
lbFxResetBtn?.addEventListener('click', () => applyLbFxPresetValues(null, 'default'));

lbFxSaveBtn?.addEventListener('click', () => {
    if (!lbFxSaveRowEl) return;
    lbFxSaveRowEl.hidden = !lbFxSaveRowEl.hidden;
    if (!lbFxSaveRowEl.hidden && lbFxNameInput) {
        lbFxNameInput.value = '';
        lbFxNameInput.focus();
    }
});

const commitSaveLbPreset = () => {
    const name = (lbFxNameInput?.value || '').trim();
    if (!name) return;
    const saved = readSavedFxPresets().filter((p) => p.name.toLowerCase() !== name.toLowerCase());
    saved.push({ name, values: { ...lbFx } });
    writeSavedFxPresets(saved);
    lbActivePreset = `saved:${saved.length - 1}`;
    if (lbFxSaveRowEl) lbFxSaveRowEl.hidden = true;
    syncLbStyleDropdown();
    syncCamStyleDropdown();
    showToast(`Saved image style "${name}".`, 'ok', 2200);
};
lbFxSaveOkBtn?.addEventListener('click', commitSaveLbPreset);
lbFxNameInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); commitSaveLbPreset(); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); lbFxSaveRowEl.hidden = true; }
});

lbFxDelBtn?.addEventListener('click', () => {
    if (!lbActivePreset.startsWith('saved:')) return;
    const idx = Number(lbActivePreset.slice(6));
    const saved = readSavedFxPresets();
    if (idx < 0 || idx >= saved.length) return;
    const removed = saved.splice(idx, 1)[0];
    writeSavedFxPresets(saved);
    lbActivePreset = lbFxIsNeutral() ? 'default' : 'custom';
    syncLbStyleDropdown();
    syncCamStyleDropdown();
    showToast(`Deleted preset "${removed.name}".`, 'info', 2000);
});

// Camera Layer Image Controls (Edit/Pan/Zoom, Rotate/Flip, Focus & Shared JS Image Filters)
camEditBtn?.addEventListener('click', () => setCamEditMode(!camView.editMode));
camRefocusBtn?.addEventListener('click', () => triggerCamRefocus(undefined, undefined, false));
camSwitchLensBtn?.addEventListener('click', () => {
    if (!state.camera.active) return;
    const nextFacing = state.camera.facing === 'environment' ? 'user' : 'environment';
    startCameraLayer(nextFacing);
});
camZoomInBtn?.addEventListener('click', () => zoomCamAt(camView.scale * 1.3));
camZoomOutBtn?.addEventListener('click', () => zoomCamAt(camView.scale / 1.3));
camOneToOneBtn?.addEventListener('click', () => zoomCamAt(1));
camResetBtn?.addEventListener('click', () => resetCamView(true));
camRotLeftBtn?.addEventListener('click', () => {
    camView.rot = (camView.rot - 90) % 360;
    paintCamTransform();
});
camRotRightBtn?.addEventListener('click', () => {
    camView.rot = (camView.rot + 90) % 360;
    paintCamTransform();
});
camFlipXBtn?.addEventListener('click', () => {
    camView.flipX *= -1;
    paintCamTransform();
});
camFlipYBtn?.addEventListener('click', () => {
    camView.flipY *= -1;
    paintCamTransform();
});

camStyleSelect?.addEventListener('change', () => {
    const val = camStyleSelect.value;
    if (val === 'default') {
        applyCamFxPresetValues(null, 'default');
    } else if (val.startsWith('builtin:')) {
        const preset = LB_FX_BUILTINS[Number(val.slice(8))];
        if (preset) applyCamFxPresetValues(preset.values, val);
    } else if (val.startsWith('saved:')) {
        const saved = readSavedFxPresets();
        const preset = saved[Number(val.slice(6))];
        if (preset) applyCamFxPresetValues(preset.values, val);
    }
});

camFxToggleBtn?.addEventListener('click', () => setCamFxPanelOpen(camFxPanelEl.hidden));
camFxCloseBtn?.addEventListener('click', () => setCamFxPanelOpen(false));
camFxResetBtn?.addEventListener('click', () => applyCamFxPresetValues(null, 'default'));

camFxSaveBtn?.addEventListener('click', () => {
    if (!camFxSaveRowEl) return;
    camFxSaveRowEl.hidden = !camFxSaveRowEl.hidden;
    if (!camFxSaveRowEl.hidden && camFxNameInput) {
        camFxNameInput.value = '';
        camFxNameInput.focus();
    }
});

const commitSaveCamPreset = () => {
    const name = (camFxNameInput?.value || '').trim();
    if (!name) return;
    const saved = readSavedFxPresets().filter((p) => p.name.toLowerCase() !== name.toLowerCase());
    saved.push({ name, values: { ...camFx } });
    writeSavedFxPresets(saved);
    camActivePreset = `saved:${saved.length - 1}`;
    if (camFxSaveRowEl) camFxSaveRowEl.hidden = true;
    syncCamStyleDropdown();
    syncLbStyleDropdown();
    showToast(`Saved camera style "${name}".`, 'ok', 2200);
};
camFxSaveOkBtn?.addEventListener('click', commitSaveCamPreset);
camFxNameInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); commitSaveCamPreset(); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); camFxSaveRowEl.hidden = true; }
});

camFxDelBtn?.addEventListener('click', () => {
    if (!camActivePreset.startsWith('saved:')) return;
    const idx = Number(camActivePreset.slice(6));
    const saved = readSavedFxPresets();
    if (idx < 0 || idx >= saved.length) return;
    const removed = saved.splice(idx, 1)[0];
    writeSavedFxPresets(saved);
    camActivePreset = camFxIsNeutral() ? 'default' : 'custom';
    syncCamStyleDropdown();
    syncLbStyleDropdown();
    showToast(`Deleted preset "${removed.name}".`, 'info', 2000);
});

// Direct Pan / Zoom / Pinch / Tap-to-Focus interaction when "Edit Cam" mode is active
if (camEditOverlayEl) {
    const camPtrs = new Map();
    let camDragMoved = false;
    let camPinchDist = 0;
    let camLastX = 0;
    let camLastY = 0;

    camEditOverlayEl.addEventListener('pointerdown', (e) => {
        if (!camView.editMode) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        try { camEditOverlayEl.setPointerCapture(e.pointerId); } catch (_) {}
        camPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (camPtrs.size === 1) {
            camDragMoved = false;
            camLastX = e.clientX;
            camLastY = e.clientY;
            camEditOverlayEl.classList.add('is-dragging');
        } else if (camPtrs.size === 2) {
            const pts = [...camPtrs.values()];
            camPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
            camDragMoved = true;
        }
    });

    camEditOverlayEl.addEventListener('pointermove', (e) => {
        if (!camPtrs.has(e.pointerId)) return;
        e.preventDefault();
        e.stopPropagation();
        camPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (camPtrs.size === 1) {
            const dx = e.clientX - camLastX;
            const dy = e.clientY - camLastY;
            if (Math.hypot(dx, dy) > 2) camDragMoved = true;
            camView.x += dx;
            camView.y += dy;
            camLastX = e.clientX;
            camLastY = e.clientY;
            paintCamTransform();
        } else if (camPtrs.size === 2) {
            const pts = [...camPtrs.values()];
            const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
            const midX = (pts[0].x + pts[1].x) * 0.5;
            const midY = (pts[0].y + pts[1].y) * 0.5;
            if (camPinchDist > 0) {
                zoomCamAt(camView.scale * (d / camPinchDist), midX, midY);
            }
            camPinchDist = d;
        }
    });

    const endCamPtr = (e) => {
        if (!camPtrs.has(e.pointerId)) return;
        const wasSingleTap = camPtrs.size === 1 && !camDragMoved;
        camPtrs.delete(e.pointerId);
        if (camPtrs.size === 0) {
            camEditOverlayEl.classList.remove('is-dragging');
            camPinchDist = 0;
            if (wasSingleTap) {
                triggerCamRefocus(e.clientX, e.clientY, false);
            }
        } else if (camPtrs.size === 1) {
            const only = [...camPtrs.values()][0];
            camLastX = only.x;
            camLastY = only.y;
            camPinchDist = 0;
        }
    };
    camEditOverlayEl.addEventListener('pointerup', endCamPtr);
    camEditOverlayEl.addEventListener('pointercancel', endCamPtr);

    camEditOverlayEl.addEventListener('wheel', (e) => {
        if (!camView.editMode) return;
        e.preventDefault();
        e.stopPropagation();
        const factor = e.deltaY < 0 ? 1.16 : 1 / 1.16;
        zoomCamAt(camView.scale * factor, e.clientX, e.clientY);
    }, { passive: false });

    camEditOverlayEl.addEventListener('dblclick', (e) => {
        if (!camView.editMode) return;
        e.preventDefault();
        e.stopPropagation();
        if (Math.abs(camView.scale - 1) > 0.05 || Math.abs(camView.x) > 4 || Math.abs(camView.y) > 4) {
            resetCamView(false);
        } else {
            zoomCamAt(2.5, e.clientX, e.clientY);
        }
    });
}

document.getElementById('cm-insp-close').addEventListener('click', () => {
    inspectorEl.classList.remove('is-open');
    inspectorEl.setAttribute('aria-hidden', 'true');
    if (state.selectedObject?.type !== 'constellation') {
        state.selectedObject = null;
    }
});
if (inspFindCamBtn) {
    inspFindCamBtn.addEventListener('click', () => {
        if (!state.selectedObject) return;
        startFindWithCamera(state.selectedObject);
    });
}
inspGuideBtn.addEventListener('click', () => {
    if (!state.selectedObject) return;
    setGuideTarget(state.selectedObject, true);
});
inspCulminateBtn.addEventListener('click', () => {
    if (!state.selectedObject) return;
    stopPlayback();
    const hrs = hoursToCulmination(state.viewDate, state.selectedObject.ra, state.lon);
    const targetDate = new Date(state.viewDate.getTime() + hrs * 3600000);
    setCustomDate(targetDate);
    setTimeout(() => {
        if (!state.gyroActive && state.selectedObject) {
            const aa = getObjectHorizontal(state.selectedObject);
            state.panTarget = { az: aa.az, alt: clamp(aa.alt, -80, 88) };
        }
    }, 30);
    showToast(`Jumped to peak culmination of ${state.selectedObject.name}.`, 'ok', 2800);
});
if (guideModeBtn) {
    guideModeBtn.addEventListener('click', () => {
        if (state.gyroActive) disableGyro(false);
        else enableGyro();
    });
}
if (guideConfirmBtn) {
    guideConfirmBtn.addEventListener('click', confirmFindTarget);
}
guideClearBtn.addEventListener('click', clearGuideTarget);

// Learn / Quiz events
btnLearn.addEventListener('click', () => {
    setToolboxOpen(false);
    if (state.quiz.active) stopQuiz();
    else startQuiz();
});
quizCloseBtn.addEventListener('click', stopQuiz);
quizModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
        const nextMode = btn.dataset.qmode;
        if (!nextMode) return;
        state.quiz.mode = nextMode;
        nextQuizQuestion();
    });
});
quizPoolBtn.addEventListener('click', () => {
    state.quiz.pool = state.quiz.pool === 'visible' ? 'all' : 'visible';
    state.quiz.queue = [];
    nextQuizQuestion();
});
quizHintBtn.addEventListener('click', handleQuizHint);
quizResetBtn.addEventListener('click', handleSkyQuizReset);
quizNextBtn.addEventListener('click', () => {
    if (state.quiz.boardComplete) {
        skyResetArmed = true;
        handleSkyQuizReset();
    } else {
        nextQuizQuestion();
    }
});
quizInspectBtn.addEventListener('click', () => {
    clearTimeout(skyQuizAutoTimer);
    if (state.quiz.target) openInspector(state.quiz.target);
});

// Interactive 3D Planetary & Lunar Globe Explorer
const globeModalEl = document.getElementById('cm-globe-modal');
const solarGlobeCtrl = globeModalEl ? createSolarGlobeController({
    modalEl: globeModalEl,
    glCanvas: document.getElementById('cm-globe-gl'),
    hudCanvas: document.getElementById('cm-globe-hud'),
    titleEl: document.getElementById('cm-globe-title'),
    subEl: document.getElementById('cm-globe-sub'),
    bodySelectEl: document.getElementById('cm-globe-body-select'),
    photoBtnEl: document.getElementById('cm-globe-photo'),
    closeBtnEl: document.getElementById('cm-globe-close'),
    btnBoundaries: document.getElementById('cm-globe-btn-bounds'),
    btnLabels: document.getElementById('cm-globe-btn-labels'),
    btnGrid: document.getElementById('cm-globe-btn-grid'),
    btnPhase: document.getElementById('cm-globe-btn-phase'),
    btnSpin: document.getElementById('cm-globe-btn-spin'),
    btnList: document.getElementById('cm-globe-btn-list'),
    btnZoomIn: document.getElementById('cm-globe-zoom-in'),
    btnZoomOut: document.getElementById('cm-globe-zoom-out'),
    btnReset: document.getElementById('cm-globe-reset'),
    infoCardEl: document.getElementById('cm-globe-info'),
    infoCatEl: document.getElementById('cm-globe-info-cat'),
    infoNameEl: document.getElementById('cm-globe-info-name'),
    infoMetaEl: document.getElementById('cm-globe-info-meta'),
    infoDescEl: document.getElementById('cm-globe-info-desc'),
    infoCloseEl: document.getElementById('cm-globe-info-close'),
    listPanelEl: document.getElementById('cm-globe-list-panel'),
    listItemsEl: document.getElementById('cm-globe-list-items'),
    listCloseEl: document.getElementById('cm-globe-list-close'),
    onBackToPhoto: () => {
        if (activeLightboxUrl) openLightbox(activeLightboxUrl, activeLightboxCaption);
    },
    getRedMode: () => state.nightRed,
}) : null;

function openSelectedSolarGlobe(fromLightbox = false) {
    const obj = state.selectedObject;
    if (!obj || !solarGlobeCtrl || !solarGlobeCtrl.supports(obj.id)) return;
    const liveBody = state.solarSystem.find((b) => b.id === obj.id) || obj;
    if (fromLightbox) closeLightbox();
    solarGlobeCtrl.open(obj.id, liveBody, Boolean(activeLightboxUrl));
}

inspGlobeBtn?.addEventListener('click', () => openSelectedSolarGlobe(false));
lbGlobeBtn?.addEventListener('click', () => openSelectedSolarGlobe(true));

// Keyboard navigation for desktop convenience
window.addEventListener('keydown', (e) => {
    if (solarGlobeCtrl && solarGlobeCtrl.isOpen()) {
        if (e.key === 'Escape') {
            e.preventDefault();
            solarGlobeCtrl.close();
        }
        return;
    }
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') {
        if (e.key === 'Escape') {
            if (!lightboxEl.hidden) {
                closeLightbox();
            } else {
                closeDrawers();
                closePopovers();
            }
        }
        return;
    }
    if (!lightboxEl.hidden) {
        if (e.key === 'Escape') {
            closeLightbox();
        } else if (e.key === '+' || e.key === '=') {
            const c = lbCenter();
            zoomLightboxAt(lbView.scale * 1.25, c.x, c.y);
        } else if (e.key === '-' || e.key === '_') {
            const c = lbCenter();
            zoomLightboxAt(lbView.scale / 1.25, c.x, c.y);
        } else if (e.key === '0') {
            fitLightbox(true);
        } else if (e.key.toLowerCase() === 'r') {
            lbView.rot = (lbView.rot + 90) % 360;
            paintLightboxTransform();
        }
        return;
    }
    if (e.key === 'Escape') {
        if (state.uiHidden) {
            setUiHidden(false, false);
            return;
        }
        if (camFxPanelEl && !camFxPanelEl.hidden) {
            setCamFxPanelOpen(false);
            return;
        }
        if (camView.editMode) {
            setCamEditMode(false);
            return;
        }
        if (state.toolboxOpen) {
            setToolboxOpen(false);
            return;
        }
        if (state.quiz.active) {
            stopQuiz();
            return;
        }
        closeDrawers();
        closePopovers();
    } else if (e.key.toLowerCase() === 'h') {
        setUiHidden(!state.uiHidden, true);
    } else if (state.quiz.active && state.quiz.mode === 'name' && !state.quiz.answered && ['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (state.quiz.choices[idx]) handleQuizChoice(state.quiz.choices[idx].id);
    } else if (state.quiz.active && state.quiz.answered && (e.key === 'Enter' || e.key.toLowerCase() === 'n')) {
        nextQuizQuestion();
    } else if (e.key === '/') {
        e.preventDefault();
        btnSearch.click();
    } else if (!state.gyroActive && e.key === 'ArrowLeft') {
        state.az = wrap360(state.az - clamp(state.fov * 0.08, 0.04, 6));
    } else if (!state.gyroActive && e.key === 'ArrowRight') {
        state.az = wrap360(state.az + clamp(state.fov * 0.08, 0.04, 6));
    } else if (!state.gyroActive && e.key === 'ArrowUp') {
        state.alt = clamp(state.alt + clamp(state.fov * 0.07, 0.04, 5), -85, 89.5);
    } else if (!state.gyroActive && e.key === 'ArrowDown') {
        state.alt = clamp(state.alt - clamp(state.fov * 0.07, 0.04, 5), -85, 89.5);
    } else if (e.key === '+' || e.key === '=') {
        state.fovTarget = null;
        state.fov = clamp(state.fov * 0.8, MIN_FOV, MAX_FOV);
    } else if (e.key === '-' || e.key === '_') {
        state.fovTarget = null;
        state.fov = clamp(state.fov * 1.25, MIN_FOV, MAX_FOV);
    } else if (e.key.toLowerCase() === 'r') {
        btnNight.click();
    } else if (e.key.toLowerCase() === 'g') {
        btnGyro.click();
    }
});

window.addEventListener('resize', handleResize);

// Boot
loadSavedSettings();
handleResize();
syncTimeUI();
loadCatalog();
requestAnimationFrame(frame);
