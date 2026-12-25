/**
 * label-hierarchy-resolver.ts
 *
 * Implements:
 * 1. View hierarchy enforcement rules for active label targets:
 *    - If sub-regions of a Target are currently shown, cancels expansion to treat Target as a whole.
 *    - If a parent region of a Target is currently shown, forces parent expansion so Target is displayed.
 * 2. Union engine resolution for AST target expressions:
 *    - Dissolves boundary for '|'
 *    - Groups for '||'
 *    - Evaluates nested expressions e.g. (A|B)||(C|D)
 * 3. Generation of projected RegionLabelConfig items from parsed CSV datasets.
 */

import type { MultiPolygon, Polygon } from "geojson";
import type { AdmLevel, AdminFeature, CountryMeta, DatasetMetadata } from "./fgb-loader";
import { bboxesIntersect, getCachedCountrySubdivisions, parseBbox } from "./fgb-loader";
import {
  type CountrySubdivisionHierarchy,
  getCachedCountryHierarchy,
  loadCountryHierarchy,
} from "./hierarchy-manager";
import {
  type ParsedLabelDataset,
  type ParsedLabelItem,
  type TargetAstNode,
  extractAtomicTargets,
} from "./label-parser";
import {
  type RegionLabelConfig,
  computeFeatureCentroid,
  computeGeometryCentroid,
  computeLabelSortKey,
  computeFeatureBbox,
} from "./label-manager";
import { getLabelAnchorCoord } from "./label-anchors";
import { COUNTRY_PRIMARY_FIT_BBOX } from "./bbox-helper";
import {
  type RegionUnionGroup,
  computeCombinedBbox,
  computeDissolvedGeometry,
} from "./union-engine";
import { matchCountry, matchFeature, normalizeKey, TARGET_ALIASES } from "./target-resolver";

interface FeatureLookupIndex {
  byId: Map<string, AdminFeature>;
  byLowerName: Map<string, AdminFeature>;
  byNormName: Map<string, AdminFeature>;
}

const featureLookupCache = new WeakMap<AdminFeature[], FeatureLookupIndex>();

function getFeatureLookupIndex(features: AdminFeature[]): FeatureLookupIndex {
  let idx = featureLookupCache.get(features);
  if (idx) return idx;
  const byId = new Map<string, AdminFeature>();
  const byLowerName = new Map<string, AdminFeature>();
  const byNormName = new Map<string, AdminFeature>();
  for (const f of features) {
    const sid = f.properties.shapeID;
    const sname = f.properties.shapeName || "";
    if (sid) {
      byId.set(sid, f);
      byId.set(sid.toLowerCase(), f);
    }
    if (sname) {
      const lower = sname.toLowerCase();
      if (!byLowerName.has(lower)) byLowerName.set(lower, f);
      const norm = normalizeKey(sname);
      if (norm && !byNormName.has(norm)) byNormName.set(norm, f);
    }
  }
  idx = { byId, byLowerName, byNormName };
  featureLookupCache.set(features, idx);
  return idx;
}

function fastMatchFeature(
  query: string,
  features: AdminFeature[]
): AdminFeature | null {
  if (!query || features.length === 0) return null;
  const qTrim = query.trim();
  const qLower = qTrim.toLowerCase();
  const idx = getFeatureLookupIndex(features);

  const exactId = idx.byId.get(qTrim) || idx.byId.get(qLower);
  if (exactId) return exactId;

  const qSpaces = qTrim.replace(/_+/g, " ").toLowerCase();
  const byName = idx.byLowerName.get(qSpaces) || idx.byLowerName.get(qLower);
  if (byName) return byName;

  const qNorm = normalizeKey(qTrim);
  if (qNorm) {
    const byNorm = idx.byNormName.get(qNorm);
    if (byNorm) return byNorm;
  }

  return matchFeature(query, features);
}

function fastMatchCountry(
  query: string,
  countryMetaMap: Map<string, CountryMeta>,
  allCountries: CountryMeta[]
): CountryMeta | null {
  if (!query) return null;
  const direct = countryMetaMap.get(query.trim().toUpperCase());
  if (direct) return direct;
  return matchCountry(query, allCountries);
}

