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
import { matchCountry, matchFeature, TARGET_ALIASES } from "./target-resolver";

export interface TargetHierarchyConstraints {
  /** Countries that must remain as a single ADM0 feature (no subdivision drilldown) */
  enforcedAdm0Countries: Set<string>;
  /** Countries that must expand to ADM1 so targets appear */
  enforcedAdm1Countries: Set<string>;
  /** Countries that must expand to ADM2 so targets appear */
  enforcedAdm2Countries: Set<string>;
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
 */
export function getTargetSpecLevel(
  spec: string,
  countryMetaMap: Map<string, CountryMeta>
): {
  countryCode: string | null;
  level: AdmLevel;
  parts: string[];
} {
  const norm = normalizeTargetSpec(spec);
  const parts = norm.split("::").map((p) => p.trim());
  if (parts.length === 0) {
    return { countryCode: null, level: "ADM0", parts: [] };
  }

  // Find country
  const cMeta = matchCountry(parts[0], Array.from(countryMetaMap.values()));
  const countryCode = cMeta ? cMeta.shapeGroup : parts[0].toUpperCase();

  if (parts.length === 1) {
    return { countryCode, level: "ADM0", parts };
  } else if (parts.length === 2) {
    return { countryCode, level: "ADM1", parts };
  } else {
    return { countryCode, level: "ADM2", parts };
  }
}

/**
 * Computes hierarchy view enforcement constraints for all active label targets in viewport:
 * 1. If Target is ADM0: country must be collapsed to ADM0 ("取消展開，將 Target 視為一體")
 * 2. If Target is ADM1: country must be expanded to ADM1 ("強制展開母區域，將 Target 顯示出來")
 *    and that ADM1 must not expand to ADM2 ("取消展開，將 Target 視為一體")
 * 3. If Target is ADM2: country and ADM1 must expand to ADM2 ("強制展開母區域，將 Target 顯示出來")
 */
export function computeTargetHierarchyConstraints(
  dataset: ParsedLabelDataset | null,
  metadata: DatasetMetadata | null
): TargetHierarchyConstraints {
  const enforcedAdm0Countries = new Set<string>();
  const enforcedAdm1Countries = new Set<string>();
  const enforcedAdm2Countries = new Set<string>();
  const enforcedAdm1Kept = new Set<string>();
  if (!dataset || dataset.items.length === 0 || !metadata) {
    return {
      enforcedAdm0Countries,
      enforcedAdm1Countries,
      enforcedAdm2Countries,
      enforcedAdm1Kept,
      viewportLabelItems: [],
    };
  }

  const countryMetaMap = new Map<string, CountryMeta>();
  for (const c of metadata.countries) {
    countryMetaMap.set(c.shapeGroup, c);
  }

  for (const item of dataset.items) {
    const atomicList = item.atomicTargets;

    for (const spec of atomicList) {
      const { countryCode, level, parts } = getTargetSpecLevel(
        spec,
        countryMetaMap
      );
      if (!countryCode) continue;

      const cMeta = countryMetaMap.get(countryCode);
      if (!cMeta) continue;

      const hasExplicitSubdivision = spec.includes("::");

      // Global hierarchy constraint rules apply to all targets in the dataset:
      if (level === "ADM0") {
        enforcedAdm0Countries.add(countryCode);
      } else if (level === "ADM1") {
        if (hasExplicitSubdivision) {
          enforcedAdm1Countries.add(countryCode);
        } else {
          // Top-level alias without '::' (e.g. HKG or PRI): do not expand parent country
          enforcedAdm0Countries.add(countryCode);
        }
        if (parts[1]) {
          enforcedAdm1Kept.add(parts[1].toLowerCase());
        }
      } else if (level === "ADM2") {
        if (hasExplicitSubdivision) {
          enforcedAdm2Countries.add(countryCode);
          enforcedAdm1Countries.add(countryCode);
        } else {
          enforcedAdm0Countries.add(countryCode);
        }
      }
    }
  }

  // Rule 1: An ADM0 constraint takes absolute precedence for keeping a whole country unified ("將 Target 視為一體")
  for (const c of enforcedAdm0Countries) {
    enforcedAdm1Countries.delete(c);
    enforcedAdm2Countries.delete(c);
  }

  return {
    enforcedAdm0Countries,
    enforcedAdm1Countries,
    enforcedAdm2Countries,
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

  for (const spec of atomicTargets) {
    const norm = normalizeTargetSpec(spec);
    const parts = norm.split("::").map((p) => p.trim());
    const country = matchCountry(parts[0], Array.from(countryMetaMap.values()));
    if (!country) continue;

    if (parts.length === 1) {
      // ADM0
      const f = rawFeaturesById.get(country.shapeID);
      if (f) matchedFeatures.push(f);
    } else {
      // ADM1 or ADM2
      const hierarchy = getCachedCountryHierarchy(country.shapeGroup);
      if (hierarchy) {
        if (parts.length === 2) {
          const adm1 = matchFeature(parts[1], hierarchy.adm1Features);
          if (adm1) matchedFeatures.push(adm1);
        } else {
          const adm2 = matchFeature(parts[2], hierarchy.adm2Features);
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
 * Resolves region polygon fill colors from a parsed CSV dataset.
 * Keyed by:
 * - unionGroup.id (for union targets)
 * - feature shapeID (for ADM0 / ADM1 / ADM2 single targets)
 * - country shapeGroup (for pure ADM0 targets only, so territory aliases like HKG do not overwrite parent ADM0 fill)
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
    const country = matchCountry(parts[0], allCountries);
    if (!country) continue;

    if (parts.length === 1) {
      // Pure ADM0 target: color the country polygon (skip if it's a non-ADM0 territory pin)
      const pinned = getLabelAnchorCoord(upperTarget);
      const isNonAdm0TerritoryPin =
        Boolean(pinned) && upperTarget !== country.shapeGroup;
      if (!isNonAdm0TerritoryPin) {
        colorMap.set(country.shapeID, item.fillColor);
        colorMap.set(country.shapeGroup, item.fillColor);
      }
      continue;
    }

    // Subdivision target (ADM1 or ADM2, including aliases like HKG -> CHN::Hong Kong):
    // only color the specific matched subdivision feature when loaded, never overwrite parent ADM0!
    const hierarchy = getCachedCountryHierarchy(country.shapeGroup);
    const adm1Feats =
      hierarchy?.adm1Features ||
      getCachedCountrySubdivisions(country.shapeGroup, "ADM1");

    const targetFeature =
      parts.length === 2
        ? adm1Feats
          ? matchFeature(parts[1], adm1Feats)
          : null
        : hierarchy
          ? matchFeature(parts[2], hierarchy.adm2Features)
          : null;

    if (targetFeature) {
      colorMap.set(targetFeature.properties.shapeID, item.fillColor);
    }
  }

  return colorMap;
}

/**
 * Builds active RegionLabelConfig list from parsed label dataset items in the viewport.
 */
export function buildDatasetLabelConfigs(
  items: ParsedLabelItem[],
  rawFeaturesById: Map<string, AdminFeature>,
  unionGroups: RegionUnionGroup[],
  countryMetaMap: Map<string, CountryMeta>,
  datasetImageSize = 22
): RegionLabelConfig[] {
  const configs: RegionLabelConfig[] = [];
  const unionMap = new Map<string, RegionUnionGroup>();
  for (const ug of unionGroups) {
    unionMap.set(ug.id, ug);
  }

  for (const item of items) {
    // Label column is optional: skip floating sprite creation for color-only rows
    if (!item.labelDef) continue;

    const unionGroup = unionMap.get(`union-${item.id}`);

    if (unionGroup) {
      // 1. Label anchored to union group centroid
      let center: [number, number] = [0, 0];
      if (unionGroup.dissolvedGeometry) {
        center = computeGeometryCentroid(unionGroup.dissolvedGeometry) ?? [0, 0];
      }
      if (center[0] === 0 && center[1] === 0) {
        // Fallback to combined bbox center
        const present = unionGroup.memberIds
          .map((id) => rawFeaturesById.get(id))
          .filter((x): x is AdminFeature => Boolean(x));
        if (present.length > 0) {
          const b = computeCombinedBbox(present);
          center = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
        }
      }

      if (center[0] !== 0 || center[1] !== 0) {
        configs.push({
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
          sortKey: 50,
        });
      }
      continue;
    }

    // 2. Single target label
    const norm = normalizeTargetSpec(item.rawTarget);
    const parts = norm.split("::").map((p) => p.trim());
    const country = matchCountry(parts[0], Array.from(countryMetaMap.values()));
    if (!country) continue;

    let targetFeature: AdminFeature | null = null;
    let level: AdmLevel = "ADM0";

    if (parts.length === 1) {
      targetFeature =
        rawFeaturesById.get(country.shapeID) ||
        rawFeaturesById.get(country.shapeGroup) ||
        null;
      level = "ADM0";
    } else {
      const hierarchy = getCachedCountryHierarchy(country.shapeGroup);
      if (parts.length === 2) {
        const adm1Feats =
          hierarchy?.adm1Features ||
          getCachedCountrySubdivisions(country.shapeGroup, "ADM1");
        if (adm1Feats) {
          targetFeature = matchFeature(parts[1], adm1Feats);
          level = "ADM1";
        }
      } else if (hierarchy) {
        targetFeature = matchFeature(parts[2], hierarchy.adm2Features);
        level = "ADM2";
      }
    }

    let center: [number, number] = [0, 0];
    const upperTarget = item.rawTarget.trim().toUpperCase();
    // A coordinate anchor on a code that is not this ADM0 (HKG -> Hong Kong)
    // keeps that code as the label id. An ADM0 coordinate (GRL) only sets the point.
    const pinned = getLabelAnchorCoord(upperTarget);
    const territoryPin = Boolean(pinned) && upperTarget !== country.shapeGroup;
    if (pinned) {
      center = pinned;
    } else if (targetFeature) {
      center = computeFeatureCentroid(targetFeature);
    }
    // Fallback to country bbox center if targetFeature geometry is not yet present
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
    const sortKey = computeLabelSortKey(level, true, bbox);

    if (center[0] !== 0 || center[1] !== 0) {
      const targetId = territoryPin
        ? upperTarget
        : (targetFeature?.properties.shapeID || country.shapeID);
      const shapeGroup = territoryPin
        ? upperTarget
        : (targetFeature?.properties.shapeGroup || country.shapeGroup);

      configs.push({
        id: `label-item-${item.id}`,
        targetId,
        level,
        center,
        type: item.labelDef.type,
        text:
          item.labelDef.text ||
          item.labelDef.alt ||
          targetFeature?.properties.shapeName ||
          country.shapeName,
        imageUrl: item.labelDef.imageUrl,
        shapeGroup,
        shapeName:
          targetFeature?.properties.shapeName || country.shapeName,
        iconSize: datasetImageSize,
        sortKey,
      });
    }
  }

  return configs;
}


