import { useCallback, useEffect, useRef, useState } from "react";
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
  isPlaying?: boolean;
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
  isPlaying = false,
  stoppedAtHapticId = null,
}: Props) {
  const pct = duration ? (currentTime / duration) * 100 : 0;
  const barRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: string; moved: boolean } | null>(null);
  const prevTimeRef = useRef(currentTime);
  const bounceTimersRef = useRef<Map<string, number>>(new Map());
  const [bounceIds, setBounceIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    return () => {
      for (const id of bounceTimersRef.current.values()) {
        window.clearTimeout(id);
      }
      bounceTimersRef.current.clear();
    };
  }, []);

  useEffect(() => {
    if (markerStyle !== "tick") {
      prevTimeRef.current = currentTime;
      return;
    }
    const prev = prevTimeRef.current;
    const curr = currentTime;

    if (!isPlaying) {
      prevTimeRef.current = curr;
      return;
    }

    if (curr + 0.08 < prev) {
      prevTimeRef.current = curr;
      return;
    }

    for (const ev of events) {
      const t = ev.timeSec;
      if (prev < t && curr >= t) {
        setBounceIds((s) => new Set(s).add(ev.id));
        const existing = bounceTimersRef.current.get(ev.id);
        if (existing !== undefined) window.clearTimeout(existing);
        const tid = window.setTimeout(() => {
          setBounceIds((s) => {
            const next = new Set(s);
            next.delete(ev.id);
            return next;
          });
          bounceTimersRef.current.delete(ev.id);
        }, 520);
        bounceTimersRef.current.set(ev.id, tid);
      }
    }
    prevTimeRef.current = curr;
  }, [currentTime, events, isPlaying, markerStyle]);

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
                  <span
                    className={`timeline-marker-num${bounceIds.has(ev.id) ? " timeline-marker-num--bounce" : ""}${stoppedAt ? " timeline-marker-num--stopped" : ""}`}
                  >
                    {num}
                  </span>
                  <span
                    className={`timeline-marker-tick cat-${ev.category}${stoppedAt ? " timeline-marker-tick--stopped" : ""}`}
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