function fastMatchAdm2(
  countryGroup: string,
  adm1Spec: string,
  adm2Spec: string
): AdminFeature | null {
  const hierarchy = getCachedCountryHierarchy(countryGroup);
  if (!hierarchy || hierarchy.adm2Features.length === 0) return null;

  // 1. O(1) exact shapeID match across country ADM2 (unambiguous across states)
  const qTrim = adm2Spec.trim();
  const allAdm2Idx = getFeatureLookupIndex(hierarchy.adm2Features);
  const byId = allAdm2Idx.byId.get(qTrim) || allAdm2Idx.byId.get(qTrim.toLowerCase());
  if (byId) return byId;

  // 2. If ADM1 is specified (not '*'), scope name matching to that ADM1's children
  if (adm1Spec && adm1Spec !== "*") {
    const adm1 = fastMatchFeature(adm1Spec, hierarchy.adm1Features);
    if (adm1) {
      const scoped = hierarchy.adm1ToAdm2.get(adm1.properties.shapeID);
      if (scoped && scoped.length > 0) {
        const hit = fastMatchFeature(adm2Spec, scoped);
        if (hit) return hit;
      }
    }
  }

  // 3. Country-wide ADM2 fallback
  return fastMatchFeature(adm2Spec, hierarchy.adm2Features);
}

export interface TargetHierarchyConstraints {
  /** Countries that must remain as a single ADM0 feature (no subdivision drilldown) */
  enforcedAdm0Countries: Set<string>;
  /** Countries that must expand to ADM1 so targets appear */
  enforcedAdm1Countries: Set<string>;
  /** Countries that must expand to ADM2 so targets appear */
  enforcedAdm2Countries: Set<string>;
  /**
   * For each country in `enforcedAdm2Countries`, the specific parent ADM1 names
   * (or `"*"` for full-country ADM2) that should drill down into ADM2.
   * Unrelated ADM1 regions in that country stay collapsed at ADM1!
   */
  enforcedAdm2Parents: Map<string, Set<string>>;
  /** Specific ADM1 shapeIDs that must not expand to ADM2 */
  enforcedAdm1Kept: Set<string>;
  /** Label items that intersect current viewport */
  viewportLabelItems: ParsedLabelItem[];
}

/**
 * Normalizes an atomic target string, expanding any aliases (e.g. HKG -> CHN::Hong Kong).
 */
export function normalizeTargetSpec(spec: string): string {
  const trimmed = (spec || "").trim();
  const upper = trimmed.toUpperCase();
  if (TARGET_ALIASES[upper]) {
    return TARGET_ALIASES[upper];
  }
  const parts = trimmed.split("::").map((p) => p.trim());
  if (parts.length > 0 && TARGET_ALIASES[parts[0].toUpperCase()]) {
    const aliasParts = TARGET_ALIASES[parts[0].toUpperCase()].split("::");
    return [...aliasParts, ...parts.slice(1)].join("::");
  }
  return trimmed;
}

/**
 * Parses target level and country shapeGroup from an atomic target spec.
 * Supports wildcards:
 * - `*` (all ADM0 countries)
 * - `[ADM0]::*` (all ADM1 subdivisions of ADM0)
 * - `[ADM0]::[ADM1]::*` or `[ADM0]::*::*` (ADM2 subdivisions of ADM0/ADM1)
 */
