export type VideoThumbResult = {
  thumbnailDataUrl: string;
  durationSec: number;
  videoWidth: number;
  videoHeight: number;
};

export async function captureVideoThumbnail(file: File): Promise<VideoThumbResult> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error("Could not load video"));
    });

    const durationSec = Number.isFinite(video.duration) ? video.duration : 0;
    const seekTo = durationSec > 1 ? Math.min(0.75, durationSec * 0.08) : 0;
    video.currentTime = seekTo;
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
    });

    const maxW = 640;
    const outH = Math.round((maxW * 9) / 16);
    const vw = video.videoWidth || maxW;
    const vh = video.videoHeight || outH;

    const canvas = document.createElement("canvas");
    canvas.width = maxW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");

    ctx.fillStyle = "#141416";
    ctx.fillRect(0, 0, maxW, outH);

    // Fit entire video frame inside 16:9 — no center crop (letterbox if needed).
    const scale = Math.min(maxW / vw, outH / vh);
    const dw = Math.round(vw * scale);
    const dh = Math.round(vh * scale);
    const dx = Math.round((maxW - dw) / 2);
    const dy = Math.round((outH - dh) / 2);
    ctx.drawImage(video, 0, 0, vw, vh, dx, dy, dw, dh);

    return {
      thumbnailDataUrl: canvas.toDataURL("image/jpeg", 0.82),
      durationSec,
      videoWidth: vw,
      videoHeight: vh,
    };
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute("src");
    video.load();
  }
}