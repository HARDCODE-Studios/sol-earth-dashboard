/**
 * Astronomical calculations, solar system ephemeris, precession,
 * ENU horizontal transforms, stereographic projection, and device orientation math.
 */

export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;

export function wrap360(deg) {
    let x = deg % 360;
    if (x < 0) x += 360;
    return x;
}

export function wrap180(deg) {
    let x = wrap360(deg);
    return x > 180 ? x - 360 : x;
}

export function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Julian Date (UTC) for a JS Date object.
 */
export function julianDate(date) {
    return date.getTime() / 86400000 + 2440587.5;
}

/**
 * Greenwich Mean Sidereal Time in degrees [0, 360).
 * Meeus (Astronomical Algorithms, ch. 12).
 */
export function gmstDegrees(jd) {
    const T = (jd - 2451545.0) / 36525.0;
    const gmst =
        280.46061837 +
        360.98564736629 * (jd - 2451545.0) +
        0.000387933 * T * T -
        (T * T * T) / 38710000.0;
    return wrap360(gmst);
}

/**
 * Local Sidereal Time in degrees [0, 360).
 */
export function lstDegrees(jd, lonDeg) {
    return wrap360(gmstDegrees(jd) + lonDeg);
}

/**
 * Format degrees as Right Ascension "HHh MMm".
 */
export function formatRA(raDeg) {
    const hours = wrap360(raDeg) / 15;
    const h = Math.floor(hours);
    const m = Math.floor((hours - h) * 60);
    return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
}

/**
 * Format degrees as Declination "+DD° MM'".
 */
export function formatDec(decDeg) {
    const sign = decDeg >= 0 ? '+' : '-';
    const abs = Math.abs(decDeg);
    const d = Math.floor(abs);
    const m = Math.floor((abs - d) * 60);
    return `${sign}${String(d).padStart(2, '0')}° ${String(m).padStart(2, '0')}'`;
}

/**
 * Compass cardinal / intercardinal label from azimuth degrees.
 */
export function compassLabel(azDeg) {
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return dirs[Math.round(wrap360(azDeg) / 22.5) % 16];
}

/**
 * Equatorial (raDeg, decDeg) -> unit vector in J2000 equatorial Cartesian frame.
 */
export function raDecToVec(raDeg, decDeg) {
    const ra = raDeg * DEG;
    const dec = decDeg * DEG;
    const cd = Math.cos(dec);
    return [cd * Math.cos(ra), cd * Math.sin(ra), Math.sin(dec)];
}

/**
 * Multiply two 3x3 row-major matrices (Float64Array or 9-element Array).
 */
export function mat3Mul(a, b) {
    return [
        a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
        a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
        a[0] * b[2] + a[1] * b[5] + a[2] * b[8],

        a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
        a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
        a[3] * b[2] + a[4] * b[5] + a[5] * b[8],

        a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
        a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
        a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
    ];
}

/**
 * J2000 -> Equatorial of Date precession 3x3 matrix (IAU 1976 / Lieske / Meeus ch. 21).
 * Accurate across millennia so changing years shows true axial precession too.
 */
export function precessionMatrixJ2000ToDate(jd) {
    const T = (jd - 2451545.0) / 36525.0;
    if (Math.abs(T) < 0.005) {
        return [1, 0, 0, 0, 1, 0, 0, 0, 1];
    }
    const T2 = T * T;
    const T3 = T2 * T;
    const arcsecToRad = DEG / 3600;
    const zeta = (2306.2181 * T + 0.30188 * T2 + 0.017998 * T3) * arcsecToRad;
    const z = (2306.2181 * T + 1.09468 * T2 + 0.018203 * T3) * arcsecToRad;
    const theta = (2004.3109 * T - 0.42665 * T2 - 0.041833 * T3) * arcsecToRad;

    const cz = Math.cos(z), sz = Math.sin(z);
    const ct = Math.cos(theta), st = Math.sin(theta);
    const cze = Math.cos(zeta), sze = Math.sin(zeta);

    return [
        cz * ct * cze - sz * sze, -cz * ct * sze - sz * cze, -cz * st,
        sz * ct * cze + cz * sze, -sz * ct * sze + cz * cze, -sz * st,
        st * cze,                 -st * sze,                  ct,
    ];
}

