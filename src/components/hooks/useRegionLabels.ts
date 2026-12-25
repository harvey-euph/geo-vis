"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type maplibregl from "maplibre-gl";
import {
  type AdminFeature,
  type CountryMeta,
  loadCountrySubdivisions,
} from "@/lib/fgb-loader";
import { listLabelAnchorAdm1Groups } from "@/lib/label-anchors";
import { type FlatProjectionId, type MapMode } from "@/lib/projections";
import {
  type LabelImageData,
  type RegionLabelConfig,
  LABEL_PIXEL_RATIO,
  buildProjectedLabelFC,
  getOrCreateLabelImage,
  getCachedLabelImage,
  isLabelImageCached,
  labelAnchorCentersDrifted,
  renderPendingLabelSprite,
  renderTextLabel,
} from "@/lib/label-manager";
import type { ParsedLabelDataset } from "@/lib/label-parser";
import { buildDatasetLabelConfigs } from "@/lib/label-hierarchy-resolver";
import type { RegionUnionGroup } from "@/lib/union-engine";
import { EMPTY_FC } from "@/types/geovis";

/**
 * Visible hemisphere first, then off-screen front side, then the back of the globe.
 * Mutates `queue` in place so in-flight workers keep the new order for items not yet taken.
 */
function prioritizeLabelDownloads(
  map: maplibregl.Map,
  queue: RegionLabelConfig[],
  mapMode: MapMode
) {
  if (queue.length < 2) return;
  try {
    const center = map.getCenter();
    const container = map.getContainer();
    const screenW = container?.clientWidth || 800;
    const screenH = container?.clientHeight || 600;
    const halfW = screenW / 2;
    const halfH = screenH / 2;
    const centerLngRad = (center.lng * Math.PI) / 180;
    const centerLatRad = (center.lat * Math.PI) / 180;
    const projection = map.getProjection?.() as { type?: string } | undefined;
    const isGlobe = mapMode === "globe" || projection?.type === "globe";
    const margin = 60;

    const rank = (config: RegionLabelConfig) => {
      let cosTheta = 1;
      let isFront = true;
      if (isGlobe) {
        const lngRad = (config.center[0] * Math.PI) / 180;
        const latRad = (config.center[1] * Math.PI) / 180;
        cosTheta =
          Math.sin(centerLatRad) * Math.sin(latRad) +
          Math.cos(centerLatRad) *
            Math.cos(latRad) *
            Math.cos(lngRad - centerLngRad);
        isFront = cosTheta >= 0.1;
      }

      let inScreen = false;
      let screenDist = Number.POSITIVE_INFINITY;
      if (isFront) {
        try {
          const pt = map.project(config.center);
          inScreen =
            pt.x >= -margin &&
            pt.x <= screenW + margin &&
            pt.y >= -margin &&
            pt.y <= screenH + margin;
          screenDist = (pt.x - halfW) ** 2 + (pt.y - halfH) ** 2;
        } catch {
          inScreen = false;
        }
      }

      return {
        tier: isFront ? (inScreen ? 0 : 1) : 2,
        screenDist,
        cosTheta,
      };
    };

    const ranked = queue.map((config) => ({ config, ...rank(config) }));
    ranked.sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier;
      if (a.tier < 2) return a.screenDist - b.screenDist;
      return b.cosTheta - a.cosTheta;
    });
    for (let i = 0; i < ranked.length; i++) queue[i] = ranked[i].config;
  } catch (err) {
    console.warn("[RegionLabels] prioritize error:", err);
  }
}

interface UseRegionLabelsOptions {
  mapRef: React.RefObject<maplibregl.Map | null>;
  mapReadyRef: React.RefObject<boolean>;
  showRegionLabels: boolean;
  mapMode: MapMode;
  flatProjection: FlatProjectionId;
  activeLabelDataset?: ParsedLabelDataset | null;
  iconScale?: number;
  unionGroups?: RegionUnionGroup[];
  countryMetaMap?: Map<string, CountryMeta>;
  rawFeaturesById?: Map<string, AdminFeature>;
}

