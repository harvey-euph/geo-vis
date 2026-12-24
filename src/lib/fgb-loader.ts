import { geojson as fgbGeojson } from "flatgeobuf";
import type { Feature, MultiPolygon, Polygon } from "geojson";
import { cleanPolygonGeometry } from "./geometry-cleaner";
import { withBasePath } from "./base-path";

export type AdmLevel = "ADM0" | "ADM1" | "ADM2";

export interface AdminFeatureProperties {
  shapeID: string;
  shapeGroup: string;
  shapeName: string;
  shapeType: AdmLevel;
  adm0Name: string;
  bboxStr?: string;
  drilldownRole?: "base" | "clicked" | "hovered" | "wide-context";
}

export type AdminFeature = Feature<
  Polygon | MultiPolygon,
  AdminFeatureProperties
> & {
  rawGeometry?: Polygon | MultiPolygon;
};

export interface CountryMeta {
  shapeGroup: string;
  shapeName: string;
  shapeID: string;
  bbox: [number, number, number, number];
  adm1Count: number;
  adm2Count: number;
}

export interface DatasetMetadata {
  generatedAt: string;
  counts: {
    ADM0: number;
    ADM1: number;
    ADM2: number;
  };
  countries: CountryMeta[];
}

let metadataCache: DatasetMetadata | null = null;
let adm0Cache: AdminFeature[] | null = null;
const adm1ByCountryCache = new Map<string, AdminFeature[]>();
const adm2ByCountryCache = new Map<string, AdminFeature[]>();
const inFlightRequests = new Map<string, Promise<AdminFeature[]>>();
// null until the view says which countries to hold. Others are not cached.
let retainedSubdivisionGroups: Set<string> | null = null;

async function deserializeFgbUrl(url: string): Promise<AdminFeature[]> {
  // Version is part of the URL, so the browser can keep the file on disk until the dataset changes.
  const meta = await loadMetadata();
  const versionTag = `?v=${encodeURIComponent(meta.generatedAt)}`;
  const response = await fetch(`${url}${versionTag}`, { cache: "force-cache" });
  if (!response.ok) {
    if (response.status === 404) return [];
    throw new Error(`Failed to fetch ${url}: ${response.status}`);
  }
  const buffer = new Uint8Array(await response.arrayBuffer());
  const features: AdminFeature[] = [];
  const iter = fgbGeojson.deserialize(buffer) as AsyncIterable<AdminFeature>;
  for await (const feat of iter) {
    if (feat && feat.geometry) {
      const source = feat.geometry;
      const geometry = cleanPolygonGeometry(source);
      features.push({
        ...feat,
        geometry,
        // shortcut: the untouched ring is shared; rawGeometry exists only if untangle rewrote it
        ...(geometry !== source ? { rawGeometry: source } : {}),
      });
    }
  }
  return features;
}

export async function loadMetadata(): Promise<DatasetMetadata> {
  if (metadataCache) return metadataCache;
  const res = await fetch(withBasePath("/data/metadata.json"), {
    cache: "no-cache",
  });
  if (!res.ok) {
    throw new Error(`Failed to load metadata.json: ${res.status}`);
  }
  metadataCache = (await res.json()) as DatasetMetadata;
  return metadataCache;
}

export async function loadAdm0Features(): Promise<AdminFeature[]> {
  if (adm0Cache) return adm0Cache;
  const key = "adm0_all";
  if (inFlightRequests.has(key)) {
    return inFlightRequests.get(key)!;
  }
  const promise = deserializeFgbUrl(withBasePath("/data/adm0.fgb")).then(
    (feats) => {
      adm0Cache = feats;
      inFlightRequests.delete(key);
      return feats;
    }
  );
  inFlightRequests.set(key, promise);
  return promise;
}

export function getCachedCountrySubdivisions(
  shapeGroup: string,
  level: "ADM1" | "ADM2"
): AdminFeature[] | null {
  const cache = level === "ADM1" ? adm1ByCountryCache : adm2ByCountryCache;
  return cache.get(shapeGroup) || null;
}

export async function loadCountrySubdivisions(
  shapeGroup: string,
  level: "ADM1" | "ADM2"
): Promise<AdminFeature[]> {
  const cache = level === "ADM1" ? adm1ByCountryCache : adm2ByCountryCache;
  if (cache.has(shapeGroup)) {
    return cache.get(shapeGroup)!;
  }

  const key = `${level}_${shapeGroup}`;
  if (inFlightRequests.has(key)) {
    return inFlightRequests.get(key)!;
  }

  const fileName = level === "ADM1" ? "adm1.fgb" : "adm2.fgb";
  const url = withBasePath(
    `/data/by-country/${encodeURIComponent(shapeGroup)}/${fileName}`
  );

  const promise = deserializeFgbUrl(url)
    .then((feats) => {
      inFlightRequests.delete(key);
      if (
        retainedSubdivisionGroups &&
        !retainedSubdivisionGroups.has(shapeGroup)
      ) {
        return feats;
      }
      cache.set(shapeGroup, feats);
      return feats;
    })
    .catch((err) => {
      console.warn(`Could not load ${url}:`, err);
      inFlightRequests.delete(key);
      if (
        !retainedSubdivisionGroups ||
        retainedSubdivisionGroups.has(shapeGroup)
      ) {
        cache.set(shapeGroup, []);
      }
      return [];
    });

  inFlightRequests.set(key, promise);
  return promise;
}

/** Drop subdivision geometries for countries outside `keep`. Returns true if any were dropped. */
export function retainCountrySubdivisionCache(keep: Set<string>): boolean {
  retainedSubdivisionGroups = keep;
  let dropped = false;
  for (const cache of [adm1ByCountryCache, adm2ByCountryCache]) {
    for (const code of [...cache.keys()]) {
      if (!keep.has(code)) {
        cache.delete(code);
        dropped = true;
      }
    }
  }
  return dropped;
}

export async function loadMultipleCountrySubdivisions(
  shapeGroups: string[],
  level: "ADM1" | "ADM2"
): Promise<AdminFeature[]> {
  const uniqueGroups = Array.from(new Set(shapeGroups));
  const results = await Promise.all(
    uniqueGroups.map((sg) => loadCountrySubdivisions(sg, level))
  );
  return results.flat();
}

export {
  COUNTRY_PRIMARY_FIT_BBOX,
  computeLargestPolygonBbox,
  getCountryFitBbox,
  getFeatureFitBbox,
  parseBbox,
} from "./bbox-helper";

export function bboxesIntersect(
  a: [number, number, number, number],
  b: [number, number, number, number]
): boolean {
  return !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]);
}
