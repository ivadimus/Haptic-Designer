type Props = {
  onFile: (file: File) => void;
  hasVideo: boolean;
};

export function VideoDropZone({ onFile, hasVideo }: Props) {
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

  return (
    <div className="drop-zone" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      <h2>Load a video</h2>
      <p>Drag and drop a file here or click Load video</p>
      <label className="btn primary file-label">
        Load video
        <input type="file" accept="video/*" hidden onChange={onInput} />
      </label>
    </div>
  );
}