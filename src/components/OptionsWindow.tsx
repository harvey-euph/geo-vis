"use client";

import React, { useState } from "react";
import type maplibregl from "maplibre-gl";
import {
  GripHorizontal,
  Sliders,
  RotateCcw,
  X,
  Globe,
  Map as MapIcon,
  Check,
  Orbit,
  Sparkles,
  Info,
  CircleDot,
  Share2,
  Copy,
  Tag,
  ChevronRight,
  ChevronDown,
  ChevronsUpDown,
  MousePointerClick,
  Wrench,
  Sun,
  Minus,
  Plus,
} from "lucide-react";
import {
  ALL_PROJECTIONS,
  type FlatProjectionId,
  type MapMode,
  type ProjectionModeId,
  unprojectLngLat,
} from "@/lib/projections";
import type { InteractionMode } from "@/types/geovis";
import type { ParsedLabelDataset } from "@/lib/label-parser";
import type { SolarState } from "@/lib/solar";

type ToggleSectionKey =
  | "projections"
  | "cosmos"
  | "labels"
  | "interaction"
  | "topology"
  | "url";

const INTERACTION_MODE_LABELS: Record<InteractionMode, string> = {
  "wide-click": "廣域點擊",
  "local-click": "局部點擊",
  "wide-hover": "廣域懸停",
  "local-hover": "局部懸停",
  zoom: "縮放自動",
  manual: "手動層級",
};

interface ToggleSectionProps {
  title: string;
  icon: React.ReactNode;
  badge?: React.ReactNode;
  devBadge?: boolean;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

const ToggleSection: React.FC<ToggleSectionProps> = ({
  title,
  icon,
  badge,
  devBadge = false,
  isOpen,
  onToggle,
  children,
}) => {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950/60">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition hover:bg-slate-800/60 cursor-pointer"
      >
        <div className="flex min-w-0 items-center gap-2">
          {isOpen ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          )}
          <span className="shrink-0">{icon}</span>
          <span className="truncate text-xs font-semibold text-slate-100">
            {title}
          </span>
          {devBadge && (
            <span className="shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-300 ring-1 ring-emerald-500/40">
              DEV
            </span>
          )}
        </div>
        {badge && <div className="shrink-0">{badge}</div>}
      </button>

      {isOpen && (
        <div className="border-t border-slate-800/80 p-2.5">{children}</div>
      )}
    </div>
  );
};

export interface OptionsWindowProps {
  optionsWindowRef: React.RefObject<HTMLDivElement | null>;
  windowPos: { x: number; y: number };
  onClearMapHover: () => void;
  hoveredTargetIdRef: React.MutableRefObject<string | null>;
  onHeaderPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  onHeaderPointerMove: (e: React.PointerEvent<HTMLDivElement>) => void;
  onHeaderPointerUp: (e: React.PointerEvent<HTMLDivElement>) => void;
  isDevMode: boolean;
  onResetWindowPos: () => void;
  onClose: () => void;
  currentProjectionId: ProjectionModeId;
  onSelectProjection: (id: ProjectionModeId) => void;
  showStarfield: boolean;
  setShowStarfield: React.Dispatch<React.SetStateAction<boolean>>;
  showStarLabels: boolean;
  setShowStarLabels: React.Dispatch<React.SetStateAction<boolean>>;
  showSunlight: boolean;
  setShowSunlight: React.Dispatch<React.SetStateAction<boolean>>;
  solarState?: SolarState | null;
  selectedLabelDatasetId?: string;
  setSelectedLabelDatasetId?: (id: string) => void;
  labelDatasetList?: ParsedLabelDataset[];
  datasetImageScales?: Record<string, number>;
  onAdjustDatasetImageScale?: (id: string, delta: number) => void;
  mapMode: MapMode;
  interactionMode: InteractionMode;
  setInteractionMode: (mode: InteractionMode) => void;
  autoFixTopology: boolean;
  setAutoFixTopology: React.Dispatch<React.SetStateAction<boolean>>;
  showPolygonVertices: boolean;
  setShowPolygonVertices: React.Dispatch<React.SetStateAction<boolean>>;
  mapRef: React.MutableRefObject<maplibregl.Map | null>;
  flatProjection: FlatProjectionId;
  zoom: number;
  currentShareTargetString: string;
  onCopyShareUrl: () => void;
  copiedUrl: boolean;
}