export function getTargetSpecLevel(
  spec: string,
  countryMetaMap: Map<string, CountryMeta>
): {
  countryCode: string | null;
  level: AdmLevel;
  parts: string[];
  isWildcardCountry: boolean;
} {
  const norm = normalizeTargetSpec(spec);
  const parts = norm.split("::").map((p) => p.trim());
  if (parts.length === 0 || !parts[0]) {
    return {
      countryCode: null,
      level: "ADM0",
      parts: [],
      isWildcardCountry: false,
    };
  }

  const level: AdmLevel =
    parts.length === 1 ? "ADM0" : parts.length === 2 ? "ADM1" : "ADM2";

  if (parts[0] === "*") {
    return {
      countryCode: "*",
      level,
      parts,
      isWildcardCountry: true,
    };
  }

  // Find country (O(1) fast path for ISO3 shapeGroup codes like BRA, ESP, USA)
  const directMeta = countryMetaMap.get(parts[0].toUpperCase());
  const cMeta =
    directMeta || matchCountry(parts[0], Array.from(countryMetaMap.values()));
  const countryCode = cMeta ? cMeta.shapeGroup : parts[0].toUpperCase();

  return {
    countryCode,
    level,
    parts,
    isWildcardCountry: false,
  };
}

/**
 * Computes hierarchy view enforcement constraints for all active label targets.
 * Uses bottom-row-wins semantics: rows appearing later in the CSV override earlier rows.
 * Supports `*` wildcards:
 * - `*` sets all countries to ADM0 (can be overridden below by `[ADM0]::*` or `[ADM0]::[ADM1]`).
 * - `[ADM0]::*` or `[ADM0]::[ADM1]` expands that country to ADM1.
 * - `[ADM0]::[ADM1]::*` or `[ADM0]::[ADM1]::[ADM2]` expands that country to ADM2.
 */
export function computeTargetHierarchyConstraints(
  dataset: ParsedLabelDataset | null,
  metadata: DatasetMetadata | null
): TargetHierarchyConstraints {
  const enforcedAdm0Countries = new Set<string>();
  const enforcedAdm1Countries = new Set<string>();
  const enforcedAdm2Countries = new Set<string>();
  const enforcedAdm2Parents = new Map<string, Set<string>>();
  const enforcedAdm1Kept = new Set<string>();
  if (!dataset || dataset.items.length === 0 || !metadata) {
    return {
      enforcedAdm0Countries,
      enforcedAdm1Countries,
      enforcedAdm2Countries,
      enforcedAdm2Parents,
      enforcedAdm1Kept,
      viewportLabelItems: [],
    };
  }

  const countryMetaMap = new Map<string, CountryMeta>();
  for (const c of metadata.countries) {
    countryMetaMap.set(c.shapeGroup, c);
  }

  // Bottom-row-wins level map per country (ADM0 / ADM1 / ADM2)
  const countryLevel = new Map<string, AdmLevel>();

  for (const item of dataset.items) {
    const atomicList = item.atomicTargets;

    for (const spec of atomicList) {
      const { countryCode, level, parts, isWildcardCountry } =
        getTargetSpecLevel(spec, countryMetaMap);
      if (!countryCode) continue;

      const hasExplicitSubdivision = spec.includes("::");

      if (isWildcardCountry) {
        // Bare `*` (or `*::*`): applies to every country in metadata (later rows can override)
        for (const c of metadata.countries) {
          countryLevel.set(c.shapeGroup, level);
        }
        continue;
      }

      const cMeta = countryMetaMap.get(countryCode);
      if (!cMeta) continue;

      if (level === "ADM0") {
        countryLevel.set(countryCode, "ADM0");
      } else if (level === "ADM1") {
        if (hasExplicitSubdivision) {
          countryLevel.set(countryCode, "ADM1");
          if (parts[1] && parts[1] !== "*") {
            enforcedAdm1Kept.add(parts[1].toLowerCase());
          }
        } else {
          // Top-level alias without '::' (e.g. HKG or PRI): do not expand parent country,
          // and do not downgrade parent if an explicit ADM1/ADM2 row was already set.
          if (!countryLevel.has(countryCode)) {
            countryLevel.set(countryCode, "ADM0");
          }
        }
      } else if (level === "ADM2") {
        if (hasExplicitSubdivision) {
          countryLevel.set(countryCode, "ADM2");
          let parents = enforcedAdm2Parents.get(countryCode);
          if (!parents) {
            parents = new Set<string>();
            enforcedAdm2Parents.set(countryCode, parents);
          }
          const parentAdm1 = (parts[1] || "*").trim();
          parents.add(parentAdm1 || "*");
        } else if (!countryLevel.has(countryCode)) {
          countryLevel.set(countryCode, "ADM0");
        }
      }
    }
  }

  for (const [code, lvl] of countryLevel.entries()) {
    if (lvl === "ADM0") {
      enforcedAdm0Countries.add(code);
    } else if (lvl === "ADM1") {
      enforcedAdm1Countries.add(code);
    } else if (lvl === "ADM2") {
      enforcedAdm2Countries.add(code);
      enforcedAdm1Countries.add(code);
    }
  }

  return {
    enforcedAdm0Countries,
    enforcedAdm1Countries,
    enforcedAdm2Countries,
    enforcedAdm2Parents,
    enforcedAdm1Kept,
    viewportLabelItems: dataset.items,
  };
}

