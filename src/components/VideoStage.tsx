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
  showStageTitle?: boolean;
  overlayTopRight?: React.ReactNode;
  playerControls?: React.ReactNode;
  isPlaying?: boolean;
  stoppedAtHapticId?: string | null;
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
  showStageTitle = true,
  overlayTopRight,
  playerControls,
  isPlaying = false,
  stoppedAtHapticId = null,
}: Props) {
  return (
    <section className="video-stage glass-panel">
      {showStageTitle && (
        <header className="stage-header stage-header--title-only">
          <h1 className="stage-title">{title}</h1>
        </header>
      )}

      <div className="stage-body">
        {videoUrl ? (
          <div className="video-frame video-frame--embedded">
            {overlayTopRight ? (
              <div className="video-frame-overlay-top">{overlayTopRight}</div>
            ) : null}
            <video
              ref={videoRef}
              className="video"
              src={videoUrl}
              playsInline
              onLoadedMetadata={(e) => onLoadedMetadata(e.currentTarget.duration)}
              onTimeUpdate={onTimeUpdate}
              onSeeked={onSeeked}
            />
            {playerControls ? (
              <div className="video-chrome-bottom" aria-label="Player controls">
                <section className="video-chrome-scrub glass-scrub" aria-label="Timeline">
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
                    showLabels={false}
                    markerStyle="tick"
                    isPlaying={isPlaying}
                    stoppedAtHapticId={stoppedAtHapticId}
                  />
                </section>
                <div className="video-chrome-controls">{playerControls}</div>
              </div>
            ) : (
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
            )}
          </div>
        ) : (
          <div className="stage-empty">{emptySlot}</div>
        )}
      </div>
    </section>
  );
}