"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  GripHorizontal,
  ListTree,
  RotateCcw,
  X,
} from "lucide-react";
import type { LabelColorLegendItem } from "@/lib/label-parser";

interface LegendWindowProps {
  datasetId: string;
  title: string;
  shortBadge?: string;
  items: LabelColorLegendItem[];
  mapContainerRef: React.RefObject<HTMLDivElement | null>;
  onClearMapHover: () => void;
  hoveredTargetIdRef: React.MutableRefObject<string | null>;
}

const LEGEND_WIDTH = 304;

export const LegendWindow: React.FC<LegendWindowProps> = ({
  datasetId,
  title,
  shortBadge,
  items,
  mapContainerRef,
  onClearMapHover,
  hoveredTargetIdRef,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(true);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  const [hasCustomPos, setHasCustomPos] = useState<boolean>(false);

  const windowRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef<{ x: number; y: number }>({ x: 16, y: 76 });
  const [pos, setPos] = useState<{ x: number; y: number }>({ x: 16, y: 76 });

  const isDraggingRef = useRef<boolean>(false);
  const dragStartRef = useRef<{
    mouseX: number;
    mouseY: number;
    winX: number;
    winY: number;
  }>({ mouseX: 0, mouseY: 0, winX: 16, winY: 76 });

  const computeDefaultPos = useCallback(() => {
    if (typeof window === "undefined") return { x: 16, y: 76 };
    const winH = windowRef.current?.offsetHeight || Math.min(420, 72 + items.length * 44);
    const x = Math.max(12, window.innerWidth - LEGEND_WIDTH - 16);
    const y = Math.max(76, window.innerHeight - winH - 20);
    return { x, y };
  }, [items.length]);

  // Re-open automatically when switching to another @legend=true dataset
  useEffect(() => {
    setIsOpen(true);
    setIsCollapsed(false);
  }, [datasetId]);

  // Position cleanly at bottom-right initially (unless user dragged it)
  useEffect(() => {
    if (!isOpen || hasCustomPos) return;
    const raf = requestAnimationFrame(() => {
      const next = computeDefaultPos();
      posRef.current = next;
      setPos(next);
      if (windowRef.current) {
        windowRef.current.style.transform = `translate3d(${next.x}px, ${next.y}px, 0)`;
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [isOpen, hasCustomPos, datasetId, items.length, computeDefaultPos]);

  // Keep inside viewport on window resize
  useEffect(() => {
    const handleResize = () => {
      if (!isOpen) return;
      const clamped = hasCustomPos
        ? {
            x: Math.max(10, Math.min(window.innerWidth - LEGEND_WIDTH - 10, posRef.current.x)),
            y: Math.max(64, Math.min(window.innerHeight - 80, posRef.current.y)),
          }
        : computeDefaultPos();
      posRef.current = clamped;
      setPos(clamped);
      if (windowRef.current) {
        windowRef.current.style.transform = `translate3d(${clamped.x}px, ${clamped.y}px, 0)`;
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [isOpen, hasCustomPos, computeDefaultPos]);

  const handleResetPos = useCallback(() => {
    setHasCustomPos(false);
    const next = computeDefaultPos();
    posRef.current = next;
    setPos(next);
    if (windowRef.current) {
      windowRef.current.style.transform = `translate3d(${next.x}px, ${next.y}px, 0)`;
    }
  }, [computeDefaultPos]);

  const handleHeaderPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).closest("button")) return;
      e.stopPropagation();
      e.preventDefault();

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Safe fallback
      }

      isDraggingRef.current = true;
      dragStartRef.current = {
        mouseX: e.clientX,
        mouseY: e.clientY,
        winX: posRef.current.x,
        winY: posRef.current.y,
      };

      if (mapContainerRef.current) {
        mapContainerRef.current.style.pointerEvents = "none";
      }

      onClearMapHover();
      document.body.style.userSelect = "none";
      document.body.style.cursor = "move";
    },
    [mapContainerRef, onClearMapHover]
  );

  const handleHeaderPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDraggingRef.current) return;
      e.stopPropagation();

      const dx = e.clientX - dragStartRef.current.mouseX;
      const dy = e.clientY - dragStartRef.current.mouseY;

      const newX = Math.max(
        10,
        Math.min(window.innerWidth - LEGEND_WIDTH - 10, dragStartRef.current.winX + dx)
      );
      const newY = Math.max(
        64,
        Math.min(window.innerHeight - 64, dragStartRef.current.winY + dy)
      );

      posRef.current = { x: newX, y: newY };
      if (windowRef.current) {
        windowRef.current.style.transform = `translate3d(${newX}px, ${newY}px, 0)`;
      }
    },
    []
  );

  const handleHeaderPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDraggingRef.current) return;
      e.stopPropagation();

      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Safe fallback
      }

      if (mapContainerRef.current) {
        mapContainerRef.current.style.pointerEvents = "";
      }

      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      setHasCustomPos(true);
      setPos({ ...posRef.current });

      setTimeout(() => {
        isDraggingRef.current = false;
      }, 60);
    },
    [mapContainerRef]
  );

  if (items.length === 0) return null;

  // Compact restore pill when user closed the legend window
  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(true);
        }}
        onMouseEnter={onClearMapHover}
        className="pointer-events-auto absolute bottom-5 right-4 z-30 flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 text-xs font-semibold text-slate-200 shadow-xl backdrop-blur-md hover:border-sky-500/60 hover:text-white transition cursor-pointer"
        title="重新開啟圖例視窗"
      >
        <ListTree className="h-3.5 w-3.5 text-sky-400" />
        <span>圖例 Legend</span>
        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
          {items.length}
        </span>
      </button>
    );
  }

  return (
    <div
      ref={windowRef}
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        left: 0,
        top: 0,
        width: LEGEND_WIDTH,
        willChange: "transform",
      }}
      onMouseEnter={onClearMapHover}
      onMouseMove={(e) => {
        e.stopPropagation();
        if (hoveredTargetIdRef.current) {
          onClearMapHover();
        }
      }}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="pointer-events-auto absolute z-30 flex flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900/92 shadow-2xl backdrop-blur-md"
    >
      {/* Draggable Header */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={handleHeaderPointerUp}
        onPointerCancel={handleHeaderPointerUp}
        onDragStart={(e) => e.preventDefault()}
        className="flex cursor-move select-none items-center justify-between border-b border-slate-800 bg-slate-950/85 px-3 py-2 touch-none"
      >
        <div className="flex min-w-0 items-center gap-1.5 pointer-events-none select-none">
          <GripHorizontal className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          <ListTree className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          <span className="truncate text-xs font-bold text-white">
            {shortBadge || title}
          </span>
          <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] text-sky-300">
            Legend
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => setIsCollapsed((v) => !v)}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
            title={isCollapsed ? "展開圖例" : "收合圖例"}
          >
            {isCollapsed ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={handleResetPos}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
            title="重設圖例位置至右下角"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
            title="隱藏圖例視窗"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Legend Items List */}
      {!isCollapsed && (
        <div className="max-h-[52vh] overflow-y-auto px-3 py-2.5 space-y-2 custom-scrollbar">
          {items.map((item) => (
            <div
              key={item.key}
              className="flex items-start gap-2.5 rounded-lg bg-slate-950/45 px-2 py-1.5 ring-1 ring-slate-800/70"
            >
              <span
                className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-[4px] ring-1 ring-white/25 shadow-sm"
                style={{ backgroundColor: item.color }}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <div className="text-[11.5px] font-semibold leading-snug text-slate-100">
                  {item.label}
                </div>
                {item.description && (
                  <div className="mt-0.5 text-[10.5px] leading-snug text-slate-400">
                    {item.description}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
