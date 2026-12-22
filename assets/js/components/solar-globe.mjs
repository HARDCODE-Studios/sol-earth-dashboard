/**
 * Interactive 3D Planetary & Lunar Globe Explorer
 * Pure WebGL analytical ray-traced sphere + 3D Saturn/Uranus ring plane shader
 * paired with a mathematically locked 2D HUD overlay for geodesic boundaries,
 * craters, maria, landing sites, and lat/lon coordinate grids.
 */

import { SOLAR_GLOBE_BODIES, FEATURE_CATEGORY_META } from './solar-globe-data.mjs';

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const FOV_DEG = 36;
const FOCAL = 1 / Math.tan((FOV_DEG * DEG) / 2); // ~3.07768

function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

function wrapLon(deg) {
    let x = ((deg + 180) % 360 + 360) % 360 - 180;
    return x;
}

function latLonToVec(latDeg, lonDeg) {
    const lat = latDeg * DEG;
    const lon = lonDeg * DEG;
    const cl = Math.cos(lat);
    return [cl * Math.sin(lon), Math.sin(lat), cl * Math.cos(lon)];
}

function ringPointToVec(r, lonDeg) {
    const lon = lonDeg * DEG;
    return [r * Math.sin(lon), 0, r * Math.cos(lon)];
}