export const OptionsWindow: React.FC<OptionsWindowProps> = ({
  optionsWindowRef,
  windowPos,
  onClearMapHover,
  hoveredTargetIdRef,
  onHeaderPointerDown,
  onHeaderPointerMove,
  onHeaderPointerUp,
  isDevMode,
  onResetWindowPos,
  onClose,
  currentProjectionId,
  onSelectProjection,
  showStarfield,
  setShowStarfield,
  showStarLabels,
  setShowStarLabels,
  showSunlight,
  setShowSunlight,
  solarState,
  selectedLabelDatasetId = "none",
  setSelectedLabelDatasetId,
  labelDatasetList = [],
  datasetImageScales = {},
  onAdjustDatasetImageScale,
  mapMode,
  interactionMode,
  setInteractionMode,
  autoFixTopology,
  setAutoFixTopology,
  showPolygonVertices,
  setShowPolygonVertices,
  mapRef,
  flatProjection,
  zoom,
  currentShareTargetString,
  onCopyShareUrl,
  copiedUrl,
}) => {
  const [expanded, setExpanded] = useState<Record<ToggleSectionKey, boolean>>({
    projections: false,
    cosmos: false,
    labels: true,
    interaction: false,
    topology: false,
    url: false,
  });

  const toggleSection = (key: ToggleSectionKey) => {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const visibleKeys: ToggleSectionKey[] = isDevMode
    ? ["projections", "cosmos", "labels", "interaction", "topology", "url"]
    : ["projections", "cosmos", "labels", "url"];

  const anyExpanded = visibleKeys.some((k) => expanded[k]);
  const handleToggleAll = () => {
    const nextVal = !anyExpanded;
    setExpanded({
      projections: nextVal,
      cosmos: nextVal,
      labels: nextVal,
      interaction: nextVal,
      topology: nextVal,
      url: nextVal,
    });
  };

  const activeProjection =
    ALL_PROJECTIONS.find((p) => p.id === currentProjectionId) ||
    ALL_PROJECTIONS[0];
  const activeDataset = labelDatasetList.find(
    (ds) => ds.metadata.id === selectedLabelDatasetId
  );

  return (
    <div
      ref={optionsWindowRef}
      style={{
        transform: `translate3d(${windowPos.x}px, ${windowPos.y}px, 0)`,
        left: 0,
        top: 0,
        willChange: "transform",
      }}
      onMouseEnter={onClearMapHover}
      onMouseMove={(e) => {
        e.stopPropagation();
        if (hoveredTargetIdRef.current) {
          onClearMapHover();
        }
      }}
      onMouseDown={(e) => {
        e.stopPropagation();
      }}
      onClick={(e) => {
        e.stopPropagation();
      }}
      onWheel={(e) => {
        e.stopPropagation();
      }}
      className="pointer-events-auto absolute z-40 w-96 flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl animate-in fade-in duration-150"
    >
      {/* Window Header (Draggable) */}
      <div
        onPointerDown={onHeaderPointerDown}
        onPointerMove={onHeaderPointerMove}
        onPointerUp={onHeaderPointerUp}
        onPointerCancel={onHeaderPointerUp}
        onDragStart={(e) => e.preventDefault()}
        className="flex cursor-move select-none items-center justify-between border-b border-slate-800 bg-slate-950/80 px-3.5 py-2.5 touch-none"
      >
        <div className="flex items-center gap-2 pointer-events-none select-none">
          <GripHorizontal className="h-4 w-4 text-slate-500" />
          <div className="flex items-center gap-1.5 font-bold text-xs text-white">
            <Sliders className="h-3.5 w-3.5 text-sky-400" />
            <span>選項視窗 (Options)</span>
          </div>
          {isDevMode && (
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-300 border border-emerald-500/40">
              DEV
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleToggleAll}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
            title={anyExpanded ? "全部收合" : "全部展開"}
          >
            <ChevronsUpDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onResetWindowPos}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
            title="重設視窗位置至左上角"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300 transition cursor-pointer"
            title="關閉視窗 (ESC)"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Window Body (Scrollable collapsible toggle list) */}
      <div className="max-h-[calc(100vh-14rem)] space-y-2 overflow-y-auto p-3 text-xs text-slate-200">
        {/* Toggle 1: 投影與視角設定 */}
        <ToggleSection
          title="投影與視角設定"
          icon={<Globe className="h-3.5 w-3.5 text-sky-400" />}
          badge={
            <span className="rounded-md bg-sky-950/80 px-1.5 py-0.5 text-[10px] font-medium text-sky-300 border border-sky-800/70">
              {activeProjection.name}
            </span>
          }
          isOpen={expanded.projections}
          onToggle={() => toggleSection("projections")}
        >
          <div className="space-y-1.5">
            {ALL_PROJECTIONS.map((proj) => {
              const active = currentProjectionId === proj.id;
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => onSelectProjection(proj.id)}
                  className={`flex w-full items-center justify-between rounded-lg p-2 text-left transition cursor-pointer ${
                    active
                      ? "bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/50 shadow-sm"
                      : "text-slate-400 hover:bg-slate-900/80 hover:text-slate-200"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <div
                      className={`mt-0.5 rounded-md p-1.5 ${
                        active
                          ? "bg-sky-500 text-slate-950 font-bold"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {proj.id === "globe" ? (
                        <Globe className="h-4 w-4" />
                      ) : (
                        <MapIcon className="h-4 w-4" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-xs font-semibold ${
                            active ? "text-white" : "text-slate-200"
                          }`}
                        >
                          {proj.name}
                        </span>
                        {proj.is3D && (
                          <span className="rounded bg-sky-950 px-1 py-0.2 font-mono text-[9px] font-bold text-sky-300 border border-sky-800/80">
                            預設 3D
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 leading-relaxed">
                        {proj.description}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center pl-2">
                    <div
                      className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                        active
                          ? "border-sky-400 bg-sky-500 text-slate-950"
                          : "border-slate-700 bg-slate-900"
                      }`}
                    >
                      {active && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </ToggleSection>

        {/* Toggle 2: 3D 宇宙星空與太陽 */}
        <ToggleSection
          title="3D 宇宙星空與太陽"
          icon={<Orbit className="h-3.5 w-3.5 text-indigo-400" />}
          badge={
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                showStarfield || showSunlight
                  ? "bg-indigo-500/25 text-indigo-200 border border-indigo-500/40"
                  : "bg-slate-800 text-slate-400 border border-slate-700"
              }`}
            >
              {showStarfield && showSunlight
                ? "星空 · 太陽"
                : showStarfield
                  ? "星空 ON"
                  : showSunlight
                    ? "太陽 ON"
                    : "OFF"}
            </span>
          }
          isOpen={expanded.cosmos}
          onToggle={() => toggleSection("cosmos")}
        >
          <div className="space-y-2">
            {/* Master Toggle: 3D 宇宙星空開關 */}
            <div className="flex items-center justify-between rounded-lg bg-slate-900/70 p-2 ring-1 ring-slate-800/80">
              <div className="pr-2">
                <div className="flex items-center gap-1.5 font-medium text-slate-200">
                  <span>真實天文星空</span>
                  <span className="rounded bg-indigo-950 px-1 py-0.2 font-mono text-[9px] text-indigo-300 border border-indigo-800/80">
                    BSC5 / Hipparcos
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5 leading-relaxed">
                  還原亮星真實座標、光譜色溫與帶狀銀河星塵微閃
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowStarfield((v) => !v)}
                className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 cursor-pointer ${
                  showStarfield
                    ? "bg-indigo-500 text-slate-950 shadow-md shadow-indigo-500/20"
                    : "bg-slate-800 text-slate-400 hover:text-white"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {showStarfield ? "已開啟" : "已關閉"}
              </button>
            </div>

            {/* Sub-options when Starfield is enabled */}
            {showStarfield && (
              <div className="space-y-2 rounded-lg border border-indigo-900/40 bg-indigo-950/20 p-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-medium text-slate-200">
                      恆星名稱與導航星座
                    </div>
                    <div className="text-[9px] text-slate-400">
                      天狼星、老人星、織女星、獵戶座、北斗七星
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowStarLabels((v) => !v)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition cursor-pointer ${
                      showStarLabels
                        ? "bg-indigo-500/30 text-indigo-200 ring-1 ring-indigo-400/50"
                        : "bg-slate-800/80 text-slate-400 hover:text-white"
                    }`}
                  >
                    {showStarLabels ? "顯示 ON" : "隱藏 OFF"}
                  </button>
                </div>
              </div>
            )}

            {/* Toggle: 即時太陽與亮暗面 */}
            <div className="flex items-center justify-between rounded-lg bg-slate-900/70 p-2 ring-1 ring-slate-800/80">
              <div className="pr-2">
                <div className="flex items-center gap-1.5 font-medium text-slate-200">
                  <span>即時太陽與亮暗面</span>
                  <span className="rounded bg-amber-950 px-1 py-0.2 font-mono text-[9px] text-amber-300 border border-amber-800/80">
                    1:1 視角
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5 leading-relaxed">
                  依當下時間計算真實日下點、地球亮暗面與 3D 天球 1:1 太陽
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSunlight((v) => !v)}
                className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 cursor-pointer ${
                  showSunlight
                    ? "bg-amber-400 text-slate-950 shadow-md shadow-amber-500/20"
                    : "bg-slate-800 text-slate-400 hover:text-white"
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                {showSunlight ? "已開啟" : "已關閉"}
              </button>
            </div>

            {showSunlight && solarState && (
              <div className="space-y-1 rounded-lg border border-amber-900/40 bg-amber-950/20 p-2.5 font-mono text-[10px] text-amber-200/90">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">日下點 (Subsolar):</span>
                  <span>
                    {solarState.subsolarLat >= 0
                      ? `${solarState.subsolarLat.toFixed(2)}°N`
                      : `${Math.abs(solarState.subsolarLat).toFixed(2)}°S`}
                    ,{" "}
                    {solarState.subsolarLon >= 0
                      ? `${solarState.subsolarLon.toFixed(2)}°E`
                      : `${Math.abs(solarState.subsolarLon).toFixed(2)}°W`}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">真實視直徑 / 日地距:</span>
                  <span>
                    {solarState.sunAngularDiameterDeg.toFixed(3)}° ·{" "}
                    {solarState.distanceAu.toFixed(4)} AU
                  </span>
                </div>
              </div>
            )}

            {mapMode !== "globe" && (
              <div className="flex items-center gap-1.5 rounded-lg bg-amber-950/40 px-2.5 py-1.5 text-[10px] text-amber-300/90 ring-1 ring-amber-800/50">
                <Info className="h-3 w-3 shrink-0 text-amber-400" />
                <span>3D 星空與天球太陽僅於 3D 地球渲染（亮暗面同步支援 2D 投影）</span>
              </div>
            )}
          </div>
        </ToggleSection>

        {/* Toggle 3: 地圖標示與專題圖層 (標準 CSV Labels，包含 ISO3 代碼與全球首都) */}
        <ToggleSection
          title="地圖標示與專題圖層"
          icon={<Tag className="h-3.5 w-3.5 text-sky-400" />}
          badge={
            activeDataset ? (
              <span className="max-w-[130px] truncate rounded-md bg-sky-600/30 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200 border border-sky-500/50">
                {activeDataset.metadata.shortBadge ||
                  activeDataset.metadata.nameZh ||
                  activeDataset.metadata.id}
              </span>
            ) : (
              <span className="rounded-md bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 border border-slate-700">
                無 · {labelDatasetList.length}
              </span>
            )
          }
          isOpen={expanded.labels}
          onToggle={() => toggleSection("labels")}
        >
          <div className="grid grid-cols-2 gap-1.5 text-[11px] font-medium">
            {labelDatasetList.map((ds) => {
              const id = ds.metadata.id;
              const active = selectedLabelDatasetId === id;
              const label = ds.metadata.shortBadge || ds.metadata.nameZh || id;
              const isImageDataset = ds.items.some(
                (it) =>
                  it.labelDef?.type === "image" || it.labelDef?.type === "badge"
              );

              if (isImageDataset) {
                const scale = datasetImageScales[id] ?? 1;
                const canDec = scale > 0.41;
                const canInc = scale < 2.39;
                return (
                  <div
                    key={id}
                    className={`flex items-stretch overflow-hidden rounded-md border transition ${
                      active
                        ? "bg-sky-600 text-white border-sky-500 shadow-sm"
                        : "bg-slate-900 text-slate-400 border-slate-800"
                    }`}
                  >
                    <button
                      type="button"
                      disabled={!canDec}
                      onClick={(e) => {
                        e.stopPropagation();
                        onAdjustDatasetImageScale?.(id, -0.2);
                      }}
                      title="縮小圖片"
                      aria-label={`縮小 ${label}`}
                      className={`flex shrink-0 items-center justify-center px-1.5 border-r transition ${
                        active
                          ? "border-sky-500/70 hover:bg-sky-700 text-white"
                          : "border-slate-800 hover:bg-slate-800 hover:text-slate-100 text-slate-400"
                      } ${canDec ? "cursor-pointer" : "opacity-35 cursor-not-allowed"}`}
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLabelDatasetId?.(active ? "none" : id);
                        mapRef.current?.triggerRepaint();
                      }}
                      title={`${ds.metadata.nameZh || id} (${ds.items.length} 筆)${active ? "（再次點擊關閉）" : ""}`}
                      className={`flex min-w-0 flex-1 items-center justify-center gap-1 px-1 py-1.5 transition cursor-pointer truncate ${
                        active
                          ? "font-bold text-white hover:bg-sky-700/60"
                          : "hover:text-slate-200 hover:bg-slate-800/60"
                      }`}
                    >
                      <span className="truncate">{label}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canInc}
                      onClick={(e) => {
                        e.stopPropagation();
                        onAdjustDatasetImageScale?.(id, 0.2);
                      }}
                      title="放大圖片"
                      aria-label={`放大 ${label}`}
                      className={`flex shrink-0 items-center justify-center px-1.5 border-l transition ${
                        active
                          ? "border-sky-500/70 hover:bg-sky-700 text-white"
                          : "border-slate-800 hover:bg-slate-800 hover:text-slate-100 text-slate-400"
                      } ${canInc ? "cursor-pointer" : "opacity-35 cursor-not-allowed"}`}
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                );
              }

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSelectedLabelDatasetId?.(active ? "none" : id);
                    mapRef.current?.triggerRepaint();
                  }}
                  title={`${ds.metadata.nameZh || id} (${ds.items.length} 筆)${active ? "（再次點擊關閉）" : ""}`}
                  className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 transition cursor-pointer truncate ${
                    active
                      ? "bg-sky-600 text-white font-bold shadow-sm"
                      : "bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800"
                  }`}
                >
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </ToggleSection>

        {/* Toggle 4: 互動下鑽模式 (Dev Mode Only) */}
        {isDevMode && (
          <ToggleSection
            title="互動下鑽模式"
            icon={<MousePointerClick className="h-3.5 w-3.5 text-emerald-400" />}
            devBadge
            badge={
              <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300 border border-slate-700">
                {INTERACTION_MODE_LABELS[interactionMode]}
              </span>
            }
            isOpen={expanded.interaction}
            onToggle={() => toggleSection("interaction")}
          >
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ["wide-click", "點擊下鑽 (廣域)", "預設推薦模式"],
                  ["local-click", "點擊下鑽 (局部)", "僅展開點擊行政區"],
                  ["wide-hover", "懸停下鑽 (廣域)", "滑鼠移入即展開"],
                  ["local-hover", "懸停下鑽 (局部)", "僅展開懸停行政區"],
                  ["zoom", "縮放模式", "隨地圖倍率自動切換"],
                  ["manual", "手動模式", "自由切換 ADM 級別"],
                ] as const
              ).map(([mode, label, desc]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setInteractionMode(mode)}
                  className={`rounded-lg px-2.5 py-1.5 text-left transition cursor-pointer ${
                    interactionMode === mode
                      ? "bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/50 font-semibold"
                      : "text-slate-400 hover:bg-slate-900 hover:text-white"
                  }`}
                >
                  <div className="text-[11px]">{label}</div>
                  <div className="text-[9px] text-slate-500">{desc}</div>
                </button>
              ))}
            </div>
          </ToggleSection>
        )}

        {/* Toggle 5: 幾何與拓撲控制 (Dev Mode Only) */}
        {isDevMode && (
          <ToggleSection
            title="幾何與拓撲控制"
            icon={<Wrench className="h-3.5 w-3.5 text-emerald-400" />}
            devBadge
            badge={
              <span className="rounded-md bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 border border-slate-700">
                {autoFixTopology ? "修復 ON" : "原始"}
                {showPolygonVertices ? " · 頂點" : ""}
              </span>
            }
            isOpen={expanded.topology}
            onToggle={() => toggleSection("topology")}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between rounded-lg bg-slate-900/70 p-2 ring-1 ring-slate-800/80">
                <div className="pr-2">
                  <div className="font-medium text-slate-200">
                    拓撲自動解結 (Auto-Untangler)
                  </div>
                  <div className="text-[10px] text-slate-400">
                    自動修復邊界自相交與反折
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAutoFixTopology((v) => !v)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                    autoFixTopology
                      ? "bg-emerald-500 text-slate-950 font-semibold"
                      : "bg-slate-800 text-slate-400 hover:text-white"
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  {autoFixTopology ? "ON" : "OFF"}
                </button>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-slate-900/70 p-2 ring-1 ring-slate-800/80">
                <div className="pr-2">
                  <div className="font-medium text-slate-200">
                    選取邊界頂點顯示 (Point Layer)
                  </div>
                  <div className="text-[10px] text-slate-400">
                    顯示所選區域之幾何頂點供除錯
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPolygonVertices((v) => !v)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                    showPolygonVertices
                      ? "bg-sky-500 text-slate-950 font-semibold"
                      : "bg-slate-800 text-slate-400 hover:text-white"
                  }`}
                >
                  <CircleDot className="h-3 w-3" />
                  {showPolygonVertices ? "ON" : "OFF"}
                </button>
              </div>
            </div>
          </ToggleSection>
        )}

        {/* Toggle 6: URL 參數與分享連結 */}
        <ToggleSection
          title="URL 參數與分享連結"
          icon={<Share2 className="h-3.5 w-3.5 text-sky-400" />}
          badge={
            <span className="rounded-md bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-sky-300 border border-slate-700">
              {copiedUrl ? "已複製" : "Share"}
            </span>
          }
          isOpen={expanded.url}
          onToggle={() => toggleSection("url")}
        >
          <div className="space-y-2.5">
            <div className="text-[11px] text-slate-300 leading-relaxed">
              支援從網址快速初始化投影模式、經緯度視角、標籤圖層與目標行政區：
            </div>
            <div className="space-y-1 font-mono text-[10px] text-slate-400 bg-slate-900/90 p-2 rounded-lg border border-slate-800">
              <div>
                <span className="text-sky-300">proj</span>=
                <span className="text-amber-300">{currentProjectionId}</span>
              </div>
              <div>
                <span className="text-sky-300">lat</span>=
                <span className="text-emerald-300">
                  {mapRef.current
                    ? (
                        unprojectLngLat(
                          mapRef.current.getCenter().lng,
                          mapRef.current.getCenter().lat,
                          mapMode,
                          flatProjection
                        )?.[1] ?? mapRef.current.getCenter().lat
                      ).toFixed(4)
                    : "20.0000"}
                </span>
                &nbsp;
                <span className="text-sky-300">lon</span>=
                <span className="text-emerald-300">
                  {mapRef.current
                    ? (
                        unprojectLngLat(
                          mapRef.current.getCenter().lng,
                          mapRef.current.getCenter().lat,
                          mapMode,
                          flatProjection
                        )?.[0] ?? mapRef.current.getCenter().lng
                      ).toFixed(4)
                    : "15.0000"}
                </span>
                &nbsp;
                <span className="text-sky-300">ratio</span>=
                <span className="text-emerald-300">{zoom.toFixed(2)}</span>
              </div>
              <div>
                <span className="text-sky-300">label</span>=
                <span className="text-sky-200">{selectedLabelDatasetId}</span>
              </div>
              <div>
                <span className="text-sky-300">target</span>=
                <span className="text-indigo-300">
                  {currentShareTargetString || "(無選取目標)"}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onCopyShareUrl}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500/20 py-2 text-xs font-semibold text-sky-300 ring-1 ring-sky-500/40 hover:bg-sky-500/30 transition cursor-pointer"
            >
              {copiedUrl ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400 stroke-[2.5]" />
                  <span className="text-emerald-300">
                    已複製完整 URL 連結至剪貼簿！
                  </span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>複製目前視角與目標狀態之 URL</span>
                </>
              )}
            </button>
          </div>
        </ToggleSection>
      </div>

      {/* Window Footer */}
      <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/60 px-4 py-2.5 text-[11px]">
        <span className="text-slate-500 text-[10px]">
          按住標題列可拖曳移動 · 按 ESC 或右上角關閉
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-slate-800 px-3 py-1 font-medium text-slate-200 hover:bg-slate-700 transition cursor-pointer"
        >
          完成
        </button>
      </div>
    </div>
  );
};