/**
 * Resolves an AST node into union groups (dissolved or grouped).
 * Handles (A|B)||(C|D) by dissolving (A|B) into Part 1, (C|D) into Part 2,
 * and grouping them together under a single logical union group.
 */
export function resolveAstToUnionGroup(
  item: ParsedLabelItem,
  rawFeaturesById: Map<string, AdminFeature>,
  countryMetaMap: Map<string, CountryMeta>
): RegionUnionGroup | null {
  const ast = item.targetAst;
  if (ast.type === "single") return null;

  const atomicTargets = item.atomicTargets;
  const matchedFeatures: AdminFeature[] = [];
  const allCountries = Array.from(countryMetaMap.values());

  for (const spec of atomicTargets) {
    const norm = normalizeTargetSpec(spec);
    const parts = norm.split("::").map((p) => p.trim());
    if (parts.length === 0 || !parts[0] || parts[0] === "*") continue;

    const country = fastMatchCountry(parts[0], countryMetaMap, allCountries);
    if (!country) continue;

    if (parts.length === 1) {
      // ADM0
      const f = rawFeaturesById.get(country.shapeID);
      if (f) matchedFeatures.push(f);
    } else {
      // ADM1 or ADM2
      const hierarchy = getCachedCountryHierarchy(country.shapeGroup);
      const adm1Feats =
        hierarchy?.adm1Features ||
        getCachedCountrySubdivisions(country.shapeGroup, "ADM1");
      if (parts.length === 2 && adm1Feats) {
        if (parts[1] === "*") {
          matchedFeatures.push(...adm1Feats);
        } else {
          const adm1 = fastMatchFeature(parts[1], adm1Feats);
          if (adm1) matchedFeatures.push(adm1);
        }
      } else if (parts.length >= 3 && hierarchy) {
        if (parts[2] === "*") {
          if (parts[1] === "*") {
            matchedFeatures.push(...hierarchy.adm2Features);
          } else {
            const adm1 = fastMatchFeature(parts[1], hierarchy.adm1Features);
            if (adm1) {
              const children = hierarchy.adm1ToAdm2.get(adm1.properties.shapeID);
              if (children) matchedFeatures.push(...children);
            }
          }
        } else {
          const adm2 = fastMatchAdm2(country.shapeGroup, parts[1], parts[2]);
          if (adm2) matchedFeatures.push(adm2);
        }
      }
    }
  }

  if (matchedFeatures.length < 2) return null;

  const memberIds = matchedFeatures.map((f) => f.properties.shapeID);
  const memberNames = matchedFeatures.map((f) => f.properties.shapeName);
  const shapeGroups = Array.from(
    new Set(matchedFeatures.map((f) => f.properties.shapeGroup))
  );
  const admLevel = matchedFeatures[0].properties.shapeType || "ADM0";
  const name =
    item.labelDef?.text || item.labelDef?.alt || item.rawTarget;

  const fillColor = item.fillColor || "#38bdf8";

  if (ast.type === "dissolve") {
    // Pure dissolved union (eliminate boundary)
    const dissolvedGeom = computeDissolvedGeometry(matchedFeatures);
    if (!dissolvedGeom) return null;

    return {
      id: `union-${item.id}`,
      name,
      admLevel,
      memberIds,
      memberNames,
      shapeGroups,
      mode: "dissolved",
      color: fillColor,
      dissolvedGeometry: dissolvedGeom,
    };
  }

  // Logical Group (grouped union: A||B or (A|B)||(C|D))
  // If children contain dissolve, resolve child dissolved geometry
  let combinedDissolvedGeom: MultiPolygon | Polygon | undefined = undefined;
  try {
    combinedDissolvedGeom = computeDissolvedGeometry(matchedFeatures) || undefined;
  } catch {
    // Fallback to grouped without precomputed dissolve
  }

  return {
    id: `union-${item.id}`,
    name,
    admLevel,
    memberIds,
    memberNames,
    shapeGroups,
    mode: "grouped",
    color: fillColor,
    dissolvedGeometry: combinedDissolvedGeom,
  };
}

