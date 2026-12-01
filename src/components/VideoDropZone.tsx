type Props = {
  onFile: (file: File) => void;
  hasVideo: boolean;
  /** Editor stage empty slot — turquoise CTA like Play / Auto Haptic */
  variant?: "editor";
};

export function VideoDropZone({ onFile, hasVideo, variant }: Props) {
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file?.type.startsWith("video/")) onFile(file);
  };

  const onInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onFile(file);
  };

  if (hasVideo) return null;

  const isEditor = variant === "editor";

  return (
    <div
      className={isEditor ? "drop-zone drop-zone--editor" : "drop-zone"}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
    >
      {isEditor ? (
        <>
          <p className="drop-zone--editor-lead">No video loaded</p>
          <p className="drop-zone--editor-hint">Drag and drop a file here, or choose one below</p>
          <label className="video-chrome-action-btn drop-zone--editor-btn file-label">
            Upload video
            <input type="file" accept="video/*" hidden onChange={onInput} />
          </label>
        </>
      ) : (
        <>
          <h2>Load a video</h2>
          <p>Drag and drop a file here or click Load video</p>
          <label className="btn primary file-label">
            Load video
            <input type="file" accept="video/*" hidden onChange={onInput} />
          </label>
        </>
      )}
    </div>
  );
}