/**
 * Equatorial-of-date unit vector -> Local Horizontal ENU [East, North, Up] 3x3 matrix.
 */
export function eqToEnuMatrix(lstDeg, latDeg) {
    const lst = lstDeg * DEG;
    const lat = latDeg * DEG;
    const sl = Math.sin(lst), cl = Math.cos(lst);
    const sp = Math.sin(lat), cp = Math.cos(lat);

    return [
        -sl,       cl,       0,
        -sp * cl, -sp * sl,  cp,
         cp * cl,  cp * sl,  sp,
    ];
}

/**
 * J2000 equatorial unit vector -> Local Horizontal ENU 3x3 matrix (includes precession).
 */
export function j2000ToEnuMatrix(jd, latDeg, lonDeg) {
    const lst = lstDegrees(jd, lonDeg);
    const mEqEnu = eqToEnuMatrix(lst, latDeg);
    const mPrec = precessionMatrixJ2000ToDate(jd);
    return mat3Mul(mEqEnu, mPrec);
}

/**
 * Convert ENU unit vector [e, n, u] -> { az, alt } in degrees.
 */
export function enuToAzAlt(e, n, u) {
    const alt = Math.asin(clamp(u, -1, 1)) * RAD;
    const az = wrap360(Math.atan2(e, n) * RAD);
    return { az, alt };
}

/**
 * Convert (azDeg, altDeg) -> ENU unit vector [e, n, u].
 */
export function azAltToEnu(azDeg, altDeg) {
    const az = azDeg * DEG;
    const alt = altDeg * DEG;
    const ca = Math.cos(alt);
    return [ca * Math.sin(az), ca * Math.cos(az), Math.sin(alt)];
}

/**
 * Equatorial (raDeg, decDeg) -> { az, alt, e, n, u } via precomputed matrix.
 */
export function transformVec(m, x, y, z) {
    return [
        m[0] * x + m[1] * y + m[2] * z,
        m[3] * x + m[4] * y + m[5] * z,
        m[6] * x + m[7] * y + m[8] * z,
    ];
}

/**
 * Build camera basis matrix (ENU -> Camera [right, up, forward]) from (azDeg, altDeg, rollDeg).
 */
export function cameraMatrixFromAzAlt(azDeg, altDeg, rollDeg = 0) {
    const az = azDeg * DEG;
    const alt = altDeg * DEG;
    const ca = Math.cos(alt), sa = Math.sin(alt);
    const saz = Math.sin(az), caz = Math.cos(az);

    // Forward vector in ENU
    const fx = ca * saz;
    const fy = ca * caz;
    const fz = sa;

    // Right vector in ENU (East when facing North): F x [0, 0, 1] normalized = [caz, -saz, 0]
    let rx = caz;
    let ry = -saz;
    let rz = 0;

    // Up vector in ENU: R x F
    let ux = -sa * saz;
    let uy = -sa * caz;
    let uz = ca;

    if (rollDeg) {
        const r = rollDeg * DEG;
        const cr = Math.cos(r), sr = Math.sin(r);
        const rx2 = rx * cr + ux * sr;
        const ry2 = ry * cr + uy * sr;
        const rz2 = rz * cr + uz * sr;
        const ux2 = -rx * sr + ux * cr;
        const uy2 = -ry * sr + uy * cr;
        const uz2 = -rz * sr + uz * cr;
        rx = rx2; ry = ry2; rz = rz2;
        ux = ux2; uy = uy2; uz = uz2;
    }

    return [
        rx, ry, rz,
        ux, uy, uz,
        fx, fy, fz,
    ];
}

/**
 * Normalize a 3D vector in place or return new array.
 */
export function vecNorm(v) {
    const len = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / len, v[1] / len, v[2] / len];
}

export function vecCross(a, b) {
    return [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ];
}

/**
 * Build camera basis [R, U, F] in ENU from W3C DeviceOrientation Euler angles
 * (alpha, beta, gamma in degrees), screen orientation angle (degrees), and
 * optional magnetic/user yaw offset (degrees clockwise from north).
 *
 * Returns { right, up, forward, az, alt }.
 */