/**
 * Helper to fetch cached ADM1 features for a country from either full hierarchy or ADM1-only cache.
 */
function getAdm1FeaturesForCountry(shapeGroup: string): AdminFeature[] | null {
  return (
    getCachedCountryHierarchy(shapeGroup)?.adm1Features ||
    getCachedCountrySubdivisions(shapeGroup, "ADM1") ||
    null
  );
}

/**
 * Helper to fetch cached ADM2 features for a country (optionally scoped to a specific ADM1 name).
 */
function getAdm2FeaturesForCountry(
  shapeGroup: string,
  adm1Spec: string
): AdminFeature[] {
  const hierarchy = getCachedCountryHierarchy(shapeGroup);
  if (!hierarchy) return [];
  if (adm1Spec === "*") return hierarchy.adm2Features;
  const adm1 = fastMatchFeature(adm1Spec, hierarchy.adm1Features);
  if (!adm1) return [];
  return hierarchy.adm1ToAdm2.get(adm1.properties.shapeID) || [];
}

/**
 * Resolves region polygon fill colors from a parsed CSV dataset using bottom-row-wins semantics.
 * Later rows in `items` overwrite earlier rows for the same region.
 * Supports `*` wildcards (`*`, `[ADM0]::*`, `[ADM0]::[ADM1]::*`, `[ADM0]::*::*`).
 */
