import React, { useMemo, useRef } from "react";
import { ChevronRight, X } from "lucide-react";
import type { AdminFeature, CountryMeta } from "@/lib/fgb-loader";
import type { RegionUnionGroup } from "@/lib/union-engine";
import {
  storiesForSubject,
  type StorySubject,
} from "@/lib/story-cards";
import type { DrilldownTarget, InteractionMode } from "@/types/geovis";

interface SelectedInfoPanelProps {
  selectedTargetIds: Set<string>;
  rawFeaturesById: Map<string, AdminFeature>;
  unionGroups: RegionUnionGroup[];
  countryMetaMap: Map<string, CountryMeta>;
  isDevMode: boolean;
  onClose: () => void;
  interactionMode: InteractionMode;
  pinnedDrilldown: DrilldownTarget | null;
  setPinnedDrilldown: (target: DrilldownTarget | null) => void;
  hoverDrilldown: DrilldownTarget | null;
  clickDrilldown: DrilldownTarget | null;
  setClickDrilldown: (target: DrilldownTarget | null) => void;
  focusedCountries: string[];
  setFocusedCountries: (countries: string[]) => void;
  setSelectedTargetIds: (ids: Set<string>) => void;
}

interface CrumbSegment {
  name: string;
  onSelect?: () => void;
}

interface DrillCrumb {
  key: string;
  label?: string;
  segments: CrumbSegment[];
  onClear?: () => void;
  clearLabel?: string;
}

function countryForId(
  id: string,
  countries: Map<string, CountryMeta>
): CountryMeta | undefined {
  const direct = countries.get(id);
  if (direct) return direct;
  if (id.startsWith("ADM0_")) return countries.get(id.slice("ADM0_".length));
  for (const country of countries.values()) {
    if (country.shapeID === id) return country;
  }
  return undefined;
}

function resolveStorySubject(
  id: string,
  rawFeaturesById: Map<string, AdminFeature>,
  unionGroups: RegionUnionGroup[],
  countryMetaMap: Map<string, CountryMeta>
): StorySubject {
  const group = unionGroups.find((item) => item.id === id);
  if (group) {
    return {
      id,
      name: group.name,
      level: "group",
      parentName: "",
      code: [...new Set(group.shapeGroups)].join("、"),
      members: group.memberNames.join("、"),
    };
  }

  const feature = rawFeaturesById.get(id);
  if (feature) {
    const props = feature.properties;
    const country = countryMetaMap.get(props.shapeGroup);
    return {
      id,
      name: props.shapeName,
      level: props.shapeType,
      parentName: props.shapeType === "ADM0" ? "" : props.adm0Name,
      code: props.shapeGroup,
      members: "",
      adm1Count: props.shapeType === "ADM0" ? country?.adm1Count : undefined,
      adm2Count: props.shapeType === "ADM0" ? country?.adm2Count : undefined,
    };
  }

  const country = countryForId(id, countryMetaMap);
  if (country) {
    return {
      id,
      name: country.shapeName,
      level: "ADM0",
      parentName: "",
      code: country.shapeGroup,
      members: "",
      adm1Count: country.adm1Count,
      adm2Count: country.adm2Count,
    };
  }

  return {
    id,
    name: id,
    level: "unknown",
    parentName: "",
    code: "",
    members: "",
  };
}

function drillSegments(
  target: DrilldownTarget,
  countryMetaMap: Map<string, CountryMeta>,
  rawFeaturesById: Map<string, AdminFeature>,
  onLevel?: (next: DrilldownTarget, selectedId: string) => void
): CrumbSegment[] {
  const country = countryMetaMap.get(target.shapeGroup);
  const countryName = country?.shapeName || target.shapeGroup;
  const segments: CrumbSegment[] = [
    {
      name: countryName,
      onSelect:
        onLevel && (target.adm1Id || target.adm2Id)
          ? () =>
              onLevel(
                { shapeGroup: target.shapeGroup, adm1Id: null, adm2Id: null },
                country?.shapeID || target.shapeGroup
              )
          : undefined,
    },
  ];
  if (target.adm1Id) {
    const adm1Id = target.adm1Id;
    segments.push({
      name: rawFeaturesById.get(adm1Id)?.properties.shapeName || adm1Id,
      onSelect:
        onLevel && target.adm2Id
          ? () =>
              onLevel(
                { shapeGroup: target.shapeGroup, adm1Id, adm2Id: null },
                adm1Id
              )
          : undefined,
    });
  }
  if (target.adm2Id) {
    segments.push({
      name:
        rawFeaturesById.get(target.adm2Id)?.properties.shapeName ||
        target.adm2Id,
    });
  }
  return segments;
}

