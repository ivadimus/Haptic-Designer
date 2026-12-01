import { playHapticPreview } from "./hapticAudio";
import {
  formatHapticOverlayLines,
  getActiveHapticAtTime,
  normalizeHapticPattern,
  type HapticEvent,
} from "../types/haptic";

type VideoWithCapture = HTMLVideoElement & {
  captureStream?: () => MediaStream;
  mozCaptureStream?: () => MediaStream;
  requestVideoFrameCallback?: (callback: () => void) => number;
};

type CanvasCaptureTrack = MediaStreamTrack & { requestFrame?: () => void };

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawOverlayLabel(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  lines: string[]
): void {
  const scale = 2;
  const pad = Math.max(12, Math.round(height * 0.022)) * scale;
  const baseSize = Math.max(15, Math.round(height * 0.034)) * scale;
  const lineGap = baseSize * 1.38;

  let maxText = 0;
  for (const line of lines) {
    ctx.font = `600 ${baseSize}px "Mikado", system-ui, sans-serif`;
    maxText = Math.max(maxText, ctx.measureText(line).width);
  }

  const titleSize = Math.round(baseSize * 1.12);
  ctx.font = `700 ${titleSize}px "Mikado", system-ui, sans-serif`;
  maxText = Math.max(maxText, ctx.measureText(lines[0] ?? "").width);

  const boxW = maxText + pad * 2.2;
  const boxH = pad * 2 + (lines.length - 1) * lineGap + titleSize;
  const x = (width - boxW) / 2;
  const marginY = Math.max(12, Math.round(height * 0.04)) * scale;
  const y = height - boxH - marginY;

  roundRectPath(ctx, x, y, boxW, boxH, Math.min(18, pad * 1.2) * scale);
  ctx.fillStyle = "rgba(24, 25, 29, 0.9)";
  ctx.fill();
  ctx.strokeStyle = "rgba(20, 216, 200, 0.55)";
  ctx.lineWidth = Math.max(1.5, height * 0.002) * scale;
  ctx.stroke();

  lines.forEach((line, i) => {
    const isTitle = i === 0;
    const size = isTitle ? titleSize : baseSize;
    ctx.font = `${isTitle ? 700 : 500} ${size}px "Mikado", system-ui, sans-serif`;
    ctx.fillStyle = isTitle ? "#14d8c8" : "#f4f4f5";
    const textY = y + pad + size + i * lineGap;
    ctx.fillText(line, x + pad * 1.1, textY);
  });
}

function buildRecordingStream(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  mixedAudioStream?: MediaStream
): { stream: MediaStream; requestCanvasFrame: () => void } {
  const canvasStream = canvas.captureStream(0);
  const canvasTrack = canvasStream.getVideoTracks()[0] as CanvasCaptureTrack;
  const requestCanvasFrame = () => canvasTrack.requestFrame?.();

  const mixedTracks = mixedAudioStream?.getAudioTracks() ?? [];
  if (mixedTracks.length > 0) {
    return {
      stream: new MediaStream([...canvasStream.getVideoTracks(), ...mixedTracks]),
      requestCanvasFrame,
    };
  }

  const v = video as VideoWithCapture;
  const captured = v.captureStream?.() ?? v.mozCaptureStream?.();
  if (captured) {
    const audioTracks = captured.getAudioTracks();
    if (audioTracks.length > 0) {
      return {
        stream: new MediaStream([...canvasStream.getVideoTracks(), ...audioTracks]),
        requestCanvasFrame,
      };
    }
  }
  return { stream: canvasStream, requestCanvasFrame };
}

type ExportAudioMix = {
  mixedStream: MediaStream;
  scheduleHapticSounds: () => void;
  dispose: () => void;
};

/** Routes video + scheduled haptic preview clicks into one MediaStream (no speakers). */
function createExportAudioMix(
  video: HTMLVideoElement,
  events: HapticEvent[]
): ExportAudioMix {
  const ctx = new AudioContext();
  const dest = ctx.createMediaStreamDestination();

  const videoSource = ctx.createMediaElementSource(video);
  const videoGain = ctx.createGain();
  videoGain.gain.value = 1;
  videoSource.connect(videoGain);
  videoGain.connect(dest);

  let scheduled = false;
  const scheduleHapticSounds = () => {
    if (scheduled) return;
    scheduled = true;
    void ctx.resume().then(() => {
      const anchor = ctx.currentTime + 0.06;
      for (const ev of events) {
        playHapticPreview(ev, anchor + ev.timeSec, dest, ctx);
      }
    });
  };

  return {
    mixedStream: dest.stream,
    scheduleHapticSounds,
    dispose: () => {
      void ctx.close();
    },
  };
}

