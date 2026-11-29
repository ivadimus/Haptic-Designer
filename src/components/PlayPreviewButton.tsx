type Props = {
  playing: boolean;
  label: string;
  onClick: () => void;
};

export function PlayPreviewButton({ playing, label, onClick }: Props) {
  return (
    <button
      type="button"
      className="dock-btn dock-btn-play"
      onClick={onClick}
      aria-label={playing ? `Pause ${label} preview` : `Play ${label} preview`}
    >
      {playing ? (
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
  );
}