export function cameraBasisFromDeviceOrientation(alphaDeg, betaDeg, gammaDeg, screenAngleDeg = 0, yawOffsetDeg = 0) {
    const a = (alphaDeg - yawOffsetDeg) * DEG;
    const b = betaDeg * DEG;
    const g = gammaDeg * DEG;

    const cA = Math.cos(a), sA = Math.sin(a);
    const cB = Math.cos(b), sB = Math.sin(b);
    const cG = Math.cos(g), sG = Math.sin(g);

    // Intrinsic Z-X'-Y'' rotation matrix R_dev_to_enu = Rz(a) * Rx(b) * Ry(g)
    // Columns are where device axes X_d, Y_d, Z_d point in ENU world coordinates:
    const xDev = [
        cA * cG - sA * sB * sG,
        sA * cG + cA * sB * sG,
        -cB * sG,
    ];
    const yDev = [
        -sA * cB,
        cA * cB,
        sB,
    ];
    const zDev = [
        cA * sG + sA * sB * cG,
        sA * sG - cA * sB * cG,
        cB * cG,
    ];

    // Compensate for screen rotation (0, 90, 180, 270 / -90)
    const sa = -screenAngleDeg * DEG;
    const cS = Math.cos(sa), sS = Math.sin(sa);

    // Screen Right = cos(sa)*xDev + sin(sa)*yDev
    const right = vecNorm([
        cS * xDev[0] + sS * yDev[0],
        cS * xDev[1] + sS * yDev[1],
        cS * xDev[2] + sS * yDev[2],
    ]);
    // Screen Up = -sin(sa)*xDev + cos(sa)*yDev
    const up = vecNorm([
        -sS * xDev[0] + cS * yDev[0],
        -sS * xDev[1] + cS * yDev[1],
        -sS * xDev[2] + cS * yDev[2],
    ]);
    // Back camera (sky look direction) = -zDev
    const forward = vecNorm([-zDev[0], -zDev[1], -zDev[2]]);

    const { az, alt } = enuToAzAlt(forward[0], forward[1], forward[2]);
    return { right, up, forward, az, alt };
}

/**
 * B-V color index -> crisp star RGB string for canvas rendering.
 * Optional redNightMode returns astronomical night-vision red shades.
 */
export function bvToColor(bv, redNightMode = false) {
    if (redNightMode) {
        const t = clamp((bv + 0.3) / 2.2, 0, 1);
        const r = Math.round(255 - t * 35);
        const g = Math.round(78 - t * 38);
        const b = Math.round(52 - t * 32);
        return `rgb(${r},${g},${b})`;
    }
    const v = clamp(bv, -0.4, 2.0);
    let r, g, b;
    if (v < 0.0) {
        const t = (v + 0.4) / 0.4;
        r = Math.round(158 + 52 * t);
        g = Math.round(188 + 38 * t);
        b = 255;
    } else if (v < 0.4) {
        const t = v / 0.4;
        r = Math.round(210 + 42 * t);
        g = Math.round(226 + 24 * t);
        b = 255;
    } else if (v < 0.8) {
        const t = (v - 0.4) / 0.4;
        r = 255;
        g = Math.round(250 - 18 * t);
        b = Math.round(255 - 48 * t);
    } else if (v < 1.3) {
        const t = (v - 0.8) / 0.5;
        r = 255;
        g = Math.round(232 - 36 * t);
        b = Math.round(207 - 65 * t);
    } else {
        const t = (v - 1.3) / 0.7;
        r = 255;
        g = Math.round(196 - 48 * t);
        b = Math.round(142 - 64 * t);
    }
    return `rgb(${r},${g},${b})`;
}

/**
 * Obliquity of the ecliptic in degrees for Julian Date jd.
 */
export function obliquityDeg(jd) {
    const T = (jd - 2451545.0) / 36525.0;
    return 23.439291 - 0.0130042 * T;
}

/**
 * Ecliptic (lonDeg, latDeg) -> Equatorial (raDeg, decDeg).
 */
