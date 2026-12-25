/**
 * solar.ts
 *
 * Real-time solar ephemeris, GMST celestial alignment, and continuous per-pixel
 * Lambertian day/night lighting texture renderer for MapLibre GL (3D Globe & 2D projections).
 *
 * Formulas follow NOAA / Meeus low-precision solar coordinates (~0.01° accuracy),
 * providing exact 1:1 true angular size rendering of the Sun and zero-banding,
 * smooth continuous day/twilight/night shading across the entire globe.
 */

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const SOLAR_RADIUS_AU = 0.00465047; // 695,700 km / 149,597,870.7 km

export const SOLAR_IMAGE_BOUNDS: [
  [number, number],
  [number, number],
  [number, number],
  [number, number],
] = [
  [-180, 85.051129],
  [180, 85.051129],
  [180, -85.051129],
  [-180, -85.051129],
];

export const TRANSPARENT_1PX_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

export interface SolarState {
  /** Timestamp used for calculation (ms since Unix epoch) */
  timestampMs: number;
  /** Julian Day */
  jd: number;
  /** Sun's equatorial Right Ascension in degrees [0, 360) */
  raDeg: number;
  /** Sun's equatorial Declination in degrees [-23.44, +23.44] */
  decDeg: number;
  /** Greenwich Mean Sidereal Time in degrees [0, 360) */
  gmstDeg: number;
  /** Subsolar latitude on Earth (WGS84 degrees, equals declination) */
  subsolarLat: number;
  /** Subsolar longitude on Earth (WGS84 degrees [-180, 180]) */
  subsolarLon: number;
  /** Earth–Sun distance in Astronomical Units (~0.983 to ~1.017 AU) */
  distanceAu: number;
  /** True physical angular radius of the Sun as seen from Earth (radians) */
  sunAngularRadiusRad: number;
  /** True physical angular diameter of the Sun in degrees (~0.524° - 0.542°) */
  sunAngularDiameterDeg: number;
  /** Unit direction vector from Earth toward the Sun in Earth-fixed ECEF */
  sunVectorEcef: [number, number, number];
}

function normalizeDeg360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function wrapLon180(deg: number): number {
  const x = normalizeDeg360(deg + 180) - 180;
  return x === -180 ? 180 : x;
}

/**
 * Computes exact real-time solar ephemeris & Earth subsolar point for any Date.
 */
export function computeSolarState(date: Date = new Date()): SolarState {
  const timestampMs = date.getTime();
  const jd = timestampMs / 86400000 + 2440587.5;
  const n = jd - 2451545.0; // Days since J2000.0 (2000-01-01 12:00 UTC)

  // Mean longitude & mean anomaly of the Sun
  const meanLon = normalizeDeg360(280.46 + 0.9856474 * n);
  const meanAnomDeg = normalizeDeg360(357.528 + 0.9856003 * n);
  const gRad = meanAnomDeg * DEG2RAD;

  // Ecliptic longitude & axial obliquity
  const eclipticLonDeg =
    meanLon + 1.915 * Math.sin(gRad) + 0.02 * Math.sin(2 * gRad);
  const eclipticLonRad = eclipticLonDeg * DEG2RAD;
  const obliquityRad = (23.439 - 0.0000004 * n) * DEG2RAD;

  // Equatorial coordinates (RA, Dec)
  const sinLam = Math.sin(eclipticLonRad);
  const cosLam = Math.cos(eclipticLonRad);
  const cosEps = Math.cos(obliquityRad);
  const sinEps = Math.sin(obliquityRad);

  const raDeg = normalizeDeg360(Math.atan2(cosEps * sinLam, cosLam) * RAD2DEG);
  const decRad = Math.asin(Math.max(-1, Math.min(1, sinEps * sinLam)));
  const decDeg = decRad * RAD2DEG;

  // Greenwich Mean Sidereal Time (degrees)
  const gmstDeg = normalizeDeg360(280.46061837 + 360.98564736629 * n);

  // Subsolar point on Earth
  const subsolarLat = decDeg;
  const subsolarLon = wrapLon180(raDeg - gmstDeg);

  // Earth–Sun distance (AU) & exact physical angular radius
  const distanceAu =
    1.00014 - 0.01671 * Math.cos(gRad) - 0.00014 * Math.cos(2 * gRad);
  const sunAngularRadiusRad = Math.atan(SOLAR_RADIUS_AU / distanceAu);
  const sunAngularDiameterDeg = sunAngularRadiusRad * 2 * RAD2DEG;

  // Sun unit vector in Earth-fixed ECEF (matches starfield.ts basis)
  const lonRad = subsolarLon * DEG2RAD;
  const latRad = subsolarLat * DEG2RAD;
  const sunVectorEcef: [number, number, number] = [
    Math.cos(latRad) * Math.cos(lonRad),
    Math.cos(latRad) * Math.sin(lonRad),
    Math.sin(latRad),
  ];

  return {
    timestampMs,
    jd,
    raDeg,
    decDeg,
    gmstDeg,
    subsolarLat,
    subsolarLon,
    distanceAu,
    sunAngularRadiusRad,
    sunAngularDiameterDeg,
    sunVectorEcef,
  };
}

