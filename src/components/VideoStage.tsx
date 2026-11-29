import type { RefObject } from "react";
import { Timeline } from "./Timeline";
import type { HapticEvent } from "../types/haptic";

type Props = {
  videoRef: RefObject<HTMLVideoElement>;
  videoUrl: string | null;
  title: string;
  duration: number;
  currentTime: number;
  events: HapticEvent[];
  selectedId: string | null;
  onLoadedMetadata: (d: number) => void;
  onTimeUpdate: () => void;
  onSeeked: () => void;
  onSelect: (id: string) => void;
  onSeek: (time: number) => void;
  onMoveEvent?: (id: string, timeSec: number) => void;
  eventNumbers?: Map<string, number>;
  emptySlot?: React.ReactNode;
};

export function VideoStage({
  videoRef,
  videoUrl,
  title,
  duration,
  currentTime,
  events,
  selectedId,
  onLoadedMetadata,
  onTimeUpdate,
  onSeeked,
  onSelect,
  onSeek,
  onMoveEvent,
  eventNumbers,
  emptySlot,
}: Props) {
  return (
    <section className="video-stage glass-panel">
      <header className="stage-header stage-header--title-only">
        <h1 className="stage-title">{title}</h1>
      </header>

      <div className="stage-body">
        {videoUrl ? (
          <div className="video-frame">
            <video
              ref={videoRef}
              className="video"
              src={videoUrl}
              playsInline
              onLoadedMetadata={(e) => onLoadedMetadata(e.currentTarget.duration)}
              onTimeUpdate={onTimeUpdate}
              onSeeked={onSeeked}
            />
            <section className="video-scrub glass-scrub" aria-label="Timeline">
              <Timeline
                duration={duration}
                currentTime={currentTime}
                events={events}
                selectedId={selectedId}
                onSelect={onSelect}
                onSeek={onSeek}
                onMoveEvent={onMoveEvent}
                eventNumbers={eventNumbers}
                overlay
              />
            </section>
          </div>
        ) : (
          <div className="stage-empty">{emptySlot}</div>
        )}
      </div>
    </section>
  );
}