export function buildDatasetRegionFillColors(
  items: ParsedLabelItem[],
  rawFeaturesById: Map<string, AdminFeature>,
  unionGroups: RegionUnionGroup[],
  countryMetaMap: Map<string, CountryMeta>
): Map<string, string> {
  const colorMap = new Map<string, string>();
  const unionMap = new Map<string, RegionUnionGroup>();
  for (const ug of unionGroups) {
    unionMap.set(ug.id, ug);
  }
  const allCountries = Array.from(countryMetaMap.values());

  for (const item of items) {
    if (!item.fillColor) continue;

    const unionGroup = unionMap.get(`union-${item.id}`);
    if (unionGroup) {
      colorMap.set(unionGroup.id, item.fillColor);
      continue;
    }

    const upperTarget = item.rawTarget.trim().toUpperCase();
    const norm = normalizeTargetSpec(item.rawTarget);
    const parts = norm.split("::").map((p) => p.trim());
    if (parts.length === 0 || !parts[0]) continue;

    // 1. Bare `*` wildcard: apply fill color to all ADM0 countries
    if (parts[0] === "*") {
      if (parts.length === 1) {
        for (const c of allCountries) {
          colorMap.set(c.shapeID, item.fillColor);
          colorMap.set(c.shapeGroup, item.fillColor);
        }
      } else if (parts.length === 2 && parts[1] === "*") {
        for (const c of allCountries) {
          colorMap.set(c.shapeID, item.fillColor);
          colorMap.set(c.shapeGroup, item.fillColor);
          const adm1Feats = getAdm1FeaturesForCountry(c.shapeGroup);
          if (adm1Feats) {
            for (const f of adm1Feats) {
              colorMap.set(f.properties.shapeID, item.fillColor);
            }
          }
        }
      }
      continue;
    }

    const country = fastMatchCountry(parts[0], countryMetaMap, allCountries);
    if (!country) continue;

    // 2. Pure ADM0 target (e.g. `TWN`, `USA`)
    if (parts.length === 1) {
      const pinned = getLabelAnchorCoord(upperTarget);
      const isNonAdm0TerritoryPin =
        Boolean(pinned) && upperTarget !== country.shapeGroup;
      if (!isNonAdm0TerritoryPin) {
        colorMap.set(country.shapeID, item.fillColor);
        colorMap.set(country.shapeGroup, item.fillColor);
      }
      continue;
    }

    // 3. ADM1 wildcard (`[ADM0]::*`)
    if (parts.length === 2 && parts[1] === "*") {
      // Also set country-level fallback while adm1.fgb is loading
      colorMap.set(country.shapeID, item.fillColor);
      colorMap.set(country.shapeGroup, item.fillColor);
      const adm1Feats = getAdm1FeaturesForCountry(country.shapeGroup);
      if (adm1Feats) {
        for (const f of adm1Feats) {
          colorMap.set(f.properties.shapeID, item.fillColor);
        }
      }
      continue;
    }

    // 4. ADM2 wildcard (`[ADM0]::[ADM1]::*` or `[ADM0]::*::*`)
    if (parts.length >= 3 && parts[2] === "*") {
      const adm2Feats = getAdm2FeaturesForCountry(country.shapeGroup, parts[1]);
      for (const f of adm2Feats) {
        colorMap.set(f.properties.shapeID, item.fillColor);
      }
      continue;
    }

    // 5. Concrete subdivision target (ADM1 or ADM2, including aliases like HKG -> CHN::Hong Kong)
    let targetFeature: AdminFeature | null = null;
    if (parts.length === 2) {
      const adm1Feats = getAdm1FeaturesForCountry(country.shapeGroup);
      if (adm1Feats) {
        targetFeature = fastMatchFeature(parts[1], adm1Feats);
      }
    } else {
      targetFeature = fastMatchAdm2(country.shapeGroup, parts[1], parts[2]);
    }

    if (targetFeature) {
      colorMap.set(targetFeature.properties.shapeID, item.fillColor);
    }
  }

  return colorMap;
}

/**
 * Builds active RegionLabelConfig list from parsed label dataset items using bottom-row-wins semantics.
 * Later rows targeting the same region override earlier rows (including clearing a floating label when
 * the later row leaves its Label column empty). Supports `*` wildcards.
 */