export function eclipticToEquatorial(lonDeg, latDeg, epsDeg) {
    const l = lonDeg * DEG;
    const b = latDeg * DEG;
    const e = epsDeg * DEG;
    const sinDec = Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l);
    const dec = Math.asin(clamp(sinDec, -1, 1)) * RAD;
    const y = Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e);
    const x = Math.cos(l);
    const ra = wrap360(Math.atan2(y, x) * RAD);
    return { ra, dec };
}

/**
 * Low-precision Sun position + Earth-Sun distance (accurate to ~0.01 deg, 1900-2100+).
 */
export function computeSun(jd) {
    const d = jd - 2451545.0;
    const g = wrap360(357.529 + 0.98560028 * d);
    const q = wrap360(280.459 + 0.98564736 * d);
    const L = wrap360(q + 1.915 * Math.sin(g * DEG) + 0.020 * Math.sin(2 * g * DEG));
    const distAU = 1.00014 - 0.01671 * Math.cos(g * DEG) - 0.00014 * Math.cos(2 * g * DEG);
    const angularRadiusDeg = 0.266564 / distAU;
    const eps = obliquityDeg(jd);
    const { ra, dec } = eclipticToEquatorial(L, 0, eps);
    return {
        id: 'sun',
        name: 'Sun',
        type: 'solar',
        ra,
        dec,
        lon: L,
        distAU,
        angularRadiusDeg,
        angularDiameterArcmin: angularRadiusDeg * 120,
        mag: -26.74,
        color: '#ffdf6b',
        radius: 9,
    };
}

/**
 * Meeus Moon position, geocentric distance, true 3D phase angle & apparent size.
 * Accepts either sunObj ({ lon, ra, dec, distAU }) or sunLonDeg number.
 */