/**
 * Evaluates exact continuous RGBA lighting overlay for a single point given
 * `cosZ = sin(solarElevation) ∈ [-1, +1]`:
 * - cosZ = +1.0 (subsolar noon): brightest warm sunlight glow
 * - cosZ =  0.0 (terminator): soft golden-hour twilight transition
 * - cosZ = -1.0 (midnight): deep navy night shadow
 */
export function computeSolarPixel(
  cosZ: number
): [number, number, number, number] {
  const clamped = Math.max(-1, Math.min(1, cosZ));

  // Layer 1: Continuous Lambertian sunlit radiance (brightest at zenith cosZ=+1, 0 at horizon)
  let outR = 0;
  let outG = 0;
  let outB = 0;
  let outA = 0;

  const over = (sr: number, sg: number, sb: number, sa: number) => {
    if (sa <= 0.0001) return;
    const newA = sa + outA * (1 - sa);
    if (newA <= 0.0001) return;
    outR = (sr * sa + outR * outA * (1 - sa)) / newA;
    outG = (sg * sa + outG * outA * (1 - sa)) / newA;
    outB = (sb * sa + outB * outA * (1 - sa)) / newA;
    outA = newA;
  };

  if (clamped > 0) {
    // Smooth cosine radiance peaking warmly at subsolar zenith
    const glow = Math.pow(clamped, 1.35);
    const dayR = 255;
    const dayG = 248 + 7 * glow;
    const dayB = 224 + 28 * glow;
    over(dayR, dayG, dayB, glow * 0.2);
  }

  // Layer 2: Continuous twilight-to-midnight dark shadow (smoothstep from +2° down to -18° solar elevation)
  const elevDeg = Math.asin(clamped) * RAD2DEG;
  if (elevDeg < 2) {
    const t = Math.max(0, Math.min(1, (2 - elevDeg) / 20));
    const smooth = t * t * (3 - 2 * t);
    // Subtle cool twilight transitioning monotonically into deep midnight #020617
    const nightR = 2 + 8 * (1 - smooth);
    const nightG = 6 + 12 * (1 - smooth);
    const nightB = 23 + 18 * (1 - smooth);
    over(nightR, nightG, nightB, smooth * 0.66);
  }

  return [
    Math.round(Math.max(0, Math.min(255, outR))),
    Math.round(Math.max(0, Math.min(255, outG))),
    Math.round(Math.max(0, Math.min(255, outB))),
    Math.round(Math.max(0, Math.min(255, outA * 255))),
  ];
}

/**
 * Generates a continuous per-pixel RGBA buffer covering Web Mercator [-180..180, -85.051..85.051].
 * Supports both 3D Globe (direct Mercator->WGS84) and arbitrary 2D flat projections via `unprojectFn`.
 */
export function renderSolarLightingRgba(
  solar: SolarState,
  width: number,
  height: number,
  unprojectFn?: (mercLon: number, mercLat: number) => [number, number] | null
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  const sinDec = Math.sin(solar.subsolarLat * DEG2RAD);
  const cosDec = Math.cos(solar.subsolarLat * DEG2RAD);
  const subLonRad = solar.subsolarLon * DEG2RAD;

  for (let py = 0; py < height; py++) {
    const v = (py + 0.5) / height;
    const mercLat =
      (Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180) / Math.PI;
    const rowOffset = py * width * 4;

    for (let px = 0; px < width; px++) {
      const u = (px + 0.5) / width;
      const mercLon = -180 + 360 * u;

      let lon = mercLon;
      let lat = mercLat;
      if (unprojectFn) {
        const geo = unprojectFn(mercLon, mercLat);
        if (!geo) continue; // Outside flat projection envelope -> alpha 0
        lon = geo[0];
        lat = geo[1];
      }

      const latRad = lat * DEG2RAD;
      const lonRad = lon * DEG2RAD;
      const cosZ =
        Math.sin(latRad) * sinDec +
        Math.cos(latRad) * cosDec * Math.cos(lonRad - subLonRad);

      const [r, g, b, a] = computeSolarPixel(cosZ);
      const idx = rowOffset + px * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    }
  }

  return data;
}

/**
 * Renders the continuous solar day/night lighting texture to a PNG data URL
 * for MapLibre GL's `ImageSource` (hardware bilinear `gl.LINEAR` filtering, zero banding).
 */
export function renderSolarLightingDataUrl(
  solar: SolarState,
  unprojectFn?: (mercLon: number, mercLat: number) => [number, number] | null,
  width = 512,
  height = 256
): string {
  if (typeof document === "undefined") return TRANSPARENT_1PX_PNG;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return TRANSPARENT_1PX_PNG;

  const rgba = renderSolarLightingRgba(solar, width, height, unprojectFn);
  const imgData = new ImageData(new Uint8ClampedArray(rgba), width, height);
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL("image/png");
}