export function useRegionLabels({
  mapRef,
  mapReadyRef,
  showRegionLabels,
  mapMode,
  flatProjection,
  activeLabelDataset,
  iconScale = 1,
  unionGroups = [],
  countryMetaMap,
  rawFeaturesById,
}: UseRegionLabelsOptions) {
  // Bumped only when a loaded ADM1 anchor disagrees with its baked center.
  const [labelAnchorEpoch, setLabelAnchorEpoch] = useState(0);

  useEffect(() => {
    const groups = listLabelAnchorAdm1Groups();
    if (groups.length === 0) return;
    let cancelled = false;
    void Promise.all(
      groups.map((group) => loadCountrySubdivisions(group, "ADM1"))
    ).then(() => {
      if (cancelled) return;
      if (labelAnchorCentersDrifted()) setLabelAnchorEpoch((n) => n + 1);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // 1. Generate active label configs from the active CSV dataset
  const labelConfigs = useMemo((): RegionLabelConfig[] => {
    // ADM1 anchors are remeasured after their fgbs load.
    void labelAnchorEpoch;
    if (
      !showRegionLabels ||
      !activeLabelDataset ||
      activeLabelDataset.items.length === 0 ||
      !countryMetaMap ||
      !rawFeaturesById
    ) {
      return [];
    }

    const imgSize = activeLabelDataset.metadata.imageSize
      ? Math.round(activeLabelDataset.metadata.imageSize * 22)
      : 22;

    return buildDatasetLabelConfigs(
      activeLabelDataset.items,
      rawFeaturesById,
      unionGroups,
      countryMetaMap,
      imgSize,
      activeLabelDataset.metadata.imageAspect
    );
  }, [
    showRegionLabels,
    activeLabelDataset,
    countryMetaMap,
    rawFeaturesById,
    unionGroups,
    labelAnchorEpoch,
  ]);

  // 2. Build GeoJSON FeatureCollection projected into active map mode / projection space
  const projectedLabelFC = useMemo(() => {
    if (!showRegionLabels || labelConfigs.length === 0) {
      return EMPTY_FC;
    }
    return buildProjectedLabelFC(labelConfigs, mapMode, flatProjection);
  }, [showRegionLabels, labelConfigs, mapMode, flatProjection]);

  // Track sprite IDs whose final real image has already been uploaded to the current MapLibre style
  const publishedIdsRef = useRef<Set<string>>(new Set());

  // 3. Register sprites, then swap in each image the moment its download finishes.
  //    iconId stays on label.id. MapLibre updateImage replaces pixels in place
  //    when the replacement has the same dimensions, so no setData is required.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!showRegionLabels) return;

    let stopped = false;

    const isMapStyleReady = () =>
      Boolean(
        mapReadyRef.current ||
          map.getSource("region-labels") ||
          map.isStyleLoaded() ||
          map.loaded()
      );

    const publishImage = (id: string, image: LabelImageData) => {
      const current = mapRef.current;
      if (!current) return;
      if (!current.hasImage(id)) {
        try {
          current.addImage(id, image, { pixelRatio: LABEL_PIXEL_RATIO });
          publishedIdsRef.current.add(id);
          current.triggerRepaint();
        } catch (err) {
          console.warn(`[RegionLabels] Late addImage failed ${id}:`, err);
        }
        return;
      }
      const existing = current.getImage(id);
      if (
        existing.data.width !== image.width ||
        existing.data.height !== image.height
      ) {
        console.warn(
          `[RegionLabels] Skip sprite swap for ${id}: size ${existing.data.width}x${existing.data.height} vs ${image.width}x${image.height}`
        );
        return;
      }
      current.updateImage(id, {
        width: image.width,
        height: image.height,
        data: image.data,
      });
      publishedIdsRef.current.add(id);
      current.triggerRepaint();
    };

    const installSprite = (id: string, image: LabelImageData, isFinal: boolean) => {
      if (!map.hasImage(id)) {
        map.addImage(id, image, { pixelRatio: LABEL_PIXEL_RATIO });
        if (isFinal) publishedIdsRef.current.add(id);
        return;
      }
      const existing = map.getImage(id);
      if (
        existing.data.width !== image.width ||
        existing.data.height !== image.height
      ) {
        map.removeImage(id);
        map.addImage(id, image, { pixelRatio: LABEL_PIXEL_RATIO });
        if (isFinal) publishedIdsRef.current.add(id);
        return;
      }
      if (isFinal && !publishedIdsRef.current.has(id)) {
        map.updateImage(id, {
          width: image.width,
          height: image.height,
          data: image.data,
        });
        publishedIdsRef.current.add(id);
      }
    };

    const registerSprites = () => {
      for (const config of labelConfigs) {
        try {
          if (config.type === "text") {
            if (!map.hasImage(config.id)) {
              map.addImage(config.id, renderTextLabel(config), {
                pixelRatio: LABEL_PIXEL_RATIO,
              });
              publishedIdsRef.current.add(config.id);
            }
            continue;
          }
          const cached = getCachedLabelImage(config.id);
          if (cached) {
            installSprite(config.id, cached, true);
          } else if (!map.hasImage(config.id)) {
            installSprite(config.id, renderPendingLabelSprite(config), false);
          }
        } catch (err) {
          console.warn(`[RegionLabels] Sprite register failed ${config.id}:`, err);
        }
      }
      map.triggerRepaint();
    };

    const pending = labelConfigs.filter(
      (config) =>
        (config.type === "image" || config.type === "badge") &&
        Boolean(config.imageUrl) &&
        !isLabelImageCached(config.id)
    );
    prioritizeLabelDownloads(map, pending, mapMode);

    const queue = pending;
    // Flag files are tiny and the host is HTTP/2. 32 covers a full globe view
    // in the first wave without opening an unbounded number of decodes.
    const concurrency = Math.min(32, queue.length);

    const worker = async () => {
      while (!stopped) {
        const config = queue.shift();
        if (!config) return;
        try {
          const image = await getOrCreateLabelImage(config);
          publishImage(config.id, image);
        } catch (err) {
          console.warn(`[RegionLabels] Failed downloading ${config.id}:`, err);
        }
      }
    };

    let moveTimer: ReturnType<typeof setTimeout> | null = null;
    const onMove = () => {
      if (stopped || queue.length === 0) return;
      if (moveTimer) return;
      moveTimer = setTimeout(() => {
        moveTimer = null;
        if (!stopped && queue.length > 0) {
          prioritizeLabelDownloads(map, queue, mapMode);
        }
      }, 150);
    };

    let started = false;
    const start = () => {
      if (stopped || started) return;
      if (!isMapStyleReady()) {
        map.once("style.load", start);
        map.once("load", start);
        return;
      }
      started = true;
      map.on("move", onMove);
      // Kick off HTTP/2 fetches immediately, then register placeholders synchronously
      // before any fetch Promise resolves.
      if (concurrency > 0) {
        void Promise.all(Array.from({ length: concurrency }, () => worker()));
      }
      registerSprites();
    };

    start();

    return () => {
      stopped = true;
      if (moveTimer) clearTimeout(moveTimer);
      map.off("style.load", start);
      map.off("load", start);
      map.off("move", onMove);
    };
  }, [mapRef, mapReadyRef, showRegionLabels, labelConfigs, mapMode]);

  // 4. Push projected anchor points once per geometry/projection change.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    let stopped = false;

    const isMapStyleReady = () =>
      Boolean(
        mapReadyRef.current ||
          map.getSource("region-labels") ||
          map.isStyleLoaded() ||
          map.loaded()
      );

    const applyData = () => {
      if (stopped) return;
      if (!isMapStyleReady()) {
        map.once("style.load", applyData);
        map.once("load", applyData);
        return;
      }
      const src = map.getSource("region-labels") as maplibregl.GeoJSONSource | undefined;
      if (!src) return;

      const visible = showRegionLabels && labelConfigs.length > 0;
      if (map.getLayer("region-labels-symbol")) {
        map.setLayoutProperty(
          "region-labels-symbol",
          "visibility",
          visible ? "visible" : "none"
        );
      }
      const p = src.setData(visible ? projectedLabelFC : EMPTY_FC, true);
      map.triggerRepaint();
      if (p && typeof p.then === "function") {
        p.then(() => {
          if (!stopped) map.triggerRepaint();
        }).catch(() => {});
      }
    };

    applyData();

    return () => {
      stopped = true;
      map.off("style.load", applyData);
      map.off("load", applyData);
    };
  }, [
    mapRef,
    mapReadyRef,
    showRegionLabels,
    labelConfigs.length,
    projectedLabelFC,
  ]);

  // 5. Instant GPU icon-size scaling (zero sprite re-downloads / cache rebuilds)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const clampedScale = Math.max(0.4, Math.min(2.4, iconScale));
    const applyScale = () => {
      if (!map.getLayer("region-labels-symbol")) return;
      map.setLayoutProperty("region-labels-symbol", "icon-size", [
        "interpolate",
        ["linear"],
        ["zoom"],
        1.0,
        Number((0.75 * clampedScale).toFixed(3)),
        3.0,
        Number((1.0 * clampedScale).toFixed(3)),
        6.0,
        Number((1.15 * clampedScale).toFixed(3)),
      ]);
      map.triggerRepaint();
    };

    if (mapReadyRef.current || map.getLayer("region-labels-symbol")) {
      applyScale();
    } else {
      map.once("load", applyScale);
      return () => {
        map.off("load", applyScale);
      };
    }
  }, [mapRef, mapReadyRef, iconScale]);

  return {
    labelConfigs,
    projectedLabelFC,
  };
}
