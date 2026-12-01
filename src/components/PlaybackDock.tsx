import { IconSkipBack, IconSkipForward } from "./icons";

type Props = {
  isPlaying: boolean;
  hasVideo: boolean;
  currentLabel: string;
  onTogglePlay: () => void;
  onSkipBack: () => void;
  onSkipForward: () => void;
  onAddHaptic: () => void;
  eventCount: number;
  onDetect?: () => void;
  analyzing?: boolean;
  detectLabel?: string;
  exporting?: boolean;
  layout?: "inline" | "rail" | "bar" | "player";
  projectTitle?: string;
  rightSlot?: React.ReactNode;
  onSkipToPreviousHaptic?: () => void;
  onSkipToNextHaptic?: () => void;
  canSkipToPreviousHaptic?: boolean;
  canSkipToNextHaptic?: boolean;
};

export function PlaybackDock({
  isPlaying,
  hasVideo,
  currentLabel,
  onTogglePlay,
  onSkipBack,
  onSkipForward,
  onAddHaptic,
  eventCount,
  onDetect,
  analyzing = false,
  detectLabel = "Detect",
  exporting = false,
  layout = "inline",
  projectTitle,
  rightSlot,
  onSkipToPreviousHaptic,
  onSkipToNextHaptic,
  canSkipToPreviousHaptic = true,
  canSkipToNextHaptic = true,
}: Props) {
  const playButton = (
    <button
      type="button"
      className="dock-btn dock-btn-play"
      disabled={!hasVideo}
      onClick={onTogglePlay}
      aria-label={isPlaying ? "Pause" : "Play"}
    >
      {isPlaying ? (
        <svg
          width={layout === "player" ? 20 : 22}
          height={layout === "player" ? 20 : 22}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden
        >
          <rect x="6" y="5" width="4" height="14" rx="1" />
          <rect x="14" y="5" width="4" height="14" rx="1" />
        </svg>
      ) : (
        <svg
          width={layout === "player" ? 20 : 22}
          height={layout === "player" ? 20 : 22}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden
        >
          <path d="M8 5.5v13l11-6.5-11-6.5z" />
        </svg>
      )}
    </button>
  );

  if (layout === "player") {
    return (
      <div className="playback-dock playback-dock--player video-chrome-toolbar" aria-label="Playback">
        <div className="video-chrome-toolbar-left">
          {playButton}
          {onSkipToPreviousHaptic ? (
            <button
              type="button"
              className="dock-btn dock-btn-haptic-skip"
              disabled={!hasVideo || !canSkipToPreviousHaptic}
              onClick={onSkipToPreviousHaptic}
              aria-label="Previous haptic"
              title="Previous haptic"
            >
              <IconSkipBack />
            </button>
          ) : null}
          {onSkipToNextHaptic ? (
            <button
              type="button"
              className="dock-btn dock-btn-haptic-skip"
              disabled={!hasVideo || !canSkipToNextHaptic}
              onClick={onSkipToNextHaptic}
              aria-label="Next haptic"
              title="Next haptic"
            >
              <IconSkipForward />
            </button>
          ) : null}
          {currentLabel ? (
            <span className="video-chrome-time" aria-live="polite">
              {currentLabel}
            </span>
          ) : null}
          {projectTitle ? (
            <span className="video-chrome-project" title={projectTitle}>
              {projectTitle}
            </span>
          ) : null}
        </div>
        {rightSlot ? <div className="video-chrome-toolbar-right">{rightSlot}</div> : null}
      </div>
    );
  }

  return (
    <div
      className={`playback-dock${
        layout === "rail"
          ? " playback-dock--rail"
          : layout === "bar"
            ? " playback-dock--bar"
            : " glass-pill"
      }`}
      aria-label="Playback controls"
    >
      <div className="dock-playback">
        <button
          type="button"
          className="dock-btn"
          disabled={!hasVideo}
          onClick={onSkipBack}
          aria-label="Previous marker"
        >
          <IconSkipBack />
        </button>
        {playButton}
        <button
          type="button"
          className="dock-btn"
          disabled={!hasVideo}
          onClick={onSkipForward}
          aria-label="Next marker"
        >
          <IconSkipForward />
        </button>
      </div>
      <div className="dock-meta">
        <span className="dock-time">{currentLabel}</span>
        <span className="dock-badge">{eventCount} markers</span>
      </div>
      {layout === "inline" && (
        <button
          type="button"
          className="dock-text-btn dock-text-btn--add"
          disabled={!hasVideo}
          onClick={onAddHaptic}
        >
          Add Haptic
        </button>
      )}
      {layout !== "bar" && onDetect && (
        <button
          type="button"
          className="dock-text-btn dock-text-btn--detect"
          disabled={!hasVideo || analyzing || exporting}
          onClick={onDetect}
        >
          {detectLabel}
        </button>
      )}
    </div>
  );
}