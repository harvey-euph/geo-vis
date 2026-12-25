/**
 * preprocess-data.mjs
 *
 * Single-source ADM2-first geographic data pipeline for Geo-Vis.
 *
 * Inputs:
 *   - data/geoBoundariesCGAZ_ADM2.geojson  (raw ADM2 boundaries from geoBoundaries CGAZ)
 *   - data/adm-hierarchy-map.json          (git-tracked ADM2 -> ADM1 -> ADM0 name/ID manifest)
 *   - data/adm2-patches.geojson            (optional git-tracked fixes for upstream CGAZ defects:
 *                                           URY complete ADM1s, FRA overseas departments, Lake Victoria split)
 *
 * Pipeline (guarantees 100% edge-for-edge alignment across ADM0 / ADM1 / ADM2):
 *   1. Simplify raw ADM2 once with mapshaper topological planar Douglas-Peucker
 *   2. Encode per-country `public/data/by-country/{CODE}/adm2.fgb`
 *   3. Topologically dissolve ADM2 -> ADM1 via `adm-hierarchy-map.json`
 *      -> Encode per-country `public/data/by-country/{CODE}/adm1.fgb`
 *   4. Topologically dissolve ADM1 -> ADM0 by country code (`shapeGroup`)
 *      -> Encode global `public/data/adm0.fgb`
 *   5. Write `public/data/metadata.json` with counts, bboxes, and cache-busting timestamp
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { geojson as fgbGeojson } from "flatgeobuf";

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "data");
const RAW_ADM2_PATH = path.join(DATA_DIR, "geoBoundariesCGAZ_ADM2.geojson");
const HIERARCHY_MAP_PATH = path.join(DATA_DIR, "adm-hierarchy-map.json");
const PATCHES_PATH = path.join(DATA_DIR, "adm2-patches.geojson");
const OUT_DIR = path.join(ROOT, "public", "data");
const BY_COUNTRY_DIR = path.join(OUT_DIR, "by-country");
const TMP_DIR = path.join(OUT_DIR, ".tmp");
const MAPSHAPER_JS = path.join(ROOT, "node_modules", "mapshaper", "bin", "mapshaper");

function ensureInputsExist() {
  if (!fs.existsSync(HIERARCHY_MAP_PATH)) {
    console.error(
      `[preprocess] Missing ${HIERARCHY_MAP_PATH}. Ensure git checkout is complete.`
    );
    process.exit(1);
  }
  if (!fs.existsSync(RAW_ADM2_PATH)) {
    console.error(`[preprocess] Missing raw ADM2 file: ${RAW_ADM2_PATH}`);
    console.error("");
    console.error("Choose one of the following:");
    console.error(
      "  Option A (Quick — recommended): run `npm run download:data` to fetch prebuilt FGB files (~14 MB) from GitHub Releases."
    );
    console.error(
      "  Option B (Rebuild from raw ADM2): download `geoBoundariesCGAZ_ADM2.geojson` from"
    );
    console.error("    https://www.geoboundaries.org/downloadCGAZ.html");
    console.error("    save it to `data/geoBoundariesCGAZ_ADM2.geojson`, then re-run `npm run preprocess`.");
    process.exit(1);
  }
}

function runMapshaper(args, label) {
  console.log(`[mapshaper] ${label}...`);
  execFileSync(
    process.execPath,
    ["--max-old-space-size=8192", MAPSHAPER_JS, ...args],
    { stdio: "inherit" }
  );
}

function computeGeometryBbox(geometry) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  if (!geometry || !geometry.coordinates) {
    return [-180, -90, 180, 90];
  }

  const polys =
    geometry.type === "MultiPolygon"
      ? geometry.coordinates
      : geometry.type === "Polygon"
        ? [geometry.coordinates]
        : [];

  for (const poly of polys) {
    for (const ring of poly) {
      for (const pt of ring) {
        const x = pt[0];
        const y = pt[1];
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (!Number.isFinite(minX)) return [-180, -90, 180, 90];
  return [
    Number(minX.toFixed(4)),
    Number(minY.toFixed(4)),
    Number(maxX.toFixed(4)),
    Number(maxY.toFixed(4)),
  ];
}

function validGeometry(geom) {
  if (!geom || !geom.coordinates || geom.coordinates.length === 0) return false;
  if (geom.type === "Polygon") {
    return geom.coordinates[0] && geom.coordinates[0].length >= 4;
  }
  if (geom.type === "MultiPolygon") {
    return geom.coordinates.some((p) => p[0] && p[0].length >= 4);
  }
  return false;
}

function ringUnsignedArea(ring) {
  if (!ring || ring.length < 4) return 0;
  let a = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return Math.abs(a) / 2;
}

function cleanTinyHoles(geom, minHoleArea = 0.0004) {
  const cleanPoly = (poly) => {
    if (!poly || poly.length <= 1) return poly;
    const kept = [poly[0]];
    for (let i = 1; i < poly.length; i++) {
      if (ringUnsignedArea(poly[i]) >= minHoleArea) {
        kept.push(poly[i]);
      }
    }
    return kept;
  };

  if (geom.type === "Polygon") {
    return { type: "Polygon", coordinates: cleanPoly(geom.coordinates) };
  }
  if (geom.type === "MultiPolygon") {
    const cleaned = geom.coordinates
      .filter((p) => p && p[0] && p[0].length >= 4)
      .map(cleanPoly);
    return { type: "MultiPolygon", coordinates: cleaned };
  }
  return geom;
}

function countGeometryVertices(geom) {
  const polys =
    geom.type === "MultiPolygon" ? geom.coordinates : [geom.coordinates];
  let count = 0;
  for (const poly of polys) {
    for (const ring of poly) {
      count += Math.max(0, ring.length - 1);
    }
  }
  return count;
}

async function main() {
  ensureInputsExist();

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(BY_COUNTRY_DIR, { recursive: true });
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
  fs.mkdirSync(TMP_DIR, { recursive: true });

  // Load git-tracked ADM2 -> ADM1 -> ADM0 hierarchy mapping
  const hierarchyMap = JSON.parse(fs.readFileSync(HIERARCHY_MAP_PATH, "utf-8"));
  const countryNames = hierarchyMap.countries || {};
  const adm2ToAdm1 = new Map(); // adm2ShapeID -> { adm1Id, adm1Name, shapeGroup }
  const firstAdm1ByCountry = new Map(); // fallback if an ADM2 ID isn't in map

  for (const [cc, adm1Entries] of Object.entries(hierarchyMap.adm1ByCountry || {})) {
    for (const [adm1Id, adm1Name, adm2Ids] of adm1Entries) {
      if (!firstAdm1ByCountry.has(cc)) {
        firstAdm1ByCountry.set(cc, { adm1Id, adm1Name });
      }
      for (const a2Id of adm2Ids) {
        adm2ToAdm1.set(a2Id, { adm1Id, adm1Name, shapeGroup: cc });
      }
    }
  }

  const tmpAdm2Simp = path.join(TMP_DIR, "adm2-simplified.geojson");
  const tmpAdm2Tagged = path.join(TMP_DIR, "adm2-tagged.geojson");
  const tmpAdm1Dissolved = path.join(TMP_DIR, "adm1-dissolved.geojson");
  const tmpAdm0Dissolved = path.join(TMP_DIR, "adm0-dissolved.geojson");

  // -------------------------------------------------------------------------
  // Step 1: Simplify raw ADM2 ONCE with global topological Douglas-Peucker
  //         so all shared borders across ADM2 / ADM1 / ADM0 stay 100% aligned
  // -------------------------------------------------------------------------
  runMapshaper(
    [
      RAW_ADM2_PATH,
      "-snap",
      "interval=0.001",
      "-simplify",
      "planar",
      "dp",
      "interval=0.004",
      "keep-shapes",
      "-clean",
      "gap-fill-area=25km2",
      "-o",
      "format=geojson",
      "precision=0.0001",
      tmpAdm2Simp,
    ],
    "Simplifying geoBoundariesCGAZ_ADM2.geojson topologically (interval=0.004°)"
  );

  // -------------------------------------------------------------------------
  // Step 2: Apply git-tracked geometry patches (if present), tag every ADM2
  //         with its parent ADM1/ADM0, and encode per-country adm2.fgb
  // -------------------------------------------------------------------------
  let patchFeatures = [];
  const replacedCountries = new Set();
  const replacedFeatureIds = new Set();

  if (fs.existsSync(PATCHES_PATH)) {
    const patchFc = JSON.parse(fs.readFileSync(PATCHES_PATH, "utf-8"));
    patchFeatures = patchFc.features || [];
    for (const pf of patchFeatures) {
      const action = pf.properties?.patchAction;
      if (action === "replace_country" && pf.properties?.shapeGroup) {
        replacedCountries.add(String(pf.properties.shapeGroup).trim());
      } else if (action === "replace_feature" && pf.properties?.replaceShapeID) {
        replacedFeatureIds.add(String(pf.properties.replaceShapeID).trim());
      }
    }
    console.log(
      `[preprocess] Loaded ${patchFeatures.length} geometry patches from data/adm2-patches.geojson ` +
        `(replace_country: [${[...replacedCountries].join(", ")}], replace_feature: ${replacedFeatureIds.size})`
    );
  }

  console.log("[preprocess] Tagging ADM2 features & encoding per-country adm2.fgb...");
  const adm2Raw = JSON.parse(fs.readFileSync(tmpAdm2Simp, "utf-8"));
  const adm2ByCountry = new Map();
  const taggedForAdm1Dissolve = [];
  let totalAdm2 = 0;
  let totalAdm2Verts = 0;
  let skippedByPatch = 0;

  const pushAdm2Feature = (feat, fallbackIndex, isPatch = false) => {
    if (!validGeometry(feat.geometry)) return;
    const geom = cleanTinyHoles(feat.geometry, 0.0001);
    if (!validGeometry(geom)) return;

    const shapeGroup = String(feat.properties?.shapeGroup || "UNK").trim();
    const shapeName = String(feat.properties?.shapeName || "Unknown ADM2").trim();
    const shapeID = String(
      feat.properties?.shapeID || `ADM2_${shapeGroup}_${fallbackIndex}`
    ).trim();

    if (!isPatch) {
      if (replacedCountries.has(shapeGroup) || replacedFeatureIds.has(shapeID)) {
        skippedByPatch++;
        return;
      }
    }

    const adm0Name = countryNames[shapeGroup] || shapeGroup;
    const bbox = computeGeometryBbox(geom);

    const parent =
      (isPatch && feat.properties?.adm1ShapeID && feat.properties?.adm1ShapeName
        ? {
            adm1Id: String(feat.properties.adm1ShapeID).trim(),
            adm1Name: String(feat.properties.adm1ShapeName).trim(),
          }
        : null) ||
      adm2ToAdm1.get(shapeID) ||
      firstAdm1ByCountry.get(shapeGroup) || {
        adm1Id: `ADM1_${shapeGroup}_0`,
        adm1Name: adm0Name,
      };

    const normalized = {
      type: "Feature",
      properties: {
        shapeID,
        shapeGroup,
        shapeName,
        shapeType: "ADM2",
        adm0Name,
        bboxStr: JSON.stringify(bbox),
      },
      geometry: geom,
    };

    if (!adm2ByCountry.has(shapeGroup)) adm2ByCountry.set(shapeGroup, []);
    adm2ByCountry.get(shapeGroup).push(normalized);
    totalAdm2++;
    totalAdm2Verts += countGeometryVertices(geom);

    // Prepare lightweight feature for ADM2 -> ADM1 dissolve
    taggedForAdm1Dissolve.push({
      type: "Feature",
      properties: {
        adm1ShapeID: parent.adm1Id,
        adm1ShapeName: parent.adm1Name,
        shapeGroup,
        adm0Name,
      },
      geometry: geom,
    });
  };

  for (let i = 0; i < adm2Raw.features.length; i++) {
    pushAdm2Feature(adm2Raw.features[i], i, false);
  }
  for (let i = 0; i < patchFeatures.length; i++) {
    pushAdm2Feature(patchFeatures[i], i, true);
  }
  if (patchFeatures.length > 0) {
    console.log(
      `[preprocess] Applied patches: skipped ${skippedByPatch} defective raw ADM2 features, inserted ${patchFeatures.length} patched features`
    );
  }

  // Write per-country ADM2 FGBs
  for (const [shapeGroup, feats] of adm2ByCountry.entries()) {
    const cDir = path.join(BY_COUNTRY_DIR, shapeGroup);
    fs.mkdirSync(cDir, { recursive: true });
    const bytes = fgbGeojson.serialize({
      type: "FeatureCollection",
      features: feats,
    });
    fs.writeFileSync(path.join(cDir, "adm2.fgb"), Buffer.from(bytes));
  }
  console.log(
    `[preprocess] Wrote ${adm2ByCountry.size} country adm2.fgb files (${totalAdm2} ADM2 features, ${totalAdm2Verts} vertices)`
  );

  // Free ADM2 raw memory before dissolve
  adm2Raw.features = [];
  const adm2CountsByCountry = new Map();
  for (const [cc, feats] of adm2ByCountry.entries()) {
    adm2CountsByCountry.set(cc, feats.length);
  }
  adm2ByCountry.clear();

  fs.writeFileSync(
    tmpAdm2Tagged,
    JSON.stringify({ type: "FeatureCollection", features: taggedForAdm1Dissolve })
  );
  taggedForAdm1Dissolve.length = 0;

  // -------------------------------------------------------------------------
  // Step 3: Topologically dissolve ADM2 -> ADM1 (exact edge alignment!)
  // -------------------------------------------------------------------------
  runMapshaper(
    [
      tmpAdm2Tagged,
      "-snap",
      "interval=0.002",
      "-dissolve",
      "adm1ShapeID",
      "copy-fields=adm1ShapeName,shapeGroup,adm0Name",
      "-o",
      "format=geojson",
      "precision=0.0001",
      tmpAdm1Dissolved,
    ],
    "Dissolving ADM2 -> ADM1 topologically"
  );

  console.log("[preprocess] Encoding per-country adm1.fgb from dissolved ADM2...");
  const adm1Raw = JSON.parse(fs.readFileSync(tmpAdm1Dissolved, "utf-8"));
  const adm1ByCountry = new Map();
  let totalAdm1 = 0;
  let totalAdm1Verts = 0;

  for (const feat of adm1Raw.features) {
    if (!validGeometry(feat.geometry)) continue;
    const geom = cleanTinyHoles(feat.geometry, 0.0005);
    if (!validGeometry(geom)) continue;

    const shapeGroup = String(feat.properties?.shapeGroup || "UNK").trim();
    const shapeID = String(feat.properties?.adm1ShapeID || `ADM1_${shapeGroup}`).trim();
    const shapeName = String(feat.properties?.adm1ShapeName || shapeGroup).trim();
    const adm0Name = String(feat.properties?.adm0Name || countryNames[shapeGroup] || shapeGroup).trim();
    const bbox = computeGeometryBbox(geom);

    const normalized = {
      type: "Feature",
      properties: {
        shapeID,
        shapeGroup,
        shapeName,
        shapeType: "ADM1",
        adm0Name,
        bboxStr: JSON.stringify(bbox),
      },
      geometry: geom,
    };

    if (!adm1ByCountry.has(shapeGroup)) adm1ByCountry.set(shapeGroup, []);
    adm1ByCountry.get(shapeGroup).push(normalized);
    totalAdm1++;
    totalAdm1Verts += countGeometryVertices(geom);
  }

  for (const [shapeGroup, feats] of adm1ByCountry.entries()) {
    const cDir = path.join(BY_COUNTRY_DIR, shapeGroup);
    fs.mkdirSync(cDir, { recursive: true });
    const bytes = fgbGeojson.serialize({
      type: "FeatureCollection",
      features: feats,
    });
    fs.writeFileSync(path.join(cDir, "adm1.fgb"), Buffer.from(bytes));
  }
  console.log(
    `[preprocess] Wrote ${adm1ByCountry.size} country adm1.fgb files (${totalAdm1} ADM1 features, ${totalAdm1Verts} vertices)`
  );

  const adm1CountsByCountry = new Map();
  for (const [cc, feats] of adm1ByCountry.entries()) {
    adm1CountsByCountry.set(cc, feats.length);
  }
  adm1Raw.features = [];
  adm1ByCountry.clear();

  // -------------------------------------------------------------------------
  // Step 4: Topologically dissolve ADM1 -> ADM0 (exact edge alignment!)
  // -------------------------------------------------------------------------
  runMapshaper(
    [
      tmpAdm1Dissolved,
      "-dissolve",
      "shapeGroup",
      "copy-fields=adm0Name",
      "-o",
      "format=geojson",
      "precision=0.0001",
      tmpAdm0Dissolved,
    ],
    "Dissolving ADM1 -> ADM0 topologically"
  );

  console.log("[preprocess] Encoding global adm0.fgb from dissolved ADM1...");
  const adm0Raw = JSON.parse(fs.readFileSync(tmpAdm0Dissolved, "utf-8"));
  const adm0Features = [];
  const countryMeta = [];
  let totalAdm0Verts = 0;

  for (const feat of adm0Raw.features) {
    if (!validGeometry(feat.geometry)) continue;
    const geom = cleanTinyHoles(feat.geometry, 0.001);
    if (!validGeometry(geom)) continue;

    const shapeGroup = String(feat.properties?.shapeGroup || "UNK");
    const shapeName = String(
      countryNames[shapeGroup] || feat.properties?.adm0Name || shapeGroup
    );
    const shapeID = `ADM0_${shapeGroup}`;
    const bbox = computeGeometryBbox(geom);

    totalAdm0Verts += countGeometryVertices(geom);

    adm0Features.push({
      type: "Feature",
      properties: {
        shapeID,
        shapeGroup,
        shapeName,
        shapeType: "ADM0",
        adm0Name: shapeName,
        bboxStr: JSON.stringify(bbox),
      },
      geometry: geom,
    });

    countryMeta.push({
      shapeGroup,
      shapeName,
      shapeID,
      bbox,
      adm1Count: adm1CountsByCountry.get(shapeGroup) || 0,
      adm2Count: adm2CountsByCountry.get(shapeGroup) || 0,
    });
  }

  const adm0Fgb = fgbGeojson.serialize({
    type: "FeatureCollection",
    features: adm0Features,
  });
  fs.writeFileSync(path.join(OUT_DIR, "adm0.fgb"), Buffer.from(adm0Fgb));
  console.log(
    `[preprocess] Wrote adm0.fgb (${(adm0Fgb.byteLength / (1024 * 1024)).toFixed(2)} MB, ${adm0Features.length} features, ${totalAdm0Verts} vertices)`
  );

  // Remove unused legacy monolithic adm1.fgb / adm2.fgb if present
  for (const legacy of ["adm1.fgb", "adm2.fgb"]) {
    const p = path.join(OUT_DIR, legacy);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }

  // -------------------------------------------------------------------------
  // Step 5: Write metadata.json
  // -------------------------------------------------------------------------
  countryMeta.sort((a, b) => a.shapeName.localeCompare(b.shapeName));
  const metadataPath = path.join(OUT_DIR, "metadata.json");
  fs.writeFileSync(
    metadataPath,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        source: "geoBoundariesCGAZ_ADM2.geojson (ADM2-first topological dissolve)",
        counts: {
          ADM0: adm0Features.length,
          ADM1: totalAdm1,
          ADM2: totalAdm2,
        },
        countries: countryMeta,
      },
      null,
      2
    )
  );

  fs.rmSync(TMP_DIR, { recursive: true, force: true });
  console.log("[preprocess] All done! (ADM2 -> ADM1 -> ADM0 edge-aligned pipeline complete)");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