export function computeMoon(jd, sunOrLon) {
    const sunObj = (sunOrLon && typeof sunOrLon === 'object') ? sunOrLon : null;
    const sunLonDeg = sunObj ? sunObj.lon : Number(sunOrLon || 0);
    const sunDistAU = sunObj?.distAU || 1.0;

    const d = jd - 2451545.0;
    const L0 = wrap360(218.316 + 13.176396 * d);
    const M = wrap360(134.963 + 13.064993 * d);
    const F = wrap360(93.272 + 13.229350 * d);
    const D = wrap360(L0 - sunLonDeg);
    const Ms = wrap360(357.529 + 0.98560028 * d);

    const lon = wrap360(
        L0 +
        6.289 * Math.sin(M * DEG) +
        1.274 * Math.sin((2 * D - M) * DEG) +
        0.658 * Math.sin(2 * D * DEG) +
        0.214 * Math.sin(2 * M * DEG) -
        0.186 * Math.sin(Ms * DEG)
    );
    const lat = 5.128 * Math.sin(F * DEG) + 0.281 * Math.sin((M + F) * DEG);
    const eps = obliquityDeg(jd);
    const { ra, dec } = eclipticToEquatorial(lon, lat, eps);

    // Earth-Moon distance in km (Meeus Ch. 47 principal periodic terms, ~100 km accuracy)
    const distKm = 385000.56
        - 20905.355 * Math.cos(M * DEG)
        - 3699.111 * Math.cos((2 * D - M) * DEG)
        - 2955.968 * Math.cos(2 * D * DEG)
        - 569.925 * Math.cos(2 * M * DEG)
        + 48.888 * Math.cos(Ms * DEG)
        - 3.149 * Math.cos(2 * F * DEG)
        + 246.158 * Math.cos((2 * D - 2 * M) * DEG)
        - 152.138 * Math.cos((2 * D - Ms - M) * DEG)
        - 170.733 * Math.cos((2 * D + M) * DEG)
        - 204.586 * Math.cos((2 * D - Ms) * DEG);

    const MOON_RADIUS_KM = 1737.4;
    const MEAN_MOON_DIST_KM = 384400;
    const angularRadiusDeg = Math.asin(clamp(MOON_RADIUS_KM / distKm, 0, 1)) * RAD;
    const angularDiameterArcmin = angularRadiusDeg * 120;
    const sizeRatio = MEAN_MOON_DIST_KM / distKm; // ~0.945 (apogee) to ~1.078 (perigee)

    // True 3D geocentric elongation & selenocentric phase angle (Meeus Ch. 48)
    const elongation = wrap360(lon - sunLonDeg);
    const waxing = elongation < 180;
    const ageDays = (elongation / 360) * 29.530588853;

    let phaseAngleRad = (180 - Math.abs(elongation - 180)) * DEG;
    // Flip so 0 = Full, PI = New
    phaseAngleRad = Math.PI - phaseAngleRad;
    if (sunObj && Number.isFinite(sunObj.ra) && Number.isFinite(sunObj.dec)) {
        const mVec = raDecToVec(ra, dec);
        const sVec = raDecToVec(sunObj.ra, sunObj.dec);
        const cosPsi = clamp(mVec[0] * sVec[0] + mVec[1] * sVec[1] + mVec[2] * sVec[2], -1, 1);
        const psi = Math.acos(cosPsi);
        const sunDistKm = sunDistAU * 149597870.7;
        phaseAngleRad = Math.atan2(sunDistKm * Math.sin(psi), distKm - sunDistKm * Math.cos(psi));
    }

    const illumination = 0.5 * (1 + Math.cos(phaseAngleRad));
    const phaseAngleDeg = phaseAngleRad * RAD;

    let phaseName = 'New Moon';
    if (elongation < 22.5 || elongation >= 337.5) phaseName = 'New Moon';
    else if (elongation < 67.5) phaseName = 'Waxing Crescent';
    else if (elongation < 112.5) phaseName = 'First Quarter';
    else if (elongation < 157.5) phaseName = 'Waxing Gibbous';
    else if (elongation < 202.5) phaseName = 'Full Moon';
    else if (elongation < 247.5) phaseName = 'Waning Gibbous';
    else if (elongation < 292.5) phaseName = 'Last Quarter';
    else phaseName = 'Waning Crescent';

    let distanceNote = '';
    if (phaseName === 'Full Moon' && distKm <= 362000) distanceNote = 'Supermoon';
    else if (phaseName === 'Full Moon' && distKm >= 403000) distanceNote = 'Micromoon';
    else if (distKm <= 364000) distanceNote = 'Near Perigee';
    else if (distKm >= 400000) distanceNote = 'Near Apogee';

    return {
        id: 'moon',
        name: 'Moon',
        type: 'moon',
        ra,
        dec,
        lon,
        lat,
        epsDeg: eps,
        distKm,
        distAU: distKm / 149597870.7,
        angularRadiusDeg,
        angularDiameterArcmin,
        sizeRatio,
        distanceNote,
        ageDays,
        phaseAngleRad,
        phaseAngleDeg,
        mag: -12.74 + (1 - illumination) * 8.5,
        illumination,
        elongation,
        waxing,
        phaseName,
        color: '#e8edf7',
        radius: 8,
    };
}

/**
 * Standish / JPL Table 1 Keplerian elements (J2000, rates per Julian century).
 * [name, a, da, e, de, I, dI, L, dL, wBar, dwBar, O, dO, color, baseMag, eqDiamKm]
 */
const PLANET_ELEMENTS = [
    ['Mercury', 0.38709927, 0.00000037, 0.20563593, 0.00001906, 7.00497902, -0.00594749, 252.25032350, 149472.67411175, 77.45779628, 0.16047689, 48.33076593, -0.12534081, '#cbd5e1', -0.4, 4879],
    ['Venus',   0.72333566, 0.00000390, 0.00677672, -0.00004107, 3.39467605, -0.00078890, 181.97909950, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418, '#fef3c7', -4.1, 12104],
    ['Earth',   1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668, 100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0.0, 0.0, '#60a5fa', 0, 12756],
    ['Mars',    1.52371034, 0.00001847, 0.09339410, 0.00007882, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343, '#fb923c', 0.2, 6792],
    ['Jupiter', 5.20288700, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714, 34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106, '#fde68a', -2.3, 142984],
    ['Saturn',  9.53667594, -0.00125060, 0.05386179, -0.00050991, 2.48599187, 0.00193609, 49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794, '#fcd34d', 0.5, 120536],
    ['Uranus',  19.18916464, -0.00196176, 0.04725744, -0.00004397, 0.77263783, -0.00242939, 313.23810451, 428.48202785, 170.95427630, 0.40805281, 74.01692503, 0.04240589, '#67e8f9', 5.7, 51118],
    ['Neptune', 30.06992276, 0.00026291, 0.00859048, 0.00005105, 1.77004347, 0.00035372, -55.12002969, 218.45945325, 44.96476227, -0.32241464, 131.78422574, -0.00508664, '#60a5fa', 7.8, 49528],
];