export function buildDatasetLabelConfigs(
  items: ParsedLabelItem[],
  rawFeaturesById: Map<string, AdminFeature>,
  unionGroups: RegionUnionGroup[],
  countryMetaMap: Map<string, CountryMeta>,
  datasetImageSize = 22,
  datasetImageAspect?: number
): RegionLabelConfig[] {
  const configsByKey = new Map<string, RegionLabelConfig | null>();
  const unionMap = new Map<string, RegionUnionGroup>();
  for (const ug of unionGroups) {
    unionMap.set(ug.id, ug);
  }
  const allCountries = Array.from(countryMetaMap.values());

  const makeFeatureLabelConfig = (
    item: ParsedLabelItem,
    id: string,
    targetId: string,
    shapeGroup: string,
    level: AdmLevel,
    center: [number, number],
    shapeName: string,
    bbox: [number, number, number, number]
  ): RegionLabelConfig | null => {
    if (!item.labelDef) return null;
    if (center[0] === 0 && center[1] === 0) return null;
    return {
      id,
      targetId,
      level,
      center,
      type: item.labelDef.type,
      text: item.labelDef.text || item.labelDef.alt || shapeName,
      imageUrl: item.labelDef.imageUrl,
      shapeGroup,
      shapeName,
      iconSize: datasetImageSize,
      iconAspect: datasetImageAspect,
      sortKey: computeLabelSortKey(level, true, bbox),
    };
  };

  for (const item of items) {
    const unionGroup = unionMap.get(`union-${item.id}`);

    if (unionGroup) {
      if (!item.labelDef) {
        configsByKey.set(unionGroup.id, null);
        continue;
      }

      let center: [number, number] = [0, 0];
      if (unionGroup.dissolvedGeometry) {
        center = computeGeometryCentroid(unionGroup.dissolvedGeometry) ?? [0, 0];
      }
      if (center[0] === 0 && center[1] === 0) {
        const present = unionGroup.memberIds
          .map((id) => rawFeaturesById.get(id))
          .filter((x): x is AdminFeature => Boolean(x));
        if (present.length > 0) {
          const b = computeCombinedBbox(present);
          center = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
        }
      }

      if (center[0] !== 0 || center[1] !== 0) {
        configsByKey.set(unionGroup.id, {
          id: `label-union-${item.id}`,
          targetId: unionGroup.id,
          level: unionGroup.admLevel,
          center,
          type: item.labelDef.type,
          text: item.labelDef.text,
          imageUrl: item.labelDef.imageUrl,
          shapeGroup: unionGroup.shapeGroups.join(", "),
          shapeName: unionGroup.name,
          iconSize: datasetImageSize,
          iconAspect: datasetImageAspect,
          sortKey: 50,
        });
      }
      continue;
    }

    const norm = normalizeTargetSpec(item.rawTarget);
    const parts = norm.split("::").map((p) => p.trim());
    if (parts.length === 0 || !parts[0]) continue;

    // 1. Bare `*` wildcard (all non-numeric ADM0 countries)
    if (parts[0] === "*" && parts.length === 1) {
      for (const c of allCountries) {
        if (/^\d+$/.test(c.shapeGroup)) continue;
        if (!item.labelDef) {
          configsByKey.set(c.shapeID, null);
          continue;
        }
        const feat =
          rawFeaturesById.get(c.shapeID) ||
          rawFeaturesById.get(c.shapeGroup) ||
          null;
        let center: [number, number] = feat
          ? computeFeatureCentroid(feat)
          : [0, 0];
        if (center[0] === 0 && center[1] === 0 && c.bbox) {
          center = [(c.bbox[0] + c.bbox[2]) / 2, (c.bbox[1] + c.bbox[3]) / 2];
        }
        const bbox = COUNTRY_PRIMARY_FIT_BBOX[c.shapeGroup] || c.bbox;
        const cfg = makeFeatureLabelConfig(
          item,
          `label-item-${item.id}::${c.shapeID}`,
          c.shapeID,
          c.shapeGroup,
          "ADM0",
          center,
          c.shapeName,
          bbox
        );
        configsByKey.set(c.shapeID, cfg);
      }
      continue;
    }

    const country = fastMatchCountry(parts[0], countryMetaMap, allCountries);
    if (!country) continue;

    // 2. ADM1 wildcard (`[ADM0]::*`)
    if (parts.length === 2 && parts[1] === "*") {
      // Expanding to ADM1 supersedes any earlier ADM0 label on this country
      configsByKey.set(country.shapeID, null);
      const adm1Feats = getAdm1FeaturesForCountry(country.shapeGroup);
      if (adm1Feats) {
        for (const f of adm1Feats) {
          const sid = f.properties.shapeID;
          if (!item.labelDef) {
            configsByKey.set(sid, null);
            continue;
          }
          const center = computeFeatureCentroid(f);
          const bbox = computeFeatureBbox(f);
          const cfg = makeFeatureLabelConfig(
            item,
            `label-item-${item.id}::${sid}`,
            sid,
            f.properties.shapeGroup || country.shapeGroup,
            "ADM1",
            center,
            f.properties.shapeName || sid,
            bbox
          );
          configsByKey.set(sid, cfg);
        }
      }
      continue;
    }

    // 3. ADM2 wildcard (`[ADM0]::[ADM1]::*` or `[ADM0]::*::*`)
    if (parts.length >= 3 && parts[2] === "*") {
      configsByKey.set(country.shapeID, null);
      const adm2Feats = getAdm2FeaturesForCountry(country.shapeGroup, parts[1]);
      for (const f of adm2Feats) {
        const sid = f.properties.shapeID;
        if (!item.labelDef) {
          configsByKey.set(sid, null);
          continue;
        }
        const center = computeFeatureCentroid(f);
        const bbox = computeFeatureBbox(f);
        const cfg = makeFeatureLabelConfig(
          item,
          `label-item-${item.id}::${sid}`,
          sid,
          f.properties.shapeGroup || country.shapeGroup,
          "ADM2",
          center,
          f.properties.shapeName || sid,
          bbox
        );
        configsByKey.set(sid, cfg);
      }
      continue;
    }

    // 4. Concrete single target (ADM0, ADM1, ADM2, or territory pin like HKG)
    let targetFeature: AdminFeature | null = null;
    let level: AdmLevel = "ADM0";

    if (parts.length === 1) {
      targetFeature =
        rawFeaturesById.get(country.shapeID) ||
        rawFeaturesById.get(country.shapeGroup) ||
        null;
      level = "ADM0";
    } else if (parts.length === 2) {
      const adm1Feats = getAdm1FeaturesForCountry(country.shapeGroup);
      if (adm1Feats) {
        targetFeature = fastMatchFeature(parts[1], adm1Feats);
        level = "ADM1";
      }
    } else {
      targetFeature = fastMatchAdm2(country.shapeGroup, parts[1], parts[2]);
      level = "ADM2";
    }

    const upperTarget = item.rawTarget.trim().toUpperCase();
    const pinned = getLabelAnchorCoord(upperTarget);
    const territoryPin = Boolean(pinned) && upperTarget !== country.shapeGroup;

    // For explicit subdivision targets (ADM1/ADM2) without a coordinate territory pin,
    // wait until the subdivision feature is loaded rather than falling back to parent country ADM0.
    if (parts.length >= 2 && !targetFeature && !territoryPin) {
      continue;
    }

    const targetId = territoryPin
      ? upperTarget
      : (targetFeature?.properties.shapeID || country.shapeID);

    // If this later row has an empty Label, clear any earlier row's floating label on this exact target
    if (!item.labelDef) {
      if (parts.length === 1 || targetFeature || territoryPin) {
        configsByKey.set(targetId, null);
      }
      continue;
    }

    let center: [number, number] = [0, 0];
    if (pinned) {
      center = pinned;
    } else if (targetFeature) {
      center = computeFeatureCentroid(targetFeature);
    }
    if (center[0] === 0 && center[1] === 0 && country.bbox) {
      center = [
        (country.bbox[0] + country.bbox[2]) / 2,
        (country.bbox[1] + country.bbox[3]) / 2,
      ];
    }

    let bbox = COUNTRY_PRIMARY_FIT_BBOX[upperTarget] || country.bbox;
    if (targetFeature && !COUNTRY_PRIMARY_FIT_BBOX[upperTarget]) {
      const featBbox = computeFeatureBbox(targetFeature);
      if (featBbox) bbox = featBbox;
    }

    if (center[0] !== 0 || center[1] !== 0) {
      const shapeGroup = territoryPin
        ? upperTarget
        : (targetFeature?.properties.shapeGroup || country.shapeGroup);

      // If an explicit ADM1/ADM2 target is specified, clear any earlier ADM0 wildcard label on its parent country
      if (item.rawTarget.includes("::")) {
        configsByKey.set(country.shapeID, null);
      }

      const cfg = makeFeatureLabelConfig(
        item,
        `label-item-${item.id}`,
        targetId,
        shapeGroup,
        level,
        center,
        targetFeature?.properties.shapeName || country.shapeName,
        bbox
      );
      configsByKey.set(targetId, cfg);
    }
  }

  const configs: RegionLabelConfig[] = [];
  for (const cfg of configsByKey.values()) {
    if (cfg) configs.push(cfg);
  }
  return configs;
}