function pickRecorderMime(): string {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "video/webm";
}

function waitForData(video: HTMLVideoElement): Promise<void> {
  return new Promise((resolve, reject) => {
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      resolve();
      return;
    }
    const onReady = () => {
      video.removeEventListener("loadeddata", onReady);
      video.removeEventListener("error", onErr);
      resolve();
    };
    const onErr = () => {
      video.removeEventListener("loadeddata", onReady);
      video.removeEventListener("error", onErr);
      reject(new Error("Failed to load video for export."));
    };
    video.addEventListener("loadeddata", onReady);
    video.addEventListener("error", onErr);
  });
}

export type ExportProgress = {
  phase: "encoding" | "done";
  progress: number;
};

export async function exportVideoWithHapticOverlays(
  videoBlob: Blob,
  events: HapticEvent[],
  onProgress?: (p: ExportProgress) => void
): Promise<Blob> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("MediaRecorder is not supported in this browser.");
  }

  const normalized = events.map((e) =>
    normalizeHapticPattern({ ...e, category: "impact" })
  );
  const url = URL.createObjectURL(videoBlob);
  const video = document.createElement("video");
  video.src = url;
  video.playsInline = true;
  video.crossOrigin = "anonymous";
  // Silence speakers only — muted would omit audio from captureStream().
  video.volume = 0;

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error("Failed to load video for export."));
  });
  await waitForData(video);

  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) {
    URL.revokeObjectURL(url);
    throw new Error("Video has no picture dimensions.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    URL.revokeObjectURL(url);
    throw new Error("Canvas is not available.");
  }

  const mimeType = pickRecorderMime();
  const audioMix = createExportAudioMix(video, normalized);
  const { stream, requestCanvasFrame } = buildRecordingStream(
    canvas,
    video,
    audioMix.mixedStream
  );
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 8_000_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const paintFrame = () => {
    ctx.drawImage(video, 0, 0, width, height);
    const active = getActiveHapticAtTime(video.currentTime, normalized);
    if (active) {
      drawOverlayLabel(ctx, width, height, formatHapticOverlayLines(active));
    }
    requestCanvasFrame();
  };

  return new Promise<Blob>((resolve, reject) => {
    let stopped = false;

    const cleanup = () => {
      video.pause();
      video.onended = null;
      video.ontimeupdate = null;
      URL.revokeObjectURL(url);
      stream.getTracks().forEach((t) => t.stop());
      audioMix.dispose();
    };

    const stopRecording = () => {
      if (stopped) return;
      stopped = true;
      paintFrame();
      window.setTimeout(() => {
        if (recorder.state !== "inactive") recorder.stop();
      }, 150);
    };

    recorder.onerror = () => {
      cleanup();
      reject(new Error("Recording failed during export."));
    };

    recorder.onstop = () => {
      cleanup();
      if (!chunks.length) {
        reject(new Error("Export produced an empty file. Try Chrome or Edge."));
        return;
      }
      onProgress?.({ phase: "done", progress: 1 });
      resolve(new Blob(chunks, { type: mimeType }));
    };

    const reportProgress = () => {
      const dur = video.duration || 1;
      onProgress?.({
        phase: "encoding",
        progress: Math.min(1, video.currentTime / dur),
      });
    };

    const schedulePaint = () => {
      if (video.ended || stopped) return;
      paintFrame();
      reportProgress();
      const v = video as VideoWithCapture;
      if (v.requestVideoFrameCallback) {
        v.requestVideoFrameCallback(schedulePaint);
      } else {
        requestAnimationFrame(schedulePaint);
      }
    };

    video.ontimeupdate = () => {
      paintFrame();
      reportProgress();
    };

    video.onended = () => {
      stopRecording();
    };

    video.currentTime = 0;
    recorder.start(100);
    paintFrame();

    void video
      .play()
      .then(() => {
        audioMix.scheduleHapticSounds();
        schedulePaint();
      })
      .catch((err) => {
        cleanup();
        reject(err instanceof Error ? err : new Error("Could not play video for export."));
      });
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
}

export function safeExportFilename(projectName: string): string {
  const base = projectName.trim() || "haptic-export";
  const safe = base.replace(/[^\w\u0400-\u04FF\s-]+/g, "").trim().replace(/\s+/g, "-");
  return `${safe || "haptic-export"}-with-haptics.webm`;
}