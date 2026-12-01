import { useState, type CSSProperties, type RefObject } from "react";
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
  /** Persisted or pre-measured aspect — used before blob/metadata (e.g. missing video). */
  storedFrameAspect?: string | null;
  onVideoDimensions?: (width: number, height: number) => void;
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
  storedFrameAspect = null,
  onVideoDimensions,
}: Props) {
  const [videoAspect, setVideoAspect] = useState<string | null>(null);

  const frameAspectCss = videoAspect ?? storedFrameAspect ?? "16 / 9";

  const frameStyle = {
    ["--editor-video-aspect"]: frameAspectCss,
  } as CSSProperties;

  return (
    <section className="video-stage glass-panel">
      {showStageTitle && (
        <header className="stage-header stage-header--title-only">
          <h1 className="stage-title">{title}</h1>
        </header>
      )}

      <div className="stage-body">
        <div className="video-frame video-frame--embedded" style={frameStyle}>
          {overlayTopRight ? (
            <div className="video-frame-overlay-top">{overlayTopRight}</div>
          ) : null}
          {videoUrl ? (
            <video
              ref={videoRef}
              className="video"
              src={videoUrl}
              playsInline
              onLoadedMetadata={(e) => {
                const el = e.currentTarget;
                onLoadedMetadata(el.duration);
                if (el.videoWidth > 0 && el.videoHeight > 0) {
                  const next = `${el.videoWidth} / ${el.videoHeight}`;
                  setVideoAspect(next);
                  onVideoDimensions?.(el.videoWidth, el.videoHeight);
                }
              }}
              onTimeUpdate={onTimeUpdate}
              onSeeked={onSeeked}
            />
          ) : (
            <div className="stage-empty">{emptySlot}</div>
          )}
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
          ) : null}
        </div>
      </div>
    </section>
  );
}