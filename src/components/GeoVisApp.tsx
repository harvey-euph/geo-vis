"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type maplibregl from "maplibre-gl";

import type { AdmLevel } from "@/lib/fgb-loader";
import { loadCountryHierarchy } from "@/lib/hierarchy-manager";
import {
  ALL_PROJECTIONS,
  type FlatProjectionId,
  type MapMode,
  type ProjectionModeId,
  projectLngLat,
  unprojectLngLat,
} from "@/lib/projections";
import type {
  DrilldownTarget,
  HoveredVertexInfo,
  InteractionMode,
  VertexFeatureProperties,
} from "@/types/geovis";
import { computeSolarState, renderSolarLightingDataUrl } from "@/lib/solar";

import { useWindowDrag } from "@/components/hooks/useWindowDrag";
import { useStarfieldRender } from "@/components/hooks/useStarfieldRender";
import { usePolygonVertices } from "@/components/hooks/usePolygonVertices";
import { useUrlState } from "@/components/hooks/useUrlState";
import { useGeoData } from "@/components/hooks/useGeoData";
import { useUnionManager } from "@/components/hooks/useUnionManager";
import { useInteractiveLayers } from "@/components/hooks/useInteractiveLayers";
import { useRegionLabels } from "@/components/hooks/useRegionLabels";
import { useMapSync } from "@/components/hooks/useMapSync";
import { useKeyboardShortcuts } from "@/components/hooks/useKeyboardShortcuts";
import { loadAllLabelDatasets, type ParsedLabelDataset } from "@/lib/label-parser";
import { withBasePath } from "@/lib/base-path";
import { buildDatasetRegionFillColors } from "@/lib/label-hierarchy-resolver";

import { VertexTooltip } from "@/components/VertexTooltip";
import { OptionsWindow } from "@/components/OptionsWindow";
import { TopNavigationBar } from "@/components/TopNavigationBar";
import { DevUnionToolbar } from "@/components/DevUnionToolbar";
import { LeftHudInspector } from "@/components/LeftHudInspector";
import { LegendWindow } from "@/components/LegendWindow";
import { RightDevSidebar } from "@/components/RightDevSidebar";
import { SelectedInfoPanel } from "@/components/SelectedInfoPanel";