function computePlanetMagnitude(name, rHelio, distAU, phaseDeg) {
    const fv = 5 * Math.log10(Math.max(1e-4, rHelio * distAU));
    const i = phaseDeg;
    switch (name) {
        case 'Mercury': return -0.42 + fv + 0.0380 * i - 0.000273 * i * i + 0.000002 * i * i * i;
        case 'Venus':   return -4.40 + fv + 0.0009 * i + 0.000239 * i * i - 0.00000065 * i * i * i;
        case 'Mars':    return -1.52 + fv + 0.016 * i;
        case 'Jupiter': return -9.40 + fv + 0.005 * i;
        case 'Saturn':  return -8.88 + fv + 0.044 * i;
        case 'Uranus':  return -7.19 + fv;
        case 'Neptune': return -6.87 + fv;
        default:        return fv;
    }
}

function helioEclipticXYZ(el, T) {
    const a = el[1] + el[2] * T;
    const e = el[3] + el[4] * T;
    const I = (el[5] + el[6] * T) * DEG;
    const L = el[7] + el[8] * T;
    const wBar = el[9] + el[10] * T;
    const O = (el[11] + el[12] * T) * DEG;
    const w = (wBar - (el[11] + el[12] * T)) * DEG;
    const M = wrap180(L - wBar) * DEG;

    // Solve Kepler's equation E - e*sin(E) = M
    let E = M + e * Math.sin(M);
    for (let i = 0; i < 6; i++) {
        const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
        E -= dE;
        if (Math.abs(dE) < 1e-7) break;
    }

    const xp = a * (Math.cos(E) - e);
    const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);

    const cw = Math.cos(w), sw = Math.sin(w);
    const cO = Math.cos(O), sO = Math.sin(O);
    const cI = Math.cos(I), sI = Math.sin(I);

    const x = (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp;
    const y = (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp;
    const z = (sw * sI) * xp + (cw * sI) * yp;
    return [x, y, z];
}

/**
 * Classical Keplerian elements at epoch JD 2451544.5 (J2000.0).
 * [name, aAU, e, iDeg, omegaNodeDeg, argPeriDeg, meanAnomDeg, nDegPerDay, color, absMag, diamKm]
 */
const DWARF_ELEMENTS = [
    ['Ceres',    2.7665, 0.078375, 10.58336,  80.49437,  73.92276,   6.06964, 0.214195, '#d6d3d1',  3.34,  939],
    ['Pluto',   39.4980, 0.247857, 17.16588, 110.24424, 115.15137,  14.09339, 0.003971, '#e7d3b0', -0.70, 2376],
    ['Haumea',  42.9070, 0.199923, 28.20617, 121.93337, 240.59030, 189.59408, 0.003507, '#cbd5e1',  0.14, 1560],
    ['Makemake',45.3700, 0.164526, 29.00019,  79.27499, 296.27991, 139.71969, 0.003225, '#f5d0a9', -0.25, 1430],
    ['Eris',    68.1390, 0.432503, 43.74048,  36.12854, 150.84505, 194.28884, 0.001752, '#e2e8f0', -1.26, 2326],
];

function helioKeplerXYZ(el, jd) {
    const a = el[1];
    const e = el[2];
    const I = el[3] * DEG;
    const O = el[4] * DEG;
    const w = el[5] * DEG;
    const M = wrap180(el[6] + el[7] * (jd - 2451544.5)) * DEG;

    let E = M + e * Math.sin(M);
    for (let i = 0; i < 8; i++) {
        const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
        E -= dE;
        if (Math.abs(dE) < 1e-8) break;
    }

    const xp = a * (Math.cos(E) - e);
    const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const cw = Math.cos(w), sw = Math.sin(w);
    const cO = Math.cos(O), sO = Math.sin(O);
    const cI = Math.cos(I), sI = Math.sin(I);
    const x = (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp;
    const y = (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp;
    const z = (sw * sI) * xp + (cw * sI) * yp;
    return [x, y, z];
}

/**
 * Compute Sun, Moon, and major planets in Equatorial-of-date coordinates for jd.
 */
export function computeSolarSystem(jd) {
    const T = (jd - 2451545.0) / 36525.0;
    const eps = obliquityDeg(jd);
    const sun = computeSun(jd);
    const moon = computeMoon(jd, sun);

    const earthPos = helioEclipticXYZ(PLANET_ELEMENTS[2], T);
    const results = [sun, moon];

    for (const el of PLANET_ELEMENTS) {
        if (el[0] === 'Earth') continue;
        const p = helioEclipticXYZ(el, T);
        const rHelio = Math.hypot(p[0], p[1], p[2]);
        const gx = p[0] - earthPos[0];
        const gy = p[1] - earthPos[1];
        const gz = p[2] - earthPos[2];
        const dist = Math.hypot(gx, gy, gz);
        const lon = wrap360(Math.atan2(gy, gx) * RAD);
        const lat = Math.asin(clamp(gz / dist, -1, 1)) * RAD;
        const { ra, dec } = eclipticToEquatorial(lon, lat, eps);

        // True phase angle Sun-Planet-Earth & illumination fraction
        const cosPhase = clamp((p[0] * gx + p[1] * gy + p[2] * gz) / (rHelio * dist), -1, 1);
        const phaseAngleRad = Math.acos(cosPhase);
        const phaseAngleDeg = phaseAngleRad * RAD;
        const illumination = 0.5 * (1 + cosPhase);

        // Apparent angular diameter (arcseconds) and true phase-law magnitude
        const eqDiamKm = el[15] || 12000;
        const angularDiameterArcsec = (eqDiamKm / (dist * 149597870.7)) * RAD * 3600;
        const angularRadiusDeg = angularDiameterArcsec / 7200;
        const mag = computePlanetMagnitude(el[0], rHelio, dist, phaseAngleDeg);

        results.push({
            id: el[0].toLowerCase(),
            name: el[0],
            type: 'planet',
            ra,
            dec,
            lon,
            lat,
            distAU: dist,
            rHelioAU: rHelio,
            phaseAngleRad,
            phaseAngleDeg,
            illumination,
            angularDiameterArcsec,
            angularRadiusDeg,
            mag,
            color: el[13],
            radius: el[0] === 'Venus' || el[0] === 'Jupiter' ? 5.5 : 4.5,
        });
    }

    for (const el of DWARF_ELEMENTS) {
        const p = helioKeplerXYZ(el, jd);
        const rHelio = Math.hypot(p[0], p[1], p[2]);
        const gx = p[0] - earthPos[0];
        const gy = p[1] - earthPos[1];
        const gz = p[2] - earthPos[2];
        const dist = Math.hypot(gx, gy, gz);
        const lon = wrap360(Math.atan2(gy, gx) * RAD);
        const lat = Math.asin(clamp(gz / dist, -1, 1)) * RAD;
        const { ra, dec } = eclipticToEquatorial(lon, lat, eps);
        const mag = el[9] + 5 * Math.log10(Math.max(1e-4, rHelio * dist));
        results.push({
            id: el[0].toLowerCase(),
            name: el[0],
            type: 'planet',
            dwarf: true,
            ra,
            dec,
            lon,
            lat,
            distAU: dist,
            rHelioAU: rHelio,
            illumination: 1,
            mag,
            color: el[8],
            radius: 3.4,
        });
    }
    return results;
}

/**
 * Estimate hours from given Date until an object at (raDeg) reaches upper culmination
 * (meridian transit) for observer longitude lonDeg.
 */
export function hoursToCulmination(date, raDeg, lonDeg) {
    const lst = lstDegrees(julianDate(date), lonDeg);
    const diffDeg = wrap180(raDeg - lst);
    // Sidereal rate is ~15.04107 deg per solar hour
    return diffDeg / 15.04107;
}