export function SelectedInfoPanel({
  selectedTargetIds,
  rawFeaturesById,
  unionGroups,
  countryMetaMap,
  isDevMode,
  onClose,
  interactionMode,
  pinnedDrilldown,
  setPinnedDrilldown,
  hoverDrilldown,
  clickDrilldown,
  setClickDrilldown,
  focusedCountries,
  setFocusedCountries,
  setSelectedTargetIds,
}: SelectedInfoPanelProps) {
  const subjects = useMemo(() => {
    const list: StorySubject[] = [];
    for (const id of selectedTargetIds) {
      list.push(
        resolveStorySubject(id, rawFeaturesById, unionGroups, countryMetaMap)
      );
    }
    return list;
  }, [selectedTargetIds, rawFeaturesById, unionGroups, countryMetaMap]);

  const crumbs = useMemo(() => {
    const list: DrillCrumb[] = [];
    const hoverMode =
      interactionMode === "local-hover" || interactionMode === "wide-hover";
    const clickMode =
      interactionMode === "local-click" || interactionMode === "wide-click";
    if (hoverMode && pinnedDrilldown) {
      list.push({
        key: "pinned",
        label: "固定展開",
        segments: drillSegments(
          pinnedDrilldown,
          countryMetaMap,
          rawFeaturesById,
          (next, selectedId) => {
            setPinnedDrilldown(next);
            setSelectedTargetIds(new Set([selectedId]));
          }
        ),
        clearLabel: "取消固定",
        onClear: () => {
          setPinnedDrilldown(null);
          setSelectedTargetIds(new Set());
        },
      });
    }
    if (hoverMode && hoverDrilldown) {
      list.push({
        key: "hover",
        label: "即時懸停",
        segments: drillSegments(hoverDrilldown, countryMetaMap, rawFeaturesById),
      });
    }
    if (clickMode && clickDrilldown) {
      list.push({
        key: "click",
        segments: drillSegments(
          clickDrilldown,
          countryMetaMap,
          rawFeaturesById,
          (next, selectedId) => {
            setClickDrilldown(next);
            setSelectedTargetIds(new Set([selectedId]));
          }
        ),
        clearLabel: "收合",
        onClear: () => {
          setClickDrilldown(null);
          setSelectedTargetIds(new Set());
        },
      });
    }
    if (
      (interactionMode === "zoom" || interactionMode === "manual") &&
      focusedCountries.length > 0
    ) {
      const visible = focusedCountries
        .slice(0, 3)
        .map((code) => countryMetaMap.get(code)?.shapeName || code);
      const extra =
        focusedCountries.length > 3 ? ` +${focusedCountries.length - 3}` : "";
      list.push({
        key: "focus",
        label: "下鑽焦點",
        segments: [{ name: `${visible.join("、")}${extra}` }],
        clearLabel: "清除國家下鑽鎖定，改回依視窗載入",
        onClear: () => setFocusedCountries([]),
      });
    }
    return list;
  }, [
    interactionMode,
    pinnedDrilldown,
    hoverDrilldown,
    clickDrilldown,
    focusedCountries,
    countryMetaMap,
    rawFeaturesById,
    setPinnedDrilldown,
    setClickDrilldown,
    setFocusedCountries,
    setSelectedTargetIds,
  ]);

  const shownRef = useRef(subjects);
  if (subjects.length > 0) shownRef.current = subjects;
  const crumbRef = useRef(crumbs);
  if (crumbs.length > 0) crumbRef.current = crumbs;
  const open = subjects.length > 0 || crumbs.length > 0;
  const shown = open ? subjects : shownRef.current;
  const shownCrumbs = open ? crumbs : crumbRef.current;

  const heading =
    shown.length === 1
      ? shown[0].name
      : shown.length > 1
        ? `已選 ${shown.length} 個`
        : shownCrumbs[0]?.segments[shownCrumbs[0].segments.length - 1]?.name ||
          "資訊";

  return (
    <aside
      aria-hidden={!open}
      inert={!open}
      className={`pointer-events-none absolute top-20 z-20 flex max-h-[calc(100vh-6rem)] w-80 flex-col transition-transform duration-300 ease-out motion-reduce:transition-none ${
        isDevMode ? "right-[21.5rem]" : "right-3"
      } ${open ? "translate-x-0" : "translate-x-[120vw]"}`}
    >
      <div
        className={`flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-700/60 bg-slate-900/85 shadow-xl backdrop-blur-md ${
          open ? "pointer-events-auto" : ""
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              資訊
            </div>
            <h2 className="truncate text-sm font-bold text-white">{heading}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉資訊"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {shownCrumbs.length > 0 && (
          <nav aria-label="下鑽路徑" className="space-y-2 border-b border-slate-800 px-3.5 py-2.5">
            {shownCrumbs.map((crumb) => (
              <div key={crumb.key} className="flex flex-wrap items-center gap-1 text-xs">
                {crumb.label && (
                  <span className="text-slate-400">{crumb.label}</span>
                )}
                {crumb.segments.map((segment, index) => (
                  <React.Fragment key={`${crumb.key}-${index}`}>
                    {(index > 0 || crumb.label) && (
                      <ChevronRight className="h-3 w-3 text-slate-500" />
                    )}
                    {segment.onSelect ? (
                      <button
                        type="button"
                        onClick={segment.onSelect}
                        className="font-medium text-sky-300 hover:text-white hover:underline"
                      >
                        {segment.name}
                      </button>
                    ) : (
                      <span className="font-medium text-slate-100">
                        {segment.name}
                      </span>
                    )}
                  </React.Fragment>
                ))}
                {crumb.onClear && (
                  <button
                    type="button"
                    onClick={crumb.onClear}
                    title={crumb.clearLabel}
                    aria-label={crumb.clearLabel}
                    className="ml-1 rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </nav>
        )}

        {shown.length > 0 && (
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3">
            {shown.map((subject) => {
              const cards = storiesForSubject(subject);
              return (
                <section key={subject.id} className="space-y-2">
                  {shown.length > 1 && (
                    <h3 className="truncate px-0.5 text-xs font-semibold text-slate-200">
                      {subject.name}
                    </h3>
                  )}
                  {cards.map((card) => (
                    <article
                      key={card.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/60 p-3"
                    >
                      <h4 className="text-xs font-semibold text-white">{card.title}</h4>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                        {card.body}
                      </p>
                    </article>
                  ))}
                </section>
              );
            })}
            <p className="px-0.5 text-[10px] leading-relaxed text-slate-500">
              這些卡片是佔位短文。以後一張卡片一篇，從別的來源進來。
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