export default function GeoVisApp() {
  const searchParams = useSearchParams();
  const isDevMode = useMemo(() => {
    const val = searchParams.get("dev")?.toLowerCase();
    return val === "true" || val === "1";
  }, [searchParams]);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const mapReadyRef = useRef<boolean>(false);

  // Projection & Map Mode state
  const [mapMode, setMapMode] = useState<MapMode>("globe");
  const [flatProjection, setFlatProjection] =
    useState<FlatProjectionId>("equirectangular");

  const currentProjectionId: ProjectionModeId =
    mapMode === "globe" ? "globe" : flatProjection;

  const handleSelectProjection = useCallback((id: ProjectionModeId) => {
    if (id === "globe") {
      setMapMode("globe");
    } else {
      setMapMode("flat");
      setFlatProjection(id);
    }
  }, []);

  // Camera & Viewport bounds state
  const [zoom, setZoom] = useState<number>(1.8);
  const [viewportGeoBbox, setViewportGeoBbox] = useState<
    [number, number, number, number]
  >([-180, -85, 180, 85]);

  // ADM Level & Country Search state
  const [admMode, setAdmMode] = useState<"auto" | AdmLevel>("auto");
  const [focusedCountries, setFocusedCountries] = useState<string[]>([]);
  const [countrySearch, setCountrySearch] = useState<string>("");
  const [showCountryDropdown, setShowCountryDropdown] =
    useState<boolean>(false);

  // Interaction Mode & Drilldown state
  const [interactionMode, setInteractionMode] =
    useState<InteractionMode>("wide-click");
  const [manualAdmLevel, setManualAdmLevel] = useState<AdmLevel>("ADM0");
  const [showPolygonVertices, setShowPolygonVertices] =
    useState<boolean>(false);
  const [autoFixTopology, setAutoFixTopology] = useState<boolean>(true);
  const [multiSelectMode, setMultiSelectMode] = useState<boolean>(false);

  const [pinnedDrilldown, setPinnedDrilldown] =
    useState<DrilldownTarget | null>(null);
  const [hoverDrilldown, setHoverDrilldown] =
    useState<DrilldownTarget | null>(null);
  const [clickDrilldown, setClickDrilldown] =
    useState<DrilldownTarget | null>(null);
  const [hierarchyVersion, setHierarchyVersion] = useState<number>(0);

  // Selection state
  const [selectedTargetIds, setSelectedTargetIds] = useState<Set<string>>(
    new Set()
  );

  // 3D Cosmic Starfield & Real-Time Solar Lighting state
  const [showStarfield, setShowStarfield] = useState<boolean>(true);
  const [showStarLabels, setShowStarLabels] = useState<boolean>(false);
  const [showSunlight, setShowSunlight] = useState<boolean>(false);
  const [solarTick, setSolarTick] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!showSunlight) return;
    setSolarTick(Date.now());
    const timer = setInterval(() => setSolarTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [showSunlight]);

  const solarState = useMemo(
    () => (showSunlight ? computeSolarState(new Date(solarTick)) : null),
    [showSunlight, solarTick]
  );

  const solarLightingDataUrl = useMemo(() => {
    if (!solarState) return null;
    const unproj =
      mapMode === "flat"
        ? (mercLon: number, mercLat: number) =>
            unprojectLngLat(mercLon, mercLat, "flat", flatProjection)
        : undefined;
    return renderSolarLightingDataUrl(solarState, unproj, 512, 256);
  }, [solarState, mapMode, flatProjection]);

  // Region label display state (CSV label datasets)
  const [selectedLabelDatasetId, setSelectedLabelDatasetId] =
    useState<string>("none");
  const [labelDatasets, setLabelDatasets] = useState<
    Map<string, ParsedLabelDataset>
  >(new Map());
  const [labelDatasetList, setLabelDatasetList] = useState<
    ParsedLabelDataset[]
  >([]);
  const [datasetImageScales, setDatasetImageScales] = useState<
    Record<string, number>
  >({});

  // 0. init 依 /data/labels/index.json 自動載入所有 label csv (僅解析文字、顏色與 targets，不下載圖片資源)
  useEffect(() => {
    let cancelled = false;
    async function initAllLabelDatasets() {
      const datasets = await loadAllLabelDatasets(
        withBasePath("/data/labels/index.json")
      );
      if (cancelled) return;
      const map = new Map<string, ParsedLabelDataset>();
      for (const ds of datasets) {
        map.set(ds.metadata.id, ds);
      }
      setLabelDatasetList(datasets);
      setLabelDatasets(map);
    }
    initAllLabelDatasets();
    return () => {
      cancelled = true;
    };
  }, []);

  // 1. layer 被開啟時才下載資源：當選擇 "none" 時 activeLabelDataset 為 null，不觸發圖片資源下載
  const activeLabelDataset = useMemo(() => {
    if (selectedLabelDatasetId === "none") return null;
    return labelDatasets.get(selectedLabelDatasetId) || null;
  }, [selectedLabelDatasetId, labelDatasets]);

  const showRegionLabels = Boolean(activeLabelDataset);

  const activeIconScale = useMemo(() => {
    if (!activeLabelDataset) return 1;
    const hasImages = activeLabelDataset.items.some(
      (it) => it.labelDef?.type === "image" || it.labelDef?.type === "badge"
    );
    if (!hasImages) return 1;
    return datasetImageScales[activeLabelDataset.metadata.id] ?? 1;
  }, [activeLabelDataset, datasetImageScales]);

  // Copied vertex debug notification
  const [copiedVertexNotice, setCopiedVertexNotice] = useState<string | null>(
    null
  );
  const copyNoticeTimerRef = useRef<NodeJS.Timeout | null>(null);

  const showCopyNotice = useCallback((msg: string) => {
    setCopiedVertexNotice(msg);
    if (copyNoticeTimerRef.current) {
      clearTimeout(copyNoticeTimerRef.current);
    }
    copyNoticeTimerRef.current = setTimeout(() => {
      setCopiedVertexNotice(null);
    }, 3200);
  }, []);

  const handleCopyVertexDebugInfo = useCallback(
    (v: HoveredVertexInfo) => {
      const debugPayload = {
        region: `${v.shapeName} (${v.shapeID})`,
        level: v.shapeType,
        group: v.shapeGroup,
        polyPart: `${v.polyIdx + 1} / ${v.polyCount}`,
        ringType: v.isHole ? `Hole #${v.ringIdx}` : "Exterior Ring (外環)",
        vertexSequence: `#${v.vertexIdx} / ${v.ringVertexCount}`,
        coordinateWGS84: [
          Number(v.rawLng.toFixed(6)),
          Number(v.rawLat.toFixed(6)),
        ],
        previousVertex: {
          index: v.prevIdx,
          coord: [
            Number(v.prevLng.toFixed(6)),
            Number(v.prevLat.toFixed(6)),
          ],
        },
        nextVertex: {
          index: v.nextIdx,
          coord: [
            Number(v.nextLng.toFixed(6)),
            Number(v.nextLat.toFixed(6)),
          ],
          distToNextDeg: Number(v.distToNextDeg.toFixed(4)),
        },
        isAbnormalJump: v.isAbnormalJump,
        ...(v.isAbnormalJump
          ? {
              alert: `⚠️ 異常跳點警告：跨距達 ${v.distToNextDeg.toFixed(4)} 度`,
            }
          : {}),
      };

      const jsonStr = JSON.stringify(debugPayload, null, 2);
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        navigator.clipboard.writeText(jsonStr).catch(() => {});
      }
      console.log("[GeoVis Dev] Vertex Debug Info:", debugPayload);

      showCopyNotice(
        `已複製頂點 #${v.vertexIdx} (${v.rawLng.toFixed(4)}, ${v.rawLat.toFixed(4)}) 資訊至剪貼簿！`
      );
    },
    [showCopyNotice]
  );

  // Hook 1: Floating Options Window dragging & visibility
  const {
    showOptionsWindow,
    setShowOptionsWindow,
    showOptionsWindowRef,
    optionsWindowRef,
    windowPos,
    windowPosRef,
    isDraggingWindowRef,
    clearMapHoverRef,
    resetWindowPos,
    handleHeaderPointerDown,
    handleHeaderPointerMove,
    handleHeaderPointerUp,
    isPointOverOptionsWindow,
  } = useWindowDrag(mapContainerRef);

  const isPointOverOptionsWindowRef = useRef(isPointOverOptionsWindow);
  isPointOverOptionsWindowRef.current = isPointOverOptionsWindow;

  // Hook 2: Administrative GeoData Loading & Hierarchy
  const {
    metadata,
    adm0Features,
    isLoadingData,
    loadingMessage,
    effectiveAdmLevel,
    countryMetaMap,
    effectiveActiveRawFeatures,
    effectiveContextAdm0Features,
    rawFeaturesById,
    datasetUnionGroups,
    hierarchyConstraints,
  } = useGeoData({
    interactionMode,
    manualAdmLevel,
    admMode,
    zoom,
    focusedCountries,
    viewportGeoBbox,
    pinnedDrilldown,
    hoverDrilldown,
    clickDrilldown,
    hierarchyVersion,
    setHierarchyVersion,
    isDevMode,
    autoFixTopology,
    showRegionLabels: Boolean(activeLabelDataset),
    activeLabelDataset,
  });

  // Hook 3: Union Manager & Cycle State
  const {
    unionGroups,
    setUnionGroups,
    selectionAnalysis,
    handleCycleUnionState,
    handleApplyPresetUnion,
    canCycleUnion,
  } = useUnionManager({
    selectedTargetIds,
    setSelectedTargetIds,
    rawFeaturesById,
    effectiveAdmLevel,
    setAdmMode,
    setFocusedCountries,
    mapRef,
    mapMode,
    flatProjection,
  });

  // Combine user-created union groups with CSV dataset-defined union groups (e.g. A|B or (A|B)||(C|D))
  const allUnionGroups = useMemo(() => {
    if (datasetUnionGroups.length === 0) return unionGroups;
    return [...datasetUnionGroups, ...unionGroups];
  }, [datasetUnionGroups, unionGroups]);

  // Resolve region polygon fill colors declared in the active CSV label dataset
  const regionFillColors = useMemo(() => {
    if (!activeLabelDataset || activeLabelDataset.items.length === 0) {
      return undefined;
    }
    return buildDatasetRegionFillColors(
      activeLabelDataset.items,
      rawFeaturesById,
      allUnionGroups,
      countryMetaMap
    );
  }, [activeLabelDataset, rawFeaturesById, allUnionGroups, countryMetaMap]);

  // Hook 4: Interactive GeoJSON Layer Projections & SpatialHitIndex
  const {
    interactiveUnprojectedFC,
    projectedInteractiveFC,
    projectedContextFC,
    spatialHitIndex,
    contextHitIndex,
    projectedEnvelope,
    projectedGraticule,
  } = useInteractiveLayers({
    effectiveActiveRawFeatures,
    unionGroups: allUnionGroups,
    isDevMode,
    effectiveContextAdm0Features,
    mapMode,
    flatProjection,
    regionFillColors,
  });

  // Hook 5: Polygon Boundary Vertices Inspection & Point FeatureCollection
  const projectedVerticesFC = usePolygonVertices({
    isDevMode,
    showPolygonVertices,
    projectedInteractiveFC,
    interactiveUnprojectedFC,
    selectedTargetIds,
    clickDrilldown,
    pinnedDrilldown,
  });

  // Hook 5.5: Region Center Labels (CSV Datasets for ADM0, ADM1, ADM2 & Unions)
  useRegionLabels({
    mapRef,
    mapReadyRef,
    showRegionLabels,
    mapMode,
    flatProjection,
    activeLabelDataset,
    iconScale: activeIconScale,
    unionGroups: allUnionGroups,
    countryMetaMap,
    rawFeaturesById,
  });

  // Hook 6: URL State & Parameter Parsing (Initial camera/projection + target resolution + share URL + live writeback)
  const mapModeRef = useRef(mapMode);
  mapModeRef.current = mapMode;
  const flatProjectionRef = useRef(flatProjection);
  flatProjectionRef.current = flatProjection;

  const {
    initialProjection,
    initialCamera,
    currentShareTargetString,
    copiedUrl,
    handleCopyShareUrl,
    notifyUserCameraMove,
    notifyLabelActivated,
    skipInitialGotoDatasetIdRef,
  } = useUrlState({
    metadata,
    mapRef,
    mapReadyRef,
    mapModeRef,
    flatProjectionRef,
    setSelectedTargetIds,
    setClickDrilldown,
    setHierarchyVersion,
    currentProjectionId,
    isDevMode,
    clickDrilldown,
    selectedTargetIds,
    rawFeaturesById,
    setFocusedCountries,
    setMapMode,
    setFlatProjection,
    selectedLabelDatasetId,
    setSelectedLabelDatasetId,
    labelDatasets,
  });

  const handleSelectLabelDataset = useCallback(
    (nextId: string) => {
      setSelectedLabelDatasetId(nextId);
      notifyLabelActivated(nextId);
    },
    [notifyLabelActivated]
  );

  const handleAdjustDatasetImageScale = useCallback(
    (datasetId: string, delta: number) => {
      setDatasetImageScales((prev) => {
        const cur = prev[datasetId] ?? 1;
        const next = Math.max(
          0.4,
          Math.min(2.4, Math.round((cur + delta) * 10) / 10)
        );
        return { ...prev, [datasetId]: next };
      });
      if (selectedLabelDatasetId !== datasetId) {
        setSelectedLabelDatasetId(datasetId);
        notifyLabelActivated(datasetId);
      }
    },
    [selectedLabelDatasetId, notifyLabelActivated]
  );

  // Sync initial projection from URL if defined
  const initialProjAppliedRef = useRef<boolean>(false);
  if (!initialProjAppliedRef.current) {
    initialProjAppliedRef.current = true;
    if (initialProjection.mode !== mapMode) {
      setMapMode(initialProjection.mode);
    }
    if (initialProjection.flat !== flatProjection) {
      setFlatProjection(initialProjection.flat);
    }
    if (initialCamera.zoom !== zoom) {
      setZoom(initialCamera.zoom);
    }
  }

  const handleCameraMove = useCallback(
    (isUserInteraction: boolean) => {
      if (isUserInteraction) {
        notifyUserCameraMove(300);
      }
    },
    [notifyUserCameraMove]
  );

  const handleCameraMoveEnd = useCallback(
    (isUserInteraction: boolean) => {
      if (isUserInteraction) {
        notifyUserCameraMove(100);
      }
    },
    [notifyUserCameraMove]
  );

  // Auto-jump camera when activating a regional CSV dataset that declares `// @goto: lat=...&lon=...&ratio=...`
  const lastGotoDatasetIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!activeLabelDataset) {
      lastGotoDatasetIdRef.current = null;
      return;
    }
    const dsId = activeLabelDataset.metadata.id;
    // If initial URL provided BOTH `?label=...` and explicit `lat`/`lon`/`ratio`, honor the URL camera once
    if (skipInitialGotoDatasetIdRef.current === dsId) {
      skipInitialGotoDatasetIdRef.current = null;
      lastGotoDatasetIdRef.current = dsId;
      return;
    }
    const goto = activeLabelDataset.metadata.goto;
    if (!goto || lastGotoDatasetIdRef.current === dsId) return;

    const map = mapRef.current;
    if (!map) return;

    let cancelled = false;
    const flyToDataset = () => {
      if (cancelled) return;
      const currentMap = mapRef.current;
      if (!currentMap) return;
      lastGotoDatasetIdRef.current = dsId;
      const center = projectLngLat(
        goto.lon,
        goto.lat,
        mapModeRef.current,
        flatProjectionRef.current
      );
      currentMap.flyTo({
        center,
        ...(goto.ratio !== undefined ? { zoom: goto.ratio } : {}),
        duration: 900,
        essential: true,
      });
    };

    if (mapReadyRef.current || map.loaded()) {
      flyToDataset();
    } else {
      map.once("load", flyToDataset);
    }

    return () => {
      cancelled = true;
      map.off("load", flyToDataset);
    };
  }, [activeLabelDataset]);

  // Hook 7: MapLibre Map Instance Controller, Event Handlers & Layer Data Synchronization
  const {
    cursorCoordsRef,
    hoveredProps,
    hoveredVertex,
    hoveredTargetIdRef,
    clearAllSelection,
    clearMapHover,
    drillDownToCountries,
  } = useMapSync({
    externalMapRef: mapRef,
    externalMapReadyRef: mapReadyRef,
    onCameraMove: handleCameraMove,
    onCameraMoveEnd: handleCameraMoveEnd,
    mapContainerRef,
    initialCamera,
    initialProjection,
    mapMode,
    flatProjection,
    isDevMode,
    multiSelectMode,
    showPolygonVertices,
    interactionMode,
    pinnedDrilldown,
    setPinnedDrilldown,
    hoverDrilldown,
    setHoverDrilldown,
    clickDrilldown,
    setClickDrilldown,
    selectedTargetIds,
    setSelectedTargetIds,
    setFocusedCountries,
    setShowCountryDropdown,
    countryMetaMap,
    admMode,
    setAdmMode,
    setHierarchyVersion,
    spatialHitIndex,
    contextHitIndex,
    projectedEnvelope,
    projectedGraticule,
    projectedInteractiveFC,
    projectedContextFC,
    projectedVerticesFC,
    solarLightingDataUrl,
    isPointOverOptionsWindowRef,
    isDraggingWindowRef,
    handleCopyVertexDebugInfo,
    showStarfield,
    showSunlight,
    setZoom,
    setViewportGeoBbox,
  });

  clearMapHoverRef.current = clearMapHover;

  // Hook 8: 3D Cosmic Starfield & Real-Time 3D Sun Canvas Render Loop
  const { starfieldCanvasRef } = useStarfieldRender({
    mapRef,
    mapMode,
    showStarfield,
    showStarLabels,
    showSunlight,
  });

  // Hook 9: Keyboard Shortcuts (ESC, P, T, U)
  useKeyboardShortcuts({
    isDevMode,
    showOptionsWindowRef,
    setShowOptionsWindow,
    clearAllSelection,
    setShowPolygonVertices,
    setAutoFixTopology,
    canCycleUnion,
    onCycleUnionState: handleCycleUnionState,
  });

  // Filtered country list for quick search bar
  const filteredCountries = useMemo(() => {
    if (!metadata) return [];
    const q = countrySearch.trim().toLowerCase();
    if (!q) return metadata.countries.slice(0, 30);
    return metadata.countries
      .filter(
        (c) =>
          c.shapeName.toLowerCase().includes(q) ||
          c.shapeGroup.toLowerCase().includes(q)
      )
      .slice(0, 25);
  }, [metadata, countrySearch]);

  const activeProjectionInfo = useMemo(
    () =>
      ALL_PROJECTIONS.find((p) => p.id === currentProjectionId) ||
      ALL_PROJECTIONS[0],
    [currentProjectionId]
  );

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#050914] text-slate-100 select-none">
      {/* 3D Cosmic Starfield & Real-Time Sun Canvas */}
      <canvas
        ref={starfieldCanvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
        style={{
          display:
            (showStarfield || showSunlight) && mapMode === "globe"
              ? "block"
              : "none",
        }}
      />

      {/* MapLibre Canvas Container */}
      <div ref={mapContainerRef} className="absolute inset-0 h-full w-full" />

      {/* Vertex Hover Tooltip & Copy Toast */}
      <VertexTooltip
        isDevMode={isDevMode}
        showPolygonVertices={showPolygonVertices}
        hoveredVertex={hoveredVertex}
        copiedVertexNotice={copiedVertexNotice}
        autoFixTopology={autoFixTopology}
      />

      {/* FLOATING OPTIONS WINDOW */}
      {showOptionsWindow && (
        <OptionsWindow
          optionsWindowRef={optionsWindowRef}
          windowPos={windowPos}
          onClearMapHover={clearMapHover}
          hoveredTargetIdRef={hoveredTargetIdRef}
          onHeaderPointerDown={handleHeaderPointerDown}
          onHeaderPointerMove={handleHeaderPointerMove}
          onHeaderPointerUp={handleHeaderPointerUp}
          isDevMode={isDevMode}
          onResetWindowPos={resetWindowPos}
          onClose={() => setShowOptionsWindow(false)}
          currentProjectionId={currentProjectionId}
          onSelectProjection={handleSelectProjection}
          showStarfield={showStarfield}
          setShowStarfield={setShowStarfield}
          showStarLabels={showStarLabels}
          setShowStarLabels={setShowStarLabels}
          showSunlight={showSunlight}
          setShowSunlight={setShowSunlight}
          solarState={solarState}
          selectedLabelDatasetId={selectedLabelDatasetId}
          setSelectedLabelDatasetId={handleSelectLabelDataset}
          labelDatasetList={labelDatasetList}
          datasetImageScales={datasetImageScales}
          onAdjustDatasetImageScale={handleAdjustDatasetImageScale}
          mapMode={mapMode}
          interactionMode={interactionMode}
          setInteractionMode={setInteractionMode}
          autoFixTopology={autoFixTopology}
          setAutoFixTopology={setAutoFixTopology}
          showPolygonVertices={showPolygonVertices}
          setShowPolygonVertices={setShowPolygonVertices}
          mapRef={mapRef}
          flatProjection={flatProjection}
          zoom={zoom}
          currentShareTargetString={currentShareTargetString}
          onCopyShareUrl={handleCopyShareUrl}
          copiedUrl={copiedUrl}
        />
      )}

      {/* TOP NAVIGATION & CONTROL BAR */}
      <TopNavigationBar
        showOptionsWindow={showOptionsWindow}
        setShowOptionsWindow={setShowOptionsWindow}
        isDevMode={isDevMode}
        interactionMode={interactionMode}
        setInteractionMode={setInteractionMode}
        setHoverDrilldown={setHoverDrilldown}
        manualAdmLevel={manualAdmLevel}
        setManualAdmLevel={setManualAdmLevel}
        effectiveAdmLevel={effectiveAdmLevel}
        zoom={zoom}
        showPolygonVertices={showPolygonVertices}
        setShowPolygonVertices={setShowPolygonVertices}
        projectedVerticesFC={projectedVerticesFC}
        autoFixTopology={autoFixTopology}
        setAutoFixTopology={setAutoFixTopology}
        clearAllSelection={clearAllSelection}
        setAdmMode={setAdmMode}
        mapRef={mapRef}
        setClickDrilldown={setClickDrilldown}
        countryMetaMap={countryMetaMap}
        setSelectedTargetIds={setSelectedTargetIds}
        countrySearch={countrySearch}
        setCountrySearch={setCountrySearch}
        showCountryDropdown={showCountryDropdown}
        setShowCountryDropdown={setShowCountryDropdown}
        filteredCountries={filteredCountries}
        loadCountryHierarchy={loadCountryHierarchy}
        setHierarchyVersion={setHierarchyVersion}
        drillDownToCountries={drillDownToCountries}
      />

      {/* FLOATING INTERACTIVE UNION CYCLE BAR (Bottom Center — Dev Mode Only) */}
      {isDevMode && (
        <DevUnionToolbar
          isDevMode={isDevMode}
          multiSelectMode={multiSelectMode}
          setMultiSelectMode={setMultiSelectMode}
          showPolygonVertices={showPolygonVertices}
          setShowPolygonVertices={setShowPolygonVertices}
          verticesCount={projectedVerticesFC.features.length}
          autoFixTopology={autoFixTopology}
          setAutoFixTopology={setAutoFixTopology}
          canCycleUnion={canCycleUnion}
          onCycleUnionState={handleCycleUnionState}
          selectionAnalysis={selectionAnalysis}
          effectiveAdmLevel={effectiveAdmLevel}
          onDrillDown={(sgs, targetLevel) => {
            drillDownToCountries(
              sgs,
              targetLevel || (effectiveAdmLevel === "ADM0" ? "ADM1" : "ADM2")
            );
          }}
          selectedTargetIdsCount={selectedTargetIds.size}
          onClearSelection={() => setSelectedTargetIds(new Set())}
        />
      )}

      {/* FLOATING DRAGGABLE COLOR LEGEND WINDOW (when active CSV declares @legend: true) */}
      {activeLabelDataset?.metadata.legend &&
        activeLabelDataset.metadata.colorLegend.length > 0 && (
          <LegendWindow
            datasetId={activeLabelDataset.metadata.id}
            title={activeLabelDataset.metadata.nameZh || activeLabelDataset.metadata.id}
            shortBadge={activeLabelDataset.metadata.shortBadge}
            items={activeLabelDataset.metadata.colorLegend}
            mapContainerRef={mapContainerRef}
            onClearMapHover={clearMapHover}
            hoveredTargetIdRef={hoveredTargetIdRef}
          />
        )}

      {/* LEFT HUD: HOVER INSPECTOR & PROJECTION INFO */}
      <LeftHudInspector
        hoveredProps={hoveredProps}
        hoveredVertex={hoveredVertex}
        zoom={zoom}
        effectiveAdmLevel={effectiveAdmLevel}
        activeProjectionName={activeProjectionInfo.name}
        cursorCoordsRef={cursorCoordsRef}
        isLoadingData={isLoadingData}
        loadingMessage={loadingMessage}
        isDevMode={isDevMode}
        showPolygonVertices={showPolygonVertices}
        autoFixTopology={autoFixTopology}
        interactiveFeaturesCount={projectedInteractiveFC.features.length}
        verticesCount={projectedVerticesFC.features.length}
        onCopyVertexDebugInfo={handleCopyVertexDebugInfo}
      />

      <SelectedInfoPanel
        selectedTargetIds={selectedTargetIds}
        rawFeaturesById={rawFeaturesById}
        unionGroups={allUnionGroups}
        countryMetaMap={countryMetaMap}
        isDevMode={isDevMode}
        onClose={clearAllSelection}
        interactionMode={interactionMode}
        pinnedDrilldown={pinnedDrilldown}
        setPinnedDrilldown={setPinnedDrilldown}
        hoverDrilldown={hoverDrilldown}
        clickDrilldown={clickDrilldown}
        setClickDrilldown={setClickDrilldown}
        focusedCountries={focusedCountries}
        setFocusedCountries={setFocusedCountries}
        setSelectedTargetIds={setSelectedTargetIds}
      />

      {/* RIGHT SIDEBAR: DEV MODE TOOLS (UNION MANAGER & PRESETS) */}
      {isDevMode && (
        <RightDevSidebar
          unionGroups={unionGroups}
          selectedTargetIds={selectedTargetIds}
          rawFeaturesById={rawFeaturesById}
          onSelectGroup={(id) => setSelectedTargetIds(new Set([id]))}
          onRemoveGroup={(id) => {
            setUnionGroups((prev) => prev.filter((g) => g.id !== id));
            setSelectedTargetIds((prev) => {
              const next = new Set(prev);
              next.delete(id);
              return next;
            });
          }}
          onUpdateGroup={(updater) => setUnionGroups(updater)}
          onApplyPresetUnion={handleApplyPresetUnion}
        />
      )}
    </div>
  );
}
