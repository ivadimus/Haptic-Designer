import { useCallback, useRef } from "react";
import type { HapticEvent } from "../types/haptic";
import { resolveHapticSequence } from "../types/haptic";

type Props = {
  duration: number;
  currentTime: number;
  events: HapticEvent[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onSeek: (time: number) => void;
  onMoveEvent?: (id: string, timeSec: number) => void;
  eventNumbers?: Map<string, number>;
  overlay?: boolean;
  showLabels?: boolean;
  markerStyle?: "dot" | "tick";
  stoppedAtHapticId?: string | null;
};

export function Timeline({
  duration,
  currentTime,
  events,
  selectedId,
  onSelect,
  onSeek,
  onMoveEvent,
  eventNumbers,
  overlay,
  showLabels = true,
  markerStyle = "dot",
  stoppedAtHapticId = null,
}: Props) {
  const pct = duration ? (currentTime / duration) * 100 : 0;
  const barRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: string; moved: boolean } | null>(null);

  const timeFromClientX = useCallback(
    (clientX: number) => {
      const bar = barRef.current;
      if (!bar || !duration) return 0;
      const rect = bar.getBoundingClientRect();
      const x = (clientX - rect.left) / rect.width;
      return Math.max(0, Math.min(duration, x * duration));
    },
    [duration]
  );

  const handleBarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragRef.current?.moved) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    onSeek(Math.max(0, Math.min(duration, x * duration)));
  };

  const onMarkerPointerDown = (e: React.PointerEvent<HTMLButtonElement>, ev: HapticEvent) => {
    if (!onMoveEvent) {
      e.stopPropagation();
      onSelect(ev.id);
      onSeek(ev.timeSec);
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    dragRef.current = { id: ev.id, moved: false };
    onSelect(ev.id);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onMarkerPointerMove = (e: React.PointerEvent<HTMLButtonElement>, evId: string) => {
    if (!dragRef.current || dragRef.current.id !== evId || !onMoveEvent) return;
    dragRef.current.moved = true;
    const t = timeFromClientX(e.clientX);
    onMoveEvent(evId, t);
  };

  const endMarkerDrag = (e: React.PointerEvent<HTMLButtonElement>, ev: HapticEvent) => {
    if (!dragRef.current || dragRef.current.id !== ev.id) return;
    const wasDrag = dragRef.current.moved;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (wasDrag && onMoveEvent) {
      onMoveEvent(ev.id, timeFromClientX(e.clientX));
    } else if (!wasDrag) {
      onSeek(ev.timeSec);
    }
  };

  return (
    <div className={`timeline-wrap${overlay ? " overlay" : ""}`}>
      <div
        ref={barRef}
        className="timeline-bar"
        onClick={handleBarClick}
        role="slider"
        aria-valuenow={currentTime}
      >
        <div className="timeline-progress" style={{ width: `${pct}%` }} />
        {events.map((ev, index) => {
          const left = duration ? (ev.timeSec / duration) * 100 : 0;
          const selected = ev.id === selectedId;
          const stoppedAt = ev.id === stoppedAtHapticId;
          const num =
            eventNumbers?.get(ev.id) ?? resolveHapticSequence(ev, index + 1);
          const active = selected || stoppedAt;
          return (
            <button
              key={ev.id}
              type="button"
              className={`timeline-marker-wrap cat-${ev.category}${selected ? " selected" : ""}${stoppedAt ? " timeline-marker-wrap--stopped" : ""}${onMoveEvent ? " timeline-marker-wrap--draggable" : ""}${markerStyle === "tick" ? " timeline-marker-wrap--tick" : ""}`}
              style={{ left: `${left}%` }}
              title={`${ev.label} @ ${ev.timeSec.toFixed(2)}s — drag left/right`}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => onMarkerPointerDown(e, ev)}
              onPointerMove={(e) => onMarkerPointerMove(e, ev.id)}
              onPointerUp={(e) => endMarkerDrag(e, ev)}
              onPointerCancel={(e) => endMarkerDrag(e, ev)}
            >
              {markerStyle === "tick" ? (
                <>
                  {active ? (
                    <span
                      className={`timeline-marker-num${stoppedAt ? " timeline-marker-num--stopped" : ""}`}
                    >
                      {num}
                    </span>
                  ) : null}
                  <span
                    className={`timeline-marker-dot cat-${ev.category}${active ? " timeline-marker-dot--active" : ""}`}
                    aria-hidden
                  />
                </>
              ) : (
                <span className={`timeline-marker cat-${ev.category}`}>{num}</span>
              )}
            </button>
          );
        })}
      </div>
      {showLabels ? (
        <div className="timeline-labels">
          <span>0:00</span>
          <span>{formatTime(duration)}</span>
        </div>
      ) : null}
    </div>
  );
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}