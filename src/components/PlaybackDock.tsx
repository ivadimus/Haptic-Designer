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
}: Props) {
  return (
    <div className="playback-dock glass-pill" aria-label="Playback controls">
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
        <button
          type="button"
          className="dock-btn dock-btn-play"
          disabled={!hasVideo}
          onClick={onTogglePlay}
          aria-label={isPlaying ? "Pause" : "Play"}
        >
          {isPlaying ? (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          ) : (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M8 5.5v13l11-6.5-11-6.5z" />
            </svg>
          )}
        </button>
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
      <button
        type="button"
        className="dock-text-btn dock-text-btn--add"
        disabled={!hasVideo}
        onClick={onAddHaptic}
      >
        Add Haptic
      </button>
      {onDetect && (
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