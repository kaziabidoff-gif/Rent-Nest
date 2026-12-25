"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { nearestStop, stepStop, stopOffsets, type SheetStop } from "./sheet-stops";
import "./sheet.css";

const DRAG_THRESHOLD = 6;

/**
 * A panel over the map that pulls up and down by finger, by its button and by the arrow keys.
 * It fills its parent, which must be positioned and have a height.
 */
export function DragSheet({
  stop,
  onStop,
  handleLabel,
  header,
  peekHeight = 96,
  children,
}: {
  stop: SheetStop;
  onStop: (stop: SheetStop) => void;
  handleLabel: string;
  header: ReactNode;
  peekHeight?: number;
  children: ReactNode;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<{ startY: number; startOffset: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const [areaHeight, setAreaHeight] = useState(0);
  const [dragOffset, setDragOffset] = useState<number | null>(null);

  useEffect(() => {
    const area = sheet.current?.parentElement;
    if (!area) return;
    const observer = new ResizeObserver(() => setAreaHeight(area.clientHeight));
    observer.observe(area);
    return () => observer.disconnect();
  }, []);

  const offsets = stopOffsets(areaHeight, peekHeight);
  const offset = dragOffset ?? offsets[stop];

  // Whatever floats above the panel moves with it: it reads --sheet-top from the marked area.
  useEffect(() => {
    const area = sheet.current?.closest<HTMLElement>("[data-sheet-area]");
    area?.style.setProperty("--sheet-top", `${offset}px`);
  }, [offset]);

  function onPointerDown(event: React.PointerEvent) {
    const target = event.target as Element;
    if (target.closest("input, a")) return;
    // Keep the moves coming when the pointer leaves the panel; a plain click still reaches its button.
    target.setPointerCapture(event.pointerId);
    drag.current = { startY: event.clientY, startOffset: offsets[stop], moved: false };
  }

  function onPointerMove(event: React.PointerEvent) {
    const current = drag.current;
    if (!current) return;
    const distance = event.clientY - current.startY;
    if (!current.moved && Math.abs(distance) < DRAG_THRESHOLD) return;
    current.moved = true;
    const next = current.startOffset + distance;
    setDragOffset(Math.min(offsets.peek, Math.max(offsets.full, next)));
  }

  function onPointerUp() {
    const current = drag.current;
    drag.current = null;
    if (!current?.moved) return;
    // The browser still sends a click to the button the drag started on.
    suppressClick.current = true;
    window.setTimeout(() => (suppressClick.current = false), 0);
    if (dragOffset !== null) onStop(nearestStop(dragOffset, offsets));
    setDragOffset(null);
  }

  function onHandleClick() {
    if (suppressClick.current) return;
    onStop(stop === "full" ? "half" : "full");
  }

  function onHandleKeyDown(event: React.KeyboardEvent) {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    onStop(stepStop(stop, event.key === "ArrowUp" ? -1 : 1));
  }

  return (
    <div
      ref={sheet}
      className={`drag-sheet${dragOffset === null ? "" : " is-dragging"}`}
      data-stop={stop}
      style={areaHeight ? { top: offset } : undefined}
    >
      <div
        className="drag-sheet-grip"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <button
          type="button"
          className="drag-sheet-handle"
          aria-label={handleLabel}
          aria-expanded={stop === "full"}
          onClick={onHandleClick}
          onKeyDown={onHandleKeyDown}
        >
          <span />
        </button>
        {header}
      </div>
      <div className="drag-sheet-body">{children}</div>
    </div>
  );
}