function dot3(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross3(a, b) {
    return [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ];
}

function norm3(v) {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
}

// ============================================================================
// Analytical Ray-Sphere + 3D Ring Plane GLSL Shaders
// ============================================================================
const VS_SRC = `
attribute vec2 aPos;
void main() {
    gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FS_SRC = `
precision highp float;

uniform vec2 uResolution;
uniform vec3 uCamPos;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCamForward;
uniform float uFocal;
uniform sampler2D uTex;
uniform float uHasTex;
uniform vec3 uSunDir;
uniform float uFullLit;
uniform int uLightMode; // 0 = lunar (Lommel-Seeliger + earthshine), 1 = planet, 2 = emissive (Sun)
uniform vec3 uAtmoColor;
uniform float uAtmoStrength;
uniform float uBumpStrength;
uniform vec3 uRingParams; // (innerR, outerR, kind: 0=none, 1=saturn, 2=uranus)
uniform float uRedMode;

const float PI = 3.14159265359;
const float TWO_PI = 6.28318530718;

vec2 sphereUV(vec3 p) {
    float lat = asin(clamp(p.y, -1.0, 1.0));
    float lon = atan(p.x, p.z);
    return vec2(0.5 + lon / TWO_PI, 0.5 - lat / PI);
}

// Analytical ring texture & alpha for Saturn (kind=1) and Uranus (kind=2)
vec4 evalRing(float r, float kind) {
    if (kind < 0.5) return vec4(0.0);
    float innerR = uRingParams.x;
    float outerR = uRingParams.y;
    if (r < innerR || r > outerR) return vec4(0.0);
    float t = (r - innerR) / max(0.001, outerR - innerR);

    if (kind > 1.5) {
        // Uranus delicate narrow icy rings (with Epsilon ring highlight near outer edge)
        float eps = exp(-pow((t - 0.86) / 0.045, 2.0)) * 0.55;
        float mid = exp(-pow((t - 0.42) / 0.035, 2.0)) * 0.22;
        float inn = exp(-pow((t - 0.18) / 0.04, 2.0)) * 0.16;
        float a = clamp(eps + mid + inn + 0.04, 0.0, 0.65);
        vec3 col = vec3(0.68, 0.92, 0.98);
        return vec4(col, a);
    }

    // Saturn A / Cassini / B / C rings
    float a = 0.0;
    vec3 col = vec3(0.86, 0.78, 0.62);

    if (t < 0.22) {
        // C Ring (Crepe Ring - dusky, semi-transparent)
        float cT = t / 0.22;
        a = smoothstep(0.0, 0.18, cT) * (0.16 + 0.18 * cT);
        col = mix(vec3(0.52, 0.47, 0.41), vec3(0.72, 0.65, 0.54), cT);
    } else if (t < 0.63) {
        // B Ring (brightest, densest, finely rippled)
        float bT = (t - 0.22) / 0.41;
        float ripple = 0.5 + 0.5 * sin(bT * 42.0) * 0.18 + 0.5 * sin(bT * 95.0) * 0.12;
        a = 0.74 + 0.20 * smoothstep(0.0, 0.15, bT) * (1.0 - 0.12 * bT) * ripple;
        col = mix(vec3(0.82, 0.73, 0.56), vec3(0.95, 0.89, 0.74), 0.35 + 0.55 * ripple);
    } else if (t < 0.705) {
        // Cassini Division (prominent dark gap)
        float gEdge = min(smoothstep(0.63, 0.642, t), 1.0 - smoothstep(0.693, 0.705, t));
        a = mix(0.62, 0.06, gEdge);
        col = vec3(0.45, 0.40, 0.34);
    } else {
        // A Ring + Encke Gap near t = 0.91
        float aT = (t - 0.705) / 0.295;
        float ripple = 0.5 + 0.5 * sin(aT * 34.0) * 0.15;
        float encke = exp(-pow((t - 0.915) / 0.0085, 2.0));
        a = (0.64 - 0.12 * aT) * (1.0 - 0.85 * encke) * (1.0 - smoothstep(0.96, 1.0, t)) * (0.9 + 0.12 * ripple);
        col = mix(vec3(0.83, 0.77, 0.64), vec3(0.74, 0.68, 0.56), aT);
    }
    return vec4(col, clamp(a, 0.0, 0.96));
}

// Compute shadow cast by unit sphere onto ring point pRing along sunDir
float planetShadowOnRing(vec3 pRing, vec3 sunDir) {
    float b = dot(pRing, sunDir);
    if (b >= 0.0) return 1.0; // Facing Sun side
    vec3 perp = pRing - sunDir * b;
    float d = length(perp);
    return smoothstep(0.985, 1.025, d);
}

// Compute ring shadow cast onto unit sphere point p along sunDir
float ringShadowOnPlanet(vec3 p, vec3 sunDir) {
    if (uRingParams.z < 0.5) return 1.0;
    if (abs(sunDir.y) < 0.002) return 1.0;
    float t = -p.y / sunDir.y;
    if (t <= 0.0) return 1.0;
    vec3 hit = p + sunDir * t;
    float r = length(hit.xz);
    vec4 rg = evalRing(r, uRingParams.z);
    return 1.0 - rg.a * 0.72;
}

vec3 shadeSphere(vec3 p, vec3 viewDir) {
    vec2 uv = sphereUV(p);
    vec3 albedo = uHasTex > 0.5 ? texture2D(uTex, uv).rgb : vec3(0.72);

    // Emissive Sun shader (boils vividly with limb brightening & flare contrast)
    if (uLightMode == 2) {
        float mu = max(0.0, dot(p, viewDir));
        float limb = 0.72 + 0.42 * pow(mu, 0.42);
        vec3 col = albedo * limb * 1.12;
        float rim = pow(1.0 - mu, 2.8);
        col += vec3(1.0, 0.48, 0.08) * rim * 0.65;
        return col;
    }

    // Subtle derivative-based topographic crater/canyon relief bump normal
    vec3 N = p;
    if (uHasTex > 0.5 && uBumpStrength > 0.01) {
        float du = 1.0 / 1024.0;
        float dv = 1.0 / 512.0;
        vec3 cR = texture2D(uTex, vec2(fract(uv.x + du), uv.y)).rgb;
        vec3 cL = texture2D(uTex, vec2(fract(uv.x - du), uv.y)).rgb;
        vec3 cD = texture2D(uTex, vec2(uv.x, clamp(uv.y + dv, 0.001, 0.999))).rgb;
        vec3 cU = texture2D(uTex, vec2(uv.x, clamp(uv.y - dv, 0.001, 0.999))).rgb;
        float dLumU = dot(cR - cL, vec3(0.299, 0.587, 0.114));
        float dLumV = dot(cD - cU, vec3(0.299, 0.587, 0.114));

        vec3 tLon = normalize(vec3(p.z, 0.0, -p.x) + vec3(1e-5, 0.0, 0.0));
        vec3 tLat = normalize(cross(p, tLon));
        float poleFade = smoothstep(0.98, 0.85, abs(p.y));
        N = normalize(p + (tLon * (-dLumU) + tLat * (dLumV)) * uBumpStrength * 2.2 * poleFade);
    }

    // Effective light direction: either real live Sun or gentle studio front-3/4 when Full Lit
    vec3 L = uFullLit > 0.5
        ? normalize(uCamForward * -0.82 + uCamRight * 0.42 + uCamUp * 0.36)
        : normalize(uSunDir);

    float mu0 = dot(N, L);
    float geomMu0 = dot(p, L);
    float mu = max(0.001, dot(p, viewDir));
    float ringShad = uFullLit > 0.5 ? 1.0 : ringShadowOnPlanet(p, L);

    vec3 col;
    if (uFullLit > 0.5) {
        // Full Lit exploration mode: crisp 3D shading across entire visible globe
        float diff = 0.62 + 0.44 * max(0.0, mu0);
        float limb = 0.84 + 0.16 * pow(mu, 0.35);
        col = albedo * diff * limb;
    } else if (uLightMode == 0) {
        // Lunar / Mercurian Lommel-Seeliger regolith photometry + cool slate Earthshine
        float termT = smoothstep(-0.045, 0.065, geomMu0);
        float posMu0 = max(0.001, mu0);
        float ls = (posMu0 / (posMu0 + mu * 0.54)) * 1.24;
        float lit = clamp(ls * (0.64 + 0.36 * pow(posMu0, 0.36)), 0.0, 1.18) * ringShad;
        vec3 earthshine = albedo * vec3(0.055, 0.068, 0.095) * (0.72 + 0.28 * mu);
        vec3 dayCol = albedo * lit;
        col = mix(earthshine, dayCol, termT);
    } else {
        // Planetary diffuse + soft terminator wrap + ring shadow
        float termT = smoothstep(-0.09, 0.14, geomMu0);
        float diff = clamp(pow(max(0.0, mu0), 0.72) * 1.08, 0.0, 1.15) * ringShad;
        vec3 nightCol = albedo * 0.045;
        vec3 dayCol = albedo * (0.08 + diff);
        col = mix(nightCol, dayCol, termT);
    }

    // Subtle atmospheric Fresnel limb glow
    float fresnel = pow(1.0 - mu, 3.2);
    float dayMask = uFullLit > 0.5 ? 0.72 : smoothstep(-0.22, 0.35, geomMu0);
    col += uAtmoColor * fresnel * uAtmoStrength * dayMask;

    return col;
}

void main() {
    float minDim = min(uResolution.x, uResolution.y);
    vec2 ndc = (gl_FragCoord.xy - 0.5 * uResolution) / (0.5 * minDim);
    vec3 rd = normalize(uCamRight * ndc.x + uCamUp * ndc.y + uCamForward * uFocal);
    vec3 ro = uCamPos;

    // Deep space subtle radial backdrop + outer atmospheric/coronal halo
    float bgRad = length(ndc);
    vec3 bg = mix(vec3(0.020, 0.043, 0.082), vec3(0.008, 0.018, 0.038), clamp(bgRad * 0.72, 0.0, 1.0));

    // Distance from ray to sphere center (for soft outer glow / anti-aliased silhouette)
    float proj = dot(-ro, rd);
    vec3 closest = ro + rd * max(0.0, proj);
    float rayDist = length(closest);

    // Outer corona / atmospheric halo around limb
    float haloSpread = (uLightMode == 2) ? 0.42 : 0.22;
    float halo = exp(-pow(max(0.0, rayDist - 0.98) / haloSpread, 1.65)) * uAtmoStrength * (uLightMode == 2 ? 0.95 : 0.42);
    bg += uAtmoColor * halo;

    // Analytical ray-sphere intersection: |ro + t*rd|^2 = 1
    float b = dot(ro, rd);
    float c = dot(ro, ro) - 1.0;
    float disc = b * b - c;
    bool hitSphere = (disc >= 0.0) && (-b - sqrt(max(0.0, disc)) > 0.0);
    float tSphere = hitSphere ? (-b - sqrt(max(0.0, disc))) : 1e9;

    // Analytical ray-ring plane intersection (y = 0)
    bool hitRing = false;
    float tRing = 1e9;
    vec4 ringRgba = vec4(0.0);
    if (uRingParams.z > 0.5 && abs(rd.y) > 0.0005) {
        float tr = -ro.y / rd.y;
        if (tr > 0.0) {
            vec3 pRing = ro + rd * tr;
            float rRing = length(pRing.xz);
            vec4 rg = evalRing(rRing, uRingParams.z);
            if (rg.a > 0.005) {
                hitRing = true;
                tRing = tr;
                vec3 L = uFullLit > 0.5
                    ? normalize(uCamForward * -0.82 + uCamRight * 0.42 + uCamUp * 0.36)
                    : normalize(uSunDir);
                float shad = uFullLit > 0.5 ? 1.0 : mix(0.14, 1.0, planetShadowOnRing(pRing, L));
                ringRgba = vec4(rg.rgb * shad, rg.a);
            }
        }
    }

    vec3 outCol = bg;

    // 1. Back ring (behind sphere)
    if (hitRing && tRing > tSphere) {
        outCol = mix(outCol, ringRgba.rgb, ringRgba.a);
    }

    // 2. Sphere surface with crisp analytic limb anti-aliasing
    if (hitSphere) {
        vec3 pHit = normalize(ro + rd * tSphere);
        vec3 sphereCol = shadeSphere(pHit, -rd);
        // Sub-pixel AA near grazing limb (disc -> 0)
        float aa = smoothstep(0.0, 0.025, sqrt(disc));
        outCol = mix(outCol, sphereCol, aa);
    }

    // 3. Front ring (in front of sphere or beside sphere)
    if (hitRing && tRing < tSphere) {
        outCol = mix(outCol, ringRgba.rgb, ringRgba.a);
    }

    if (uRedMode > 0.5) {
        float lum = dot(outCol, vec3(0.299, 0.587, 0.114));
        outCol = vec3(min(1.0, lum * 1.08), lum * 0.21, lum * 0.16);
    }

    gl_FragColor = vec4(outCol, 1.0);
}
`;

function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.warn('Globe shader compile error:', gl.getShaderInfoLog(sh));
        gl.deleteShader(sh);
        return null;
    }
    return sh;
}

// Interpolate great-circle points between (lat1,lon1) and (lat2,lon2)
function slerpArcPoints(v1, v2, steps) {
    const pts = [];
    const d = clamp(dot3(v1, v2), -1, 1);
    const omega = Math.acos(d);
    if (omega < 1e-4) return [v1, v2];
    const sinO = Math.sin(omega);
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = Math.sin((1 - t) * omega) / sinO;
        const b = Math.sin(t * omega) / sinO;
        pts.push([
            a * v1[0] + b * v2[0],
            a * v1[1] + b * v2[1],
            a * v1[2] + b * v2[2],
        ]);
    }
    return pts;
}

// Generate 3D points along a spherical circle of angular radius radDeg around (latDeg, lonDeg)
function sphericalCirclePoints(latDeg, lonDeg, radDeg, segments = 48) {
    const c = latLonToVec(latDeg, lonDeg);
    const up = Math.abs(c[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
    const t1 = norm3(cross3(up, c));
    const t2 = cross3(c, t1);
    const r = radDeg * DEG;
    const cr = Math.cos(r);
    const sr = Math.sin(r);
    const pts = [];
    for (let i = 0; i <= segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        pts.push([
            cr * c[0] + sr * (ca * t1[0] + sa * t2[0]),
            cr * c[1] + sr * (ca * t1[1] + sa * t2[1]),
            cr * c[2] + sr * (ca * t1[2] + sa * t2[2]),
        ]);
    }
    return pts;
}

export function createSolarGlobeController({
    modalEl,
    glCanvas,
    hudCanvas,
    titleEl,
    subEl,
    bodySelectEl,
    photoBtnEl,
    closeBtnEl,
    btnBoundaries,
    btnLabels,
    btnGrid,
    btnPhase,
    btnSpin,
    btnList,
    btnZoomIn,
    btnZoomOut,
    btnReset,
    infoCardEl,
    infoCatEl,
    infoNameEl,
    infoMetaEl,
    infoDescEl,
    infoCloseEl,
    listPanelEl,
    listItemsEl,
    listCloseEl,
    onBackToPhoto,
    getRedMode,
}) {
    const gl = glCanvas.getContext('webgl', { alpha: false, antialias: true, preserveDrawingBuffer: false })
        || glCanvas.getContext('experimental-webgl', { alpha: false, antialias: true });
    const hctx = hudCanvas.getContext('2d');

    const g = {
        open: false,
        bodyId: 'moon',
        liveBodyData: null, // live computeSolarSystem object (phaseAngleRad, waxing, illumination, etc.)
        hasPhotoBack: false,
        width: 1,
        height: 1,
        dpr: 1,

        // Camera orbit state
        camLon: -6,
        camLat: 8,
        camDist: 3.7,
        velLon: 0,
        velLat: 0,
        flyTarget: null, // { lon, lat, dist }

        // Display toggles
        showBoundaries: true,
        showLabels: true,
        showGrid: false,
        livePhase: false, // Default Full Lit so user sees every crater clearly; 1-tap toggle for Live Phase!
        autoSpin: false,
        listOpen: false,

        selectedFeature: null,
        hitPins: [],
        rafId: 0,
        lastMs: 0,

        // WebGL resources
        glReady: false,
        prog: null,
        uni: {},
        textures: new Map(), // bodyId -> { tex, loaded }
    };

    // Initialize WebGL pipeline once
    if (gl) {
        const vs = compileShader(gl, gl.VERTEX_SHADER, VS_SRC);
        const fs = compileShader(gl, gl.FRAGMENT_SHADER, FS_SRC);
        if (vs && fs) {
            const prog = gl.createProgram();
            gl.attachShader(prog, vs);
            gl.attachShader(prog, fs);
            gl.linkProgram(prog);
            if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
                g.prog = prog;
                const buf = gl.createBuffer();
                gl.bindBuffer(gl.ARRAY_BUFFER, buf);
                gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
                const loc = gl.getAttribLocation(prog, 'aPos');
                gl.enableVertexAttribArray(loc);
                gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

                const uNames = [
                    'uResolution', 'uCamPos', 'uCamRight', 'uCamUp', 'uCamForward',
                    'uFocal', 'uTex', 'uHasTex', 'uSunDir', 'uFullLit',
                    'uLightMode', 'uAtmoColor', 'uAtmoStrength', 'uBumpStrength',
                    'uRingParams', 'uRedMode',
                ];
                for (const name of uNames) {
                    g.uni[name] = gl.getUniformLocation(prog, name);
                }
                g.glReady = true;
            }
        }
    }

    // Populate body switcher select
    if (bodySelectEl) {
        bodySelectEl.innerHTML = '';
        const order = ['moon', 'sun', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
        for (const id of order) {
            const b = SOLAR_GLOBE_BODIES[id];
            if (!b) continue;
            const opt = document.createElement('option');
            opt.value = id;
            opt.textContent = b.name;
            bodySelectEl.appendChild(opt);
        }
    }

    function ensureTexture(bodyId) {
        if (!gl || !g.glReady) return null;
        if (g.textures.has(bodyId)) return g.textures.get(bodyId);
        const body = SOLAR_GLOBE_BODIES[bodyId];
        if (!body) return null;

        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([32, 42, 58, 255]));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

        const rec = { tex, loaded: false };
        g.textures.set(bodyId, rec);

        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
            gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            rec.loaded = true;
        };
        img.src = body.mapUrl;
        return rec;
    }

    function resize() {
        if (!g.open) return;
        const stage = glCanvas.parentElement;
        if (!stage) return;
        const rect = stage.getBoundingClientRect();
        g.dpr = Math.min(window.devicePixelRatio || 1, 2);
        g.width = Math.max(1, Math.floor(rect.width));
        g.height = Math.max(1, Math.floor(rect.height));
        glCanvas.width = Math.floor(g.width * g.dpr);
        glCanvas.height = Math.floor(g.height * g.dpr);
        hudCanvas.width = Math.floor(g.width * g.dpr);
        hudCanvas.height = Math.floor(g.height * g.dpr);
        if (gl) gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    }

    function getCameraBasis() {
        const lat = g.camLat * DEG;
        const lon = g.camLon * DEG;
        const cl = Math.cos(lat);
        const camPos = [
            g.camDist * cl * Math.sin(lon),
            g.camDist * Math.sin(lat),
            g.camDist * cl * Math.cos(lon),
        ];
        const camForward = norm3([-camPos[0], -camPos[1], -camPos[2]]);
        const camRight = norm3([Math.cos(lon), 0, -Math.sin(lon)]);
        const camUp = cross3(camRight, camForward);
        return { camPos, camRight, camUp, camForward };
    }

    function projectPoint3D(P, basis) {
        const dx = P[0] - basis.camPos[0];
        const dy = P[1] - basis.camPos[1];
        const dz = P[2] - basis.camPos[2];
        const cx = dx * basis.camRight[0] + dy * basis.camRight[1] + dz * basis.camRight[2];
        const cy = dx * basis.camUp[0] + dy * basis.camUp[1] + dz * basis.camUp[2];
        const cz = dx * basis.camForward[0] + dy * basis.camForward[1] + dz * basis.camForward[2];
        if (cz <= 0.05) return null;
        const minDim = Math.min(g.width, g.height);
        const halfMin = minDim * 0.5;
        const sx = g.width * 0.5 + (cx / cz) * FOCAL * halfMin;
        const sy = g.height * 0.5 - (cy / cz) * FOCAL * halfMin;
        return [sx, sy, cz];
    }

    function getSunDir(body) {
        // Compute live Sun direction in body-fixed sphere frame
        const live = g.liveBodyData;
        if (body.id === 'moon' && live && Number.isFinite(live.phaseAngleRad)) {
            const i = live.phaseAngleRad; // 0 = Full (+Z), PI/2 = Quarter (+X waxing / -X waning), PI = New (-Z)
            const sign = live.waxing ? 1 : -1;
            return norm3([sign * Math.sin(i), 0.06, Math.cos(i)]);
        }
        if (live && Number.isFinite(live.phaseAngleRad) && live.phaseAngleRad > 0.05) {
            const i = live.phaseAngleRad;
            return norm3([Math.sin(i), 0.14, Math.cos(i)]);
        }
        // Default dramatic astronomical side-3/4 sunlight
        return norm3([0.78, 0.24, 0.58]);
    }

    // Draw a 3D spherical polyline clipped cleanly to the visible perspective hemisphere
    function drawSurfaceCurve(points3D, basis, closed = false, fillStyle = null) {
        const visPoints = [];
        const len = points3D.length;
        let started = false;
        hctx.beginPath();
        for (let i = 0; i < len; i++) {
            const P = points3D[i];
            const vis = dot3(P, basis.camPos) > 1.005;
            if (!vis) {
                started = false;
                continue;
            }
            const s = projectPoint3D(P, basis);
            if (!s) {
                started = false;
                continue;
            }
            visPoints.push(s);
            if (!started) {
                hctx.moveTo(s[0], s[1]);
                started = true;
            } else {
                hctx.lineTo(s[0], s[1]);
            }
        }
        if (closed && started && visPoints.length === len && len > 2) {
            hctx.closePath();
            if (fillStyle) {
                hctx.fillStyle = fillStyle;
                hctx.fill();
            }
        }
        hctx.stroke();
    }

    function drawHudOverlay(basis, body, redMode) {
        hctx.save();
        hctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
        hctx.clearRect(0, 0, g.width, g.height);
        g.hitPins = [];

        // 1. Optional Selenographic / Planetographic Lat-Lon Coordinate Grid
        if (g.showGrid) {
            hctx.lineWidth = 0.85;
            for (let lat = -60; lat <= 60; lat += 30) {
                const isEq = lat === 0;
                hctx.strokeStyle = redMode
                    ? (isEq ? 'rgba(255, 118, 102, 0.42)' : 'rgba(220, 74, 58, 0.22)')
                    : (isEq ? 'rgba(226, 159, 45, 0.44)' : 'rgba(148, 184, 224, 0.20)');
                const pts = [];
                for (let lon = -180; lon <= 180; lon += 5) {
                    pts.push(latLonToVec(lat, lon));
                }
                drawSurfaceCurve(pts, basis, false);
            }
            for (let lon = -150; lon <= 180; lon += 30) {
                const isPrime = lon === 0;
                hctx.strokeStyle = redMode
                    ? (isPrime ? 'rgba(255, 118, 102, 0.42)' : 'rgba(220, 74, 58, 0.20)')
                    : (isPrime ? 'rgba(226, 159, 45, 0.42)' : 'rgba(148, 184, 224, 0.18)');
                const pts = [];
                for (let lat = -85; lat <= 85; lat += 5) {
                    pts.push(latLonToVec(lat, lon));
                }
                drawSurfaceCurve(pts, basis, false);
            }
        }

        // 2. Toggleable Region, Crater, Mare, Belt & Ring Boundaries
        if (g.showBoundaries) {
            for (const f of body.features) {
                const isSel = g.selectedFeature && g.selectedFeature.id === f.id;
                const meta = FEATURE_CATEGORY_META[f.cat] || FEATURE_CATEGORY_META.crater;
                const strokeCol = redMode ? (isSel ? '#ff9988' : 'rgba(255, 106, 87, 0.68)') : meta.color;
                const fillCol = redMode
                    ? (isSel ? 'rgba(255, 106, 87, 0.20)' : 'rgba(220, 68, 52, 0.10)')
                    : (isSel ? meta.fill.replace(/0\.\d+/, '0.24') : meta.fill);

                hctx.save();
                hctx.strokeStyle = strokeCol;
                hctx.globalAlpha = isSel ? 0.98 : 0.72;
                hctx.lineWidth = isSel ? 1.9 : 1.15;

                if (f.poly && f.poly.length >= 3) {
                    if (!isSel) hctx.setLineDash([4, 3]);
                    const dense = [];
                    for (let i = 0; i < f.poly.length; i++) {
                        const a = f.poly[i];
                        const b = f.poly[(i + 1) % f.poly.length];
                        const seg = slerpArcPoints(latLonToVec(a[0], a[1]), latLonToVec(b[0], b[1]), 8);
                        for (let j = 0; j < seg.length - 1; j++) dense.push(seg[j]);
                    }
                    if (dense.length) dense.push(dense[0]);
                    drawSurfaceCurve(dense, basis, true, fillCol);
                } else if (f.circleDeg) {
                    if (f.cat === 'mare' && !isSel) hctx.setLineDash([5, 3]);
                    const pts = sphericalCirclePoints(f.lat, f.lon, f.circleDeg, 48);
                    drawSurfaceCurve(pts, basis, true, fillCol);
                } else if (f.line && f.line.length >= 2) {
                    const dense = [];
                    for (let i = 0; i < f.line.length - 1; i++) {
                        const seg = slerpArcPoints(
                            latLonToVec(f.line[i][0], f.line[i][1]),
                            latLonToVec(f.line[i + 1][0], f.line[i + 1][1]),
                            8
                        );
                        for (let j = 0; j < (i === f.line.length - 2 ? seg.length : seg.length - 1); j++) {
                            dense.push(seg[j]);
                        }
                    }
                    drawSurfaceCurve(dense, basis, false);
                } else if (f.latBand && f.latBand.length === 2) {
                    hctx.setLineDash([5, 4]);
                    hctx.globalAlpha = isSel ? 0.92 : 0.45;
                    for (const bLat of f.latBand) {
                        const pts = [];
                        for (let lon = -180; lon <= 180; lon += 6) pts.push(latLonToVec(bLat, lon));
                        drawSurfaceCurve(pts, basis, false);
                    }
                } else if (f.ringR) {
                    hctx.setLineDash([4, 4]);
                    hctx.globalAlpha = isSel ? 0.95 : 0.48;
                    const pts = [];
                    for (let lon = -180; lon <= 180; lon += 5) {
                        pts.push(ringPointToVec(f.ringR, lon));
                    }
                    hctx.beginPath();
                    let started = false;
                    for (const P of pts) {
                        // Hide back ring segment occluded behind unit sphere
                        const s = projectPoint3D(P, basis);
                        if (!s) { started = false; continue; }
                        const rayToP = [P[0] - basis.camPos[0], P[1] - basis.camPos[1], P[2] - basis.camPos[2]];
                        const distP = Math.hypot(rayToP[0], rayToP[1], rayToP[2]);
                        const rd = [rayToP[0] / distP, rayToP[1] / distP, rayToP[2] / distP];
                        const bVal = dot3(basis.camPos, rd);
                        const cVal = dot3(basis.camPos, basis.camPos) - 1.0;
                        const disc = bVal * bVal - cVal;
                        const occluded = disc > 0 && (-bVal - Math.sqrt(disc)) < distP - 0.02;
                        if (occluded) { started = false; continue; }
                        if (!started) { hctx.moveTo(s[0], s[1]); started = true; }
                        else { hctx.lineTo(s[0], s[1]); }
                    }
                    hctx.stroke();
                }
                hctx.restore();
            }
        }

        // 3. Toggleable Landmarks, Pins & Non-Overlapping Labels
        if (g.showLabels) {
            const candidates = [];
            for (const f of body.features) {
                const isSel = g.selectedFeature && g.selectedFeature.id === f.id;
                let P;
                let limbFade = 1;
                if (f.ringR) {
                    P = ringPointToVec(f.ringR, f.ringLon || 55);
                    const rayToP = [P[0] - basis.camPos[0], P[1] - basis.camPos[1], P[2] - basis.camPos[2]];
                    const distP = Math.hypot(rayToP[0], rayToP[1], rayToP[2]);
                    const rd = [rayToP[0] / distP, rayToP[1] / distP, rayToP[2] / distP];
                    const bVal = dot3(basis.camPos, rd);
                    const cVal = dot3(basis.camPos, basis.camPos) - 1.0;
                    const disc = bVal * bVal - cVal;
                    if (disc > 0 && (-bVal - Math.sqrt(disc)) < distP - 0.02) continue;
                } else {
                    P = latLonToVec(f.lat, f.lon);
                    const dVis = dot3(P, basis.camPos);
                    if (dVis <= 1.02) continue;
                    limbFade = clamp((dVis - 1.02) / 0.45, 0, 1);
                }
                const s = projectPoint3D(P, basis);
                if (!s || s[0] < 14 || s[0] > g.width - 14 || s[1] < 14 || s[1] > g.height - 14) continue;

                const catOrder = { mission: 1, mare: 2, storm: 2, crater: 3, ring: 3, polar: 4 };
                candidates.push({
                    f,
                    x: s[0],
                    y: s[1],
                    fade: isSel ? 1 : limbFade,
                    isSel,
                    priority: isSel ? 0 : (catOrder[f.cat] || 3),
                });
            }

            candidates.sort((a, b) => (a.priority - b.priority) || (b.fade - a.fade));
            const placed = [];

            for (const c of candidates) {
                const meta = FEATURE_CATEGORY_META[c.f.cat] || FEATURE_CATEGORY_META.crater;
                const col = redMode ? (c.isSel ? '#ffb4a6' : '#ff7b68') : meta.color;
                const alpha = clamp(c.fade * (c.isSel ? 1 : 0.94), 0.12, 1);

                // Always draw clickable marker pin
                hctx.save();
                hctx.globalAlpha = alpha;
                if (c.f.cat === 'mission') {
                    // Emerald diamond pin for historic landing sites
                    const r = c.isSel ? 5.2 : 3.8;
                    hctx.fillStyle = col;
                    hctx.beginPath();
                    hctx.moveTo(c.x, c.y - r);
                    hctx.lineTo(c.x + r, c.y);
                    hctx.lineTo(c.x, c.y + r);
                    hctx.lineTo(c.x - r, c.y);
                    hctx.closePath();
                    hctx.fill();
                    hctx.strokeStyle = 'rgba(4, 10, 20, 0.85)';
                    hctx.lineWidth = 1;
                    hctx.stroke();
                } else {
                    const r = c.isSel ? 4.2 : 2.8;
                    hctx.fillStyle = col;
                    hctx.beginPath();
                    hctx.arc(c.x, c.y, r, 0, Math.PI * 2);
                    hctx.fill();
                    if (c.isSel) {
                        hctx.strokeStyle = col;
                        hctx.lineWidth = 1.4;
                        hctx.beginPath();
                        hctx.arc(c.x, c.y, 8.5, 0, Math.PI * 2);
                        hctx.stroke();
                    }
                }

                // Non-overlapping text label
                const font = c.isSel
                    ? '700 12px system-ui, -apple-system, sans-serif'
                    : (c.f.cat === 'mare' ? '600 10.5px system-ui, -apple-system, sans-serif' : '500 10.5px system-ui, -apple-system, sans-serif');
                hctx.font = font;
                const label = c.f.name;
                const tw = hctx.measureText(label).width;
                const lx = c.x + 8;
                const ly = c.y + 3.5;
                const box = { x1: lx - 3, y1: ly - 11, x2: lx + tw + 4, y2: ly + 4 };
                const collides = !c.isSel && placed.some((b) => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2));

                if (!collides) {
                    placed.push(box);
                    hctx.fillStyle = 'rgba(4, 10, 20, 0.72)';
                    hctx.fillRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1);
                    hctx.fillStyle = c.isSel ? '#ffffff' : col;
                    hctx.fillText(label, lx, ly);
                    g.hitPins.push({ x: c.x, y: c.y, box, f: c.f });
                } else {
                    g.hitPins.push({ x: c.x, y: c.y, box: null, f: c.f });
                }
                hctx.restore();
            }
        }
        hctx.restore();
    }

    function renderFrame(nowMs) {
        if (!g.open) return;
        const dt = Math.min(0.05, Math.max(0.001, (nowMs - (g.lastMs || nowMs)) / 1000));
        g.lastMs = nowMs;

        // Smooth fly-to animation or rotational inertia / auto-spin
        if (g.flyTarget) {
            const step = 1 - Math.exp(-dt * 7.5);
            const dLon = wrapLon(g.flyTarget.lon - g.camLon);
            const dLat = g.flyTarget.lat - g.camLat;
            const dDist = g.flyTarget.dist - g.camDist;
            g.camLon = wrapLon(g.camLon + dLon * step);
            g.camLat = clamp(g.camLat + dLat * step, -84, 84);
            g.camDist = clamp(g.camDist + dDist * step, 1.55, 6.8);
            if (Math.abs(dLon) < 0.15 && Math.abs(dLat) < 0.15 && Math.abs(dDist) < 0.02) {
                g.camLon = g.flyTarget.lon;
                g.camLat = g.flyTarget.lat;
                g.camDist = g.flyTarget.dist;
                g.flyTarget = null;
            }
        } else {
            if (Math.abs(g.velLon) > 0.01 || Math.abs(g.velLat) > 0.01) {
                g.camLon = wrapLon(g.camLon + g.velLon * dt * 60);
                g.camLat = clamp(g.camLat + g.velLat * dt * 60, -84, 84);
                const damp = Math.pow(0.90, dt * 60);
                g.velLon *= damp;
                g.velLat *= damp;
            } else if (g.autoSpin) {
                g.camLon = wrapLon(g.camLon + dt * 11);
            }
        }

        const body = SOLAR_GLOBE_BODIES[g.bodyId] || SOLAR_GLOBE_BODIES.moon;
        const redMode = Boolean(getRedMode && getRedMode());
        const basis = getCameraBasis();

        // Render WebGL sphere + rings
        if (gl && g.glReady) {
            const texRec = ensureTexture(body.id);
            gl.useProgram(g.prog);
            gl.uniform2f(g.uni.uResolution, glCanvas.width, glCanvas.height);
            gl.uniform3f(g.uni.uCamPos, basis.camPos[0], basis.camPos[1], basis.camPos[2]);
            gl.uniform3f(g.uni.uCamRight, basis.camRight[0], basis.camRight[1], basis.camRight[2]);
            gl.uniform3f(g.uni.uCamUp, basis.camUp[0], basis.camUp[1], basis.camUp[2]);
            gl.uniform3f(g.uni.uCamForward, basis.camForward[0], basis.camForward[1], basis.camForward[2]);
            gl.uniform1f(g.uni.uFocal, FOCAL);

            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, texRec ? texRec.tex : null);
            gl.uniform1i(g.uni.uTex, 0);
            gl.uniform1f(g.uni.uHasTex, texRec && texRec.loaded ? 1.0 : 0.0);

            const sunDir = getSunDir(body);
            gl.uniform3f(g.uni.uSunDir, sunDir[0], sunDir[1], sunDir[2]);
            gl.uniform1f(g.uni.uFullLit, (g.livePhase && body.lighting !== 'emissive') ? 0.0 : 1.0);

            const lMode = body.lighting === 'emissive' ? 2 : (body.lighting === 'lunar' ? 0 : 1);
            gl.uniform1i(g.uni.uLightMode, lMode);
            gl.uniform3f(g.uni.uAtmoColor, body.atmoColor[0], body.atmoColor[1], body.atmoColor[2]);
            gl.uniform1f(g.uni.uAtmoStrength, body.atmoStrength);
            gl.uniform1f(g.uni.uBumpStrength, body.bumpStrength);

            if (body.ring) {
                gl.uniform3f(g.uni.uRingParams, body.ring.inner, body.ring.outer, body.ring.kind === 'uranus' ? 2.0 : 1.0);
            } else {
                gl.uniform3f(g.uni.uRingParams, 0.0, 0.0, 0.0);
            }
            gl.uniform1f(g.uni.uRedMode, redMode ? 1.0 : 0.0);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }

        drawHudOverlay(basis, body, redMode);
        g.rafId = requestAnimationFrame(renderFrame);
    }

    function syncControlButtons() {
        const body = SOLAR_GLOBE_BODIES[g.bodyId] || SOLAR_GLOBE_BODIES.moon;
        btnBoundaries?.classList.toggle('is-active', g.showBoundaries);
        btnBoundaries?.setAttribute('aria-pressed', String(g.showBoundaries));
        btnLabels?.classList.toggle('is-active', g.showLabels);
        btnLabels?.setAttribute('aria-pressed', String(g.showLabels));
        btnGrid?.classList.toggle('is-active', g.showGrid);
        btnGrid?.setAttribute('aria-pressed', String(g.showGrid));
        if (btnPhase) {
            const canPhase = body.lighting !== 'emissive';
            btnPhase.hidden = !canPhase;
            btnPhase.classList.toggle('is-active', g.livePhase);
            btnPhase.setAttribute('aria-pressed', String(g.livePhase));
            const span = btnPhase.querySelector('span');
            if (span) span.textContent = g.livePhase ? 'Live Phase' : 'Full Lit';
        }
        btnSpin?.classList.toggle('is-active', g.autoSpin);
        btnSpin?.setAttribute('aria-pressed', String(g.autoSpin));
        btnList?.classList.toggle('is-active', g.listOpen);
        btnList?.setAttribute('aria-expanded', String(g.listOpen));
        if (listPanelEl) listPanelEl.hidden = !g.listOpen;
    }

    function selectFeature(feature, flyTo = true) {
        g.selectedFeature = feature || null;
        if (!feature) {
            if (infoCardEl) infoCardEl.hidden = true;
            syncListActive();
            return;
        }
        const meta = FEATURE_CATEGORY_META[feature.cat] || FEATURE_CATEGORY_META.crater;
        if (infoCatEl) {
            infoCatEl.textContent = meta.label;
            infoCatEl.style.color = meta.color;
            infoCatEl.style.borderColor = meta.color;
        }
        if (infoNameEl) infoNameEl.textContent = feature.name;
        if (infoMetaEl) {
            const parts = [];
            if (feature.size) parts.push(feature.size);
            if (Number.isFinite(feature.lat) && Number.isFinite(feature.lon)) {
                const latS = `${Math.abs(feature.lat).toFixed(1)}°${feature.lat >= 0 ? 'N' : 'S'}`;
                const lonS = `${Math.abs(feature.lon).toFixed(1)}°${feature.lon >= 0 ? 'E' : 'W'}`;
                parts.push(`${latS}, ${lonS}`);
            } else if (feature.ringR) {
                parts.push(`${feature.ringR.toFixed(2)} R`);
            }
            infoMetaEl.textContent = parts.join(' · ');
        }
        if (infoDescEl) infoDescEl.textContent = feature.desc || '';
        if (infoCardEl) infoCardEl.hidden = false;

        if (flyTo) {
            g.autoSpin = false;
            g.velLon = 0;
            g.velLat = 0;
            if (feature.ringR) {
                g.flyTarget = { lon: feature.ringLon || 55, lat: 24, dist: 4.5 };
            } else {
                const targetDist = feature.circleDeg && feature.circleDeg > 14 ? 3.2 : 2.55;
                g.flyTarget = { lon: feature.lon, lat: clamp(feature.lat, -78, 78), dist: targetDist };
            }
            syncControlButtons();
        }
        syncListActive();
    }

    function syncListActive() {
        if (!listItemsEl) return;
        const selId = g.selectedFeature?.id || '';
        listItemsEl.querySelectorAll('.cm-globe-feat-btn').forEach((btn) => {
            btn.classList.toggle('is-active', btn.dataset.fid === selId);
        });
    }

    function renderLandmarkList() {
        if (!listItemsEl) return;
        const body = SOLAR_GLOBE_BODIES[g.bodyId] || SOLAR_GLOBE_BODIES.moon;
        listItemsEl.innerHTML = '';
        for (const f of body.features) {
            const meta = FEATURE_CATEGORY_META[f.cat] || FEATURE_CATEGORY_META.crater;
            const li = document.createElement('li');
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cm-globe-feat-btn';
            btn.dataset.fid = f.id;
            btn.innerHTML = `
                <span class="cm-globe-feat-dot" style="background:${meta.color}"></span>
                <span class="cm-globe-feat-main">
                    <strong>${f.name}</strong>
                    <small>${meta.label}${f.size ? ` · ${f.size}` : ''}</small>
                </span>
            `;
            btn.addEventListener('click', () => {
                selectFeature(f, true);
                if (window.innerWidth < 720) {
                    g.listOpen = false;
                    syncControlButtons();
                }
            });
            li.appendChild(btn);
            listItemsEl.appendChild(li);
        }
        syncListActive();
    }

    function loadBody(bodyId, liveBodyData = null) {
        const id = SOLAR_GLOBE_BODIES[bodyId] ? bodyId : 'moon';
        g.bodyId = id;
        g.liveBodyData = liveBodyData;
        const body = SOLAR_GLOBE_BODIES[id];

        g.camLon = body.defaultView.lon;
        g.camLat = body.defaultView.lat;
        g.camDist = body.defaultView.dist;
        g.velLon = 0;
        g.velLat = 0;
        g.flyTarget = null;
        g.selectedFeature = null;
        if (infoCardEl) infoCardEl.hidden = true;

        if (titleEl) titleEl.textContent = `${body.name} 3D Globe`;
        if (subEl) {
            const diam = `${body.diameterKm.toLocaleString()} km`;
            subEl.textContent = `${body.subtitle} · ${diam} · ${body.features.length} landmarks`;
        }
        if (bodySelectEl && bodySelectEl.value !== id) {
            bodySelectEl.value = id;
        }
        ensureTexture(id);
        renderLandmarkList();
        syncControlButtons();
    }

    function open(bodyId, liveBodyData = null, hasPhotoBack = false) {
        g.hasPhotoBack = Boolean(hasPhotoBack);
        if (photoBtnEl) photoBtnEl.hidden = !g.hasPhotoBack;
        loadBody(bodyId, liveBodyData);
        modalEl.hidden = false;
        g.open = true;
        g.lastMs = performance.now();
        resize();
        cancelAnimationFrame(g.rafId);
        g.rafId = requestAnimationFrame(renderFrame);
    }

    function close() {
        if (!g.open) return;
        g.open = false;
        modalEl.hidden = true;
        cancelAnimationFrame(g.rafId);
        g.rafId = 0;
    }

    // Pointer drag + pinch zoom + click landmark selection on HUD canvas
    const ptrs = new Map();
    let dragActive = false;
    let dragMoved = false;
    let lastX = 0;
    let lastY = 0;
    let pinchStartDist = 0;
    let pinchStartCamDist = 3.7;

    hudCanvas.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        hudCanvas.setPointerCapture(e.pointerId);
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        g.flyTarget = null;
        g.velLon = 0;
        g.velLat = 0;

        if (ptrs.size === 1) {
            dragActive = true;
            dragMoved = false;
            lastX = e.clientX;
            lastY = e.clientY;
        } else if (ptrs.size === 2) {
            dragActive = false;
            dragMoved = true;
            const [a, b] = [...ptrs.values()];
            pinchStartDist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
            pinchStartCamDist = g.camDist;
        }
    });

    hudCanvas.addEventListener('pointermove', (e) => {
        if (!ptrs.has(e.pointerId)) return;
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (ptrs.size === 2) {
            const [a, b] = [...ptrs.values()];
            const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
            g.camDist = clamp(pinchStartCamDist * (pinchStartDist / d), 1.55, 6.8);
            return;
        }
        if (!dragActive) return;

        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        if (!dragMoved && Math.hypot(dx, dy) > 4) {
            dragMoved = true;
            g.autoSpin = false;
            syncControlButtons();
        }
        if (dragMoved) {
            const sens = 0.24 * (g.camDist / 3.7);
            const dLon = -dx * sens;
            const dLat = dy * sens;
            g.camLon = wrapLon(g.camLon + dLon);
            g.camLat = clamp(g.camLat + dLat, -84, 84);
            g.velLon = dLon * 0.45;
            g.velLat = dLat * 0.45;
            lastX = e.clientX;
            lastY = e.clientY;
        }
    });

    function onPtrEnd(e) {
        const wasTap = dragActive && !dragMoved && ptrs.size === 1;
        ptrs.delete(e.pointerId);
        if (ptrs.size === 0) dragActive = false;

        if (wasTap) {
            const rect = hudCanvas.getBoundingClientRect();
            const px = e.clientX - rect.left;
            const py = e.clientY - rect.top;
            let best = null;
            let bestDist = 22;
            for (const pin of g.hitPins) {
                if (pin.box && px >= pin.box.x1 - 4 && px <= pin.box.x2 + 4 && py >= pin.box.y1 - 4 && py <= pin.box.y2 + 4) {
                    best = pin.f;
                    bestDist = 0;
                    break;
                }
                const d = Math.hypot(px - pin.x, py - pin.y);
                if (d < bestDist) {
                    bestDist = d;
                    best = pin.f;
                }
            }
            if (best) {
                selectFeature(best, true);
            } else {
                selectFeature(null, false);
            }
        }
    }

    hudCanvas.addEventListener('pointerup', onPtrEnd);
    hudCanvas.addEventListener('pointercancel', onPtrEnd);

    hudCanvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        g.flyTarget = null;
        const factor = e.deltaY > 0 ? 1.11 : 0.90;
        g.camDist = clamp(g.camDist * factor, 1.55, 6.8);
    }, { passive: false });

    // Toolbar controls
    btnBoundaries?.addEventListener('click', () => {
        g.showBoundaries = !g.showBoundaries;
        syncControlButtons();
    });
    btnLabels?.addEventListener('click', () => {
        g.showLabels = !g.showLabels;
        syncControlButtons();
    });
    btnGrid?.addEventListener('click', () => {
        g.showGrid = !g.showGrid;
        syncControlButtons();
    });
    btnPhase?.addEventListener('click', () => {
        g.livePhase = !g.livePhase;
        syncControlButtons();
    });
    btnSpin?.addEventListener('click', () => {
        g.autoSpin = !g.autoSpin;
        if (g.autoSpin) g.flyTarget = null;
        syncControlButtons();
    });
    btnList?.addEventListener('click', () => {
        g.listOpen = !g.listOpen;
        syncControlButtons();
    });
    listCloseEl?.addEventListener('click', () => {
        g.listOpen = false;
        syncControlButtons();
    });
    infoCloseEl?.addEventListener('click', () => selectFeature(null, false));

    btnZoomIn?.addEventListener('click', () => {
        g.flyTarget = null;
        g.camDist = clamp(g.camDist * 0.80, 1.55, 6.8);
    });
    btnZoomOut?.addEventListener('click', () => {
        g.flyTarget = null;
        g.camDist = clamp(g.camDist * 1.25, 1.55, 6.8);
    });
    btnReset?.addEventListener('click', () => {
        const body = SOLAR_GLOBE_BODIES[g.bodyId] || SOLAR_GLOBE_BODIES.moon;
        g.autoSpin = false;
        g.flyTarget = { ...body.defaultView };
        selectFeature(null, false);
        syncControlButtons();
    });

    bodySelectEl?.addEventListener('change', () => {
        loadBody(bodySelectEl.value, null);
    });

    photoBtnEl?.addEventListener('click', () => {
        close();
        if (typeof onBackToPhoto === 'function') onBackToPhoto();
    });
    closeBtnEl?.addEventListener('click', close);

    window.addEventListener('resize', resize);

    return {
        open,
        close,
        isOpen: () => g.open,
        supports: (id) => Boolean(SOLAR_GLOBE_BODIES[id]),
    };
}
